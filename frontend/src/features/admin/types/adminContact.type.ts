export type ContactStatus = 'NEW' | 'READ' | 'REPLIED' | 'CLOSED';

export interface ContactMessageResponse {
  id: number;
  userId?: number | null;
  fullName: string;
  email: string;
  message: string;
  status: ContactStatus | string;
  adminReply?: string | null;
  repliedById?: number | null;
  repliedByName?: string | null;
  repliedAt?: string | null;
  createdAt: string;
  updatedAt?: string | null;
  emailSent?: boolean;
}

export interface ContactStatsResponse {
  total: number;
  newCount: number;
  readCount: number;
  repliedCount: number;
  closedCount: number;
}
