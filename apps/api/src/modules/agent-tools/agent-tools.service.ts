import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException
} from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { EncryptionService } from '../../infrastructure/crypto/encryption.service';
import {
  assertSafePublicUrl,
  resolveAndAssertSafePublicUrl,
  pinnedSingleFetch,
  DnsLookupFn,
  ResolvedSafeUrl
} from '../webhooks/ssrf.util';
import {
  AgentToolChannel,
  CreateAgentApiToolDto,
  TestAgentApiToolDto,
  UpdateAgentApiToolDto
} from './dto/agent-tools.dto';

const MAX_RESPONSE_BYTES = 64 * 1024;
const MAX_FORMATTED_CHARS = 1500;

const RESERVED_BUILTIN_TOOL_NAMES = new Set([
  'search_knowledge_base',
  'book_appointment',
  'capture_qualified_lead',
  'schedule_callback',
  'send_whatsapp_brochure',
  'transfer_to_human',
  'end_call_gracefully'
]);

const DEFAULT_SHOPIFY_RESPONSE_FIELDS = [
  'name',
  'order_number',
  'financial_status',
  'fulfillment_status',
  'total_price',
  'currency',
  'created_at',
  'fulfillments.0.tracking_number',
  'fulfillments.0.tracking_url',
  'fulfillments.0.shipment_status'
];

const DEFAULT_WOO_RESPONSE_FIELDS = [
  'number',
  'status',
  'total',
  'currency',
  'date_created',
  'shipping_total',
  'tracking_number',
  'tracking_url'
];

export interface PublicAgentApiToolView {
  id: string;
  organizationId: string;
  agentId: string | null;
  name: string;
  displayName: string;
  description: string;
  presetType: string;
  httpMethod: string;
  endpointUrl: string;
  authType: string;
  authHeaderName: string | null;
  hasAuthSecret: boolean;
  parametersSchema: Record<string, unknown>;
  responseFields: string[];
  requireVerifiedPhone: boolean;
  timeoutMs: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AgentToolExecutionResult {
  ok: boolean;
  toolName: string;
  displayName: string;
  statusCode: number | null;
  durationMs: number;
  data?: Record<string, unknown>;
  summaryText: string;
  error?: string;
}

export function extractLast10Digits(phone?: string | null): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 7) return '';
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function maskPhoneNumber(phone?: string | null): string | null {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length <= 4) return '****';
  return `${digits.slice(0, 2)}******${digits.slice(-4)}`;
}

const FORBIDDEN_PATH_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function getValueByPath(obj: unknown, pathExpr: string): unknown {
  if (!obj || typeof obj !== 'object') return undefined;
  const parts = pathExpr.split('.').filter(Boolean);
  let cur: unknown = obj;
  for (const part of parts) {
    if (FORBIDDEN_PATH_KEYS.has(part)) return undefined;
    if (cur === null || cur === undefined) return undefined;
    if (Array.isArray(cur)) {
      const idx = Number(part);
      if (!Number.isInteger(idx) || idx < 0 || idx >= cur.length) return undefined;
      cur = cur[idx];
    } else if (typeof cur === 'object') {
      if (!Object.prototype.hasOwnProperty.call(cur, part)) return undefined;
      cur = (cur as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return cur;
}

function collectCandidatePhones(record: unknown): string[] {
  if (!record || typeof record !== 'object') return [];
  const paths = [
    'phone',
    'mobile',
    'mobile_number',
    'phone_number',
    'contact_phone',
    'customer_phone',
    'billing.phone',
    'shipping.phone',
    'customer.phone',
    'shipping_address.phone',
    'billing_address.phone',
    'customer.default_address.phone'
  ];
  const found: string[] = [];
  for (const p of paths) {
    const val = getValueByPath(record, p);
    if (typeof val === 'string' || typeof val === 'number') {
      const d = extractLast10Digits(String(val));
      if (d.length >= 10) found.push(d);
    }
  }
  return Array.from(new Set(found));
}

function extractPrimaryRecord(parsed: unknown): Record<string, unknown> | null {
  if (!parsed) return null;
  if (Array.isArray(parsed)) {
    const first = parsed[0];
    return first && typeof first === 'object' ? (first as Record<string, unknown>) : null;
  }
  if (typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.orders)) {
      const first = obj.orders[0];
      return first && typeof first === 'object' ? (first as Record<string, unknown>) : null;
    }
    if (obj.order && typeof obj.order === 'object') {
      return obj.order as Record<string, unknown>;
    }
    if (Array.isArray(obj.data) && obj.data[0] && typeof obj.data[0] === 'object') {
      return obj.data[0] as Record<string, unknown>;
    }
    if (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)) {
      return obj.data as Record<string, unknown>;
    }
    return obj;
  }
  return null;
}

