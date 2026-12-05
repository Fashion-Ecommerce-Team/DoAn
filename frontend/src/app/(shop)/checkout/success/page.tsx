'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  Package,
  Truck,
  MapPin,
  CreditCard,
  ShoppingBag,
  FileText,
  Clock,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import {
  orderApi,
  type OrderDetail,
  type OrderItem,
} from '@/features/order/orderApi';

function formatPrice(value?: number | null) {
  return Number(value ?? 0).toLocaleString('vi-VN') + '₫';
}

function resolveImage(url?: string | null) {
  if (!url) return '';
  if (/^(https?:)?\/\//i.test(url)) return url;
  const base = (
    process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api/v1'
  ).replace(/\/api\/v1\/?$/, '');
  return `${base}/${url.replace(/^\//, '')}`;
}

function CheckoutSuccessContent() {
  const searchParams = useSearchParams();
  const orderIdParam = searchParams.get('orderId');
  const methodParam = searchParams.get('method')?.toUpperCase();
  const orderId = Number(orderIdParam);

  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('cart_updated'));
    }

    if (!Number.isSafeInteger(orderId) || orderId <= 0) {
      setError('Không tìm thấy mã đơn hàng hợp lệ.');
      setLoading(false);
      return;
    }

    let active = true;

    async function loadOrder() {
      setLoading(true);
      try {
        const [detail, orderItems] = await Promise.all([
          orderApi.getOrderDetail(orderId),
          orderApi.getOrderItems(orderId).catch(() => []),
        ]);
        if (!active) return;
        setOrder(detail);
        setItems(orderItems);
      } catch {
        if (!active) return;
        setError('Không thể tải chi tiết đơn hàng lúc này.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadOrder();

    return () => {
      active = false;
    };
  }, [orderId]);

  const effectiveMethod = (
    order?.paymentMethod ||
    methodParam ||
    'COD'
  ).toUpperCase();
  const effectivePaymentStatus = (
    order?.paymentStatus ||
    (effectiveMethod === 'VIETQR' ? 'PAID' : 'PENDING')
  ).toUpperCase();
  const isPaid = effectivePaymentStatus === 'PAID';

  if (loading) {
    return (
      <main className="flex min-h-[65vh] flex-col items-center justify-center gap-3 bg-neutral-50/40 px-4">
        <Loader2 className="h-7 w-7 animate-spin text-black" />
        <p className="text-xs font-semibold uppercase tracking-widest text-neutral-500">
          Đang xác nhận thông tin đơn hàng...
        </p>
      </main>
    );
  }

  return (
    <main className="min-h-[75vh] bg-neutral-50/60 px-4 py-10 text-black sm:px-6 lg:py-16">
      <div className="mx-auto max-w-3xl space-y-6">
        {/* HERO SUCCESS CARD */}
        <section className="border border-neutral-200 bg-white p-6 text-center shadow-xs sm:p-10">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 ring-8 ring-emerald-50/60">
            <CheckCircle2 className="h-9 w-9 text-emerald-600" />
          </div>

          <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-emerald-700">
            SEEME® ORDER CONFIRMED
          </p>

          <h1 className="mt-2 text-2xl font-black uppercase tracking-tight text-neutral-950 sm:text-3xl">
            {isPaid ? 'Thanh Toán Thành Công!' : 'Đặt Hàng Thành Công!'}
          </h1>

          <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-neutral-600">
            Cảm ơn bạn đã tin tưởng mua sắm tại <strong>SEEME®</strong>. Đơn hàng của bạn đã được
            hệ thống tiếp nhận và sẽ sớm được chuẩn bị giao tới địa chỉ đăng ký.
          </p>

          {Number.isSafeInteger(orderId) && orderId > 0 && (
            <div className="mt-6 inline-flex flex-wrap items-center justify-center gap-3 border border-neutral-200 bg-neutral-50 px-5 py-2.5 text-xs">
              <span className="text-neutral-500">Mã đơn hàng:</span>
              <strong className="font-mono text-sm font-black tracking-wide text-black">
                #{orderId}
              </strong>
              <span className="text-neutral-300">|</span>
              <span
                className={`inline-flex items-center gap-1.5 font-bold ${
                  isPaid ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    isPaid ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                {isPaid
                  ? 'Đã thanh toán'
                  : effectiveMethod === 'COD'
                    ? 'Thanh toán khi nhận hàng (COD)'
                    : 'Chờ xác nhận thanh toán'}
              </span>
            </div>
          )}

          {/* 3-STEP ORDER TIMELINE */}
          <div className="mx-auto mt-8 grid max-w-xl grid-cols-3 gap-2 border-t border-neutral-100 pt-7 text-center">
            <div className="flex flex-col items-center gap-1.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-black text-white">
                <CheckCircle2 size={15} />
              </div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-900">
                Đã đặt hàng
              </span>
              <span className="text-[10px] text-neutral-400">Hoàn tất</span>
            </div>

            <div className="flex flex-col items-center gap-1.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full border border-neutral-300 bg-neutral-50 text-neutral-700">
                <Package size={15} />
              </div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-700">
                Xác nhận & Đóng gói
              </span>
              <span className="text-[10px] text-neutral-400">Đang xử lý</span>
            </div>

            <div className="flex flex-col items-center gap-1.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-400">
                <Truck size={15} />
              </div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                Giao hàng
              </span>
              <span className="text-[10px] text-neutral-400">2 – 4 ngày</span>
            </div>
          </div>
        </section>

        {/* ORDER DETAILS (IF LOADED) */}
        {error && !order ? (
          <section className="border border-amber-200 bg-amber-50/60 p-5 text-center text-sm text-amber-800">
            {error} Bạn vẫn có thể xem lại đơn hàng trong mục{' '}
            <Link href="/profile?tab=orders" className="font-bold underline">
              Lịch sử mua hàng
            </Link>
            .
          </section>
        ) : (
          order && (
            <>
              {/* SHIPPING & PAYMENT INFO */}
              <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="border border-neutral-200 bg-white p-5">
                  <div className="mb-3 flex items-center gap-2 border-b border-neutral-100 pb-2.5">
                    <MapPin size={15} className="text-neutral-700" />
                    <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-900">
                      Thông tin nhận hàng
                    </h2>
                  </div>
                  <div className="space-y-1.5 text-xs text-neutral-700">
                    <p className="text-sm font-bold text-neutral-950">
                      {order.receiverName}
                    </p>
                    <p className="font-mono text-neutral-600">{order.receiverPhone}</p>
                    <p className="leading-relaxed text-neutral-600">
                      {order.shippingAddress}
                    </p>
                  </div>
                </div>

                <div className="border border-neutral-200 bg-white p-5">
                  <div className="mb-3 flex items-center gap-2 border-b border-neutral-100 pb-2.5">
                    <CreditCard size={15} className="text-neutral-700" />
                    <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-900">
                      Thanh toán & Thời gian
                    </h2>
                  </div>
                  <div className="space-y-2 text-xs text-neutral-700">
                    <div className="flex justify-between gap-2">
                      <span className="text-neutral-500">Phương thức:</span>
                      <strong className="text-right text-neutral-900">
                        {effectiveMethod === 'VIETQR'
                          ? 'Chuyển khoản VietQR'
                          : 'Thanh toán khi nhận hàng (COD)'}
                      </strong>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-neutral-500">Trạng thái:</span>
                      <strong className="text-neutral-900">{order.status}</strong>
                    </div>
                    {order.createdAt && (
                      <div className="flex justify-between gap-2">
                        <span className="text-neutral-500 flex items-center gap-1">
                          <Clock size={12} /> Thời gian đặt:
                        </span>
                        <span className="font-mono text-neutral-800">
                          {new Date(order.createdAt).toLocaleString('vi-VN')}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </section>

              {/* ORDERED ITEMS & TOTAL */}
              <section className="border border-neutral-200 bg-white p-5 sm:p-6">
                <div className="mb-4 flex items-center justify-between border-b border-neutral-200 pb-3">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-900">
                    Chi tiết sản phẩm ({items.length})
                  </h2>
                  <span className="text-xs text-neutral-500">Đơn #{order.orderId}</span>
                </div>

                {items.length > 0 && (
                  <div className="divide-y divide-neutral-100">
                    {items.map((item) => {
                      const img = resolveImage(item.productImageUrl);
                      return (
                        <div
                          key={item.orderDetailId}
                          className="flex items-center gap-4 py-3.5 text-xs"
                        >
                          {img ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={img}
                              alt={item.productName}
                              className="h-16 w-14 shrink-0 border border-neutral-200 object-cover"
                            />
                          ) : (
                            <div className="flex h-16 w-14 shrink-0 items-center justify-center bg-neutral-100 text-neutral-400">
                              <ShoppingBag size={18} />
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-bold text-neutral-900">
                              {item.productName}
                            </p>
                            <p className="mt-0.5 text-neutral-500">
                              {item.color || 'Tiêu chuẩn'} • Size {item.size || 'Free'}
                            </p>
                            <p className="mt-0.5 text-neutral-500">
                              {formatPrice(item.unitPrice)} × {item.quantity}
                            </p>
                          </div>

                          <div className="text-right text-sm font-bold text-neutral-900">
                            {formatPrice(item.lineTotal)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="mt-4 space-y-2 border-t border-neutral-200 pt-4 text-sm">
                  <div className="flex justify-between text-neutral-600">
                    <span>Tạm tính</span>
                    <span>{formatPrice(order.subtotalAmount)}</span>
                  </div>

                  {Number(order.discountAmount) > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>
                        Giảm giá{order.couponCode ? ` (${order.couponCode})` : ''}
                      </span>
                      <span>-{formatPrice(order.discountAmount)}</span>
                    </div>
                  )}

                  <div className="flex justify-between text-neutral-600">
                    <span>Phí vận chuyển</span>
                    <span>{formatPrice(order.shippingFee)}</span>
                  </div>

                  <div className="flex items-center justify-between border-t border-neutral-200 pt-3 text-base font-black text-black">
                    <span>Tổng thanh toán</span>
                    <span className="text-lg">{formatPrice(order.totalAmount)}</span>
                  </div>
                </div>
              </section>
            </>
          )
        )}

        {/* ACTION BUTTONS */}
        <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-center pt-2">
          {Number.isSafeInteger(orderId) && orderId > 0 && (
            <Link
              href={`/order/${orderId}`}
              className="inline-flex items-center justify-center gap-2 border border-black bg-white px-6 py-3.5 text-xs font-bold uppercase tracking-widest text-black transition hover:bg-neutral-100"
            >
              <FileText size={15} />
              Xem chi tiết đơn hàng
            </Link>
          )}

          <Link
            href="/profile?tab=orders"
            className="inline-flex items-center justify-center gap-2 border border-neutral-300 bg-white px-6 py-3.5 text-xs font-bold uppercase tracking-widest text-neutral-700 transition hover:border-black hover:text-black"
          >
            <Package size={15} />
            Lịch sử mua hàng
          </Link>

          <Link
            href="/products"
            className="inline-flex items-center justify-center gap-2 bg-black px-7 py-3.5 text-xs font-black uppercase tracking-widest text-white transition hover:bg-neutral-800 shadow-md"
          >
            Tiếp tục mua sắm
            <ArrowRight size={15} />
          </Link>
        </section>
      </div>
    </main>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-[65vh] items-center justify-center gap-3">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span className="text-xs uppercase tracking-widest text-neutral-500">
            Đang tải...
          </span>
        </main>
      }
    >
      <CheckoutSuccessContent />
    </Suspense>
  );
}
