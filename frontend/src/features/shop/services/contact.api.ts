import apiClient from '@/config/axios';

export interface SubmitContactPayload {
  fullName: string;
  email: string;
  message: string;
}

export interface SubmitContactResponse {
  id: number;
  fullName: string;
  email: string;
  message: string;
  status: string;
  createdAt: string;
  emailSent?: boolean;
}

export const contactApi = {
  submitContact: async (
    payload: SubmitContactPayload
  ): Promise<{ message: string; data: SubmitContactResponse }> => {
    const res = await apiClient.post<{
      message: string;
      data: SubmitContactResponse;
    }>('/contacts', payload);
    return {
      message:
        res.data.message ||
        'Đã gửi tin nhắn thành công! Đội ngũ CSKH SEEME sẽ phản hồi sớm nhất.',
      data: res.data.data,
    };
  },
};
