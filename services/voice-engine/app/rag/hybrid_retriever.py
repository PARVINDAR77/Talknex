from __future__ import annotations

import hashlib
import json
import logging
import math
import re
import time
from collections.abc import Sequence
from typing import Any

import httpx
from pydantic import BaseModel, Field

from app.config import Settings
from app.metrics import talknex_rag_latency_ms

logger = logging.getLogger("talknex.rag")

EMBEDDING_DIMENSIONS = 1536
RRF_K = 60.0

HYBRID_RAG_SQL = """
WITH vector_candidates AS (
  SELECT
    id,
    document_id,
    content,
    metadata,
    ROW_NUMBER() OVER (ORDER BY embedding <=> $3::vector ASC) AS vec_rank
  FROM knowledge_chunks
  WHERE organization_id = $1
    AND (agent_id = $2 OR agent_id IS NULL)
    AND embedding IS NOT NULL
  ORDER BY embedding <=> $3::vector ASC
  LIMIT $5
),
bm25_candidates AS (
  SELECT
    id,
    document_id,
    content,
    metadata,
    ROW_NUMBER() OVER (
      ORDER BY ts_rank_cd(search_vector, plainto_tsquery('simple', $4)) DESC
    ) AS fts_rank
  FROM knowledge_chunks
  WHERE organization_id = $1
    AND (agent_id = $2 OR agent_id IS NULL)
    AND search_vector @@ plainto_tsquery('simple', $4)
  ORDER BY ts_rank_cd(search_vector, plainto_tsquery('simple', $4)) DESC
  LIMIT $5
),
combined AS (
  SELECT
    COALESCE(v.id, b.id) AS id,
    COALESCE(v.document_id, b.document_id) AS document_id,
    COALESCE(v.content, b.content) AS content,
    COALESCE(v.metadata, b.metadata) AS metadata,
    (
      COALESCE(1.0 / (60.0 + v.vec_rank), 0.0) +
      COALESCE(1.0 / (60.0 + b.fts_rank), 0.0)
    ) AS rrf_score
  FROM vector_candidates v
  FULL OUTER JOIN bm25_candidates b ON v.id = b.id
)
SELECT id, document_id, content, metadata, rrf_score
FROM combined
ORDER BY rrf_score DESC
LIMIT $6;
""".strip()


class KnowledgeChunkHit(BaseModel):
    id: str
    document_id: str | None = None
    content: str
    metadata: dict[str, Any] = Field(default_factory=dict)
    rrf_score: float = 0.0
    source: str = "postgres_hybrid"


def compute_rrf_score(
    vec_rank: int | None = None,
    fts_rank: int | None = None,
    k: float = RRF_K,
) -> float:
    """Reciprocal Rank Fusion score: sum of 1 / (60 + rank) across retrieval lists."""
    score = 0.0
    if vec_rank is not None and vec_rank >= 1:
        score += 1.0 / (k + float(vec_rank))
    if fts_rank is not None and fts_rank >= 1:
        score += 1.0 / (k + float(fts_rank))
    return score


def deterministic_sandbox_embed(text: str, dims: int = EMBEDDING_DIMENSIONS) -> list[float]:
    """Deterministic unit-normalized 1536-dim embedding via SHA-256 expansion.

    Produces a reproducible L2-normalized vector without calling external APIs.
    """
    normalized = re.sub(r"\s+", " ", text.strip().lower())
    if not normalized:
        vec = [0.0] * dims
        vec[0] = 1.0
        return vec

    tokens = re.findall(r"[\w\u0900-\u097f\u0a80-\u0aff]+", normalized)
    if not tokens:
        tokens = [normalized]

    vec = [0.0] * dims
    # Accumulate token-level SHA-256 projections + full-text SHA-256 projections
    for token in tokens:
        digest = hashlib.sha256(token.encode("utf-8")).digest()
        for block in range(0, 32, 4):
            idx = int.from_bytes(digest[block : block + 2], "big") % dims
            sign = 1.0 if (digest[block + 2] & 1) == 0 else -1.0
            weight = 1.0 + (digest[block + 3] / 255.0)
            vec[idx] += sign * weight

    # Deterministic SHA-256 chain expansion across full normalized text for dense support
    seed = hashlib.sha256(normalized.encode("utf-8")).digest()
    for step in range(48):  # 48 * 32 = 1536 bytes
        block = hashlib.sha256(seed + step.to_bytes(2, "big")).digest()
        for j, byte_val in enumerate(block):
            coord = (step * 32 + j) % dims
            vec[coord] += ((byte_val / 127.5) - 1.0) * 0.15

    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [v / norm for v in vec]


def format_pgvector_literal(embedding: Sequence[float]) -> str:
    return "[" + ",".join(f"{val:.6f}" for val in embedding) + "]"


