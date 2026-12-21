'use client';

import { useEffect, useState } from 'react';
import { Shield, Plus, Lock } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@admin/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@admin/components/ui/table';
import { Button } from '@admin/components/ui/button';
import { Input } from '@admin/components/ui/input';
import { Textarea } from '@admin/components/ui/textarea';
import { Badge } from '@admin/components/ui/badge';
import { getRoles, createRole, updateRole, updateRoleStatus, deleteRole } from '@admin/services';
import { RoleResponse } from '@admin/types';
import { toast } from 'sonner';
import AdminSearchBar from '@/features/admin/components/common/AdminSearchBar';
import AdminPageHeader from '@/features/admin/components/common/AdminPageHeader';
import AdminStatusBadge from '@/features/admin/components/common/AdminStatusBadge';
import AdminConfirmDialog from '@/features/admin/components/common/AdminConfirmDialog';
import { AdminToggleButton, AdminEditButton, AdminDeleteButton } from '@/features/admin/components/common/AdminTableActions';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@admin/components/ui/dialog';
import { Label } from '@admin/components/ui/label';

const getErrorMessage = (error: unknown, fallback: string) => {
  const err = error as { response?: { data?: { message?: string; data?: Record<string, string> } } };
  const fieldErrors = err?.response?.data?.data;
  if (fieldErrors && typeof fieldErrors === 'object') {
    const first = Object.values(fieldErrors)[0];
    if (first) return String(first);
  }
  return err?.response?.data?.message || fallback;
};

