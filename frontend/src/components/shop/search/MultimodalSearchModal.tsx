'use client';

import React, { useState, useRef, useEffect } from 'react';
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

const formatPrice = (price?: number | null) => {
  if (!price) return '0₫';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(price);
};

export default function MultimodalSearchModal({ isOpen, onClose }: MultimodalSearchModalProps) {
  const router = useRouter();
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [keyword, setKeyword] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [hybridKeyword, setHybridKeyword] = useState('');
  const [imageWeight] = useState(0.7);
  const [isImageSearchActive, setIsImageSearchActive] = useState(false);

  const [isLoading, setIsLoading] = useState(false);

  // Live autocomplete suggestions
  const [suggestions, setSuggestions] = useState<ProductSummary[]>([]);
  const [suggestionTotal, setSuggestionTotal] = useState(0);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);

  useEffect(() => {
    if (!isOpen || isImageSearchActive) return;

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
        if ((err as { name?: string })?.name !== 'CanceledError' && (err as { code?: string })?.code !== 'ERR_CANCELED') {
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
  }, [keyword, isOpen, isImageSearchActive]);

  if (!isOpen) return null;

  const handleTextSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const q = keyword.trim();
    if (!q) return;
    router.push(`/search?keyword=${encodeURIComponent(q)}`);
    onClose();
  };

  const runVisualSearchAndNavigate = async (file: File, extraKeyword: string) => {
    setIsLoading(true);
    try {
      const previewDataUrl = await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(file);
      });

      const formData = new FormData();
      formData.append('file', file);

      const kw = extraKeyword.trim();
      const mode: 'image' | 'hybrid' = kw ? 'hybrid' : 'image';
      let endpoint = '/products/search/image?size=100';
      if (kw) {
        endpoint = '/products/search/hybrid?size=100';
        formData.append('keyword', kw);
        formData.append('imageWeight', imageWeight.toString());
      }

      const response = await apiClient.post<ApiResponse<PageResponse<ProductSummary>>>(endpoint, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const results = response.data?.data?.content || [];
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
        ? `/search?mode=hybrid&keyword=${encodeURIComponent(kw)}`
        : `/search?mode=image&ts=${Date.now()}`;
      router.push(targetUrl);
      onClose();
      toast.success(`Đã tìm thấy ${results.length} sản phẩm phù hợp!`);
    } catch {
      toast.error('Không thể tìm kiếm bằng ảnh lúc này, vui lòng thử ảnh khác!');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCameraFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Vui lòng chọn tệp hình ảnh (JPG, PNG, WEBP)!');
      return;
    }

    setSelectedFile(file);
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setIsImageSearchActive(true);

    await runVisualSearchAndNavigate(file, hybridKeyword || keyword);
  };

  const handleRefineWithHybrid = async () => {
    if (!selectedFile) return;
    await runVisualSearchAndNavigate(selectedFile, hybridKeyword);
  };

  const handleClearImage = () => {
    setSelectedFile(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setIsImageSearchActive(false);
    setHybridKeyword('');
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const showSuggestions = !isImageSearchActive && !isLoading && keyword.trim().length >= 2;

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

      <div className="relative w-full max-w-3xl bg-white rounded-xs shadow-2xl overflow-hidden z-10 my-auto border border-neutral-200 animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200 bg-black text-white">
          <span className="text-sm font-black uppercase tracking-wider">
            TÌM KIẾM SẢN PHẨM
          </span>
          <button
            onClick={onClose}
            className="p-1.5 text-neutral-400 hover:text-white transition-colors"
            aria-label="Đóng tìm kiếm"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 max-h-[75vh] overflow-y-auto">
          <form onSubmit={handleTextSearch} className="relative flex items-center">
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Nhập tên sản phẩm cần tìm..."
              className="w-full py-3.5 pl-11 pr-36 sm:pr-44 text-sm bg-neutral-50 border border-neutral-300 rounded-xs focus:outline-none focus:border-black transition-colors"
              autoFocus={!isImageSearchActive}
            />
            <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />

            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
              {keyword && (
                <button
                  type="button"
                  onClick={() => setKeyword('')}
                  className="p-1 text-neutral-400 hover:text-black"
                  aria-label="Xóa từ khóa"
                >
                  <X size={15} />
                </button>
              )}
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="flex items-center gap-1.5 px-2.5 py-1.5 bg-neutral-200 hover:bg-neutral-300 text-neutral-800 hover:text-black rounded-xs transition-colors text-xs font-bold cursor-pointer"
                title="Tìm kiếm bằng hình ảnh"
              >
                <Camera size={16} />
                <span className="hidden sm:inline text-[11px] uppercase tracking-wider font-semibold">Ảnh</span>
              </button>

              <button
                type="submit"
                disabled={isLoading || !keyword.trim()}
                className="px-3.5 py-1.5 bg-black text-white hover:bg-neutral-800 text-xs font-black uppercase tracking-wider rounded-xs disabled:opacity-50 transition-colors cursor-pointer"
              >
                Tìm
              </button>
            </div>
          </form>

          {/* LIVE SEARCH SUGGESTIONS */}
          {showSuggestions && (
            <div className="mt-4 border border-neutral-200 rounded-xs overflow-hidden bg-white">
              {loadingSuggestions ? (
                <div className="py-6 flex items-center justify-center gap-2 text-xs text-neutral-500">
                  <Loader2 size={16} className="animate-spin text-black" />
                  <span>Đang tìm gợi ý...</span>
                </div>
              ) : suggestions.length === 0 ? (
                <div className="py-6 text-center text-xs text-neutral-500">
                  Không tìm thấy sản phẩm phù hợp cho &quot;{keyword.trim()}&quot;
                </div>
              ) : (
                <>
                  <div className="px-4 py-2 bg-neutral-50 border-b border-neutral-200 flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                      Gợi ý sản phẩm ({suggestionTotal})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleTextSearch()}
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
                      const hasDiscount = Boolean(item.discountPrice && item.discountPrice < item.basePrice);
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
                            <p className={`text-xs font-black ${hasDiscount ? 'text-red-600' : 'text-neutral-900'}`}>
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
                    onClick={() => handleTextSearch()}
                    className="w-full py-3 bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    Xem tất cả {suggestionTotal} kết quả cho &quot;{keyword.trim()}&quot;
                    <ArrowRight size={14} />
                  </button>
                </>
              )}
            </div>
          )}

          {/* ACTIVE IMAGE SEARCH PREVIEW */}
          {isImageSearchActive && previewUrl && (
            <div className="mt-4 p-4 border border-neutral-300 bg-neutral-50 rounded-xs flex flex-col sm:flex-row gap-4">
              <div className="relative w-24 h-28 sm:w-28 sm:h-32 shrink-0 bg-neutral-200 overflow-hidden rounded-xs border border-neutral-300">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={previewUrl} alt="Ảnh tìm kiếm" className="w-full h-full object-cover" />
              </div>

              <div className="flex-1 flex flex-col justify-between space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
                    <ImageIcon size={15} /> Tìm kiếm bằng hình ảnh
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

                <div className="pt-2 border-t border-neutral-200">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block mb-1">
                    Thêm mô tả (tùy chọn):
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={hybridKeyword}
                      onChange={(e) => setHybridKeyword(e.target.value)}
                      placeholder="Ví dụ: màu đen, nam..."
                      className="flex-1 text-xs p-2 bg-white border border-neutral-300 rounded-xs focus:outline-none focus:border-black"
                    />
                    <button
                      type="button"
                      onClick={handleRefineWithHybrid}
                      disabled={isLoading}
                      className="px-3 py-2 bg-neutral-900 text-white hover:bg-black text-xs font-bold uppercase rounded-xs cursor-pointer"
                    >
                      Tìm lại
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Popular tags when input is empty */}
          {!showSuggestions && !isLoading && !isImageSearchActive && (
            <div className="mt-6">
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
          )}

          {/* Loading */}
          {isLoading && (
            <div className="py-12 flex flex-col items-center justify-center space-y-3">
              <Loader2 size={28} className="animate-spin text-neutral-900" />
              <p className="text-xs font-bold uppercase tracking-wider text-neutral-600">
                Đang tìm kiếm sản phẩm...
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
