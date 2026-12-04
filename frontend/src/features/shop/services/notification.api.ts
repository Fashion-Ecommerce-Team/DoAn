import apiClient from '@/config/axios';

export type NotificationType = 'SYSTEM' | 'ORDER' | 'PROMOTION' | 'ACCOUNT' | string;

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  type: NotificationType;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationPageResponse {
  content: NotificationItem[];
  pageNo: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
  last: boolean;
}

export interface BroadcastNotificationPayload {
  title: string;
  message: string;
  type?: NotificationType;
}

export interface SendUserNotificationPayload {
  userId: number;
  title: string;
  message: string;
  type?: NotificationType;
}

const emitNotificationsUpdated = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('notifications_updated'));
  }
};

export const NOTIFICATION_TYPE_META: Record<
  string,
  { label: string; badgeClass: string }
> = {
  PROMOTION: {
    label: 'Khuyến mãi',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  ORDER: {
    label: 'Đơn hàng',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  ACCOUNT: {
    label: 'Tài khoản',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  SYSTEM: {
    label: 'Hệ thống',
    badgeClass: 'bg-neutral-100 text-neutral-700 border-neutral-200',
  },
};

export const getNotificationTypeMeta = (type?: string) => {
  const key = (type || 'SYSTEM').toUpperCase();
  return NOTIFICATION_TYPE_META[key] || NOTIFICATION_TYPE_META.SYSTEM;
};

export const notificationApi = {
  getMyNotifications: async (page = 0, size = 10): Promise<NotificationPageResponse> => {
    const res = await apiClient.get<{ message: string; data: NotificationPageResponse }>(
      '/notifications',
      { params: { page, size } }
    );
    return res.data.data;
  },

  getUnreadCount: async (): Promise<number> => {
    const res = await apiClient.get<{ message: string; data: { unreadCount: number } }>(
      '/notifications/unread-count'
    );
    return Number(res.data.data?.unreadCount || 0);
  },

  markAsRead: async (id: number): Promise<NotificationItem> => {
    const res = await apiClient.patch<{ message: string; data: NotificationItem }>(
      `/notifications/${id}/read`
    );
    emitNotificationsUpdated();
    return res.data.data;
  },

  markAllAsRead: async (): Promise<void> => {
    await apiClient.patch('/notifications/read-all');
    emitNotificationsUpdated();
  },

  deleteNotification: async (id: number): Promise<void> => {
    await apiClient.delete(`/notifications/${id}`);
    emitNotificationsUpdated();
  },

  // Admin APIs
  adminGetAllNotifications: async (page = 0, size = 20): Promise<NotificationPageResponse> => {
    const res = await apiClient.get<{ message: string; data: NotificationPageResponse }>(
      '/admin/notifications',
      { params: { page, size } }
    );
    return res.data.data;
  },

  adminBroadcast: async (
    payload: BroadcastNotificationPayload
  ): Promise<{ message: string; sentCount: number }> => {
    const res = await apiClient.post<{ message: string; data: { sentCount: number } }>(
      '/admin/notifications/broadcast',
      payload
    );
    emitNotificationsUpdated();
    return {
      message: res.data.message || 'Đã gửi thông báo thành công!',
      sentCount: res.data.data?.sentCount ?? 0,
    };
  },

  adminSendToUser: async (
    payload: SendUserNotificationPayload
  ): Promise<{ message: string; data: NotificationItem }> => {
    const res = await apiClient.post<{ message: string; data: NotificationItem }>(
      '/admin/notifications/send',
      payload
    );
    emitNotificationsUpdated();
    return {
      message: res.data.message || 'Đã gửi thông báo thành công!',
      data: res.data.data,
    };
  },
};
