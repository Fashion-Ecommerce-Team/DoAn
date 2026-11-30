
'use client';

import {
  useState,
  useEffect,
  useRef,
  useCallback,
} from 'react';

import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

import {
  chatbotApi,
  getChatToken,
  getChatUserId,
  ChatApiError,
  type ChatSession,
} from '@/features/shop/services/chatbot.api';


// ==========================================
// TYPES
// ==========================================

type Message = {
  role: 'user' | 'assistant';
  content: string;
};


// ==========================================
// DEFAULT MESSAGE
// ==========================================

const WELCOME_MESSAGE: Message = {
  role: 'assistant',
  content:
    'Xin chào! Tôi là trợ lý AI của SEEME. ' +
    'Tôi có thể giúp bạn tìm sản phẩm, ' +
    'tư vấn chính sách và tra cứu đơn hàng.',
};


// ==========================================
// LOCAL STORAGE
// ==========================================

function getSessionStorageKey(): string | null {
  const userId = getChatUserId();

  return userId
    ? `seeme_chat_session_${userId}`
    : null;
}


function saveSessionId(sessionId: number | null) {
  const key = getSessionStorageKey();

  if (!key) return;

  if (sessionId === null) {
    localStorage.removeItem(key);
  } else {
    localStorage.setItem(key, String(sessionId));
  }
}


function getSavedSessionId(): number | null {
  const key = getSessionStorageKey();

  if (!key) return null;

  const value = localStorage.getItem(key);

  if (!value) return null;

  const id = Number(value);

  return Number.isSafeInteger(id) && id > 0
    ? id
    : null;
}


// ==========================================
// CHATBOT COMPONENT
// ==========================================

