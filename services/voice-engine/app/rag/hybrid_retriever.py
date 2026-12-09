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


def normalize_rag_query(text: str) -> str:
    """Normalize query text for deterministic Redis cache keys across voice & chat."""
    return re.sub(r"\s+", " ", (text or "").strip().lower())


def rag_query_hash(text: str) -> str:
    return hashlib.sha256(normalize_rag_query(text).encode("utf-8")).hexdigest()


def _supports_http2() -> bool:
    try:
        import importlib.util

        return importlib.util.find_spec("h2") is not None
    except Exception:
        return False


class QueryEmbedder:
    """Embeds RAG queries into 1536 dimensions via OpenAI (persistent keep-alive pool) or Sandbox SHA-256 expansion."""

    def __init__(self, settings: Settings, redis_client: Any | None = None) -> None:
        self.settings = settings
        self.redis_client = redis_client
        self._http_client: httpx.AsyncClient | None = None

    def _get_http_client(self) -> httpx.AsyncClient:
        if self._http_client is None or self._http_client.is_closed:
            self._http_client = httpx.AsyncClient(
                http2=_supports_http2(),
                timeout=httpx.Timeout(5.0, connect=2.5),
                limits=httpx.Limits(
                    max_connections=40,
                    max_keepalive_connections=20,
                    keepalive_expiry=60.0,
                ),
            )
        return self._http_client

    async def aclose(self) -> None:
        if self._http_client is not None and not self._http_client.is_closed:
            await self._http_client.aclose()
            self._http_client = None

    async def embed(self, text: str) -> list[float]:
        emb_key = f"ragemb:{rag_query_hash(text)}"
        if self.redis_client is not None:
            try:
                cached = await self.redis_client.get(emb_key)
                if cached:
                    if isinstance(cached, bytes):
                        cached = cached.decode("utf-8", errors="ignore")
                    parsed = json.loads(cached)
                    if isinstance(parsed, list) and len(parsed) == EMBEDDING_DIMENSIONS:
                        return [float(x) for x in parsed]
            except Exception as exc:
                logger.debug("Redis embedding cache read skipped: %s", exc)

        vec: list[float] | None = None
        if (
            self.settings.openai_api_key.strip()
            and not self.settings.voice_sandbox_mode
        ):
            try:
                client = self._get_http_client()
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
                        vec = [float(x) for x in emb]
            except Exception as exc:
                logger.warning("OpenAI embedding failed, falling back to deterministic embedder: %s", exc)

        if vec is None:
            vec = deterministic_sandbox_embed(text, dims=EMBEDDING_DIMENSIONS)

        if self.redis_client is not None:
            try:
                await self.redis_client.set(emb_key, json.dumps(vec), ex=3600)
            except Exception as exc:
                logger.debug("Redis embedding cache write skipped: %s", exc)

        return vec


