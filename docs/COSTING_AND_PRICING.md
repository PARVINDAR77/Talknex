# TalkNex — Private Internal Costing, AWS Infra BOM & SaaS Margin Sheet

> **CONFIDENTIALITY RULE:** This document is strictly for internal Emperor Smart Solutions (ESS) founders, finance, and authenticated Super Admin planning. **NEVER expose provider costs, cloud BOMs, gross margins, or sandbox notices on any public TalkNex website route (`/`, `/pricing`, `/pricing/compare`, `/login`, `/register`).**

---

## 1. Per-Minute Voice AI + AWS Cloud + Tata SIP Costing Matrix (2026 Rates)

**Assumptions:**
- `1 USD ≈ ₹86`
- Typical 1-minute 2-way call = AI speaks ~50% (~380–450 chars), ~1,500 LLM input tokens (with 50% prompt cache) + ~250 output tokens.
- AWS Mumbai Cloud amortized at **₹0.18/min** at ~2,00,000 mins/month.
- Tata Tele 30-Channel Unlimited SIP Trunk variable call cost = **₹0.00/min** (existing fixed trunk rental).

| # | AI Stack Combo | STT / min | LLM / min | TTS / min | AWS Cloud / min | Tata SIP / min | **ALL-IN COST / MIN** | Latency | Best Use Case |
|---|---|---|---|---|---|---|---|---|---|
| **1** | **India Default (Recommended):** Sarvam Saaras STT + Groq / Gemini 2.5 Flash + Azure Neural (`Swara`/`Dhwani`) | ₹0.45 | ₹0.08 | ₹0.40 | ₹0.18 | ₹0.00 | **₹1.11 / min** | ~460ms | 80% of Indian calls (Hindi, Gujarati, Hinglish, English) |
| **2** | **ChatGPT Mini + Azure:** Sarvam / Deepgram STT + OpenAI GPT-4o-mini + Azure Neural | ₹0.45 | ₹0.14 | ₹0.40 | ₹0.18 | ₹0.00 | **₹1.17 / min** | ~500ms | Complex B2B objection handling & strict tool calling |
| **3** | **All-Sarvam Native India:** Sarvam Saaras STT + Gemini 2.5 Flash + Sarvam Bulbul Flash | ₹0.45 | ₹0.10 | ₹0.72 | ₹0.18 | ₹0.00 | **₹1.45 / min** | ~450ms | Authentic Indian regional tones (10+ Indian languages) |
| **4** | **Cartesia Ultra-Snappy:** Deepgram Nova-3 + Groq / Gemini 2.5 Flash + Cartesia Sonic | ₹0.50 | ₹0.10 | ₹1.30 | ₹0.18 | ₹0.00 | **₹2.08 / min** | **~380ms** | Ultra-fast English/Hinglish sales closers |
| **5** | **ElevenLabs Flash Premium:** Deepgram Nova-3 / Sarvam + Gemini Flash / GPT-4o-mini + ElevenLabs Flash v2.5 | ₹0.50 | ₹0.12 | ₹1.70 | ₹0.18 | ₹0.00 | **₹2.50 / min** | ~440ms | Luxury real estate, high-ticket coaching, cloned brand voices |
| **6** | **ElevenLabs Multilingual v2 (VIP):** Deepgram Nova-3 + GPT-4o-mini + ElevenLabs v2 | ₹0.55 | ₹0.14 | ₹3.40 | ₹0.18 | ₹0.00 | **₹4.27 / min** | ~680ms | Bespoke VIP / founder-cloned voice campaigns |
| **7** | **Gemini Live Native S2S:** Gemini 2.5 / 3.8 Live (Audio-to-Audio) | *(incl.)* | ₹2.60–₹5.00 | *(incl.)* | ₹0.18 | ₹0.00 | **₹2.78 – ₹5.18 / min** | ~350ms | Natural emotion, laughter, native prosody |
| **8** | **OpenAI Realtime Mini S2S:** `gpt-4o-mini-realtime` | *(incl.)* | ₹1.75–₹4.30 | *(incl.)* | ₹0.18 | ₹0.00 | **₹1.93 – ₹4.48 / min** | ~350ms | English / global S2S voice agents |
| **9** | **OpenAI Realtime Flagship S2S:** `gpt-4o-realtime` | *(incl.)* | ₹5.20–₹15.50 | *(incl.)* | ₹0.18 | ₹0.00 | **₹5.38 – ₹15.68 / min** | ~350ms | Enterprise VIP only (too costly for mass Indian dialing) |
| **10** | **1-Lakh/Day GPU Hybrid:** Self-Hosted `Faster-Whisper`/`IndicConformer` + Groq + Azure Commit TTS | ₹0.12 | ₹0.08 | ₹0.22 | ₹0.20 | ₹0.00 | **₹0.62 / min** | ~490ms | Maximum margin once volume crosses >1.5L mins/month |

