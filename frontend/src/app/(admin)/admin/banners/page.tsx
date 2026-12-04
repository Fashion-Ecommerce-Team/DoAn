'use client';

import { useEffect, useState, useCallback } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader } from '@admin/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@admin/components/ui/table';
import { Button } from '@admin/components/ui/button';
import { Input } from '@admin/components/ui/input';
import { Textarea } from '@admin/components/ui/textarea';
import { Label } from '@admin/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@admin/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@admin/components/ui/select';
import {
  getBanners,
  getBannerById,
  createBanner,
  updateBanner,
  updateBannerStatus,
  deleteBanner,
  uploadImage,
} from '@admin/services';
import { BannerResponse, BannerRequest, BannerPosition } from '@admin/types';
import { toast } from 'sonner';
import AdminSearchBar from '@/features/admin/components/common/AdminSearchBar';
import AdminPageHeader from '@/features/admin/components/common/AdminPageHeader';
import AdminStatusBadge from '@/features/admin/components/common/AdminStatusBadge';
import {
  AdminViewButton,
  AdminToggleButton,
  AdminEditButton,
  AdminDeleteButton,
} from '@/features/admin/components/common/AdminTableActions';
import {
  ChevronLeft,
  ChevronRight,
  ImageIcon,
  UploadCloud,
  Plus,
  RotateCcw,
  ExternalLink,
  X,
  Layers,
} from 'lucide-react';

const POSITION_OPTIONS: { value: BannerPosition; label: string; badgeClass: string }[] = [
  {
    value: 'HERO',
    label: 'Trang chủ (Hero)',
    badgeClass: 'bg-sky-50 text-[#0077cc] border-sky-200/80',
  },
  {
    value: 'SIDEBAR',
    label: 'Thanh bên (Sidebar)',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200/80',
  },
  {
    value: 'FOOTER',
    label: 'Chân trang (Footer)',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200/80',
  },
];

function getPositionMeta(position?: string) {
  const normalized = (position || '').toUpperCase();
  return (
    POSITION_OPTIONS.find((item) => item.value === normalized) || {
      value: normalized || 'HERO',
      label: normalized || '---',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-200/80',
    }
  );
}

interface BannerFormState {
  title: string;
  subtitle: string;
  imageUrl: string;
  cloudinaryPublicId: string;
  linkUrl: string;
  position: BannerPosition;
  displayOrder: string;
  status: string;
}

const INITIAL_FORM: BannerFormState = {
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
  linkUrl: '',
  position: 'HERO',
  displayOrder: '',
  status: 'ACTIVE',
};

