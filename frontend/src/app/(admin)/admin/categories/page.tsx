'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader } from '@admin/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@admin/components/ui/table';
import { Button } from '@admin/components/ui/button';
import { Input } from '@admin/components/ui/input';
import { Textarea } from '@admin/components/ui/textarea';
import { getCategories, deleteCategory, updateCategoryStatus, createCategory, updateCategory, uploadImage } from '@admin/services';
import { CategoryResponse } from '@admin/types';
import { toast } from 'sonner';
import AdminSearchBar from '@/features/admin/components/common/AdminSearchBar';
import AdminPageHeader from '@/features/admin/components/common/AdminPageHeader';
import AdminStatusBadge from '@/features/admin/components/common/AdminStatusBadge';
import AdminConfirmDialog from '@/features/admin/components/common/AdminConfirmDialog';
import { AdminToggleButton, AdminEditButton, AdminDeleteButton } from '@/features/admin/components/common/AdminTableActions';
import { ChevronLeft, ChevronRight, ImageIcon, UploadCloud, Plus, RotateCcw, X } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@admin/components/ui/dialog';
import { Label } from '@admin/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@admin/components/ui/select';

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

function isImageUrl(value?: string | null): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return /^(https?:\/\/|\/|data:image\/)/i.test(trimmed);
}

