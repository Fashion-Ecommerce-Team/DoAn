import apiClient from '@/config/axios';
import { ApiResponse, RoleResponse, RoleRequest } from '../types';

const BASE_URL = '/admin/roles';

export const getRoles = async () => {
  const response = await apiClient.get<ApiResponse<RoleResponse[]>>(BASE_URL);
  return response.data.data;
};

export const getRoleById = async (id: number) => {
  const response = await apiClient.get<ApiResponse<RoleResponse>>(`${BASE_URL}/${id}`);
  return response.data.data;
};

export const createRole = async (data: RoleRequest) => {
  const response = await apiClient.post<ApiResponse<RoleResponse>>(BASE_URL, data);
  return response.data.data;
};

export const updateRole = async (id: number, data: RoleRequest) => {
  const response = await apiClient.put<ApiResponse<RoleResponse>>(`${BASE_URL}/${id}`, data);
  return response.data.data;
};

export const updateRoleStatus = async (id: number, status: string) => {
  const response = await apiClient.patch<ApiResponse<void>>(`${BASE_URL}/${id}/status`, { status });
  return response.data;
};

export const deleteRole = async (id: number) => {
  await apiClient.delete(`${BASE_URL}/${id}`);
};