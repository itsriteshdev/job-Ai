import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import type { ApiErrorPayload, ApiSuccess, AuthSessionPayload } from '@/types/api';
import { getCookie } from '@/lib/utils';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') || 'http://localhost:4000/api/v1';

// Access token lives strictly in memory — never in localStorage or sessionStorage.
let inMemoryAccessToken: string | null = null;
let inMemoryCsrfToken: string | null = null;
let onSessionExpiredCallback: (() => void) | null = null;

export function setAuthTokens(accessToken: string | null, csrfToken?: string | null): void {
  inMemoryAccessToken = accessToken;
  if (csrfToken !== undefined) {
    inMemoryCsrfToken = csrfToken;
  }
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function getCsrfToken(): string | null {
  return inMemoryCsrfToken ?? getCookie('jp_csrf_token');
}

export function setOnSessionExpired(callback: (() => void) | null): void {
  onSessionExpiredCallback = callback;
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (inMemoryAccessToken) {
    config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }

  const csrf = getCsrfToken();
  if (csrf && config.method && !['get', 'head', 'options'].includes(config.method.toLowerCase())) {
    config.headers['X-CSRF-Token'] = csrf;
  }

  return config;
});

let refreshPromise: Promise<AuthSessionPayload | null> | null = null;

export async function requestTokenRefresh(): Promise<AuthSessionPayload | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      let csrf = getCsrfToken();
      if (!csrf) {
        try {
          const csrfRes = await axios.get<ApiSuccess<{ csrfToken: string }>>(
            `${API_BASE_URL}/auth/csrf`,
            { withCredentials: true }
          );
          csrf = csrfRes.data.data.csrfToken;
          inMemoryCsrfToken = csrf;
        } catch {
          return null;
        }
      }

      const response = await axios.post<ApiSuccess<AuthSessionPayload>>(
        `${API_BASE_URL}/auth/refresh`,
        {},
        {
          withCredentials: true,
          headers: csrf ? { 'X-CSRF-Token': csrf } : undefined,
        }
      );

      const session = response.data.data;
      setAuthTokens(session.accessToken, session.csrfToken);
      return session;
    } catch {
      setAuthTokens(null, null);
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorPayload>) => {
    const originalRequest = error.config as
      | (InternalAxiosRequestConfig & { _retry?: boolean })
      | undefined;

    const status = error.response?.status;
    const url = originalRequest?.url ?? '';
    const isAuthEndpoint =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/logout');

    if (status === 401 && originalRequest && !originalRequest._retry && !isAuthEndpoint) {
      originalRequest._retry = true;
      const refreshed = await requestTokenRefresh();

      if (refreshed) {
        originalRequest.headers.Authorization = `Bearer ${refreshed.accessToken}`;
        return apiClient(originalRequest);
      }

      onSessionExpiredCallback?.();
    }

    return Promise.reject(error);
  }
);

export function getApiErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError<ApiErrorPayload>(error)) {
    const apiMessage = error.response?.data?.error?.message;
    if (apiMessage) return apiMessage;
    if (error.message === 'Network Error') {
      return 'Unable to reach the JobPilot AI API server. Please ensure the backend is running.';
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}
