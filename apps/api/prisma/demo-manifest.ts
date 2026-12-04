/**
 * Deterministic manifest of all TalkNex Demo Showcase records.
 * Used by both `seed-demo.ts` (populate showcase) and `purge-demo.ts` (clean-slate launch purge)
 * so real production users, CMS pages, pricing plans, and AI/SIP providers are NEVER touched.
 */

export const DEMO_ORG_SLUGS = [
  'emperor-demo-realty',
  'swiftcart-d2c-demo',
  'careplus-clinics-demo'
] as const;

export const DEMO_USER_EMAILS = [
  'client@talknex.com',
  'priya@emperor-realty-demo.in',
  'aarav@swiftcart-demo.in',
  'dr.meera@careplus-demo.in',
  'ops@demo.talknex.com'
] as const;

export const DEMO_LEAD_EMAIL_SUFFIX = '@demo-lead.talknex.in';
export const DEMO_TX_REF_PREFIX = 'DEMO_TX_';
export const DEMO_CALL_ROOM_PREFIX = 'demo-room-';
export const DEMO_SEED_MARKER_KEY = 'demoSeed';