export default function CategoryPage() {
  const [categories, setCategories] = useState<CategoryResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  
  // Pagination
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);

  // Dialog state
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<CategoryResponse | null>(null);
  const [formData, setFormData] = useState({ name: '', description: '', icon: '' });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const loadCategories = async () => {
    setLoading(true);
    try {
      const statusParam = status === 'ALL' ? undefined : status;
      const data = await getCategories(page, 10, search || undefined, statusParam);
      setCategories(data.content);
      setTotalPages(data.totalPages);
      setTotalElements(data.totalElements);
    } catch {
      toast.error('Lỗi khi tải danh sách danh mục');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCategories();
  }, [search, status, page]);

  const handleDelete = (id: number) => {
    setDeleteId(id);
  };

  const confirmDelete = async () => {
    if (deleteId === null) return;
    setDeleting(true);
    try {
      await deleteCategory(deleteId);
      toast.success('Xóa danh mục thành công');
      loadCategories();
    } catch {
      toast.error('Lỗi khi xóa danh mục');
    } finally {
      setDeleting(false);
      setDeleteId(null);
    }
  };

  const handleUpdateStatus = async (cat: CategoryResponse) => {
    try {
      const newStatus = cat.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
      await updateCategoryStatus(cat.id, newStatus);
      toast.success('Cập nhật trạng thái thành công');
      loadCategories();
    } catch {
      toast.error('Lỗi khi cập nhật trạng thái');
    }
  };

  const openCreateDialog = () => {
    setEditingCat(null);
    setFormData({ name: '', description: '', icon: '' });
    setIsDialogOpen(true);
  };

  const openEditDialog = (cat: CategoryResponse) => {
    setEditingCat(cat);
    setFormData({
      name: cat.name || '',
      description: cat.description || '',
      icon: cat.icon || '',
    });
    setIsDialogOpen(true);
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
      setFormData((prev) => ({ ...prev, icon: res.url }));
      toast.success('Tải ảnh danh mục lên thành công');
    } catch {
      toast.error('Lỗi khi tải ảnh lên. Bạn có thể dán trực tiếp URL ảnh.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSave = async () => {
    if (!formData.name.trim()) {
      toast.error('Vui lòng nhập tên danh mục');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: formData.name.trim(),
        description: formData.description.trim(),
        icon: formData.icon.trim(),
        parentId: undefined,
      };
      if (editingCat) {
        await updateCategory(editingCat.id, {
          ...payload,
          status: editingCat.status || 'ACTIVE',
        });
        toast.success('Cập nhật danh mục thành công');
      } else {
        await createCategory({
          ...payload,
          status: 'ACTIVE',
        });
        toast.success('Thêm danh mục thành công');
      }
      setIsDialogOpen(false);
      loadCategories();
    } catch (error: unknown) {
      const err = error as { response?: { data?: { message?: string } } };
      toast.error(err?.response?.data?.message || 'Lỗi khi lưu danh mục');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Quản lý Danh mục"
        description="Quản lý hệ thống phân loại danh mục sản phẩm thời trang"
        badge={totalElements}
        action={
          <Button className="gap-2 shadow-sm font-semibold" onClick={openCreateDialog}>
            <Plus className="w-4 h-4" />
            Thêm Danh Mục
          </Button>
        }
      />

      <Card>
        <CardHeader className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 py-4">
          <AdminSearchBar
            placeholder="Tìm kiếm danh mục theo tên..."
            defaultValue={search}
            onSearch={(val) => {
              setSearch(val);
              setPage(0);
            }}
            className="w-full sm:max-w-md"
          />
          <div className="flex items-center gap-2">
            <Select value={status} onValueChange={(v) => { setStatus(v); setPage(0); }}>
              <SelectTrigger className="w-full sm:w-[170px] border-slate-300 text-xs font-semibold">
                <SelectValue placeholder="Trạng thái" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả trạng thái</SelectItem>
                <SelectItem value="ACTIVE">Đang hoạt động</SelectItem>
                <SelectItem value="INACTIVE">Tạm ẩn</SelectItem>
              </SelectContent>
            </Select>

            {(status !== 'ALL' || search) && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setStatus('ALL');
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
                <TableHead className="w-20 font-semibold text-slate-700 text-xs py-3.5">Ảnh / Icon</TableHead>
                <TableHead className="font-semibold text-slate-700 text-xs py-3.5">Tên danh mục</TableHead>
                <TableHead className="font-semibold text-slate-700 text-xs py-3.5">Đường dẫn</TableHead>
                <TableHead className="font-semibold text-slate-700 text-xs py-3.5">Mô tả</TableHead>
                <TableHead className="font-semibold text-slate-700 text-xs py-3.5">Trạng thái</TableHead>
                <TableHead className="font-semibold text-slate-700 text-xs py-3.5">Ngày tạo</TableHead>
                <TableHead className="font-semibold text-slate-700 text-xs py-3.5">Cập nhật</TableHead>
                <TableHead className="text-center font-semibold text-slate-700 text-xs py-3.5">Hành động</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-8 font-semibold text-slate-600">Đang tải...</TableCell>
                </TableRow>
              ) : categories.length > 0 ? (
                categories.map((cat) => (
                  <TableRow key={cat.id} className="hover:bg-slate-50/80">
                    <TableCell className="font-mono text-xs font-bold text-slate-700">#{cat.id}</TableCell>
                    <TableCell>
                      <div className="w-12 h-12 rounded-xl bg-slate-50 flex items-center justify-center overflow-hidden border border-slate-200/80 p-1">
                        {isImageUrl(cat.icon) ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={cat.icon}
                            alt={cat.name}
                            className="w-full h-full object-cover rounded-lg"
                          />
                        ) : cat.icon ? (
                          <span className="text-xs font-semibold text-slate-600 truncate px-1" title={cat.icon}>
                            {cat.icon}
                          </span>
                        ) : (
                          <ImageIcon className="text-slate-400 w-5 h-5" />
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="font-semibold text-slate-900 text-xs">{cat.name}</TableCell>
                    <TableCell>
                      <span className="inline-block font-mono text-[11px] text-slate-600 bg-slate-50 px-2 py-0.5 rounded border border-slate-200">
                        {cat.slug || '---'}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs text-slate-600 font-medium max-w-xs truncate" title={cat.description || ''}>
                      {cat.description || '---'}
                    </TableCell>
                    <TableCell><AdminStatusBadge status={cat.status} type="active" /></TableCell>
                    <TableCell className="text-slate-500 text-xs whitespace-nowrap">{cat.createdAt ? new Date(cat.createdAt).toLocaleDateString('vi-VN') : '---'}</TableCell>
                    <TableCell className="text-slate-500 text-xs whitespace-nowrap">{cat.updatedAt ? new Date(cat.updatedAt).toLocaleDateString('vi-VN') : '---'}</TableCell>
                    <TableCell className="text-center space-x-1.5 whitespace-nowrap py-3">
                      <AdminToggleButton
                        active={cat.status === 'ACTIVE'}
                        onToggle={() => handleUpdateStatus(cat)}
                        activeLabel="Tạm ẩn"
                        inactiveLabel="Mở lại"
                      />
                      <AdminEditButton onClick={() => openEditDialog(cat)} />
                      {cat.status !== 'DELETED' && (
                        <AdminDeleteButton onClick={() => handleDelete(cat.id)} />
                      )}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-8 font-semibold text-slate-500">
                    Không tìm thấy dữ liệu danh mục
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
                  onClick={() => setPage(p => Math.max(0, p - 1))}
                  disabled={page === 0 || loading}
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <span className="text-sm font-medium text-slate-700">Trang {page + 1} / {totalPages}</span>
                <Button 
                  variant="outline" 
                  size="icon"
                  className="w-8 h-8"
                  onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
                  disabled={page === totalPages - 1 || loading}
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="bg-white text-slate-900">
          <DialogHeader>
            <DialogTitle className="text-slate-900">{editingCat ? 'Sửa Danh Mục' : 'Thêm Danh Mục Mới'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label className="text-slate-700 font-semibold">Tên danh mục <span className="text-red-500">*</span></Label>
              <Input 
                value={formData.name} 
                onChange={e => setFormData({ ...formData, name: e.target.value })} 
                placeholder="Nhập tên..." 
                className="bg-white text-slate-900"
              />
            </div>

            <div className="space-y-2">
              <Label className="text-slate-700 font-semibold">Ảnh / Icon Danh Mục</Label>
              <div className="flex items-start gap-4">
                <div className="relative w-20 h-20 rounded-xl border border-slate-200 flex items-center justify-center bg-slate-50 overflow-hidden shrink-0">
                  {isImageUrl(formData.icon) ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={formData.icon}
                        alt="Category icon preview"
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setFormData((prev) => ({ ...prev, icon: '' }))}
                        title="Xóa ảnh"
                        className="absolute top-1 right-1 p-1 rounded-md bg-slate-900/70 hover:bg-slate-900 text-white transition-colors cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </>
                  ) : (
                    <ImageIcon className="text-slate-400 w-8 h-8" />
                  )}
                </div>
                <div className="flex-1 space-y-2">
                  <label className="inline-flex items-center justify-center whitespace-nowrap rounded-lg text-xs font-semibold transition-colors border border-slate-200 bg-white text-slate-700 shadow-xs hover:bg-sky-50 hover:text-[#0077cc] hover:border-sky-200 h-9 px-4 cursor-pointer w-full">
                    {uploading ? 'Đang tải lên...' : (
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
                    value={formData.icon}
                    onChange={(e) => setFormData({ ...formData, icon: e.target.value })}
                    placeholder="Hoặc dán trực tiếp URL ảnh (https://...)"
                    className="text-xs bg-white text-slate-900"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-slate-700 font-semibold">Mô tả</Label>
              <Textarea 
                value={formData.description} 
                onChange={e => setFormData({ ...formData, description: e.target.value })} 
                placeholder="Nhập mô tả..." 
                rows={4}
                className="bg-white text-slate-900"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Hủy</Button>
            <Button onClick={handleSave} disabled={saving || uploading}>
              {saving ? 'Đang lưu...' : 'Lưu lại'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AdminConfirmDialog
        open={deleteId !== null}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteId(null);
        }}
        title="Xóa danh mục"
        description="Bạn có chắc chắn muốn xóa danh mục này? Hành động này không thể hoàn tác."
        confirmText="Xóa danh mục"
        variant="danger"
        loading={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
