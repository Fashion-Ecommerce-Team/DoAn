'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useSelector } from 'react-redux';
import { RootState } from '@/store';
import {
  notificationApi,
  NotificationItem,
  getNotificationTypeMeta,
} from '@/features/shop/services/notification.api';
import { toast } from 'sonner';
import {
  Bell,
  CheckCheck,
  Check,
  Trash2,
  Clock,
  ChevronLeft,
  ChevronRight,
  LogIn,
} from 'lucide-react';

type FilterTab = 'ALL' | 'UNREAD' | 'SYSTEM' | 'PROMOTION' | 'ORDER' | 'ACCOUNT';

const FILTER_TABS: { key: FilterTab; label: string }[] = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'UNREAD', label: 'Chưa đọc' },
  { key: 'PROMOTION', label: 'Khuyến mãi' },
  { key: 'ORDER', label: 'Đơn hàng' },
  { key: 'SYSTEM', label: 'Hệ thống' },
  { key: 'ACCOUNT', label: 'Tài khoản' },
];

export default function NotificationsPage() {
  const { isAuthenticated } = useSelector((state: RootState) => state.auth);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<FilterTab>('ALL');
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [totalElements, setTotalElements] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [busyAll, setBusyAll] = useState(false);

  const loadNotifications = useCallback(async () => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [pageData, unread] = await Promise.all([
        notificationApi.getMyNotifications(page, 15),
        notificationApi.getUnreadCount(),
      ]);
      setNotifications(pageData.content || []);
      setTotalPages(Math.max(1, pageData.totalPages || 1));
      setTotalElements(pageData.totalElements || 0);
      setUnreadCount(unread);
    } catch {
      toast.error('Không thể tải danh sách thông báo');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, page]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleMarkAsRead = async (item: NotificationItem) => {
    if (item.isRead) return;
    try {
      await notificationApi.markAsRead(item.id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      toast.error('Không thể cập nhật trạng thái thông báo');
    }
  };

  const handleMarkAllAsRead = async () => {
    if (unreadCount === 0 || busyAll) return;
    setBusyAll(true);
    try {
      await notificationApi.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      toast.success('Đã đánh dấu tất cả thông báo là đã đọc');
    } catch {
      toast.error('Không thể đánh dấu tất cả đã đọc');
    } finally {
      setBusyAll(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      const target = notifications.find((n) => n.id === id);
      await notificationApi.deleteNotification(id);
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      setTotalElements((prev) => Math.max(0, prev - 1));
      if (target && !target.isRead) {
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }
      toast.success('Đã xóa thông báo');
    } catch {
      toast.error('Không thể xóa thông báo');
    }
  };

  const filteredList = notifications.filter((item) => {
    if (activeFilter === 'ALL') return true;
    if (activeFilter === 'UNREAD') return !item.isRead;
    return (item.type || 'SYSTEM').toUpperCase() === activeFilter;
  });

  if (!isAuthenticated) {
    return (
      <div className="min-h-[70vh] bg-neutral-50 flex items-center justify-center px-4 py-16">
        <div className="max-w-md w-full bg-white border border-neutral-200 p-8 text-center">
          <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-neutral-100 flex items-center justify-center text-neutral-700">
            <Bell size={22} />
          </div>
          <h1 className="text-lg font-bold uppercase tracking-wider text-neutral-900">
            Thông Báo Của Bạn
          </h1>
          <p className="text-sm text-neutral-500 mt-2 mb-6">
            Vui lòng đăng nhập để xem các thông báo mới nhất từ SEEME®, ưu đãi khuyến mãi và cập nhật đơn hàng.
          </p>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 px-6 py-3 bg-black text-white text-xs font-bold uppercase tracking-widest hover:bg-neutral-800 transition-colors"
          >
            <LogIn size={15} />
            Đăng Nhập Ngay
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-50/70 py-10 sm:py-14">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-neutral-500 uppercase tracking-wider mb-3">
          <Link href="/" className="hover:text-black transition-colors">
            Trang chủ
          </Link>
          <span>/</span>
          <span className="text-neutral-900 font-semibold">Thông báo</span>
        </div>

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-neutral-200">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-neutral-900 flex items-center gap-3">
              <Bell size={26} />
              Thông Báo
              {unreadCount > 0 && (
                <span className="text-xs font-bold bg-black text-white px-2.5 py-1 rounded-full tracking-normal">
                  {unreadCount} chưa đọc
                </span>
              )}
            </h1>
            <p className="text-sm text-neutral-500 mt-1">
              Cập nhật tin tức, ưu đãi khuyến mãi và trạng thái đơn hàng từ SEEME® ({totalElements} thông báo)
            </p>
          </div>

          <button
            onClick={handleMarkAllAsRead}
            disabled={unreadCount === 0 || busyAll}
            className="inline-flex items-center gap-2 px-4 py-2.5 border border-black bg-white text-black hover:bg-black hover:text-white text-xs font-bold uppercase tracking-wider transition-colors disabled:opacity-40 disabled:cursor-not-allowed self-start sm:self-auto cursor-pointer"
          >
            <CheckCheck size={15} />
            Đánh dấu tất cả đã đọc
          </button>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap gap-2 py-5">
          {FILTER_TABS.map((tab) => {
            const active = activeFilter === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveFilter(tab.key)}
                className={`px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider border transition-colors cursor-pointer ${
                  active
                    ? 'bg-black text-white border-black'
                    : 'bg-white text-neutral-700 border-neutral-200 hover:border-black'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Notifications List */}
        <div className="bg-white border border-neutral-200 divide-y divide-neutral-100">
          {loading ? (
            <div className="p-10 text-center text-sm text-neutral-500">
              Đang tải thông báo...
            </div>
          ) : filteredList.length === 0 ? (
            <div className="p-14 text-center">
              <Bell size={32} className="mx-auto text-neutral-300 mb-3" />
              <p className="text-sm font-semibold text-neutral-700">
                Chưa có thông báo nào trong mục này
              </p>
              <p className="text-xs text-neutral-500 mt-1">
                Khi trang web có chương trình khuyến mãi hoặc cập nhật mới, bạn sẽ thấy ngay tại đây.
              </p>
            </div>
          ) : (
            filteredList.map((item) => {
              const meta = getNotificationTypeMeta(item.type);
              return (
                <div
                  key={item.id}
                  onClick={() => handleMarkAsRead(item)}
                  className={`p-5 transition-colors flex gap-4 items-start cursor-pointer ${
                    item.isRead
                      ? 'bg-white hover:bg-neutral-50/70'
                      : 'bg-neutral-50/90 hover:bg-neutral-100/70'
                  }`}
                >
                  <div className="pt-1.5 shrink-0">
                    <span
                      className={`block w-2.5 h-2.5 rounded-full ${
                        item.isRead ? 'bg-neutral-200' : 'bg-black'
                      }`}
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 border ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <span className="text-xs text-neutral-400 flex items-center gap-1">
                        <Clock size={12} />
                        {item.createdAt}
                      </span>
                    </div>

                    <h3
                      className={`text-sm ${
                        item.isRead
                          ? 'font-semibold text-neutral-800'
                          : 'font-bold text-neutral-950'
                      }`}
                    >
                      {item.title}
                    </h3>
                    <p className="text-sm text-neutral-600 mt-1 leading-relaxed whitespace-pre-line">
                      {item.message}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!item.isRead && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMarkAsRead(item);
                        }}
                        title="Đánh dấu đã đọc"
                        className="p-2 text-neutral-500 hover:text-black hover:bg-neutral-200/70 rounded-xs transition-colors cursor-pointer"
                      >
                        <Check size={15} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(item.id);
                      }}
                      title="Xóa thông báo"
                      className="p-2 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded-xs transition-colors cursor-pointer"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-6">
            <span className="text-xs text-neutral-500">
              Trang {page + 1} / {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={page === 0}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border border-neutral-300 bg-white hover:border-black disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft size={14} /> Trước
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                disabled={page + 1 >= totalPages}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border border-neutral-300 bg-white hover:border-black disabled:opacity-40 cursor-pointer"
              >
                Sau <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
