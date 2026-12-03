'use client';

import React, { useEffect, useRef, useState } from 'react';
import { authApi } from '@/features/auth/services/auth.api';

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleAccountsId {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      width?: number;
      locale?: string;
    }
  ) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

interface GoogleSignInButtonProps {
  onSuccess: (idToken: string) => void | Promise<void>;
  onError?: (message: string) => void;
  disabled?: boolean;
}

const GSI_SCRIPT_ID = 'google-identity-services-script';
const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

export default function GoogleSignInButton({
  onSuccess,
  onError,
  disabled = false,
}: GoogleSignInButtonProps) {
  const buttonContainerRef = useRef<HTMLDivElement>(null);
  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);
  const [clientId, setClientId] = useState<string>(
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || ''
  );
  const [configLoaded, setConfigLoaded] = useState<boolean>(
    Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID)
  );
  const [sdkReady, setSdkReady] = useState(false);
  const [sdkError, setSdkError] = useState<string | null>(null);

  useEffect(() => {
    onSuccessRef.current = onSuccess;
    onErrorRef.current = onError;
  }, [onSuccess, onError]);

  // Nếu chưa cấu hình NEXT_PUBLIC_GOOGLE_CLIENT_ID ở frontend, tự lấy từ backend (/api/v1/auth/google/config)
  useEffect(() => {
    if (clientId) return;
    let active = true;
    authApi
      .getGoogleConfig()
      .then((cfg) => {
        if (!active) return;
        if (cfg.enabled && cfg.clientId) {
          setClientId(cfg.clientId);
        }
      })
      .catch(() => {
        // Fallback giữ trống nếu backend chưa bật
      })
      .finally(() => {
        if (active) setConfigLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [clientId]);

  // Nạp script Google Identity Services
  useEffect(() => {
    if (!clientId || typeof window === 'undefined') return;

    if (window.google?.accounts?.id) {
      setSdkReady(true);
      return;
    }

    let script = document.getElementById(GSI_SCRIPT_ID) as HTMLScriptElement | null;
    const handleLoad = () => setSdkReady(true);
    const handleError = () => setSdkError('Không thể tải Google Sign-In. Vui lòng kiểm tra kết nối mạng.');

    if (!script) {
      script = document.createElement('script');
      script.id = GSI_SCRIPT_ID;
      script.src = GSI_SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      script.addEventListener('load', handleLoad);
      script.addEventListener('error', handleError);
      document.head.appendChild(script);
    } else {
      script.addEventListener('load', handleLoad);
      script.addEventListener('error', handleError);
    }

    return () => {
      script?.removeEventListener('load', handleLoad);
      script?.removeEventListener('error', handleError);
    };
  }, [clientId]);

  // Khởi tạo và render nút Google Sign-In chính thức
  useEffect(() => {
    if (!sdkReady || !clientId || !buttonContainerRef.current) return;
    const googleId = window.google?.accounts?.id;
    if (!googleId) return;

    const container = buttonContainerRef.current;
    container.innerHTML = '';

    googleId.initialize({
      client_id: clientId,
      callback: (response: GoogleCredentialResponse) => {
        if (response?.credential) {
          onSuccessRef.current(response.credential);
        } else {
          onErrorRef.current?.('Không nhận được mã xác thực từ Google.');
        }
      },
      auto_select: false,
      cancel_on_tap_outside: true,
    });

    const width = Math.min(Math.max(container.offsetWidth || 360, 240), 400);
    googleId.renderButton(container, {
      theme: 'outline',
      size: 'large',
      text: 'continue_with',
      shape: 'rectangular',
      width,
      locale: 'vi',
    });
  }, [sdkReady, clientId]);

  if (!configLoaded) {
    return (
      <div className="w-full h-11 bg-neutral-100 animate-pulse rounded-xs flex items-center justify-center text-xs text-neutral-400">
        Đang tải đăng nhập Google...
      </div>
    );
  }

  if (!clientId) {
    return (
      <button
        type="button"
        disabled
        className="w-full py-2.5 px-4 border border-neutral-200 bg-neutral-50 text-neutral-400 text-xs font-semibold flex items-center justify-center gap-2 rounded-xs cursor-not-allowed"
        title="Cấu hình GOOGLE_CLIENT_ID trong backend/.env hoặc NEXT_PUBLIC_GOOGLE_CLIENT_ID ở frontend"
      >
        <span>Đăng nhập bằng Google (chưa cấu hình GOOGLE_CLIENT_ID)</span>
      </button>
    );
  }

  if (sdkError) {
    return (
      <p className="text-center text-xs text-red-500">{sdkError}</p>
    );
  }

  return (
    <div className={`w-full flex justify-center ${disabled ? 'pointer-events-none opacity-60' : ''}`}>
      <div ref={buttonContainerRef} className="w-full flex justify-center min-h-[44px]" />
    </div>
  );
}
