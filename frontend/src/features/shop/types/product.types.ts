export interface Category {
  id: number;
  name: string;
  slug?: string;
  description?: string;
  icon?: string | null;
  imageUrl?: string | null;
  status?: string;
}

export interface Brand {
  id: number;
  name: string;
  slug?: string;
  description?: string;
  logoUrl?: string | null;
  status?: string;
}

export interface ProductVariant {
  id: number;
  sku: string;
  size: string;
  color: string;
  price: number;
  stockQuantity: number;
  status: string;
}

export interface ProductImage {
  id: number;
  imageUrl: string;
  isPrimary: boolean;
  displayOrder?: number;
}

export interface ProductSummary {
  id: number;
  name: string;
  slug: string;
  basePrice: number;
  discountPrice?: number | null;
  gender?: string;
  status: string;
  category?: Category | null;
  brand?: Brand | null;
  primaryImageUrl?: string | null;
  secondaryImageUrl?: string | null;
  totalStock: number;
  availableSizes?: string[];
  availableColors?: string[];
  variants?: ProductVariant[];
  similarityScore?: number | null;
  createdAt?: string;
}

export interface ProductDetail extends ProductSummary {
  description?: string;
  images: ProductImage[];
  variants: ProductVariant[];
  updatedAt?: string;
}

export interface ProductFilterParams {
  keyword?: string;
  name?: string;
  categoryId?: number;
  categorySlug?: string;
  brandId?: number;
  brandSlug?: string;
  gender?: string;
  minPrice?: number;
  maxPrice?: number;
  size?: string;
  color?: string;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  page?: number;
  sizePerPage?: number;
}