export default function BannerPage() {
  const [banners, setBanners] = useState<BannerResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [position, setPosition] = useState('ALL');

  // Pagination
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

  // Dialog state (Create / Edit)
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState<BannerResponse | null>(null);
  const [formData, setFormData] = useState<BannerFormState>(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Detail modal state
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [detailBanner, setDetailBanner] = useState<BannerResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadBanners = useCallback(async () => {
    setLoading(true);
    try {
      const statusParam = status === 'ALL' ? undefined : status;
      const positionParam = position === 'ALL' ? undefined : position;
      const data = await getBanners(page, 10, search || undefined, statusParam, positionParam);
      setBanners(data.content || []);
      setTotalPages(data.totalPages || 0);
      setTotalElements(data.totalElements || 0);
    } catch {
      toast.error('Lỗi khi tải danh sách banner');
    } finally {
      setLoading(false);
    }
  }, [page, search, status, position]);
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

  const openCreateDialog = () => {
    setEditingBanner(null);
    setFormData(INITIAL_FORM);
    setIsDialogOpen(true);
  };

  const openEditDialog = (banner: BannerResponse) => {
    const pos = (banner.position?.toUpperCase() || 'HERO') as BannerPosition;
    setEditingBanner(banner);
    setFormData({
      title: banner.title || '',
      subtitle: banner.subtitle || '',
      imageUrl: banner.imageUrl || '',
      cloudinaryPublicId: banner.cloudinaryPublicId || '',
      linkUrl: banner.linkUrl || '',
      position: POSITION_OPTIONS.some((p) => p.value === pos) ? pos : 'HERO',
      displayOrder:
        banner.displayOrder !== undefined && banner.displayOrder !== null
          ? String(banner.displayOrder)
          : '',
      status: banner.status || 'ACTIVE',
    });
    setIsDialogOpen(true);
  };

  const openDetailDialog = async (id: number) => {
    setDetailLoading(true);
    setIsDetailOpen(true);
    try {
      const data = await getBannerById(id);
      setDetailBanner(data);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { message?: string } } };
      toast.error(err?.response?.data?.message || 'Lỗi khi tải chi tiết banner');
      setIsDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;

    setUploading(true);
    try {
      const file = e.target.files[0];
      const res = await uploadImage(file);
      setFormData((prev) => ({
        ...prev,
        imageUrl: res.url,
        cloudinaryPublicId: res.publicId || '',
      }));
      toast.success('Tải ảnh banner lên thành công');
    } catch {
      toast.error('Lỗi khi tải ảnh lên');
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

  const handleSave = async () => {
    if (!formData.title.trim()) {
      toast.error('Vui lòng nhập tiêu đề banner');
      return;
    }
    if (!formData.imageUrl.trim()) {
      toast.error('Vui lòng tải lên hoặc nhập đường dẫn hình ảnh banner');
      return;
    }

    let parsedOrder: number | undefined = undefined;
    if (formData.displayOrder.trim() !== '') {
      const num = Number(formData.displayOrder);
      if (!Number.isInteger(num) || num < 1) {
        toast.error('Thứ tự hiển thị phải là số nguyên lớn hơn hoặc bằng 1');
        return;
      }
      parsedOrder = num;
    }

    const payload: BannerRequest = {
      title: formData.title.trim(),
      subtitle: formData.subtitle.trim() || undefined,
      imageUrl: formData.imageUrl.trim(),
      cloudinaryPublicId: formData.cloudinaryPublicId.trim() || undefined,
      linkUrl: formData.linkUrl.trim() || undefined,
      position: formData.position,
      displayOrder: parsedOrder,
      status: formData.status || 'ACTIVE',
    };

    setSaving(true);
    try {
      if (editingBanner) {
        await updateBanner(editingBanner.id, payload);
        toast.success('Cập nhật banner thành công');
      } else {
        await createBanner(payload);
        toast.success('Thêm banner thành công');
      }
      setIsDialogOpen(false);
      loadBanners();
    } catch (error: unknown) {
      const err = error as { response?: { data?: { message?: string } } };
      toast.error(err?.response?.data?.message || 'Lỗi khi lưu banner');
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

  const handleUpdateStatus = async (banner: BannerResponse) => {
    try {
      const newStatus = banner.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
      await updateBannerStatus(banner.id, newStatus);
      toast.success('Cập nhật trạng thái thành công');
      loadBanners();
    } catch (error: unknown) {
      const err = error as { response?: { data?: { message?: string } } };
      toast.error(err?.response?.data?.message || 'Lỗi khi cập nhật trạng thái');
    }
  };

  const handleDelete = async (id: number, title: string) => {
    if (confirm(`Bạn có chắc chắn muốn xóa banner "${title}"?`)) {
      try {
        await deleteBanner(id);
        toast.success('Xóa banner thành công');
        loadBanners();
      } catch (error: unknown) {
        const err = error as { response?: { data?: { message?: string } } };
        toast.error(err?.response?.data?.message || 'Lỗi khi xóa banner');
      }
    }
  };

  const hasActiveFilter = status !== 'ALL' || position !== 'ALL' || Boolean(search);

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
        description="Quản lý danh sách banner quảng cáo hiển thị tại trang chủ, thanh bên và chân trang"
        badge={totalElements}
        action={
          <Button className="gap-2 shadow-sm font-semibold" onClick={openCreateDialog}>
            <Plus className="w-4 h-4" />
            Thêm Banner
        description="Thêm, chỉnh sửa, sắp xếp thứ tự và bật/tắt ảnh banner hiển thị trên trang chủ cửa hàng"
        badge={totalElements}
        action={
          <Button onClick={openCreateModal} className="gap-2 font-semibold shadow-sm">
            <Plus className="w-4 h-4" /> Thêm Banner Mới
          </Button>
        }
      />

      <Card>
        <CardHeader className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 py-4">
          <AdminSearchBar
            placeholder="Tìm kiếm banner theo tiêu đề..."
            defaultValue={search}
            onSearch={(val) => {
              setSearch(val);
              setPage(0);
            }}
            className="w-full sm:max-w-md"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={position}
              onValueChange={(v) => {
                setPosition(v);
                setPage(0);
              }}
            >
              <SelectTrigger className="w-full sm:w-[180px] border-slate-300 text-xs font-semibold">
                <SelectValue placeholder="Vị trí hiển thị" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả vị trí</SelectItem>
                {POSITION_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={status}
              onValueChange={(v) => {
                setStatus(v);
                setPage(0);
              }}
            >
              <SelectTrigger className="w-full sm:w-[170px] border-slate-300 text-xs font-semibold">
                <SelectValue placeholder="Trạng thái" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả trạng thái</SelectItem>
                <SelectItem value="ACTIVE">Đang hoạt động</SelectItem>
                <SelectItem value="INACTIVE">Tạm ẩn</SelectItem>
              </SelectContent>
            </Select>

            {hasActiveFilter && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setStatus('ALL');
                  setPosition('ALL');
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
            <TableHeader>
              <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                <TableHead className="w-16 font-semibold text-slate-700 text-xs py-3.5">ID</TableHead>
                <TableHead className="w-32 font-semibold text-slate-700 text-xs py-3.5">Hình ảnh</TableHead>
                <TableHead className="font-semibold text-slate-700 text-xs py-3.5">Tiêu đề & Nội dung</TableHead>
                <TableHead className="font-semibold text-slate-700 text-xs py-3.5">Vị trí</TableHead>
                <TableHead className="text-center font-semibold text-slate-700 text-xs py-3.5">Thứ tự</TableHead>
                <TableHead className="font-semibold text-slate-700 text-xs py-3.5">Trạng thái</TableHead>
                <TableHead className="font-semibold text-slate-700 text-xs py-3.5">Ngày tạo</TableHead>
                <TableHead className="text-center font-semibold text-slate-700 text-xs py-3.5">Hành động</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8 font-semibold text-slate-600">
                    Đang tải...
                  </TableCell>
                </TableRow>
              ) : banners.length > 0 ? (
                banners.map((banner) => {
                  const posMeta = getPositionMeta(banner.position);
                  return (
                    <TableRow key={banner.id} className="hover:bg-slate-50/80">
                      <TableCell className="font-mono text-xs font-bold text-slate-700">
                        #{banner.id}
                      </TableCell>
                      <TableCell>
                        <button
                          type="button"
                          onClick={() => openDetailDialog(banner.id)}
                          className="w-28 h-14 rounded-xl bg-slate-50 flex items-center justify-center overflow-hidden border border-slate-200/80 hover:border-[#0099FF] transition-colors cursor-pointer"
                          title="Xem chi tiết banner"
                        >
                          {banner.imageUrl ? (
                            <img
                              src={banner.imageUrl}
                              alt={banner.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ImageIcon className="text-slate-400 w-5 h-5" />
                          )}
                        </button>
                      </TableCell>
                      <TableCell className="max-w-xs">
                        <div className="font-semibold text-slate-900 text-xs truncate" title={banner.title}>
                          {banner.title}
                        </div>
                        {banner.subtitle && (
                          <div
                            className="text-xs text-slate-500 mt-0.5 truncate"
                            title={banner.subtitle}
                          >
                            {banner.subtitle}
                          </div>
                        )}
                        {banner.linkUrl && (
                          <div className="mt-1 flex items-center gap-1 text-[11px] font-mono text-[#0077cc] truncate">
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            <span className="truncate" title={banner.linkUrl}>
                              {banner.linkUrl}
                            </span>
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
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border whitespace-nowrap ${posMeta.badgeClass}`}
                        >
                          {posMeta.label}
                        </span>
                      </TableCell>
                      <TableCell className="text-center">
                        <span className="inline-flex items-center justify-center min-w-[28px] h-6 px-2 rounded-lg bg-slate-100 text-slate-700 font-mono text-xs font-bold border border-slate-200">
                          {banner.displayOrder ?? '-'}
                        </span>
                      </TableCell>
                      <TableCell>
                        <AdminStatusBadge status={banner.status} type="active" />
                      </TableCell>
                      <TableCell className="text-slate-500 text-xs whitespace-nowrap">
                        {banner.createdAt ? new Date(banner.createdAt).toLocaleDateString('vi-VN') : '---'}
                      </TableCell>
                      <TableCell className="text-center space-x-1.5 whitespace-nowrap py-3">
                        <AdminViewButton onClick={() => openDetailDialog(banner.id)} />
                        <AdminToggleButton
                          active={banner.status === 'ACTIVE'}
                          onToggle={() => handleUpdateStatus(banner)}
                          activeLabel="Tạm ẩn"
                          inactiveLabel="Mở lại"
                        />
                        <AdminEditButton onClick={() => openEditDialog(banner)} />
                        <AdminDeleteButton onClick={() => handleDelete(banner.id, banner.title)} />
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8 font-semibold text-slate-500">
                    Không tìm thấy dữ liệu banner
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>

          {totalPages > 0 && (
            <div className="flex items-center justify-between mt-4 border-t pt-4">
              <div className="text-sm font-medium text-slate-500">
                Tổng số: {totalElements} bản ghi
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
                <span className="text-sm font-medium text-slate-700">
                  Trang {page + 1} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  className="w-8 h-8"
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  disabled={page === totalPages - 1 || loading}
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

      {/* Dialog Thêm / Sửa Banner */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-slate-900">
              {editingBanner ? 'Sửa Banner' : 'Thêm Banner Mới'}
            </DialogTitle>
            <DialogDescription>
              Thiết lập hình ảnh, tiêu đề, vị trí và thứ tự hiển thị cho banner quảng cáo.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Hình ảnh Banner */}
            <div className="space-y-2">
              <Label className="text-xs font-bold text-slate-700">
                Hình ảnh banner <span className="text-red-500">*</span>
              </Label>
              <div className="relative w-full h-40 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden">
                {formData.imageUrl ? (
                  <>
                    <img
                      src={formData.imageUrl}
                      alt="Banner preview"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setFormData((prev) => ({
                          ...prev,
                          imageUrl: '',
                          cloudinaryPublicId: '',
                        }))
                      }
                      className="absolute top-2 right-2 p-1.5 rounded-lg bg-slate-900/70 hover:bg-slate-900 text-white transition-colors"
                      title="Xóa ảnh"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  <div className="flex flex-col items-center gap-1.5 text-slate-400">
                    <ImageIcon className="w-8 h-8" />
                    <span className="text-xs font-medium">Chưa có hình ảnh banner</span>
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <label className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-xs font-semibold transition-colors border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground h-9 px-4 cursor-pointer shrink-0">
                  {uploading ? (
                    'Đang tải lên...'
                  ) : (
                    <>
                      <UploadCloud className="w-4 h-4 mr-2" />
                      Tải ảnh lên
                    </>
                  )}
                  <input
                    type="file"
                    className="hidden"
                    accept="image/*"
                    onChange={handleImageUpload}
                    disabled={uploading}
                  />
                </label>
                <Input
                  value={formData.imageUrl}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      imageUrl: e.target.value,
                      cloudinaryPublicId: '',
                    }))
                  }
                  placeholder="Hoặc dán trực tiếp URL hình ảnh (https://...)"
                  className="text-xs"
                />
              </div>
            </div>

            {/* Tiêu đề */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">
                Tiêu đề banner <span className="text-red-500">*</span>
              </Label>
              <Input
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                placeholder="VD: Bộ sưu tập Thu Đông 2026..."
              />
            </div>

            {/* Phụ đề */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">Phụ đề / Mô tả ngắn</Label>
              <Textarea
                value={formData.subtitle}
                onChange={(e) => setFormData({ ...formData, subtitle: e.target.value })}
                placeholder="Nhập nội dung mô tả hiển thị kèm theo banner..."
                rows={2}
              />
            </div>

            {/* Đường dẫn liên kết */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">Đường dẫn liên kết (Link URL)</Label>
              <Input
                value={formData.linkUrl}
                onChange={(e) => setFormData({ ...formData, linkUrl: e.target.value })}
                placeholder="VD: /products hoặc /products?category=ao-khoac"
              />
            </div>

            {/* Vị trí & Thứ tự hiển thị */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Vị trí hiển thị</Label>
                <Select
                  value={formData.position}
                  onValueChange={(val) =>
                    setFormData({ ...formData, position: val as BannerPosition })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Chọn vị trí" />
                  </SelectTrigger>
                  <SelectContent>
                    {POSITION_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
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
                <Label className="text-xs font-bold text-slate-700">Thứ tự hiển thị</Label>
                <Input
                  type="number"
                  min={1}
                  value={formData.displayOrder}
                  onChange={(e) => setFormData({ ...formData, displayOrder: e.target.value })}
                  placeholder="Để trống để tự động xếp cuối"
                />
              </div>
            </div>

            {/* Trạng thái */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">Trạng thái</Label>
              <Select
                value={formData.status}
                onValueChange={(val) => setFormData({ ...formData, status: val })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Chọn trạng thái" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ACTIVE">Đang hoạt động</SelectItem>
                  <SelectItem value="INACTIVE">Tạm ẩn</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setIsDialogOpen(false)} disabled={saving}>
              Hủy
            </Button>
            <Button onClick={handleSave} disabled={saving || uploading}>
              {saving ? 'Đang lưu...' : 'Lưu lại'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Xem chi tiết Banner */}
      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-sky-50 text-[#0077cc] rounded-xl border border-sky-200">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle className="text-lg">Chi tiết Banner</DialogTitle>
                <DialogDescription>
                  Xem trước hình ảnh và thông tin cấu hình của banner
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {detailLoading ? (
            <div className="py-12 text-center text-sm font-semibold text-slate-500">
              Đang tải dữ liệu chi tiết banner...
            </div>
          ) : detailBanner ? (
            <div className="space-y-4 py-2">
              <div className="w-full h-52 rounded-xl overflow-hidden border border-slate-200 bg-slate-50 flex items-center justify-center">
                {detailBanner.imageUrl ? (
                  <img
                    src={detailBanner.imageUrl}
                    alt={detailBanner.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <ImageIcon className="w-10 h-10 text-slate-400" />
                )}
              </div>

              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                    Banner #{detailBanner.id}
                  </span>
                  <h3 className="text-base font-bold text-slate-900 mt-0.5 break-words">
                    {detailBanner.title}
                  </h3>
                  {detailBanner.subtitle && (
                    <p className="text-xs text-slate-600 mt-1 whitespace-pre-line">
                      {detailBanner.subtitle}
                    </p>
                  )}
                </div>
                <AdminStatusBadge status={detailBanner.status} type="active" />
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="p-3 bg-slate-50 rounded-lg border">
                  <span className="text-xs text-slate-500 block mb-1">Vị trí hiển thị</span>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                      getPositionMeta(detailBanner.position).badgeClass
                    }`}
                  >
                    {getPositionMeta(detailBanner.position).label}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg border">
                  <span className="text-xs text-slate-500 block mb-1">Thứ tự hiển thị</span>
                  <span className="font-mono font-bold text-slate-900">
                    #{detailBanner.displayOrder ?? '-'}
                  </span>
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-lg border">
                <span className="text-xs text-slate-500 font-semibold block mb-1">
                  Đường dẫn liên kết:
                </span>
                {detailBanner.linkUrl ? (
                  <a
                    href={detailBanner.linkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-mono text-[#0077cc] hover:underline break-all"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    {detailBanner.linkUrl}
                  </a>
                ) : (
                  <span className="text-xs text-slate-400 italic">Không có đường dẫn liên kết</span>
                )}
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>
                  Ngày tạo:{' '}
                  {detailBanner.createdAt
                    ? new Date(detailBanner.createdAt).toLocaleString('vi-VN')
                    : '---'}
                </span>
                <span>
                  Cập nhật:{' '}
                  {detailBanner.updatedAt
                    ? new Date(detailBanner.updatedAt).toLocaleString('vi-VN')
                    : '---'}
                </span>
              </div>
            </div>
          ) : (
            <div className="py-8 text-center text-sm text-slate-500">
              Không tìm thấy thông tin banner
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDetailOpen(false)}>
              Đóng
            </Button>
            {detailBanner && (
              <Button
                onClick={() => {
                  setIsDetailOpen(false);
                  openEditDialog(detailBanner);
                }}
              >
                Chỉnh sửa banner này
              </Button>
            )}
          </DialogFooter>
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