export default function RolesPage() {
  const [roles, setRoles] = useState<RoleResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Dialog state
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleResponse | null>(null);
  const [formData, setFormData] = useState({ name: '', description: '', status: 'ACTIVE' });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<RoleResponse | null>(null);
  const [deleting, setDeleting] = useState(false);

  const isSystemRole = (name: string) => {
    const u = name.toUpperCase();
    return u === 'ADMIN' || u === 'USER';
  };

  const loadRoles = async () => {
    setLoading(true);
    try {
      const data = await getRoles();
      setRoles(data || []);
    } catch {
      toast.error('Lỗi khi tải danh sách vai trò');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRoles();
  }, []);

  const filteredRoles = roles.filter((role) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      role.name.toLowerCase().includes(q) ||
      (role.description && role.description.toLowerCase().includes(q))
    );
  });

  const openCreateDialog = () => {
    setEditingRole(null);
    setFormData({ name: '', description: '', status: 'ACTIVE' });
    setIsDialogOpen(true);
  };

  const openEditDialog = (role: RoleResponse) => {
    setEditingRole(role);
    setFormData({
      name: role.name,
      description: role.description || '',
      status: role.status || 'ACTIVE',
    });
    setIsDialogOpen(true);
  };

  const handleSave = async () => {
    if (!formData.name.trim()) {
      toast.error('Vui lòng nhập tên vai trò');
      return;
    }
    setSaving(true);
    try {
      if (editingRole) {
        await updateRole(editingRole.id, {
          name: formData.name.trim().toUpperCase(),
          description: formData.description.trim() || undefined,
          status: formData.status as 'ACTIVE' | 'INACTIVE',
        });
        toast.success('Cập nhật vai trò thành công');
      } else {
        await createRole({
          name: formData.name.trim().toUpperCase(),
          description: formData.description.trim() || undefined,
          status: formData.status as 'ACTIVE' | 'INACTIVE',
        });
        toast.success('Tạo vai trò mới thành công');
      }
      setIsDialogOpen(false);
      loadRoles();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Lỗi khi lưu vai trò'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (role: RoleResponse) => {
    if (isSystemRole(role.name)) {
      toast.warning('Không thể thay đổi trạng thái của vai trò hệ thống');
      return;
    }
    const newStatus = role.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await updateRoleStatus(role.id, newStatus);
      toast.success('Cập nhật trạng thái vai trò thành công');
      loadRoles();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Lỗi khi cập nhật trạng thái'));
    }
  };

  const handleDelete = async (role: RoleResponse) => {
    if (isSystemRole(role.name)) {
      toast.error('Không thể xóa vai trò hệ thống');
      return;
    }
    if ((role.userCount || 0) > 0) {
      toast.error(`Không thể xóa: Có ${role.userCount} người dùng đang thuộc vai trò này`);
      return;
    }
    setDeleteTarget(role);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteRole(deleteTarget.id);
      toast.success('Xóa vai trò thành công');
      loadRoles();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Lỗi khi xóa vai trò'));
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Vai trò & Phân quyền"
        description="Quản lý vai trò người dùng trong hệ thống (ADMIN, USER và vai trò tùy chỉnh)"
        badge={roles.length}
        action={
          <Button className="gap-2 shadow-sm font-semibold" onClick={openCreateDialog}>
            <Plus className="w-4 h-4" />
            Thêm vai trò
          </Button>
        }
      />

      <Card>
        <CardHeader className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 py-4">
          <AdminSearchBar
            placeholder="Tìm theo tên vai trò, mô tả..."
            defaultValue={search}
            onSearch={setSearch}
            className="w-full sm:max-w-md"
          />
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader className="bg-slate-50/80">
              <TableRow>
                <TableHead className="w-16 text-xs font-bold text-slate-700 py-3.5">ID</TableHead>
                <TableHead className="text-xs font-bold text-slate-700">Tên vai trò</TableHead>
                <TableHead className="text-xs font-bold text-slate-700">Mô tả</TableHead>
                <TableHead className="text-center text-xs font-bold text-slate-700">Người dùng</TableHead>
                <TableHead className="text-center text-xs font-bold text-slate-700">Trạng thái</TableHead>
                <TableHead className="text-xs font-bold text-slate-700">Ngày tạo</TableHead>
                <TableHead className="text-center text-xs font-bold text-slate-700">Hành động</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-12 font-bold text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <div className="w-8 h-8 border-3 border-[#0099FF] border-t-transparent rounded-full animate-spin" />
                      <span className="text-xs">Đang tải danh sách vai trò...</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : filteredRoles.length > 0 ? (
                filteredRoles.map((role) => {
                  const system = isSystemRole(role.name);
                  return (
                    <TableRow key={role.id} className="hover:bg-slate-50/70 transition-colors">
                      <TableCell className="font-mono text-xs font-bold text-slate-700">#{role.id}</TableCell>
                      <TableCell className="font-bold text-slate-900 text-xs">
                        <div className="flex items-center gap-2">
                          <Shield className="w-4 h-4 text-blue-600" />
                          <span>{role.name}</span>
                          {system && (
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-blue-200 text-blue-700 bg-blue-50/50">
                              <Lock className="w-2.5 h-2.5 mr-1" /> Hệ thống
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-slate-600 max-w-xs truncate">
                        {role.description || '---'}
                      </TableCell>
                      <TableCell className="text-center">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700">
                          {role.userCount ?? 0} người dùng
                        </span>
                      </TableCell>
                      <TableCell className="text-center">
                        <AdminStatusBadge status={role.status || 'ACTIVE'} type="active" />
                      </TableCell>
                      <TableCell className="text-slate-500 text-xs whitespace-nowrap">
                        {role.createdAt ? new Date(role.createdAt).toLocaleDateString('vi-VN') : '---'}
                      </TableCell>
                      <TableCell className="text-center space-x-1.5 whitespace-nowrap py-3">
                        <AdminEditButton onClick={() => openEditDialog(role)} />
                        {!system && (
                          <>
                            <AdminToggleButton
                              active={role.status === 'ACTIVE'}
                              onToggle={() => handleToggleStatus(role)}
                              activeLabel="Khóa"
                              inactiveLabel="Mở"
                            />
                            <AdminDeleteButton
                              onClick={() => handleDelete(role)}
                              disabled={(role.userCount || 0) > 0}
                              title={(role.userCount || 0) > 0 ? 'Không thể xóa vai trò đang có người dùng' : 'Xóa vai trò'}
                            />
                          </>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 font-bold text-slate-700">
                    Không tìm thấy vai trò nào
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Modal Thêm / Sửa vai trò */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingRole ? 'Sửa vai trò' : 'Thêm vai trò mới'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Tên vai trò (chữ in hoa, không dấu cách) <span className="text-red-500">*</span></Label>
              <Input
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value.toUpperCase() })}
                placeholder="VD: STAFF, MANAGER, CSKH"
                disabled={Boolean(editingRole && isSystemRole(editingRole.name))}
              />
              {editingRole && isSystemRole(editingRole.name) && (
                <p className="text-[11px] text-slate-500">Tên vai trò hệ thống không thể thay đổi.</p>
              )}
            </div>
            <div className="space-y-2">
              <Label>Mô tả vai trò</Label>
              <Textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Mô tả quyền hạn hoặc mục đích của vai trò này..."
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Hủy</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu lại'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AdminConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
        title="Xóa vai trò"
        description={`Bạn có chắc chắn muốn xóa vai trò "${deleteTarget?.name ?? ''}"?`}
        confirmText="Xóa vai trò"
        variant="danger"
        loading={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
