import apiClient from '@/config/axios';
import { ApiResponse, PageResponse, BannerResponse, BannerRequest } from '../types';

const BASE_URL = '/admin/banners';

export const getBanners = async (
  page: number = 0,
  size: number = 10,
  search?: string,
  status?: string,
  position?: string
) => {
  const params = new URLSearchParams();
  params.append('page', page.toString());
  params.append('size', size.toString());
  if (search) params.append('search', search);
  if (status && status !== 'ALL') params.append('status', status);
  if (position && position !== 'ALL') params.append('position', position);

  const response = await apiClient.get<ApiResponse<PageResponse<BannerResponse>>>(
    `${BASE_URL}?${params.toString()}`
  );
  return response.data.data;
};

export const getBannerById = async (id: number) => {
  const response = await apiClient.get<ApiResponse<BannerResponse>>(`${BASE_URL}/${id}`);
  return response.data.data;
};

export const createBanner = async (data: BannerRequest) => {
  const response = await apiClient.post<ApiResponse<BannerResponse>>(BASE_URL, data);
  return response.data.data;
};

export const updateBanner = async (id: number, data: BannerRequest) => {
  const response = await apiClient.put<ApiResponse<BannerResponse>>(`${BASE_URL}/${id}`, data);
  return response.data.data;
};

export const updateBannerStatus = async (id: number, status: string) => {
  await apiClient.patch(`${BASE_URL}/${id}/status`, { status });
};

export const deleteBanner = async (id: number) => {
  await apiClient.delete(`${BASE_URL}/${id}`);
import { ApiResponse, PageResponse } from '@/types/response.type';

export type BannerPosition = 'HERO' | 'SIDEBAR' | 'FOOTER';
export type BannerStatus = 'ACTIVE' | 'INACTIVE';

export interface BannerItem {
  id: number;
  title: string;
  subtitle?: string | null;
  imageUrl: string;
  cloudinaryPublicId?: string | null;
  linkUrl?: string | null;
  position: BannerPosition | string;
  displayOrder: number;
  status: BannerStatus | string;
  createdAt?: string;
  updatedAt?: string;
}

export interface BannerPayload {
  title: string;
  subtitle?: string;
  imageUrl: string;
  cloudinaryPublicId?: string;
  linkUrl?: string;
  position: BannerPosition;
  displayOrder: number;
  status: BannerStatus;
}

export const adminBannerApi = {
  async getList(params?: {
    search?: string;
    status?: string;
    position?: string;
    page?: number;
    size?: number;
  }): Promise<PageResponse<BannerItem>> {
    const res = await apiClient.get<ApiResponse<PageResponse<BannerItem>>>('/admin/banners', { params });
    return res.data.data;
  },

  async create(payload: BannerPayload): Promise<BannerItem> {
    const res = await apiClient.post<ApiResponse<BannerItem>>('/admin/banners', payload);
    return res.data.data;
  },

  async update(id: number, payload: BannerPayload): Promise<BannerItem> {
    const res = await apiClient.put<ApiResponse<BannerItem>>(`/admin/banners/${id}`, payload);
    return res.data.data;
  },

  async updateStatus(id: number, status: BannerStatus): Promise<void> {
    await apiClient.patch(`/admin/banners/${id}/status`, { status });
  },

  async delete(id: number): Promise<void> {
    await apiClient.delete(`/admin/banners/${id}`);
  },
};

export const publicBannerApi = {
  async getActive(position: BannerPosition = 'HERO'): Promise<BannerItem[]> {
    const res = await apiClient.get<ApiResponse<BannerItem[]>>('/banners', {
      params: { position },
    });
    return res.data?.data || [];
  },
};
