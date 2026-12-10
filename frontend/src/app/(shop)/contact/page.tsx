'use client';

import React, { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '@/store';
import { contactApi } from '@/features/shop/services/contact.api';
import { MapPin, Phone, Mail, Clock, Send, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';

export default function ContactPage() {
  const { user } = useSelector((state: RootState) => state.auth);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user?.fullName && !name) {
      setName(user.fullName);
    }
    if (user?.email && !email) {
      setEmail(user.email);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.fullName, user?.email]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) {
      toast.error('Vui lòng điền đầy đủ thông tin liên hệ!');
      return;
    }

    setSubmitting(true);
    try {
      const res = await contactApi.submitContact({
        fullName: name.trim(),
        email: email.trim(),
        message: message.trim(),
      });
      toast.success(res.message);
      setMessage('');
      if (!user) {
        setName('');
        setEmail('');
      }
    } catch (err: unknown) {
      const apiErr = err as {
        response?: { data?: { message?: string; data?: Record<string, string> } };
      };
      const fieldErrors = apiErr?.response?.data?.data;
      const firstFieldError =
        fieldErrors && typeof fieldErrors === 'object'
          ? Object.values(fieldErrors)[0]
          : undefined;
      toast.error(
        firstFieldError ||
          apiErr?.response?.data?.message ||
          'Không thể gửi tin nhắn liên hệ. Vui lòng thử lại sau!'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-white">
      <div className="border-b border-neutral-200 bg-neutral-50/70 py-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <span className="text-[11px] font-sans font-semibold uppercase tracking-widest text-neutral-500">
            HỖ TRỢ KHÁCH HÀNG 24/7
          </span>
          <h1 className="text-3xl sm:text-4xl font-black uppercase tracking-tight text-neutral-950 mt-1">
            LIÊN HỆ VỚI SEEME®
          </h1>
          <p className="text-xs sm:text-sm text-neutral-600 mt-2 max-w-xl">
            Bạn cần tư vấn chọn size, kiểm tra đơn hàng hay hợp tác? Hãy để lại lời nhắn hoặc liên hệ trực tiếp qua các kênh bên dưới.
          </p>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Info */}
        <div className="lg:col-span-5 space-y-5">
          <h2 className="text-sm font-black uppercase tracking-wider text-neutral-900">Thông tin cửa hàng</h2>
          <div className="space-y-4 text-xs text-neutral-700">
            <div className="flex items-start gap-3 p-4 border border-neutral-200 bg-neutral-50/60">
              <MapPin size={18} className="text-black shrink-0 mt-0.5" />
              <div>
                <p className="font-bold uppercase text-neutral-900">Trụ sở &amp; Flagship Store</p>
                <p className="mt-0.5 text-neutral-600">17 Bắc Hải, Phường 15, Quận 10, TP. Hồ Chí Minh</p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-4 border border-neutral-200 bg-neutral-50/60">
              <Phone size={18} className="text-black shrink-0 mt-0.5" />
              <div>
                <p className="font-bold uppercase text-neutral-900">Hotline hỗ trợ</p>
                <p className="mt-0.5 text-neutral-600">1900 633 459 (Miễn phí tư vấn đặt hàng)</p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-4 border border-neutral-200 bg-neutral-50/60">
              <Mail size={18} className="text-black shrink-0 mt-0.5" />
              <div>
                <p className="font-bold uppercase text-neutral-900">Email chăm sóc khách hàng</p>
                <p className="mt-0.5 text-neutral-600">contact@seeme.vn</p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-4 border border-neutral-200 bg-neutral-50/60">
              <Clock size={18} className="text-black shrink-0 mt-0.5" />
              <div>
                <p className="font-bold uppercase text-neutral-900">Giờ hoạt động</p>
                <p className="mt-0.5 text-neutral-600">09:00 – 22:00 tất cả các ngày trong tuần</p>
              </div>
            </div>

            {/* Kênh mạng xã hội: Facebook & TikTok */}
            <div className="p-4 border border-neutral-200 bg-neutral-50/60 space-y-3">
              <p className="font-bold uppercase text-neutral-900">Kết nối mạng xã hội</p>
              <div className="flex flex-wrap gap-2.5">
                <a
                  href="https://www.facebook.com/seeme.vietnam"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-black text-white hover:bg-neutral-800 text-xs font-bold uppercase tracking-wider transition-colors"
                >
                  <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                    <path d="M9 8H6v4h3v12h5V12h3.642L18 8h-4V6.333C14 5.374 14.5 5 15.6 5H18V0h-3.808C10.597 0 9 1.583 9 4.615V8z" />
                  </svg>
                  Facebook
                </a>
                <a
                  href="https://www.tiktok.com/@seeme.vietnam"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 border border-black bg-white text-black hover:bg-black hover:text-white text-xs font-bold uppercase tracking-wider transition-colors"
                >
                  <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
                  </svg>
                  TikTok
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Form */}
        <div className="lg:col-span-7 border border-neutral-200 p-6 sm:p-8">
          <h2 className="text-sm font-black uppercase tracking-wider text-neutral-900 mb-5">
            Gửi tin nhắn cho chúng tôi
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-neutral-700 mb-1.5">Họ và tên *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nguyễn Văn A"
                  className="w-full px-3.5 py-2.5 text-xs border border-neutral-300 bg-neutral-50 focus:bg-white focus:border-black focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-neutral-700 mb-1.5">Email *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="email@example.com"
                  className="w-full px-3.5 py-2.5 text-xs border border-neutral-300 bg-neutral-50 focus:bg-white focus:border-black focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-neutral-700 mb-1.5">Nội dung *</label>
              <textarea
                rows={5}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Nhập câu hỏi, mã đơn hàng hoặc góp ý của bạn..."
                className="w-full px-3.5 py-2.5 text-xs border border-neutral-300 bg-neutral-50 focus:bg-white focus:border-black focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-3 bg-black text-white hover:bg-neutral-800 disabled:opacity-60 text-xs font-black uppercase tracking-widest inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Send size={14} /> {submitting ? 'Đang gửi...' : 'Gửi Tin Nhắn'}
            </button>
          </form>
        </div>
      </div>

      {/* Bản đồ Google Maps cửa hàng */}
      <div id="store-map" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        <div className="border border-neutral-200">
          <div className="px-5 py-4 bg-neutral-50 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black uppercase tracking-wider text-neutral-900 flex items-center gap-2">
                <MapPin size={16} /> Bản đồ chỉ đường cửa hàng SEEME®
              </h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                17 Bắc Hải, Phường 15, Quận 10, TP. Hồ Chí Minh
              </p>
            </div>
            <a
              href="https://maps.google.com/?q=17+Bac+Hai,+Phuong+15,+Quan+10,+Ho+Chi+Minh"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-black text-xs font-bold uppercase tracking-wider text-black hover:bg-black hover:text-white transition-colors"
            >
              Mở Google Maps <ExternalLink size={13} />
            </a>
          </div>
          <div className="w-full h-[360px] sm:h-[420px] bg-neutral-100">
            <iframe
              title="Bản đồ chỉ đường SEEME Flagship Store"
              src="https://maps.google.com/maps?q=17+Bac+Hai,+Phuong+15,+Quan+10,+Ho+Chi+Minh&t=&z=16&ie=UTF8&iwloc=&output=embed"
              className="w-full h-full border-0"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
          </div>
        </div>
      </div>
    </div>
  );
}
