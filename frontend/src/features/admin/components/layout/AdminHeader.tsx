'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Menu,
  Bell,
  ShieldCheck,
  ChevronDown,
  User as UserIcon,
  Store,
  LogOut,
  Mail,
  Phone,
} from 'lucide-react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '@/store';
import { logout } from '@/features/auth/authSlice';
import { toast } from 'sonner';
import AdminBreadcrumb from './AdminBreadcrumb';

interface AdminHeaderProps {
  onOpenMobileSidebar: () => void;
}

export default function AdminHeader({ onOpenMobileSidebar }: AdminHeaderProps) {
  const router = useRouter();
  const dispatch = useDispatch();
  const { user } = useSelector((state: RootState) => state.auth);
  const [menuOpen, setMenuOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setAvatarError(false);
  }, [user?.avatarUrl]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const initials = (user?.fullName || 'AD')
    .split(' ')
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase())
    .join('');

  const roleLabel = user?.role ? user.role.replace(/^ROLE_/, '') : 'ADMIN';

  const handleLogout = () => {
    setMenuOpen(false);
    dispatch(logout());
    toast.success('Đã đăng xuất khỏi trang Quản trị');
    router.push('/login');
  };

  return (
    <header className="h-16 bg-white/80 backdrop-blur-md border-b border-slate-200/70 sticky top-0 z-20 flex items-center justify-between px-4 sm:px-6 shadow-xs">
      {/* Left: Mobile hamburger + Breadcrumbs */}
      <div className="flex items-center gap-3">
        <button
          onClick={onOpenMobileSidebar}
          className="md:hidden p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors"
          aria-label="Mở menu quản trị"
        >
          <Menu className="w-5 h-5" />
        </button>

        <AdminBreadcrumb />
      </div>

      {/* Right: Actions, Notifications, Profile */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Notifications Icon */}
        <button
          type="button"
          aria-label="Thông báo hệ thống"
          className="relative p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-all hover:scale-105 active:scale-95"
        >
          <Bell className="w-4 h-4" />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[#0099FF] rounded-full ring-2 ring-white" />
        </button>

        {/* Vertical divider */}
        <div className="h-6 w-px bg-slate-200 mx-1" />

        {/* Admin User Profile Dropdown */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className="flex items-center gap-2.5 pl-1.5 py-1 pr-2 rounded-xl hover:bg-slate-100/80 transition-colors cursor-pointer"
          >
            {user?.avatarUrl && !avatarError ? (
              <img
                src={user.avatarUrl}
                alt={user.fullName || 'Admin'}
                onError={() => setAvatarError(true)}
                className="w-8 h-8 rounded-xl object-cover ring-2 ring-sky-100 shadow-xs"
              />
            ) : (
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[#0099FF] to-[#0077cc] text-white flex items-center justify-center font-black text-xs ring-2 ring-sky-100 shadow-xs">
                {initials || 'AD'}
              </div>
            )}
            <div className="hidden sm:flex flex-col text-left max-w-[160px]">
              <span className="text-xs font-bold text-slate-800 leading-tight truncate">
                {user?.fullName || 'Quản trị viên'}
              </span>
              <span className="text-[10px] text-[#0099FF] font-bold flex items-center gap-0.5 truncate">
                <ShieldCheck className="w-3 h-3 shrink-0" /> {roleLabel}
              </span>
            </div>
            <ChevronDown
              className={`hidden sm:block w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                menuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-72 bg-white border border-slate-200/90 rounded-2xl shadow-xl shadow-slate-900/10 py-2 z-50 animate-in fade-in zoom-in-95 duration-150"
            >
              {/* User Info Summary */}
              <div className="px-4 py-3 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  {user?.avatarUrl && !avatarError ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.fullName || 'Admin'}
                      onError={() => setAvatarError(true)}
                      className="w-10 h-10 rounded-xl object-cover ring-2 ring-sky-100 shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#0099FF] to-[#0077cc] text-white flex items-center justify-center font-black text-sm ring-2 ring-sky-100 shrink-0">
                      {initials || 'AD'}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-slate-900 truncate">
                      {user?.fullName || 'Quản trị viên'}
                    </p>
                    <span className="inline-flex items-center gap-1 mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-[#0077cc] border border-sky-200/70">
                      <ShieldCheck className="w-3 h-3" /> {roleLabel}
                    </span>
                  </div>
                </div>

                <div className="mt-3 space-y-1.5 text-xs text-slate-500">
                  {user?.email && (
                    <div className="flex items-center gap-2 truncate">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{user.email}</span>
                    </div>
                  )}
                  {user?.phone && (
                    <div className="flex items-center gap-2 truncate">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{user.phone}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Navigation Actions */}
              <div className="p-1.5 space-y-0.5">
                <Link
                  href="/profile"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100/80 hover:text-slate-900 transition-colors"
                >
                  <UserIcon className="w-4 h-4 text-slate-400" />
                  Hồ sơ cá nhân
                </Link>
                <Link
                  href="/"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100/80 hover:text-slate-900 transition-colors"
                >
                  <Store className="w-4 h-4 text-slate-400" />
                  Về trang Cửa hàng
                </Link>
              </div>

              <div className="border-t border-slate-100 mt-1 pt-1.5 px-1.5">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Đăng xuất
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