function normalizeStoreHost(rawDomain: string): string {
  const cleaned = rawDomain
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .trim();
  if (!cleaned || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(cleaned)) {
    throw new BadRequestException('Please enter a valid store domain (for example, mystore.myshopify.com)');
  }
  return cleaned;
}

@Injectable()
export class AgentToolsService {
  private readonly logger = new Logger(AgentToolsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly encryptionService: EncryptionService
  ) {}

  private toPublicView(row: any): PublicAgentApiToolView {
    return {
      id: row.id,
      organizationId: row.organizationId,
      agentId: row.agentId ?? null,
      name: row.name,
      displayName: row.displayName,
      description: row.description,
      presetType: row.presetType,
      httpMethod: row.httpMethod,
      endpointUrl: row.endpointUrl,
      authType: row.authType,
      authHeaderName: row.authHeaderName ?? null,
      hasAuthSecret: Boolean(row.encryptedAuthSecret),
      parametersSchema:
        row.parametersSchema && typeof row.parametersSchema === 'object'
          ? (row.parametersSchema as Record<string, unknown>)
          : {},
      responseFields: Array.isArray(row.responseFields) ? row.responseFields : [],
      requireVerifiedPhone: Boolean(row.requireVerifiedPhone),
      timeoutMs: Number(row.timeoutMs || 4000),
      isActive: Boolean(row.isActive),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    };
  }

  private async verifyAgentOwnership(organizationId: string, agentId?: string | null) {
    if (!agentId) return;
    const agent = await this.prisma.voiceAgent.findFirst({
      where: { id: agentId, organizationId }
    });
    if (!agent) {
      throw new NotFoundException('Selected voice agent was not found in your workspace');
    }
  }

  private validateTemplateUrl(rawUrl: string): string {
    const trimmed = (rawUrl || '').trim();
    if (!trimmed) {
      throw new BadRequestException('Endpoint URL is required');
    }
    const sampleUrl = trimmed.replace(/\{\{[a-zA-Z0-9_]+\}\}/g, 'sample');
    let parsed: URL;
    try {
      parsed = new URL(sampleUrl);
    } catch {
      throw new BadRequestException('Endpoint URL must be a valid http or https URL');
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new BadRequestException('Endpoint URL must start with https:// or http://');
    }
    if (parsed.username || parsed.password) {
      throw new BadRequestException('Embedded credentials in Endpoint URL are not allowed');
    }
    return trimmed;
  }

