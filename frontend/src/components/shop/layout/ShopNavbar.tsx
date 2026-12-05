'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Search,
  Heart,
  User,
  Menu,
  X,
  LogOut,
  MapPin,
  ShieldCheck,
  ShoppingBag,
  Bell,
  CheckCheck,
  ChevronDown,
  Tag
} from 'lucide-react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '@/store';
import { logout, isAdminRole } from '@/features/auth/authSlice';
import { toast } from 'sonner';
import { wishlistApi } from '@/features/shop/services/wishlist.api';
import { productApi } from '@/features/shop/services/product.api';
import { Brand } from '@/features/shop/types/product.types';
import {
  notificationApi,
  NotificationItem,
  getNotificationTypeMeta,
} from '@/features/shop/services/notification.api';
import cartApi from '@/features/cart/cartApi';

interface ShopNavbarProps {
  onOpenSearch?: () => void;
  wishlistCount?: number;
}

export default function ShopNavbar({ onOpenSearch, wishlistCount = 0 }: ShopNavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const dispatch = useDispatch();
  const { isAuthenticated, user } = useSelector((state: RootState) => state.auth);
  const currentUser = user as { fullName?: string; email?: string; role?: string } | null;

  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileBrandsOpen, setMobileBrandsOpen] = useState(false);
  const [brandDropdownOpen, setBrandDropdownOpen] = useState(false);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [brandQuery, setBrandQuery] = useState('');
  const brandDropdownRef = useRef<HTMLDivElement>(null);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [notifDropdownOpen, setNotifDropdownOpen] = useState(false);
  const [liveWishlistCount, setLiveWishlistCount] = useState(wishlistCount);
  const [liveCartCount, setLiveCartCount] = useState(0);
  const [liveUnreadNotifCount, setLiveUnreadNotifCount] = useState(0);
  const [recentNotifications, setRecentNotifications] = useState<NotificationItem[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);

  // Tải danh sách thương hiệu từ DB cho menu Thương hiệu
  useEffect(() => {
    let active = true;
    productApi
      .getBrands()
      .then((list) => {
        if (active && Array.isArray(list)) {
          setBrands(list);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Đóng dropdown thương hiệu khi click ra ngoài hoặc bấm Escape
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        brandDropdownRef.current &&
        !brandDropdownRef.current.contains(event.target as Node)
      ) {
        setBrandDropdownOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setBrandDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Sync real-time wishlist count theo trạng thái đăng nhập
  useEffect(() => {
    const updateCount = () => {
      if (typeof window !== 'undefined') {
        if (!isAuthenticated) {
          setLiveWishlistCount(0);
          return;
        }
        const ids = wishlistApi.getLocalWishlistIds();
        setLiveWishlistCount(ids.length);
      }
    };
    updateCount();

    if (isAuthenticated) {
      wishlistApi.getWishlist(0, 50).catch(() => { });
    }

    window.addEventListener('wishlist_updated', updateCount);
    return () => window.removeEventListener('wishlist_updated', updateCount);
  }, [isAuthenticated]);

  // Sync real-time cart count
  useEffect(() => {
    const fetchCartCount = () => {
      if (typeof window === 'undefined') return;
      const token = localStorage.getItem('token');
      if (!token) {
        setLiveCartCount(0);
        return;
      }
      cartApi
        .getCartCount()
        .then((count) => setLiveCartCount(Number(count) || 0))
        .catch(() => {});
    };

    fetchCartCount();
    window.addEventListener('cart_updated', fetchCartCount);
    return () => window.removeEventListener('cart_updated', fetchCartCount);
  }, [isAuthenticated, pathname]);

  // Sync unread notifications count
  useEffect(() => {
    const fetchUnreadNotifs = () => {
      if (typeof window === 'undefined') return;
      const token = localStorage.getItem('token');
      if (!isAuthenticated || !token) {
        setLiveUnreadNotifCount(0);
        setRecentNotifications([]);
        return;
      }
      notificationApi
        .getUnreadCount()
        .then((count) => setLiveUnreadNotifCount(count))
        .catch(() => {});
    };

    fetchUnreadNotifs();
    const interval = setInterval(fetchUnreadNotifs, 60000);
    window.addEventListener('notifications_updated', fetchUnreadNotifs);
    window.addEventListener('focus', fetchUnreadNotifs);
    return () => {
      clearInterval(interval);
      window.removeEventListener('notifications_updated', fetchUnreadNotifs);
      window.removeEventListener('focus', fetchUnreadNotifs);
    };
  }, [isAuthenticated, pathname]);

  const loadRecentNotifications = async () => {
    if (!isAuthenticated) return;
    setNotifLoading(true);
    try {
      const data = await notificationApi.getMyNotifications(0, 6);
      setRecentNotifications(data.content || []);
    } catch {
      // ignore
    } finally {
      setNotifLoading(false);
    }
  };

  const handleToggleNotifDropdown = () => {
    const next = !notifDropdownOpen;
    setNotifDropdownOpen(next);
    if (next) {
      setUserDropdownOpen(false);
      loadRecentNotifications();
    }
  };

  const handleNotifClick = async (item: NotificationItem) => {
    if (!item.isRead) {
      try {
        await notificationApi.markAsRead(item.id);
        setRecentNotifications((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
        );
        setLiveUnreadNotifCount((prev) => Math.max(0, prev - 1));
      } catch {
        // ignore
      }
    }
  };

  const handleMarkAllNotifsRead = async () => {
    try {
      await notificationApi.markAllAsRead();
      setRecentNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setLiveUnreadNotifCount(0);
      toast.success('Đã đánh dấu tất cả thông báo là đã đọc');
    } catch {
      toast.error('Không thể cập nhật thông báo');
    }
  };

  // Scroll effect
  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 15);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close menus on route change
  useEffect(() => {
    setMobileMenuOpen(false);
    setMobileBrandsOpen(false);
    setBrandDropdownOpen(false);
    setUserDropdownOpen(false);
    setNotifDropdownOpen(false);
  }, [pathname]);

  const handleLogout = () => {
    dispatch(logout());
    toast.success('Đã đăng xuất thành công');
    router.push('/');
  };

  // Menu trái sang tiếng Việt
  const leftNavLinks = [
    { label: 'TRANG CHỦ', href: '/' },
    { label: 'CỬA HÀNG', href: '/products' },
  ];

  // Lọc danh sách thương hiệu trong dropdown
  const normalizedBrandQuery = brandQuery.trim().toLowerCase();
  const filteredBrands = normalizedBrandQuery
    ? brands.filter((b) => b.name.toLowerCase().includes(normalizedBrandQuery))
    : brands;

  // Menu phải sang tiếng Việt
  const rightNavLinks = [
    { label: 'LIÊN HỆ', href: '/contact' },
    { label: 'VỀ CHÚNG TÔI', href: '/about' },
  ];

  return (
    <>
      {/* MAIN STICKY HEADER (DIRTY COINS STYLE) */}
      <header
        className={`sticky top-0 z-40 w-full bg-white transition-all duration-200 border-b border-neutral-300 ${isScrolled ? 'shadow-xs' : ''
          }`}
      >
        <div className="w-full max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 h-16 sm:h-20 flex items-center justify-between">

          {/* 1. LEFT SECTION: NAVIGATION LINKS (Desktop) / HAMBURGER (Mobile) */}
          <div className="flex items-center">
            {/* Mobile menu button */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-1.5 -ml-1.5 text-neutral-900 hover:text-neutral-600 transition-colors lg:hidden"
              aria-label="Toggle Menu"
            >
              {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>

            {/* Desktop Left Nav Links */}
            <nav className="hidden lg:flex items-center space-x-6 xl:space-x-8">
              {leftNavLinks.map((item) => {
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    className={`text-[12px] font-semibold tracking-wider uppercase transition-colors hover:text-black ${isActive ? 'text-black font-bold' : 'text-neutral-700'
                      }`}
                  >
                    {item.label}
                  </Link>
                );
              })}

              {/* Thương hiệu Dropdown */}
              <div
                ref={brandDropdownRef}
                className="relative"
                onMouseEnter={() => setBrandDropdownOpen(true)}
                onMouseLeave={() => setBrandDropdownOpen(false)}
              >
                <button
                  type="button"
                  onClick={() => setBrandDropdownOpen((prev) => !prev)}
                  aria-expanded={brandDropdownOpen}
                  aria-haspopup="menu"
                  className={`inline-flex items-center gap-1 text-[12px] font-semibold tracking-wider uppercase transition-colors hover:text-black cursor-pointer py-2 ${
                    brandDropdownOpen ? 'text-black font-bold' : 'text-neutral-700'
                  }`}
                >
                  <span>THƯƠNG HIỆU</span>
                  <ChevronDown
                    size={14}
                    className={`transition-transform duration-150 ${
                      brandDropdownOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {brandDropdownOpen && (
                  <div className="absolute left-0 top-full pt-1 z-50">
                    <div className="w-[420px] bg-white rounded-sm shadow-xl border border-neutral-200 overflow-hidden animate-in fade-in slide-in-from-top-1 duration-150">
                      <div className="px-4 py-3 border-b border-neutral-100 flex items-center justify-between gap-2 bg-neutral-50/70">
                        <div className="flex items-center gap-1.5">
                          <Tag size={13} className="text-neutral-700" />
                          <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-900">
                            Thương hiệu ({brands.length})
                          </span>
                        </div>
                        {brands.length > 8 && (
                          <input
                            type="text"
                            value={brandQuery}
                            onChange={(e) => setBrandQuery(e.target.value)}
                            placeholder="Tìm thương hiệu..."
                            className="w-40 px-2.5 py-1 text-[11px] bg-white text-neutral-900 placeholder:text-neutral-400 border border-neutral-200 rounded-xs focus:outline-none focus:border-black"
                          />
                        )}
                      </div>

                      <div className="p-2 max-h-72 overflow-y-auto">
                        {filteredBrands.length > 0 ? (
                          <div className="grid grid-cols-2 gap-1">
                            {filteredBrands.map((brand) => {
                              const targetSlug = brand.slug || String(brand.id);
                              return (
                                <Link
                                  key={brand.id}
                                  href={`/products?brand=${encodeURIComponent(targetSlug)}`}
                                  onClick={() => {
                                    setBrandDropdownOpen(false);
                                    setBrandQuery('');
                                  }}
                                  className="flex items-center gap-2.5 px-3 py-2 rounded-xs text-xs font-semibold text-neutral-700 hover:bg-neutral-100 hover:text-black transition-colors"
                                >
                                  {brand.logoUrl ? (
                                    /* eslint-disable-next-line @next/next/no-img-element */
                                    <img
                                      src={brand.logoUrl}
                                      alt={brand.name}
                                      className="w-6 h-6 rounded-xs object-contain bg-white border border-neutral-200 p-0.5 shrink-0"
                                    />
                                  ) : (
                                    <span className="w-6 h-6 rounded-xs bg-neutral-100 border border-neutral-200 text-[10px] font-black text-neutral-700 flex items-center justify-center shrink-0 uppercase">
                                      {brand.name.slice(0, 1)}
                                    </span>
                                  )}
                                  <span className="truncate">{brand.name}</span>
                                </Link>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="py-6 text-center text-xs text-neutral-400">
                            Không tìm thấy thương hiệu phù hợp
                          </p>
                        )}
                      </div>

                      <Link
                        href="/products"
                        onClick={() => {
                          setBrandDropdownOpen(false);
                          setBrandQuery('');
                        }}
                        className="block py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-neutral-800 bg-neutral-50 hover:bg-neutral-100 border-t border-neutral-100 transition-colors"
                      >
                        Xem tất cả sản phẩm →
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            </nav>
          </div>

          {/* 2. CENTER SECTION: BRAND LOGO */}
          <div className="flex flex-col items-center justify-center text-center">
            <Link
              href="/"
              className="group flex flex-col items-center justify-center leading-none"
            >
              <span className="text-xl sm:text-2xl lg:text-[26px] font-black font-sans uppercase tracking-tight text-neutral-950 group-hover:opacity-85 transition-opacity">
                SEEME®
              </span>

            </Link>
          </div>

          {/* 3. RIGHT SECTION: RIGHT NAV LINKS & PILL-SHAPED ACTION BOX */}
          <div className="flex items-center space-x-4 sm:space-x-6">

            {/* Desktop Right Nav Links */}
            <nav className="hidden lg:flex items-center space-x-6 xl:space-x-8">
              {rightNavLinks.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  className="text-[12px] font-semibold tracking-wider uppercase text-neutral-700 hover:text-black transition-colors"
                >
                  {item.label}
                </Link>
              ))}
            </nav>

            {/* PILL-SHAPED ACTION CAPSULE (As seen in the screenshot) */}
            <div className="relative">
              <div className="flex items-center bg-neutral-200/70 hover:bg-neutral-200 border border-neutral-300 rounded-full px-3.5 py-1.5 gap-3.5 sm:gap-4 transition-colors shadow-2xs">

                {/* Search Button (Opens Search with Camera Image Search) */}
                <button
                  onClick={onOpenSearch}
                  className="text-neutral-800 hover:text-black transition-colors"
                  title="Tìm kiếm sản phẩm (Từ khóa hoặc bằng ảnh)"
                  aria-label="Search"
                >
                  <Search size={16} className="stroke-[2.2]" />
                </button>

                {/* User / Account Button */}
                <button
                  onClick={() => {
                    setNotifDropdownOpen(false);
                    setUserDropdownOpen(!userDropdownOpen);
                  }}
                  className="text-neutral-800 hover:text-black transition-colors"
                  title="Tài khoản cá nhân"
                  aria-label="Account"
                >
                  <User size={16} className="stroke-[2.2]" />
                </button>

                {/* Notifications Bell Button */}
                {isAuthenticated && (
                  <button
                    onClick={handleToggleNotifDropdown}
                    className="relative text-neutral-800 hover:text-black transition-colors flex items-center justify-center cursor-pointer"
                    title="Thông báo từ trang web"
                    aria-label="Notifications"
                  >
                    <Bell size={16} className="stroke-[2.2]" />
                    {liveUnreadNotifCount > 0 && (
                      <span className="absolute -top-1.5 -right-2 min-w-[15px] h-[15px] px-1 bg-rose-600 text-white rounded-full text-[9px] font-bold flex items-center justify-center">
                        {liveUnreadNotifCount > 99 ? '99+' : liveUnreadNotifCount}
                      </span>
                    )}
                  </button>
                )}

                {/* Wishlist Link with Circular Badge Count */}
                <Link
                  href="/wishlist"
                  className="relative text-neutral-800 hover:text-black transition-colors flex items-center justify-center"
                  title="Danh sách yêu thích"
                  aria-label="Wishlist"
                >
                  <Heart size={16} className="stroke-[2.2]" />
                  <span className="absolute -top-1.5 -right-2 min-w-[15px] h-[15px] px-1 bg-black text-white rounded-full text-[9px] font-bold flex items-center justify-center">
                    {liveWishlistCount}
                  </span>
                </Link>

                {/* Cart Link */}
                <Link
                  href="/cart"
                  className="relative text-neutral-800 hover:text-black transition-colors flex items-center justify-center"
                  title="Giỏ hàng"
                  aria-label="Cart"
                >
                  <ShoppingBag size={16} className="stroke-[2.2]" />
                  {liveCartCount > 0 && (
                    <span className="absolute -top-1.5 -right-2 min-w-[15px] h-[15px] px-1 bg-black text-white rounded-full text-[9px] font-bold flex items-center justify-center">
                      {liveCartCount}
                    </span>
                  )}
                </Link>
              </div>

              {/* Notifications Dropdown Menu */}
              {notifDropdownOpen && isAuthenticated && (
                <div
                  className="absolute right-0 mt-2.5 w-80 sm:w-96 bg-white rounded-sm shadow-xl border border-neutral-200 z-50 animate-in fade-in slide-in-from-top-2 duration-150 overflow-hidden"
                  onMouseLeave={() => setNotifDropdownOpen(false)}
                >
                  <div className="px-4 py-3 border-b border-neutral-100 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-neutral-900">
                        Thông Báo
                      </span>
                      {liveUnreadNotifCount > 0 && (
                        <span className="text-[10px] font-bold bg-rose-600 text-white px-1.5 py-0.5 rounded-full">
                          {liveUnreadNotifCount} mới
                        </span>
                      )}
                    </div>
                    {liveUnreadNotifCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllNotifsRead}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-500 hover:text-black transition-colors cursor-pointer"
                      >
                        <CheckCheck size={13} /> Đọc tất cả
                      </button>
                    )}
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-neutral-100">
                    {notifLoading ? (
                      <div className="p-6 text-center text-xs text-neutral-400">
                        Đang tải thông báo...
                      </div>
                    ) : recentNotifications.length === 0 ? (
                      <div className="p-8 text-center">
                        <Bell size={24} className="mx-auto text-neutral-300 mb-2" />
                        <p className="text-xs font-medium text-neutral-600">
                          Chưa có thông báo mới nào
                        </p>
                      </div>
                    ) : (
                      recentNotifications.map((item) => {
                        const meta = getNotificationTypeMeta(item.type);
                        return (
                          <div
                            key={item.id}
                            onClick={() => handleNotifClick(item)}
                            className={`px-4 py-3 cursor-pointer transition-colors ${
                              item.isRead
                                ? 'bg-white hover:bg-neutral-50'
                                : 'bg-neutral-50 hover:bg-neutral-100/80'
                            }`}
                          >
                            <div className="flex items-start gap-2.5">
                              <span
                                className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                                  item.isRead ? 'bg-neutral-200' : 'bg-black'
                                }`}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 mb-0.5">
                                  <span
                                    className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.2 border ${meta.badgeClass}`}
                                  >
                                    {meta.label}
                                  </span>
                                  <span className="text-[10px] text-neutral-400 truncate">
                                    {item.createdAt}
                                  </span>
                                </div>
                                <p
                                  className={`text-xs line-clamp-1 ${
                                    item.isRead
                                      ? 'font-medium text-neutral-700'
                                      : 'font-bold text-neutral-950'
                                  }`}
                                >
                                  {item.title}
                                </p>
                                <p className="text-[11px] text-neutral-500 line-clamp-2 mt-0.5 leading-snug">
                                  {item.message}
                                </p>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <Link
                    href="/notifications"
                    onClick={() => setNotifDropdownOpen(false)}
                    className="block py-2.5 text-center text-xs font-bold uppercase tracking-wider text-neutral-800 bg-neutral-50 hover:bg-neutral-100 border-t border-neutral-100 transition-colors"
                  >
                    Xem tất cả thông báo
                  </Link>
                </div>
              )}

              {/* User Account Dropdown Menu */}
              {userDropdownOpen && (
                <div
                  className="absolute right-0 mt-2.5 w-60 bg-white rounded-sm shadow-xl border border-neutral-200 py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150"
                  onMouseLeave={() => setUserDropdownOpen(false)}
                >
                  {isAuthenticated ? (
                    <>
                      <div className="px-4 py-2 border-b border-neutral-100">
                        <div className="flex items-center justify-between">
                          <p className="text-[11px] text-neutral-400 font-medium uppercase tracking-wider">Tài khoản</p>
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-xs ${isAdminRole(currentUser?.role)
                              ? 'bg-indigo-100 text-indigo-700'
                              : 'bg-neutral-100 text-neutral-600'
                            }`}>
                            {isAdminRole(currentUser?.role) ? 'Admin' : 'Khách hàng'}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-neutral-900 truncate mt-0.5">
                          {currentUser?.fullName || currentUser?.email}
                        </p>
                      </div>

                      {isAdminRole(currentUser?.role) && (
                        <Link
                          href="/admin"
                          className="flex items-center px-4 py-2.5 text-xs font-bold text-indigo-700 bg-indigo-50/70 hover:bg-indigo-100 transition-colors border-b border-neutral-100"
                        >
                          <ShieldCheck size={14} className="mr-2 text-indigo-600" /> Trang quản trị (Admin)
                        </Link>
                      )}

                      <Link
                        href="/profile"
                        className="flex items-center px-4 py-2.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 transition-colors"
                      >
                        <User size={14} className="mr-2 text-neutral-500" /> Thông tin cá nhân
                      </Link>

                      <Link
                        href="/profile?tab=orders"
                        className="flex items-center px-4 py-2.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 transition-colors"
                      >
                        <ShoppingBag size={14} className="mr-2 text-neutral-500" /> Lịch sử mua hàng
                      </Link>

                      <Link
                        href="/profile?tab=address"
                        className="flex items-center px-4 py-2.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 transition-colors"
                      >
                        <MapPin size={14} className="mr-2 text-neutral-500" /> Sổ địa chỉ nhận hàng
                      </Link>

                      <Link
                        href="/notifications"
                        className="flex items-center justify-between px-4 py-2.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 transition-colors"
                      >
                        <span className="flex items-center">
                          <Bell size={14} className="mr-2 text-neutral-500" /> Thông báo của tôi
                        </span>
                        {liveUnreadNotifCount > 0 && (
                          <span className="bg-rose-600 text-white px-1.5 py-0.5 rounded-full text-[10px] font-bold">
                            {liveUnreadNotifCount}
                          </span>
                        )}
                      </Link>

                      <Link
                        href="/wishlist"
                        className="flex items-center px-4 py-2.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 transition-colors"
                      >
                        <Heart size={14} className="mr-2 text-neutral-500" /> Sản phẩm yêu thích
                      </Link>

                      <button
                        onClick={handleLogout}
                        className="w-full flex items-center px-4 py-2.5 text-xs font-medium text-red-600 hover:bg-red-50 transition-colors border-t border-neutral-100"
                      >
                        <LogOut size={14} className="mr-2" /> Đăng xuất
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="px-4 py-2 text-xs text-neutral-500">
                        Đăng nhập để xem danh sách yêu thích và lịch sử mua sắm.
                      </div>
                      <Link
                        href="/login"
                        className="block mx-3 my-1 py-2 text-center text-xs font-bold uppercase tracking-wider bg-black text-white hover:bg-neutral-800 transition-colors rounded-xs"
                      >
                        Đăng Nhập
                      </Link>
                      <Link
                        href="/register"
                        className="block mx-3 my-1 py-2 text-center text-xs font-bold uppercase tracking-wider border border-black text-black hover:bg-neutral-100 transition-colors rounded-xs"
                      >
                        Đăng Ký Tài Khoản
                      </Link>
                    </>
                  )}
                </div>
              )}
            </div>

          </div>
        </div>
      </header>

      {/* 4. MOBILE SLIDE-OUT MENU DRAWER */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          {/* Overlay */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={() => setMobileMenuOpen(false)}
          />

          {/* Drawer content */}
          <div className="fixed inset-y-0 left-0 max-w-xs w-full bg-white shadow-2xl flex flex-col z-50 animate-in slide-in-from-left duration-250">
            <div className="p-5 flex items-center justify-between border-b border-neutral-200">
              <div className="flex flex-col">
                <span className="text-lg font-black uppercase tracking-tight text-neutral-900 leading-none">
                  SEEME®
                </span>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-neutral-600 hover:text-black"
                aria-label="Close menu"
              >
                <X size={22} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-6 space-y-4">
              {/* Quick Search trigger in drawer */}
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenSearch?.();
                }}
                className="w-full flex items-center justify-between p-3 rounded-xs bg-neutral-100 text-xs font-bold uppercase tracking-wider text-neutral-800 hover:bg-neutral-200 transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Search size={15} /> Tìm kiếm sản phẩm
                </span>
              </button>

              {/* Navigation links */}
              <div className="space-y-1 pt-2">
                {leftNavLinks.map((item) => (
                  <Link
                    key={item.label}
                    href={item.href}
                    className="block py-3 text-xs font-bold uppercase tracking-wider text-neutral-800 border-b border-neutral-100 hover:text-black hover:pl-1 transition-all"
                  >
                    {item.label}
                  </Link>
                ))}

                {/* Mobile Brands Accordion */}
                <div className="border-b border-neutral-100">
                  <button
                    type="button"
                    onClick={() => setMobileBrandsOpen((prev) => !prev)}
                    className="w-full py-3 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-neutral-800 hover:text-black cursor-pointer"
                  >
                    <span>THƯƠNG HIỆU</span>
                    <ChevronDown
                      size={15}
                      className={`transition-transform duration-150 ${
                        mobileBrandsOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {mobileBrandsOpen && (
                    <div className="pb-3 pl-2 grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto">
                      {brands.map((brand) => {
                        const targetSlug = brand.slug || String(brand.id);
                        return (
                          <Link
                            key={brand.id}
                            href={`/products?brand=${encodeURIComponent(targetSlug)}`}
                            onClick={() => setMobileMenuOpen(false)}
                            className="py-1.5 px-2 text-xs font-medium text-neutral-600 hover:text-black hover:bg-neutral-100 rounded-xs truncate"
                          >
                            {brand.name}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>

                {rightNavLinks.map((item) => (
                  <Link
                    key={item.label}
                    href={item.href}
                    className="block py-3 text-xs font-bold uppercase tracking-wider text-neutral-800 border-b border-neutral-100 hover:text-black hover:pl-1 transition-all"
                  >
                    {item.label}
                  </Link>
                ))}
              </div>

              {/* Extra Account links */}
              <div className="pt-4 space-y-2">
                {isAuthenticated && isAdminRole(currentUser?.role) && (
                  <Link
                    href="/admin"
                    className="flex items-center gap-2 py-2.5 px-3 rounded-xs bg-indigo-50 text-xs font-bold uppercase tracking-wider text-indigo-700"
                  >
                    <ShieldCheck size={15} /> Trang quản trị (Admin)
                  </Link>
                )}

                {isAuthenticated && (
                  <Link
                    href="/notifications"
                    className="flex items-center justify-between py-2 text-xs font-bold uppercase tracking-wider text-neutral-800"
                  >
                    <span className="flex items-center gap-2">
                      <Bell size={15} /> Thông báo
                    </span>
                    {liveUnreadNotifCount > 0 && (
                      <span className="bg-rose-600 text-white px-2 py-0.5 rounded-full text-[10px]">
                        {liveUnreadNotifCount}
                      </span>
                    )}
                  </Link>
                )}

                <Link
                  href="/wishlist"
                  className="flex items-center justify-between py-2 text-xs font-bold uppercase tracking-wider text-neutral-800"
                >
                  <span className="flex items-center gap-2">
                    <Heart size={15} /> Sản phẩm yêu thích
                  </span>
                  <span className="bg-black text-white px-2 py-0.5 rounded-full text-[10px]">
                    {liveWishlistCount}
                  </span>
                </Link>

                <Link
                  href="/profile?tab=orders"
                  className="flex items-center gap-2 py-2 text-xs font-bold uppercase tracking-wider text-neutral-800"
                >
                  <ShoppingBag size={15} /> Lịch sử mua hàng
                </Link>

                <Link
                  href="/profile"
                  className="flex items-center gap-2 py-2 text-xs font-bold uppercase tracking-wider text-neutral-800"
                >
                  <User size={15} /> Thông tin cá nhân & Sổ địa chỉ
                </Link>
              </div>
            </div>

            {/* Bottom Auth Buttons */}
            <div className="p-5 border-t border-neutral-200">
              {isAuthenticated ? (
                <button
                  onClick={handleLogout}
                  className="w-full py-2.5 text-center text-xs font-bold uppercase tracking-wider border border-red-500 text-red-600 rounded-xs"
                >
                  Đăng Xuất ({currentUser?.fullName || 'Tài khoản'})
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href="/login"
                    className="py-2.5 text-center text-xs font-bold uppercase tracking-wider bg-black text-white rounded-xs"
                  >
                    Đăng Nhập
                  </Link>
                  <Link
                    href="/register"
                    className="py-2.5 text-center text-xs font-bold uppercase tracking-wider border border-black text-black rounded-xs"
                  >
                    Đăng Ký
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
