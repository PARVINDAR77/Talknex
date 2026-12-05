# TalkNex — 16 Showcase Customer Workspaces & Admin Isolation Directory

> **Security Hygiene Notice:** Passwords are NEVER committed to Git. Reference the configured environment variables (`ESS_SALES_PASSWORD`, `DEMO_SEED_PASSWORD`, `SEED_ADMIN_PASSWORD`) or your secure vault. Public `/login` never exposes demo passwords.

## 1. Strict Dual-Session Portals (Can Stay Signed In Simultaneously)
| Portal | Login URL | Dashboard URL | Session Cookies | Allowed Accounts |
|---|---|---|---|---|
| **Super Admin Console** | `https://talknex.emperorsmartsolutions.com/admin/login` | `/admin/overview` | `talknex_admin_access`, `talknex_admin_refresh`, `talknex_admin_csrf` | `admin@talknex.com` (`SEED_ADMIN_PASSWORD`) |
| **Customer Workspaces** | `https://talknex.emperorsmartsolutions.com/login` | `/app` (`/app/calls`, `/app/leads`) | `talknex_access`, `talknex_refresh`, `talknex_csrf` | Any of the 16 customer workspace emails below |

## 2. All 16 Workspace Accounts (Inspect Live Calls, Transcripts, Leads & Callbacks in `/app`)
| # | Organization | Industry | AI Voice Assistant | Customer Login Email | Password Env Ref |
|---|---|---|---|---|---|
| **01** | Emperor Smart Solutions | Software & AI Agency | Riya — Emperor Smart Solutions Consultant | `sales@emperorsmartsolutions.com` | `ESS_SALES_PASSWORD` *(permanent — excluded from purge)* |
| **02** | Skyline Infra Ahmedabad | Real Estate | Aarohi — Skyline Infra Advisor | `realestate@demo.talknex.com` | `DEMO_SEED_PASSWORD` |
| **03** | Nalanda International School | School Admissions | Meera — Admissions Counselor | `school@demo.talknex.com` | `DEMO_SEED_PASSWORD` |
| **04** | Bharat FinServe NBFC | Banking & Loans | Vikram — Loan Advisory Desk | `bank@demo.talknex.com` | `DEMO_SEED_PASSWORD` |
| **05** | CarePlus Super-Specialty Hospital | Healthcare & Clinics | Anjali — CarePlus OPD Desk | `hospital@demo.talknex.com` | `DEMO_SEED_PASSWORD` |
| **06** | LoomCraft Ethnic D2C | E-Commerce & D2C | Kavya — LoomCraft Order Care | `ecommerce@demo.talknex.com` | `DEMO_SEED_PASSWORD` |
| **07** | Apex Motors EV & Nexa | Automotive Showroom | Rohan — Apex Motors Concierge | `automotive@demo.talknex.com` | `DEMO_SEED_PASSWORD` |
| **08** | Suraksha Shield Advisors | Insurance Renewals | Ananya — Policy Renewal Desk | `insurance@demo.talknex.com` | `DEMO_SEED_PASSWORD` |
| **09** | Royal Haveli Resort Udaipur | Hotels & Hospitality | Devika — Royal Haveli Concierge | `hotel@demo.talknex.com` | `DEMO_SEED_PASSWORD` |
| **10** | SuryaGrid Solar Gujarat | Rooftop Solar & EV | Kiran — SuryaGrid Solar Advisor | `solar@demo.talknex.com` | `DEMO_SEED_PASSWORD` |
| **11** | Horizon Holidays India | Travel & Holidays | Neha — Horizon Holiday Planner | `travel@demo.talknex.com` | `DEMO_SEED_PASSWORD` |
| **12** | PulseFit Wellness Studio | Fitness & Wellness | Arjun — PulseFit Membership Coach | `fitness@demo.talknex.com` | `DEMO_SEED_PASSWORD` |
| **13** | RankUp JEE & NEET Academy | Coaching & EdTech | Shruti — RankUp Academic Counselor | `edtech@demo.talknex.com` | `DEMO_SEED_PASSWORD` |
| **14** | Mehta & Associates Chartered Accountants | CA & Tax Advisory | Siddharth — Mehta CA Advisory Desk | `cafirm@demo.talknex.com` | `DEMO_SEED_PASSWORD` |
| **15** | Shreeji Industrial Polymers | B2B Manufacturing | Rajesh — Shreeji B2B Trade Desk | `manufacturing@demo.talknex.com` | `DEMO_SEED_PASSWORD` |
| **16** | SwiftLine Express Cargo | Logistics & Cargo | Pooja — SwiftLine Dispatch Desk | `logistics@demo.talknex.com` | `DEMO_SEED_PASSWORD` |

## 3. Where to Inspect AI Data Inside Each Customer Panel (`/app`)
- **`/app` (Command Center Overview):** Total Voice Sessions, Talk Minutes, Hot Leads, Running Campaigns, Wallet Balance, 7-day volume trend, Recent Calls, and live `Refresh`.
- **`/app/calls` (Voice Sessions & Call Logs):** 5-card live session summary strip (Total Sessions, Completed, Callbacks Booked, Total Talk Time, Avg Response Speed), channel & outcome filters, search, and slide-over drawer with IST timestamp, AI-Captured Summary & Next Action, structured `extractedData`, audio player, and full turn-by-turn transcript.
- **`/app/leads` (AI-Captured Leads & Callbacks):** Filter by `All Leads`, `HOT`, `WARM`, `COLD`, or `Scheduled Callbacks`; inspect Verified Phone badges, IST callback banners, structured BANT + AI-extracted fields (`companyName`, `serviceInterest`, `preferredSlot`, `callbackLabelIst`), full transcript, and 1-click CRM webhook push.
