export interface UserResponse {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  avatarUrl: string;
  status: string; // ACTIVE, INACTIVE, DELETED
  roleId: number;
  roleName?: string;
  updatedAt: string;
  createdAt: string;
}

export interface UserAddressResponse {
  id: number;
  userId: number;
  receiverName: string;
  receiverPhone: string;
  province: string;
  district: string;
  ward: string;
  streetAddress: string;
  isDefault: boolean;
}

export interface UserCreateRequest {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  roleId: number;
  status?: 'ACTIVE' | 'INACTIVE';
}

export interface UserUpdateRequest {
  email: string;
  fullName: string;
  phone?: string;
  roleId?: number;
  status?: 'ACTIVE' | 'INACTIVE';
}