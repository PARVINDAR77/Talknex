'use client';

import type { AuthSessionResponse, LoginDto, RegisterDto } from '@talknex/contracts';
import type { OrganizationModel } from '@talknex/shared';
import { apiFetch, ApiRequestError, setInMemoryCsrfToken } from './client';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role?: string;
  adminRole?: string | null;
  avatar?: string;
  company?: string;
  organizationId?: string | null;
  organization?: OrganizationModel | null;
  createdAt?: string | Date;
}

const AUTH_EVENT_KEY = 'talknex_user_auth_changed';
const ADMIN_AUTH_EVENT_KEY = 'talknex_admin_auth_changed';

let cachedSession: AuthSessionResponse | null = null;
let sessionChecked = false;
let inflightSessionPromise: Promise<AuthSessionResponse | null> | null = null;

export function getUserInitials(name: string): string {
  if (!name || !name.trim()) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) {
    return parts[0].substring(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function toAuthUser(session: AuthSessionResponse | null): AuthUser | null {
  if (!session?.user) return null;
  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    role: String(session.user.role || 'CUSTOMER'),
    adminRole: session.user.adminRole ? String(session.user.adminRole) : null,
    avatar: getUserInitials(session.user.name),
    company: session.organization?.name || undefined,
    organizationId: session.organization?.id || null,
    organization: session.organization || null,
    createdAt: session.user.createdAt
  };
}

function notifyAuthListeners() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(AUTH_EVENT_KEY));
  window.dispatchEvent(new Event(ADMIN_AUTH_EVENT_KEY));
}

export function isAdminRole(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  const r = String(user.role || '').toUpperCase();
  return (r === 'SUPER_ADMIN' || r === 'ADMIN') && Boolean(user.adminRole);
}

export function getCachedSession(): AuthSessionResponse | null {
  return cachedSession;
}

export function getAuthUser(): AuthUser | null {
  return toAuthUser(cachedSession);
}

export function getAdminUser(): AuthUser | null {
  const user = toAuthUser(cachedSession);
  return isAdminRole(user) ? user : null;
}

export async function fetchCurrentSession(force = false): Promise<AuthSessionResponse | null> {
  if (typeof window === 'undefined') return null;
  if (!force && sessionChecked && cachedSession) {
    return cachedSession;
  }
  if (!force && inflightSessionPromise) {
    return inflightSessionPromise;
  }

  inflightSessionPromise = (async () => {
    try {
      const session = await apiFetch<AuthSessionResponse>('/auth/me', { method: 'GET' });
      cachedSession = session;
      sessionChecked = true;
      if (session?.csrfToken) {
        setInMemoryCsrfToken(session.csrfToken);
      }
      notifyAuthListeners();
      return session;
    } catch {
      cachedSession = null;
      sessionChecked = true;
      return null;
    } finally {
      inflightSessionPromise = null;
    }
  })();

  return inflightSessionPromise;
}

export async function loginUser(
  dto: LoginDto
): Promise<{ success: boolean; error?: string; status?: number; user?: AuthUser; session?: AuthSessionResponse }> {
  try {
    const session = await apiFetch<AuthSessionResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: dto.email.trim().toLowerCase(),
        password: dto.password
      })
    });
    cachedSession = session;
    sessionChecked = true;
    if (session?.csrfToken) {
      setInMemoryCsrfToken(session.csrfToken);
    }
    notifyAuthListeners();
    return {
      success: true,
      user: toAuthUser(session) || undefined,
      session
    };
  } catch (err) {
    const apiErr = err instanceof ApiRequestError ? err : null;
    return {
      success: false,
      status: apiErr?.status,
      error:
        apiErr?.status === 429
          ? 'Too many sign-in attempts. Please wait a minute and try again.'
          : err instanceof Error
          ? err.message
          : 'Invalid email or password.'
    };
  }
}

export async function registerUser(
  dto: RegisterDto
): Promise<{ success: boolean; error?: string; status?: number; user?: AuthUser; session?: AuthSessionResponse }> {
  try {
    const session = await apiFetch<AuthSessionResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: dto.name.trim(),
        email: dto.email.trim().toLowerCase(),
        password: dto.password,
        organizationName: dto.organizationName.trim(),
        industry: dto.industry.trim() || 'Real Estate',
        ...(dto.phone?.trim() ? { phone: dto.phone.trim() } : {})
      })
    });
    cachedSession = session;
    sessionChecked = true;
    if (session?.csrfToken) {
      setInMemoryCsrfToken(session.csrfToken);
    }
    notifyAuthListeners();
    return {
      success: true,
      user: toAuthUser(session) || undefined,
      session
    };
  } catch (err) {
    const apiErr = err instanceof ApiRequestError ? err : null;
    return {
      success: false,
      status: apiErr?.status,
      error:
        apiErr?.status === 429
          ? 'Too many registration attempts. Please wait a minute and try again.'
          : err instanceof Error
          ? err.message
          : 'Unable to complete registration. Please check your details.'
    };
  }
}

export async function loginAdmin(
  dto: LoginDto
): Promise<{ success: boolean; error?: string; status?: number; user?: AuthUser }> {
  const result = await loginUser(dto);
  if (!result.success || !result.user) {
    return result;
  }
  if (!isAdminRole(result.user)) {
    await clearAuthSession();
    return {
      success: false,
      status: 403,
      error: 'Access Denied: This account does not have platform administrator permissions.'
    };
  }
  return result;
}

export async function clearAuthSession(): Promise<void> {
  try {
    await apiFetch('/auth/logout', { method: 'POST', skipAuthRefresh: true });
  } catch {
    // Ignore logout network failures; clear local session state
  } finally {
    cachedSession = null;
    sessionChecked = true;
    setInMemoryCsrfToken(null);
    notifyAuthListeners();
  }
}

export async function clearAdminSession(): Promise<void> {
  await clearAuthSession();
}

export function subscribeAuth(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(AUTH_EVENT_KEY, callback);
  return () => {
    window.removeEventListener(AUTH_EVENT_KEY, callback);
  };
}

export function subscribeAdminAuth(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(ADMIN_AUTH_EVENT_KEY, callback);
  return () => {
    window.removeEventListener(ADMIN_AUTH_EVENT_KEY, callback);
  };
}
