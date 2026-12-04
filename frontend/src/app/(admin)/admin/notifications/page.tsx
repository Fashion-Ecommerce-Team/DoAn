'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  notificationApi,
  NotificationItem,
  NotificationType,
  getNotificationTypeMeta,
} from '@/features/shop/services/notification.api';
import { toast } from 'sonner';
import { Bell, Send, Users, User, RefreshCw, Clock } from 'lucide-react';

type TargetMode = 'BROADCAST' | 'SINGLE';

export default function AdminNotificationsPage() {
  const [mode, setMode] = useState<TargetMode>('BROADCAST');
  const [userId, setUserId] = useState('');
  const [type, setType] = useState<NotificationType>('SYSTEM');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const [recentList, setRecentList] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadRecent = useCallback(async () => {
    setLoading(true);
    try {
      const data = await notificationApi.adminGetAllNotifications(0, 20);
      setRecentList(data.content || []);
    } catch {
      toast.error('Không thể tải lịch sử thông báo');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRecent();
  }, [loadRecent]);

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
        const parsedId = Number(userId);
        if (!parsedId || parsedId <= 0) {
          toast.error('Vui lòng nhập User ID hợp lệ');
          setSending(false);
          return;
        }
        const res = await notificationApi.adminSendToUser({
          userId: parsedId,
          title: title.trim(),
          message: message.trim(),
          type,
        });
        toast.success(res.message);
      }

      setTitle('');
      setMessage('');
      setUserId('');
      loadRecent();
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2.5">
            <Bell className="text-indigo-600" size={24} />
            Quản Lý Thông Báo Người Dùng
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Gửi thông báo khuyến mãi, cập nhật hệ thống hoặc thông tin tài khoản trực tiếp tới người dùng trên trang web
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Form gửi thông báo */}
        <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
          <h2 className="text-base font-bold text-slate-900 mb-4">Soạn Thông Báo Mới</h2>

          {/* Mode Toggle */}
          <div className="grid grid-cols-2 gap-3 mb-5">
            <button
              type="button"
              onClick={() => setMode('BROADCAST')}
              className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg border text-sm font-semibold transition-all cursor-pointer ${
                mode === 'BROADCAST'
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-400'
              }`}
            >
              <Users size={16} />
              Tất cả người dùng
            </button>
            <button
              type="button"
              onClick={() => setMode('SINGLE')}
              className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg border text-sm font-semibold transition-all cursor-pointer ${
                mode === 'SINGLE'
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-400'
              }`}
            >
              <User size={16} />
              Một người dùng (ID)
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  Phân loại thông báo
                </label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="SYSTEM">Hệ thống (SYSTEM)</option>
                  <option value="PROMOTION">Khuyến mãi (PROMOTION)</option>
                  <option value="ORDER">Đơn hàng (ORDER)</option>
                  <option value="ACCOUNT">Tài khoản (ACCOUNT)</option>
                </select>
              </div>

              {mode === 'SINGLE' && (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    User ID người nhận *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={userId}
                    onChange={(e) => setUserId(e.target.value)}
                    placeholder="Ví dụ: 1"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Tiêu đề thông báo *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ví dụ: Ra mắt bộ sưu tập Thu - Đông giảm đến 30%"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Nội dung chi tiết *
              </label>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Nhập nội dung thông báo sẽ hiển thị tới người dùng..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-y"
              />
            </div>

            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Send size={16} />
              {sending
                ? 'Đang gửi...'
                : mode === 'BROADCAST'
                  ? 'Gửi tới tất cả người dùng'
                  : 'Gửi tới người dùng'}
            </button>
          </form>
        </div>

        {/* Xem trước hiển thị */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-6 shadow-xs flex flex-col">
          <h2 className="text-base font-bold text-slate-900 mb-4">Xem Trước Hiển Thị</h2>
          <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/70">
            <div className="flex items-center gap-2 mb-2">
              <span className="w-2 h-2 rounded-full bg-indigo-600" />
              <span
                className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 border rounded-xs ${previewMeta.badgeClass}`}
              >
                {previewMeta.label}
              </span>
              <span className="text-xs text-slate-400">Vừa xong</span>
            </div>
            <p className="text-sm font-bold text-slate-900">
              {title.trim() || 'Tiêu đề thông báo của bạn sẽ hiển thị tại đây'}
            </p>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed whitespace-pre-line">
              {message.trim() ||
                'Nội dung chi tiết thông báo từ trang web gửi tới người dùng...'}
            </p>
          </div>
          <p className="text-xs text-slate-400 mt-4">
            Thông báo sau khi gửi sẽ xuất hiện ngay tại biểu tượng chuông trên thanh điều hướng và trang <code>/notifications</code> của người dùng.
          </p>
        </div>
      </div>

      {/* Lịch sử thông báo gần đây */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Thông Báo Gần Đây Trong Hệ Thống</h2>
          <button
            onClick={loadRecent}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-indigo-600 cursor-pointer"
          >
            <RefreshCw size={14} /> Làm mới
          </button>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Đang tải...</div>
        ) : recentList.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Chưa có thông báo nào được gửi.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentList.map((item) => {
              const meta = getNotificationTypeMeta(item.type);
              return (
                <div key={item.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 border ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {item.title}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 line-clamp-2">{item.message}</p>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-400 shrink-0">
                    <span className="flex items-center gap-1">
                      <Clock size={12} /> {item.createdAt}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                        item.isRead
                          ? 'bg-slate-100 text-slate-500'
                          : 'bg-indigo-50 text-indigo-700'
                      }`}
                    >
                      {item.isRead ? 'Đã đọc' : 'Chưa đọc'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
