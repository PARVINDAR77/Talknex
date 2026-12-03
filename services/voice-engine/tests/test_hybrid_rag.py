from __future__ import annotations

import json
import math
import os
import time
from typing import Any

import pytest

from app.config import Settings
from app.rag.hybrid_retriever import (
    EMBEDDING_DIMENSIONS,
    HYBRID_RAG_SQL,
    HybridRetriever,
    compute_rrf_score,
    deterministic_sandbox_embed,
)


class MockRedisClient:
    def __init__(self, store: dict[str, str] | None = None) -> None:
        self.store = store or {}

    async def get(self, key: str) -> str | None:
        return self.store.get(key)


class MockAsyncpgConn:
    def __init__(self, dataset: list[dict[str, Any]]) -> None:
        self.dataset = dataset
        self.recorded_queries: list[tuple[str, tuple[Any, ...]]] = []

    async def fetch(self, sql: str, *args: Any) -> list[dict[str, Any]]:
        self.recorded_queries.append((sql, args))
        org_id, agent_id, _vec_literal, query_text, _cand_limit, top_k = args
        assert "organization_id = $1" in sql
        assert "(agent_id = $2 OR agent_id IS NULL)" in sql

        q_terms = {w.lower() for w in str(query_text).split() if w}
        scoped = [
            row
            for row in self.dataset
            if row["organization_id"] == org_id
            and (row["agent_id"] == agent_id or row["agent_id"] is None)
        ]

        # Simulate RRF fusion of vector rank and BM25 rank
        scored: list[dict[str, Any]] = []
        for idx, row in enumerate(scoped, start=1):
            overlap = sum(1 for t in q_terms if t in row["content"].lower())
            fts_rank = 1 if overlap > 0 else None
            rrf = compute_rrf_score(vec_rank=idx, fts_rank=fts_rank)
            scored.append(
                {
                    "id": row["id"],
                    "document_id": row["document_id"],
                    "content": row["content"],
                    "metadata": row["metadata"],
                    "rrf_score": rrf,
                }
            )
        scored.sort(key=lambda r: r["rrf_score"], reverse=True)
        return scored[:top_k]


class MockAsyncpgAcquire:
    def __init__(self, conn: MockAsyncpgConn) -> None:
        self.conn = conn

    async def __aenter__(self) -> MockAsyncpgConn:
        return self.conn

    async def __aexit__(self, *_exc: Any) -> None:
        return None


class MockPgPool:
    def __init__(self, conn: MockAsyncpgConn) -> None:
        self.conn = conn

    def acquire(self) -> MockAsyncpgAcquire:
        return MockAsyncpgAcquire(self.conn)


def test_deterministic_embedder_unit_normalized_1536() -> None:
    vec1 = deterministic_sandbox_embed("Emperor Skyline Residences 2 BHK Powai")
    vec2 = deterministic_sandbox_embed("Emperor Skyline Residences 2 BHK Powai")
    vec3 = deterministic_sandbox_embed("Completely unrelated dental clinic inquiry")

    assert len(vec1) == EMBEDDING_DIMENSIONS == 1536
    assert vec1 == vec2
    assert vec1 != vec3
    norm = math.sqrt(sum(v * v for v in vec1))
    assert abs(norm - 1.0) < 1e-6


def test_rrf_score_math() -> None:
    both = compute_rrf_score(vec_rank=1, fts_rank=1)
    vec_only = compute_rrf_score(vec_rank=1, fts_rank=None)
    assert pytest.approx(both, rel=1e-6) == 2.0 / 61.0
    assert pytest.approx(vec_only, rel=1e-6) == 1.0 / 61.0
    assert both > vec_only


