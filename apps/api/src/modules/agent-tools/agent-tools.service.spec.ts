import { AgentToolsService } from './agent-tools.service';
import { ConvozaChatBrainService } from '../convoza-bridge/convoza-chat-brain.service';
import { EncryptionService } from '../../infrastructure/crypto/encryption.service';

describe('AgentToolsService & ConvozaChatBrainService (Security + Functional)', () => {
  const encryption = new EncryptionService({
    get: (key: string) =>
      key === 'ENCRYPTION_KEY' ? '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef' : ''
  } as any);

  function buildToolsPrisma(storedTools: any[] = []) {
    const logs: any[] = [];
    return {
      logs,
      voiceAgent: {
        findFirst: jest.fn().mockResolvedValue({ id: 'agent-1', organizationId: 'org-1' })
      },
      agentApiTool: {
        findMany: jest.fn().mockImplementation(async () => storedTools),
        findUnique: jest.fn().mockImplementation(async ({ where }: any) =>
          storedTools.find(
            (t) => t.organizationId === where.organizationId_name.organizationId && t.name === where.organizationId_name.name
          ) || null
        ),
        findFirst: jest.fn().mockImplementation(async ({ where }: any) =>
          storedTools.find(
            (t) =>
              t.organizationId === where.organizationId &&
              (where.id ? t.id === where.id : true) &&
              (where.name ? t.name === where.name : true)
          ) || null
        ),
        create: jest.fn().mockImplementation(async ({ data }: any) => {
          const row = {
            id: `tool-${storedTools.length + 1}`,
            createdAt: new Date(),
            updatedAt: new Date(),
            ...data
          };
          storedTools.push(row);
          return row;
        }),
        update: jest.fn().mockImplementation(async ({ where, data }: any) => {
          const idx = storedTools.findIndex((t) => t.id === where.id);
          storedTools[idx] = { ...storedTools[idx], ...data, updatedAt: new Date() };
          return storedTools[idx];
        }),
        delete: jest.fn().mockImplementation(async ({ where }: any) => {
          const idx = storedTools.findIndex((t) => t.id === where.id);
          if (idx >= 0) storedTools.splice(idx, 1);
          return { id: where.id };
        })
      },
      agentApiToolLog: {
        create: jest.fn().mockImplementation(async ({ data }: any) => {
          logs.push(data);
          return data;
        })
      }
    };
  }

  it('creates Shopify preset with AES-256-GCM encrypted secret and never leaks plaintext secret in GET/list', async () => {
    const tools: any[] = [];
    const prisma = buildToolsPrisma(tools);
    const service = new AgentToolsService(prisma as any, encryption);

    const created = await service.createTool('org-1', {
      presetType: 'SHOPIFY_ORDER_LOOKUP',
      storeDomain: 'demo-shop.myshopify.com',
      authSecret: 'shpat_live_secret_token_999'
    });

    expect(created.name).toBe('check_order_status');
    expect(created.endpointUrl).toContain('demo-shop.myshopify.com/admin/api/2025-01/orders.json');
    expect(created.authHeaderName).toBe('X-Shopify-Access-Token');
    expect(created.hasAuthSecret).toBe(true);
    expect((created as any).encryptedAuthSecret).toBeUndefined();
    expect(JSON.stringify(created)).not.toContain('shpat_live_secret_token_999');

    // Stored secret is encrypted at rest
    expect(tools[0].encryptedAuthSecret).toBeTruthy();
    expect(tools[0].encryptedAuthSecret).not.toContain('shpat_live_secret_token_999');
    expect(encryption.decrypt(tools[0].encryptedAuthSecret)).toBe('shpat_live_secret_token_999');

    const listed = await service.listTools('org-1');
    expect(listed).toHaveLength(1);
    expect(listed[0].hasAuthSecret).toBe(true);
    expect(JSON.stringify(listed)).not.toContain('shpat_live_secret_token_999');
  });

  it('blocks SSRF targets (169.254.169.254 and 127.0.0.1) before sending HTTP requests', async () => {
    const tools: any[] = [
      {
        id: 'tool-ssrf-1',
        organizationId: 'org-1',
        agentId: null,
        name: 'check_metadata',
        displayName: 'Metadata Probe',
        description: 'Probe',
        presetType: 'CUSTOM_REST',
        httpMethod: 'GET',
        endpointUrl: 'http://169.254.169.254/latest/meta-data/',
        authType: 'NONE',
        authHeaderName: null,
        encryptedAuthSecret: null,
        parametersSchema: {},
        responseFields: ['status'],
        requireVerifiedPhone: false,
        timeoutMs: 3000,
        isActive: true
      },
      {
        id: 'tool-ssrf-2',
        organizationId: 'org-1',
        agentId: null,
        name: 'check_local',
        displayName: 'Localhost Probe',
        description: 'Probe',
        presetType: 'CUSTOM_REST',
        httpMethod: 'GET',
        endpointUrl: 'http://127.0.0.1:5432/admin',
        authType: 'NONE',
        authHeaderName: null,
        encryptedAuthSecret: null,
        parametersSchema: {},
        responseFields: ['status'],
        requireVerifiedPhone: false,
        timeoutMs: 3000,
        isActive: true
      }
    ];
    const prisma = buildToolsPrisma(tools);
    const service = new AgentToolsService(prisma as any, encryption);
    const mockFetch = jest.fn();

    const r1 = await service.executeToolForCaller({
      organizationId: 'org-1',
      toolName: 'check_metadata',
      channel: 'WHATSAPP_CHAT',
      fetchImpl: mockFetch as any
    });
    expect(r1.ok).toBe(false);
    expect(r1.error).toMatch(/Blocked/i);

    const r2 = await service.executeToolForCaller({
      organizationId: 'org-1',
      toolName: 'check_local',
      channel: 'WHATSAPP_VOICE',
      fetchImpl: mockFetch as any
    });
    expect(r2.ok).toBe(false);
    expect(r2.error).toMatch(/Blocked/i);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('blocks cross-customer order IDOR when returned order phone differs from verified caller phone, and allows matching phone with allowlisted fields only', async () => {
    const tools: any[] = [];
    const prisma = buildToolsPrisma(tools);
    const service = new AgentToolsService(prisma as any, encryption);

    await service.createTool('org-1', {
      presetType: 'SHOPIFY_ORDER_LOOKUP',
      storeDomain: 'brand.myshopify.com',
      authSecret: 'shpat_abc',
      requireVerifiedPhone: true,
      responseFields: ['name', 'financial_status', 'fulfillment_status', 'fulfillments.0.tracking_number']
    });

    const publicDns = async () => [{ address: '23.227.38.65', family: 4 }];
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      arrayBuffer: async () =>
        Buffer.from(
          JSON.stringify({
            orders: [
              {
                name: '#1042',
                financial_status: 'paid',
                fulfillment_status: 'fulfilled',
                customer: { phone: '+91 98765 43210', email: 'secret@example.com' },
                internal_cost_margin: '9999',
                fulfillments: [{ tracking_number: 'BLUEDART-8899' }]
              }
            ]
          })
        )
    });

    // Different caller tries to snoop order #1042 -> BLOCKED!
    const blocked = await service.executeToolForCaller({
      organizationId: 'org-1',
      toolName: 'check_order_status',
      arguments: { order_id: '1042', caller_phone: '+919876543210' }, // LLM injection attempt!
      callerPhone: '+919999900000', // Real server-verified WhatsApp caller
      channel: 'WHATSAPP_CHAT',
      dnsLookup: publicDns,
      fetchImpl: mockFetch as any
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toBe('PHONE_OWNERSHIP_MISMATCH');

    // Verified owner calls -> ALLOWED with strictly allowlisted fields (no email/internal_cost_margin)
    const allowed = await service.executeToolForCaller({
      organizationId: 'org-1',
      toolName: 'check_order_status',
      arguments: { order_id: '1042' },
      callerPhone: '+919876543210',
      channel: 'WHATSAPP_CHAT',
      dnsLookup: publicDns,
      fetchImpl: mockFetch as any
    });
    expect(allowed.ok).toBe(true);
    expect(allowed.data).toEqual({
      name: '#1042',
      financial_status: 'paid',
      fulfillment_status: 'fulfilled',
      'fulfillments.0.tracking_number': 'BLUEDART-8899'
    });
    expect(JSON.stringify(allowed.data)).not.toContain('secret@example.com');
    expect(JSON.stringify(allowed.data)).not.toContain('internal_cost_margin');
    expect(prisma.logs.length).toBe(2);
    expect(prisma.logs[1].callerPhoneMasked).toBe('91******3210');
  });

  it('ConvozaChatBrainService handles Hindi/Hinglish human escalation and RAG + tool execution', async () => {
    const prisma = {
      voiceAgent: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'agent-riya',
          name: 'Riya',
          systemPrompt: 'You are Riya.',
          languagePrimary: 'hi-IN',
          isActive: true
        })
      },
      organization: {
        findUnique: jest.fn().mockResolvedValue({ id: 'org-1', name: 'Emperor Smart Solutions' })
      }
    };
    const knowledge = {
      searchHybridForChat: jest.fn().mockResolvedValue([
        {
          id: 'chunk-1',
          documentId: 'doc-1',
          content: 'Standard website packages start at Rs 25,000.',
          metadata: { title: 'Pricing Guide' },
          rrfScore: 0.03,
          source: 'redis_cache'
        }
      ])
    };
    const agentTools = {
      getRuntimeToolDefinitionsForAgent: jest.fn().mockResolvedValue([]),
      executeToolForCaller: jest.fn()
    };

    const brain = new ConvozaChatBrainService(
      prisma as any,
      { get: () => '' } as any,
      knowledge as any,
      agentTools as any,
      undefined
    );

    // 1. Escalation in Hinglish triggers instant human handoff
    const handoff = await brain.generateUnifiedChatReply('org-1', {
      message: 'bhai mujhe abhi manager se baat karni hai'
    });
    expect(handoff.handoffTriggered).toBe(true);
    expect(handoff.languageDetected).toBe('hinglish');

    // 2. Grounded RAG reply without external LLM keys returns Redis-cached knowledge smoothly
    const grounded = await brain.generateUnifiedChatReply('org-1', {
      message: 'What is your website pricing?'
    });
    expect(grounded.handoffTriggered).toBe(false);
    expect(grounded.ragSource).toBe('redis_cache');
    expect(grounded.matchedSources).toEqual(['Pricing Guide']);
    expect(grounded.reply).toContain('25,000');
  });
});

