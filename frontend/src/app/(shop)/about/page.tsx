'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, Sparkles, ShieldCheck, Truck, RefreshCcw } from 'lucide-react';

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-white">
      {/* Hero */}
      <section className="relative bg-neutral-950 text-white py-20 sm:py-28 overflow-hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 space-y-5">
          <h1 className="text-3xl sm:text-5xl font-black uppercase tracking-tight max-w-2xl leading-tight">
            ĐỊNH HÌNH PHONG CÁCH THỜI TRANG ĐƯƠNG ĐẠI
          </h1>
          <p className="text-sm sm:text-base text-neutral-300 max-w-2xl leading-relaxed">
            SEEME® là nền tảng thương mại điện tử thời trang ứng dụng trí tuệ nhân tạo đa phương thức
            (Fashion-CLIP &amp; AI Chatbot RAG), mang đến hơn 10.000 sản phẩm chính hãng từ các thương hiệu hàng đầu
            cùng trải nghiệm tìm kiếm bằng hình ảnh và ngữ nghĩa thông minh.
          </p>
        </div>
      </section>

      {/* Core Values */}
      <section className="py-16 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              icon: Sparkles,
              title: 'Tìm kiếm AI thông minh',
              desc: 'Tải ảnh trang phục hoặc mô tả bằng tiếng Việt để tìm ngay sản phẩm tương đồng nhất.',
            },
            {
              icon: ShieldCheck,
              title: 'Sản phẩm chính hãng',
              desc: 'Hơn 10.000 mẫu trang phục, giày dép, phụ kiện chọn lọc từ hơn 350 thương hiệu.',
            },
            {
              icon: Truck,
              title: 'Giao hàng nhanh toàn quốc',
              desc: 'Đóng gói chỉn chu, theo dõi trạng thái đơn hàng trực tuyến theo thời gian thực.',
            },
            {
              icon: RefreshCcw,
              title: 'Đổi trả linh hoạt 7 ngày',
              desc: 'Hỗ trợ đổi size, đổi mẫu dễ dàng và minh bạch cho mọi đơn hàng.',
            },
          ].map((item) => (
            <div key={item.title} className="p-6 border border-neutral-200 bg-neutral-50/50 space-y-3">
              <div className="w-10 h-10 bg-black text-white flex items-center justify-center">
                <item.icon size={20} />
              </div>
              <h3 className="text-sm font-black uppercase tracking-wider text-neutral-900">{item.title}</h3>
              <p className="text-xs text-neutral-600 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>

        {/* CTA */}
        <div className="mt-14 p-8 sm:p-10 bg-neutral-950 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight">
              Sẵn sàng khám phá bộ sưu tập mới nhất?
            </h2>
            <p className="text-xs text-neutral-400">
              Trải nghiệm mua sắm hiện đại với hàng nghìn sản phẩm thời trang đa dạng phong cách.
            </p>
          </div>
          <Link
            href="/products"
            className="px-6 py-3 bg-white text-black hover:bg-neutral-200 text-xs font-black uppercase tracking-widest inline-flex items-center gap-2 shrink-0"
          >
            Khám phá cửa hàng <ArrowRight size={15} />
          </Link>
        </div>
      </section>
    </div>
  );
}
