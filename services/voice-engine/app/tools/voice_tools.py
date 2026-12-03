from __future__ import annotations

import logging
from dataclasses import dataclass, field
from typing import Any, Literal, Protocol

import httpx
from pydantic import BaseModel, Field

from app.config import Settings
from app.rag.hybrid_retriever import HybridRetriever

logger = logging.getLogger("talknex.tools")

VoiceChannelType = Literal["PSTN_SIP", "WHATSAPP", "WEB_WEBRTC"]


class LiveKitSIPClient(Protocol):
    async def transfer_sip_participant(
        self,
        *,
        room_name: str,
        participant_identity: str,
        transfer_to: str,
        play_dialtone: bool = True,
    ) -> dict[str, Any]:
        """Execute SIP REFER via LiveKit SIP service."""


class DefaultLiveKitSIPClient:
    """Thin async wrapper around livekit.api.LiveKitAPI.sip.transfer_sip_participant."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    async def transfer_sip_participant(
        self,
        *,
        room_name: str,
        participant_identity: str,
        transfer_to: str,
        play_dialtone: bool = True,
    ) -> dict[str, Any]:
        from livekit import api  # type: ignore[import-untyped]

        lk_url = self.settings.livekit_url.replace("ws://", "http://").replace(
            "wss://", "https://"
        )
        lk_api = api.LiveKitAPI(
            url=lk_url,
            api_key=self.settings.livekit_api_key,
            api_secret=self.settings.livekit_api_secret,
        )
        try:
            req = api.TransferSIPParticipantRequest(
                room_name=room_name,
                participant_identity=participant_identity,
                transfer_to=transfer_to,
                play_dialtone=play_dialtone,
            )
            await lk_api.sip.transfer_sip_participant(req)
            return {"status": "transferred", "transferTo": transfer_to}
        finally:
            await lk_api.aclose()


@dataclass
class VoiceCallContext:
    call_record_id: str
    organization_id: str
    agent_id: str | None
    room_name: str
    channel: VoiceChannelType
    caller_number: str = ""
    participant_identity: str = "sip-caller"
    transfer_phone_number: str | None = None
    sip_host: str = "sip.tatatelebusiness.com"
    campaign_id: str | None = None
    campaign_lead_id: str | None = None
    should_end_call: bool = False
    ended_reason: str | None = None
    tool_events: list[dict[str, Any]] = field(default_factory=list)


class ToolExecutionResult(BaseModel):
    ok: bool
    tool: str
    message: str
    data: dict[str, Any] = Field(default_factory=dict)


def _format_sip_refer_uri(target_phone: str, sip_host: str) -> str:
    cleaned = target_phone.strip()
    if cleaned.startswith("sip:") or cleaned.startswith("tel:"):
        return cleaned
    return f"tel:{cleaned}" if cleaned.startswith("+") else f"sip:{cleaned}@{sip_host}"


class VoiceToolRegistry:
    """Live function tools invoked during real-time voice conversations."""

    def __init__(
        self,
        *,
        settings: Settings,
        retriever: HybridRetriever,
        sip_client: LiveKitSIPClient | None = None,
        http_client: httpx.AsyncClient | None = None,
    ) -> None:
        self.settings = settings
        self.retriever = retriever
        self.sip_client = sip_client or DefaultLiveKitSIPClient(settings)
        self._external_http = http_client

    def _internal_headers(self) -> dict[str, str]:
        return {
            "X-TalkNex-Internal-Secret": self.settings.internal_service_secret,
            "Content-Type": "application/json",
        }

    async def _post_internal(self, path: str, payload: dict[str, Any]) -> dict[str, Any]:
        url = f"{self.settings.internal_api_url.rstrip('/')}{path}"
        if self._external_http is not None:
            resp = await self._external_http.post(
                url, headers=self._internal_headers(), json=payload
            )
            resp.raise_for_status()
            return resp.json() if resp.content else {"ok": True}

        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(url, headers=self._internal_headers(), json=payload)
            resp.raise_for_status()
            return resp.json() if resp.content else {"ok": True}

    async def lookup_knowledge(
        self, ctx: VoiceCallContext, *, query: str
    ) -> ToolExecutionResult:
        hits = await self.retriever.retrieve(
            organization_id=ctx.organization_id,
            agent_id=ctx.agent_id,
            query=query,
        )
        snippets = [h.content for h in hits]
        ctx.tool_events.append({"tool": "lookup_knowledge", "query": query, "hits": len(hits)})
        return ToolExecutionResult(
            ok=True,
            tool="lookup_knowledge",
            message="\n".join(snippets) if snippets else "No matching knowledge found.",
            data={"chunks": [h.model_dump() for h in hits]},
        )

    async def book_appointment(
        self,
        ctx: VoiceCallContext,
        *,
        customer_name: str,
        preferred_slot: str,
        notes: str = "",
    ) -> ToolExecutionResult:
        payload = {
            "callRecordId": ctx.call_record_id,
            "organizationId": ctx.organization_id,
            "agentId": ctx.agent_id,
            "campaignLeadId": ctx.campaign_lead_id,
            "customerName": customer_name,
            "phoneNumber": ctx.caller_number,
            "preferredSlot": preferred_slot,
            "notes": notes,
        }
        try:
            res = await self._post_internal(
                "/api/v1/internal/voice/tools/book-appointment", payload
            )
        except Exception as exc:
            logger.warning("book_appointment internal hook failed: %s", exc)
            if not self.settings.voice_sandbox_mode:
                return ToolExecutionResult(
                    ok=False,
                    tool="book_appointment",
                    message="Unable to confirm booking right now.",
                    data={"error": str(exc)},
                )
            res = {"sandboxBooked": True, "preferredSlot": preferred_slot}

        ctx.tool_events.append({"tool": "book_appointment", "preferredSlot": preferred_slot})
        return ToolExecutionResult(
            ok=True,
            tool="book_appointment",
            message=f"Appointment scheduled for {preferred_slot}.",
            data=res,
        )

    async def send_whatsapp_brochure(
        self,
        ctx: VoiceCallContext,
        *,
        phone_number: str | None = None,
        template_name: str = "brochure_followup",
    ) -> ToolExecutionResult:
        target = phone_number or ctx.caller_number
        payload = {
            "callRecordId": ctx.call_record_id,
            "organizationId": ctx.organization_id,
            "agentId": ctx.agent_id,
            "phoneNumber": target,
            "templateName": template_name,
        }
        try:
            res = await self._post_internal(
                "/api/v1/internal/voice/tools/send-whatsapp-brochure", payload
            )
        except Exception as exc:
            logger.warning("send_whatsapp_brochure internal hook failed: %s", exc)
            if not self.settings.voice_sandbox_mode:
                return ToolExecutionResult(
                    ok=False,
                    tool="send_whatsapp_brochure",
                    message="Could not send WhatsApp brochure right now.",
                    data={"error": str(exc)},
                )
            res = {"sandboxQueued": True, "phoneNumber": target}

        ctx.tool_events.append({"tool": "send_whatsapp_brochure", "phoneNumber": target})
        return ToolExecutionResult(
            ok=True,
            tool="send_whatsapp_brochure",
            message="WhatsApp brochure has been dispatched.",
            data=res,
        )

    async def transfer_to_human(
        self,
        ctx: VoiceCallContext,
        *,
        reason: str = "Caller requested human representative",
        target_phone: str | None = None,
    ) -> ToolExecutionResult:
        """Transfer active call to a human agent obeying Meta's strict no-PSTN-bridge policy.

        - PSTN_SIP: Executes LiveKit TransferSIPParticipant (Tata SIP REFER) to target phone.
        - WHATSAPP / WEB_WEBRTC: Never bridges onto PSTN; routes via in-browser WebRTC to /app/inbox.
        """
        if ctx.channel == "PSTN_SIP":
            destination = (target_phone or ctx.transfer_phone_number or "").strip()
            if not destination:
                return ToolExecutionResult(
                    ok=False,
                    tool="transfer_to_human",
                    message="No transfer phone number configured for SIP REFER.",
                    data={"channel": ctx.channel, "transferMode": "SIP_REFER"},
                )

            transfer_uri = _format_sip_refer_uri(destination, ctx.sip_host)
            sip_result: dict[str, Any]
            if self.settings.voice_sandbox_mode and isinstance(
                self.sip_client, DefaultLiveKitSIPClient
            ):
                sip_result = {"sandboxRefer": True, "transferTo": transfer_uri}
            else:
                sip_result = await self.sip_client.transfer_sip_participant(
                    room_name=ctx.room_name,
                    participant_identity=ctx.participant_identity,
                    transfer_to=transfer_uri,
                    play_dialtone=True,
                )

            sip_refer_executed = bool(
                self.sip_client is not None and not self.settings.voice_sandbox_mode
            )
            notify_payload = {
                "callRecordId": ctx.call_record_id,
                "organizationId": ctx.organization_id,
                "roomName": ctx.room_name,
                "channel": "PSTN_SIP",
                "transferMode": "SIP_REFER",
                "targetPhone": destination,
                "reason": reason,
                "sipReferExecuted": sip_refer_executed,
            }
            try:
                api_res = await self._post_internal(
                    "/api/v1/internal/voice/tools/transfer-human", notify_payload
                )
            except Exception as exc:
                logger.warning("PSTN transfer audit callback failed: %s", exc)
                api_res = {"notified": False}

            ctx.tool_events.append(
                {
                    "tool": "transfer_to_human",
                    "channel": "PSTN_SIP",
                    "transferMode": "SIP_REFER",
                    "transferTo": transfer_uri,
                }
            )
            return ToolExecutionResult(
                ok=True,
                tool="transfer_to_human",
                message=f"Transferred PSTN call via SIP REFER to {destination}.",
                data={
                    "channel": "PSTN_SIP",
                    "transferMode": "SIP_REFER",
                    "sip": sip_result,
                    "api": api_res,
                },
            )

        # WHATSAPP or WEB_WEBRTC: Strict Meta policy compliance — NEVER call TransferSIPParticipant / PSTN
        webrtc_payload = {
            "callRecordId": ctx.call_record_id,
            "organizationId": ctx.organization_id,
            "roomName": ctx.room_name,
            "channel": ctx.channel,
            "transferMode": "WEBRTC_INBOX",
            "reason": reason,
        }
        try:
            api_res = await self._post_internal(
                "/api/v1/internal/voice/tools/transfer-human", webrtc_payload
            )
        except Exception as exc:
            logger.warning("WebRTC inbox transfer hook failed: %s", exc)
            if not self.settings.voice_sandbox_mode:
                return ToolExecutionResult(
                    ok=False,
                    tool="transfer_to_human",
                    message="Unable to ring portal inbox agent right now.",
                    data={"channel": ctx.channel, "transferMode": "WEBRTC_INBOX", "error": str(exc)},
                )
            api_res = {"sandboxInboxRing": True, "inboxRoute": "/app/inbox"}

        ctx.tool_events.append(
            {
                "tool": "transfer_to_human",
                "channel": ctx.channel,
                "transferMode": "WEBRTC_INBOX",
            }
        )
        return ToolExecutionResult(
            ok=True,
            tool="transfer_to_human",
            message="Connecting you to a live advisor inside the TalkNex WebRTC Inbox.",
            data={
                "channel": ctx.channel,
                "transferMode": "WEBRTC_INBOX",
                "api": api_res,
            },
        )

    async def end_call(
        self, ctx: VoiceCallContext, *, reason: str = "COMPLETED"
    ) -> ToolExecutionResult:
        ctx.should_end_call = True
        ctx.ended_reason = reason
        ctx.tool_events.append({"tool": "end_call", "reason": reason})
        return ToolExecutionResult(
            ok=True,
            tool="end_call",
            message="Call marked for graceful completion.",
            data={"endedReason": reason},
        )

    def tool_schemas(self) -> list[dict[str, Any]]:
        """OpenAI/Groq-compatible function schemas for LLM tool calling."""
        return [
            {
                "type": "function",
                "function": {
                    "name": "lookup_knowledge",
                    "description": "Search the client knowledge base for pricing, specs, policies, or FAQs.",
                    "parameters": {
                        "type": "object",
                        "properties": {"query": {"type": "string"}},
                        "required": ["query"],
                    },
                },
            },
            {
                "type": "function",
                "function": {
                    "name": "book_appointment",
                    "description": "Book a site visit, product demo, or consultation slot.",
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "customer_name": {"type": "string"},
                            "preferred_slot": {"type": "string"},
                            "notes": {"type": "string"},
                        },
                        "required": ["customer_name", "preferred_slot"],
                    },
                },
            },
            {
                "type": "function",
                "function": {
                    "name": "send_whatsapp_brochure",
                    "description": "Send project brochure or confirmation message to the caller on WhatsApp.",
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "phone_number": {"type": "string"},
                            "template_name": {"type": "string"},
                        },
                    },
                },
            },
            {
                "type": "function",
                "function": {
                    "name": "transfer_to_human",
                    "description": "Transfer the live call to a human sales or support representative.",
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "reason": {"type": "string"},
                            "target_phone": {"type": "string"},
                        },
                        "required": ["reason"],
                    },
                },
            },
            {
                "type": "function",
                "function": {
                    "name": "end_call",
                    "description": "Gracefully end the voice call once the conversation is finished.",
                    "parameters": {
                        "type": "object",
                        "properties": {"reason": {"type": "string"}},
                    },
                },
            },
        ]
