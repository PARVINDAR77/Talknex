import type {
  PricingPlanModel,
  UseCaseModel,
  IntegrationModel,
  FaqModel,
  BlogPostModel,
  WebsiteSettingModel,
  NavigationItemModel
} from '@talknex/shared';
import type {
  CallNowCreatedResponse,
  CallNowStatusResponse,
  CreateContactEnquiryDto,
  CreateDemoBookingDto,
  PublicCallNowDto,
  SubscribeNewsletterDto,
  SearchResultsResponse
} from '@talknex/contracts';
import { API_BASE } from './client';

export interface WebsitePageSectionData {
  id: string;
  pageId: string;
  sectionKey: string;
  heading: string;
  subheading?: string | null;
  content: Record<string, any>;
  orderIndex: number;
  isActive: boolean;
}

export interface WebsitePageData {
  id: string;
  slug: string;
  title: string;
  description?: string | null;
  metaTitle?: string | null;
  metaDescription?: string | null;
  status: string;
  sections: WebsitePageSectionData[];
}

export interface PublicPlatformStats {
  activePlansCount: number;
  activeUseCasesCount: number;
  activeIntegrationsCount: number;
  activeFaqsCount: number;
  publishedPostsCount: number;
  supportedLanguages: string[];
  supportedLanguagesCount: number;
  totalSipChannels: number;
  activeChannels: string[];
  totalCallsHandled: number;
  totalCallMinutes: number;
  measuredAvgLatencyMs: number | null;
  updatedAt: string;
}

export interface NavigationResponse {
  header: NavigationItemModel[];
  footer: {
    product: NavigationItemModel[];
    useCases: NavigationItemModel[];
    resources: NavigationItemModel[];
    company: NavigationItemModel[];
  };
}

export interface PricingComparisonCategory {
  category: string;
  features: Array<{
    id: string;
    name: string;
    description: string | null;
    planValues: Array<{
      planSlug: string;
      planName: string;
      isIncluded: boolean;
      valueText: string | null;
    }>;
  }>;
}

export interface DemoAvailabilityResponse {
  timeZone: string;
  availableDates: Array<{
    date: string;
    dayName: string;
    slots: string[];
  }>;
}

const REQUEST_TIMEOUT_MS = 5000;

async function fetchLiveJson<T>(endpoint: string): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const url = `${API_BASE}/api/v1${endpoint}`;
    const res = await fetch(url, {
      signal: controller.signal,
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = await res.json();
    if (json === null || json === undefined) return null;
    if (typeof json === 'object' && 'data' in json && json.data !== undefined) {
      return json.data as T;
    }
    return json as T;
  } catch {
    clearTimeout(timer);
    return null;
  }
}

export function findSection<T = Record<string, any>>(
  page: WebsitePageData | null | undefined,
  key: string
): (WebsitePageSectionData & { content: T }) | null {
  if (!page || !Array.isArray(page.sections)) return null;
  const found = page.sections.find((s) => s.sectionKey === key && s.isActive !== false);
  return (found as (WebsitePageSectionData & { content: T }) | undefined) ?? null;
}

