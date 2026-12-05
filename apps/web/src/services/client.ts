export const API_BASE =
  typeof window === 'undefined'
    ? process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'
    : process.env.NEXT_PUBLIC_API_URL ?? '';

let inMemoryCsrfToken: string | null = null;
let inMemoryAdminCsrfToken: string | null = null;

export function isAdminApiPath(path: string): boolean {
  const clean = path.split('?')[0];
  return (
    clean === '/admin' ||
    clean.startsWith('/admin/') ||
    clean === '/api/v1/admin' ||
    clean.startsWith('/api/v1/admin/')
  );
}

export function setInMemoryCsrfToken(
  token: string | null,
  scope: 'customer' | 'admin' = 'customer'
) {
  if (scope === 'admin') {
    inMemoryAdminCsrfToken = token;
  } else {
    inMemoryCsrfToken = token;
  }
}

export function getCsrfToken(scope: 'customer' | 'admin' = 'customer'): string | null {
  const cookieName = scope === 'admin' ? 'talknex_admin_csrf' : 'talknex_csrf';
  if (typeof document !== 'undefined') {
    const cookies = document.cookie ? document.cookie.split('; ') : [];
    for (const entry of cookies) {
      const idx = entry.indexOf('=');
      if (idx > 0) {
        const key = entry.slice(0, idx).trim();
        if (key === cookieName) {
          const val = decodeURIComponent(entry.slice(idx + 1));
          if (val) return val;
        }
      }
    }
  }
  return scope === 'admin' ? inMemoryAdminCsrfToken : inMemoryCsrfToken;
}

export class ApiRequestError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.details = details;
  }
}

function buildUrl(path: string): string {
  const normalized = path.startsWith('/api/v1') ? path : `/api/v1${path.startsWith('/') ? path : `/${path}`}`;
  return `${API_BASE}${normalized}`;
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit & { skipAuthRefresh?: boolean } = {}
): Promise<T> {
  const { skipAuthRefresh, headers: customHeaders, body, method = 'GET', ...rest } = options;
  const upperMethod = method.toUpperCase();
  const isMutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(upperMethod);
  const scope: 'admin' | 'customer' = isAdminApiPath(path) ? 'admin' : 'customer';

  const headers = new Headers(customHeaders);
  if (!(body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (isMutating) {
    const csrf = getCsrfToken(scope);
    if (csrf && !headers.has('X-CSRF-Token')) {
      headers.set('X-CSRF-Token', csrf);
    }
  }

  const res = await fetch(buildUrl(path), {
    ...rest,
    method: upperMethod,
    headers,
    body,
    credentials: 'include'
  });

  if (
    res.status === 401 &&
    !skipAuthRefresh &&
    !path.includes('/auth/login') &&
    !path.includes('/auth/register') &&
    !path.includes('/auth/refresh')
  ) {
    const refreshEndpoint = scope === 'admin' ? '/admin/auth/refresh' : '/auth/refresh';
    try {
      const refreshRes = await fetch(buildUrl(refreshEndpoint), {
        method: 'POST',
        credentials: 'include'
      });
      if (refreshRes.ok) {
        const refreshJson = await refreshRes.json().catch(() => null);
        const refreshedCsrf = refreshJson?.data?.csrfToken || refreshJson?.csrfToken;
        if (refreshedCsrf) setInMemoryCsrfToken(refreshedCsrf, scope);

        const retryHeaders = new Headers(headers);
        if (isMutating) {
          const latestCsrf = getCsrfToken(scope);
          if (latestCsrf) retryHeaders.set('X-CSRF-Token', latestCsrf);
        }

        const retryRes = await fetch(buildUrl(path), {
          ...rest,
          method: upperMethod,
          headers: retryHeaders,
          body,
          credentials: 'include'
        });

        if (retryRes.ok) {
          const retryPayload = await retryRes.json().catch(() => null);
          if (retryPayload && typeof retryPayload === 'object' && 'data' in retryPayload) {
            return retryPayload.data as T;
          }
          return retryPayload as T;
        }
      }
    } catch {
      // Fall through to error handling
    }
  }

  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const msg =
      (Array.isArray(payload?.message) ? payload.message.join(', ') : payload?.message) ||
      payload?.error ||
      `Request failed (${res.status})`;
    throw new ApiRequestError(msg, res.status, payload);
  }

  if (payload && typeof payload === 'object' && 'data' in payload) {
    return payload.data as T;
  }
  return payload as T;
}