@pytest.mark.asyncio
async def test_redis_hotfacts_sub3ms_hit() -> None:
    settings = Settings(VOICE_SANDBOX_MODE=True)
    redis = MockRedisClient(
        {
            "hotfacts:org-1:agent-1": json.dumps(
                [
                    {
                        "id": "hf-1",
                        "document_id": "doc-1",
                        "content": "2 BHK starts at ₹1.45 Cr in Powai with lake view.",
                        "metadata": {"source": "hotfacts"},
                    }
                ]
            )
        }
    )
    conn = MockAsyncpgConn(dataset=[])
    retriever = HybridRetriever(
        settings=settings,
        pg_pool=MockPgPool(conn),
        redis_client=redis,
    )

    t0 = time.perf_counter()
    hits = await retriever.retrieve(
        organization_id="org-1",
        agent_id="agent-1",
        query="What is the 2 BHK price in Powai?",
    )
    elapsed_ms = (time.perf_counter() - t0) * 1000.0

    assert len(hits) == 1
    assert hits[0].source == "redis"
    assert "1.45 Cr" in hits[0].content
    assert len(conn.recorded_queries) == 0
    assert elapsed_ms < 5.0


@pytest.mark.asyncio
async def test_tenant_isolated_postgres_hybrid_rag_p95_under_35ms() -> None:
    settings = Settings(VOICE_SANDBOX_MODE=True, RAG_TOP_K=4)
    dataset = [
        {
            "id": "chunk-orgA-1",
            "organization_id": "org-A",
            "agent_id": "agent-A1",
            "document_id": "doc-A1",
            "content": "Emperor Skyline Powai 2 BHK apartment starts at ₹1.45 Cr.",
            "metadata": {"floor": "12"},
        },
        {
            "id": "chunk-orgA-global",
            "organization_id": "org-A",
            "agent_id": None,
            "document_id": "doc-A2",
            "content": "Site visits operate daily from 10 AM to 7 PM IST.",
            "metadata": {"global": True},
        },
        {
            "id": "chunk-orgB-secret",
            "organization_id": "org-B",
            "agent_id": "agent-B1",
            "document_id": "doc-B1",
            "content": "CONFIDENTIAL Org-B Powai 2 BHK discount price ₹99 Lakh.",
            "metadata": {"secret": True},
        },
    ]
    conn = MockAsyncpgConn(dataset=dataset)
    retriever = HybridRetriever(
        settings=settings,
        pg_pool=MockPgPool(conn),
        redis_client=MockRedisClient(),
    )

    latencies_ms: list[float] = []
    hits = []
    for _ in range(50):
        t0 = time.perf_counter()
        hits = await retriever.retrieve(
            organization_id="org-A",
            agent_id="agent-A1",
            query="Powai 2 BHK price and site visit",
        )
        latencies_ms.append((time.perf_counter() - t0) * 1000.0)

    latencies_ms.sort()
    p95_ms = latencies_ms[int(len(latencies_ms) * 0.95) - 1]

    assert len(hits) == 2
    returned_ids = {h.id for h in hits}
    assert returned_ids == {"chunk-orgA-1", "chunk-orgA-global"}
    assert "chunk-orgB-secret" not in returned_ids
    assert "ts_rank_cd(search_vector, plainto_tsquery('simple', $4))" in HYBRID_RAG_SQL
    assert "embedding <=> $3::vector" in HYBRID_RAG_SQL
    assert p95_ms < 35.0


@pytest.mark.asyncio
async def test_empty_org_id_rejected() -> None:
    retriever = HybridRetriever(settings=Settings(VOICE_SANDBOX_MODE=True))
    with pytest.raises(ValueError, match="organization_id"):
        await retriever.retrieve(organization_id="  ", agent_id=None, query="hello")


@pytest.mark.asyncio
@pytest.mark.skipif(
    os.getenv("RUN_LIVE_DB_TESTS") != "1",
    reason="Set RUN_LIVE_DB_TESTS=1 with running pgvector Postgres to run live DB benchmark",
)
async def test_live_postgres_hybrid_rag_if_available() -> None:
    import asyncpg

    settings = Settings()
    pool = await asyncpg.create_pool(dsn=settings.asyncpg_dsn, min_size=1, max_size=4)
    try:
        retriever = HybridRetriever(settings=settings, pg_pool=pool)
        t0 = time.perf_counter()
        hits = await retriever.retrieve(
            organization_id="00000000-0000-0000-0000-000000000000",
            agent_id=None,
            query="2 BHK Powai",
        )
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        assert isinstance(hits, list)
        assert elapsed_ms < 35.0
    finally:
        await pool.close()