---

## 2. Monthly AWS Mumbai (`ap-south-1`) Cloud BOM

| Infrastructure Component | Stage 1: 30 Channels (~10k–15k calls/day) | Stage 2: 400 Channels (1 Lakh Calls/Day) |
|---|---|---|
| **LiveKit Server + SIP Bridge** (Static Elastic IP, Host Network) | 2x `c7g.large` (HA Active/Standby) — **₹5,500/mo** | 3x `c7g.2xlarge` (Multi-AZ Cluster) — **₹32,000/mo** |
| **Python 3.12 Voice Workers** (Auto-scaled: full 9AM–9PM, -80% overnight) | 2x `c7i.xlarge` — **₹11,000/mo** | 20x `c7i.xlarge` peak -> 3x night — **₹1,15,000/mo** |
| **Control Plane (`apps/web` + `apps/api` + BullMQ Dialer)** | 2x `t4g.medium` ECS — **₹4,500/mo** | 4x `c7g.large` ECS — **₹18,000/mo** |
| **RDS PostgreSQL 17 (`pgvector`) + PgBouncer** | `db.t4g.medium` — **₹6,500/mo** | `db.r7g.xlarge` Multi-AZ + Replica — **₹58,000/mo** |
| **ElastiCache Redis 7** (Semaphores, BullMQ, Hot KB Cache) | `cache.t4g.small` — **₹2,500/mo** | `cache.r7g.large` Cluster — **₹19,000/mo** |
| **ClickHouse Analytics** (CDRs & Turn Latency OLAP) | *(Monthly-partitioned Postgres in Stage 1 = ₹0)* | Dedicated `r7g.xlarge` — **₹25,000/mo** |
| **AWS S3 (Opus Audio ~0.2MB/min) + CloudFront + ALB + NAT** | ~100 GB/mo — **₹3,500/mo** | ~900 GB/mo (30d -> Glacier) — **₹22,000/mo** |
| **Monitoring Stack (Grafana + Prometheus + Loki + Alerting)** | `t4g.medium` — **₹2,500/mo** | `t4g.xlarge` — **₹9,000/mo** |
| **TOTAL AWS MUMBAI CLOUD COST** | **~₹36,000 / month (~$420)** | **~₹2,98,000 / month (~$3,450)** |
| **Day-1 Pre-Launch Showcase Option** | Single `c7i.xlarge` + Managed Postgres/Redis ≈ **₹9,500/mo** | Smooth upgrade to Stage 1 ECS as traffic ramps |

---

## 3. SaaS Pricing Tiers & Gross Margin Protection

With **Tata Unlimited SIP (`₹0/min`)** + **India Default Stack (`₹1.11/min` all-in including AWS Cloud)**:

| Plan Tier | Monthly Price (INR) | Yearly Price (INR) | Included Minutes | Effective Rate | All-In Cost (Default) | **Gross Profit / Client** | **Gross Margin** |
|---|---|---|---|---|---|---|---|
| **Starter** | **₹2,999 / mo** | ₹28,790 / yr | 750 mins | ₹4.00 / min | ₹833 | **₹2,166** | **72.2%** |
| **Growth** *(Popular)* | **₹7,999 / mo** | ₹76,790 / yr | 2,500 mins | ₹3.20 / min | ₹2,775 | **₹5,224** | **65.3%** |
| **Business** | **₹19,999 / mo** | ₹191,990 / yr | 7,500 mins | ₹2.67 / min | ₹8,325 | **₹11,674** | **58.4%** *(-> 76% GPU)* |
| **Scale** | **₹49,999 / mo** | ₹479,990 / yr | 22,000 mins | ₹2.27 / min | ₹24,420 *(₹13.6k GPU)* | **₹25,579 – ₹36,359** | **51% – 73%** |
| **Enterprise** | **Custom (₹1.80–₹2.20/min)** | Custom | 1,00,000+ mins | ₹1.80–₹2.20 / min | ₹0.62–₹0.95 / min | **55% – 68% Margin** | **55% – 68%** |

### Credit Multiplier Enforcement (`creditMultiplierBps`)
1. **Standard Indian Voices (`100` bps = `1.0x`):** Sarvam / Deepgram / Groq Whisper + Groq / Gemini Flash / GPT-4o-mini + Azure Neural / Sarvam Bulbul.
2. **Ultra-Low Latency Voices (`160` bps = `1.6x`):** Cartesia Sonic TTS.
3. **Premium Studio / Native S2S (`250` bps = `2.5x`):** ElevenLabs TTS, Gemini Live S2S, or OpenAI Realtime S2S.
