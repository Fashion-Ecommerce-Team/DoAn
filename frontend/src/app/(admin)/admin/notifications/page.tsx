'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  notificationApi,
  NotificationItem,
  NotificationType,
  getNotificationTypeMeta,
} from '@/features/shop/services/notification.api';
import { toast } from 'sonner';
import { Bell, Send, Users, User, RefreshCw, Clock, ChevronLeft, ChevronRight } from 'lucide-react';
import AdminPageHeader from '@/features/admin/components/common/AdminPageHeader';
import UserSearchPicker from '@/features/admin/components/notifications/UserSearchPicker';
import { UserResponse } from '@admin/types';
import { Card, CardContent, CardHeader, CardTitle } from '@admin/components/ui/card';
import { Button } from '@admin/components/ui/button';
import { useAdminPolling } from '@/features/admin/hooks/useAdminPolling';

type TargetMode = 'BROADCAST' | 'SINGLE';

const PAGE_SIZE = 8;

export default function AdminNotificationsPage() {
  const [mode, setMode] = useState<TargetMode>('BROADCAST');
  const [selectedUser, setSelectedUser] = useState<UserResponse | null>(null);
  const [type, setType] = useState<NotificationType>('SYSTEM');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const [recentList, setRecentList] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);

  const loadRecent = useCallback(async (silent: boolean = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await notificationApi.adminGetAllNotifications(page, PAGE_SIZE);
      setRecentList(data.content || []);
      setTotalPages(data.totalPages || 0);
      setTotalElements(data.totalElements || 0);
    } catch {
      if (!silent) {
        toast.error('Không thể tải lịch sử thông báo');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    loadRecent();
  }, [loadRecent]);

  useAdminPolling(() => loadRecent(true), 20000);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) {
      toast.error('Vui lòng nhập đầy đủ tiêu đề và nội dung thông báo');
      return;
    }

    setSending(true);
    try {
      if (mode === 'BROADCAST') {
        const res = await notificationApi.adminBroadcast({
          title: title.trim(),
          message: message.trim(),
          type,
        });
        toast.success(res.message);
      } else {
        if (!selectedUser) {
          toast.error('Vui lòng tìm và chọn người dùng nhận thông báo');
          setSending(false);
          return;
        }
        const res = await notificationApi.adminSendToUser({
          userId: selectedUser.id,
          title: title.trim(),
          message: message.trim(),
          type,
        });
        toast.success(res.message);
      }

      setTitle('');
      setMessage('');
      setSelectedUser(null);
      if (page === 0) {
        loadRecent();
      } else {
        setPage(0);
      }
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } } };
      toast.error(apiErr.response?.data?.message || 'Gửi thông báo thất bại');
    } finally {
      setSending(false);
    }
  };

  const previewMeta = getNotificationTypeMeta(type);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Quản lý Thông báo Người dùng"
        description="Gửi thông báo khuyến mãi, cập nhật hệ thống hoặc thông tin tài khoản trực tiếp tới người dùng trên trang web"
        badge={totalElements > 0 ? totalElements : undefined}
      />

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Form gửi thông báo */}
        <Card className="lg:col-span-3">
          <CardHeader className="pb-4 border-b border-slate-100">
            <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#0099FF]" />
              Soạn Thông Báo Mới
            </CardTitle>
          </CardHeader>

          <CardContent className="pt-5">
            {/* Mode Toggle */}
            <div className="grid grid-cols-2 gap-3 mb-5">
              <button
                type="button"
                onClick={() => setMode('BROADCAST')}
                className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border text-sm font-semibold transition-all cursor-pointer ${
                  mode === 'BROADCAST'
                    ? 'bg-gradient-to-r from-[#0099FF] via-[#0088e6] to-[#0077cc] text-white border-[#0099FF]/30 shadow-sm shadow-[#0099FF]/25'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-[#0099FF]/50 hover:text-[#0077cc] hover:bg-sky-50/60'
                }`}
              >
                <Users size={16} />
                Tất cả người dùng
              </button>
              <button
                type="button"
                onClick={() => setMode('SINGLE')}
                className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border text-sm font-semibold transition-all cursor-pointer ${
                  mode === 'SINGLE'
                    ? 'bg-gradient-to-r from-[#0099FF] via-[#0088e6] to-[#0077cc] text-white border-[#0099FF]/30 shadow-sm shadow-[#0099FF]/25'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-[#0099FF]/50 hover:text-[#0077cc] hover:bg-sky-50/60'
                }`}
              >
                <User size={16} />
                Một người dùng
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'SINGLE' && (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    Tìm người dùng nhận thông báo <span className="text-rose-500">*</span>
                  </label>
                  <UserSearchPicker selectedUser={selectedUser} onSelect={setSelectedUser} />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Phân loại thông báo
                </label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:border-[#0099FF] focus:ring-2 focus:ring-[#0099FF]/25 transition-colors"
                >
                  <option value="SYSTEM" className="bg-white text-slate-900">
                    Hệ thống (SYSTEM)
                  </option>
                  <option value="PROMOTION" className="bg-white text-slate-900">
                    Khuyến mãi (PROMOTION)
                  </option>
                  <option value="ORDER" className="bg-white text-slate-900">
                    Đơn hàng (ORDER)
                  </option>
                  <option value="ACCOUNT" className="bg-white text-slate-900">
                    Tài khoản (ACCOUNT)
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Tiêu đề thông báo <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ví dụ: Ra mắt bộ sưu tập Thu - Đông giảm đến 30%"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0099FF] focus:ring-2 focus:ring-[#0099FF]/25 transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Nội dung chi tiết <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Nhập nội dung thông báo sẽ hiển thị tới người dùng..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0099FF] focus:ring-2 focus:ring-[#0099FF]/25 transition-colors resize-y"
                />
              </div>

              <Button type="submit" disabled={sending} className="px-6">
                <Send size={16} />
                {sending
                  ? 'Đang gửi...'
                  : mode === 'BROADCAST'
                    ? 'Gửi tới tất cả người dùng'
                    : 'Gửi tới người dùng'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Xem trước hiển thị */}
        <Card className="lg:col-span-2 flex flex-col">
          <CardHeader className="pb-4 border-b border-slate-100">
            <CardTitle className="text-base font-bold text-slate-900">
              Xem Trước Hiển Thị
            </CardTitle>
          </CardHeader>

          <CardContent className="pt-5 flex-1 flex flex-col">
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-slate-600 bg-slate-50 border border-slate-200/70 rounded-xl px-3 py-2">
              {mode === 'BROADCAST' ? (
                <>
                  <Users size={14} className="text-[#0099FF] shrink-0" />
                  <span>Người nhận: Tất cả người dùng</span>
                </>
              ) : selectedUser ? (
                <>
                  <User size={14} className="text-[#0099FF] shrink-0" />
                  <span className="truncate">
                    Người nhận: <strong className="text-slate-900">{selectedUser.fullName}</strong>{' '}
                    <span className="text-slate-500">({selectedUser.email})</span>
                  </span>
                </>
              ) : (
                <>
                  <User size={14} className="text-slate-400 shrink-0" />
                  <span className="text-slate-500">Người nhận: Chưa chọn người dùng</span>
                </>
              )}
            </div>

            <div className="border border-slate-200/80 rounded-xl p-4 bg-slate-50/80">
              <div className="flex items-center gap-2 mb-2.5">
                <span className="w-2 h-2 rounded-full bg-[#0099FF]" />
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 border rounded-full ${previewMeta.badgeClass}`}
                >
                  {previewMeta.label}
                </span>
                <span className="text-xs font-medium text-slate-500">Vừa xong</span>
              </div>
              <p
                className={`text-sm font-bold ${
                  title.trim() ? 'text-slate-900' : 'text-slate-500'
                }`}
              >
                {title.trim() || 'Tiêu đề thông báo của bạn sẽ hiển thị tại đây'}
              </p>
              <p
                className={`text-xs mt-1.5 leading-relaxed whitespace-pre-line ${
                  message.trim() ? 'text-slate-700' : 'text-slate-500'
                }`}
              >
                {message.trim() ||
                  'Nội dung chi tiết thông báo từ trang web gửi tới người dùng...'}
              </p>
            </div>
            <p className="text-xs text-slate-500 mt-4 leading-relaxed">
              Thông báo sau khi gửi sẽ xuất hiện ngay tại biểu tượng chuông trên thanh điều hướng và trang{' '}
              <code className="px-1.5 py-0.5 rounded-md bg-sky-50 text-[#0077cc] border border-sky-200/70 font-semibold">
                /notifications
              </code>{' '}
              của người dùng.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Lịch sử thông báo gần đây */}
      <Card className="overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">
            Thông Báo Gần Đây Trong Hệ Thống
          </h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadRecent()}
            className="gap-1.5 text-xs font-semibold text-slate-700 hover:text-[#0077cc] hover:border-sky-200 hover:bg-sky-50/60"
          >
            <RefreshCw size={14} /> Làm mới
          </Button>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm font-medium text-slate-500">Đang tải...</div>
        ) : recentList.length === 0 ? (
          <div className="p-8 text-center text-sm font-medium text-slate-500">
            Chưa có thông báo nào được gửi.
          </div>
        ) : (
          <>
            <div className="divide-y divide-slate-100">
              {recentList.map((item) => {
                const meta = getNotificationTypeMeta(item.type);
                return (
                  <div
                    key={item.id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        <span className="text-sm font-bold text-slate-900 truncate">
                          {item.title}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2">{item.message}</p>
                    </div>
                    <div className="flex items-center gap-3 text-xs font-medium text-slate-500 shrink-0">
                      <span className="flex items-center gap-1">
                        <Clock size={12} className="text-slate-400" /> {item.createdAt}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                          item.isRead
                            ? 'bg-slate-100 text-slate-600 border-slate-200/80'
                            : 'bg-sky-50 text-[#0077cc] border-sky-200/80'
                        }`}
                      >
                        {item.isRead ? 'Đã đọc' : 'Chưa đọc'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {totalPages > 0 && (
              <div className="px-6 py-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="text-xs font-medium text-slate-500">
                  Hiển thị <strong className="text-slate-800">{recentList.length}</strong> /{' '}
                  <strong className="text-slate-800">{totalElements}</strong> thông báo
                </div>
                <div className="flex items-center gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="w-8 h-8"
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                    disabled={page === 0 || loading}
                    aria-label="Trang trước"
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
                    aria-label="Trang sau"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
