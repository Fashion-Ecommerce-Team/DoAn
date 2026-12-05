import apiClient from '@/config/axios';
import {
  ApiResponse,
  PageResponse,
  ContactMessageResponse,
  ContactStatsResponse,
  ContactStatus,
} from '../types';

const ADMIN_BASE_URL = '/admin/contacts';

export const getAdminContacts = async (
  page: number = 0,
  size: number = 10,
  status?: string,
  search?: string
): Promise<PageResponse<ContactMessageResponse>> => {
  const params: Record<string, string | number> = { page, size };
  if (status && status !== 'ALL') params.status = status;
  if (search?.trim()) params.search = search.trim();

  const res = await apiClient.get<ApiResponse<PageResponse<ContactMessageResponse>>>(
    ADMIN_BASE_URL,
    { params }
  );
  return res.data.data;
};

export const getAdminContactStats = async (): Promise<ContactStatsResponse> => {
  const res = await apiClient.get<ApiResponse<ContactStatsResponse>>(`${ADMIN_BASE_URL}/stats`);
  return res.data.data;
};

export const getAdminContactById = async (id: number): Promise<ContactMessageResponse> => {
  const res = await apiClient.get<ApiResponse<ContactMessageResponse>>(`${ADMIN_BASE_URL}/${id}`);
  return res.data.data;
};

export const replyAdminContact = async (
  id: number,
  reply: string
): Promise<{ message: string; data: ContactMessageResponse }> => {
  const res = await apiClient.post<ApiResponse<ContactMessageResponse>>(
    `${ADMIN_BASE_URL}/${id}/reply`,
    { reply }
  );
  return {
    message: res.data.message || 'Đã gửi phản hồi thành công!',
    data: res.data.data,
  };
};

export const updateAdminContactStatus = async (
  id: number,
  status: ContactStatus | string
): Promise<ContactMessageResponse> => {
  const res = await apiClient.patch<ApiResponse<ContactMessageResponse>>(
    `${ADMIN_BASE_URL}/${id}/status`,
    { status }
  );
  return res.data.data;
};

export const deleteAdminContact = async (id: number): Promise<void> => {
  await apiClient.delete(`${ADMIN_BASE_URL}/${id}`);
};