class HybridRetriever:
    """Sub-30ms tenant-isolated Hybrid RAG (O(1) versioned Redis cache + hot facts + pgvector HNSW + BM25 RRF)."""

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
        self.embedder = embedder or QueryEmbedder(settings, redis_client=redis_client)
        if self.embedder.redis_client is None and redis_client is not None:
            self.embedder.redis_client = redis_client
        self._cache_hits = 0
        self._cache_misses = 0

    @property
    def cache_hit_rate(self) -> float:
        total = self._cache_hits + self._cache_misses
        if total <= 0:
            return 0.0
        return round(self._cache_hits / float(total), 4)

    @staticmethod
    def hotfacts_key(organization_id: str, agent_id: str | None) -> str:
        return f"hotfacts:{organization_id}:{agent_id or 'global'}"

    @staticmethod
    def version_key(organization_id: str) -> str:
        return f"ragver:{organization_id}"

    @staticmethod
    def query_cache_key(
        organization_id: str,
        agent_id: str | None,
        version: str,
        query: str,
    ) -> str:
        return f"ragq:{organization_id}:{agent_id or 'global'}:{version}:{rag_query_hash(query)}"

    async def aclose(self) -> None:
        await self.embedder.aclose()

    async def _get_tenant_rag_version(self, organization_id: str) -> str:
        if self.redis_client is None:
            return "0"
        try:
            raw = await self.redis_client.get(self.version_key(organization_id))
            if not raw:
                return "0"
            if isinstance(raw, bytes):
                raw = raw.decode("utf-8", errors="ignore")
            return str(raw).strip() or "0"
        except Exception as exc:
            logger.debug("Redis ragver read skipped: %s", exc)
            return "0"

    async def _get_cached_query_hits(
        self,
        organization_id: str,
        agent_id: str | None,
        version: str,
        query: str,
        top_k: int,
    ) -> list[KnowledgeChunkHit] | None:
        if self.redis_client is None:
            return None
        key = self.query_cache_key(organization_id, agent_id, version, query)
        try:
            raw = await self.redis_client.get(key)
            if not raw:
                return None
            if isinstance(raw, bytes):
                raw = raw.decode("utf-8", errors="ignore")
            parsed = json.loads(raw)
            if not isinstance(parsed, list):
                return None
            hits: list[KnowledgeChunkHit] = []
            for item in parsed[:top_k]:
                if isinstance(item, dict) and item.get("content"):
                    hits.append(
                        KnowledgeChunkHit(
                            id=str(item.get("id") or ""),
                            document_id=item.get("document_id"),
                            content=str(item["content"]),
                            metadata=dict(item.get("metadata") or {}),
                            rrf_score=float(item.get("rrf_score") or 0.0),
                            source="redis_cache",
                        )
                    )
            return hits
        except Exception as exc:
            logger.debug("Redis RAG query cache read skipped: %s", exc)
            return None

    async def _set_cached_query_hits(
        self,
        organization_id: str,
        agent_id: str | None,
        version: str,
        query: str,
        hits: list[KnowledgeChunkHit],
    ) -> None:
        if self.redis_client is None:
            return
        key = self.query_cache_key(organization_id, agent_id, version, query)
        payload = [
            {
                "id": h.id,
                "document_id": h.document_id,
                "content": h.content,
                "metadata": h.metadata,
                "rrf_score": h.rrf_score,
            }
            for h in hits
        ]
        try:
            await self.redis_client.set(key, json.dumps(payload), ex=900)
        except Exception as exc:
            logger.debug("Redis RAG query cache write skipped: %s", exc)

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

        # 0. Sub-5ms O(1) Versioned Redis Query Result Cache (invalidated via INCR ragver:{org})
        rag_version = await self._get_tenant_rag_version(organization_id)
        cached_hits = await self._get_cached_query_hits(
            organization_id=organization_id,
            agent_id=agent_id,
            version=rag_version,
            query=cleaned_query,
            top_k=k,
        )
        if cached_hits is not None:
            self._cache_hits += 1
            elapsed_ms = (time.perf_counter() - t0) * 1000.0
            talknex_rag_latency_ms.labels(source="redis").observe(elapsed_ms)
            return cached_hits

        # 1. Sub-3ms Redis Hot Facts Lookup
        hot_hits = await self._check_redis_hotfacts(
            organization_id=organization_id,
            agent_id=agent_id,
            query=cleaned_query,
            top_k=k,
        )
        if hot_hits:
            self._cache_hits += 1
            elapsed_ms = (time.perf_counter() - t0) * 1000.0
            talknex_rag_latency_ms.labels(source="redis").observe(elapsed_ms)
            return hot_hits

        self._cache_misses += 1
        if self.pg_pool is None:
            return []

        # 2. 1536-dim Query Embedding (Redis-cached) + Single-Query Postgres Hybrid Retrieval (Vector + BM25 RRF)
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

        await self._set_cached_query_hits(
            organization_id=organization_id,
            agent_id=agent_id,
            version=rag_version,
            query=cleaned_query,
            hits=hits,
        )
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        talknex_rag_latency_ms.labels(source="postgres_hybrid").observe(elapsed_ms)
        return hits
