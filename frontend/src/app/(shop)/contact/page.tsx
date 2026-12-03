'use client';

import React, { useState } from 'react';
import { MapPin, Phone, Mail, Clock, Send } from 'lucide-react';
import { toast } from 'sonner';

export default function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) {
      toast.error('Vui lòng điền đầy đủ thông tin liên hệ!');
      return;
    }
    toast.success('Đã gửi tin nhắn thành công! Đội ngũ CSKH SEEME sẽ phản hồi sớm nhất.');
    setName('');
    setEmail('');
    setMessage('');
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
              className="px-6 py-3 bg-black text-white hover:bg-neutral-800 text-xs font-black uppercase tracking-widest inline-flex items-center gap-2 cursor-pointer"
            >
              <Send size={14} /> Gửi Tin Nhắn
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
