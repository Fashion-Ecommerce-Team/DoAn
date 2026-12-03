'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader } from '@admin/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@admin/components/ui/table';
import { Button } from '@admin/components/ui/button';
import { Input } from '@admin/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@admin/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@admin/components/ui/dialog';
import AdminPageHeader from '@/features/admin/components/common/AdminPageHeader';
import AdminSearchBar from '@/features/admin/components/common/AdminSearchBar';
import AdminStatusBadge from '@/features/admin/components/common/AdminStatusBadge';
import { AdminEditButton, AdminDeleteButton } from '@/features/admin/components/common/AdminTableActions';
import {
  adminBannerApi,
  BannerItem,
  BannerPayload,
  BannerPosition,
  BannerStatus,
} from '@/features/admin/services/adminBanner.api';
import { uploadImage } from '@/features/admin/services/adminUpload.api';
import { Plus, Upload, Eye, EyeOff, ChevronLeft, ChevronRight, ExternalLink, Image as ImageIcon } from 'lucide-react';

const EMPTY_FORM: BannerPayload = {
  title: '',
  subtitle: '',
  imageUrl: '',
  cloudinaryPublicId: '',
  linkUrl: '/products',
  position: 'HERO',
  displayOrder: 1,
  status: 'ACTIVE',
};

