import { ProductSummary } from '@/features/shop/types/product.types';

export const VISUAL_SEARCH_STORAGE_KEY = 'seeme_visual_search_state';

export interface VisualSearchState {
  mode: 'image' | 'hybrid';
  keyword?: string;
  previewDataUrl?: string | null;
  results: ProductSummary[];
  totalElements: number;
}
