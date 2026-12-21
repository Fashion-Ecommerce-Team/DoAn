'use client';

import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  MapPin,
  ShoppingBag,
  User,
  Phone,
  Mail,
  Calendar,
  Plus,
  KeyRound,
  RotateCcw
} from 'lucide-react';
import { Card, CardContent, CardHeader } from '@admin/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@admin/components/ui/table';
import { Badge } from '@admin/components/ui/badge';
import { Button } from '@admin/components/ui/button';
import { Input } from '@admin/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@admin/components/ui/select';
import {
  getUsers,
  updateUserStatus,
  deleteUser,
  updateUserRole,
  getUserAddresses,
  getOrders,
  getRoles,
  createUser,
  updateUser,
  resetUserPassword
} from '@admin/services';
import { UserResponse, UserAddressResponse, OrderResponse, RoleResponse } from '@admin/types';
import { toast } from 'sonner';
import AdminSearchBar from '@/features/admin/components/common/AdminSearchBar';
import AdminStatusBadge from '@/features/admin/components/common/AdminStatusBadge';
import AdminPageHeader from '@/features/admin/components/common/AdminPageHeader';
import AdminConfirmDialog from '@/features/admin/components/common/AdminConfirmDialog';
import {
  AdminViewButton,
  AdminToggleButton,
  AdminRoleButton,
  AdminDeleteButton,
  AdminEditButton,
  handleRowDoubleClick,
} from '@/features/admin/components/common/AdminTableActions';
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

