# TalkNex Super Admin — Platform Architecture

## Executive Overview
Product: **TalkNex**  
Company: **Emperor Smart Solutions**  
Platform: **AI Voice Calling & Conversation Automation SaaS**  
Admin Domain: `admin.talknex.com`  
Public Marketing Domain: `talknex.com`  
API Domain: `api.talknex.com`  

---

## 1. System Architecture Diagram

```mermaid
flowchart TD
    subgraph Clients["Edge Clients"]
        AdminUI["TalkNex Super Admin (admin.talknex.com)"]
        WebUI["Marketing Website (talknex.com)"]
        AppUI["Customer Portal (app.talknex.com)"]
    end

    subgraph API_Gateway["TalkNex Backend API (api.talknex.com)"]
        AdminGuard["AdminAuthGuard + RBAC PermissionsGuard"]
        AdminControllers["Admin Controllers (/api/v1/admin/*)"]
        PublicControllers["Public & Lead Controllers (/api/v1/*)"]
    end

    subgraph Core_Services["Business Logic & Orchestration"]
        OverviewSvc["AdminOverviewService"]
        OrgsSvc["AdminOrganizationsService"]
        AiProviderSvc["AdminAiProvidersService"]
        TelephonySvc["AdminTelephonyService"]
        BillingSvc["AdminBillingService"]
        CmsSvc["AdminCmsService"]
    end

    subgraph Persistence["Multi-Tier Persistence & Queue Layer"]
        PrismaORM["Prisma Client (PostgreSQL 17 + pgvector)"]
        RedisCache["Redis 7 Cache (SCAN + Bounded LRU Fallback)"]
        BullMQ["BullMQ Distributed Job Queues"]
    end

    subgraph External["External Cloud Integrations"]
        Sarvam["Sarvam AI (Indic STT / TTS)"]
        OpenAI["OpenAI (GPT-4o Realtime)"]
        GoogleCloud["Google Cloud Speech & Gemini"]
        AzureSpeech["Azure Cognitive Voice"]
        Exotel["Exotel Telecom SIP Gateway"]
        TTBS["Tata Tele Business Services"]
    end

    AdminUI -->|HttpOnly Cookies + X-CSRF-Token| AdminGuard
    WebUI --> PublicControllers
    AdminGuard --> AdminControllers
    AdminControllers --> Core_Services
    Core_Services --> PrismaORM
    Core_Services --> RedisCache
    Core_Services --> BullMQ
    Core_Services --> External
```

---

## 2. Directory Structure & Monorepo Organization

```
d:/Talknex/
├── apps/
│   ├── api/                              # NestJS Enterprise API Backend
│   │   ├── prisma/
│   │   │   ├── schema.prisma             # Extended PostgreSQL Schema with additive Admin models
│   │   │   └── seed.ts                   # Realistic platform seeding data
│   │   └── src/
│   │       ├── infrastructure/
│   │       │   ├── database/             # PrismaService (PostgreSQL 17 + pgvector)
│   │       │   └── cache/                # Redis 7 CacheService (SCAN + bounded LRU fallback)
│   │       └── modules/
│   │           └── admin/                # Dedicated Administrative Module
│   │               ├── guards/           # AdminAuthGuard, PermissionsGuard, @RequirePermissions
│   │               ├── controllers/      # 12 REST Controllers (/api/v1/admin/*)
│   │               └── services/         # 12 Specialized Domain Services
│   │
│   └── web/                              # Next.js 15 App Router Frontend
│       └── src/
│           ├── app/
│           │   ├── (marketing)/          # Public website routes (talknex.com)
│           │   └── admin/                # Super Admin Platform (admin.talknex.com)
│           │       ├── overview/         # Approved Dashboard (5 KPIs, Area Chart, Donut, Health)
│           │       ├── organizations/    # Customer directory & lifecycle management
│           │       ├── users/            # RBAC administrators & staff
│           │       ├── ai-providers/     # STT, TTS, LLM providers & connection tests
│           │       ├── telephony-providers/ # Telecom gateways, SIP trunks, channels
│           │       ├── plans/            # Commercial pricing tiers synchronized with web
│           │       ├── subscriptions/    # Recurring billing agreements
│           │       ├── billing/          # Ledger, invoices, refunds, financial KPIs
│           │       ├── analytics/        # Cost attribution & usage analytics
│           │       ├── cms/              # Content editor & instant edge cache purge
│           │       ├── leads/            # Demo bookings & contact enquiries
│           │       ├── system-health/    # Live cluster telemetry
│           │       ├── audit-logs/       # Immutable security audit log
│           │       └── settings/         # Global brand & platform configuration
│           └── components/
│               └── admin/                # Reusable Super Admin UI component library
│
└── packages/
    ├── shared/                           # Shared Enums, Interfaces, and Data Contracts
    ├── contracts/                        # Standardized API response envelopes
    └── config/                           # Monorepo configuration
```

---

## 3. PostgreSQL 17 + Redis 7 Data Architecture
All platform, tenant, wallet ledger, knowledge chunk (`pgvector`), and administrative records persist exclusively through **PostgreSQL 17 (`PrismaService`)** and **Redis 7 (`CacheService` + BullMQ)**:
1. **Transactional Persistence:** Prisma ORM executes ACID relational queries, `SELECT ... FOR UPDATE` double-entry wallet locks, and tenant-scoped foreign-key constraints in PostgreSQL 17.
2. **Cache & Queues:** Redis 7 handles distributed rate limiting, SIP trunk ZSET leases, BullMQ Omni-Dialer/post-call queues, and non-blocking `SCAN`-based cache invalidation (with bounded in-memory LRU fallback for transient local cache reads).

