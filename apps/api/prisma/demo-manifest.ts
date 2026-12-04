/**
 * Deterministic manifest of all TalkNex Demo & 15-Industry Showcase records.
 * Used by `seed-demo.ts`, `seed-15-industries.ts`, and `purge-demo.ts`
 * so real production users, CMS pages, pricing plans, and encrypted AI provider keys are NEVER touched.
 */

export const SHOWCASE_15_ORG_SLUGS = [
  'showcase-skyline-realty',
  'showcase-nalanda-school',
  'showcase-bharat-finserve',
  'showcase-careplus-hospital',
  'showcase-loomcraft-d2c',
  'showcase-apex-motors',
  'showcase-suraksha-insurance',
  'showcase-royal-haveli-resort',
  'showcase-suryagrid-solar',
  'showcase-horizon-holidays',
  'showcase-pulsefit-gym',
  'showcase-rankup-academy',
  'showcase-mehta-ca-firm',
  'showcase-shreeji-polymers',
  'showcase-swiftline-cargo'
] as const;

export const SHOWCASE_15_USER_EMAILS = [
  'realestate@demo.talknex.com',
  'school@demo.talknex.com',
  'bank@demo.talknex.com',
  'hospital@demo.talknex.com',
  'ecommerce@demo.talknex.com',
  'automotive@demo.talknex.com',
  'insurance@demo.talknex.com',
  'hotel@demo.talknex.com',
  'solar@demo.talknex.com',
  'travel@demo.talknex.com',
  'fitness@demo.talknex.com',
  'edtech@demo.talknex.com',
  'cafirm@demo.talknex.com',
  'manufacturing@demo.talknex.com',
  'logistics@demo.talknex.com'
] as const;

export const DEMO_ORG_SLUGS = [
  'emperor-demo-realty',
  'swiftcart-d2c-demo',
  'careplus-clinics-demo',
  ...SHOWCASE_15_ORG_SLUGS
] as const;

export const DEMO_USER_EMAILS = [
  'client@talknex.com',
  'priya@emperor-realty-demo.in',
  'aarav@swiftcart-demo.in',
  'dr.meera@careplus-demo.in',
  'ops@demo.talknex.com',
  ...SHOWCASE_15_USER_EMAILS
] as const;

export const DEMO_LEAD_EMAIL_SUFFIX = '@demo-lead.talknex.in';
export const DEMO_TX_REF_PREFIX = 'DEMO_TX_';
export const DEMO_CALL_ROOM_PREFIX = 'demo-room-';
export const DEMO_SEED_MARKER_KEY = 'demoSeed';
