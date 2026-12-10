'use client';

import React, { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Search,
  Camera,
  Loader2,
  ArrowUpDown,
  RotateCcw,
  X,
  Image as ImageIcon,
} from 'lucide-react';
import apiClient from '@/config/axios';
import { ApiResponse, PageResponse } from '@/types/response.type';
import { ProductSummary } from '@/features/shop/types/product.types';
import ProductCard from '@/components/shop/product/ProductCard';
import { toast } from 'sonner';
import { VISUAL_SEARCH_STORAGE_KEY, VisualSearchState } from '@/features/shop/services/searchStorage';

const PAGE_SIZE = 24;
const HYBRID_IMAGE_WEIGHT = 0.6;

const dataUrlToFile = async (dataUrl: string, filename = 'query.png'): Promise<File> => {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], filename, { type: blob.type || 'image/png' });
};

const SORT_OPTIONS = [
  { label: 'Mới nhất', sortBy: 'createdAt', sortDir: 'desc' as const },
  { label: 'Giá: Thấp đến Cao', sortBy: 'basePrice', sortDir: 'asc' as const },
  { label: 'Giá: Cao đến Thấp', sortBy: 'basePrice', sortDir: 'desc' as const },
  { label: 'Tên: A - Z', sortBy: 'name', sortDir: 'asc' as const },
];

function SearchResultsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const mode = searchParams.get('mode') === 'image' || searchParams.get('mode') === 'hybrid'
    ? (searchParams.get('mode') as 'image' | 'hybrid')
    : 'text';
  const urlKeyword = searchParams.get('keyword') || searchParams.get('q') || '';

  const [inputKeyword, setInputKeyword] = useState(urlKeyword);
  const [products, setProducts] = useState<ProductSummary[]>([]);
  const [visualAllResults, setVisualAllResults] = useState<ProductSummary[]>([]);
  const [visualPreview, setVisualPreview] = useState<string | null>(null);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [currentPage, setCurrentPage] = useState(0);
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setInputKeyword(urlKeyword);
    setCurrentPage(0);
  }, [urlKeyword, mode]);

  // Text search loader
  const fetchTextResults = useCallback(async () => {
    if (mode !== 'text') return;
    if (!urlKeyword.trim()) {
      setProducts([]);
      setTotalElements(0);
      setTotalPages(1);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const response = await apiClient.get<ApiResponse<PageResponse<ProductSummary>>>('/products/search', {
        params: {
          keyword: urlKeyword.trim(),
          page: currentPage,
          size: PAGE_SIZE,
          sortBy,
          sortDir,
        },
      });
      const data = response.data?.data;
      setProducts(data?.content || []);
      setTotalElements(data?.totalElements || 0);
      setTotalPages(Math.max(1, data?.totalPages || 1));
    } catch {
      setProducts([]);
      setTotalElements(0);
      setTotalPages(1);
      toast.error('Không thể tải kết quả tìm kiếm');
    } finally {
      setLoading(false);
    }
  }, [mode, urlKeyword, currentPage, sortBy, sortDir]);

  // Load visual/hybrid results from sessionStorage
  useEffect(() => {
    if (mode === 'text') {
      setVisualPreview(null);
      setVisualAllResults([]);
      fetchTextResults();
      return;
    }

    setLoading(true);
    try {
      const raw = typeof window !== 'undefined' ? sessionStorage.getItem(VISUAL_SEARCH_STORAGE_KEY) : null;
      if (raw) {
        const parsed: VisualSearchState = JSON.parse(raw);
        const list = parsed.results || [];
        setVisualAllResults(list);
        setVisualPreview(parsed.previewDataUrl || null);
        setTotalElements(list.length);
        setTotalPages(Math.max(1, Math.ceil(list.length / PAGE_SIZE)));
      } else {
        setVisualAllResults([]);
        setVisualPreview(null);
        setTotalElements(0);
        setTotalPages(1);
      }
    } catch {
      setVisualAllResults([]);
      setTotalElements(0);
      setTotalPages(1);
    } finally {
      setLoading(false);
    }
  }, [mode, urlKeyword, fetchTextResults]);

  // Paginate visual results on client
  useEffect(() => {
    if (mode === 'text') return;
    const start = currentPage * PAGE_SIZE;
    setProducts(visualAllResults.slice(start, start + PAGE_SIZE));
  }, [mode, visualAllResults, currentPage]);

  const runVisualSearchOnPage = useCallback(
    async (file: File, extraKeyword: string) => {
      setLoading(true);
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
        const nextMode: 'image' | 'hybrid' = kw ? 'hybrid' : 'image';
        let endpoint = '/products/search/image?size=100';
        if (kw) {
          endpoint = '/products/search/hybrid?size=100';
          formData.append('keyword', kw);
          formData.append('imageWeight', HYBRID_IMAGE_WEIGHT.toString());
        }

        const response = await apiClient.post<ApiResponse<PageResponse<ProductSummary>>>(
          endpoint,
          formData,
          { headers: { 'Content-Type': 'multipart/form-data' } }
        );
        const results = response.data?.data?.content || [];

        const state: VisualSearchState = {
          mode: nextMode,
          keyword: kw || undefined,
          previewDataUrl,
          results,
          totalElements: results.length,
        };
        sessionStorage.setItem(VISUAL_SEARCH_STORAGE_KEY, JSON.stringify(state));
        setVisualAllResults(results);
        setVisualPreview(previewDataUrl);
        setTotalElements(results.length);
        setTotalPages(Math.max(1, Math.ceil(results.length / PAGE_SIZE)));
        setCurrentPage(0);

        const targetUrl = kw
          ? `/search?mode=hybrid&keyword=${encodeURIComponent(kw)}&ts=${Date.now()}`
          : `/search?mode=image&ts=${Date.now()}`;
        router.push(targetUrl);
        if (results.length > 0) {
          toast.success(`Đã tìm thấy ${results.length} sản phẩm phù hợp!`);
        } else {
          toast.info('Không tìm thấy sản phẩm thời trang nào phù hợp với hình ảnh này!');
        }
      } catch {
        toast.error('Không thể tìm kiếm bằng hình ảnh, vui lòng thử lại!');
      } finally {
        setLoading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    },
    [router]
  );

  const handleSubmitTextSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = inputKeyword.trim();

    // Nếu đang có ảnh truy vấn, cho phép nhập thêm mô tả và kết hợp tìm kiếm (Hybrid)
    if (mode !== 'text' && visualPreview) {
      const file = await dataUrlToFile(visualPreview, 'visual-query.png');
      await runVisualSearchOnPage(file, q);
      return;
    }

    if (!q) return;
    router.push(`/search?keyword=${encodeURIComponent(q)}`);
  };

  const handleNewImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WEBP)!');
      return;
    }
    await runVisualSearchOnPage(file, inputKeyword);
  };

  const handleInputPaste = async (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((item) => item.type.startsWith('image/'));
    const pastedFile =
      imgItem?.getAsFile() ||
      Array.from(e.clipboardData?.files || []).find((f) => f.type.startsWith('image/')) ||
      null;
    if (pastedFile) {
      e.preventDefault();
      const namedFile =
        pastedFile.name && pastedFile.name.trim()
          ? pastedFile
          : new File([pastedFile], `clipboard-${Date.now()}.png`, {
              type: pastedFile.type || 'image/png',
            });
      toast.info('Đang tìm sản phẩm từ ảnh vừa dán...');
      await runVisualSearchOnPage(namedFile, inputKeyword);
    }
  };

  return (
    <div className="min-h-screen bg-white">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleNewImageUpload}
        className="hidden"
      />

      {/* Header & Search Bar */}
      <div className="border-b border-neutral-200 bg-neutral-50/70 py-8 sm:py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <div className="flex items-center gap-2 text-xs font-sans font-medium tracking-wide text-neutral-500">
            <Link href="/" className="hover:text-black transition-colors">Trang chủ</Link>
            <span className="text-neutral-300">/</span>
            <span className="text-neutral-900 font-semibold">Kết quả tìm kiếm</span>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-neutral-950">
                {mode === 'image'
                  ? 'SẢN PHẨM TƯƠNG ĐỒNG VỚI ẢNH'
                  : mode === 'hybrid'
                  ? `KẾT QUẢ CHO "${urlKeyword}"`
                  : urlKeyword
                  ? `KẾT QUẢ CHO "${urlKeyword}"`
                  : 'TÌM KIẾM SẢN PHẨM'}
              </h1>
              <p className="text-xs text-neutral-500 mt-1.5 font-sans font-medium tracking-wide">
                {totalElements.toLocaleString('vi-VN')} sản phẩm phù hợp
              </p>
            </div>

            {/* Inline Search + Camera Bar */}
            <form onSubmit={handleSubmitTextSearch} className="relative flex items-center w-full lg:max-w-md">
              <Search size={16} className="absolute left-3.5 text-neutral-400" />
              <input
                type="text"
                value={inputKeyword}
                onChange={(e) => setInputKeyword(e.target.value)}
                onPaste={handleInputPaste}
                placeholder={
                  mode !== 'text' && visualPreview
                    ? 'Nhập thêm mô tả cho ảnh (hoặc dán ảnh mới Ctrl+V)...'
                    : 'Tìm sản phẩm hoặc dán ảnh (Ctrl+V)...'
                }
                className="w-full py-2.5 pl-10 pr-32 text-xs bg-white border border-neutral-300 rounded-xs focus:outline-none focus:border-black"
              />
              <div className="absolute right-1.5 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2.5 py-1.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-xs text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  title="Tìm bằng hình ảnh"
                >
                  <Camera size={14} /> Ảnh
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-black hover:bg-neutral-800 text-white rounded-xs text-[11px] font-black uppercase cursor-pointer"
                >
                  Tìm
                </button>
              </div>
            </form>
          </div>

          {/* Visual Query Preview Banner */}
          {mode !== 'text' && visualPreview && (
            <div className="p-3.5 bg-white border border-neutral-200 rounded-xs flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-14 h-16 rounded-xs overflow-hidden border border-neutral-200 bg-neutral-100 shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={visualPreview} alt="Ảnh truy vấn" className="w-full h-full object-cover" />
                </div>
                <div className="text-xs">
                  <p className="font-bold text-neutral-900 flex items-center gap-1.5">
                    <ImageIcon size={14} /> Ảnh đang dùng để tìm kiếm
                  </p>
                  <p className="text-neutral-500 mt-0.5">
                    Hiển thị các sản phẩm giống với ảnh nhất.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 border border-neutral-300 hover:border-black text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw size={13} /> Đổi ảnh khác
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sessionStorage.removeItem(VISUAL_SEARCH_STORAGE_KEY);
                    if (inputKeyword.trim()) {
                      router.push(`/search?keyword=${encodeURIComponent(inputKeyword.trim())}`);
                    } else {
                      router.push('/products');
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-red-600 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <X size={13} /> Bỏ ảnh tìm kiếm
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Results Body */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {mode === 'text' && totalElements > 0 && (
          <div className="flex items-center justify-between mb-6 pb-4 border-b border-neutral-100">
            <span className="text-xs text-neutral-500">
              Hiển thị trang <strong className="text-black">{currentPage + 1}</strong> / {totalPages}
            </span>
            <div className="flex items-center bg-white border border-neutral-300 px-3 py-1.5 rounded-xs">
              <ArrowUpDown size={13} className="text-neutral-500 mr-2" />
              <select
                value={`${sortBy}:${sortDir}`}
                onChange={(e) => {
                  const [sb, sd] = e.target.value.split(':');
                  setSortBy(sb);
                  setSortDir(sd as 'asc' | 'desc');
                  setCurrentPage(0);
                }}
                className="text-xs font-bold uppercase bg-transparent text-neutral-900 focus:outline-none cursor-pointer"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={`${opt.sortBy}:${opt.sortDir}`} value={`${opt.sortBy}:${opt.sortDir}`}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3">
            <Loader2 size={30} className="animate-spin text-black" />
            <p className="text-xs font-sans font-medium uppercase tracking-wider text-neutral-500">
              Đang tìm kiếm sản phẩm phù hợp...
            </p>
          </div>
        ) : products.length === 0 ? (
          <div className="py-20 text-center border-2 border-dashed border-neutral-200 rounded-xs space-y-3">
            <Search size={36} className="mx-auto text-neutral-300" />
            <h3 className="text-base font-bold uppercase tracking-wider text-neutral-900">
              Không tìm thấy sản phẩm phù hợp
            </h3>
            <p className="text-xs text-neutral-500 max-w-md mx-auto">
              Hãy thử từ khóa khác (VD: túi nữ murcia, giày thể thao nam nike, đồng hồ casio) hoặc tải lên một bức ảnh rõ nét hơn.
            </p>
            <div className="pt-3 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-5 py-2.5 border border-black text-black hover:bg-neutral-100 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Tìm bằng hình ảnh
              </button>
              <Link
                href="/products"
                className="px-5 py-2.5 bg-black text-white hover:bg-neutral-800 text-xs font-bold uppercase tracking-wider"
              >
                Xem tất cả sản phẩm
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-10">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>

            {totalPages > 1 && (
              <div className="mt-12 pt-8 border-t border-neutral-200 flex items-center justify-center gap-2 flex-wrap">
                <button
                  onClick={() => {
                    setCurrentPage((p) => Math.max(0, p - 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  disabled={currentPage === 0}
                  className="px-3.5 py-2 border border-neutral-300 text-xs font-bold uppercase hover:bg-black hover:text-white transition-colors disabled:opacity-30 disabled:pointer-events-none rounded-xs cursor-pointer"
                >
                  Trước
                </button>
                <span className="px-3 text-xs font-sans font-semibold text-neutral-700">
                  Trang {currentPage + 1} / {totalPages}
                </span>
                <button
                  onClick={() => {
                    setCurrentPage((p) => Math.min(totalPages - 1, p + 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  disabled={currentPage >= totalPages - 1}
                  className="px-3.5 py-2 border border-neutral-300 text-xs font-bold uppercase hover:bg-black hover:text-white transition-colors disabled:opacity-30 disabled:pointer-events-none rounded-xs cursor-pointer"
                >
                  Sau
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <Loader2 size={28} className="animate-spin text-black" />
        </div>
      }
    >
      <SearchResultsContent />
    </Suspense>
  );
}