class QueryEmbedder:
    """Embeds RAG queries into 1536 dimensions via OpenAI or Sandbox SHA-256 expansion."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    async def embed(self, text: str) -> list[float]:
        if (
            self.settings.openai_api_key.strip()
            and not self.settings.voice_sandbox_mode
        ):
            try:
                async with httpx.AsyncClient(timeout=5.0) as client:
                    resp = await client.post(
                        "https://api.openai.com/v1/embeddings",
                        headers={
                            "Authorization": f"Bearer {self.settings.openai_api_key.strip()}",
                            "Content-Type": "application/json",
                        },
                        json={
                            "model": "text-embedding-3-small",
                            "input": text,
                            "dimensions": EMBEDDING_DIMENSIONS,
                        },
                    )
                    if resp.status_code < 400:
                        data = resp.json()
                        emb = data.get("data", [{}])[0].get("embedding")
                        if isinstance(emb, list) and len(emb) == EMBEDDING_DIMENSIONS:
                            return [float(x) for x in emb]
            except Exception as exc:
                logger.warning("OpenAI embedding failed, falling back to deterministic embedder: %s", exc)
        return deterministic_sandbox_embed(text, dims=EMBEDDING_DIMENSIONS)


class HybridRetriever:
    """Sub-30ms tenant-isolated Hybrid RAG (Redis hot facts + pgvector HNSW + BM25 RRF)."""

    def __init__(
        self,
        *,
        settings: Settings,
        pg_pool: Any | None = None,
        redis_client: Any | None = None,
        embedder: QueryEmbedder | None = None,
    ) -> None:
        self.settings = settings
        self.pg_pool = pg_pool
        self.redis_client = redis_client
        self.embedder = embedder or QueryEmbedder(settings)

    @staticmethod
    def hotfacts_key(organization_id: str, agent_id: str | None) -> str:
        return f"hotfacts:{organization_id}:{agent_id or 'global'}"

    async def _check_redis_hotfacts(
        self,
        organization_id: str,
        agent_id: str | None,
        query: str,
        top_k: int,
    ) -> list[KnowledgeChunkHit] | None:
        if self.redis_client is None:
            return None
        key = self.hotfacts_key(organization_id, agent_id)
        try:
            raw = await self.redis_client.get(key)
        except Exception as exc:
            logger.debug("Redis hotfacts read skipped: %s", exc)
            return None
        if not raw:
            return None

        if isinstance(raw, bytes):
            raw = raw.decode("utf-8", errors="ignore")
        try:
            parsed = json.loads(raw)
        except json.JSONDecodeError:
            return None

        items = parsed.get("facts") if isinstance(parsed, dict) else parsed
        if not isinstance(items, list) or not items:
            return None

        query_terms = set(re.findall(r"[\w\u0900-\u097f\u0a80-\u0aff]+", query.lower()))
        scored: list[tuple[float, KnowledgeChunkHit]] = []
        for idx, item in enumerate(items):
            if isinstance(item, str):
                hit = KnowledgeChunkHit(
                    id=f"hotfact-{idx}",
                    document_id=None,
                    content=item,
                    metadata={"hotfact": True},
                    rrf_score=1.0 / (60.0 + idx + 1),
                    source="redis",
                )
            elif isinstance(item, dict) and item.get("content"):
                hit = KnowledgeChunkHit(
                    id=str(item.get("id") or f"hotfact-{idx}"),
                    document_id=item.get("document_id"),
                    content=str(item["content"]),
                    metadata=dict(item.get("metadata") or {"hotfact": True}),
                    rrf_score=float(item.get("rrf_score") or (1.0 / (60.0 + idx + 1))),
                    source="redis",
                )
            else:
                continue

            if query_terms:
                content_terms = set(
                    re.findall(r"[\w\u0900-\u097f\u0a80-\u0aff]+", hit.content.lower())
                )
                overlap = len(query_terms & content_terms)
            else:
                overlap = 0
            scored.append((float(overlap) + hit.rrf_score, hit))

        if not scored:
            return None

        scored.sort(key=lambda pair: pair[0], reverse=True)
        # If query has terms and none overlap with hot facts, fall through to Postgres hybrid RAG
        if query_terms and max(s for s, _ in scored) < 1.0 and self.pg_pool is not None:
            return None
        return [hit for _, hit in scored[:top_k]]

    async def retrieve(
        self,
        *,
        organization_id: str,
        agent_id: str | None,
        query: str,
        top_k: int | None = None,
    ) -> list[KnowledgeChunkHit]:
        if not organization_id or not organization_id.strip():
            raise ValueError("organization_id is strictly required for tenant-isolated RAG")
        cleaned_query = query.strip()
        if not cleaned_query:
            return []

        k = top_k or self.settings.rag_top_k
        t0 = time.perf_counter()

        # 1. Sub-3ms Redis Hot Facts Lookup
        hot_hits = await self._check_redis_hotfacts(
            organization_id=organization_id,
            agent_id=agent_id,
            query=cleaned_query,
            top_k=k,
        )
        if hot_hits:
            elapsed_ms = (time.perf_counter() - t0) * 1000.0
            talknex_rag_latency_ms.labels(source="redis").observe(elapsed_ms)
            return hot_hits

        if self.pg_pool is None:
            return []

        # 2. 1536-dim Query Embedding + Single-Query Postgres Hybrid Retrieval (Vector + BM25 RRF)
        embedding = await self.embedder.embed(cleaned_query)
        vector_literal = format_pgvector_literal(embedding)

        async with self.pg_pool.acquire() as conn:
            rows = await conn.fetch(
                HYBRID_RAG_SQL,
                organization_id,
                agent_id,
                vector_literal,
                cleaned_query,
                self.settings.rag_candidate_limit,
                k,
            )

        hits: list[KnowledgeChunkHit] = []
        for row in rows:
            meta_raw = row["metadata"]
            if isinstance(meta_raw, str):
                try:
                    meta = json.loads(meta_raw)
                except json.JSONDecodeError:
                    meta = {}
            elif isinstance(meta_raw, dict):
                meta = meta_raw
            else:
                meta = {}
            hits.append(
                KnowledgeChunkHit(
                    id=str(row["id"]),
                    document_id=str(row["document_id"]) if row["document_id"] else None,
                    content=str(row["content"]),
                    metadata=meta,
                    rrf_score=float(row["rrf_score"] or 0.0),
                    source="postgres_hybrid",
                )
            )

        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        talknex_rag_latency_ms.labels(source="postgres_hybrid").observe(elapsed_ms)
        return hits
