import apiClient from '@/config/axios';
import { ApiResponse, PageResponse } from '@/types/response.type';

export interface WishlistItem {
  wishlistId: number;
  productId: number;
  name: string;
  slug: string;
  basePrice: number;
  discountPrice?: number | null;
  primaryImageUrl?: string | null;
  categoryName?: string | null;
  brandName?: string | null;
  inStock: boolean;
  addedAt?: string;
}

const WISHLIST_STORAGE_KEY = 'seeme_wishlist_items';

function hasAuthToken(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(localStorage.getItem('token'));
}

function getLocalWishlist(): WishlistItem[] {
  if (!hasAuthToken()) return [];
  try {
    const raw = localStorage.getItem(WISHLIST_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalWishlist(items: WishlistItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new Event('wishlist_updated'));
  } catch {
    // ignore
  }
}

export function clearLocalWishlist(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(WISHLIST_STORAGE_KEY);
    window.dispatchEvent(new Event('wishlist_updated'));
  } catch {
    // ignore
  }
}

export const wishlistApi = {
  clearLocalWishlist,

  // Lấy danh sách wishlist (chỉ dành cho người dùng đã đăng nhập)
  async getWishlist(page = 0, size = 50): Promise<PageResponse<WishlistItem>> {
    if (!hasAuthToken()) {
      clearLocalWishlist();
      return {
        content: [],
        pageNo: page,
        pageSize: size,
        totalElements: 0,
        totalPages: 0,
        last: true,
      };
    }

    const response = await apiClient.get<ApiResponse<PageResponse<WishlistItem>>>('/wishlists', {
      params: { page, size },
    });
    const data = response.data?.data;
    if (data && data.content) {
      saveLocalWishlist(data.content);
      return data;
    }

    return {
      content: [],
      pageNo: page,
      pageSize: size,
      totalElements: 0,
      totalPages: 0,
      last: true,
    };
  },

  // Thêm vào wishlist (yêu cầu đăng nhập)
  async addToWishlist(productId: number, _productData?: Partial<WishlistItem>): Promise<WishlistItem> {
    if (!hasAuthToken()) {
      throw new Error('AUTH_REQUIRED');
    }

    const response = await apiClient.post<ApiResponse<WishlistItem>>('/wishlists', { productId });
    const resultItem = response.data?.data;
    if (!resultItem) {
      throw new Error('Không thể thêm vào danh sách yêu thích');
    }

    const local = getLocalWishlist();
    if (!local.some((item) => item.productId === productId)) {
      saveLocalWishlist([resultItem, ...local]);
    }

    return resultItem;
  },

  // Xóa khỏi wishlist
  async removeFromWishlist(productId: number): Promise<void> {
    if (!hasAuthToken()) {
      clearLocalWishlist();
      return;
    }

    await apiClient.delete<ApiResponse<void>>(`/wishlists/${productId}`);
    const local = getLocalWishlist();
    saveLocalWishlist(local.filter((item) => item.productId !== productId));
  },

  // Kiểm tra trạng thái đã yêu thích hay chưa
  async checkWishlist(productId: number): Promise<boolean> {
    if (!hasAuthToken()) {
      return false;
    }

    const local = getLocalWishlist();
    if (local.some((item) => item.productId === productId)) {
      return true;
    }

    try {
      const response = await apiClient.get<ApiResponse<{ inWishlist: boolean }>>(`/wishlists/check/${productId}`);
      const inWishlist = !!response.data?.data?.inWishlist;
      if (inWishlist && !local.some((i) => i.productId === productId)) {
        saveLocalWishlist([
          ...local,
          {
            wishlistId: Date.now(),
            productId,
            name: '',
            slug: '',
            basePrice: 0,
            inStock: true,
          },
        ]);
      }
      return inWishlist;
    } catch {
      return false;
    }
  },

  // Lấy toàn bộ ID sản phẩm đã yêu thích (chỉ trả về khi đã đăng nhập)
  getLocalWishlistIds(): number[] {
    if (!hasAuthToken()) return [];
    return getLocalWishlist().map((i) => i.productId);
  },
};