  private resolvePresetDefaults(dto: CreateAgentApiToolDto) {
    const preset = dto.presetType || 'CUSTOM_REST';

    if (preset === 'SHOPIFY_ORDER_LOOKUP') {
      const host = dto.storeDomain ? normalizeStoreHost(dto.storeDomain) : '';
      const endpointUrl =
        dto.endpointUrl?.trim() ||
        (host ? `https://${host}/admin/api/2025-01/orders.json?status=any&name={{order_id}}` : '');
      if (!endpointUrl) {
        throw new BadRequestException('Store domain or Shopify orders URL is required');
      }
      return {
        presetType: preset,
        name: dto.name?.trim() || 'check_order_status',
        displayName: dto.displayName?.trim() || 'Shopify Order Status',
        description:
          dto.description?.trim() ||
          'Look up live Shopify order status, payment status, and shipping tracking number using the customer order number.',
        httpMethod: dto.httpMethod || 'GET',
        endpointUrl: this.validateTemplateUrl(endpointUrl),
        authType: dto.authType || 'API_KEY_HEADER',
        authHeaderName: dto.authHeaderName?.trim() || 'X-Shopify-Access-Token',
        parametersSchema: dto.parametersSchema || {
          type: 'object',
          properties: {
            order_id: {
              type: 'string',
              description: 'Customer order number, e.g. 1042 or #1042'
            }
          },
          required: ['order_id']
        },
        responseFields:
          dto.responseFields && dto.responseFields.length > 0
            ? dto.responseFields
            : DEFAULT_SHOPIFY_RESPONSE_FIELDS
      };
    }

    if (preset === 'WOOCOMMERCE_ORDER_LOOKUP') {
      const host = dto.storeDomain ? normalizeStoreHost(dto.storeDomain) : '';
      const endpointUrl =
        dto.endpointUrl?.trim() ||
        (host ? `https://${host}/wp-json/wc/v3/orders?search={{order_id}}` : '');
      if (!endpointUrl) {
        throw new BadRequestException('Store domain or WooCommerce orders URL is required');
      }
      return {
        presetType: preset,
        name: dto.name?.trim() || 'check_order_status',
        displayName: dto.displayName?.trim() || 'WooCommerce Order Status',
        description:
          dto.description?.trim() ||
          'Look up live WooCommerce order status, total amount, and shipping tracking details using the customer order number.',
        httpMethod: dto.httpMethod || 'GET',
        endpointUrl: this.validateTemplateUrl(endpointUrl),
        authType: dto.authType || 'BASIC',
        authHeaderName: dto.authHeaderName?.trim() || null,
        parametersSchema: dto.parametersSchema || {
          type: 'object',
          properties: {
            order_id: {
              type: 'string',
              description: 'Customer order number, e.g. 4821'
            }
          },
          required: ['order_id']
        },
        responseFields:
          dto.responseFields && dto.responseFields.length > 0
            ? dto.responseFields
            : DEFAULT_WOO_RESPONSE_FIELDS
      };
    }

    const name = (dto.name || '').trim().toLowerCase();
    if (!name || !/^[a-z][a-z0-9_]{1,47}$/.test(name)) {
      throw new BadRequestException(
        'Tool name must start with a letter and use only lowercase letters, numbers, or underscores'
      );
    }
    return {
      presetType: 'CUSTOM_REST',
      name,
      displayName: dto.displayName?.trim() || name.replace(/_/g, ' '),
      description:
        dto.description?.trim() ||
        'Look up live customer information from the connected business system.',
      httpMethod: dto.httpMethod || 'GET',
      endpointUrl: this.validateTemplateUrl(dto.endpointUrl || ''),
      authType: dto.authType || 'NONE',
      authHeaderName: dto.authHeaderName?.trim() || null,
      parametersSchema: dto.parametersSchema || {
        type: 'object',
        properties: {
          order_id: {
            type: 'string',
            description: 'Order ID, ticket ID, or reference number provided by the customer'
          }
        },
        required: []
      },
      responseFields: (dto.responseFields || []).map((f) => f.trim()).filter(Boolean)
    };
  }

  async listTools(organizationId: string, agentId?: string): Promise<PublicAgentApiToolView[]> {
    const rows = await this.prisma.agentApiTool.findMany({
      where: {
        organizationId,
        ...(agentId ? { OR: [{ agentId }, { agentId: null }] } : {})
      },
      orderBy: { createdAt: 'desc' }
    });
    return rows.map((r) => this.toPublicView(r));
  }

  async createTool(
    organizationId: string,
    dto: CreateAgentApiToolDto
  ): Promise<PublicAgentApiToolView> {
    await this.verifyAgentOwnership(organizationId, dto.agentId);
    const resolved = this.resolvePresetDefaults(dto);

    if (RESERVED_BUILTIN_TOOL_NAMES.has(resolved.name)) {
      throw new BadRequestException(`Tool name '${resolved.name}' is reserved for built-in actions`);
    }

    const existing = await this.prisma.agentApiTool.findUnique({
      where: {
        organizationId_name: {
          organizationId,
          name: resolved.name
        }
      }
    });
    if (existing) {
      throw new ConflictException(`A live lookup named '${resolved.name}' already exists in this workspace`);
    }

    const encryptedAuthSecret = dto.authSecret?.trim()
      ? this.encryptionService.encrypt(dto.authSecret.trim())
      : null;

    const timeoutMs = Math.max(1000, Math.min(8000, Number(dto.timeoutMs || 4000)));
    const created = await this.prisma.agentApiTool.create({
      data: {
        organizationId,
        agentId: dto.agentId ?? null,
        name: resolved.name,
        displayName: resolved.displayName,
        description: resolved.description,
        presetType: resolved.presetType,
        httpMethod: resolved.httpMethod,
        endpointUrl: resolved.endpointUrl,
        authType: resolved.authType,
        authHeaderName: resolved.authHeaderName,
        encryptedAuthSecret,
        parametersSchema: resolved.parametersSchema as any,
        responseFields: resolved.responseFields,
        requireVerifiedPhone: dto.requireVerifiedPhone ?? true,
        timeoutMs,
        isActive: dto.isActive ?? true
      }
    });

    return this.toPublicView(created);
  }

