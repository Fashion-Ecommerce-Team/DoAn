'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { getUsers, getUserById, getUserAddresses } from '@admin/services';
import { UserResponse, UserAddressResponse } from '@admin/types';
import AdminStatusBadge from '@/features/admin/components/common/AdminStatusBadge';
import { Badge } from '@admin/components/ui/badge';
import { Button } from '@admin/components/ui/button';
import {
  Search,
  X,
  Mail,
  Phone,
  Calendar,
  Shield,
  MapPin,
  User as UserIcon,
  Check,
  Loader2,
  ChevronRight,
} from 'lucide-react';

interface UserSearchPickerProps {
  selectedUser: UserResponse | null;
  onSelect: (user: UserResponse | null) => void;
}

function getRoleLabel(user: UserResponse): string {
  if (user.roleName) return user.roleName.replace(/^ROLE_/i, '').toUpperCase();
  return user.roleId === 1 ? 'ADMIN' : 'USER';
}

function UserAvatar({
  user,
  sizeClass = 'w-9 h-9 text-sm',
  brokenImages,
  onImageError,
}: {
  user: UserResponse;
  sizeClass?: string;
  brokenImages: Record<number, boolean>;
  onImageError: (userId: number) => void;
}) {
  const showImage = Boolean(user.avatarUrl && !brokenImages[user.id]);
  const initial = (user.fullName || user.email || 'U').trim().charAt(0).toUpperCase();

  return (
    <div
      className={`${sizeClass} rounded-full bg-sky-100 text-[#0077cc] flex items-center justify-center font-bold overflow-hidden border border-sky-200/80 shrink-0`}
    >
      {showImage ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={user.avatarUrl}
          alt={user.fullName || user.email}
          className="w-full h-full object-cover"
          onError={() => onImageError(user.id)}
        />
      ) : (
        <span>{initial}</span>
      )}
    </div>
  );
}