export default function UserPage() {
  const [users, setUsers] = useState<UserResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [status, setStatus] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [roles, setRoles] = useState<RoleResponse[]>([]);

  // Create / Edit user dialog state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formUser, setFormUser] = useState<UserResponse | null>(null);
  const [form, setForm] = useState({ email: '', fullName: '', phone: '', password: '', roleId: '2' });
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmText: string;
    variant: 'danger' | 'warning' | 'default';
    onConfirm: () => Promise<void>;
  } | null>(null);

  // Reset password dialog state
  const [isPwdOpen, setIsPwdOpen] = useState(false);
  const [pwdUser, setPwdUser] = useState<UserResponse | null>(null);
  const [newPassword, setNewPassword] = useState('');

  // Role Dialog state
  const [isRoleDialogOpen, setIsRoleDialogOpen] = useState(false);
  const [editingRoleUser, setEditingRoleUser] = useState<UserResponse | null>(null);
  const [selectedRole, setSelectedRole] = useState('2');
  const [saving, setSaving] = useState(false);

  // Detail Modal state
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserResponse | null>(null);
  const [activeTab, setActiveTab] = useState<'info' | 'addresses' | 'orders'>('info');
  const [addresses, setAddresses] = useState<UserAddressResponse[]>([]);
  const [addressesLoading, setAddressesLoading] = useState(false);
  const [orders, setOrders] = useState<OrderResponse[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const data = await getUsers(
        page,
        10,
        search.trim() || undefined,
        status,
        roleFilter === 'ALL' ? undefined : Number(roleFilter)
      );
      setUsers(data.content);
      setTotalPages(data.totalPages);
      setTotalElements(data.totalElements);
    } catch {
      toast.error('Lỗi khi tải danh sách người dùng');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    getRoles()
      .then((data) => setRoles(data || []))
      .catch(() => toast.error('Lỗi khi tải danh sách vai trò'));
  }, []);

  useEffect(() => {
    loadUsers();
  }, [search, status, roleFilter, page]);

  const roleLabel = (user: { roleId?: number; roleName?: string }) => {
    if (user.roleName) return user.roleName;
    const found = roles.find((r) => r.id === user.roleId);
    if (found) return found.name;
    return user.roleId === 1 ? 'ADMIN' : 'USER';
  };

  const handleUpdateStatus = (id: number, newStatus: string) => {
    setConfirmDialog({
      open: true,
      title: 'Thay đổi trạng thái tài khoản',
      description: 'Bạn có chắc chắn muốn thay đổi trạng thái tài khoản này?',
      confirmText: 'Xác nhận',
      variant: 'warning',
      onConfirm: async () => {
        try {
          await updateUserStatus(id, newStatus);
          toast.success('Cập nhật trạng thái thành công');
          loadUsers();
        } catch (error) {
          toast.error(getErrorMessage(error, 'Lỗi khi cập nhật trạng thái'));
        }
      },
    });
  };

  const handleDelete = (id: number) => {
    setConfirmDialog({
      open: true,
      title: 'Xóa người dùng',
      description: 'Bạn có chắc chắn muốn xóa người dùng này? Hành động này không thể hoàn tác.',
      confirmText: 'Xóa người dùng',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await deleteUser(id);
          toast.success('Xóa người dùng thành công');
          loadUsers();
        } catch (error) {
          toast.error(getErrorMessage(error, 'Lỗi khi xóa người dùng'));
        }
      },
    });
  };

  const openCreateForm = () => {
    setFormUser(null);
    const defaultRole = roles.find((r) => r.name === 'USER')?.id ?? 2;
    setForm({ email: '', fullName: '', phone: '', password: '', roleId: String(defaultRole) });
    setIsFormOpen(true);
  };

  const openEditForm = (user: UserResponse) => {
    setFormUser(user);
    setForm({
      email: user.email,
      fullName: user.fullName,
      phone: user.phone || '',
      password: '',
      roleId: String(user.roleId || 2),
    });
    setIsFormOpen(true);
  };

  const handleSaveForm = async () => {
    if (!form.fullName.trim() || !form.email.trim()) {
      toast.error('Vui lòng nhập họ tên và email');
      return;
    }
    if (!formUser && form.password.length < 6) {
      toast.error('Mật khẩu phải có ít nhất 6 ký tự');
      return;
    }
    setSaving(true);
    try {
      if (formUser) {
        await updateUser(formUser.id, {
          email: form.email.trim(),
          fullName: form.fullName.trim(),
          phone: form.phone.trim() || undefined,
          roleId: Number(form.roleId),
        });
        toast.success('Cập nhật người dùng thành công');
      } else {
        await createUser({
          email: form.email.trim(),
          password: form.password,
          fullName: form.fullName.trim(),
          phone: form.phone.trim() || undefined,
          roleId: Number(form.roleId),
        });
        toast.success('Tạo người dùng thành công');
      }
      setIsFormOpen(false);
      loadUsers();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Lỗi khi lưu người dùng'));
    } finally {
      setSaving(false);
    }
  };

  const openRoleDialog = (user: UserResponse) => {
    setEditingRoleUser(user);
    setSelectedRole(user.roleId?.toString() || '2');
    setIsRoleDialogOpen(true);
  };

  const handleSaveRole = async () => {
    if (!editingRoleUser) return;
    setSaving(true);
    try {
      await updateUserRole(editingRoleUser.id, parseInt(selectedRole));
      toast.success('Cập nhật phân quyền thành công');
      setIsRoleDialogOpen(false);
      loadUsers();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Lỗi khi cập nhật quyền'));
    } finally {
      setSaving(false);
    }
  };

  const openPasswordDialog = (user: UserResponse) => {
    setPwdUser(user);
    setNewPassword('');
    setIsPwdOpen(true);
  };

  const handleResetPassword = async () => {
    if (!pwdUser) return;
    if (newPassword.length < 6) {
      toast.error('Mật khẩu phải có ít nhất 6 ký tự');
      return;
    }
    setSaving(true);
    try {
      await resetUserPassword(pwdUser.id, newPassword);
      toast.success('Đặt lại mật khẩu thành công');
      setIsPwdOpen(false);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Lỗi khi đặt lại mật khẩu'));
    } finally {
      setSaving(false);
    }
  };

  const openDetailModal = async (user: UserResponse) => {
    setSelectedUser(user);
    setActiveTab('info');
    setIsDetailOpen(true);

    setAddressesLoading(true);
    try {
      const addressData = await getUserAddresses(user.id);
      setAddresses(addressData || []);
    } catch (err) {
      console.error('Lỗi khi tải địa chỉ khách hàng', err);
      setAddresses([]);
    } finally {
      setAddressesLoading(false);
    }

    setOrdersLoading(true);
    try {
      const ordersData = await getOrders(0, 50, undefined, 'ALL', user.id);
      setOrders(ordersData.content || []);
    } catch (err) {
      console.error('Lỗi khi tải đơn hàng của khách hàng', err);
      setOrders([]);
    } finally {
      setOrdersLoading(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Quản lý Người dùng"
        description="Tra cứu thông tin tài khoản, phân quyền, lịch sử mua hàng và địa chỉ giao hàng"
        badge={totalElements}
        action={
          <Button className="gap-2 shadow-sm font-semibold" onClick={openCreateForm}>
            <Plus className="w-4 h-4" />
            Thêm người dùng
          </Button>
        }
      />

      <Card>
        <CardHeader className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 py-4">
          <AdminSearchBar
            placeholder="Tìm theo Tên, Email, Số điện thoại..."
            defaultValue={search}
            onSearch={(val) => {
              setSearch(val);
              setPage(0);
            }}
            className="w-full sm:max-w-md"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Select value={status} onValueChange={(v) => { setStatus(v); setPage(0); }}>
              <SelectTrigger className="w-full sm:w-[160px] border-slate-300 text-xs font-semibold">
                <SelectValue placeholder="Trạng thái" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả trạng thái</SelectItem>
                <SelectItem value="ACTIVE">Hoạt động</SelectItem>
                <SelectItem value="INACTIVE">Tạm khóa</SelectItem>
              </SelectContent>
            </Select>

            <Select value={roleFilter} onValueChange={(v) => { setRoleFilter(v); setPage(0); }}>
              <SelectTrigger className="w-full sm:w-[160px] border-slate-300 text-xs font-semibold">
                <SelectValue placeholder="Vai trò" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả vai trò</SelectItem>
                {roles.map((r) => (
                  <SelectItem key={r.id} value={String(r.id)}>{r.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            {(status !== 'ALL' || roleFilter !== 'ALL' || search) && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setStatus('ALL');
                  setRoleFilter('ALL');
                  setPage(0);
                }}
                className="h-9 px-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 border-slate-300"
                title="Đặt lại bộ lọc"
              >
                <RotateCcw className="w-3.5 h-3.5 mr-1" />
                Đặt lại
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader className="bg-slate-50/80">
              <TableRow>
                <TableHead className="text-xs font-bold text-slate-700 py-3.5">Họ & Tên</TableHead>
                <TableHead className="text-xs font-bold text-slate-700">Email</TableHead>
                <TableHead className="text-xs font-bold text-slate-700">Số điện thoại</TableHead>
                <TableHead className="text-center text-xs font-bold text-slate-700">Vai trò</TableHead>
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
                      <span className="text-xs">Đang tải danh sách người dùng...</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : users.length > 0 ? (
                users.map((user) => (
                  <TableRow
                    key={user.id}
                    onDoubleClick={(e) => handleRowDoubleClick(e, () => openDetailModal(user))}
                    className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                  >
                    <TableCell className="font-bold text-slate-900 text-xs">{user.fullName}</TableCell>
                    <TableCell className="font-medium text-slate-700 text-xs">{user.email}</TableCell>
                    <TableCell className="font-medium text-slate-700 text-xs">{user.phone || '---'}</TableCell>
                    <TableCell className="text-center">
                      <AdminStatusBadge status={roleLabel(user)} type="role" label={roleLabel(user)} />
                    </TableCell>
                    <TableCell className="text-center">
                      <AdminStatusBadge status={user.status || ''} type="user" />
                    </TableCell>
                    <TableCell className="text-slate-500 text-xs whitespace-nowrap">
                      {user.createdAt ? new Date(user.createdAt).toLocaleDateString('vi-VN') : '---'}
                    </TableCell>
                    <TableCell className="text-center space-x-1.5 whitespace-nowrap py-3">
                      <AdminViewButton onClick={() => openDetailModal(user)} />
                      {user.status !== 'DELETED' && (
                        <>
                          <AdminEditButton onClick={() => openEditForm(user)} />
                          <AdminRoleButton onClick={() => openRoleDialog(user)} label="Phân quyền" />
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openPasswordDialog(user)}
                            className="h-8 px-2 rounded-lg text-xs font-semibold text-slate-700 hover:text-slate-900 border-slate-200"
                            title="Đổi mật khẩu"
                          >
                            <KeyRound className="w-3.5 h-3.5 mr-1 text-slate-500" />
                            Mật khẩu
                          </Button>
                          <AdminToggleButton
                            active={user.status === 'ACTIVE'}
                            onToggle={() => handleUpdateStatus(user.id, user.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE')}
                            activeLabel="Tạm khóa"
                            inactiveLabel="Mở khóa"
                          />
                          <AdminDeleteButton onClick={() => handleDelete(user.id)} />
                        </>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 font-bold text-slate-700">
                    Không tìm thấy dữ liệu người dùng phù hợp
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>

          {totalPages > 0 && (
            <div className="flex items-center justify-between mt-4 border-t pt-4">
              <div className="text-sm font-medium text-slate-500">
                Tổng số: {totalElements} người dùng
              </div>
              <div className="flex items-center space-x-4">
                <Button
                  variant="outline"
                  size="icon"
                  className="w-8 h-8"
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0 || loading}
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <span className="text-sm font-medium text-slate-700">Trang {page + 1} / {totalPages}</span>
                <Button
                  variant="outline"
                  size="icon"
                  className="w-8 h-8"
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  disabled={page === totalPages - 1 || loading}
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal Thêm / Sửa người dùng */}
      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{formUser ? 'Sửa thông tin người dùng' : 'Thêm người dùng mới'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Họ và tên <span className="text-red-500">*</span></Label>
              <Input
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="Nguyễn Văn A"
              />
            </div>
            <div className="space-y-2">
              <Label>Email <span className="text-red-500">*</span></Label>
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="email@example.com"
              />
            </div>
            <div className="space-y-2">
              <Label>Số điện thoại</Label>
              <Input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="0901234567"
              />
            </div>
            {!formUser && (
              <div className="space-y-2">
                <Label>Mật khẩu <span className="text-red-500">*</span></Label>
                <Input
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Tối thiểu 6 ký tự"
                />
              </div>
            )}
            <div className="space-y-2">
              <Label>Vai trò</Label>
              <Select value={form.roleId} onValueChange={(v) => setForm({ ...form, roleId: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Chọn vai trò" />
                </SelectTrigger>
                <SelectContent>
                  {roles.filter((r) => r.status === 'ACTIVE').map((r) => (
                    <SelectItem key={r.id} value={String(r.id)}>{r.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsFormOpen(false)}>Hủy</Button>
            <Button onClick={handleSaveForm} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu lại'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Phân quyền */}
      <Dialog open={isRoleDialogOpen} onOpenChange={setIsRoleDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Phân quyền Người dùng</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Tên người dùng</Label>
              <Input value={editingRoleUser?.fullName || ''} disabled />
            </div>
            <div className="space-y-2">
              <Label>Vai trò</Label>
              <Select value={selectedRole} onValueChange={setSelectedRole}>
                <SelectTrigger>
                  <SelectValue placeholder="Chọn vai trò" />
                </SelectTrigger>
                <SelectContent>
                  {roles.filter((r) => r.status === 'ACTIVE').map((r) => (
                    <SelectItem key={r.id} value={String(r.id)}>
                      {r.name}{r.description ? ` - ${r.description}` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsRoleDialogOpen(false)}>Hủy</Button>
            <Button onClick={handleSaveRole} disabled={saving}>
              {saving ? 'Đang lưu...' : 'Lưu lại'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Đặt lại mật khẩu */}
      <Dialog open={isPwdOpen} onOpenChange={setIsPwdOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-blue-600" /> Đặt lại mật khẩu
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Người dùng</Label>
              <Input value={pwdUser ? `${pwdUser.fullName} (${pwdUser.email})` : ''} disabled />
            </div>
            <div className="space-y-2">
              <Label>Mật khẩu mới <span className="text-red-500">*</span></Label>
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Tối thiểu 6 ký tự"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsPwdOpen(false)}>Hủy</Button>
            <Button onClick={handleResetPassword} disabled={saving}>
              {saving ? 'Đang lưu...' : 'Cập nhật'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Xem chi tiết Khách hàng (Hồ sơ, Sổ địa chỉ & Lịch sử đơn hàng) */}
      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-lg">
                {selectedUser?.avatarUrl ? (
                  <img src={selectedUser.avatarUrl} alt={selectedUser.fullName} className="w-full h-full object-cover rounded-full" />
                ) : (
                  selectedUser?.fullName?.charAt(0)?.toUpperCase() || 'U'
                )}
              </div>
              <div>
                <DialogTitle className="text-lg">Chi tiết Người dùng: {selectedUser?.fullName}</DialogTitle>
                <p className="text-xs text-slate-500 mt-0.5">{selectedUser?.email} • ID: {selectedUser?.id}</p>
              </div>
            </div>
          </DialogHeader>

          {/* Tab Navigation */}
          <div className="flex items-center gap-2 border-b pb-2 pt-2">
            <button
              onClick={() => setActiveTab('info')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors ${
                activeTab === 'info' ? 'bg-blue-600 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <User className="w-3.5 h-3.5" /> Thông tin cá nhân
            </button>
            <button
              onClick={() => setActiveTab('addresses')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors ${
                activeTab === 'addresses' ? 'bg-blue-600 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" /> Sổ địa chỉ ({addresses.length})
            </button>
            <button
              onClick={() => setActiveTab('orders')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors ${
                activeTab === 'orders' ? 'bg-blue-600 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" /> Lịch sử đơn hàng ({orders.length})
            </button>
          </div>

          <div className="py-3">
            {/* TAB 1: THÔNG TIN CÁ NHÂN */}
            {activeTab === 'info' && selectedUser && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div className="space-y-3">
                  <div>
                    <span className="text-xs text-slate-400 block">Họ và tên</span>
                    <span className="font-bold text-slate-800 text-base">{selectedUser.fullName}</span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-400 block">Địa chỉ Email</span>
                    <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-slate-400" /> {selectedUser.email}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-400 block">Số điện thoại</span>
                    <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-slate-400" /> {selectedUser.phone || 'Chưa cập nhật'}
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <span className="text-xs text-slate-400 block">Vai trò hệ thống</span>
                    <Badge
                      variant={roleLabel(selectedUser) === 'ADMIN' ? 'default' : 'secondary'}
                      className={`mt-0.5 ${roleLabel(selectedUser) === 'ADMIN' ? 'bg-[#0099FF]' : ''}`}
                    >
                      {roleLabel(selectedUser)}
                    </Badge>
                  </div>
                  <div>
                    <span className="text-xs text-slate-400 block">Trạng thái tài khoản</span>
                    <div className="mt-0.5"><AdminStatusBadge status={selectedUser.status} type="user" /></div>
                  </div>
                  <div>
                    <span className="text-xs text-slate-400 block">Ngày tham gia hệ thống</span>
                    <span className="font-medium text-slate-600 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      {selectedUser.createdAt ? new Date(selectedUser.createdAt).toLocaleString('vi-VN') : '---'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: SỔ ĐỊA CHỈ */}
            {activeTab === 'addresses' && (
              <div className="space-y-3">
                {addressesLoading ? (
                  <div className="text-center py-8 text-slate-500 text-sm">Đang tải danh sách địa chỉ...</div>
                ) : addresses.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {addresses.map((addr) => (
                      <div key={addr.id} className="p-3.5 rounded-lg border bg-white shadow-xs space-y-2 relative">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-sm text-slate-900">{addr.receiverName}</span>
                          {addr.isDefault && (
                            <span className="inline-flex items-center text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                              Mặc định
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-600 flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" /> {addr.receiverPhone}
                        </div>
                        <div className="text-xs text-slate-700 flex items-start gap-1.5 leading-relaxed">
                          <MapPin className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                          <span>{addr.streetAddress}, {addr.ward}, {addr.district}, {addr.province}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-slate-500 text-sm bg-slate-50 rounded-lg border">
                    Người dùng này chưa lưu địa chỉ nhận hàng nào.
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: LỊCH SỬ ĐƠN HÀNG */}
            {activeTab === 'orders' && (
              <div className="space-y-3">
                {ordersLoading ? (
                  <div className="text-center py-8 text-slate-500 text-sm">Đang tải lịch sử đơn hàng...</div>
                ) : orders.length > 0 ? (
                  <div className="border rounded-lg overflow-hidden">
                    <Table>
                      <TableHeader className="bg-slate-50">
                        <TableRow>
                          <TableHead className="font-bold text-slate-900">Mã đơn</TableHead>
                          <TableHead className="font-bold text-slate-900">Ngày đặt</TableHead>
                          <TableHead className="font-bold text-slate-900">Người nhận</TableHead>
                          <TableHead className="font-bold text-slate-900">Tổng tiền</TableHead>
                          <TableHead className="text-center font-bold text-slate-900">Trạng thái</TableHead>
                          <TableHead className="text-right font-bold text-slate-900">Thao tác</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {orders.map((ord) => (
                          <TableRow key={ord.id}>
                            <TableCell className="font-bold text-slate-900">{ord.id}</TableCell>
                            <TableCell className="text-xs text-slate-600 whitespace-nowrap">
                              {ord.createdAt ? new Date(ord.createdAt).toLocaleDateString('vi-VN') : '---'}
                            </TableCell>
                            <TableCell>
                              <div className="text-xs font-semibold text-slate-800">{ord.receiverName}</div>
                              <div className="text-[11px] text-slate-500">{ord.receiverPhone}</div>
                            </TableCell>
                            <TableCell className="font-bold text-sm text-red-600 whitespace-nowrap">
                              {formatCurrency(ord.totalAmount)}
                            </TableCell>
                            <TableCell className="text-center">
                              <AdminStatusBadge status={ord.status || ''} type="order" />
                            </TableCell>
                            <TableCell className="text-right">
                              <AdminViewButton href={`/admin/orders/${ord.id}`} />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                ) : (
                  <div className="text-center py-8 text-slate-500 text-sm bg-slate-50 rounded-lg border">
                    Người dùng này chưa có đơn hàng nào trong hệ thống.
                  </div>
                )}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDetailOpen(false)}>Đóng</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {confirmDialog && (
        <AdminConfirmDialog
          open={confirmDialog.open}
          onOpenChange={(open) => {
            if (!open && !confirmLoading) setConfirmDialog(null);
          }}
          title={confirmDialog.title}
          description={confirmDialog.description}
          confirmText={confirmDialog.confirmText}
          variant={confirmDialog.variant}
          loading={confirmLoading}
          onConfirm={async () => {
            setConfirmLoading(true);
            try {
              await confirmDialog.onConfirm();
            } finally {
              setConfirmLoading(false);
              setConfirmDialog(null);
            }
          }}
        />
      )}
    </div>
  );
}
