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
};
