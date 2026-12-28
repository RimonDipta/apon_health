import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { publicEnv } from '@/config/env';

export const apiClient = axios.create({
  baseURL: publicEnv.apiUrl,
  withCredentials: true,
  timeout: 45_000,
  headers: {
    'Content-Type': 'application/json',
  },
});

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const prefix = `${name}=`;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

let inMemoryCsrfToken: string | null = null;
let csrfPromise: Promise<string | null> | null = null;

async function ensureCsrfToken(): Promise<string | null> {
  const cookieToken = readCookie('apon_csrf_token');
  if (cookieToken) {
    inMemoryCsrfToken = cookieToken;
    return cookieToken;
  }
  if (inMemoryCsrfToken) {
    return inMemoryCsrfToken;
  }
  if (!csrfPromise) {
    csrfPromise = axios
      .get<{ success: boolean; data?: { csrfToken?: string } }>(
        `${publicEnv.apiUrl}/auth/csrf`,
        { withCredentials: true, timeout: 15_000 },
      )
      .then((res) => {
        const token = res.data?.data?.csrfToken ?? null;
        inMemoryCsrfToken = token;
        return token;
      })
      .catch(() => null)
      .finally(() => {
        csrfPromise = null;
      });
  }
  return csrfPromise;
}

apiClient.interceptors.request.use(async (config) => {
  const method = config.method?.toUpperCase() ?? 'GET';
  const url = config.url ?? '';
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && !url.includes('/auth/login')) {
    const csrfToken = await ensureCsrfToken();
    if (csrfToken) {
      config.headers.set('X-CSRF-Token', csrfToken);
    }
  }
  return config;
});

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
  _csrfRetry?: boolean;
}

let refreshPromise: Promise<void> | null = null;

apiClient.interceptors.response.use(
  (response) => {
    const url = response.config?.url ?? '';
    const maybeToken = (response.data as { data?: { csrfToken?: string } } | undefined)
      ?.data?.csrfToken;
    if (maybeToken) {
      inMemoryCsrfToken = maybeToken;
    } else if (url.includes('/auth/logout') || url.includes('/auth/revoke-sessions')) {
      inMemoryCsrfToken = null;
    }
    return response;
  },
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;
    const status = error.response?.status;
    const errorCode = (
      error.response?.data as { error?: { code?: string } } | undefined
    )?.error?.code;
    const url = originalRequest?.url ?? '';

    if (
      status === 403 &&
      errorCode === 'CSRF_INVALID' &&
      originalRequest &&
      !originalRequest._csrfRetry
    ) {
      originalRequest._csrfRetry = true;
      inMemoryCsrfToken = null;
      const freshToken = await ensureCsrfToken();
      if (freshToken) {
        originalRequest.headers.set('X-CSRF-Token', freshToken);
        return apiClient(originalRequest);
      }
    }

    const isAuthEndpoint =
      url.includes('/auth/login') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/logout');

    if (
      status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !isAuthEndpoint
    ) {
      originalRequest._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = apiClient
            .post('/auth/refresh')
            .then(() => undefined)
            .finally(() => {
              refreshPromise = null;
            });
        }
        await refreshPromise;
        return apiClient(originalRequest);
      } catch {
        if (
          typeof window !== 'undefined' &&
          !window.location.pathname.startsWith('/login')
        ) {
          window.dispatchEvent(new CustomEvent('apon:session-expired'));
        }
      }
    }

    return Promise.reject(error);
  },
);
