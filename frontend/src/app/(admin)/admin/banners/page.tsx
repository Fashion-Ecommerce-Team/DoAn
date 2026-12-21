'use client';

import { useEffect, useState, useCallback } from 'react';
import { Card, CardContent, CardHeader } from '@admin/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@admin/components/ui/table';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@admin/components/ui/select';
import {
  getBanners,
  getBannerById,
  createBanner,
  updateBanner,
  updateBannerStatus,
  deleteBanner,
  uploadImage,
} from '@admin/services';
import { BannerResponse, BannerRequest, BannerPosition, BannerStatus } from '@admin/types';
import { toast } from 'sonner';
import AdminSearchBar from '@/features/admin/components/common/AdminSearchBar';
import AdminPageHeader from '@/features/admin/components/common/AdminPageHeader';
import AdminStatusBadge from '@/features/admin/components/common/AdminStatusBadge';
import AdminConfirmDialog from '@/features/admin/components/common/AdminConfirmDialog';
import {
  AdminViewButton,
  AdminToggleButton,
  AdminEditButton,
  AdminDeleteButton,
  handleRowDoubleClick,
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

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

// Cấu hình vị trí banner: hiện chỉ kích hoạt Trang chủ (HERO).
// Khi cần mở rộng sau này, chỉ cần thêm 'SIDEBAR' hoặc 'FOOTER' vào ENABLED_POSITIONS.
const ENABLED_POSITIONS: BannerPosition[] = ['HERO'];

const ALL_POSITION_OPTIONS: { value: BannerPosition; label: string; badgeClass: string }[] = [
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

const POSITION_OPTIONS = ALL_POSITION_OPTIONS.filter((item) =>
  ENABLED_POSITIONS.includes(item.value)
);

function getPositionMeta(position?: string) {
  const normalized = (position || '').toUpperCase();
  return (
    ALL_POSITION_OPTIONS.find((item) => item.value === normalized) || {
      value: normalized || 'HERO',
      label: normalized || '---',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-200/80',
    }
  );
}

function getApiErrorMessage(error: unknown, fallback: string): string {
  const err = error as { response?: { data?: { message?: string } } };
  return err?.response?.data?.message || fallback;
}

interface BannerFormState {
  title: string;
  subtitle: string;
  imageUrl: string;
  cloudinaryPublicId: string;
  linkUrl: string;
  position: BannerPosition;
  displayOrder: string;
  status: BannerStatus;
}

const INITIAL_FORM: BannerFormState = {
  title: '',
  subtitle: '',
  imageUrl: '',
  cloudinaryPublicId: '',
  linkUrl: '',
  position: 'HERO',
  displayOrder: '1',
  status: 'ACTIVE',
};

export default function BannerPage() {
  const [banners, setBanners] = useState<BannerResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [position, setPosition] = useState('ALL');

  // Pagination
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);

  // Dialog state (Create / Edit)
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState<BannerResponse | null>(null);
  const [formData, setFormData] = useState<BannerFormState>(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Row action loading states
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; title: string } | null>(null);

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
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Lỗi khi tải danh sách banner'));
    } finally {
      setLoading(false);
    }
  }, [page, search, status, position]);

  useEffect(() => {
    loadBanners();
  }, [loadBanners]);

  const openCreateDialog = () => {
    setEditingBanner(null);
    setFormData(INITIAL_FORM);
    setIsDialogOpen(true);
  };

  const openEditDialog = (banner: BannerResponse) => {
    const normalizedPos = (banner.position?.toUpperCase() || 'HERO') as BannerPosition;
    const normalizedStatus: BannerStatus =
      banner.status?.toUpperCase() === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';

    setEditingBanner(banner);
    setFormData({
      title: banner.title || '',
      subtitle: banner.subtitle || '',
      imageUrl: banner.imageUrl || '',
      cloudinaryPublicId: banner.cloudinaryPublicId || '',
      linkUrl: banner.linkUrl || '',
      position: POSITION_OPTIONS.some((p) => p.value === normalizedPos) ? normalizedPos : 'HERO',
      displayOrder:
        banner.displayOrder !== undefined && banner.displayOrder !== null
          ? String(banner.displayOrder)
          : '',
      status: normalizedStatus,
    });
    setIsDialogOpen(true);
  };

  const openDetailDialog = async (id: number) => {
    setDetailBanner(null);
    setDetailLoading(true);
    setIsDetailOpen(true);
    try {
      const data = await getBannerById(id);
      setDetailBanner(data);
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Lỗi khi tải chi tiết banner'));
      setIsDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Vui lòng chọn tệp hình ảnh hợp lệ');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      toast.error('Kích thước ảnh không được vượt quá 10MB');
      e.target.value = '';
      return;
    }

    setUploading(true);
    try {
      const res = await uploadImage(file);
      setFormData((prev) => ({
        ...prev,
        imageUrl: res.url,
        cloudinaryPublicId: res.publicId || '',
      }));
      toast.success('Tải ảnh banner lên thành công');
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, 'Tải ảnh lên thất bại. Bạn có thể dán trực tiếp URL ảnh.')
      );
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.title.trim()) {
      toast.error('Vui lòng nhập tiêu đề banner');
      return;
    }
    if (!formData.imageUrl.trim()) {
      toast.error('Vui lòng tải lên hoặc nhập đường dẫn hình ảnh banner');
      return;
    }

    let parsedOrder: number | undefined = editingBanner ? undefined : 1;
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
      status: formData.status,
    };

    setSaving(true);
    try {
      if (editingBanner) {
        await updateBanner(editingBanner.id, payload);
        toast.success('Cập nhật banner thành công');
        setIsDialogOpen(false);
        loadBanners();
      } else {
        await createBanner(payload);
        toast.success('Thêm banner thành công');
        setIsDialogOpen(false);
        if (page === 0) {
          loadBanners();
        } else {
          setPage(0);
        }
      }
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Lỗi khi lưu banner'));
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateStatus = async (banner: BannerResponse) => {
    const newStatus: BannerStatus = banner.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setTogglingId(banner.id);
    try {
      await updateBannerStatus(banner.id, newStatus);
      toast.success(newStatus === 'ACTIVE' ? 'Đã bật hiển thị banner' : 'Đã tạm ẩn banner');
      loadBanners();
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Lỗi khi cập nhật trạng thái'));
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = (id: number, title: string) => {
    setDeleteTarget({ id, title });
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeletingId(deleteTarget.id);
    try {
      await deleteBanner(deleteTarget.id);
      toast.success('Xóa banner thành công');
      if (banners.length === 1 && page > 0) {
        setPage((p) => p - 1);
      } else {
        loadBanners();
      }
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Lỗi khi xóa banner'));
    } finally {
      setDeletingId(null);
      setDeleteTarget(null);
    }
  };

  const hasActiveFilter = status !== 'ALL' || position !== 'ALL' || Boolean(search);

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
            {POSITION_OPTIONS.length > 1 && (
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
            )}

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
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                  <TableHead className="w-16 font-semibold text-slate-700 text-xs py-3.5">
                    ID
                  </TableHead>
                  <TableHead className="w-32 font-semibold text-slate-700 text-xs py-3.5">
                    Hình ảnh
                  </TableHead>
                  <TableHead className="font-semibold text-slate-700 text-xs py-3.5">
                    Tiêu đề &amp; Nội dung
                  </TableHead>
                  <TableHead className="font-semibold text-slate-700 text-xs py-3.5">
                    Vị trí
                  </TableHead>
                  <TableHead className="text-center font-semibold text-slate-700 text-xs py-3.5">
                    Thứ tự
                  </TableHead>
                  <TableHead className="font-semibold text-slate-700 text-xs py-3.5">
                    Trạng thái
                  </TableHead>
                  <TableHead className="font-semibold text-slate-700 text-xs py-3.5">
                    Ngày tạo
                  </TableHead>
                  <TableHead className="text-center font-semibold text-slate-700 text-xs py-3.5">
                    Hành động
                  </TableHead>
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
                    const isRowBusy = togglingId === banner.id || deletingId === banner.id;
                    return (
                      <TableRow
                        key={banner.id}
                        onDoubleClick={(e) => handleRowDoubleClick(e, () => openDetailDialog(banner.id))}
                        className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                      >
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
                              /* eslint-disable-next-line @next/next/no-img-element */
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
                          <div
                            className="font-semibold text-slate-900 text-xs truncate"
                            title={banner.title}
                          >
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
                          {banner.createdAt
                            ? new Date(banner.createdAt).toLocaleDateString('vi-VN')
                            : '---'}
                        </TableCell>
                        <TableCell className="text-center space-x-1.5 whitespace-nowrap py-3">
                          <AdminViewButton onClick={() => openDetailDialog(banner.id)} />
                          <AdminToggleButton
                            active={banner.status === 'ACTIVE'}
                            onToggle={() => handleUpdateStatus(banner)}
                            disabled={isRowBusy}
                            activeLabel="Tạm ẩn"
                            inactiveLabel="Mở lại"
                          />
                          <AdminEditButton
                            onClick={() => openEditDialog(banner)}
                            disabled={isRowBusy}
                          />
                          <AdminDeleteButton
                            onClick={() => handleDelete(banner.id, banner.title)}
                            disabled={isRowBusy}
                          />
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
          </div>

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

          <form onSubmit={handleSave} className="space-y-4 py-2">
            {/* Hình ảnh Banner */}
            <div className="space-y-2">
              <Label className="text-xs font-bold text-slate-700">
                Hình ảnh banner <span className="text-red-500">*</span>
              </Label>
              <div className="relative w-full h-40 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden">
                {formData.imageUrl ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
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
                onChange={(e) => setFormData((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="VD: Bộ sưu tập Thu Đông 2026..."
              />
            </div>

            {/* Phụ đề */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">Phụ đề / Mô tả ngắn</Label>
              <Textarea
                value={formData.subtitle}
                onChange={(e) => setFormData((prev) => ({ ...prev, subtitle: e.target.value }))}
                placeholder="Nhập nội dung mô tả hiển thị kèm theo banner..."
                rows={2}
              />
            </div>

            {/* Đường dẫn liên kết */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">
                Đường dẫn liên kết (Link URL)
              </Label>
              <Input
                value={formData.linkUrl}
                onChange={(e) => setFormData((prev) => ({ ...prev, linkUrl: e.target.value }))}
                placeholder="VD: /products hoặc /products?category=ao-khoac"
              />
            </div>

            {/* Vị trí & Thứ tự hiển thị */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Vị trí hiển thị</Label>
                {POSITION_OPTIONS.length > 1 ? (
                  <Select
                    value={formData.position}
                    onValueChange={(val) =>
                      setFormData((prev) => ({ ...prev, position: val as BannerPosition }))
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
                    </SelectContent>
                  </Select>
                ) : (
                  <div className="flex h-10 w-full items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-700">
                    <span>{POSITION_OPTIONS[0]?.label || 'Trang chủ (Hero)'}</span>
                    <span className="text-[11px] font-bold text-[#0077cc] bg-sky-50 border border-sky-200/80 px-2 py-0.5 rounded-full">
                      Mặc định
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Thứ tự hiển thị</Label>
                <Input
                  type="number"
                  min={1}
                  value={formData.displayOrder}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, displayOrder: e.target.value }))
                  }
                  placeholder={
                    editingBanner
                      ? 'Nhập thứ tự hiển thị (từ 1)'
                      : 'Mặc định là 1 (đẩy banner cũ xuống dưới)'
                  }
                />
                {!editingBanner && (
                  <p className="text-[11px] text-slate-500">
                    Mặc định là 1; các banner hiện có sẽ tự động đẩy xuống theo bậc thang (2, 3, ...).
                  </p>
                )}
              </div>
            </div>

            {/* Trạng thái */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">Trạng thái</Label>
              <Select
                value={formData.status}
                onValueChange={(val) =>
                  setFormData((prev) => ({ ...prev, status: val as BannerStatus }))
                }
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

            <DialogFooter className="gap-2 sm:gap-0 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsDialogOpen(false)}
                disabled={saving}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={saving || uploading}>
                {saving ? 'Đang lưu...' : 'Lưu lại'}
              </Button>
            </DialogFooter>
          </form>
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
                  /* eslint-disable-next-line @next/next/no-img-element */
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
        </DialogContent>
      </Dialog>

      <AdminConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && deletingId === null) setDeleteTarget(null);
        }}
        title="Xóa banner"
        description={`Bạn có chắc chắn muốn xóa banner "${deleteTarget?.title ?? ''}"?`}
        confirmText="Xóa banner"
        variant="danger"
        loading={deletingId !== null}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
