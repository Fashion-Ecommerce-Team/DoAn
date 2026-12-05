'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { productApi } from '@/features/shop/services/product.api';
import { Category } from '@/features/shop/types/product.types';

const CATEGORY_IMAGES: Record<string, string> = {
  'ao-thun-polo': 'https://images.unsplash.com/photo-1521572267360-ee0c2909d518?auto=format&fit=crop&w=800&q=80',
  'ao-khoac-hoodie': 'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?auto=format&fit=crop&w=800&q=80',
  'ao-so-mi': 'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=800&q=80',
  'quan-jeans-kaki': 'https://images.unsplash.com/photo-1624378439575-d8705ad7ae80?auto=format&fit=crop&w=800&q=80',
  'quan-short-the-thao': 'https://images.unsplash.com/photo-1591195853828-11db59a44f6b?auto=format&fit=crop&w=800&q=80',
  'giay-sneaker-the-thao': 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80',
  'giay-tay-cao-got': 'https://images.unsplash.com/photo-1543163521-1bf539c55dd2?auto=format&fit=crop&w=800&q=80',
  'dep-sandal': 'https://images.unsplash.com/photo-1603487742131-4160ec999306?auto=format&fit=crop&w=800&q=80',
  'tui-xach-vi': 'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=800&q=80',
  'phu-kien-thoi-trang': 'https://images.unsplash.com/photo-1523293182086-7651a899d37f?auto=format&fit=crop&w=800&q=80',
  'dong-ho': 'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=800&q=80',
  'kinh-mat': 'https://images.unsplash.com/photo-1511499767150-a48a237f0083?auto=format&fit=crop&w=800&q=80',
  'trang-suc': 'https://images.unsplash.com/photo-1515562141207-7a88fb7ce338?auto=format&fit=crop&w=800&q=80',
  'vay-dam': 'https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=800&q=80',
};

const DEFAULT_IMG = 'https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?auto=format&fit=crop&w=800&q=80';

function isImageUrl(value?: string | null): value is string {
  if (!value) return false;
  return /^(https?:\/\/|\/|data:image\/)/i.test(value.trim());
}

function getFallbackCategoryImage(slug?: string): string {
  return (slug && CATEGORY_IMAGES[slug]) || DEFAULT_IMG;
}

function resolveCategoryImage(cat: Category): string {
  if (isImageUrl(cat.icon)) return cat.icon.trim();
  if (isImageUrl(cat.imageUrl)) return cat.imageUrl.trim();
  return getFallbackCategoryImage(cat.slug);
}

export default function CategoryShowcase() {
  const [categories, setCategories] = useState<Category[]>([]);

  useEffect(() => {
    let active = true;
    productApi
      .getFeaturedCategories(6)
      .then((list) => {
        if (!active || !list || list.length === 0) return;
        setCategories(list.slice(0, 6));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (categories.length === 0) return null;

  return (
    <section className="py-16 bg-neutral-50 border-y border-neutral-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 pb-4 border-b border-neutral-300">
          <div>
            <span className="text-[11px] font-sans font-semibold tracking-widest uppercase text-neutral-500 block mb-1">
              DANH MỤC SẢN PHẨM
            </span>
            <h2 className="text-2xl sm:text-3xl font-black font-sans uppercase tracking-tight text-neutral-900">
              DANH MỤC NỔI BẬT
            </h2>
          </div>
          <Link
            href="/products"
            className="mt-3 sm:mt-0 text-xs font-bold uppercase tracking-widest text-neutral-900 hover:text-neutral-500 flex items-center gap-1 group"
          >
            XEM TẤT CẢ SẢN PHẨM
            <ArrowUpRight size={15} className="group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
          {categories.map((cat) => {
            const fallbackImg = getFallbackCategoryImage(cat.slug);
            const img = resolveCategoryImage(cat);
            return (
              <Link
                key={cat.id}
                href={`/products?category=${cat.slug}`}
                className="group relative h-64 sm:h-72 overflow-hidden rounded-xs bg-neutral-900"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img}
                  alt={cat.name}
                  onError={(e) => {
                    if (e.currentTarget.src !== fallbackImg) {
                      e.currentTarget.src = fallbackImg;
                    }
                  }}
                  className="w-full h-full object-cover object-center filter brightness-[0.75] group-hover:brightness-[0.6] group-hover:scale-105 transition-all duration-500"
                />

                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

                <div className="absolute inset-0 p-6 flex flex-col justify-between z-10">
                  <div className="flex justify-end">
                    <div className="w-8 h-8 rounded-full bg-white/20 backdrop-blur-xs text-white flex items-center justify-center group-hover:bg-white group-hover:text-black transition-all">
                      <ArrowUpRight size={16} />
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white group-hover:translate-x-1 transition-transform">
                      {cat.name}
                    </h3>
                    <span className="text-xs text-neutral-300 font-medium uppercase tracking-wider inline-block mt-1">
                      KHÁM PHÁ NGAY &rarr;
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
