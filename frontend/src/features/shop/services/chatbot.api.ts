
const isNonLocalhost =
  typeof window !== 'undefined' && window.location.hostname !== 'localhost';

const AI_API_URL = (
  process.env.NEXT_PUBLIC_AI_API_URL ||
  (isNonLocalhost ? '' : 'http://localhost:8001')
).replace(/\/+$/, '');

const BACKEND_API_URL = (
  process.env.NEXT_PUBLIC_CHAT_BACKEND_URL ||
  (isNonLocalhost ? '' : 'http://localhost:8080')
).replace(/\/+$/, '');


// ==========================================
// TYPES
// ==========================================

export type ChatRole = 'user' | 'assistant';

export type ChatMessage = {
  id: number;
  sessionId: number;
  role: ChatRole;
  content: string;
  tokensUsed: number;
  createdAt: string;
};

export type ChatSession = {
  id: number;
  userId: number;
  sessionToken: string;
  title: string;
  messageCount: number;
  totalTokens: number;
  status: string;
  startedAt: string;
  endedAt: string | null;
};

export type ChatResponse = {
  success: boolean;
  message: string;
  reply: string;
  session_id: number | null;
};


// ==========================================
// AUTHENTICATION
// ==========================================

export function getChatToken(): string | null {
  if (typeof window === 'undefined') {
    return null;
  }

  return localStorage.getItem('token');
}


export function getChatUserId(): string | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    const token = getChatToken();
    const userStr = localStorage.getItem('user');

    if (!token || !userStr) {
      return null;
    }

    const user = JSON.parse(userStr);

    const id = user.id ?? user.userId;

    return id != null ? String(id) : null;

  } catch {
    return null;
  }
}


// ==========================================
// API ERROR
// ==========================================

export class ChatApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ChatApiError';
    this.status = status;
  }
}


// ==========================================
// REQUEST HELPER
// ==========================================

async function request<T>(
  url: string,
  options: RequestInit = {},
  requireAuth = false
): Promise<T> {

  const token = getChatToken();

  if (requireAuth && !token) {
    throw new ChatApiError(
      'Vui lòng đăng nhập.',
      401
    );
  }

  const headers = new Headers(options.headers);

  headers.set('Content-Type', 'application/json');

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(url, {
    ...options,
    headers,
    cache: 'no-store',
  });

  if (!response.ok) {
    let message = `API trả về lỗi ${response.status}`;

    try {
      const data = await response.json();

      if (typeof data.detail === 'string') {
        message = data.detail;
      } else if (typeof data.message === 'string') {
        message = data.message;
      }

    } catch {
      // Sử dụng thông báo mặc định
    }

    throw new ChatApiError(
      message,
      response.status
    );
  }

  return response.json() as Promise<T>;
}


// ==========================================
// CHATBOT API
// ==========================================

export const chatbotApi = {

  // 1. Gửi câu hỏi tới FastAPI
  sendMessage(
    message: string,
    sessionId: number | null = null
  ): Promise<ChatResponse> {

    return request<ChatResponse>(
      `${AI_API_URL}/api/v1/ai/chat`,
      {
        method: 'POST',
        body: JSON.stringify({
          message,
          session_id: sessionId,
        }),
      }
    );
  },


  // 2. Tạo phiên hội thoại mới
  createSession(
    title = 'Cuộc trò chuyện mới'
  ): Promise<ChatSession> {

    return request<ChatSession>(
      `${BACKEND_API_URL}/api/v1/chat/sessions`,
      {
        method: 'POST',
        body: JSON.stringify({ title }),
      },
      true
    );
  },


  // 3. Lấy danh sách phiên hội thoại
  getSessions(): Promise<ChatSession[]> {

    return request<ChatSession[]>(
      `${BACKEND_API_URL}/api/v1/chat/sessions`,
      {
        method: 'GET',
      },
      true
    );
  },


  // 4. Lấy toàn bộ lịch sử tin nhắn
  getMessages(
    sessionId: number
  ): Promise<ChatMessage[]> {

    return request<ChatMessage[]>(
      `${BACKEND_API_URL}/api/v1/chat/sessions/${sessionId}/messages`,
      {
        method: 'GET',
      },
      true
    );
  },


  // 5. Lấy 20 tin nhắn gần nhất
  getRecentMessages(
    sessionId: number
  ): Promise<ChatMessage[]> {

    return request<ChatMessage[]>(
      `${BACKEND_API_URL}/api/v1/chat/sessions/${sessionId}/messages/recent`,
      {
        method: 'GET',
      },
      true
    );
  },


  // 6. Kết thúc phiên hội thoại
  endSession(
    sessionId: number
  ): Promise<ChatSession> {

    return request<ChatSession>(
      `${BACKEND_API_URL}/api/v1/chat/sessions/${sessionId}/end`,
      {
        method: 'PATCH',
      },
      true
    );
  },
};
