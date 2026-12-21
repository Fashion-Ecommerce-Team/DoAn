'use client';

import React, { useState, useEffect, useCallback } from 'react';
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@admin/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@admin/components/ui/select';
import {
  getAdminContacts,
  getAdminContactStats,
  getAdminContactById,
  replyAdminContact,
  updateAdminContactStatus,
  deleteAdminContact,
} from '@admin/services';
import {
  ContactMessageResponse,
  ContactStatsResponse,
  ContactStatus,
} from '@admin/types';
import AdminPageHeader from '@/features/admin/components/common/AdminPageHeader';
import AdminSearchBar from '@/features/admin/components/common/AdminSearchBar';
import AdminConfirmDialog from '@/features/admin/components/common/AdminConfirmDialog';
import {
  AdminViewButton,
  AdminDeleteButton,
  handleRowDoubleClick,
} from '@/features/admin/components/common/AdminTableActions';
import { toast } from 'sonner';
import { useAdminPolling } from '@/features/admin/hooks/useAdminPolling';
import {
  Mail,
  Inbox,
  CheckCircle2,
  Eye,
  Send,
  RefreshCw,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Clock,
  User as UserIcon,
  MessageSquare,
} from 'lucide-react';

const STATUS_META: Record<
  string,
  { label: string; dotColor: string; badgeClass: string }
> = {
  NEW: {
    label: 'Mới gửi',
    dotColor: '#f59e0b',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200/80',
  },
  READ: {
    label: 'Đã xem',
    dotColor: '#0099FF',
    badgeClass: 'bg-sky-50 text-[#0077cc] border-sky-200/80',
  },
  REPLIED: {
    label: 'Đã phản hồi',
    dotColor: '#10b981',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
  },
  CLOSED: {
    label: 'Đã đóng',
    dotColor: '#64748b',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200/80',
  },
};

function getStatusMeta(status?: string) {
  const key = (status || 'NEW').toUpperCase();
  return STATUS_META[key] || STATUS_META.NEW;
}

function getApiErrorMessage(error: unknown, fallback: string): string {
  const err = error as { response?: { data?: { message?: string } } };
  return err?.response?.data?.message || fallback;
}

