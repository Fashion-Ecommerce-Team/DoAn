export type BannerPosition = 'HERO' | 'SIDEBAR' | 'FOOTER';
export type BannerStatus = 'ACTIVE' | 'INACTIVE';

export interface BannerResponse {
  id: number;
  title: string;
  subtitle?: string | null;
  imageUrl: string;
  cloudinaryPublicId?: string | null;
  linkUrl?: string | null;
  position: BannerPosition | string;
  displayOrder?: number;
  status: BannerStatus | string;
  createdAt?: string;
  updatedAt?: string;
}

export interface BannerRequest {
  title: string;
  subtitle?: string;
  imageUrl: string;
  cloudinaryPublicId?: string;
  linkUrl?: string;
  position?: BannerPosition | string;
  displayOrder?: number;
  status?: BannerStatus | string;
}