export default function UserSearchPicker({ selectedUser, onSelect }: UserSearchPickerProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UserResponse[]>([]);
  const [searching, setSearching] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [hoveredUser, setHoveredUser] = useState<UserResponse | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<number, boolean>>({});

  // Cache địa chỉ theo userId để hover mượt, không gọi API lặp lại
  const addressCacheRef = useRef<Record<number, UserAddressResponse[]>>({});
  const [hoveredAddresses, setHoveredAddresses] = useState<UserAddressResponse[] | null>(null);
  const [loadingAddresses, setLoadingAddresses] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchSeqRef = useRef(0);
  const addressSeqRef = useRef(0);

  const markImageBroken = useCallback((userId: number) => {
    setBrokenImages((prev) => (prev[userId] ? prev : { ...prev, [userId]: true }));
  }, []);

  const fetchUsers = useCallback(async (keyword: string) => {
    const seq = ++searchSeqRef.current;
    setSearching(true);
    try {
      const trimmed = keyword.trim();
      const pageData = await getUsers(0, 10, trimmed || undefined);
      let list = pageData?.content || [];

      // Nếu admin nhập số ID thuần, thử tìm thêm chính xác theo ID
      if (/^\d+$/.test(trimmed)) {
        const numericId = Number(trimmed);
        if (numericId > 0 && !list.some((u) => u.id === numericId)) {
          try {
            const exact = await getUserById(numericId);
            if (exact && exact.status !== 'DELETED') {
              list = [exact, ...list];
            }
          } catch {
            // Không tìm thấy theo ID thì giữ danh sách tìm theo keyword
          }
        }
      }

      if (seq === searchSeqRef.current) {
        setResults(list);
      }
    } catch {
      if (seq === searchSeqRef.current) {
        setResults([]);
      }
    } finally {
      if (seq === searchSeqRef.current) {
        setSearching(false);
      }
    }
  }, []);

  // Debounce tìm kiếm khi dropdown đang mở
  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      fetchUsers(query);
    }, 220);
    return () => clearTimeout(timer);
  }, [query, isOpen, fetchUsers]);

  // Đóng dropdown khi click ra ngoài hoặc nhấn Escape
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setHoveredUser(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        setHoveredUser(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Tải địa chỉ của user đang hover (có cache)
  const handleHoverUser = useCallback(async (user: UserResponse) => {
    setHoveredUser(user);
    const cached = addressCacheRef.current[user.id];
    if (cached !== undefined) {
      setHoveredAddresses(cached);
      setLoadingAddresses(false);
      return;
    }

    const seq = ++addressSeqRef.current;
    setHoveredAddresses(null);
    setLoadingAddresses(true);
    try {
      const addrs = await getUserAddresses(user.id);
      addressCacheRef.current[user.id] = addrs || [];
      if (seq === addressSeqRef.current) {
        setHoveredAddresses(addrs || []);
      }
    } catch {
      addressCacheRef.current[user.id] = [];
      if (seq === addressSeqRef.current) {
        setHoveredAddresses([]);
      }
    } finally {
      if (seq === addressSeqRef.current) {
        setLoadingAddresses(false);
      }
    }
  }, []);

  const handleSelectUser = (user: UserResponse) => {
    onSelect(user);
    setQuery('');
    setIsOpen(false);
    setHoveredUser(null);
  };

  const handleClearSelection = () => {
    onSelect(null);
    setQuery('');
    setIsOpen(true);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const primaryAddress =
    hoveredAddresses?.find((a) => a.isDefault) || hoveredAddresses?.[0] || null;

  // Nếu đã chọn người dùng -> hiển thị thẻ người nhận đã chọn
  if (selectedUser) {
    const roleText = getRoleLabel(selectedUser);
    return (
      <div className="rounded-xl border border-[#0099FF]/40 bg-sky-50/50 p-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <UserAvatar
            user={selectedUser}
            sizeClass="w-11 h-11 text-base"
            brokenImages={brokenImages}
            onImageError={markImageBroken}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-bold text-slate-900 truncate">
                {selectedUser.fullName}
              </span>
              <span className="text-[11px] font-mono font-semibold text-slate-500">
                #{selectedUser.id}
              </span>
              <Badge
                variant={roleText === 'ADMIN' ? 'default' : 'secondary'}
                className={`text-[10px] px-1.5 py-0 ${roleText === 'ADMIN' ? 'bg-[#0099FF]' : ''}`}
              >
                {roleText}
              </Badge>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-600 mt-0.5 flex-wrap">
              <span className="truncate">{selectedUser.email}</span>
              {selectedUser.phone && (
                <span className="text-slate-500 shrink-0">• {selectedUser.phone}</span>
              )}
            </div>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleClearSelection}
          className="h-8 px-2.5 text-xs font-semibold text-slate-600 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 shrink-0 gap-1"
        >
          <X className="w-3.5 h-3.5" />
          Đổi
        </Button>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      {/* Ô nhập tìm kiếm theo tên hoặc email */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          placeholder="Nhập tên, email hoặc số điện thoại để tìm người dùng..."
          className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0099FF] focus:ring-2 focus:ring-[#0099FF]/25 transition-colors"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setHoveredUser(null);
              inputRef.current?.focus();
            }}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
            aria-label="Xóa từ khóa tìm kiếm"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Dropdown danh sách người dùng + Form xem chi tiết khi di chuột */}
      {isOpen && (
        <div
          className="absolute left-0 right-0 top-full mt-1.5 z-50"
          onMouseLeave={() => setHoveredUser(null)}
        >
          {/* Danh sách kết quả bên dưới */}
          <div className="bg-white rounded-xl border border-slate-200/90 shadow-xl overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span>
                {searching
                  ? 'Đang tìm kiếm người dùng...'
                  : results.length > 0
                    ? `Tìm thấy ${results.length} người dùng — Di chuột để xem hồ sơ chi tiết`
                    : 'Không tìm thấy người dùng phù hợp'}
              </span>
              {searching && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0099FF]" />}
            </div>

            {searching && results.length === 0 ? (
              <div className="py-8 flex flex-col items-center justify-center gap-2 text-slate-500">
                <Loader2 className="w-5 h-5 animate-spin text-[#0099FF]" />
                <span className="text-xs font-medium">Đang tải danh sách...</span>
              </div>
            ) : results.length === 0 ? (
              <div className="py-8 text-center text-xs font-medium text-slate-500">
                Không có tài khoản nào khớp với &ldquo;{query.trim()}&rdquo;
              </div>
            ) : (
              <ul className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {results.map((user) => {
                  const isHovered = hoveredUser?.id === user.id;
                  return (
                    <li
                      key={user.id}
                      onMouseEnter={() => handleHoverUser(user)}
                      onClick={() => handleSelectUser(user)}
                      className={`px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        isHovered ? 'bg-sky-50/90' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar
                          user={user}
                          sizeClass="w-9 h-9 text-xs"
                          brokenImages={brokenImages}
                          onImageError={markImageBroken}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-semibold text-slate-900 truncate">
                              {user.fullName}
                            </span>
                            <span className="text-[11px] font-mono text-slate-400 shrink-0">
                              #{user.id}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 truncate">{user.email}</p>
                        </div>
                      </div>
                      <ChevronRight
                        className={`w-4 h-4 shrink-0 transition-transform ${
                          isHovered ? 'text-[#0099FF] translate-x-0.5' : 'text-slate-300'
                        }`}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Form xem trước chi tiết người dùng khi di chuột (kiểu Chi tiết người dùng) */}
          {hoveredUser && (
            <div className="mt-2 md:mt-0 md:absolute md:left-full md:top-0 md:pl-2.5 md:w-[360px] z-50">
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xl overflow-hidden">
                {/* Header hồ sơ giống trang Chi tiết khách hàng */}
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                    <UserIcon className="w-4 h-4 text-[#0099FF]" />
                    Hồ sơ Người dùng
                  </div>
                  <span className="text-[11px] font-mono font-bold text-slate-500">
                    ID #{hoveredUser.id}
                  </span>
                </div>

                <div className="p-4 space-y-3.5">
                  {/* Ảnh đại diện + Tên + Vai trò */}
                  <div className="flex items-center gap-3.5">
                    <UserAvatar
                      user={hoveredUser}
                      sizeClass="w-16 h-16 text-xl ring-2 ring-sky-100"
                      brokenImages={brokenImages}
                      onImageError={markImageBroken}
                    />
                    <div className="min-w-0 flex-1">
                      <h4 className="font-bold text-base text-slate-900 truncate" title={hoveredUser.fullName}>
                        {hoveredUser.fullName}
                      </h4>
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        <Badge
                          variant={getRoleLabel(hoveredUser) === 'ADMIN' ? 'default' : 'secondary'}
                          className={`text-[10px] ${
                            getRoleLabel(hoveredUser) === 'ADMIN' ? 'bg-[#0099FF]' : ''
                          }`}
                        >
                          {getRoleLabel(hoveredUser)}
                        </Badge>
                        <AdminStatusBadge status={hoveredUser.status} type="user" />
                      </div>
                    </div>
                  </div>

                  {/* Thông tin chi tiết */}
                  <div className="space-y-2.5 pt-3 border-t border-slate-100 text-xs">
                    <div className="flex items-start gap-2.5 text-slate-700">
                      <Mail className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                          Email
                        </span>
                        <span className="font-semibold break-all">{hoveredUser.email}</span>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 text-slate-700">
                      <Phone className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                          Số điện thoại
                        </span>
                        <span className="font-semibold">
                          {hoveredUser.phone || 'Chưa cập nhật'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 text-slate-700">
                      <Calendar className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                          Ngày tham gia
                        </span>
                        <span className="font-medium text-slate-600">
                          {hoveredUser.createdAt
                            ? new Date(hoveredUser.createdAt).toLocaleString('vi-VN')
                            : '---'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 text-slate-700">
                      <Shield className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                          Trạng thái tài khoản
                        </span>
                        <span className="font-medium text-slate-600">
                          {hoveredUser.status === 'ACTIVE'
                            ? 'Đang hoạt động'
                            : hoveredUser.status === 'INACTIVE'
                              ? 'Đang bị khóa'
                              : hoveredUser.status}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 text-slate-700">
                      <MapPin className="w-3.5 h-3.5 text-rose-500 mt-0.5 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                          Địa chỉ giao hàng
                        </span>
                        {loadingAddresses ? (
                          <span className="text-slate-400 italic">Đang tải địa chỉ...</span>
                        ) : primaryAddress ? (
                          <span className="font-medium text-slate-600 leading-relaxed block">
                            {primaryAddress.streetAddress}, {primaryAddress.ward},{' '}
                            {primaryAddress.district}, {primaryAddress.province}
                          </span>
                        ) : (
                          <span className="text-slate-400">Chưa lưu địa chỉ nào</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Nút chọn nhanh trực tiếp trong form xem trước */}
                <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">Xác nhận đúng người nhận</span>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleSelectUser(hoveredUser)}
                    className="h-7 px-3 text-xs font-semibold gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Chọn người này
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
