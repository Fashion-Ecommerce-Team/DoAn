export interface RoleResponse {
  id: number;
  name: string;
  description?: string;
  status: string; // ACTIVE | INACTIVE
  userCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface RoleRequest {
  name: string;
  description?: string;
  status?: 'ACTIVE' | 'INACTIVE';
}