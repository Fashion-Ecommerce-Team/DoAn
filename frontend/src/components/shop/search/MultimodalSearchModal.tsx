'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  X,
  Search,
  Camera,
  Loader2,
  ArrowRight,
  RotateCcw,
  Image as ImageIcon,
  ClipboardPaste,
} from 'lucide-react';
import apiClient from '@/config/axios';
import { ApiResponse, PageResponse } from '@/types/response.type';
import { ProductSummary } from '@/features/shop/types/product.types';
import { toast } from 'sonner';
import { VISUAL_SEARCH_STORAGE_KEY, VisualSearchState } from '@/features/shop/services/searchStorage';

interface MultimodalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const POPULAR_TAGS = [
  'TÚI NỮ MURCIA',
  'GIÀY THỂ THAO NIKE',
  'ÁO SƠ MI NAM',
  'ĐỒNG HỒ CASIO',
  'ÁO KHOÁC ADIDAS',
];

const HYBRID_IMAGE_WEIGHT = 0.6;

const formatPrice = (price?: number | null) => {
  if (!price) return '0₫';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(price);
};

const fileToDataUrl = (file: File): Promise<string | null> =>
  new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });

export default function MultimodalSearchModal({ isOpen, onClose }: MultimodalSearchModalProps) {
  const router = useRouter();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const descriptionInputRef = useRef<HTMLInputElement>(null);

  const [keyword, setKeyword] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);

  // Live suggestions (works for both text-only and image / image + description)
  const [suggestions, setSuggestions] = useState<ProductSummary[]>([]);
  const [cachedVisualResults, setCachedVisualResults] = useState<ProductSummary[] | null>(null);
  const [cachedVisualQueryKey, setCachedVisualQueryKey] = useState<string>('');
  const [suggestionTotal, setSuggestionTotal] = useState(0);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);

  // Cleanup object URL on unmount
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const attachImageFile = useCallback(
    (file: File, fromPaste = false) => {
      if (!file.type.startsWith('image/')) {
        toast.error('Vui lòng chọn hoặc dán tệp hình ảnh hợp lệ (JPG, PNG, WEBP)!');
        return;
      }

      const normalizedFile =
        file.name && file.name.trim()
          ? file
          : new File([file], `clipboard-${Date.now()}.png`, { type: file.type || 'image/png' });

      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(normalizedFile);
      });
      setSelectedFile(normalizedFile);
      setCachedVisualResults(null);
      setCachedVisualQueryKey('');

      if (fromPaste) {
        toast.success('Đã dán ảnh thành công! Bạn có thể nhập thêm mô tả hoặc nhấn Tìm kiếm.');
      }

      setTimeout(() => {
        descriptionInputRef.current?.focus();
      }, 60);
    },
    []
  );

  // Global Copy & Paste (Ctrl+V) image listener while modal is open
  useEffect(() => {
    if (!isOpen) return;

    const handlePaste = (e: ClipboardEvent) => {
      const clipboardData = e.clipboardData;
      if (!clipboardData) return;

      const items = Array.from(clipboardData.items || []);
      const imageItem = items.find((item) => item.type.startsWith('image/'));
      if (imageItem) {
        const file = imageItem.getAsFile();
        if (file) {
          e.preventDefault();
          attachImageFile(file, true);
          return;
        }
      }

      const files = Array.from(clipboardData.files || []);
      const imageFile = files.find((f) => f.type.startsWith('image/'));
      if (imageFile) {
        e.preventDefault();
        attachImageFile(imageFile, true);
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [isOpen, attachImageFile]);

  // 1. Live suggestions for TEXT-ONLY mode
  useEffect(() => {
    if (!isOpen || selectedFile) return;

    const q = keyword.trim();
    if (q.length < 2) {
      setSuggestions([]);
      setSuggestionTotal(0);
      setLoadingSuggestions(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingSuggestions(true);
      try {
        const res = await apiClient.get<ApiResponse<PageResponse<ProductSummary>>>('/products/search', {
          params: { keyword: q, page: 0, size: 6 },
          signal: controller.signal,
        });
        const data = res.data?.data;
        setSuggestions(data?.content || []);
        setSuggestionTotal(data?.totalElements || 0);
      } catch (err: unknown) {
        if (
          (err as { name?: string })?.name !== 'CanceledError' &&
          (err as { code?: string })?.code !== 'ERR_CANCELED'
        ) {
          setSuggestions([]);
          setSuggestionTotal(0);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingSuggestions(false);
        }
      }
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [keyword, isOpen, selectedFile]);

  // 2. Live suggestions for IMAGE / HYBRID (Image + Description) mode
  useEffect(() => {
    if (!isOpen || !selectedFile) return;

    const kw = keyword.trim();
    const queryKey = `${selectedFile.name}:${selectedFile.size}:${selectedFile.lastModified}::${kw}`;
    const controller = new AbortController();

    // Immediate fetch when image is first attached; debounced when typing description
    const delay = cachedVisualResults === null && !kw ? 0 : 380;

    const timer = setTimeout(async () => {
      setLoadingSuggestions(true);
      try {
        const formData = new FormData();
        formData.append('file', selectedFile);

        let endpoint = '/products/search/image?size=100';
        if (kw) {
          endpoint = '/products/search/hybrid?size=100';
          formData.append('keyword', kw);
          formData.append('imageWeight', HYBRID_IMAGE_WEIGHT.toString());
        }

        const response = await apiClient.post<ApiResponse<PageResponse<ProductSummary>>>(
          endpoint,
          formData,
          {
            headers: { 'Content-Type': 'multipart/form-data' },
            signal: controller.signal,
          }
        );

        const allResults = response.data?.data?.content || [];
        setCachedVisualResults(allResults);
        setCachedVisualQueryKey(queryKey);
        setSuggestions(allResults.slice(0, 6));
        setSuggestionTotal(allResults.length);
      } catch (err: unknown) {
        if (
          (err as { name?: string })?.name !== 'CanceledError' &&
          (err as { code?: string })?.code !== 'ERR_CANCELED'
        ) {
          setSuggestions([]);
          setSuggestionTotal(0);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingSuggestions(false);
        }
      }
    }, delay);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFile, keyword, isOpen]);

  if (!isOpen) return null;

  const handleClearImage = () => {
    setSelectedFile(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setCachedVisualResults(null);
    setCachedVisualQueryKey('');
    setSuggestions([]);
    setSuggestionTotal(0);
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const handleCameraFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    attachImageFile(file, false);
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const executeVisualSearchAndNavigate = async () => {
    if (!selectedFile || isSubmitting) return;
    setIsSubmitting(true);

    try {
      const kw = keyword.trim();
      const expectedKey = `${selectedFile.name}:${selectedFile.size}:${selectedFile.lastModified}::${kw}`;
      const previewDataUrl = await fileToDataUrl(selectedFile);

      let results = cachedVisualQueryKey === expectedKey && cachedVisualResults ? cachedVisualResults : null;

      if (!results) {
        const formData = new FormData();
        formData.append('file', selectedFile);

        let endpoint = '/products/search/image?size=100';
        if (kw) {
          endpoint = '/products/search/hybrid?size=100';
          formData.append('keyword', kw);
          formData.append('imageWeight', HYBRID_IMAGE_WEIGHT.toString());
        }

        const response = await apiClient.post<ApiResponse<PageResponse<ProductSummary>>>(endpoint, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        results = response.data?.data?.content || [];
      }

      const mode: 'image' | 'hybrid' = kw ? 'hybrid' : 'image';
      const payload: VisualSearchState = {
        mode,
        keyword: kw || undefined,
        previewDataUrl,
        results,
        totalElements: results.length,
      };

      if (typeof window !== 'undefined') {
        sessionStorage.setItem(VISUAL_SEARCH_STORAGE_KEY, JSON.stringify(payload));
      }

      const targetUrl = kw
        ? `/search?mode=hybrid&keyword=${encodeURIComponent(kw)}&ts=${Date.now()}`
        : `/search?mode=image&ts=${Date.now()}`;
      router.push(targetUrl);
      onClose();
    } catch {
      toast.error('Không thể tìm kiếm bằng ảnh lúc này, vui lòng thử ảnh khác!');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (selectedFile) {
      await executeVisualSearchAndNavigate();
      return;
    }

    const q = keyword.trim();
    if (!q) return;
    router.push(`/search?keyword=${encodeURIComponent(q)}`);
    onClose();
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = Array.from(e.dataTransfer.files || []).find((f) => f.type.startsWith('image/'));
    if (file) {
      attachImageFile(file, false);
    }
  };

  const canSubmit = Boolean(selectedFile || keyword.trim());
  const showSuggestions =
    !isSubmitting && (Boolean(selectedFile) || keyword.trim().length >= 2);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        onChange={handleCameraFileChange}
        className="hidden"
      />

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative w-full max-w-3xl bg-white rounded-xs shadow-2xl overflow-hidden z-10 my-auto border transition-colors animate-in fade-in zoom-in-95 duration-200 ${
          isDragging ? 'border-black ring-2 ring-black' : 'border-neutral-200'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200 bg-black text-white">
          <div className="flex items-center gap-2.5">
            <span className="text-sm font-black uppercase tracking-wider">
              TÌM KIẾM SẢN PHẨM
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-neutral-300 font-normal">
              <ClipboardPaste size={12} /> Hỗ trợ dán ảnh (Ctrl + V)
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-neutral-400 hover:text-white transition-colors cursor-pointer"
            aria-label="Đóng tìm kiếm"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 max-h-[78vh] overflow-y-auto">
          {/* Main Search Form */}
          <form onSubmit={handleSubmitSearch} className="space-y-3">
            <div className="relative flex items-center">
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder={
                  selectedFile
                    ? 'Nhập thêm mô tả sản phẩm (VD: màu đen, nam, cổ tròn...) rồi nhấn Tìm'
                    : 'Nhập tên sản phẩm hoặc nhấn Ctrl + V để dán ảnh...'
                }
                className="w-full py-3.5 pl-11 pr-36 sm:pr-44 text-sm bg-neutral-50 border border-neutral-300 rounded-xs focus:outline-none focus:border-black transition-colors"
                autoFocus={!selectedFile}
              />
              <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />

              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                {keyword && (
                  <button
                    type="button"
                    onClick={() => setKeyword('')}
                    className="p-1 text-neutral-400 hover:text-black cursor-pointer"
                    aria-label="Xóa từ khóa"
                  >
                    <X size={15} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 bg-neutral-200 hover:bg-neutral-300 text-neutral-800 hover:text-black rounded-xs transition-colors text-xs font-bold cursor-pointer"
                  title="Tải ảnh lên (hoặc nhấn Ctrl+V để dán ảnh)"
                >
                  <Camera size={16} />
                  <span className="hidden sm:inline text-[11px] uppercase tracking-wider font-semibold">
                    Ảnh
                  </span>
                </button>

                <button
                  type="submit"
                  disabled={isSubmitting || !canSubmit}
                  className="px-3.5 py-1.5 bg-black text-white hover:bg-neutral-800 text-xs font-black uppercase tracking-wider rounded-xs disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {isSubmitting ? 'Đang tìm...' : 'Tìm'}
                </button>
              </div>
            </div>

            {/* ACTIVE IMAGE PREVIEW + DESCRIPTION INPUT */}
            {selectedFile && previewUrl && (
              <div className="p-3.5 border border-neutral-300 bg-neutral-50 rounded-xs flex flex-col sm:flex-row gap-4 items-start sm:items-center">
                <div className="relative w-20 h-24 shrink-0 bg-neutral-200 overflow-hidden rounded-xs border border-neutral-300">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={previewUrl} alt="Ảnh tìm kiếm" className="w-full h-full object-cover" />
                </div>

                <div className="flex-1 w-full space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
                      <ImageIcon size={15} /> Đã chọn hình ảnh tìm kiếm
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => cameraInputRef.current?.click()}
                        className="text-xs font-semibold text-neutral-700 hover:text-black flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw size={12} /> Đổi ảnh
                      </button>
                      <button
                        type="button"
                        onClick={handleClearImage}
                        className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                      >
                        Xóa ảnh
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-neutral-600 block mb-1">
                      Mô tả thêm về sản phẩm (tùy chọn — màu sắc, giới tính, kiểu dáng...):
                    </label>
                    <div className="flex gap-2">
                      <input
                        ref={descriptionInputRef}
                        type="text"
                        value={keyword}
                        onChange={(e) => setKeyword(e.target.value)}
                        placeholder="Ví dụ: màu đen, áo nam, form rộng..."
                        className="flex-1 text-xs px-3 py-2 bg-white border border-neutral-300 rounded-xs focus:outline-none focus:border-black"
                      />
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="px-4 py-2 bg-black text-white hover:bg-neutral-800 text-xs font-bold uppercase tracking-wider rounded-xs transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        {isSubmitting ? 'Đang tìm...' : 'Tìm kiếm'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </form>

          {/* LIVE SEARCH SUGGESTIONS (BOTH TEXT & IMAGE/HYBRID) */}
          {showSuggestions && (
            <div className="mt-4 border border-neutral-200 rounded-xs overflow-hidden bg-white">
              {loadingSuggestions ? (
                <div className="py-6 flex items-center justify-center gap-2 text-xs text-neutral-500">
                  <Loader2 size={16} className="animate-spin text-black" />
                  <span>
                    {selectedFile
                      ? 'Đang phân tích ảnh và tìm sản phẩm gợi ý...'
                      : 'Đang tìm gợi ý...'}
                  </span>
                </div>
              ) : suggestions.length === 0 ? (
                <div className="py-6 text-center text-xs text-neutral-500">
                  {selectedFile
                    ? 'Không tìm thấy sản phẩm tương đồng. Hãy thử ảnh khác hoặc điều chỉnh mô tả.'
                    : `Không tìm thấy sản phẩm phù hợp cho "${keyword.trim()}"`}
                </div>
              ) : (
                <>
                  <div className="px-4 py-2 bg-neutral-50 border-b border-neutral-200 flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                      {selectedFile
                        ? keyword.trim()
                          ? `Gợi ý theo ảnh & mô tả (${suggestionTotal})`
                          : `Gợi ý sản phẩm giống ảnh (${suggestionTotal})`
                        : `Gợi ý sản phẩm (${suggestionTotal})`}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSubmitSearch()}
                      className="text-xs font-bold text-black hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      Xem tất cả <ArrowRight size={12} />
                    </button>
                  </div>

                  <div className="divide-y divide-neutral-100">
                    {suggestions.map((item) => {
                      const img =
                        item.primaryImageUrl ||
                        'https://images.unsplash.com/photo-1521572267360-ee0c2909d518?w=200';
                      const hasDiscount = Boolean(
                        item.discountPrice && item.discountPrice < item.basePrice
                      );
                      return (
                        <Link
                          key={item.id}
                          href={`/products/${item.id}`}
                          onClick={onClose}
                          className="flex items-center gap-3.5 px-4 py-2.5 hover:bg-neutral-50 transition-colors"
                        >
                          <div className="w-11 h-14 bg-neutral-100 rounded-xs overflow-hidden border border-neutral-200 shrink-0">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={img} alt={item.name} className="w-full h-full object-cover" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold text-neutral-900 truncate">{item.name}</p>
                            <p className="text-[11px] text-neutral-500 truncate mt-0.5">
                              {item.brand?.name || item.category?.name || 'SEEME'}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p
                              className={`text-xs font-black ${
                                hasDiscount ? 'text-red-600' : 'text-neutral-900'
                              }`}
                            >
                              {formatPrice(hasDiscount ? item.discountPrice : item.basePrice)}
                            </p>
                            {hasDiscount && (
                              <p className="text-[10px] text-neutral-400 line-through">
                                {formatPrice(item.basePrice)}
                              </p>
                            )}
                          </div>
                        </Link>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSubmitSearch()}
                    className="w-full py-3 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {selectedFile
                      ? keyword.trim()
                        ? `Xem tất cả ${suggestionTotal} kết quả cho ảnh & "${keyword.trim()}"`
                        : `Xem tất cả ${suggestionTotal} sản phẩm tương đồng với ảnh`
                      : `Xem tất cả ${suggestionTotal} kết quả cho "${keyword.trim()}"`}
                    <ArrowRight size={14} />
                  </button>
                </>
              )}
            </div>
          )}

          {/* Popular tags when input & image are empty */}
          {!showSuggestions && !isSubmitting && !selectedFile && (
            <div className="mt-6 space-y-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-neutral-400 mb-2">
                  TÌM KIẾM PHỔ BIẾN:
                </p>
                <div className="flex flex-wrap gap-2">
                  {POPULAR_TAGS.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => {
                        setKeyword(tag);
                        router.push(`/search?keyword=${encodeURIComponent(tag)}`);
                        onClose();
                      }}
                      className="px-3 py-1.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 text-xs font-semibold rounded-xs transition-colors cursor-pointer"
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>

              <div
                onClick={() => cameraInputRef.current?.click()}
                className="border border-dashed border-neutral-300 hover:border-black bg-neutral-50/70 hover:bg-neutral-100/60 transition-colors rounded-xs p-4 flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-white border border-neutral-200 flex items-center justify-center text-neutral-700 shrink-0">
                    <Camera size={16} />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-neutral-900">
                      Tìm kiếm bằng hình ảnh sản phẩm
                    </p>
                    <p className="text-[11px] text-neutral-500 mt-0.5">
                      Nhấn để chọn ảnh từ máy, kéo thả ảnh vào đây, hoặc nhấn <strong className="text-neutral-700">Ctrl + V</strong> để dán ảnh vừa copy
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-bold uppercase tracking-wider px-3 py-1.5 bg-white border border-neutral-300 rounded-xs shrink-0 hidden sm:inline-block">
                  Tải ảnh lên
                </span>
              </div>
            </div>
          )}

          {/* Submitting state */}
          {isSubmitting && (
            <div className="py-10 flex flex-col items-center justify-center space-y-3">
              <Loader2 size={28} className="animate-spin text-neutral-900" />
              <p className="text-xs font-bold uppercase tracking-wider text-neutral-600">
                Đang mở trang kết quả tìm kiếm...
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