  async updateTool(
    organizationId: string,
    toolId: string,
    dto: UpdateAgentApiToolDto
  ): Promise<PublicAgentApiToolView> {
    const existing = await this.prisma.agentApiTool.findFirst({
      where: { id: toolId, organizationId }
    });
    if (!existing) {
      throw new NotFoundException('Live lookup tool not found');
    }
    if (dto.agentId !== undefined) {
      await this.verifyAgentOwnership(organizationId, dto.agentId);
    }

    const data: Record<string, unknown> = {};
    if (dto.agentId !== undefined) data.agentId = dto.agentId;
    if (dto.displayName !== undefined) data.displayName = dto.displayName.trim();
    if (dto.description !== undefined) data.description = dto.description.trim();
    if (dto.httpMethod !== undefined) data.httpMethod = dto.httpMethod;
    if (dto.endpointUrl !== undefined) data.endpointUrl = this.validateTemplateUrl(dto.endpointUrl);
    if (dto.authType !== undefined) data.authType = dto.authType;
    if (dto.authHeaderName !== undefined) data.authHeaderName = dto.authHeaderName?.trim() || null;
    if (dto.authSecret !== undefined) {
      data.encryptedAuthSecret = dto.authSecret.trim()
        ? this.encryptionService.encrypt(dto.authSecret.trim())
        : null;
    }
    if (dto.parametersSchema !== undefined) data.parametersSchema = dto.parametersSchema;
    if (dto.responseFields !== undefined) {
      data.responseFields = dto.responseFields.map((f) => f.trim()).filter(Boolean);
    }
    if (dto.requireVerifiedPhone !== undefined) data.requireVerifiedPhone = dto.requireVerifiedPhone;
    if (dto.timeoutMs !== undefined) {
      data.timeoutMs = Math.max(1000, Math.min(8000, Number(dto.timeoutMs)));
    }
    if (dto.isActive !== undefined) data.isActive = dto.isActive;

    const updated = await this.prisma.agentApiTool.update({
      where: { id: existing.id },
      data: data as any
    });

    return this.toPublicView(updated);
  }

  async deleteTool(organizationId: string, toolId: string): Promise<{ deleted: true; id: string }> {
    const existing = await this.prisma.agentApiTool.findFirst({
      where: { id: toolId, organizationId }
    });
    if (!existing) {
      throw new NotFoundException('Live lookup tool not found');
    }
    await this.prisma.agentApiTool.delete({ where: { id: existing.id } });
    return { deleted: true, id: existing.id };
  }

