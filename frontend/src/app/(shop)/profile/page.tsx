'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useDispatch } from 'react-redux';
import { updateUser, logout } from '@/features/auth/authSlice';
import { profileApi, UserProfile } from '@/features/profile/services/profile.api';
import { addressApi, AddressItem, AddressPayload } from '@/features/profile/services/address.api';
import {
  vietnamLocationApi,
  findLocationByName,
  LocationOption,
} from '@/features/profile/services/vietnamLocation.api';
import { orderApi, OrderSummary, OrderDetail, OrderItem, OrderStatusHistoryItem } from '@/features/order/orderApi';
import { toast } from 'sonner';
import { 
  User, 
  MapPin, 
  Lock, 
  LogOut, 
  Plus, 
  Edit2, 
  Trash2, 
  CheckCircle2, 
  X, 
  Eye, 
  EyeOff, 
  ShieldCheck, 
  Phone, 
  Mail, 
  Camera,
  ShoppingBag,
  Package,
  Clock,
  ExternalLink,
  Ban,
  ChevronDown,
  Loader2,
  RotateCcw
} from 'lucide-react';
import Link from 'next/link';

type TabKey = 'profile' | 'orders' | 'address' | 'security';

interface ApiError {
  response?: {
    status?: number;
    data?: {
      message?: string;
      error?: string;
    };
  };
}

function ProfileContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const dispatch = useDispatch();

  // Tab State
  const initialTab = (searchParams.get('tab') as TabKey) || 'profile';
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);

  // Profile Form State
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileForm, setProfileForm] = useState({
    fullName: '',
    phone: '',
    avatarUrl: '',
  });

  // Addresses State
  const [addresses, setAddresses] = useState<AddressItem[]>([]);
  const [addressesLoading, setAddressesLoading] = useState(false);
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<number | null>(null);
  const [addressSaving, setAddressSaving] = useState(false);
  const [addressForm, setAddressForm] = useState<AddressPayload>({
    receiverName: '',
    receiverPhone: '',
    city: '',
    district: '',
    ward: '',
    addressLine: '',
    isDefault: false,
  });

  // Vietnam Administrative Location Selectors State
  const [provinces, setProvinces] = useState<LocationOption[]>([]);
  const [districts, setDistricts] = useState<LocationOption[]>([]);
  const [wards, setWards] = useState<LocationOption[]>([]);
  const [selectedProvinceCode, setSelectedProvinceCode] = useState('');
  const [selectedDistrictCode, setSelectedDistrictCode] = useState('');
  const [provincesLoading, setProvincesLoading] = useState(false);
  const [districtsLoading, setDistrictsLoading] = useState(false);
  const [wardsLoading, setWardsLoading] = useState(false);
  const [locationFallbackManual, setLocationFallbackManual] = useState(false);

  // Password State
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
    otp: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [otpSending, setOtpSending] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [devOtp, setDevOtp] = useState<string | null>(null);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = setInterval(() => {
      setOtpCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [otpCooldown]);

  // Orders History State
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [orderFilter, setOrderFilter] = useState<string>('ALL');
  const [selectedOrderModal, setSelectedOrderModal] = useState<OrderDetail | null>(null);
  const [selectedOrderItems, setSelectedOrderItems] = useState<OrderItem[]>([]);
  const [selectedOrderHistory, setSelectedOrderHistory] = useState<OrderStatusHistoryItem[]>([]);
  const [orderDetailLoading, setOrderDetailLoading] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancellingOrderId, setCancellingOrderId] = useState<number | null>(null);
  const [returnReason, setReturnReason] = useState('');
  const [returningOrderId, setReturningOrderId] = useState<number | null>(null);

  // Sync tab with URL
  useEffect(() => {
    const tabParam = searchParams.get('tab') as TabKey;
    if (tabParam && ['profile', 'orders', 'address', 'security'].includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  const loadProfile = useCallback(async () => {
    setProfileLoading(true);
    try {
      const data = await profileApi.getProfile();
      setProfile(data);
      setProfileForm({
        fullName: data.fullName || '',
        phone: data.phone || '',
        avatarUrl: data.avatarUrl || '',
      });
      dispatch(updateUser({
        id: data.id,
        fullName: data.fullName,
        email: data.email,
        phone: data.phone,
        avatarUrl: data.avatarUrl,
      }));
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      if (apiErr.response?.status === 401) {
        toast.error('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại');
        dispatch(logout());
        router.push('/login?redirect=/profile');
      } else {
        toast.error('Không thể tải thông tin cá nhân');
      }
    } finally {
      setProfileLoading(false);
    }
  }, [dispatch, router]);

  const loadAddresses = useCallback(async () => {
    setAddressesLoading(true);
    try {
      const data = await addressApi.getUserAddresses();
      setAddresses(data);
    } catch {
      // ignore
    } finally {
      setAddressesLoading(false);
    }
  }, []);

  const loadOrders = useCallback(async () => {
    setOrdersLoading(true);
    try {
      const data = await orderApi.getOrders();
      setOrders(Array.isArray(data) ? data : []);
    } catch {
      // ignore
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  // Load Profile, Orders and Address on Mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('token');
      if (!token) {
        toast.error('Vui lòng đăng nhập để truy cập thông tin tài khoản');
        router.push('/login?redirect=/profile');
        return;
      }
    }

    loadProfile();
    loadAddresses();
    loadOrders();
  }, [router, loadProfile, loadAddresses, loadOrders]);

  const handleOpenOrderDetail = async (orderId: number) => {
    setOrderDetailLoading(true);
    setCancelReason('');
    setReturnReason('');
    try {
      const [detail, items, history] = await Promise.all([
        orderApi.getOrderDetail(orderId),
        orderApi.getOrderItems(orderId).catch(() => []),
        orderApi.getOrderStatusHistory(orderId).catch(() => []),
      ]);
      setSelectedOrderModal(detail);
      setSelectedOrderItems(items);
      setSelectedOrderHistory(history);
    } catch {
      toast.error('Không thể tải chi tiết đơn hàng');
    } finally {
      setOrderDetailLoading(false);
    }
  };

  const handleCancelOrder = async (orderId: number) => {
    const reason = cancelReason.trim() || 'Khách hàng yêu cầu hủy đơn hàng';
    setCancellingOrderId(orderId);
    try {
      await orderApi.cancelOrder(orderId, reason);
      toast.success(`Đã hủy đơn hàng #${orderId} thành công`);
      await loadOrders();
      if (selectedOrderModal?.orderId === orderId) {
        await handleOpenOrderDetail(orderId);
      }
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      toast.error(apiErr.response?.data?.message || 'Không thể hủy đơn hàng này');
    } finally {
      setCancellingOrderId(null);
    }
  };

  const handleRequestReturn = async (orderId: number) => {
    const reason = returnReason.trim();
    if (!reason) {
      toast.error('Vui lòng nhập lý do hoàn hàng');
      return;
    }
    setReturningOrderId(orderId);
    try {
      await orderApi.requestReturn(orderId, reason);
      toast.success(`Đã gửi yêu cầu hoàn hàng cho đơn #${orderId}`);
      setReturnReason('');
      await loadOrders();
      if (selectedOrderModal?.orderId === orderId) {
        await handleOpenOrderDetail(orderId);
      }
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      toast.error(apiErr.response?.data?.message || 'Không thể gửi yêu cầu hoàn hàng');
    } finally {
      setReturningOrderId(null);
    }
  };

  const getOrderStatusLabel = (status: string) => {
    switch ((status || '').toUpperCase()) {
      case 'PENDING': return 'Chờ xác nhận';
      case 'CONFIRMED':
      case 'PROCESSING': return 'Đã xác nhận';
      case 'SHIPPED':
      case 'SHIPPING':
      case 'DELIVERING': return 'Đang giao hàng';
      case 'COMPLETED':
      case 'DELIVERED': return 'Hoàn thành';
      case 'CANCELLED': return 'Đã hủy';
      case 'RETURN_REQUESTED': return 'Chờ xác nhận hoàn hàng';
      case 'RETURN_APPROVED': return 'Xác nhận hoàn hàng';
      case 'RETURN_SHIPPING': return 'Giao về';
      case 'RETURN_COMPLETED': return 'Hoàn tất hoàn hàng';
      default: return status;
    }
  };

  const getOrderStatusBadge = (status: string) => {
    const st = (status || '').toUpperCase();
    if (st === 'PENDING') {
      return <span className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200">Chờ xác nhận</span>;
    }
    if (st === 'CONFIRMED' || st === 'PROCESSING') {
      return <span className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-blue-50 text-blue-700 border border-blue-200">Đang xử lý</span>;
    }
    if (st === 'SHIPPED' || st === 'SHIPPING' || st === 'DELIVERING') {
      return <span className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">Đang giao hàng</span>;
    }
    if (st === 'COMPLETED' || st === 'DELIVERED') {
      return <span className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">Hoàn thành</span>;
    }
    if (st === 'RETURN_REQUESTED') {
      return <span className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-orange-50 text-orange-700 border border-orange-200">Chờ xác nhận hoàn hàng</span>;
    }
    if (st === 'RETURN_APPROVED') {
      return <span className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-cyan-50 text-cyan-700 border border-cyan-200">Xác nhận hoàn hàng</span>;
    }
    if (st === 'RETURN_SHIPPING') {
      return <span className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">Giao về</span>;
    }
    if (st === 'RETURN_COMPLETED') {
      return <span className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-violet-50 text-violet-700 border border-violet-200">Hoàn tất hoàn hàng</span>;
    }
    if (st === 'CANCELLED') {
      return <span className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-red-50 text-red-700 border border-red-200">Đã hủy</span>;
    }
    return <span className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-neutral-100 text-neutral-700 border border-neutral-200">{status}</span>;
  };

  // 1. Handle Update Profile
  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileForm.fullName.trim()) {
      toast.error('Họ và tên không được để trống');
      return;
    }

    setProfileSaving(true);
    try {
      const updated = await profileApi.updateProfile({
        fullName: profileForm.fullName.trim(),
        phone: profileForm.phone.trim(),
        avatarUrl: profileForm.avatarUrl.trim() || undefined,
      });

      setProfile(updated);
      dispatch(updateUser({
        fullName: updated.fullName,
        phone: updated.phone,
        avatarUrl: updated.avatarUrl,
      }));
      toast.success('Cập nhật thông tin cá nhân thành công!');
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      toast.error(apiErr.response?.data?.message || 'Cập nhật thông tin thất bại');
    } finally {
      setProfileSaving(false);
    }
  };

  const ensureProvincesLoaded = useCallback(async (): Promise<LocationOption[]> => {
    if (provinces.length > 0) return provinces;
    setProvincesLoading(true);
    try {
      const list = await vietnamLocationApi.getProvinces();
      setProvinces(list);
      setLocationFallbackManual(false);
      return list;
    } catch {
      setLocationFallbackManual(true);
      toast.error('Không tải được danh sách Tỉnh/Thành phố, chuyển sang nhập thủ công.');
      return [];
    } finally {
      setProvincesLoading(false);
    }
  }, [provinces]);

  const handleProvinceChange = async (provinceCode: string) => {
    setSelectedProvinceCode(provinceCode);
    setSelectedDistrictCode('');
    setDistricts([]);
    setWards([]);

    const chosenProvince = provinces.find((p) => p.code === provinceCode);
    setAddressForm((prev) => ({
      ...prev,
      city: chosenProvince?.name || '',
      district: '',
      ward: '',
    }));

    if (!provinceCode) return;

    setDistrictsLoading(true);
    try {
      const districtList = await vietnamLocationApi.getDistricts(provinceCode);
      setDistricts(districtList);
    } catch {
      toast.error('Không tải được danh sách Quận/Huyện');
    } finally {
      setDistrictsLoading(false);
    }
  };

  const handleDistrictChange = async (districtCode: string) => {
    setSelectedDistrictCode(districtCode);
    setWards([]);

    const chosenDistrict = districts.find((d) => d.code === districtCode);
    setAddressForm((prev) => ({
      ...prev,
      district: chosenDistrict?.name || '',
      ward: '',
    }));

    if (!districtCode) return;

    setWardsLoading(true);
    try {
      const wardList = await vietnamLocationApi.getWards(districtCode);
      setWards(wardList);
    } catch {
      toast.error('Không tải được danh sách Phường/Xã');
    } finally {
      setWardsLoading(false);
    }
  };

  const handleWardChange = (wardName: string) => {
    setAddressForm((prev) => ({
      ...prev,
      ward: wardName,
    }));
  };

  // 2. Handle Address Modal Open (Create or Edit)
  const openCreateAddressModal = () => {
    setEditingAddressId(null);
    setSelectedProvinceCode('');
    setSelectedDistrictCode('');
    setDistricts([]);
    setWards([]);
    setLocationFallbackManual(false);
    setAddressForm({
      receiverName: profile?.fullName || '',
      receiverPhone: profile?.phone || '',
      city: '',
      district: '',
      ward: '',
      addressLine: '',
      isDefault: addresses.length === 0,
    });
    setAddressModalOpen(true);
    void ensureProvincesLoaded();
  };

  const openEditAddressModal = async (addr: AddressItem) => {
    const initialCity = addr.city || addr.province || '';
    const initialDistrict = addr.district || '';
    const initialWard = addr.ward || '';

    setEditingAddressId(addr.id);
    setSelectedProvinceCode('');
    setSelectedDistrictCode('');
    setDistricts([]);
    setWards([]);
    setLocationFallbackManual(false);
    setAddressForm({
      receiverName: addr.receiverName || '',
      receiverPhone: addr.receiverPhone || '',
      city: initialCity,
      district: initialDistrict,
      ward: initialWard,
      addressLine: addr.addressLine || addr.streetAddress || '',
      isDefault: !!addr.isDefault,
    });
    setAddressModalOpen(true);

    const provinceList = await ensureProvincesLoaded();
    if (provinceList.length === 0 || !initialCity) return;

    const matchedProvince = findLocationByName(provinceList, initialCity);
    if (!matchedProvince) {
      setLocationFallbackManual(true);
      return;
    }

    setSelectedProvinceCode(matchedProvince.code);
    setAddressForm((prev) => ({ ...prev, city: matchedProvince.name }));

    setDistrictsLoading(true);
    try {
      const districtList = await vietnamLocationApi.getDistricts(matchedProvince.code);
      setDistricts(districtList);

      const matchedDistrict = findLocationByName(districtList, initialDistrict);
      if (!matchedDistrict) {
        if (initialDistrict) setLocationFallbackManual(true);
        return;
      }

      setSelectedDistrictCode(matchedDistrict.code);
      setAddressForm((prev) => ({ ...prev, district: matchedDistrict.name }));

      setWardsLoading(true);
      try {
        const wardList = await vietnamLocationApi.getWards(matchedDistrict.code);
        setWards(wardList);

        const matchedWard = findLocationByName(wardList, initialWard);
        if (matchedWard) {
          setAddressForm((prev) => ({ ...prev, ward: matchedWard.name }));
        }
      } finally {
        setWardsLoading(false);
      }
    } catch {
      // Giữ nguyên giá trị cũ nếu không tải được danh sách con
    } finally {
      setDistrictsLoading(false);
    }
  };

  // 3. Handle Save Address
  const handleAddressSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !addressForm.receiverName.trim() ||
      !addressForm.receiverPhone.trim() ||
      !addressForm.city.trim() ||
      !addressForm.district.trim() ||
      !addressForm.ward.trim() ||
      !addressForm.addressLine.trim()
    ) {
      toast.error('Vui lòng chọn/điền đầy đủ các thông tin bắt buộc (*)');
      return;
    }

    setAddressSaving(true);
    try {
      if (editingAddressId) {
        await addressApi.updateAddress(editingAddressId, addressForm);
        toast.success('Cập nhật địa chỉ nhận hàng thành công!');
      } else {
        await addressApi.createAddress(addressForm);
        toast.success('Thêm địa chỉ nhận hàng mới thành công!');
      }
      setAddressModalOpen(false);
      loadAddresses();
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      toast.error(apiErr.response?.data?.message || 'Lưu địa chỉ thất bại');
    } finally {
      setAddressSaving(false);
    }
  };

  // 4. Handle Delete Address
  const handleDeleteAddress = async (id: number) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa địa chỉ nhận hàng này?')) return;

    try {
      await addressApi.deleteAddress(id);
      toast.success('Đã xóa địa chỉ thành công');
      loadAddresses();
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      toast.error(apiErr.response?.data?.message || 'Không thể xóa địa chỉ');
    }
  };

  // 5. Handle Set Default Address
  const handleSetDefaultAddress = async (id: number) => {
    try {
      await addressApi.setDefaultAddress(id);
      toast.success('Đã đặt làm địa chỉ mặc định');
      loadAddresses();
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      toast.error(apiErr.response?.data?.message || 'Không thể đặt làm địa chỉ mặc định');
    }
  };

  // 6. Handle Send Change Password OTP
  const handleSendPasswordOtp = async () => {
    if (otpSending || otpCooldown > 0) return;
    setOtpSending(true);
    try {
      const res = await profileApi.sendChangePasswordOtp();
      setOtpSent(true);
      setOtpCooldown(60);
      setDevOtp(res.data?.devOtp || null);
      toast.success(res.message);
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      toast.error(apiErr.response?.data?.message || 'Không thể gửi mã xác minh. Vui lòng thử lại.');
    } finally {
      setOtpSending(false);
    }
  };

  // 7. Handle Change Password
  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordForm.newPassword.length < 6) {
      toast.error('Mật khẩu mới phải có tối thiểu 6 ký tự');
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error('Mật khẩu xác nhận không khớp');
      return;
    }
    if (!passwordForm.otp.trim() || passwordForm.otp.trim().length !== 6) {
      toast.error('Vui lòng nhập đầy đủ mã xác minh 6 chữ số đã gửi tới email');
      return;
    }

    setPasswordSaving(true);
    try {
      const msg = await profileApi.changePassword({
        ...passwordForm,
        otp: passwordForm.otp.trim(),
      });
      toast.success(msg || 'Đổi mật khẩu thành công!');
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '', otp: '' });
      setOtpSent(false);
      setOtpCooldown(0);
      setDevOtp(null);
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      toast.error(apiErr.response?.data?.message || 'Đổi mật khẩu thất bại. Vui lòng kiểm tra lại mật khẩu hiện tại và mã OTP.');
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleLogout = () => {
    dispatch(logout());
    toast.success('Đã đăng xuất thành công');
    router.push('/');
  };

  return (
    <div className="min-h-screen bg-neutral-50/60 py-10 sm:py-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Breadcrumb & Header */}
        <div className="mb-8">
          <div className="flex items-center gap-2 text-xs text-neutral-500 font-mono uppercase tracking-wider mb-2">
            <Link href="/" className="hover:text-black">Trang chủ</Link>
            <span>/</span>
            <span className="text-black font-semibold">Tài khoản</span>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-neutral-900">
                Tài Khoản Của Tôi
              </h1>
              <p className="text-xs text-neutral-500 mt-1">
                Quản lý thông tin hồ sơ, sổ địa chỉ và bảo mật tài khoản SEEME®
              </p>
            </div>
            
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-2 px-4 py-2 border border-neutral-300 bg-white hover:bg-neutral-100 text-neutral-700 hover:text-red-600 text-xs font-bold uppercase tracking-wider transition-colors rounded-xs self-start sm:self-auto cursor-pointer"
            >
              <LogOut size={14} />
              Đăng xuất
            </button>
          </div>
        </div>

        {/* Profile Grid Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          
          {/* Left Navigation Sidebar */}
          <div className="lg:col-span-1 space-y-4">
            {/* Quick Profile Summary Card */}
            <div className="bg-white p-6 border border-neutral-200 shadow-xs flex flex-col items-center text-center">
              <div className="relative group w-20 h-20 mb-3">
                {profile?.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={profile.avatarUrl}
                    alt={profile.fullName || 'User'}
                    className="w-20 h-20 rounded-full object-cover border-2 border-black"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-full bg-neutral-900 text-white flex items-center justify-center text-2xl font-black font-sans uppercase">
                    {(profile?.fullName || 'U').charAt(0)}
                  </div>
                )}
                <div className="absolute inset-0 bg-black/40 rounded-full opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity cursor-pointer">
                  <Camera size={18} className="text-white" />
                </div>
              </div>

              <h2 className="text-sm font-bold text-neutral-900 truncate max-w-full">
                {profile?.fullName || 'Khách hàng'}
              </h2>
              <p className="text-xs text-neutral-500 font-mono truncate max-w-full mt-0.5">
                {profile?.email}
              </p>

              <div className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 bg-neutral-100 text-[10px] font-mono uppercase tracking-wider text-neutral-700 rounded-full">
                <ShieldCheck size={12} className="text-emerald-500" />
                Thành viên SEEME
              </div>
            </div>

            {/* Navigation Tabs */}
            <nav className="bg-white border border-neutral-200 p-2 shadow-xs space-y-1">
              <button
                onClick={() => setActiveTab('profile')}
                className={`w-full flex items-center gap-3 px-4 py-3 text-xs font-bold uppercase tracking-wider transition-colors rounded-xs text-left cursor-pointer ${
                  activeTab === 'profile'
                    ? 'bg-black text-white'
                    : 'text-neutral-700 hover:bg-neutral-100'
                }`}
              >
                <User size={16} />
                Thông tin cá nhân
              </button>

              <button
                onClick={() => setActiveTab('orders')}
                className={`w-full flex items-center justify-between px-4 py-3 text-xs font-bold uppercase tracking-wider transition-colors rounded-xs text-left cursor-pointer ${
                  activeTab === 'orders'
                    ? 'bg-black text-white'
                    : 'text-neutral-700 hover:bg-neutral-100'
                }`}
              >
                <span className="flex items-center gap-3">
                  <ShoppingBag size={16} />
                  Lịch sử mua hàng ({orders.length})
                </span>
              </button>

              <button
                onClick={() => setActiveTab('address')}
                className={`w-full flex items-center justify-between px-4 py-3 text-xs font-bold uppercase tracking-wider transition-colors rounded-xs text-left cursor-pointer ${
                  activeTab === 'address'
                    ? 'bg-black text-white'
                    : 'text-neutral-700 hover:bg-neutral-100'
                }`}
              >
                <span className="flex items-center gap-3">
                  <MapPin size={16} />
                  Sổ địa chỉ ({addresses.length})
                </span>
              </button>

              <button
                onClick={() => setActiveTab('security')}
                className={`w-full flex items-center gap-3 px-4 py-3 text-xs font-bold uppercase tracking-wider transition-colors rounded-xs text-left cursor-pointer ${
                  activeTab === 'security'
                    ? 'bg-black text-white'
                    : 'text-neutral-700 hover:bg-neutral-100'
                }`}
              >
                <Lock size={16} />
                Đổi mật khẩu
              </button>
            </nav>
          </div>

          {/* Right Main Content Pane */}
          <div className="lg:col-span-3">
            
            {/* TAB 1: THÔNG TIN CÁ NHÂN */}
            {activeTab === 'profile' && (
              <div className="bg-white border border-neutral-200 p-6 sm:p-8 shadow-xs">
                <div className="border-b border-neutral-200 pb-4 mb-6">
                  <h2 className="text-base font-bold uppercase tracking-wider text-neutral-900">
                    Thông Tin Hồ Sơ Cá Nhân
                  </h2>
                  <p className="text-xs text-neutral-500 mt-1">
                    Cập nhật họ tên, số điện thoại và đường dẫn ảnh đại diện của bạn
                  </p>
                </div>

                {profileLoading ? (
                  <div className="py-12 flex justify-center items-center">
                    <span className="w-6 h-6 border-2 border-neutral-300 border-t-black rounded-full animate-spin" />
                  </div>
                ) : (
                  <form onSubmit={handleProfileSubmit} className="space-y-5 max-w-xl">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                        Địa chỉ Email (Không thể thay đổi)
                      </label>
                      <div className="relative">
                        <input
                          type="email"
                          disabled
                          value={profile?.email || ''}
                          className="w-full pl-9 pr-3.5 py-2.5 bg-neutral-100 border border-neutral-300 text-sm text-neutral-500 cursor-not-allowed select-none"
                        />
                        <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                        Họ và tên *
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          required
                          value={profileForm.fullName}
                          onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                          className="w-full pl-9 pr-3.5 py-2.5 bg-neutral-50 border border-neutral-300 text-sm focus:border-black focus:bg-white focus:outline-none transition-all"
                          placeholder="Họ và tên của bạn"
                        />
                        <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                        Số điện thoại
                      </label>
                      <div className="relative">
                        <input
                          type="tel"
                          value={profileForm.phone}
                          onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                          className="w-full pl-9 pr-3.5 py-2.5 bg-neutral-50 border border-neutral-300 text-sm focus:border-black focus:bg-white focus:outline-none transition-all"
                          placeholder="0912345678"
                          maxLength={11}
                        />
                        <Phone size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                        Link ảnh đại diện (Avatar URL)
                      </label>
                      <input
                        type="url"
                        value={profileForm.avatarUrl}
                        onChange={(e) => setProfileForm({ ...profileForm, avatarUrl: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-300 text-sm focus:border-black focus:bg-white focus:outline-none transition-all placeholder:text-neutral-400"
                        placeholder="https://images.unsplash.com/..."
                      />
                    </div>

                    <div className="pt-3">
                      <button
                        type="submit"
                        disabled={profileSaving}
                        className="px-8 py-3 bg-black text-white text-xs font-bold uppercase tracking-widest hover:bg-neutral-800 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {profileSaving ? 'Đang lưu...' : 'Lưu Thay Đổi'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* TAB 2: SỔ ĐỊA CHỈ NHẬN HÀNG */}
            {activeTab === 'address' && (
              <div className="bg-white border border-neutral-200 p-6 sm:p-8 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-neutral-200 mb-6 gap-3">
                  <div>
                    <h2 className="text-base font-bold uppercase tracking-wider text-neutral-900">
                      Sổ Địa Chỉ Giao Hàng
                    </h2>
                    <p className="text-xs text-neutral-500 mt-1">
                      Địa chỉ nhận hàng mặc định sẽ được ưu tiên khi bạn thanh toán đơn hàng
                    </p>
                  </div>
                  <button
                    onClick={openCreateAddressModal}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-black text-white text-xs font-bold uppercase tracking-wider hover:bg-neutral-800 transition-colors rounded-xs self-start cursor-pointer"
                  >
                    <Plus size={15} />
                    Thêm địa chỉ mới
                  </button>
                </div>

                {addressesLoading ? (
                  <div className="py-12 flex justify-center items-center">
                    <span className="w-6 h-6 border-2 border-neutral-300 border-t-black rounded-full animate-spin" />
                  </div>
                ) : addresses.length === 0 ? (
                  <div className="py-12 text-center border-2 border-dashed border-neutral-200 rounded-xs">
                    <MapPin size={32} className="mx-auto text-neutral-300 mb-3" />
                    <p className="text-sm font-bold text-neutral-700">Chưa có địa chỉ nhận hàng nào</p>
                    <p className="text-xs text-neutral-500 mt-1">Hãy thêm địa chỉ để việc mua hàng nhanh chóng và thuận tiện hơn.</p>
                    <button
                      onClick={openCreateAddressModal}
                      className="mt-4 px-5 py-2.5 bg-black text-white text-xs font-bold uppercase tracking-wider hover:bg-neutral-800 transition-colors inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Plus size={14} /> Thêm ngay
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {addresses.map((addr) => (
                      <div
                        key={addr.id}
                        className={`p-5 border transition-all ${
                          addr.isDefault
                            ? 'border-black bg-neutral-50/50'
                            : 'border-neutral-200 hover:border-neutral-300 bg-white'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-3">
                              <span className="text-sm font-bold text-neutral-900">
                                {addr.receiverName}
                              </span>
                              <span className="text-xs text-neutral-500 font-mono">
                                ({addr.receiverPhone})
                              </span>
                              {addr.isDefault && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-black text-white text-[10px] font-bold uppercase tracking-wider rounded-xs">
                                  <CheckCircle2 size={11} /> Mặc định
                                </span>
                              )}
                            </div>

                            <p className="text-xs text-neutral-700 leading-relaxed">
                              {addr.addressLine || addr.streetAddress}
                            </p>
                            <p className="text-xs text-neutral-500">
                              {[addr.ward, addr.district, addr.city || addr.province].filter(Boolean).join(', ')}
                            </p>
                          </div>

                          {/* Actions */}
                          <div className="flex items-center gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-neutral-100">
                            {!addr.isDefault && (
                              <button
                                onClick={() => handleSetDefaultAddress(addr.id)}
                                className="px-2.5 py-1.5 text-xs font-semibold text-neutral-600 hover:text-black border border-neutral-200 hover:border-black rounded-xs transition-colors cursor-pointer"
                              >
                                Đặt làm mặc định
                              </button>
                            )}
                            <button
                              onClick={() => openEditAddressModal(addr)}
                              className="p-1.5 text-neutral-500 hover:text-black transition-colors"
                              title="Sửa địa chỉ"
                            >
                              <Edit2 size={16} />
                            </button>
                            <button
                              onClick={() => handleDeleteAddress(addr.id)}
                              className="p-1.5 text-neutral-500 hover:text-red-600 transition-colors"
                              title="Xóa địa chỉ"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: ĐỔI MẬT KHẨU */}
            {activeTab === 'security' && (
              <div className="bg-white border border-neutral-200 p-6 sm:p-8 shadow-xs">
                <div className="border-b border-neutral-200 pb-4 mb-6">
                  <h2 className="text-base font-bold uppercase tracking-wider text-neutral-900">
                    Bảo Mật & Đổi Mật Khẩu
                  </h2>
                  <p className="text-xs text-neutral-500 mt-1">
                    Để đảm bảo an toàn, vui lòng không chia sẻ mật khẩu của bạn cho bất kỳ ai
                  </p>
                </div>

                <form onSubmit={handlePasswordSubmit} className="space-y-4 max-w-md">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                      Mật khẩu hiện tại *
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={passwordForm.currentPassword}
                        onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                        className="w-full pl-9 pr-10 py-2.5 bg-neutral-50 border border-neutral-300 text-sm focus:border-black focus:bg-white focus:outline-none transition-all"
                        placeholder="••••••••"
                      />
                      <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-black"
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                      Mật khẩu mới *
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={passwordForm.newPassword}
                        onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                        className="w-full pl-9 pr-3.5 py-2.5 bg-neutral-50 border border-neutral-300 text-sm focus:border-black focus:bg-white focus:outline-none transition-all"
                        placeholder="Tối thiểu 6 ký tự"
                      />
                      <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                      Xác nhận mật khẩu mới *
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={passwordForm.confirmPassword}
                        onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                        className="w-full pl-9 pr-3.5 py-2.5 bg-neutral-50 border border-neutral-300 text-sm focus:border-black focus:bg-white focus:outline-none transition-all"
                        placeholder="Nhập lại mật khẩu mới"
                      />
                      <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                    </div>
                  </div>

                  {/* Xác minh mã OTP qua Email */}
                  <div className="pt-2 border-t border-neutral-200">
                    <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                      Mã xác minh qua Email (OTP) *
                    </label>
                    <p className="text-xs text-neutral-500 mb-2.5">
                      Mã xác minh 6 chữ số sẽ được gửi tới{' '}
                      <span className="font-semibold text-neutral-800">{profile?.email || 'email của bạn'}</span>
                    </p>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          required
                          value={passwordForm.otp}
                          onChange={(e) =>
                            setPasswordForm({
                              ...passwordForm,
                              otp: e.target.value.replace(/\D/g, '').slice(0, 6),
                            })
                          }
                          className="w-full pl-9 pr-3.5 py-2.5 bg-neutral-50 border border-neutral-300 text-sm tracking-[0.25em] font-semibold focus:border-black focus:bg-white focus:outline-none transition-all"
                          placeholder="000000"
                        />
                        <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                      </div>
                      <button
                        type="button"
                        onClick={handleSendPasswordOtp}
                        disabled={otpSending || otpCooldown > 0}
                        className="px-4 py-2.5 border border-black bg-white text-black hover:bg-black hover:text-white text-xs font-bold uppercase tracking-wider transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                      >
                        {otpSending
                          ? 'Đang gửi...'
                          : otpCooldown > 0
                            ? `Gửi lại (${otpCooldown}s)`
                            : otpSent
                              ? 'Gửi lại mã'
                              : 'Gửi mã OTP'}
                      </button>
                    </div>
                    {otpSent && (
                      <p className="text-xs text-emerald-700 mt-2 flex items-center gap-1.5">
                        <CheckCircle2 size={14} className="shrink-0" />
                        <span>Mã xác minh có hiệu lực trong 5 phút. Vui lòng kiểm tra hộp thư (kể cả mục Spam).</span>
                      </p>
                    )}
                    {devOtp && (
                      <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1.5 mt-2">
                        Mã OTP (Dev mode): <span className="font-bold tracking-widest">{devOtp}</span>
                      </p>
                    )}
                  </div>

                  <div className="pt-3">
                    <button
                      type="submit"
                      disabled={passwordSaving || passwordForm.otp.trim().length !== 6}
                      className="px-8 py-3 bg-black text-white text-xs font-bold uppercase tracking-widest hover:bg-neutral-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {passwordSaving ? 'Đang cập nhật...' : 'Xác Nhận & Đổi Mật Khẩu'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* TAB 4: LỊCH SỬ MUA HÀNG */}
            {activeTab === 'orders' && (
              <div className="bg-white border border-neutral-200 p-6 sm:p-8 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-200 pb-4 mb-6">
                  <div>
                    <h2 className="text-base font-bold uppercase tracking-wider text-neutral-900">
                      Lịch Sử Mua Hàng
                    </h2>
                    <p className="text-xs text-neutral-500 mt-1">
                      Theo dõi trạng thái đơn hàng, sản phẩm đã đặt và lịch sử giao dịch của bạn
                    </p>
                  </div>
                  <Link
                    href="/products"
                    className="inline-flex items-center gap-2 px-4 py-2 border border-black text-black hover:bg-black hover:text-white text-xs font-bold uppercase tracking-wider transition-colors self-start sm:self-auto"
                  >
                    <ShoppingBag size={14} />
                    Mua sắm thêm
                  </Link>
                </div>

                {/* Bộ lọc trạng thái đơn hàng */}
                <div className="flex flex-wrap gap-2 mb-6">
                  {[
                    { key: 'ALL', label: `Tất cả (${orders.length})` },
                    { key: 'PENDING', label: 'Chờ xác nhận' },
                    { key: 'PROCESSING', label: 'Đang xử lý / Giao' },
                    { key: 'COMPLETED', label: 'Hoàn thành' },
                    { key: 'RETURN', label: 'Hoàn hàng' },
                    { key: 'CANCELLED', label: 'Đã hủy' },
                  ].map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setOrderFilter(f.key)}
                      className={`px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                        orderFilter === f.key
                          ? 'bg-black text-white border-black'
                          : 'bg-neutral-50 text-neutral-600 border-neutral-200 hover:border-black'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {ordersLoading ? (
                  <div className="py-16 flex flex-col items-center justify-center gap-3 text-neutral-500">
                    <span className="w-7 h-7 border-2 border-neutral-300 border-t-black rounded-full animate-spin" />
                    <span className="text-xs font-mono uppercase">Đang tải lịch sử đơn hàng...</span>
                  </div>
                ) : (() => {
                  const filteredOrders = orders.filter((o) => {
                    if (orderFilter === 'ALL') return true;
                    const st = (o.status || '').toUpperCase();
                    if (orderFilter === 'PROCESSING') {
                      return ['CONFIRMED', 'PROCESSING', 'SHIPPED', 'SHIPPING', 'DELIVERING'].includes(st);
                    }
                    if (orderFilter === 'COMPLETED') {
                      return ['COMPLETED', 'DELIVERED'].includes(st);
                    }
                    if (orderFilter === 'RETURN') {
                      return ['RETURN_REQUESTED', 'RETURN_APPROVED', 'RETURN_SHIPPING', 'RETURN_COMPLETED'].includes(st);
                    }
                    return st === orderFilter;
                  });

                  if (filteredOrders.length === 0) {
                    return (
                      <div className="py-16 text-center border border-dashed border-neutral-200 bg-neutral-50/50">
                        <Package size={36} className="mx-auto text-neutral-300 mb-3" />
                        <p className="text-sm font-bold text-neutral-800 uppercase tracking-wider">
                          Chưa có đơn hàng nào
                        </p>
                        <p className="text-xs text-neutral-500 mt-1 mb-5">
                          Khám phá bộ sưu tập mới nhất của SEEME® để đặt đơn hàng đầu tiên.
                        </p>
                        <Link
                          href="/products"
                          className="inline-block px-6 py-2.5 bg-black text-white text-xs font-bold uppercase tracking-widest hover:bg-neutral-800 transition-colors"
                        >
                          Khám Phá Sản Phẩm
                        </Link>
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-4">
                      {filteredOrders.map((order) => (
                        <div
                          key={order.orderId}
                          className="border border-neutral-200 hover:border-neutral-400 transition-colors p-4 sm:p-5 bg-white"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-100">
                            <div className="flex items-center gap-3">
                              <span className="text-sm font-black tracking-tight text-neutral-900">
                                Đơn hàng #{order.orderId}
                              </span>
                              <span className="text-xs text-neutral-400 flex items-center gap-1 font-mono">
                                <Clock size={12} />
                                {order.createdAt
                                  ? new Date(order.createdAt).toLocaleString('vi-VN')
                                  : '---'}
                              </span>
                            </div>
                            {getOrderStatusBadge(order.status)}
                          </div>

                          <div className="py-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                            <div>
                              <span className="text-neutral-400 block">Tạm tính</span>
                              <span className="font-semibold text-neutral-800">
                                {Number(order.subtotalAmount || 0).toLocaleString('vi-VN')}₫
                              </span>
                            </div>
                            <div>
                              <span className="text-neutral-400 block">Phí vận chuyển</span>
                              <span className="font-semibold text-neutral-800">
                                {Number(order.shippingFee || 0).toLocaleString('vi-VN')}₫
                              </span>
                            </div>
                            <div>
                              <span className="text-neutral-400 block">Giảm giá</span>
                              <span className="font-semibold text-emerald-700">
                                -{Number(order.discountAmount || 0).toLocaleString('vi-VN')}₫
                              </span>
                            </div>
                            <div>
                              <span className="text-neutral-400 block">Tổng thanh toán</span>
                              <span className="text-sm font-black text-black">
                                {Number(order.totalAmount || 0).toLocaleString('vi-VN')}₫
                              </span>
                            </div>
                          </div>

                          <div className="pt-3 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-2">
                            <Link
                              href={`/order/${order.orderId}`}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-black underline underline-offset-4"
                            >
                              <ExternalLink size={13} />
                              Mở trang đơn hàng #{order.orderId}
                            </Link>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleOpenOrderDetail(order.orderId)}
                                className="px-4 py-2 bg-black text-white text-[11px] font-bold uppercase tracking-wider hover:bg-neutral-800 transition-colors cursor-pointer"
                              >
                                Xem chi tiết & Sản phẩm
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            )}

          </div>
        </div>
      </div>

      {/* ORDER DETAIL MODAL */}
      {(selectedOrderModal || orderDetailLoading) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => !orderDetailLoading && setSelectedOrderModal(null)}
          />
          <div className="relative bg-white max-w-2xl w-full max-h-[88vh] overflow-y-auto p-6 sm:p-8 shadow-2xl border border-neutral-200 z-10">
            {orderDetailLoading || !selectedOrderModal ? (
              <div className="py-16 flex flex-col items-center justify-center gap-3">
                <span className="w-7 h-7 border-2 border-neutral-300 border-t-black rounded-full animate-spin" />
                <span className="text-xs font-mono uppercase text-neutral-500">
                  Đang tải chi tiết đơn hàng...
                </span>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between pb-4 border-b border-neutral-200">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h3 className="text-base font-black uppercase tracking-wider text-neutral-900">
                        Chi Tiết Đơn Hàng #{selectedOrderModal.orderId}
                      </h3>
                      {getOrderStatusBadge(selectedOrderModal.status)}
                    </div>
                    <p className="text-xs text-neutral-500 mt-1">
                      Ngày đặt:{' '}
                      {selectedOrderModal.createdAt
                        ? new Date(selectedOrderModal.createdAt).toLocaleString('vi-VN')
                        : '---'}
                    </p>
                  </div>
                  <button
                    onClick={() => setSelectedOrderModal(null)}
                    className="p-1.5 text-neutral-400 hover:text-black transition-colors"
                  >
                    <X size={18} />
                  </button>
                </div>

                {/* Thông tin người nhận & Thanh toán */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 my-5 p-4 bg-neutral-50 border border-neutral-200 text-xs">
                  <div className="space-y-1.5">
                    <p className="font-bold uppercase tracking-wider text-neutral-900">
                      Thông tin nhận hàng
                    </p>
                    <p>
                      <span className="text-neutral-500">Người nhận:</span>{' '}
                      <strong>{selectedOrderModal.receiverName}</strong>
                    </p>
                    <p>
                      <span className="text-neutral-500">Điện thoại:</span>{' '}
                      <strong>{selectedOrderModal.receiverPhone}</strong>
                    </p>
                    <p>
                      <span className="text-neutral-500">Địa chỉ:</span>{' '}
                      {selectedOrderModal.shippingAddress}
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <p className="font-bold uppercase tracking-wider text-neutral-900">
                      Thanh toán & Ghi chú
                    </p>
                    <p>
                      <span className="text-neutral-500">Phương thức:</span>{' '}
                      <strong>
                        {selectedOrderModal.paymentMethod === 'COD'
                          ? 'Thanh toán khi nhận hàng (COD)'
                          : selectedOrderModal.paymentMethod === 'VIETQR'
                          ? 'Chuyển khoản VietQR'
                          : selectedOrderModal.paymentMethod || '---'}
                      </strong>
                    </p>
                    <p>
                      <span className="text-neutral-500">Trạng thái TT:</span>{' '}
                      <strong>{selectedOrderModal.paymentStatus || 'PENDING'}</strong>
                    </p>
                    {selectedOrderModal.orderNote && (
                      <p>
                        <span className="text-neutral-500">Ghi chú:</span>{' '}
                        {selectedOrderModal.orderNote}
                      </p>
                    )}
                    {selectedOrderModal.cancelReason && (
                      <p className="text-red-600">
                        <span>Lý do hủy:</span> {selectedOrderModal.cancelReason}
                      </p>
                    )}
                  </div>
                </div>

                {/* Danh sách sản phẩm trong đơn */}
                <div className="mb-5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-900 mb-3">
                    Sản phẩm đã đặt ({selectedOrderItems.length})
                  </h4>
                  <div className="divide-y divide-neutral-200 border border-neutral-200">
                    {selectedOrderItems.map((item) => (
                      <div key={item.orderDetailId} className="p-3 flex items-center gap-3.5 text-xs">
                        {item.productImageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.productImageUrl}
                            alt={item.productName}
                            className="w-14 h-14 object-cover border border-neutral-200 shrink-0"
                          />
                        ) : (
                          <div className="w-14 h-14 bg-neutral-100 flex items-center justify-center text-neutral-400 shrink-0">
                            <Package size={18} />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-neutral-900 truncate">{item.productName}</p>
                          <p className="text-neutral-500 mt-0.5">
                            Phân loại: {item.color || 'Tiêu chuẩn'} / Size {item.size || 'Free'}
                          </p>
                          <p className="text-neutral-500">
                            Đơn giá: {Number(item.unitPrice).toLocaleString('vi-VN')}₫ × {item.quantity}
                          </p>
                        </div>
                        <div className="text-right font-bold text-neutral-900">
                          {Number(item.lineTotal).toLocaleString('vi-VN')}₫
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Lịch sử trạng thái */}
                {selectedOrderHistory.length > 0 && (
                  <div className="mb-5">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-900 mb-2.5">
                      Lịch sử trạng thái đơn hàng
                    </h4>
                    <div className="space-y-2 border-l-2 border-neutral-300 pl-3.5 text-xs">
                      {selectedOrderHistory.map((h) => (
                        <div key={h.historyId} className="flex items-start justify-between gap-2">
                          <div>
                            <span className="font-bold text-neutral-900">{getOrderStatusLabel(h.newStatus)}</span>
                            {h.note && <span className="text-neutral-600"> — {h.note}</span>}
                          </div>
                          <span className="text-neutral-400 font-mono text-[11px] shrink-0">
                            {h.createdAt ? new Date(h.createdAt).toLocaleString('vi-VN') : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Hủy đơn hàng nếu đang PENDING */}
                {selectedOrderModal.status?.toUpperCase() === 'PENDING' && (
                  <div className="p-4 bg-red-50/60 border border-red-200 mb-4 space-y-2.5">
                    <p className="text-xs font-bold uppercase tracking-wider text-red-700 flex items-center gap-1.5">
                      <Ban size={14} /> Hủy đơn hàng đang chờ xác nhận
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        placeholder="Nhập lý do hủy đơn hàng (ví dụ: Muốn đổi địa chỉ/sản phẩm)..."
                        className="flex-1 px-3 py-2 bg-white border border-red-200 text-xs focus:border-red-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={cancellingOrderId === selectedOrderModal.orderId}
                        onClick={() => handleCancelOrder(selectedOrderModal.orderId)}
                        className="px-4 py-2 bg-red-600 text-white text-xs font-bold uppercase tracking-wider hover:bg-red-700 transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        {cancellingOrderId === selectedOrderModal.orderId ? 'Đang hủy...' : 'Xác nhận hủy'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Yêu cầu hoàn hàng nếu đơn đã COMPLETED */}
                {(selectedOrderModal.status?.toUpperCase() === 'COMPLETED' ||
                  selectedOrderModal.status?.toUpperCase() === 'DELIVERED') && (
                  <div className="p-4 bg-orange-50/60 border border-orange-200 mb-4 space-y-2.5">
                    <p className="text-xs font-bold uppercase tracking-wider text-orange-700 flex items-center gap-1.5">
                      <RotateCcw size={14} /> Yêu cầu hoàn hàng
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={returnReason}
                        onChange={(e) => setReturnReason(e.target.value)}
                        placeholder="Nhập lý do hoàn hàng (ví dụ: Sản phẩm lỗi, sai kích cỡ)..."
                        className="flex-1 px-3 py-2 bg-white border border-orange-200 text-xs focus:border-orange-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={returningOrderId === selectedOrderModal.orderId}
                        onClick={() => handleRequestReturn(selectedOrderModal.orderId)}
                        className="px-4 py-2 bg-orange-600 text-white text-xs font-bold uppercase tracking-wider hover:bg-orange-700 transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        {returningOrderId === selectedOrderModal.orderId ? 'Đang gửi...' : 'Gửi yêu cầu hoàn'}
                      </button>
                    </div>
                  </div>
                )}

                <div className="pt-4 border-t border-neutral-200 flex items-center justify-between">
                  <div className="text-xs">
                    <span className="text-neutral-500">Tổng cộng: </span>
                    <span className="text-base font-black text-black">
                      {Number(selectedOrderModal.totalAmount).toLocaleString('vi-VN')}₫
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedOrderModal(null)}
                    className="px-5 py-2 bg-black text-white text-xs font-bold uppercase tracking-wider hover:bg-neutral-800 transition-colors cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ADDRESS MODAL (POPUP) */}
      {addressModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setAddressModalOpen(false)} />
          
          <div className="relative bg-white max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-neutral-200 z-10 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-200">
              <h3 className="text-sm font-bold uppercase tracking-wider text-neutral-900">
                {editingAddressId ? 'Cập Nhật Địa Chỉ Giao Hàng' : 'Thêm Địa Chỉ Giao Hàng Mới'}
              </h3>
              <button
                onClick={() => setAddressModalOpen(false)}
                className="p-1 text-neutral-400 hover:text-black transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddressSubmit} className="mt-5 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-700 mb-1">
                    Tên người nhận *
                  </label>
                  <input
                    type="text"
                    required
                    value={addressForm.receiverName}
                    onChange={(e) => setAddressForm({ ...addressForm, receiverName: e.target.value })}
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 text-xs focus:border-black focus:outline-none"
                    placeholder="Nguyễn Văn A"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-700 mb-1">
                    Số điện thoại *
                  </label>
                  <input
                    type="tel"
                    required
                    value={addressForm.receiverPhone}
                    onChange={(e) => setAddressForm({ ...addressForm, receiverPhone: e.target.value })}
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 text-xs focus:border-black focus:outline-none"
                    placeholder="0912345678"
                  />
                </div>
              </div>

              {locationFallbackManual ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-700 mb-1">
                        Tỉnh / TP *
                      </label>
                      <input
                        type="text"
                        required
                        value={addressForm.city}
                        onChange={(e) => setAddressForm({ ...addressForm, city: e.target.value })}
                        className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 text-xs focus:border-black focus:outline-none"
                        placeholder="Hà Nội"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-700 mb-1">
                        Quận / Huyện *
                      </label>
                      <input
                        type="text"
                        required
                        value={addressForm.district}
                        onChange={(e) => setAddressForm({ ...addressForm, district: e.target.value })}
                        className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 text-xs focus:border-black focus:outline-none"
                        placeholder="Cầu Giấy"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-700 mb-1">
                        Phường / Xã *
                      </label>
                      <input
                        type="text"
                        required
                        value={addressForm.ward}
                        onChange={(e) => setAddressForm({ ...addressForm, ward: e.target.value })}
                        className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 text-xs focus:border-black focus:outline-none"
                        placeholder="Dịch Vọng Hậu"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setLocationFallbackManual(false);
                        void ensureProvincesLoaded();
                      }}
                      className="text-[11px] font-semibold text-neutral-500 hover:text-black underline underline-offset-2 cursor-pointer"
                    >
                      Chọn lại từ danh sách hành chính
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-700 mb-1">
                        Tỉnh / TP *
                      </label>
                      <div className="relative">
                        <select
                          required
                          value={selectedProvinceCode}
                          onChange={(e) => void handleProvinceChange(e.target.value)}
                          disabled={provincesLoading}
                          className="w-full appearance-none pl-3 pr-8 py-2 bg-neutral-50 border border-neutral-300 text-xs focus:border-black focus:bg-white focus:outline-none disabled:opacity-60 cursor-pointer"
                        >
                          <option value="">
                            {provincesLoading ? 'Đang tải...' : '-- Chọn Tỉnh / TP --'}
                          </option>
                          {provinces.map((p) => (
                            <option key={p.code} value={p.code}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400">
                          {provincesLoading ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <ChevronDown size={14} />
                          )}
                        </span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-700 mb-1">
                        Quận / Huyện *
                      </label>
                      <div className="relative">
                        <select
                          required
                          value={selectedDistrictCode}
                          onChange={(e) => void handleDistrictChange(e.target.value)}
                          disabled={!selectedProvinceCode || districtsLoading}
                          className="w-full appearance-none pl-3 pr-8 py-2 bg-neutral-50 border border-neutral-300 text-xs focus:border-black focus:bg-white focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <option value="">
                            {districtsLoading
                              ? 'Đang tải...'
                              : !selectedProvinceCode
                                ? 'Chọn Tỉnh/TP trước'
                                : '-- Chọn Quận / Huyện --'}
                          </option>
                          {districts.map((d) => (
                            <option key={d.code} value={d.code}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400">
                          {districtsLoading ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <ChevronDown size={14} />
                          )}
                        </span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-700 mb-1">
                        Phường / Xã *
                      </label>
                      <div className="relative">
                        <select
                          required
                          value={addressForm.ward}
                          onChange={(e) => handleWardChange(e.target.value)}
                          disabled={!selectedDistrictCode || wardsLoading}
                          className="w-full appearance-none pl-3 pr-8 py-2 bg-neutral-50 border border-neutral-300 text-xs focus:border-black focus:bg-white focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <option value="">
                            {wardsLoading
                              ? 'Đang tải...'
                              : !selectedDistrictCode
                                ? 'Chọn Quận/Huyện trước'
                                : '-- Chọn Phường / Xã --'}
                          </option>
                          {addressForm.ward &&
                            !wards.some((w) => w.name === addressForm.ward) && (
                              <option value={addressForm.ward}>{addressForm.ward}</option>
                            )}
                          {wards.map((w) => (
                            <option key={w.code} value={w.name}>
                              {w.name}
                            </option>
                          ))}
                        </select>
                        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400">
                          {wardsLoading ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <ChevronDown size={14} />
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setLocationFallbackManual(true)}
                      className="text-[11px] text-neutral-500 hover:text-black underline underline-offset-2 cursor-pointer"
                    >
                      Không thấy địa chỉ? Nhập thủ công
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-700 mb-1">
                  Địa chỉ chi tiết (Số nhà, tên đường, tòa nhà) *
                </label>
                <input
                  type="text"
                  required
                  value={addressForm.addressLine}
                  onChange={(e) => setAddressForm({ ...addressForm, addressLine: e.target.value })}
                  className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 text-xs focus:border-black focus:outline-none"
                  placeholder="Số 123 đường Xuân Thủy"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="modalIsDefault"
                  checked={addressForm.isDefault}
                  onChange={(e) => setAddressForm({ ...addressForm, isDefault: e.target.checked })}
                  className="h-3.5 w-3.5 accent-black rounded-xs border-neutral-300 cursor-pointer"
                />
                <label htmlFor="modalIsDefault" className="text-xs text-neutral-700 cursor-pointer select-none">
                  Đặt làm địa chỉ giao hàng mặc định
                </label>
              </div>

              <div className="pt-4 flex items-center justify-end gap-2 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setAddressModalOpen(false)}
                  className="px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-neutral-600 hover:text-black border border-neutral-200 transition-colors"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={addressSaving}
                  className="px-6 py-2.5 bg-black text-white text-xs font-bold uppercase tracking-wider hover:bg-neutral-800 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {addressSaving ? 'Đang lưu...' : 'Lưu Địa Chỉ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center">
        <span className="w-8 h-8 border-2 border-neutral-300 border-t-black rounded-full animate-spin" />
      </div>
    }>
      <ProfileContent />
    </Suspense>
  );
}