export default function AdminBannersPage() {
  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [positionFilter, setPositionFilter] = useState('ALL');
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<BannerPayload>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const loadBanners = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminBannerApi.getList({
        search: search.trim() || undefined,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
        position: positionFilter === 'ALL' ? undefined : positionFilter,
        page,
        size: 10,
      });
      setBanners(res.content || []);
      setTotalPages(res.totalPages || 0);
      setTotalElements(res.totalElements || 0);
    } catch {
      toast.error('Không thể tải danh sách banner');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, positionFilter, page]);

  useEffect(() => {
    loadBanners();
  }, [loadBanners]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, displayOrder: totalElements + 1 });
    setModalOpen(true);
  };

  const openEditModal = (b: BannerItem) => {
    setEditingId(b.id);
    setForm({
      title: b.title || '',
      subtitle: b.subtitle || '',
      imageUrl: b.imageUrl || '',
      cloudinaryPublicId: b.cloudinaryPublicId || '',
      linkUrl: b.linkUrl || '/products',
      position: (b.position as BannerPosition) || 'HERO',
      displayOrder: b.displayOrder ?? 1,
      status: (b.status as BannerStatus) || 'ACTIVE',
    });
    setModalOpen(true);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadImage(file);
      setForm((prev) => ({
        ...prev,
        imageUrl: uploaded.url,
        cloudinaryPublicId: uploaded.publicId,
      }));
      toast.success('Đã tải ảnh banner lên Cloudinary thành công');
    } catch {
      toast.error('Tải ảnh lên thất bại. Bạn cũng có thể dán trực tiếp URL ảnh.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error('Vui lòng nhập tiêu đề banner');
      return;
    }
    if (!form.imageUrl.trim()) {
      toast.error('Vui lòng tải lên hoặc nhập URL ảnh banner');
      return;
    }

    setSaving(true);
    try {
      const payload: BannerPayload = {
        ...form,
        title: form.title.trim(),
        subtitle: form.subtitle?.trim() || '',
        imageUrl: form.imageUrl.trim(),
        linkUrl: form.linkUrl?.trim() || '/products',
        displayOrder: Number(form.displayOrder) || 1,
      };
      if (editingId) {
        await adminBannerApi.update(editingId, payload);
        toast.success('Cập nhật banner thành công');
      } else {
        await adminBannerApi.create(payload);
        toast.success('Tạo banner mới thành công');
      }
      setModalOpen(false);
      loadBanners();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || 'Lưu banner thất bại');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (b: BannerItem) => {
    const nextStatus: BannerStatus = b.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await adminBannerApi.updateStatus(b.id, nextStatus);
      toast.success(nextStatus === 'ACTIVE' ? 'Đã bật hiển thị banner' : 'Đã ẩn banner');
      loadBanners();
    } catch {
      toast.error('Không thể đổi trạng thái banner');
    }
  };

  const handleDelete = async (b: BannerItem) => {
    if (!confirm(`Xóa vĩnh viễn banner "${b.title}"?`)) return;
    try {
      await adminBannerApi.delete(b.id);
      toast.success('Đã xóa banner thành công');
      loadBanners();
    } catch {
      toast.error('Không thể xóa banner');
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Quản lý Banner"
        description="Thêm, chỉnh sửa, sắp xếp thứ tự và bật/tắt ảnh banner hiển thị trên trang chủ cửa hàng"
        badge={totalElements}
        action={
          <Button onClick={openCreateModal} className="gap-2 font-semibold shadow-sm">
            <Plus className="w-4 h-4" /> Thêm Banner Mới
          </Button>
        }
      />

      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            <div className="flex-1 max-w-md">
              <AdminSearchBar
                defaultValue={search}
                onSearch={(val) => {
                  setSearch(val);
                  setPage(0);
                }}
                placeholder="Tìm theo tiêu đề banner..."
              />
            </div>

            <div className="flex items-center gap-2">
              <Select
                value={positionFilter}
                onValueChange={(v) => {
                  setPositionFilter(v);
                  setPage(0);
                }}
              >
                <SelectTrigger className="w-40">
                  <SelectValue placeholder="Vị trí" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Tất cả vị trí</SelectItem>
                  <SelectItem value="HERO">Trang chủ (HERO)</SelectItem>
                  <SelectItem value="SIDEBAR">Sidebar</SelectItem>
                  <SelectItem value="FOOTER">Footer</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={statusFilter}
                onValueChange={(v) => {
                  setStatusFilter(v);
                  setPage(0);
                }}
              >
                <SelectTrigger className="w-40">
                  <SelectValue placeholder="Trạng thái" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Tất cả trạng thái</SelectItem>
                  <SelectItem value="ACTIVE">Đang hiển thị</SelectItem>
                  <SelectItem value="INACTIVE">Đang ẩn</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-36">Ảnh xem trước</TableHead>
                  <TableHead>Tiêu đề & Mô tả</TableHead>
                  <TableHead className="w-28">Vị trí</TableHead>
                  <TableHead className="w-20 text-center">Thứ tự</TableHead>
                  <TableHead className="w-32">Trạng thái</TableHead>
                  <TableHead className="w-36 text-right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-10 text-slate-500">
                      Đang tải danh sách banner...
                    </TableCell>
                  </TableRow>
                ) : banners.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-10 text-slate-500">
                      Chưa có banner nào. Hãy bấm &quot;Thêm Banner Mới&quot; để tạo.
                    </TableCell>
                  </TableRow>
                ) : (
                  banners.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell>
                        <div className="w-32 h-18 rounded-md overflow-hidden border bg-slate-100 flex items-center justify-center">
                          {b.imageUrl ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={b.imageUrl} alt={b.title} className="w-full h-18 object-cover" />
                          ) : (
                            <ImageIcon className="w-5 h-5 text-slate-400" />
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="font-bold text-slate-900 text-sm">{b.title}</div>
                        {b.subtitle && (
                          <div className="text-xs text-slate-500 line-clamp-1 mt-0.5">{b.subtitle}</div>
                        )}
                        {b.linkUrl && (
                          <div className="text-[11px] text-sky-600 flex items-center gap-1 mt-1">
                            <ExternalLink className="w-3 h-3" /> {b.linkUrl}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <span className="text-xs font-bold px-2 py-1 rounded bg-slate-100 text-slate-700">
                          {b.position}
                        </span>
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold">{b.displayOrder}</TableCell>
                      <TableCell>
                        <AdminStatusBadge status={b.status} />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            title={b.status === 'ACTIVE' ? 'Ẩn banner' : 'Hiển thị banner'}
                            onClick={() => handleToggleStatus(b)}
                          >
                            {b.status === 'ACTIVE' ? (
                              <EyeOff className="w-4 h-4 text-slate-600" />
                            ) : (
                              <Eye className="w-4 h-4 text-emerald-600" />
                            )}
                          </Button>
                          <AdminEditButton onClick={() => openEditModal(b)} />
                          <AdminDeleteButton onClick={() => handleDelete(b)} />
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-4">
              <span className="text-xs text-slate-500">
                Trang {page + 1} / {totalPages} ({totalElements} banner)
              </span>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page + 1 >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal Thêm / Sửa Banner */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Chỉnh sửa Banner' : 'Thêm Banner Mới'}</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase text-slate-700">Tiêu đề banner *</label>
              <Input
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="VD: STREET CULTURE REVOLUTION"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase text-slate-700">Mô tả phụ</label>
              <Input
                value={form.subtitle || ''}
                onChange={(e) => setForm((p) => ({ ...p, subtitle: e.target.value }))}
                placeholder="Mô tả ngắn hiển thị dưới tiêu đề..."
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold uppercase text-slate-700">Hình ảnh banner *</label>
              <div className="flex gap-2">
                <Input
                  value={form.imageUrl}
                  onChange={(e) => setForm((p) => ({ ...p, imageUrl: e.target.value }))}
                  placeholder="Dán URL ảnh hoặc bấm tải ảnh lên..."
                  required
                />
                <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border bg-slate-50 hover:bg-slate-100 cursor-pointer shrink-0">
                  <Upload className="w-4 h-4" />
                  {uploading ? 'Đang tải...' : 'Tải ảnh'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploading}
                    onChange={handleFileUpload}
                  />
                </label>
              </div>
              {form.imageUrl && (
                <div className="w-full h-36 rounded-md overflow-hidden border bg-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={form.imageUrl} alt="Preview" className="w-full h-full object-cover" />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-slate-700">Vị trí</label>
                <Select
                  value={form.position}
                  onValueChange={(v) => setForm((p) => ({ ...p, position: v as BannerPosition }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="HERO">Trang chủ (HERO)</SelectItem>
                    <SelectItem value="SIDEBAR">Sidebar</SelectItem>
                    <SelectItem value="FOOTER">Footer</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-slate-700">Thứ tự hiển thị</label>
                <Input
                  type="number"
                  min={1}
                  value={form.displayOrder}
                  onChange={(e) => setForm((p) => ({ ...p, displayOrder: Number(e.target.value) || 1 }))}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-slate-700">Trạng thái</label>
                <Select
                  value={form.status}
                  onValueChange={(v) => setForm((p) => ({ ...p, status: v as BannerStatus }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVE">Hiển thị (ACTIVE)</SelectItem>
                    <SelectItem value="INACTIVE">Ẩn (INACTIVE)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase text-slate-700">Đường dẫn khi bấm nút</label>
              <Input
                value={form.linkUrl || ''}
                onChange={(e) => setForm((p) => ({ ...p, linkUrl: e.target.value }))}
                placeholder="/products hoặc /products?category=ao-khoac-hoodie"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" disabled={saving || uploading}>
                {saving ? 'Đang lưu...' : editingId ? 'Cập nhật Banner' : 'Tạo Banner'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