  async getRuntimeToolDefinitionsForAgent(organizationId: string, agentId?: string | null) {
    const rows = await this.prisma.agentApiTool.findMany({
      where: {
        organizationId,
        isActive: true,
        ...(agentId ? { OR: [{ agentId }, { agentId: null }] } : {})
      },
      orderBy: { createdAt: 'asc' },
      take: 15
    });

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      displayName: row.displayName,
      description: row.description,
      presetType: row.presetType,
      parametersSchema:
        row.parametersSchema && typeof row.parametersSchema === 'object'
          ? (row.parametersSchema as Record<string, unknown>)
          : { type: 'object', properties: {} },
      requireVerifiedPhone: row.requireVerifiedPhone,
      timeoutMs: row.timeoutMs
    }));
  }

  async testTool(
    organizationId: string,
    toolId: string,
    dto: TestAgentApiToolDto,
    options?: { dnsLookup?: DnsLookupFn; fetchImpl?: typeof fetch }
  ): Promise<AgentToolExecutionResult> {
    const tool = await this.prisma.agentApiTool.findFirst({
      where: { id: toolId, organizationId }
    });
    if (!tool) {
      throw new NotFoundException('Live lookup tool not found');
    }
    return this.executeToolRecord(tool, {
      arguments: dto.arguments || {},
      callerPhone: dto.callerPhone || '',
      channel: 'WHATSAPP_CHAT',
      dnsLookup: options?.dnsLookup,
      fetchImpl: options?.fetchImpl
    });
  }

  async executeToolForCaller(params: {
    organizationId: string;
    agentId?: string | null;
    toolName: string;
    arguments?: Record<string, unknown>;
    callerPhone?: string | null;
    channel: AgentToolChannel;
    dnsLookup?: DnsLookupFn;
    fetchImpl?: typeof fetch;
  }): Promise<AgentToolExecutionResult> {
    const tool = await this.prisma.agentApiTool.findFirst({
      where: {
        organizationId: params.organizationId,
        name: params.toolName,
        isActive: true,
        ...(params.agentId ? { OR: [{ agentId: params.agentId }, { agentId: null }] } : {})
      }
    });

    if (!tool) {
      return {
        ok: false,
        toolName: params.toolName,
        displayName: params.toolName,
        statusCode: null,
        durationMs: 0,
        summaryText: 'The requested lookup is not enabled for this workspace.',
        error: 'TOOL_NOT_FOUND'
      };
    }

    return this.executeToolRecord(tool, {
      arguments: params.arguments || {},
      callerPhone: params.callerPhone || '',
      channel: params.channel,
      dnsLookup: params.dnsLookup,
      fetchImpl: params.fetchImpl
    });
  }

  private async writeAuditLog(params: {
    organizationId: string;
    toolId: string;
    channel: AgentToolChannel;
    callerPhone?: string | null;
    statusCode: number | null;
    ok: boolean;
    durationMs: number;
    errorSummary?: string | null;
  }) {
    try {
      await this.prisma.agentApiToolLog.create({
        data: {
          organizationId: params.organizationId,
          toolId: params.toolId,
          channel: params.channel,
          callerPhoneMasked: maskPhoneNumber(params.callerPhone),
          statusCode: params.statusCode,
          ok: params.ok,
          durationMs: params.durationMs,
          errorSummary: params.errorSummary ? params.errorSummary.slice(0, 300) : null
        }
      });
    } catch (err) {
      this.logger.warn(
        `Failed to record agent_api_tool_logs entry: ${err instanceof Error ? err.message : err}`
      );
    }
  }

  private async executeToolRecord(
    tool: any,
    params: {
      arguments: Record<string, unknown>;
      callerPhone: string;
      channel: AgentToolChannel;
      dnsLookup?: DnsLookupFn;
      fetchImpl?: typeof fetch;
    }
  ): Promise<AgentToolExecutionResult> {
    const startMs = Date.now();
    const verifiedPhoneRaw = String(params.callerPhone || '').trim();
    const verifiedPhone10 = extractLast10Digits(verifiedPhoneRaw);

    if (tool.requireVerifiedPhone && verifiedPhone10.length < 10) {
      const durationMs = Date.now() - startMs;
      await this.writeAuditLog({
        organizationId: tool.organizationId,
        toolId: tool.id,
        channel: params.channel,
        callerPhone: verifiedPhoneRaw,
        statusCode: null,
        ok: false,
        durationMs,
        errorSummary: 'MISSING_VERIFIED_CALLER_PHONE'
      });
      return {
        ok: false,
        toolName: tool.name,
        displayName: tool.displayName,
        statusCode: null,
        durationMs,
        summaryText:
          'I can only verify order or account details when you contact us from your registered phone number.',
        error: 'MISSING_VERIFIED_CALLER_PHONE'
      };
    }

    // Build safe template variables: caller_phone & caller_phone_10 ALWAYS come from verified caller identity (never LLM prompt!)
    const safeArgs: Record<string, string> = {};
    for (const [key, val] of Object.entries(params.arguments || {})) {
      if (key === 'caller_phone' || key === 'caller_phone_10') continue;
      if (val !== undefined && val !== null) {
        safeArgs[key] = String(val).trim().slice(0, 120);
      }
    }
    safeArgs.caller_phone = verifiedPhoneRaw;
    safeArgs.caller_phone_10 = verifiedPhone10;

    const resolvedUrl = String(tool.endpointUrl).replace(
      /\{\{([a-zA-Z0-9_]+)\}\}/g,
      (_match, varName: string) => encodeURIComponent(safeArgs[varName] || '')
    );

    let resolvedTarget: ResolvedSafeUrl;
    try {
      // Strict DNS-rebinding SSRF check + IP pinning on final URL
      resolvedTarget = await resolveAndAssertSafePublicUrl(resolvedUrl, params.dnsLookup);
    } catch (err) {
      const durationMs = Date.now() - startMs;
      const errMsg = err instanceof Error ? err.message : 'Blocked unsafe URL';
      await this.writeAuditLog({
        organizationId: tool.organizationId,
        toolId: tool.id,
        channel: params.channel,
        callerPhone: verifiedPhoneRaw,
        statusCode: null,
        ok: false,
        durationMs,
        errorSummary: `SSRF_BLOCKED: ${errMsg}`
      });
      return {
        ok: false,
        toolName: tool.name,
        displayName: tool.displayName,
        statusCode: null,
        durationMs,
        summaryText: 'This external lookup destination is blocked by security policy.',
        error: errMsg
      };
    }

    const headers: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': 'TalkNex-AgentTools/1.0'
    };

    if (tool.encryptedAuthSecret && tool.authType !== 'NONE') {
      try {
        const plainSecret = this.encryptionService.decrypt(tool.encryptedAuthSecret);
        if (tool.authType === 'BEARER') {
          headers.Authorization = `Bearer ${plainSecret}`;
        } else if (tool.authType === 'BASIC') {
          const encoded = plainSecret.includes(':')
            ? Buffer.from(plainSecret, 'utf8').toString('base64')
            : plainSecret;
          headers.Authorization = `Basic ${encoded}`;
        } else if (tool.authType === 'API_KEY_HEADER') {
          const headerName = (tool.authHeaderName || 'X-API-Key').trim();
          headers[headerName] = plainSecret;
        }
      } catch (err) {
        const durationMs = Date.now() - startMs;
        await this.writeAuditLog({
          organizationId: tool.organizationId,
          toolId: tool.id,
          channel: params.channel,
          callerPhone: verifiedPhoneRaw,
          statusCode: null,
          ok: false,
          durationMs,
          errorSummary: 'AUTH_DECRYPT_FAILED'
        });
        return {
          ok: false,
          toolName: tool.name,
          displayName: tool.displayName,
          statusCode: null,
          durationMs,
          summaryText: 'Unable to authenticate with the connected business system right now.',
          error: 'AUTH_DECRYPT_FAILED'
        };
      }
    }

    const timeoutMs = Math.max(1000, Math.min(8000, Number(tool.timeoutMs || 4000)));
    const httpMethod = String(tool.httpMethod || 'GET').toUpperCase() === 'POST' ? 'POST' : 'GET';
    const requestInit: RequestInit = {
      method: httpMethod,
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs)
    };
    if (httpMethod === 'POST') {
      headers['Content-Type'] = 'application/json';
      requestInit.body = JSON.stringify(safeArgs);
    }

    let statusCode: number | null = null;
    try {
      const res = params.fetchImpl
        ? await params.fetchImpl(resolvedUrl, requestInit)
        : await pinnedSingleFetch(resolvedTarget, requestInit, timeoutMs);
      statusCode = res.status;

      if (res.status >= 300 && res.status < 400) {
        const durationMs = Date.now() - startMs;
        await this.writeAuditLog({
          organizationId: tool.organizationId,
          toolId: tool.id,
          channel: params.channel,
          callerPhone: verifiedPhoneRaw,
          statusCode,
          ok: false,
          durationMs,
          errorSummary: 'REDIRECT_BLOCKED'
        });
        return {
          ok: false,
          toolName: tool.name,
          displayName: tool.displayName,
          statusCode,
          durationMs,
          summaryText: 'The connected system redirected the request, which is blocked for security.',
          error: 'REDIRECT_BLOCKED'
        };
      }

      if (!res.ok) {
        const durationMs = Date.now() - startMs;
        await this.writeAuditLog({
          organizationId: tool.organizationId,
          toolId: tool.id,
          channel: params.channel,
          callerPhone: verifiedPhoneRaw,
          statusCode,
          ok: false,
          durationMs,
          errorSummary: `UPSTREAM_HTTP_${statusCode}`
        });
        return {
          ok: false,
          toolName: tool.name,
          displayName: tool.displayName,
          statusCode,
          durationMs,
          summaryText: 'I could not reach the live system right now. Please try again shortly.',
          error: `UPSTREAM_HTTP_${statusCode}`
        };
      }

      // Bounded body read (<= 64 KB)
      const buf = Buffer.from(await res.arrayBuffer());
      const bounded = buf.subarray(0, MAX_RESPONSE_BYTES).toString('utf8');
      let parsed: unknown;
      try {
        parsed = JSON.parse(bounded);
      } catch {
        const snippet = bounded.trim().slice(0, 400);
        const durationMs = Date.now() - startMs;
        await this.writeAuditLog({
          organizationId: tool.organizationId,
          toolId: tool.id,
          channel: params.channel,
          callerPhone: verifiedPhoneRaw,
          statusCode,
          ok: true,
          durationMs
        });
        return {
          ok: true,
          toolName: tool.name,
          displayName: tool.displayName,
          statusCode,
          durationMs,
          data: { text: snippet },
          summaryText: snippet || 'Lookup completed.'
        };
      }

      const primaryRecord = extractPrimaryRecord(parsed);
      if (!primaryRecord) {
        const durationMs = Date.now() - startMs;
        await this.writeAuditLog({
          organizationId: tool.organizationId,
          toolId: tool.id,
          channel: params.channel,
          callerPhone: verifiedPhoneRaw,
          statusCode,
          ok: true,
          durationMs,
          errorSummary: 'NO_RECORD_FOUND'
        });
        return {
          ok: true,
          toolName: tool.name,
          displayName: tool.displayName,
          statusCode,
          durationMs,
          data: {},
          summaryText: 'No matching record was found for that reference.'
        };
      }

      // Security Law: Cross-Customer Order Ownership Guard (prevents IDOR order-snooping!)
      if (tool.requireVerifiedPhone) {
        const recordPhones = collectCandidatePhones(primaryRecord);
        if (recordPhones.length > 0 && !recordPhones.includes(verifiedPhone10)) {
          const durationMs = Date.now() - startMs;
          await this.writeAuditLog({
            organizationId: tool.organizationId,
            toolId: tool.id,
            channel: params.channel,
            callerPhone: verifiedPhoneRaw,
            statusCode,
            ok: false,
            durationMs,
            errorSummary: 'PHONE_OWNERSHIP_MISMATCH'
          });
          return {
            ok: false,
            toolName: tool.name,
            displayName: tool.displayName,
            statusCode,
            durationMs,
            summaryText:
              'For privacy and security, I can only share details for records linked to your verified phone number.',
            error: 'PHONE_OWNERSHIP_MISMATCH'
          };
        }
      }

      // Strictly filter output to allowlisted responseFields (or safe shallow subset if none configured)
      const allowlist: string[] = Array.isArray(tool.responseFields)
        ? tool.responseFields.filter(Boolean)
        : [];
      const filtered: Record<string, unknown> = {};

      if (allowlist.length > 0) {
        for (const fieldPath of allowlist) {
          const val = getValueByPath(primaryRecord, fieldPath);
          if (val !== undefined && val !== null && val !== '') {
            filtered[fieldPath] = val;
          }
        }
      } else {
        const blockedSensitive = /token|secret|password|key|card|cvv|ssn|pan|aadhaar|email|address/i;
        for (const [k, v] of Object.entries(primaryRecord)) {
          if (blockedSensitive.test(k)) continue;
          if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
            filtered[k] = v;
          }
          if (Object.keys(filtered).length >= 10) break;
        }
      }

      const serialized = JSON.stringify(filtered);
      const summaryText =
        serialized.length > MAX_FORMATTED_CHARS
          ? `${serialized.slice(0, MAX_FORMATTED_CHARS)}...`
          : serialized;
      const durationMs = Date.now() - startMs;

      await this.writeAuditLog({
        organizationId: tool.organizationId,
        toolId: tool.id,
        channel: params.channel,
        callerPhone: verifiedPhoneRaw,
        statusCode,
        ok: true,
        durationMs
      });

      return {
        ok: true,
        toolName: tool.name,
        displayName: tool.displayName,
        statusCode,
        durationMs,
        data: filtered,
        summaryText
      };
    } catch (err) {
      const durationMs = Date.now() - startMs;
      const errMsg = err instanceof Error ? err.message : 'External lookup failed';
      await this.writeAuditLog({
        organizationId: tool.organizationId,
        toolId: tool.id,
        channel: params.channel,
        callerPhone: verifiedPhoneRaw,
        statusCode,
        ok: false,
        durationMs,
        errorSummary: errMsg
      });
      return {
        ok: false,
        toolName: tool.name,
        displayName: tool.displayName,
        statusCode,
        durationMs,
        summaryText: 'The live lookup timed out or could not be completed right now.',
        error: errMsg
      };
    }
  }
}