export const api = {
  async getPageBySlug(slug: string): Promise<WebsitePageData | null> {
    return fetchLiveJson<WebsitePageData>(`/pages/${encodeURIComponent(slug)}`);
  },

  async getPlatformStats(): Promise<PublicPlatformStats | null> {
    return fetchLiveJson<PublicPlatformStats>('/public/platform-stats');
  },

  async getNavigation(): Promise<NavigationResponse | null> {
    return fetchLiveJson<NavigationResponse>('/navigation');
  },

  async getWebsiteSettings(): Promise<WebsiteSettingModel | null> {
    return fetchLiveJson<WebsiteSettingModel>('/website-settings');
  },

  async getPricingPlans(): Promise<PricingPlanModel[]> {
    const res = await fetchLiveJson<PricingPlanModel[] | { data?: PricingPlanModel[] }>(
      '/pricing/plans'
    );
    if (Array.isArray(res)) return res;
    if (res && Array.isArray((res as any).data)) return (res as any).data;
    return [];
  },

  async getPricingComparison(): Promise<{
    plans: PricingPlanModel[];
    categories: PricingComparisonCategory[];
  }> {
    const res = await fetchLiveJson<{
      plans?: PricingPlanModel[];
      categories?: PricingComparisonCategory[];
    }>('/pricing/compare');
    if (res && Array.isArray(res.plans) && Array.isArray(res.categories)) {
      return { plans: res.plans, categories: res.categories };
    }
    return { plans: [], categories: [] };
  },

  async getUseCases(): Promise<UseCaseModel[]> {
    const res = await fetchLiveJson<UseCaseModel[] | { data?: UseCaseModel[] }>('/use-cases');
    if (Array.isArray(res)) return res;
    if (res && Array.isArray((res as any).data)) return (res as any).data;
    return [];
  },

  async getUseCaseBySlug(slug: string): Promise<UseCaseModel | null> {
    const normalized = slug === 'e-commerce' ? 'ecommerce' : slug;
    return fetchLiveJson<UseCaseModel>(`/use-cases/${encodeURIComponent(normalized)}`);
  },

  async getIntegrations(): Promise<IntegrationModel[]> {
    const res = await fetchLiveJson<IntegrationModel[] | { data?: IntegrationModel[] }>(
      '/integrations'
    );
    if (Array.isArray(res)) return res;
    if (res && Array.isArray((res as any).data)) return (res as any).data;
    return [];
  },

  async getIntegrationBySlug(slug: string): Promise<IntegrationModel | null> {
    return fetchLiveJson<IntegrationModel>(`/integrations/${encodeURIComponent(slug)}`);
  },

  async getFaqs(): Promise<FaqModel[]> {
    const res = await fetchLiveJson<FaqModel[] | { data?: FaqModel[] }>('/faqs');
    if (Array.isArray(res)) return res;
    if (res && Array.isArray((res as any).data)) return (res as any).data;
    return [];
  },

  async getBlogPosts(page = 1, limit = 12): Promise<{ posts: BlogPostModel[]; total: number }> {
    const res = await fetchLiveJson<
      { data?: BlogPostModel[]; items?: BlogPostModel[]; pagination?: { total?: number }; total?: number } | BlogPostModel[]
    >(`/blog?page=${page}&limit=${limit}`);
    if (!res) return { posts: [], total: 0 };
    if (Array.isArray(res)) return { posts: res, total: res.length };
    const posts = Array.isArray(res.data) ? res.data : Array.isArray(res.items) ? res.items : [];
    const total = Number(res.pagination?.total ?? res.total ?? posts.length);
    return { posts, total };
  },

  async getBlogPostBySlug(slug: string): Promise<BlogPostModel | null> {
    return fetchLiveJson<BlogPostModel>(`/blog/${encodeURIComponent(slug)}`);
  },

  async submitContact(dto: CreateContactEnquiryDto) {
    const res = await fetch(`${API_BASE}/api/v1/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(dto)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const detailedMsg = Array.isArray(err.errors)
        ? err.errors.map((e: any) => e.message || e).join(', ')
        : Array.isArray(err.message)
        ? err.message.join(', ')
        : err.message || 'Failed to submit contact enquiry';
      throw new Error(detailedMsg);
    }
    return res.json();
  },

  async submitDemoBooking(dto: CreateDemoBookingDto) {
    const res = await fetch(`${API_BASE}/api/v1/demo-bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(dto)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to schedule demo booking');
    }
    return res.json();
  },

  async getDemoAvailability(): Promise<DemoAvailabilityResponse> {
    const res = await fetchLiveJson<DemoAvailabilityResponse>('/demo-bookings/availability');
    if (res && Array.isArray(res.availableDates)) return res;
    return { timeZone: 'Asia/Kolkata (IST)', availableDates: [] };
  },

  async subscribeNewsletter(dto: SubscribeNewsletterDto) {
    const res = await fetch(`${API_BASE}/api/v1/newsletter/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(dto)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to subscribe');
    }
    return res.json();
  },

  async search(query: string): Promise<SearchResultsResponse> {
    const res = await fetchLiveJson<SearchResultsResponse>(
      `/search?q=${encodeURIComponent(query)}`
    );
    return (
      res ?? {
        query,
        items: [],
        totalResults: 0
      }
    );
  },

  async submitPublicCallNow(dto: PublicCallNowDto): Promise<CallNowCreatedResponse> {
    const res = await fetch(`${API_BASE}/api/v1/public/call-now`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(dto)
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = Array.isArray(json.message)
        ? json.message.join(', ')
        : json.message || 'Unable to send WhatsApp permission request right now.';
      throw new Error(msg);
    }
    return (json?.data ?? json) as CallNowCreatedResponse;
  },

  async getPublicCallNowStatus(requestId: string): Promise<CallNowStatusResponse | null> {
    return fetchLiveJson<CallNowStatusResponse>(
      `/public/call-now/${encodeURIComponent(requestId)}`
    );
  }
};
