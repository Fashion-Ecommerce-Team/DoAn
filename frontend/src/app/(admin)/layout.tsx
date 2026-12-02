'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useDispatch } from 'react-redux';
import { setCredentials, updateUser, logout, isAdminRole, AuthUser } from '@/features/auth/authSlice';
import { profileApi } from '@/features/profile/services/profile.api';
import { toast } from 'sonner';
import AdminSidebar from '@/features/admin/components/layout/AdminSidebar';
import AdminHeader from '@/features/admin/components/layout/AdminHeader';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const dispatch = useDispatch();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let active = true;

    const token = localStorage.getItem('token');
    const userStr = localStorage.getItem('user');
    const currentPath = window.location.pathname;
    const targetRedirect = currentPath.startsWith('/admin') ? currentPath : '/admin';

    if (!token || !userStr) {
      toast.error('Vui lòng đăng nhập bằng tài khoản Quản trị viên để tiếp tục');
      router.replace(`/login?redirect=${encodeURIComponent(targetRedirect)}`);
      return;
    }

    try {
      const user: AuthUser = JSON.parse(userStr);
      dispatch(setCredentials({ user, token }));

      if (!isAdminRole(user.role)) {
        toast.error('Tài khoản của bạn không có quyền truy cập trang Quản trị!');
        router.replace('/');
        return;
      }

      setAuthorized(true);

      // Đồng bộ lại thông tin mới nhất (tên, email, SĐT, avatar, role) từ server và kiểm tra token còn hiệu lực
      profileApi
        .getProfile()
        .then((profile) => {
          if (!active) return;
          const resolvedRole = profile.role || user.role;
          if (!isAdminRole(resolvedRole)) {
            dispatch(logout());
            toast.error('Tài khoản của bạn không còn quyền Quản trị viên!');
            router.replace('/');
            return;
          }
          dispatch(
            updateUser({
              id: profile.id,
              userId: profile.id,
              email: profile.email,
              fullName: profile.fullName,
              phone: profile.phone,
              avatarUrl: profile.avatarUrl,
              role: resolvedRole,
            })
          );
        })
        .catch((err: { response?: { status?: number } }) => {
          if (!active) return;
          const status = err?.response?.status;
          if (status === 401 || status === 403) {
            dispatch(logout());
            toast.error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại!');
            router.replace(`/login?redirect=${encodeURIComponent(targetRedirect)}`);
          }
        });
    } catch {
      dispatch(logout());
      router.replace(`/login?redirect=${encodeURIComponent(targetRedirect)}`);
    }

    return () => {
      active = false;
    };
  }, [dispatch, router]);

  if (!authorized) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 text-slate-600">
        <span className="w-8 h-8 border-2 border-slate-300 border-t-blue-600 rounded-full animate-spin" />
        <p className="text-xs font-semibold uppercase tracking-wider">Đang kiểm tra quyền truy cập Quản trị viên...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900">
      {/* Sidebar: Fixed on desktop, Drawer on mobile */}
      <AdminSidebar
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      {/* Main Container: Offset by 64 (16rem = 256px) on md+ */}
      <div className="md:pl-64 flex flex-col min-h-screen">
        {/* Sticky Header with breadcrumbs and actions */}
        <AdminHeader onOpenMobileSidebar={() => setMobileOpen(true)} />

        {/* Page Content Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 w-full max-w-[1600px] mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
