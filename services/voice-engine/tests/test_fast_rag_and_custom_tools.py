from __future__ import annotations

import json
from typing import Any

import pytest

from app.config import Settings
from app.rag.hybrid_retriever import HybridRetriever
from app.tools.voice_tools import VoiceCallContext, VoiceToolRegistry


class _FakeRedis:
    def __init__(self) -> None:
        self.store: dict[str, str] = {}

    async def get(self, key: str) -> bytes | None:
        val = self.store.get(key)
        return val.encode("utf-8") if val is not None else None

    async def set(self, key: str, value: str, ex: int | None = None) -> None:
        self.store[key] = value

    async def incr(self, key: str) -> int:
        nxt = int(self.store.get(key, "0")) + 1
        self.store[key] = str(nxt)
        return nxt


class _FakePgConn:
    def __init__(self, rows: list[dict[str, Any]], counter: list[int]) -> None:
        self._rows = rows
        self._counter = counter

    async def fetch(self, *_args: Any) -> list[dict[str, Any]]:
        self._counter[0] += 1
        return list(self._rows)


class _FakePgPool:
    def __init__(self, rows: list[dict[str, Any]]) -> None:
        self.rows = rows
        self.query_count = [0]

    def acquire(self) -> Any:
        pool = self

        class _Ctx:
            async def __aenter__(self) -> _FakePgConn:
                return _FakePgConn(pool.rows, pool.query_count)

            async def __aexit__(self, *_exc: Any) -> None:
                return None

        return _Ctx()


@pytest.mark.asyncio
async def test_fast_redis_rag_cache_hit_and_o1_ragver_invalidation() -> None:
    redis = _FakeRedis()
    pg_pool = _FakePgPool(
        [
            {
                "id": "chunk-1",
                "document_id": "doc-1",
                "content": "Standard delivery takes 3 to 5 business days across India.",
                "metadata": json.dumps({"title": "Shipping Policy"}),
                "rrf_score": 0.032,
            }
        ]
    )
    settings = Settings(voice_sandbox_mode=True)
    retriever = HybridRetriever(settings=settings, pg_pool=pg_pool, redis_client=redis)

    # 1. Cold query hits Postgres once and writes versioned Redis cache
    hits_1 = await retriever.retrieve(
        organization_id="org-1",
        agent_id="agent-1",
        query="What is your delivery timeline?",
    )
    assert len(hits_1) == 1
    assert hits_1[0].source == "postgres_hybrid"
    assert pg_pool.query_count[0] == 1

    # 2. Repeat query returns from Redis in <5ms with ZERO Postgres query
    hits_2 = await retriever.retrieve(
        organization_id="org-1",
        agent_id="agent-1",
        query="  what   is your delivery timeline? ",
    )
    assert len(hits_2) == 1
    assert hits_2[0].source == "redis_cache"
    assert pg_pool.query_count[0] == 1
    assert retriever.cache_hit_rate == 0.5

    # 3. O(1) KB update increments ragver:{org} -> instant cache invalidation without KEYS *
    await redis.incr("ragver:org-1")
    pg_pool.rows = [
        {
            "id": "chunk-2",
            "document_id": "doc-2",
            "content": "Express delivery takes 24 hours in metro cities.",
            "metadata": json.dumps({"title": "Updated Shipping"}),
            "rrf_score": 0.04,
        }
    ]
    hits_3 = await retriever.retrieve(
        organization_id="org-1",
        agent_id="agent-1",
        query="What is your delivery timeline?",
    )
    assert len(hits_3) == 1
    assert "24 hours" in hits_3[0].content
    assert pg_pool.query_count[0] == 2


class _FakeHttpResponse:
    def __init__(self, payload: dict[str, Any]) -> None:
        self._payload = payload
        self.content = json.dumps(payload).encode("utf-8")

    def raise_for_status(self) -> None:
        return None

    def json(self) -> dict[str, Any]:
        return self._payload


class _FakeHttpClient:
    def __init__(self) -> None:
        self.posts: list[tuple[str, dict[str, Any]]] = []

    async def get(self, url: str, **_kwargs: Any) -> _FakeHttpResponse:
        assert "/api/v1/internal/voice/agent-tools" in url
        return _FakeHttpResponse(
            {
                "tools": [
                    {
                        "id": "tool-1",
                        "name": "check_order_status",
                        "displayName": "Shopify Order Status",
                        "description": "Look up customer Shopify order status and tracking.",
                        "parametersSchema": {
                            "type": "object",
                            "properties": {"order_id": {"type": "string"}},
                            "required": ["order_id"],
                        },
                    }
                ]
            }
        )

    async def post(self, url: str, **kwargs: Any) -> _FakeHttpResponse:
        payload = kwargs.get("json") or {}
        self.posts.append((url, payload))
        return _FakeHttpResponse(
            {
                "ok": True,
                "toolName": payload.get("toolName"),
                "durationMs": 142,
                "data": {"order_number": "1042", "fulfillment_status": "fulfilled"},
                "summaryText": '{"order_number":"1042","fulfillment_status":"fulfilled"}',
            }
        )


@pytest.mark.asyncio
async def test_dynamic_custom_api_tool_loaded_and_executed_with_verified_caller_phone() -> None:
    settings = Settings(voice_sandbox_mode=True)
    retriever = HybridRetriever(settings=settings)
    fake_http = _FakeHttpClient()
    registry = VoiceToolRegistry(
        settings=settings,
        retriever=retriever,
        http_client=fake_http,  # type: ignore[arg-type]
    )
    ctx = VoiceCallContext(
        call_record_id="call-99",
        organization_id="org-1",
        agent_id="agent-1",
        room_name="wa-convoza-99",
        channel="WHATSAPP",
        caller_number="+919876543210",
    )

    loaded = await registry.load_custom_tools(ctx)
    assert len(loaded) == 1
    assert loaded[0]["name"] == "check_order_status"

    schemas = registry.tool_schemas(ctx)
    names = [s["function"]["name"] for s in schemas]
    assert "check_order_status" in names

    res = await registry.execute_custom_tool(
        ctx,
        tool_name="check_order_status",
        arguments={"order_id": "1042"},
    )
    assert res.ok is True
    assert "fulfilled" in res.message
    assert fake_http.posts[0][1]["callerPhone"] == "+919876543210"
    assert fake_http.posts[0][1]["channel"] == "WHATSAPP_VOICE"