export default function AdminContactsPage() {
  const [contacts, setContacts] = useState<ContactMessageResponse[]>([]);
  const [stats, setStats] = useState<ContactStatsResponse>({
    total: 0,
    newCount: 0,
    readCount: 0,
    repliedCount: 0,
    closedCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Pagination
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);

  // Detail & Reply dialog
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedContact, setSelectedContact] =
    useState<ContactMessageResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replying, setReplying] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ContactMessageResponse | null>(null);

  const loadStats = useCallback(async () => {
    try {
      const data = await getAdminContactStats();
      setStats(data);
    } catch {
      // ignore stats error
    }
  }, []);

  const loadContacts = useCallback(async (silent: boolean = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await getAdminContacts(
        page,
        10,
        statusFilter === 'ALL' ? undefined : statusFilter,
        search || undefined
      );
      setContacts(data.content || []);
      setTotalPages(data.totalPages || 0);
      setTotalElements(data.totalElements || 0);
    } catch (error) {
      if (!silent) {
        toast.error(
          getApiErrorMessage(error, 'Lỗi khi tải danh sách tin nhắn liên hệ')
        );
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [page, statusFilter, search]);

  useEffect(() => {
    loadContacts();
  }, [loadContacts]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  useAdminPolling(() => {
    void loadContacts(true);
    void loadStats();
  }, 20000, !isDialogOpen);

  const handleRefresh = () => {
    loadContacts();
    loadStats();
  };

  const handleOpenDetail = async (item: ContactMessageResponse) => {
    setIsDialogOpen(true);
    setSelectedContact(item);
    setReplyText(item.adminReply || '');
    setDetailLoading(true);
    try {
      const detail = await getAdminContactById(item.id);
      setSelectedContact(detail);
      setReplyText(detail.adminReply || '');
      if (item.status === 'NEW' && detail.status !== 'NEW') {
        loadContacts();
        loadStats();
      }
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, 'Không thể tải chi tiết tin nhắn liên hệ')
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const handleReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContact) return;
    if (!replyText.trim()) {
      toast.error('Vui lòng nhập nội dung phản hồi trước khi gửi');
      return;
    }

    setReplying(true);
    try {
      const res = await replyAdminContact(selectedContact.id, replyText.trim());
      setSelectedContact(res.data);
      toast.success(res.message);
      loadContacts();
      loadStats();
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Gửi phản hồi thất bại'));
    } finally {
      setReplying(false);
    }
  };

  const handleStatusChange = async (newStatus: ContactStatus) => {
    if (!selectedContact || selectedContact.status === newStatus) return;
    setUpdatingStatus(true);
    try {
      const updated = await updateAdminContactStatus(
        selectedContact.id,
        newStatus
      );
      setSelectedContact(updated);
      toast.success('Đã cập nhật trạng thái tin nhắn');
      loadContacts();
      loadStats();
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Lỗi khi cập nhật trạng thái'));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleDelete = (item: ContactMessageResponse) => {
    setDeleteTarget(item);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeletingId(deleteTarget.id);
    try {
      await deleteAdminContact(deleteTarget.id);
      toast.success(`Đã xóa tin nhắn #${deleteTarget.id}`);
      if (selectedContact?.id === deleteTarget.id) {
        setIsDialogOpen(false);
        setSelectedContact(null);
      }
      loadContacts();
      loadStats();
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Lỗi khi xóa tin nhắn liên hệ'));
    } finally {
      setDeletingId(null);
      setDeleteTarget(null);
    }
  };

  const hasFilter = statusFilter !== 'ALL' || search.trim() !== '';

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Quản lý Liên hệ Khách hàng"
        description="Tiếp nhận, theo dõi và phản hồi trực tiếp tin nhắn từ khách hàng qua email và thông báo hệ thống"
        badge={stats.total}
        action={
          <Button
            type="button"
            variant="outline"
            onClick={handleRefresh}
            className="gap-2 font-semibold"
          >
            <RefreshCw className="w-4 h-4" />
            Làm mới
          </Button>
        }
      />

      {/* Thống kê nhanh theo trạng thái */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => {
            setStatusFilter('ALL');
            setPage(0);
          }}
          className={`text-left p-4 rounded-2xl border bg-white transition-all cursor-pointer ${
            statusFilter === 'ALL'
              ? 'border-[#0099FF] ring-2 ring-[#0099FF]/20 shadow-xs'
              : 'border-slate-200/80 hover:border-slate-300 shadow-xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Tổng tin nhắn
            </span>
            <div className="p-2 rounded-xl bg-sky-50 text-[#0077cc]">
              <Inbox className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {stats.total}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter('NEW');
            setPage(0);
          }}
          className={`text-left p-4 rounded-2xl border bg-white transition-all cursor-pointer ${
            statusFilter === 'NEW'
              ? 'border-amber-400 ring-2 ring-amber-400/20 shadow-xs'
              : 'border-slate-200/80 hover:border-slate-300 shadow-xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Mới gửi
            </span>
            <div className="p-2 rounded-xl bg-amber-50 text-amber-600">
              <Mail className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {stats.newCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter('READ');
            setPage(0);
          }}
          className={`text-left p-4 rounded-2xl border bg-white transition-all cursor-pointer ${
            statusFilter === 'READ'
              ? 'border-[#0099FF] ring-2 ring-[#0099FF]/20 shadow-xs'
              : 'border-slate-200/80 hover:border-slate-300 shadow-xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Đã xem
            </span>
            <div className="p-2 rounded-xl bg-sky-50 text-[#0077cc]">
              <Eye className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {stats.readCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter('REPLIED');
            setPage(0);
          }}
          className={`text-left p-4 rounded-2xl border bg-white transition-all cursor-pointer ${
            statusFilter === 'REPLIED'
              ? 'border-emerald-400 ring-2 ring-emerald-400/20 shadow-xs'
              : 'border-slate-200/80 hover:border-slate-300 shadow-xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Đã phản hồi
            </span>
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {stats.repliedCount}
          </p>
        </button>
      </div>

      {/* Bộ lọc & Bảng danh sách */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 py-4">
          <AdminSearchBar
            placeholder="Tìm theo tên, email hoặc nội dung tin nhắn..."
            defaultValue={search}
            onSearch={(val) => {
              setSearch(val);
              setPage(0);
            }}
            className="w-full sm:max-w-md"
          />

          <div className="flex items-center gap-2">
            <Select
              value={statusFilter}
              onValueChange={(val) => {
                setStatusFilter(val);
                setPage(0);
              }}
            >
              <SelectTrigger className="w-full sm:w-[180px] border-slate-200 text-xs font-semibold text-slate-700 bg-white">
                <SelectValue placeholder="Lọc trạng thái" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả trạng thái</SelectItem>
                <SelectItem value="NEW">Mới gửi</SelectItem>
                <SelectItem value="READ">Đã xem</SelectItem>
                <SelectItem value="REPLIED">Đã phản hồi</SelectItem>
                <SelectItem value="CLOSED">Đã đóng</SelectItem>
              </SelectContent>
            </Select>

            {hasFilter && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('ALL');
                  setPage(0);
                }}
                className="h-10 px-3 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                Đặt lại
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                  <TableHead className="w-16 text-xs font-bold uppercase text-slate-600">
                    ID
                  </TableHead>
                  <TableHead className="min-w-[210px] text-xs font-bold uppercase text-slate-600">
                    Người gửi
                  </TableHead>
                  <TableHead className="min-w-[280px] text-xs font-bold uppercase text-slate-600">
                    Nội dung tin nhắn
                  </TableHead>
                  <TableHead className="w-36 text-xs font-bold uppercase text-slate-600">
                    Trạng thái
                  </TableHead>
                  <TableHead className="w-40 text-xs font-bold uppercase text-slate-600">
                    Thời gian gửi
                  </TableHead>
                  <TableHead className="w-48 text-right text-xs font-bold uppercase text-slate-600">
                    Thao tác
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="h-32 text-center text-sm font-medium text-slate-500"
                    >
                      Đang tải danh sách tin nhắn liên hệ...
                    </TableCell>
                  </TableRow>
                ) : contacts.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="h-36 text-center text-sm font-medium text-slate-500"
                    >
                      Chưa có tin nhắn liên hệ nào phù hợp.
                    </TableCell>
                  </TableRow>
                ) : (
                  contacts.map((item) => {
                    const meta = getStatusMeta(item.status);
                    const isNew = item.status === 'NEW';
                    return (
                      <TableRow
                        key={item.id}
                        onDoubleClick={(e) => handleRowDoubleClick(e, () => handleOpenDetail(item))}
                        className={
                          isNew
                            ? 'bg-sky-50/30 hover:bg-sky-50/60 transition-colors cursor-pointer'
                            : 'hover:bg-slate-50/70 transition-colors cursor-pointer'
                        }
                      >
                        <TableCell className="font-mono text-xs font-bold text-slate-600">
                          #{item.id}
                        </TableCell>

                        <TableCell>
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-bold text-slate-900">
                                {item.fullName}
                              </span>
                              {item.userId ? (
                                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-[#0077cc] border border-sky-200/80">
                                  User #{item.userId}
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200/80">
                                  Khách
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 font-medium">
                              {item.email}
                            </p>
                          </div>
                        </TableCell>

                        <TableCell>
                          <p className="text-xs text-slate-700 line-clamp-2 leading-relaxed">
                            {item.message}
                          </p>
                          {item.adminReply && (
                            <p className="mt-1 text-[11px] font-medium text-emerald-700 line-clamp-1">
                              ↳ Đã trả lời: {item.adminReply}
                            </p>
                          )}
                        </TableCell>

                        <TableCell>
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold border whitespace-nowrap ${meta.badgeClass}`}
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: meta.dotColor }}
                            />
                            {meta.label}
                          </span>
                        </TableCell>

                        <TableCell className="text-xs font-medium text-slate-500 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            {item.createdAt}
                          </span>
                        </TableCell>

                        <TableCell className="text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <AdminViewButton
                              label={item.adminReply ? 'Xem' : 'Phản hồi'}
                              onClick={() => handleOpenDetail(item)}
                            />
                            <AdminDeleteButton
                              disabled={deletingId === item.id}
                              onClick={() => handleDelete(item)}
                            />
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Phân trang */}
          {totalPages > 0 && (
            <div className="px-6 py-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="text-xs font-medium text-slate-500">
                Tổng số: <strong className="text-slate-800">{totalElements}</strong> tin nhắn
              </div>
              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="w-8 h-8"
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0 || loading}
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <span className="text-xs font-semibold text-slate-700">
                  Trang {page + 1} / {totalPages}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="w-8 h-8"
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  disabled={page >= totalPages - 1 || loading}
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dialog Xem Chi Tiết & Gửi Phản Hồi */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto bg-white text-slate-900">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-sky-50 text-[#0077cc] rounded-xl border border-sky-200/80">
                <MessageSquare className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold text-slate-900">
                  Chi tiết Liên hệ #{selectedContact?.id}
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  Xem nội dung khách gửi và phản hồi trực tiếp qua email (tự động gửi thêm thông báo web nếu khách có tài khoản).
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {detailLoading && !selectedContact ? (
            <div className="py-10 text-center text-sm font-medium text-slate-500">
              Đang tải chi tiết tin nhắn...
            </div>
          ) : selectedContact ? (
            <div className="space-y-4 py-2">
              {/* Thông tin người gửi & Trạng thái */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                <div className="space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                    Người gửi
                  </span>
                  <div className="flex items-center gap-2">
                    <UserIcon className="w-4 h-4 text-[#0099FF] shrink-0" />
                    <span className="text-sm font-bold text-slate-900">
                      {selectedContact.fullName}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-slate-600">
                    {selectedContact.email}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Gửi lúc: {selectedContact.createdAt}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                    Trạng thái xử lý
                  </span>
                  <Select
                    value={selectedContact.status}
                    disabled={updatingStatus}
                    onValueChange={(val) =>
                      handleStatusChange(val as ContactStatus)
                    }
                  >
                    <SelectTrigger className="w-full bg-white border-slate-200 text-xs font-semibold text-slate-900">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NEW">Mới gửi (NEW)</SelectItem>
                      <SelectItem value="READ">Đã xem (READ)</SelectItem>
                      <SelectItem value="REPLIED">
                        Đã phản hồi (REPLIED)
                      </SelectItem>
                      <SelectItem value="CLOSED">Đã đóng (CLOSED)</SelectItem>
                    </SelectContent>
                  </Select>
                  {selectedContact.userId ? (
                    <p className="text-[11px] font-medium text-[#0077cc]">
                      Thành viên hệ thống (User ID: #{selectedContact.userId})
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      Khách vãng lai (phản hồi qua email)
                    </p>
                  )}
                </div>
              </div>

              {/* Nội dung tin nhắn khách hàng */}
              <div className="p-4 rounded-xl border border-slate-200/80 bg-white space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600 block">
                  Nội dung khách hàng gửi
                </span>
                <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                  {selectedContact.message}
                </p>
              </div>

              {/* Lịch sử phản hồi trước đó (nếu đã phản hồi) */}
              {selectedContact.adminReply && (
                <div className="p-4 rounded-xl border border-sky-200/80 bg-sky-50/60 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#0077cc]">
                      Phản hồi gần nhất của Admin
                    </span>
                    <span className="text-[11px] font-medium text-slate-500">
                      {selectedContact.repliedByName
                        ? `${selectedContact.repliedByName} • `
                        : ''}
                      {selectedContact.repliedAt || ''}
                    </span>
                  </div>
                  <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                    {selectedContact.adminReply}
                  </p>
                </div>
              )}

              {/* Form nhập phản hồi */}
              <form onSubmit={handleReplySubmit} className="space-y-3 pt-1">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    {selectedContact.adminReply
                      ? 'Gửi lại / Cập nhật nội dung phản hồi'
                      : 'Nội dung phản hồi cho khách hàng'}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Nhập câu trả lời của đội ngũ CSKH SEEME... (sẽ được gửi tới email của khách hàng)"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0099FF] focus:ring-2 focus:ring-[#0099FF]/25 transition-colors resize-y"
                  />
                </div>

                <DialogFooter className="gap-2 sm:gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsDialogOpen(false)}
                  >
                    Đóng
                  </Button>
                  <Button type="submit" disabled={replying} className="gap-2">
                    <Send className="w-4 h-4" />
                    {replying ? 'Đang gửi...' : 'Gửi phản hồi qua Email'}
                  </Button>
                </DialogFooter>
              </form>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <AdminConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && deletingId === null) setDeleteTarget(null);
        }}
        title="Xóa tin nhắn liên hệ"
        description={`Bạn có chắc chắn muốn xóa tin nhắn liên hệ #${deleteTarget?.id ?? ''} từ "${deleteTarget?.fullName ?? ''}"?`}
        confirmText="Xóa tin nhắn"
        variant="danger"
        loading={deletingId !== null}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
