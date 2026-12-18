'use client';

import type { AuthSessionResponse, LoginDto, RegisterDto } from '@talknex/contracts';
import type { OrganizationModel } from '@talknex/shared';
import { apiFetch, ApiRequestError, getCsrfToken, setInMemoryCsrfToken } from './client';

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

// Strictly isolated in-memory caches for Customer Workspace vs Super Admin Console
let cachedSession: AuthSessionResponse | null = null;
let sessionChecked = false;
let inflightSessionPromise: Promise<AuthSessionResponse | null> | null = null;

let cachedAdminSession: AuthSessionResponse | null = null;
let adminSessionChecked = false;
let inflightAdminSessionPromise: Promise<AuthSessionResponse | null> | null = null;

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

function notifyCustomerListeners() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(AUTH_EVENT_KEY));
}

function notifyAdminListeners() {
  if (typeof window === 'undefined') return;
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
  const user = toAuthUser(cachedSession);
  return user && !isAdminRole(user) ? user : null;
}

export function getAdminUser(): AuthUser | null {
  const user = toAuthUser(cachedAdminSession);
  return isAdminRole(user) ? user : null;
}

export async function fetchCurrentSession(force = false): Promise<AuthSessionResponse | null> {
  if (typeof window === 'undefined') return null;
  if (!force && !getCsrfToken('customer')) {
    cachedSession = null;
    sessionChecked = true;
    return null;
  }
  if (!force && sessionChecked && cachedSession) {
    return cachedSession;
  }
  if (!force && inflightSessionPromise) {
    return inflightSessionPromise;
  }

  inflightSessionPromise = (async () => {
    try {
      const session = await apiFetch<AuthSessionResponse>('/auth/me', {
        method: 'GET',
        skipAuthRefresh: !force
      });
      const mapped = toAuthUser(session);
      // Never bleed a legacy admin cookie into the customer workspace or public website Header
      if (!mapped || isAdminRole(mapped)) {
        cachedSession = null;
        sessionChecked = true;
        notifyCustomerListeners();
        return null;
      }
      cachedSession = session;
      sessionChecked = true;
      if (session?.csrfToken) {
        setInMemoryCsrfToken(session.csrfToken, 'customer');
      }
      notifyCustomerListeners();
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

export async function fetchCurrentAdminSession(force = false): Promise<AuthSessionResponse | null> {
  if (typeof window === 'undefined') return null;
  if (!force && adminSessionChecked && cachedAdminSession) {
    return cachedAdminSession;
  }
  if (!force && inflightAdminSessionPromise) {
    return inflightAdminSessionPromise;
  }

  inflightAdminSessionPromise = (async () => {
    try {
      const session = await apiFetch<AuthSessionResponse>('/admin/auth/me', { method: 'GET' });
      const mapped = toAuthUser(session);
      if (!mapped || !isAdminRole(mapped)) {
        cachedAdminSession = null;
        adminSessionChecked = true;
        notifyAdminListeners();
        return null;
      }
      cachedAdminSession = session;
      adminSessionChecked = true;
      if (session?.csrfToken) {
        setInMemoryCsrfToken(session.csrfToken, 'admin');
      }
      notifyAdminListeners();
      return session;
    } catch {
      cachedAdminSession = null;
      adminSessionChecked = true;
      return null;
    } finally {
      inflightAdminSessionPromise = null;
    }
  })();

  return inflightAdminSessionPromise;
}

export async function loginUser(
  dto: LoginDto
): Promise<{ success: boolean; error?: string; status?: number; user?: AuthUser; session?: AuthSessionResponse }> {
  try {
    const session = await apiFetch<AuthSessionResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: dto.email.trim().toLowerCase(),
        password: dto.password,
        portal: 'customer'
      })
    });
    const mapped = toAuthUser(session);
    if (!mapped || isAdminRole(mapped)) {
      return {
        success: false,
        status: 403,
        error: 'This is a Platform Administrator account. Please sign in at /admin/login.'
      };
    }
    cachedSession = session;
    sessionChecked = true;
    if (session?.csrfToken) {
      setInMemoryCsrfToken(session.csrfToken, 'customer');
    }
    notifyCustomerListeners();
    return {
      success: true,
      user: mapped,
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
      setInMemoryCsrfToken(session.csrfToken, 'customer');
    }
    notifyCustomerListeners();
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
  try {
    const session = await apiFetch<AuthSessionResponse>('/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: dto.email.trim().toLowerCase(),
        password: dto.password,
        portal: 'admin'
      })
    });
    const mapped = toAuthUser(session);
    if (!mapped || !isAdminRole(mapped)) {
      await clearAdminSession();
      return {
        success: false,
        status: 403,
        error: 'Access Denied: This account does not have platform administrator permissions.'
      };
    }
    cachedAdminSession = session;
    adminSessionChecked = true;
    if (session?.csrfToken) {
      setInMemoryCsrfToken(session.csrfToken, 'admin');
    }
    notifyAdminListeners();
    return {
      success: true,
      user: mapped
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
          : 'Access denied. Check your administrator email and password.'
    };
  }
}

export async function clearAuthSession(): Promise<void> {
  try {
    await apiFetch('/auth/logout', { method: 'POST', skipAuthRefresh: true });
  } catch {
    // Ignore logout network failures; clear local customer session state only
  } finally {
    cachedSession = null;
    sessionChecked = true;
    setInMemoryCsrfToken(null, 'customer');
    notifyCustomerListeners();
  }
}

export async function clearAdminSession(): Promise<void> {
  try {
    await apiFetch('/admin/auth/logout', { method: 'POST', skipAuthRefresh: true });
  } catch {
    // Ignore logout network failures; clear local admin session state only
  } finally {
    cachedAdminSession = null;
    adminSessionChecked = true;
    setInMemoryCsrfToken(null, 'admin');
    notifyAdminListeners();
  }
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
