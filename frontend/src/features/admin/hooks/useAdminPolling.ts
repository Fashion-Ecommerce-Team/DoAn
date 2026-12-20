import { useEffect, useRef } from 'react';

/**
 * Hook polling nền im lặng cho trang quản trị.
 * Tự tạm dừng khi tab ẩn, tránh gọi chồng chéo và làm mới ngay khi quay lại tab.
 */
export function useAdminPolling(
  callback: () => Promise<void> | void,
  intervalMs: number,
  enabled: boolean = true
) {
  const callbackRef = useRef(callback);
  const inFlightRef = useRef(false);

  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled || intervalMs <= 0) return;

    const tick = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      try {
        await callbackRef.current();
      } finally {
        inFlightRef.current = false;
      }
    };

    const timer = window.setInterval(() => {
      void tick();
    }, intervalMs);

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        void tick();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [intervalMs, enabled]);
}