export default function ChatbotWidget() {

  const [isOpen, setIsOpen] = useState(false);

  const [input, setInput] = useState('');

  const [messages, setMessages] =
    useState<Message[]>([WELCOME_MESSAGE]);

  const [loading, setLoading] = useState(false);

  const [historyLoading, setHistoryLoading] =
    useState(false);

  const [sessionId, setSessionId] =
    useState<number | null>(null);

  const [sessions, setSessions] =
    useState<ChatSession[]>([]);

  const [showHistory, setShowHistory] =
    useState(false);

  const [isLoggedIn, setIsLoggedIn] =
    useState(false);

  const [sessionStatus, setSessionStatus] =
    useState('ACTIVE');

  const [error, setError] = useState('');

  const [authToken, setAuthToken] =
    useState<string | null>(null);

  const messagesEndRef =
    useRef<HTMLDivElement | null>(null);

  const authVersionRef = useRef(0);

  const busyRef = useRef(false);

  const historyVersionRef = useRef(0);

  const currentTokenRef =
    useRef<string | null>(null);


  // ========================================
  // KIỂM TRA ĐĂNG NHẬP
  // ========================================

  const checkAuth = useCallback(() => {

    const token = getChatToken();

    if (token !== currentTokenRef.current) {

      currentTokenRef.current = token;

      authVersionRef.current += 1;

      historyVersionRef.current += 1;

      busyRef.current = false;

      setAuthToken(token);

      setSessionId(null);

      setSessions([]);

      setMessages([WELCOME_MESSAGE]);

      setSessionStatus('ACTIVE');

      setShowHistory(false);

      setLoading(false);

      setHistoryLoading(false);

      setInput('');

      setError('');
    }

    setIsLoggedIn(Boolean(token));

  }, []);


  useEffect(() => {

    checkAuth();

    window.addEventListener('storage', checkAuth);

    window.addEventListener('focus', checkAuth);

    // Phát hiện đăng nhập hoặc đăng xuất
    // trong cùng một tab
    const interval = window.setInterval(
      checkAuth,
      500
    );

    return () => {
      window.removeEventListener(
        'storage',
        checkAuth
      );

      window.removeEventListener(
        'focus',
        checkAuth
      );

      window.clearInterval(interval);
    };

  }, [checkAuth]);


  // ========================================
  // LẤY DANH SÁCH HỘI THOẠI
  // ========================================

  const loadSessions = useCallback(async () => {

    const token = getChatToken();

    if (!token) return [];

    const version = authVersionRef.current;

    const data = await chatbotApi.getSessions();

    if (
      version !== authVersionRef.current ||
      token !== getChatToken()
    ) {
      return [];
    }

    setSessions(data);

    return data;

  }, []);


  // ========================================
  // KHÔI PHỤC LỊCH SỬ KHI F5
  // ========================================

  useEffect(() => {

    if (!authToken) return;

    let cancelled = false;

    const version = authVersionRef.current;

    const historyVersion =
      ++historyVersionRef.current;

    const isCurrent = () =>
      !cancelled &&
      version === authVersionRef.current &&
      historyVersion === historyVersionRef.current &&
      authToken === getChatToken();

    const restoreHistory = async () => {

      setHistoryLoading(true);

      try {

        const sessionList =
          await chatbotApi.getSessions();

        if (!isCurrent()) return;

        setSessions(sessionList);

        const savedId = getSavedSessionId();

        if (!savedId) return;

        const savedSession = sessionList.find(
          (item) => item.id === savedId
        );

        if (!savedSession) {
          saveSessionId(null);
          return;
        }

        const history =
          await chatbotApi.getMessages(savedId);

        if (!isCurrent()) return;

        setSessionId(savedId);

        setSessionStatus(savedSession.status);

        setMessages([
          WELCOME_MESSAGE,
          ...history
            .filter(
              (item) =>
                item.role === 'user' ||
                item.role === 'assistant'
            )
            .map((item): Message => ({
              role: item.role,
              content: item.content,
            })),
        ]);

      } catch (err) {

        if (!isCurrent()) return;

        console.error(
          'Restore chat history error:',
          err
        );

        setError(
          'Không thể khôi phục lịch sử hội thoại.'
        );

      } finally {

        if (isCurrent()) {
          setHistoryLoading(false);
        }
      }
    };

    void restoreHistory();

    return () => {
      cancelled = true;
    };

  }, [authToken]);


  // ========================================
  // TỰ ĐỘNG CUỘN XUỐNG TIN NHẮN MỚI
  // ========================================

  useEffect(() => {

    if (isOpen && !showHistory) {
      messagesEndRef.current?.scrollIntoView({
        behavior: 'smooth',
      });
    }

  }, [messages, loading, isOpen, showHistory]);


  // ========================================
  // MỞ DANH SÁCH LỊCH SỬ
  // ========================================

  const toggleHistory = async () => {

    if (busyRef.current || historyLoading) {
      return;
    }

    if (showHistory) {
      setShowHistory(false);
      return;
    }

    if (!getChatToken()) {
      setError(
        'Vui lòng đăng nhập để xem lịch sử.'
      );
      return;
    }

    const version = authVersionRef.current;
    const token = getChatToken();

    setShowHistory(true);

    setHistoryLoading(true);

    setError('');

    try {

      await loadSessions();

    } catch (err) {

      if (
        version !== authVersionRef.current ||
        token !== getChatToken()
      ) return;

      console.error(err);

      setError(
        'Không thể tải danh sách hội thoại.'
      );

    } finally {

      if (
        version === authVersionRef.current &&
        token === getChatToken()
      ) {
        setHistoryLoading(false);
      }
    }
  };


  // ========================================
  // MỞ MỘT PHIÊN HỘI THOẠI
  // ========================================

  const openSession = async (
    session: ChatSession
  ) => {

    if (busyRef.current || historyLoading) {
      return;
    }

    const version = authVersionRef.current;

    const token = getChatToken();

    const historyVersion =
      ++historyVersionRef.current;

    const isCurrent = () =>
      version === authVersionRef.current &&
      historyVersion === historyVersionRef.current &&
      token === getChatToken();

    setHistoryLoading(true);

    setError('');

    try {

      const history =
        await chatbotApi.getMessages(session.id);

      if (!isCurrent()) return;

      setSessionId(session.id);

      setSessionStatus(session.status);

      saveSessionId(session.id);

      setMessages([
        WELCOME_MESSAGE,
        ...history
          .filter(
            (item) =>
              item.role === 'user' ||
              item.role === 'assistant'
          )
          .map((item): Message => ({
            role: item.role,
            content: item.content,
          })),
      ]);

      setInput('');

      setShowHistory(false);

    } catch (err) {

      if (!isCurrent()) return;

      console.error(err);

      setError(
        'Không thể tải nội dung hội thoại.'
      );

    } finally {

      if (isCurrent()) {
        setHistoryLoading(false);
      }
    }
  };


  // ========================================
  // TẠO CUỘC TRÒ CHUYỆN MỚI
  // ========================================

  const newConversation = () => {

    if (busyRef.current || historyLoading) {
      return;
    }

    historyVersionRef.current += 1;

    setSessionId(null);

    setSessionStatus('ACTIVE');

    setMessages([WELCOME_MESSAGE]);

    setInput('');

    setShowHistory(false);

    setError('');

    saveSessionId(null);

    // FastAPI sẽ tự tạo phiên mới
    // khi người dùng gửi câu hỏi đầu tiên.
  };


  // ========================================
  // KẾT THÚC PHIÊN HỘI THOẠI
  // ========================================

  const endConversation = async () => {

    if (
      sessionId === null ||
      busyRef.current ||
      historyLoading ||
      sessionStatus === 'ENDED'
    ) {
      return;
    }

    const confirmed = window.confirm(
      'Bạn có muốn kết thúc cuộc hội thoại này không?'
    );

    if (!confirmed) return;

    const version = authVersionRef.current;

    const token = getChatToken();

    busyRef.current = true;

    setHistoryLoading(true);

    setError('');

    try {

      const updated =
        await chatbotApi.endSession(sessionId);

      if (
        version !== authVersionRef.current ||
        token !== getChatToken()
      ) return;

      setSessionStatus(updated.status);

      setSessions((prev) =>
        prev.map((item) =>
          item.id === updated.id
            ? updated
            : item
        )
      );

    } catch (err) {

      if (
        version !== authVersionRef.current ||
        token !== getChatToken()
      ) return;

      console.error(err);

      setError(
        'Không thể kết thúc cuộc hội thoại.'
      );

    } finally {

      if (
        version === authVersionRef.current &&
        token === getChatToken()
      ) {
        busyRef.current = false;
        setHistoryLoading(false);
      }
    }
  };


  // ========================================
  // GỬI TIN NHẮN
  // ========================================

  const sendMessage = async () => {

    const message = input.trim();

    if (
      !message ||
      busyRef.current ||
      historyLoading ||
      sessionStatus === 'ENDED'
    ) {
      return;
    }

    const token = getChatToken();

    // Ngăn sử dụng phiên của tài khoản cũ
    if (token !== currentTokenRef.current) {
      checkAuth();
      return;
    }

    const version = authVersionRef.current;

    const isCurrent = () =>
      version === authVersionRef.current &&
      token === getChatToken();

    const previousMessages = messages;

    busyRef.current = true;

    setMessages((prev) => [
      ...prev,
      {
        role: 'user',
        content: message,
      },
    ]);

    setInput('');

    setLoading(true);

    setError('');

    try {

      const data = await chatbotApi.sendMessage(
        message,
        token ? sessionId : null
      );

      if (!isCurrent()) return;

      if (!data.success) {
        throw new Error(
          data.message || 'Chatbot gặp lỗi.'
        );
      }

      // Lưu session_id do FastAPI trả về
      if (token && data.session_id != null) {

        setSessionId(data.session_id);

        setSessionStatus('ACTIVE');

        saveSessionId(data.session_id);
      }

      // Hiển thị câu trả lời
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content:
            data.reply ??
            'Không nhận được nội dung trả lời.',
        },
      ]);

      // Cập nhật danh sách hội thoại
      if (token) {

        void loadSessions().catch((err) => {
          console.error(
            'Load sessions error:',
            err
          );
        });
      }

    } catch (err) {

      if (!isCurrent()) return;

      console.error('Chatbot error:', err);

      // Khôi phục câu hỏi để người dùng thử lại
      setMessages(previousMessages);

      setInput(message);

      if (err instanceof ChatApiError) {

        if (err.status === 401 ||
            err.status === 403) {

          setError(
            'Phiên đăng nhập không hợp lệ. ' +
            'Vui lòng đăng nhập lại.'
          );

        } else if (err.status === 409) {

          setSessionStatus('ENDED');

          setError(
            'Cuộc hội thoại đã kết thúc. ' +
            'Vui lòng tạo cuộc trò chuyện mới.'
          );

        } else if (err.status === 404) {

          setSessionId(null);

          setMessages([WELCOME_MESSAGE]);

          saveSessionId(null);

          setError(
            'Không tìm thấy phiên hội thoại. ' +
            'Bạn có thể gửi lại câu hỏi để tạo phiên mới.'
          );

        } else {

          setError(err.message);
        }

      } else {

        setError(
          'Không thể kết nối chatbot. ' +
          'Vui lòng kiểm tra FastAPI hoặc thử lại.'
        );
      }

    } finally {

      if (isCurrent()) {
        busyRef.current = false;
        setLoading(false);
      }
    }
  };


  // ========================================
  // THÔNG TIN PHIÊN HIỆN TẠI
  // ========================================

  const currentSession = sessions.find(
    (item) => item.id === sessionId
  );

  const isBusy = loading || historyLoading;

  const isEnded = sessionStatus === 'ENDED';


  // ========================================
  // GIAO DIỆN
  // ========================================

  return (
    <div className="fixed bottom-6 right-6 z-[9999]">

      {isOpen && (

        <div className="mb-4 flex h-[min(580px,calc(100dvh-110px))] w-[min(400px,calc(100vw-32px))] flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl">

          {/* HEADER */}

          <div className="flex items-center justify-between bg-black p-4 text-white">

            <div>
              <h3 className="font-bold">
                SEEME AI Assistant
              </h3>

              <p className="text-xs text-gray-300">
                Trợ lý mua sắm thông minh
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Đóng chatbot"
              className="px-2 text-xl"
            >
              ×
            </button>

          </div>


          {/* THANH CÔNG CỤ */}

          <div className="flex gap-2 border-b bg-white p-3">

            <button
              type="button"
              onClick={newConversation}
              disabled={isBusy}
              className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-xs font-medium text-black transition hover:bg-gray-100 disabled:opacity-50"
            >
              + Cuộc trò chuyện mới
            </button>

            {isLoggedIn && (

              <button
                type="button"
                onClick={() => void toggleHistory()}
                disabled={isBusy}
                className="rounded-lg border border-gray-300 px-3 py-2 text-xs font-medium text-black transition hover:bg-gray-100 disabled:opacity-50"
              >
                {showHistory
                  ? 'Quay lại'
                  : 'Lịch sử'}
              </button>

            )}

          </div>


          {/* THÔNG TIN PHIÊN */}

          {!showHistory && isLoggedIn && (

            <div className="flex items-center justify-between gap-2 border-b bg-white px-4 py-2">

              <div className="min-w-0">

                <p className="truncate text-xs font-medium text-gray-700">
                  {currentSession?.title ||
                    'Cuộc trò chuyện mới'}
                </p>

                <p
                  className={`text-[11px] ${
                    isEnded
                      ? 'text-gray-500'
                      : 'text-green-600'
                  }`}
                >
                  {isEnded
                    ? 'Đã kết thúc'
                    : 'Đang hoạt động'}
                </p>

              </div>

              {sessionId !== null && !isEnded && (

                <button
                  type="button"
                  onClick={() =>
                    void endConversation()
                  }
                  disabled={isBusy}
                  className="shrink-0 text-xs text-gray-500 hover:text-red-600 disabled:opacity-50"
                >
                  Kết thúc
                </button>

              )}

            </div>

          )}


          {/* THÔNG BÁO KHÁCH CHƯA ĐĂNG NHẬP */}

          {!isLoggedIn && (

            <div className="border-b bg-gray-100 px-4 py-2 text-center text-xs text-gray-600">
              Đăng nhập để lưu lịch sử và ghi nhớ
              cuộc trò chuyện.
            </div>

          )}


          {/* DANH SÁCH LỊCH SỬ */}

          {showHistory ? (

            <div className="flex-1 overflow-y-auto bg-gray-50 p-3">

              <h4 className="mb-3 text-sm font-semibold text-gray-800">
                Lịch sử hội thoại
              </h4>

              {historyLoading && (

                <p className="py-4 text-center text-sm text-gray-500">
                  Đang tải lịch sử...
                </p>

              )}

              {!historyLoading &&
                sessions.length === 0 && (

                  <p className="py-8 text-center text-sm text-gray-500">
                    Chưa có cuộc hội thoại nào.
                  </p>

                )}

              <div className="space-y-2">

                {sessions.map((session) => (

                  <button
                    key={session.id}
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      void openSession(session)
                    }
                    className={`w-full rounded-xl border p-3 text-left transition hover:border-gray-500 disabled:opacity-50 ${
                      session.id === sessionId
                        ? 'border-black bg-gray-100'
                        : 'border-gray-200 bg-white'
                    }`}
                  >

                    <p className="truncate text-sm font-medium text-gray-800">
                      {session.title ||
                        'Cuộc trò chuyện mới'}
                    </p>

                    <div className="mt-2 flex items-center justify-between gap-2">

                      <span className="text-xs text-gray-500">
                        {session.messageCount ?? 0}
                        {' tin nhắn'}
                      </span>

                      <span
                        className={`text-xs ${
                          session.status === 'ACTIVE'
                            ? 'text-green-600'
                            : 'text-gray-500'
                        }`}
                      >
                        {session.status === 'ACTIVE'
                          ? 'Đang hoạt động'
                          : 'Đã kết thúc'}
                      </span>

                    </div>

                    <p className="mt-1 text-[11px] text-gray-400">
                      {new Date(
                        session.startedAt
                      ).toLocaleString('vi-VN')}
                    </p>

                  </button>

                ))}

              </div>

            </div>

          ) : (

            /* NỘI DUNG HỘI THOẠI */

            <div className="flex-1 space-y-3 overflow-y-auto bg-gray-50 p-4">

              {historyLoading && (

                <p className="text-center text-sm text-gray-500">
                  Đang tải cuộc hội thoại...
                </p>

              )}

              {messages.map((msg, index) => (

                <div
                  key={index}
                  className={`flex ${
                    msg.role === 'user'
                      ? 'justify-end'
                      : 'justify-start'
                  }`}
                >

                  <div
                    className={`min-w-0 max-w-[85%] break-words rounded-xl px-3 py-2 text-sm ${
                      msg.role === 'user'
                        ? 'whitespace-pre-wrap bg-black text-white'
                        : 'border bg-white text-gray-800'
                    }`}
                  >

                    {msg.role === 'assistant' ? (

                      <div className="space-y-2 leading-relaxed">

                        <ReactMarkdown
                          remarkPlugins={[remarkGfm]}
                          components={{

                            p: ({ children }) => (
                              <p className="mb-2 last:mb-0">
                                {children}
                              </p>
                            ),

                            strong: ({ children }) => (
                              <strong className="font-semibold">
                                {children}
                              </strong>
                            ),

                            ul: ({ children }) => (
                              <ul className="list-disc space-y-1 pl-5">
                                {children}
                              </ul>
                            ),

                            ol: ({ children }) => (
                              <ol className="list-decimal space-y-1 pl-5">
                                {children}
                              </ol>
                            ),

                            a: ({
                              href,
                              children,
                            }) => (
                              <a
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-600 underline"
                              >
                                {children}
                              </a>
                            ),

                            table: ({ children }) => (
                              <div className="overflow-x-auto">
                                <table className="w-full border-collapse text-xs">
                                  {children}
                                </table>
                              </div>
                            ),

                            th: ({ children }) => (
                              <th className="border bg-gray-100 p-2 text-left">
                                {children}
                              </th>
                            ),

                            td: ({ children }) => (
                              <td className="border p-2">
                                {children}
                              </td>
                            ),

                            pre: ({ children }) => (
                              <pre className="overflow-x-auto rounded bg-gray-100 p-2">
                                {children}
                              </pre>
                            ),

                            img: ({ alt }) => (
                              <span>{alt || '[Hình ảnh]'}</span>
                            ),

                          }}
                        >
                          {msg.content}
                        </ReactMarkdown>

                      </div>

                    ) : (

                      msg.content

                    )}

                  </div>

                </div>

              ))}


              {/* TRẠNG THÁI ĐANG TRẢ LỜI */}

              {loading && (

                <div className="flex justify-start">

                  <div className="rounded-xl border bg-white px-4 py-3">

                    <div className="mb-2 flex gap-1">

                      <span className="h-2 w-2 animate-bounce rounded-full bg-gray-400" />

                      <span className="h-2 w-2 animate-bounce rounded-full bg-gray-400 [animation-delay:150ms]" />

                      <span className="h-2 w-2 animate-bounce rounded-full bg-gray-400 [animation-delay:300ms]" />

                    </div>

                    <p className="text-xs text-gray-500">
                      SEEME AI đang trả lời...
                    </p>

                  </div>

                </div>

              )}

              <div ref={messagesEndRef} />

            </div>

          )}


          {/* THÔNG BÁO LỖI */}

          {error && (

            <div
              role="alert"
              className="border-t border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600"
            >
              {error}
            </div>

          )}


          {/* Ô NHẬP TIN NHẮN */}

          {!showHistory && (

            isEnded ? (

              <div className="border-t bg-white p-3">

                <p className="mb-2 text-center text-xs text-gray-500">
                  Cuộc hội thoại này đã kết thúc.
                </p>

                <button
                  type="button"
                  onClick={newConversation}
                  disabled={isBusy}
                  className="w-full rounded-lg bg-black px-4 py-2 text-sm text-white disabled:opacity-50"
                >
                  Bắt đầu cuộc trò chuyện mới
                </button>

              </div>

            ) : (

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage();
                }}
                className="flex gap-2 border-t bg-white p-3"
              >

                <input
                  value={input}
                  onChange={(e) =>
                    setInput(e.target.value)
                  }
                  placeholder="Nhập câu hỏi..."
                  maxLength={2000}
                  className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm text-black outline-none focus:border-black"
                  disabled={isBusy}
                />

                <button
                  type="submit"
                  disabled={
                    isBusy || !input.trim()
                  }
                  className="rounded-lg bg-black px-4 py-2 text-sm text-white disabled:opacity-50"
                >
                  Gửi
                </button>

              </form>

            )

          )}

        </div>

      )}


      {/* NÚT MỞ CHATBOT */}

      <div className="flex justify-end">

        <button
          type="button"
          onClick={() => {

            checkAuth();

            setIsOpen((prev) => !prev);

          }}
          className="rounded-full bg-black px-5 py-4 font-semibold text-white shadow-lg"
        >
          {isOpen ? 'Đóng' : 'SEEME AI'}
        </button>

      </div>

    </div>
  );
}
