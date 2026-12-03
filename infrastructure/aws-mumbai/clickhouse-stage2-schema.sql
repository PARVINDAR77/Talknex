-- TalkNex Stage 2 OLAP Analytics Schema (ClickHouse)
-- Deployed in AWS Mumbai (ap-south-1) when call volume exceeds >50,000 calls/day.
-- Offloads analytical CDR, turn-latency, and margin queries from RDS PostgreSQL 17.

CREATE DATABASE IF NOT EXISTS talknex_analytics;

CREATE TABLE IF NOT EXISTS talknex_analytics.call_records_olap
(
    call_record_id      UUID,
    organization_id     UUID,
    agent_id            Nullable(UUID),
    campaign_id         Nullable(UUID),
    campaign_lead_id    Nullable(UUID),
    livekit_room_name   LowCardinality(String),
    caller_number_hash  FixedString(64),
    direction           LowCardinality(String),
    channel             LowCardinality(String),
    status              LowCardinality(String),
    amd_result          LowCardinality(Nullable(String)),
    ended_reason        LowCardinality(Nullable(String)),
    stt_provider        LowCardinality(Nullable(String)),
    llm_provider        LowCardinality(Nullable(String)),
    tts_provider        LowCardinality(Nullable(String)),
    duration_seconds    UInt32,
    latency_p50_ms      Nullable(UInt32),
    cost_paise          Int64,
    billed_paise        Int64,
    multiplier_bps      UInt16 DEFAULT 100,
    lead_temperature    LowCardinality(Nullable(String)),
    lead_score          Nullable(UInt8),
    started_at          DateTime64(3, 'Asia/Kolkata'),
    ended_at            Nullable(DateTime64(3, 'Asia/Kolkata')),
    created_at          DateTime64(3, 'Asia/Kolkata'),
    INDEX idx_campaign_id (campaign_id) TYPE bloom_filter(0.01) GRANULARITY 4,
    INDEX idx_channel (channel) TYPE set(8) GRANULARITY 4,
    INDEX idx_status (status) TYPE set(16) GRANULARITY 4
)
ENGINE = MergeTree()
PARTITION BY toYYYYMM(started_at)
ORDER BY (organization_id, started_at, call_record_id)
SETTINGS index_granularity = 8192;

CREATE TABLE IF NOT EXISTS talknex_analytics.call_turn_metrics_olap
(
    turn_id             UUID,
    call_record_id      UUID,
    organization_id     UUID,
    turn_index          UInt16,
    speaker             LowCardinality(String),
    language            LowCardinality(Nullable(String)),
    vad_ms              Nullable(UInt16),
    stt_ms              Nullable(UInt16),
    rag_ms              Nullable(UInt16),
    llm_ttft_ms         Nullable(UInt16),
    tts_ttfb_ms         Nullable(UInt16),
    e2e_turn_ms         Nullable(UInt16),
    created_at          DateTime64(3, 'Asia/Kolkata'),
    INDEX idx_call_record (call_record_id) TYPE bloom_filter(0.01) GRANULARITY 4,
    INDEX idx_e2e_turn (e2e_turn_ms) TYPE minmax GRANULARITY 4
)
ENGINE = MergeTree()
PARTITION BY toYYYYMMDD(created_at)
ORDER BY (organization_id, created_at, call_record_id, turn_index)
TTL toDateTime(created_at) + INTERVAL 180 DAY
SETTINGS index_granularity = 8192;

CREATE TABLE IF NOT EXISTS talknex_analytics.daily_org_metrics_olap
(
    day                 Date,
    organization_id     UUID,
    channel             LowCardinality(String),
    total_calls         UInt64,
    total_duration_sec  UInt64,
    total_cost_paise    Int64,
    total_billed_paise  Int64,
    hot_leads_count     UInt64
)
ENGINE = SummingMergeTree()
PARTITION BY toYYYYMM(day)
ORDER BY (organization_id, day, channel);

CREATE MATERIALIZED VIEW IF NOT EXISTS talknex_analytics.mv_daily_org_metrics_olap
TO talknex_analytics.daily_org_metrics_olap
AS
SELECT
    toDate(started_at) AS day,
    organization_id,
    channel,
    count() AS total_calls,
    sum(duration_seconds) AS total_duration_sec,
    sum(cost_paise) AS total_cost_paise,
    sum(billed_paise) AS total_billed_paise,
    countIf(lead_temperature = 'HOT') AS hot_leads_count
FROM talknex_analytics.call_records_olap
GROUP BY day, organization_id, channel;
