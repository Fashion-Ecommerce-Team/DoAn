import apiClient from '@/config/axios';
import {
  ApiResponse,
  PageResponse,
  BannerPosition,
  BannerStatus,
  BannerResponse,
  BannerRequest,
} from '../types';

const ADMIN_BASE_URL = '/admin/banners';
const PUBLIC_BASE_URL = '/banners';

export const getBanners = async (
  page: number = 0,
  size: number = 10,
  search?: string,
  status?: string,
  position?: string
): Promise<PageResponse<BannerResponse>> => {
  const params: Record<string, string | number> = { page, size };
  const trimmedSearch = search?.trim();
  if (trimmedSearch) params.search = trimmedSearch;
  if (status && status !== 'ALL') params.status = status;
  if (position && position !== 'ALL') params.position = position;

  const response = await apiClient.get<ApiResponse<PageResponse<BannerResponse>>>(ADMIN_BASE_URL, {
    params,
  });
  return response.data.data;
};

export const getBannerById = async (id: number): Promise<BannerResponse> => {
  const response = await apiClient.get<ApiResponse<BannerResponse>>(`${ADMIN_BASE_URL}/${id}`);
  return response.data.data;
};

export const createBanner = async (data: BannerRequest): Promise<BannerResponse> => {
  const response = await apiClient.post<ApiResponse<BannerResponse>>(ADMIN_BASE_URL, data);
  return response.data.data;
};

export const updateBanner = async (id: number, data: BannerRequest): Promise<BannerResponse> => {
  const response = await apiClient.put<ApiResponse<BannerResponse>>(
    `${ADMIN_BASE_URL}/${id}`,
    data
  );
  return response.data.data;
};

export const updateBannerStatus = async (
  id: number,
  status: BannerStatus | string
): Promise<void> => {
  await apiClient.patch(`${ADMIN_BASE_URL}/${id}/status`, { status });
};

export const deleteBanner = async (id: number): Promise<void> => {
  await apiClient.delete(`${ADMIN_BASE_URL}/${id}`);
};

export const getActiveBanners = async (
  position: BannerPosition = 'HERO'
): Promise<BannerResponse[]> => {
  const response = await apiClient.get<ApiResponse<BannerResponse[]>>(PUBLIC_BASE_URL, {
    params: { position },
  });
  return response.data?.data || [];
};

export const publicBannerApi = {
  getActive: getActiveBanners,
};
