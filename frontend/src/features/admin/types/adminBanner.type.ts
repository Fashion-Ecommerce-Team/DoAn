export type BannerPosition = 'HERO' | 'SIDEBAR' | 'FOOTER';

export interface BannerResponse {
  id: number;
  title: string;
  subtitle?: string;
  imageUrl: string;
  cloudinaryPublicId?: string;
  linkUrl?: string;
  position: BannerPosition | string;
  displayOrder?: number;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface BannerRequest {
  title: string;
  subtitle?: string;
  imageUrl: string;
  cloudinaryPublicId?: string;
  linkUrl?: string;
  position?: BannerPosition | string;
  displayOrder?: number;
  status?: string;
}
