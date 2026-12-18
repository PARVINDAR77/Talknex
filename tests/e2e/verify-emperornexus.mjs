#!/usr/bin/env node
/**
 * EmperorNexus (emperornexus.com) Black-Box Acceptance & E2E Verification Suite
 *
 * Covers:
 *  1. Source & seed branding / public-copy hygiene scan (zero ESS sales pitch, zero public tech jargon)
 *  2. Branded visual assets verification (7 PNG/PDF files under apps/web/public/brand/)
 *  3. Responsive Headless Chrome QA at 1440x900 & 375x812 across /, /pricing, /demo-studio, /login,
 *     /app/integrations, and isolated external widget-embed-test.html (0 console errors, 0 unexpected 4xx/5xx)
 *  4. End-to-End Cross-Origin Website Widget Embed & API verification:
 *     - External origin loads /embed/widget.js (CORP cross-origin)
 *     - Shadow DOM mounts, opens Chat tab -> POST /api/v1/widget/chat -> renders reply
 *     - Switches to Call Now tab -> POST /api/v1/widget/call-now -> renders WhatsApp "Hi" permission message
 *     - Negative & security checks: missing/invalid key (401), unallowlisted origin (403),
 *       missing origin when allowAnyOrigin=false (403), and zero-PII GET /api/v1/widget/call-now/:requestId
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');

const BANNED_PUBLIC_JARGON = [
  /\bAES-256(?:-GCM)?\b/i,
  /\bJWT\b/,
  /\bPrisma\b/,
  /\bPostgreSQL\b/i,
  /\bRedis\b/,
  /\bWebGL\b/i,
  /\bLiveKit\b/i,
  /\bHMAC-SHA256\b/i,
  /\bTLS\s*1\.3\b/i,
  /\bpgvector\b/i
];

function parseArgs(argv) {
  const opts = {
    apiUrl: process.env.E2E_API_URL || '',
    webUrl: process.env.E2E_WEB_URL || '',
    widgetKey: process.env.E2E_WIDGET_KEY || 'enx_pub_emperornexus_flagship',
    externalPort: Number(process.env.E2E_EXTERNAL_PORT || 0),
    screenshotsDir: process.env.E2E_SCREENSHOTS_DIR || '',
    skipBrowser: false,
    devWeb: false,
    keepScreenshots: true
  };
  for (const arg of argv) {
    if (arg.startsWith('--api-url=')) opts.apiUrl = arg.slice('--api-url='.length).replace(/\/+$/, '');
    else if (arg.startsWith('--web-url=')) opts.webUrl = arg.slice('--web-url='.length).replace(/\/+$/, '');
    else if (arg.startsWith('--widget-key=')) opts.widgetKey = arg.slice('--widget-key='.length).trim();
    else if (arg.startsWith('--external-port=')) opts.externalPort = Number(arg.slice('--external-port='.length));
    else if (arg.startsWith('--screenshots-dir=')) opts.screenshotsDir = arg.slice('--screenshots-dir='.length);
    else if (arg === '--skip-browser') opts.skipBrowser = true;
    else if (arg === '--dev-web') opts.devWeb = true;
    else if (arg === '--no-keep-screenshots') opts.keepScreenshots = false;
  }
  return opts;
}

function findChromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error('Chrome/Edge executable not found. Set CHROME_PATH env variable.');
}

function getFreePort(host = '127.0.0.1') {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, host, () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

function walkFiles(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.next' || entry.name === 'dist') continue;
      walkFiles(full, exts, out);
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

class CheckRunner {
  constructor() {
    this.results = [];
  }
  pass(name, detail = '') {
    this.results.push({ name, ok: true, detail });
    console.log(`  [PASS] ${name}${detail ? ` — ${detail}` : ''}`);
  }
  fail(name, detail = '') {
    this.results.push({ name, ok: false, detail });
    console.error(`  [FAIL] ${name}${detail ? ` — ${detail}` : ''}`);
  }
  summary() {
    const passed = this.results.filter((r) => r.ok).length;
    const failed = this.results.filter((r) => !r.ok).length;
    return { total: this.results.length, passed, failed };
  }
}

// ---------------------------------------------------------------------------
// 1. Static Source & Seed Scan
// ---------------------------------------------------------------------------
function runStaticBrandingScan(runner) {
  console.log('\n[1/4] Scanning web source & API seeds for EmperorNexus branding & copy hygiene...');
  const webSrcDir = path.join(ROOT_DIR, 'apps', 'web', 'src');
  const webFiles = walkFiles(webSrcDir, ['.ts', '.tsx', '.js', '.jsx']);
  const embedScript = path.join(ROOT_DIR, 'apps', 'web', 'public', 'embed', 'widget.js');
  if (fs.existsSync(embedScript)) webFiles.push(embedScript);

  const seedDir = path.join(ROOT_DIR, 'apps', 'api', 'prisma');
  const seedFiles = fs.existsSync(seedDir)
    ? fs
        .readdirSync(seedDir)
        .filter((f) => f.startsWith('seed') && f.endsWith('.ts'))
        .map((f) => path.join(seedDir, f))
    : [];

  let foundEmperorNexus = false;
  let foundDomain = false;
  const essHits = [];

  for (const file of webFiles) {
    const rel = path.relative(ROOT_DIR, file);
    const content = fs.readFileSync(file, 'utf8');
    if (/EmperorNexus/i.test(content)) foundEmperorNexus = true;
    if (/emperornexus\.com/i.test(content)) foundDomain = true;

    const lines = content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      const isDefensiveSanitizer =
        /\.replace\s*\(\s*\/emperor smart solutions\/[gimsuy]*\s*,/i.test(line) ||
        /\.includes\s*\(\s*['"]emperor smart solutions['"]\s*\)/i.test(line);
      if (isDefensiveSanitizer) return;

      if (/Emperor Smart Solutions/i.test(line)) {
        essHits.push(`${rel}:${idx + 1}: ${line.trim().slice(0, 120)}`);
      }
      if (/emperorsmartsolutions\.com/i.test(line) && !/convoza\.emperorsmartsolutions\.com/i.test(line)) {
        essHits.push(`${rel}:${idx + 1}: ${line.trim().slice(0, 120)}`);
      }
    });
  }

  for (const file of seedFiles) {
    const rel = path.relative(ROOT_DIR, file);
    const content = fs.readFileSync(file, 'utf8');
    if (/EmperorNexus/i.test(content)) foundEmperorNexus = true;
    if (/emperornexus\.com/i.test(content)) foundDomain = true;

    const lines = content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      // Allow explicit in-place legacy migration / cleanup lookup lines in seed scripts
      const isMigrationOrCleanup =
        (rel.includes('seed-ess-sales-agent') &&
          /legacyAgentName|legacyOrg|legacyOwner|emperor-smart-solutions|sales@emperorsmartsolutions\.com|convoza\.emperorsmartsolutions\.com/i.test(
            line
          )) ||
        (rel.includes('seed.ts') && /contains:\s*['"]Emperor Smart Solutions['"]/i.test(line)) ||
        (rel.includes('seed-demo.ts') && /hooks\.emperorsmartsolutions\.com/i.test(line));
      if (isMigrationOrCleanup) return;

      if (/Emperor Smart Solutions/i.test(line)) {
        essHits.push(`${rel}:${idx + 1}: ${line.trim().slice(0, 120)}`);
      }
      if (/emperorsmartsolutions\.com/i.test(line) && !/convoza\.emperorsmartsolutions\.com/i.test(line)) {
        essHits.push(`${rel}:${idx + 1}: ${line.trim().slice(0, 120)}`);
      }
    });
  }

  if (foundEmperorNexus && foundDomain) {
    runner.pass('Source presence of EmperorNexus & emperornexus.com', `Scanned ${webFiles.length} web files & ${seedFiles.length} seed files`);
  } else {
    runner.fail('Source presence of EmperorNexus & emperornexus.com', `foundEmperorNexus=${foundEmperorNexus}, foundDomain=${foundDomain}`);
  }

  if (essHits.length === 0) {
    runner.pass('Zero Emperor Smart Solutions sales positioning in web & seed files');
  } else {
    runner.fail('Zero Emperor Smart Solutions sales positioning in web & seed files', essHits.slice(0, 5).join(' | '));
  }

  // Official Logo.tsx check: uses /logo.png rather than custom SVG brand mark
  const logoComponentPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'shared', 'Logo.tsx');
  if (!fs.existsSync(logoComponentPath)) {
    runner.fail('Logo.tsx uses /logo.png without custom SVG', 'apps/web/src/components/shared/Logo.tsx not found');
  } else {
    const logoSrc = fs.readFileSync(logoComponentPath, 'utf8');
    const usesLogoPng = /\/logo\.png/.test(logoSrc);
    const hasCustomSvg = /<svg[\s>]/i.test(logoSrc);
    if (usesLogoPng && !hasCustomSvg) {
      runner.pass('Logo.tsx uses /logo.png without custom SVG brand mark');
    } else {
      runner.fail('Logo.tsx uses /logo.png without custom SVG brand mark', `usesLogoPng=${usesLogoPng}, hasCustomSvg=${hasCustomSvg}`);
    }
  }
}

// ---------------------------------------------------------------------------
// 2. Branded Visual Assets Check (apps/web/public/logo.png & /brand/*)
// ---------------------------------------------------------------------------
async function runBrandAssetsCheck(runner) {
  console.log('\n[2/4] Verifying official logo.png (1820x520) & 7 branded assets in apps/web/public/brand/...');
  const officialLogoPath = path.join(ROOT_DIR, 'apps', 'web', 'public', 'logo.png');
  if (!fs.existsSync(officialLogoPath)) {
    runner.fail('Official logo exists: apps/web/public/logo.png', 'File missing');
  } else {
    const logoBuf = fs.readFileSync(officialLogoPath);
    const isPng =
      logoBuf.length > 8 &&
      logoBuf[0] === 0x89 &&
      logoBuf[1] === 0x50 &&
      logoBuf[2] === 0x4e &&
      logoBuf[3] === 0x47;
    try {
      const meta = await sharp(logoBuf).metadata();
      if (isPng && meta.width === 1820 && meta.height === 520) {
        runner.pass('Official logo valid PNG (1820x520): apps/web/public/logo.png', `${(logoBuf.length / 1024).toFixed(1)} KB`);
      } else {
        runner.fail('Official logo valid PNG (1820x520): apps/web/public/logo.png', `isPng=${isPng}, dims=${meta.width}x${meta.height}`);
      }
    } catch (err) {
      runner.fail('Official logo valid PNG (1820x520): apps/web/public/logo.png', err instanceof Error ? err.message : String(err));
    }
  }

  const brandDir = path.join(ROOT_DIR, 'apps', 'web', 'public', 'brand');
  const expected = [
    { file: 'emperornexus-plan-brochure.png', type: 'png', minW: 1000, minH: 1200 },
    { file: 'emperornexus-plan-brochure.pdf', type: 'pdf', minBytes: 10_000 },
    { file: 'feature-ai-voice-calls.png', type: 'png', minW: 800, minH: 600 },
    { file: 'feature-ai-chat.png', type: 'png', minW: 800, minH: 600 },
    { file: 'feature-script-api.png', type: 'png', minW: 800, minH: 600 },
    { file: 'setup-guide-script-embed.png', type: 'png', minW: 800, minH: 600 },
    { file: 'setup-guide-call-now.png', type: 'png', minW: 800, minH: 600 }
  ];

  for (const item of expected) {
    const full = path.join(brandDir, item.file);
    if (!fs.existsSync(full)) {
      runner.fail(`Asset exists: ${item.file}`, 'File missing');
      continue;
    }
    const buf = fs.readFileSync(full);
    if (item.type === 'pdf') {
      const isPdf = buf.subarray(0, 5).toString('ascii') === '%PDF-';
      if (isPdf && buf.length >= item.minBytes) {
        runner.pass(`Asset valid PDF: ${item.file}`, `${(buf.length / 1024).toFixed(1)} KB`);
      } else {
        runner.fail(`Asset valid PDF: ${item.file}`, `isPdf=${isPdf}, size=${buf.length}`);
      }
    } else {
      const isPng =
        buf.length > 8 &&
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47;
      try {
        const meta = await sharp(buf).metadata();
        if (isPng && (meta.width || 0) >= item.minW && (meta.height || 0) >= item.minH) {
          runner.pass(`Asset valid PNG: ${item.file}`, `${meta.width}x${meta.height}, ${(buf.length / 1024).toFixed(1)} KB`);
        } else {
          runner.fail(`Asset valid PNG: ${item.file}`, `isPng=${isPng}, dims=${meta.width}x${meta.height}`);
        }
      } catch (err) {
        runner.fail(`Asset valid PNG: ${item.file}`, err instanceof Error ? err.message : String(err));
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Helpers: Local Isolated Test Servers & Chrome CDP
// ---------------------------------------------------------------------------
async function waitForHttpOk(url, timeoutMs = 45_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (res.ok) return true;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function startExternalWidgetTestServer(port) {
  const htmlPath = path.join(__dirname, 'widget-embed-test.html');
  const htmlBytes = fs.readFileSync(htmlPath);
  const server = http.createServer((req, res) => {
    const reqPath = (req.url || '/').split('?')[0];
    if (reqPath === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    if (reqPath === '/' || reqPath === '/widget-embed-test.html') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      res.end(htmlBytes);
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  });
  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

function startSameOriginReverseProxy(proxyPort, apiUrl, webUrl) {
  const apiTarget = new URL(apiUrl);
  const webTarget = new URL(webUrl);

  const server = http.createServer((req, res) => {
    const reqPath = (req.url || '/').split('?')[0];
    const target = reqPath.startsWith('/api/v1') ? apiTarget : webTarget;

    const headers = { ...req.headers };
    headers.host = target.host;

    const proxyReq = http.request(
      {
        hostname: target.hostname,
        port: Number(target.port || (target.protocol === 'https:' ? 443 : 80)),
        path: req.url,
        method: req.method,
        headers
      },
      (proxyRes) => {
        res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
        proxyRes.pipe(res, { end: true });
      }
    );
    proxyReq.on('error', (err) => {
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ message: `Proxy error: ${err.message}` }));
      }
    });
    req.pipe(proxyReq, { end: true });
  });

  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(proxyPort, 'localhost', () => resolve(server));
  });
}

function startInMemoryApiBootstrap(apiPort, allowedOrigins, scratchDir) {
  const bootstrapFile = path.join(scratchDir, 'e2e-inmemory-api.ts');
  const apiSrcRoot = path.join(ROOT_DIR, 'apps', 'api', 'src').replace(/\\/g, '/');
  const inMemoryPath = path.join(ROOT_DIR, 'apps', 'api', 'test', 'helpers', 'in-memory-prisma').replace(/\\/g, '/');
  const seedAgentPath = path.join(ROOT_DIR, 'apps', 'api', 'prisma', 'seed-ess-sales-agent').replace(/\\/g, '/');
  const seedCmsPath = path.join(ROOT_DIR, 'apps', 'api', 'prisma', 'seed-cms-pages').replace(/\\/g, '/');

  const code = `
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { AppModule } from '${apiSrcRoot}/app.module';
import { configureApp } from '${apiSrcRoot}/common/app-config';
import { PrismaService } from '${apiSrcRoot}/infrastructure/database/prisma.service';
import { InMemoryPrismaService } from '${inMemoryPath}';
import { EMPERORNEXUS_KNOWLEDGE_DOCS, EMPERORNEXUS_SYSTEM_PROMPT } from '${seedAgentPath}';
import { seedCmsPages } from '${seedCmsPath}';

async function start() {
  process.env.NODE_ENV = 'test';
  process.env.VOICE_SANDBOX_MODE = 'true';
  process.env.JWT_ACCESS_SECRET = 'e2e_jwt_access_secret_min_32_characters_ok';
  process.env.JWT_REFRESH_SECRET = 'e2e_jwt_refresh_secret_min_32_characters_ok';
  process.env.ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  process.env.INTERNAL_SERVICE_SECRET = 'e2e_internal_service_secret_min_32_chars';
  process.env.NEXT_PUBLIC_SITE_URL = ${JSON.stringify(allowedOrigins[0] || 'http://localhost:3000')};
  process.env.CORS_ORIGIN = ${JSON.stringify(allowedOrigins.join(','))};
  process.env.RATE_LIMIT_TTL = '60';
  process.env.RATE_LIMIT_MAX = '1000';

  const prisma = new InMemoryPrismaService();
  await prisma.seedTestUsers();
  await seedCmsPages(prisma as any);

  const org = await prisma.organization.create({
    data: {
      id: 'org-emperornexus-flagship',
      name: 'EmperorNexus',
      slug: 'emperor-nexus',
      businessEmail: 'sales@emperornexus.com',
      phone: '+91 63591 20081',
      industry: 'AI Voice, Chat & Automation SaaS',
      status: 'ACTIVE',
      walletBalancePaise: 5000000n,
      reservedPaise: 0n
    }
  });

  const agent = await prisma.voiceAgent.create({
    data: {
      id: 'agent-riya-emperornexus',
      organizationId: org.id,
      name: 'Riya — EmperorNexus AI Consultant',
      industry: 'AI Voice, Chat & Automation SaaS',
      languagePrimary: 'hi-IN',
      supportedLanguages: ['hi-IN', 'en-IN', 'gu-IN'],
      systemPrompt: EMPERORNEXUS_SYSTEM_PROMPT,
      greetingMessage: 'नमस्ते! मैं रिया बोल रही हूँ EmperorNexus से। क्या आप AI Voice Calls, AI Chat और website script के बारे में जानना चाहेंगे?',
      sttProvider: 'sarvam',
      llmProvider: 'groq',
      ttsProvider: 'sarvam_bulbul',
      voiceId: 'priya',
      isPublicShowcase: true,
      sampleQuestions: [
        'EmperorNexus mein AI Voice Calls, AI Chat aur website script kaise kaam karta hai?',
        'EmperorNexus ke plans aur pricing kya hain?'
      ],
      isActive: true
    }
  });

  for (let i = 0; i < EMPERORNEXUS_KNOWLEDGE_DOCS.length; i++) {
    const d = EMPERORNEXUS_KNOWLEDGE_DOCS[i];
    const doc = await prisma.knowledgeDocument.create({
      data: {
        organizationId: org.id,
        agentId: agent.id,
        title: d.title,
        sourceType: 'TEXT',
        status: 'READY',
        chunkCount: 1
      }
    });
    await prisma.knowledgeChunk.create({
      data: {
        organizationId: org.id,
        agentId: agent.id,
        documentId: doc.id,
        chunkIndex: 0,
        content: d.title + '\\n' + d.content,
        metadata: { source: 'emperornexus.com' }
      }
    });
  }

  await prisma.websiteWidgetConfig.create({
    data: {
      organizationId: org.id,
      defaultAgentId: agent.id,
      publicKey: 'enx_pub_emperornexus_flagship',
      enabled: true,
      allowedOrigins: ${JSON.stringify(allowedOrigins)},
      allowAnyOrigin: false,
      brandTitle: 'EmperorNexus AI',
      welcomeMessage: 'Hi! Ask about EmperorNexus plans, start a live AI voice call, or request a WhatsApp callback.',
      accentColor: '#963DFF',
      position: 'right',
      enableVoiceCall: true,
      enableAiChat: true,
      enableCallNow: true
    }
  });

  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule]
  })
    .overrideProvider(PrismaService)
    .useValue(prisma)
    .compile();

  const app = moduleFixture.createNestApplication({ rawBody: true });
  configureApp(app);
  await app.listen(${apiPort}, '127.0.0.1');
  console.log('E2E_INMEMORY_API_READY:' + ${apiPort});
}

start().catch((err) => {
  console.error('E2E_INMEMORY_API_FAILED:', err);
  process.exit(1);
});
`;
  fs.writeFileSync(bootstrapFile, code, 'utf8');

  const tsNodeBin = path.join(ROOT_DIR, 'node_modules', '.bin', process.platform === 'win32' ? 'ts-node.cmd' : 'ts-node');
  const nodePath = [
    path.join(ROOT_DIR, 'node_modules'),
    path.join(ROOT_DIR, 'apps', 'api', 'node_modules')
  ].join(path.delimiter);
  const child = spawn(
    tsNodeBin,
    ['--project', path.join(ROOT_DIR, 'apps', 'api', 'tsconfig.json'), '--transpile-only', bootstrapFile],
    {
      cwd: path.join(ROOT_DIR, 'apps', 'api'),
      shell: process.platform === 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, NODE_ENV: 'test', NODE_PATH: nodePath }
    }
  );
  return child;
}

function startWebServer(webPort, apiUrl, forceDev = false) {
  const webDir = path.join(ROOT_DIR, 'apps', 'web');
  const hasProdBuild = fs.existsSync(path.join(webDir, '.next', 'BUILD_ID'));
  const mode = !forceDev && hasProdBuild ? 'start' : 'dev';
  const nextBin = path.join(ROOT_DIR, 'node_modules', '.bin', process.platform === 'win32' ? 'next.cmd' : 'next');

  const child = spawn(nextBin, [mode, '-p', String(webPort), '-H', 'localhost'], {
    cwd: webDir,
    shell: process.platform === 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      PORT: String(webPort),
      INTERNAL_API_URL: apiUrl,
      NEXT_PUBLIC_API_URL: '',
      NEXT_PUBLIC_SITE_URL: `http://localhost:${webPort}`
    }
  });
  return { child, mode };
}

async function waitForCdpTarget(port, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (res.ok) {
        const targets = await res.json();
        const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Timed out waiting for Chrome DevTools target');
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        const handlers = this.listeners.get(msg.method) || [];
        for (const fn of handlers) fn(msg.params);
      }
    });
  }
  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }
  async send(method, params = {}) {
    await this.ready;
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || JSON.stringify(res.exceptionDetails));
    }
    return res.result?.value;
  }
  close() {
    try {
      this.ws.close();
    } catch {
      // ignore
    }
  }
}

async function navigateAndCollect(cdp, url, width, height) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: width < 600
  });

  const consoleErrors = [];
  const networkErrors = [];

  const onConsole = (p) => {
    if (p.type === 'error') {
      const text = (p.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
      consoleErrors.push(text || 'console.error');
    }
  };
  const onException = (p) => {
    consoleErrors.push(p.exceptionDetails?.text || 'Uncaught exception');
  };
  const onLog = (p) => {
    if (p.entry?.level === 'error') {
      consoleErrors.push(p.entry.text || p.entry.url || 'Browser log error');
    }
  };
  const onResponse = (p) => {
    const status = p.response?.status ?? 0;
    const respUrl = p.response?.url ?? '';
    if (status >= 400 && !respUrl.endsWith('/favicon.ico')) {
      networkErrors.push(`${status} ${respUrl}`);
    }
  };

  cdp.on('Runtime.consoleAPICalled', onConsole);
  cdp.on('Runtime.exceptionThrown', onException);
  cdp.on('Log.entryAdded', onLog);
  cdp.on('Network.responseReceived', onResponse);

  const loadPromise = new Promise((resolve) => {
    const handler = () => resolve();
    cdp.on('Page.loadEventFired', handler);
    setTimeout(resolve, 12_000);
  });

  await cdp.send('Page.navigate', { url });
  await loadPromise;
  await new Promise((r) => setTimeout(r, 1200));

  // Detach temporary listeners by removing exact callbacks
  for (const [m, fn] of [
    ['Runtime.consoleAPICalled', onConsole],
    ['Runtime.exceptionThrown', onException],
    ['Log.entryAdded', onLog],
    ['Network.responseReceived', onResponse]
  ]) {
    const arr = cdp.listeners.get(m);
    if (arr) {
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    }
  }

  return { consoleErrors, networkErrors };
}

// ---------------------------------------------------------------------------
// 3 & 4. Browser Responsive QA + External Widget E2E + API Security Checks
// ---------------------------------------------------------------------------
async function runBrowserAndE2EChecks(runner, opts, scratchDir) {
  console.log('\n[3/4] Starting isolated E2E environment & Headless Chrome QA...');
  const spawnedChildren = [];
  const serversToClose = [];
  let chromeProc = null;
  let chromeProfileDir = '';
  let cdp = null;

  try {
    const externalPort =
      opts.externalPort > 0 ? opts.externalPort : await getFreePort('127.0.0.1');
    const externalOrigin = `http://127.0.0.1:${externalPort}`;
    const extServer = await startExternalWidgetTestServer(externalPort);
    serversToClose.push(extServer);

    let apiUrl = opts.apiUrl;
    let siteUrl = opts.webUrl;

    if (!apiUrl) {
      // Check if localhost:4000 is already running
      let existingUp = false;
      try {
        const h = await fetch('http://127.0.0.1:4000/api/v1/health', { signal: AbortSignal.timeout(1500) });
        if (h.ok) existingUp = true;
      } catch {
        existingUp = false;
      }

      if (existingUp && opts.webUrl) {
        apiUrl = 'http://127.0.0.1:4000';
      } else {
        const proxyPort = await getFreePort('localhost');
        const apiPort = await getFreePort('127.0.0.1');
        const webPort = await getFreePort('localhost');
        siteUrl = `http://localhost:${proxyPort}`;
        apiUrl = `http://127.0.0.1:${apiPort}`;

        const allowedOrigins = [
          siteUrl,
          `http://localhost:${webPort}`,
          'http://localhost:3000',
          externalOrigin
        ];

        console.log(`  Booting isolated in-memory API on ${apiUrl}...`);
        const apiProc = startInMemoryApiBootstrap(apiPort, allowedOrigins, scratchDir);
        spawnedChildren.push(apiProc);
        let apiStderr = '';
        apiProc.stderr?.on('data', (d) => {
          apiStderr += String(d);
        });
        try {
          await waitForHttpOk(`${apiUrl}/api/v1/health`, 60_000);
        } catch (err) {
          throw new Error(`In-memory API failed to start: ${err.message}\n${apiStderr.slice(-800)}`);
        }

        console.log(`  Booting Next.js Web server on http://localhost:${webPort}...`);
        const { child: webProc, mode } = startWebServer(webPort, apiUrl, opts.devWeb);
        spawnedChildren.push(webProc);
        let webStderr = '';
        webProc.stderr?.on('data', (d) => {
          webStderr += String(d);
        });
        try {
          await waitForHttpOk(`http://localhost:${webPort}/login`, 90_000);
        } catch (err) {
          throw new Error(`Next.js (${mode}) failed to start: ${err.message}\n${webStderr.slice(-800)}`);
        }

        const proxyServer = await startSameOriginReverseProxy(
          proxyPort,
          apiUrl,
          `http://localhost:${webPort}`
        );
        serversToClose.push(proxyServer);
        console.log(`  Same-origin proxy ready at ${siteUrl} (mode=${mode}), external site at ${externalOrigin}`);
      }
    } else if (!siteUrl) {
      const webPort = await getFreePort('localhost');
      const proxyPort = await getFreePort('localhost');
      const { child: webProc, mode } = startWebServer(webPort, apiUrl, opts.devWeb);
      spawnedChildren.push(webProc);
      await waitForHttpOk(`http://localhost:${webPort}/login`, 90_000);
      const proxyServer = await startSameOriginReverseProxy(
        proxyPort,
        apiUrl,
        `http://localhost:${webPort}`
      );
      serversToClose.push(proxyServer);
      siteUrl = `http://localhost:${proxyPort}`;
      console.log(`  Using provided API ${apiUrl}, proxy at ${siteUrl} (mode=${mode}), external site at ${externalOrigin}`);
    }

    // Launch Headless Chrome via CDP
    const chromePath = findChromePath();
    const cdpPort = await getFreePort('127.0.0.1');
    chromeProfileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'emperornexus-chrome-'));
    chromeProc = spawn(
      chromePath,
      [
        '--headless=new',
        `--remote-debugging-port=${cdpPort}`,
        `--user-data-dir=${chromeProfileDir}`,
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-gpu',
        '--disable-dev-shm-usage',
        '--window-size=1440,900',
        'about:blank'
      ],
      { stdio: 'ignore' }
    );

    const wsUrl = await waitForCdpTarget(cdpPort);
    cdp = new CdpClient(wsUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    await cdp.send('Network.enable');

    const screenshotsOut = opts.screenshotsDir || path.join(scratchDir, 'screenshots');
    fs.mkdirSync(screenshotsOut, { recursive: true });

    // Public & Auth routes at 1440x900 & 375x812
    const routes = [
      { path: '/', label: 'home', publicCopyCheck: true },
      { path: '/pricing', label: 'pricing', publicCopyCheck: true },
      { path: '/demo-studio', label: 'demo-studio', publicCopyCheck: true },
      { path: '/login', label: 'login', publicCopyCheck: true }
    ];

    for (const route of routes) {
      for (const vp of [
        { name: '1440x900', w: 1440, h: 900 },
        { name: '375x812', w: 375, h: 812 }
      ]) {
        const targetUrl = `${siteUrl}${route.path}`;
        const { consoleErrors, networkErrors } = await navigateAndCollect(cdp, targetUrl, vp.w, vp.h);

        const inspection = await cdp.eval(`(() => {
          const text = document.body ? document.body.innerText : '';
          const overflow = document.documentElement.scrollWidth - window.innerWidth;
          const collectLogoImgs = (root, out = []) => {
            for (const img of root.querySelectorAll('img[src*="/logo.png"]')) {
              const style = window.getComputedStyle(img);
              const rect = img.getBoundingClientRect();
              const visible = style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
              if (visible) {
                out.push({
                  src: img.getAttribute('src') || '',
                  complete: img.complete,
                  naturalWidth: img.naturalWidth,
                  naturalHeight: img.naturalHeight
                });
              }
            }
            for (const el of root.querySelectorAll('*')) {
              if (el.shadowRoot) collectLogoImgs(el.shadowRoot, out);
            }
            return out;
          };
          const logoImgs = collectLogoImgs(document);
          return { text, overflow, title: document.title, logoImgs };
        })()`);

        const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(
          path.join(screenshotsOut, `${route.label}-${vp.name}.png`),
          Buffer.from(shot.data, 'base64')
        );

        if (consoleErrors.length === 0 && networkErrors.length === 0) {
          runner.pass(`Render ${route.path} (${vp.name})`, '0 console errors, 0 4xx/5xx network errors');
        } else {
          runner.fail(
            `Render ${route.path} (${vp.name})`,
            `consoleErrors=${JSON.stringify(consoleErrors)} networkErrors=${JSON.stringify(networkErrors)}`
          );
        }

        if (inspection.overflow <= 4) {
          runner.pass(`Responsive layout ${route.path} (${vp.name})`, `scrollOverflow=${inspection.overflow}px`);
        } else {
          runner.fail(`Responsive layout ${route.path} (${vp.name})`, `Horizontal overflow=${inspection.overflow}px`);
        }

        const loadedLogos = (inspection.logoImgs || []).filter((i) => i.complete && i.naturalWidth > 0);
        if ((inspection.logoImgs || []).length > 0 && loadedLogos.length === inspection.logoImgs.length) {
          runner.pass(`Official /logo.png loaded ${route.path} (${vp.name})`, `${loadedLogos.length} visible logo(s), ${loadedLogos[0].naturalWidth}x${loadedLogos[0].naturalHeight}`);
        } else {
          runner.fail(`Official /logo.png loaded ${route.path} (${vp.name})`, `found=${JSON.stringify(inspection.logoImgs || [])}`);
        }

        if (route.publicCopyCheck && vp.name === '1440x900') {
          const hasBrand = /EmperorNexus/i.test(inspection.text);
          const hasEss = /Emperor Smart Solutions/i.test(inspection.text);
          const jargonHits = BANNED_PUBLIC_JARGON.filter((re) => re.test(inspection.text)).map((re) => re.source);
          if (hasBrand && !hasEss && jargonHits.length === 0) {
            runner.pass(`Rendered copy hygiene ${route.path}`, 'EmperorNexus present, zero ESS pitch, zero tech jargon');
          } else {
            runner.fail(
              `Rendered copy hygiene ${route.path}`,
              `hasBrand=${hasBrand}, hasEss=${hasEss}, jargon=${jargonHits.join(',')}`
            );
          }
        }
      }
    }

    // Authenticate customer session on /login and inspect /app/integrations
    await navigateAndCollect(cdp, `${siteUrl}/login`, 1440, 900);
    const loginAttempt = await cdp.eval(`(async () => {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'client@talknex.com',
          password: 'TalkNexClient#2026!',
          portal: 'customer'
        })
      });
      return { ok: res.ok, status: res.status };
    })()`);

    if (loginAttempt?.ok) {
      for (const vp of [
        { name: '1440x900', w: 1440, h: 900 },
        { name: '375x812', w: 375, h: 812 }
      ]) {
        const { consoleErrors, networkErrors } = await navigateAndCollect(
          cdp,
          `${siteUrl}/app/integrations`,
          vp.w,
          vp.h
        );
        const integrationsInspect = await cdp.eval(`(() => {
          const text = document.body ? document.body.innerText : '';
          const collectLogoImgs = (root, out = []) => {
            for (const img of root.querySelectorAll('img[src*="/logo.png"]')) {
              const style = window.getComputedStyle(img);
              const rect = img.getBoundingClientRect();
              const visible = style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
              if (visible) {
                out.push({
                  src: img.getAttribute('src') || '',
                  complete: img.complete,
                  naturalWidth: img.naturalWidth,
                  naturalHeight: img.naturalHeight
                });
              }
            }
            for (const el of root.querySelectorAll('*')) {
              if (el.shadowRoot) collectLogoImgs(el.shadowRoot, out);
            }
            return out;
          };
          return { text, logoImgs: collectLogoImgs(document) };
        })()`);
        const integrationsText = integrationsInspect?.text || '';
        const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(
          path.join(screenshotsOut, `app-integrations-${vp.name}.png`),
          Buffer.from(shot.data, 'base64')
        );
        if (consoleErrors.length === 0 && networkErrors.length === 0 && /widget\.js|embed/i.test(integrationsText)) {
          runner.pass(`Portal /app/integrations (${vp.name})`, 'Authenticated render + embed snippet visible, 0 errors');
        } else {
          runner.fail(
            `Portal /app/integrations (${vp.name})`,
            `console=${JSON.stringify(consoleErrors)} net=${JSON.stringify(networkErrors)} hasSnippet=${/widget\.js|embed/i.test(integrationsText)}`
          );
        }
        const intLogos = integrationsInspect?.logoImgs || [];
        const intLoaded = intLogos.filter((i) => i.complete && i.naturalWidth > 0);
        if (intLogos.length > 0 && intLoaded.length === intLogos.length) {
          runner.pass(`Official /logo.png loaded /app/integrations (${vp.name})`, `${intLoaded.length} visible logo(s)`);
        } else {
          runner.fail(`Official /logo.png loaded /app/integrations (${vp.name})`, `found=${JSON.stringify(intLogos)}`);
        }
      }
    } else {
      runner.fail('Portal /app/integrations login', `Login failed with status ${loginAttempt?.status}`);
    }

    // -------------------------------------------------------------------------
    // 4. Cross-Origin External Website Widget Embed & API Verification
    // -------------------------------------------------------------------------
    console.log('\n[4/4] Running Cross-Origin Widget Embed E2E & API Security Tests...');
    const embedTestUrl = `${externalOrigin}/widget-embed-test.html?webOrigin=${encodeURIComponent(siteUrl)}&apiBase=${encodeURIComponent(apiUrl)}&widgetKey=${encodeURIComponent(opts.widgetKey)}`;

    const { consoleErrors: extConsoleErr, networkErrors: extNetErr } = await navigateAndCollect(
      cdp,
      embedTestUrl,
      1440,
      900
    );

    // Wait briefly for Shadow DOM to mount from async widget.js
    const shadowMounted = await cdp.eval(`(async () => {
      for (let i = 0; i < 30; i++) {
        const all = document.body.querySelectorAll('*');
        for (const el of all) {
          if (el.shadowRoot && el.shadowRoot.querySelector('button')) {
            return { mounted: true, hostTag: el.tagName, hostId: el.id || '' };
          }
        }
        await new Promise((r) => setTimeout(r, 150));
      }
      return { mounted: false };
    })()`);

    if (shadowMounted?.mounted && extConsoleErr.length === 0 && extNetErr.length === 0) {
      runner.pass('External origin loads /embed/widget.js & mounts Shadow DOM', `${externalOrigin} -> ${shadowMounted.hostTag}#${shadowMounted.hostId}`);
    } else {
      runner.fail(
        'External origin loads /embed/widget.js & mounts Shadow DOM',
        `mounted=${Boolean(shadowMounted?.mounted)}, console=${JSON.stringify(extConsoleErr)}, net=${JSON.stringify(extNetErr)}`
      );
    }

    // Open widget launcher & verify Chat tab interaction inside Shadow DOM
    const chatInteraction = await cdp.eval(`(async () => {
      const findShadow = () => {
        for (const el of document.body.querySelectorAll('*')) {
          if (el.shadowRoot) return el.shadowRoot;
        }
        return null;
      };
      const sr = findShadow();
      if (!sr) return { ok: false, reason: 'no_shadow_root' };

      // Click launcher button specifically (not closeBtn) to open widget panel
      const launcherBtn = sr.querySelector('button.enx-launcher') || Array.from(sr.querySelectorAll('button')).pop();
      if (!launcherBtn) return { ok: false, reason: 'no_launcher_button' };
      launcherBtn.click();
      await new Promise((r) => setTimeout(r, 300));

      // Ensure Chat tab is active (click button matching 'Chat' if present)
      const chatTab = Array.from(sr.querySelectorAll('button')).find((b) => /chat/i.test(b.textContent || ''));
      if (chatTab) chatTab.click();
      await new Promise((r) => setTimeout(r, 150));

      const welcomeText = (sr.querySelector('.enx-msg.assistant')?.textContent || '').trim();
      const chatInput = sr.querySelector('input[type="text"], textarea') || sr.querySelector('input:not([type="tel"]):not([type="hidden"])');
      if (!chatInput) return { ok: false, reason: 'no_chat_input', buttons: Array.from(sr.querySelectorAll('button')).map(b => b.textContent) };

      chatInput.value = 'What are EmperorNexus pricing plans?';
      chatInput.dispatchEvent(new Event('input', { bubbles: true }));
      chatInput.dispatchEvent(new Event('change', { bubbles: true }));

      const sendBtn = Array.from(sr.querySelectorAll('button')).find((b) => /send/i.test((b.textContent || '') + ' ' + (b.getAttribute('aria-label') || '')));
      const form = chatInput.closest('form');
      if (sendBtn) sendBtn.click();
      else if (form) form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      else chatInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

      for (let i = 0; i < 40; i++) {
        await new Promise((r) => setTimeout(r, 200));
        const userMsgs = sr.querySelectorAll('.enx-msg.user');
        const assistantMsgs = sr.querySelectorAll('.enx-msg.assistant');
        const errMsgs = sr.querySelectorAll('.enx-msg.error');
        if (errMsgs.length > 0) {
          return { ok: false, reason: 'chat_error_bubble', error: errMsgs[errMsgs.length - 1].textContent };
        }
        if (userMsgs.length > 0 && assistantMsgs.length > 0) {
          const lastMsg = (assistantMsgs[assistantMsgs.length - 1].textContent || '').trim();
          if (lastMsg && lastMsg !== 'Thinking...' && lastMsg !== welcomeText) {
            return { ok: true, snippet: lastMsg.slice(0, 260) };
          }
        }
      }
      return {
        ok: false,
        reason: 'chat_reply_timeout',
        msgs: Array.from(sr.querySelectorAll('.enx-msg')).map((m) => ({ cls: m.className, text: m.textContent }))
      };
    })()`);

    if (chatInteraction?.ok) {
      runner.pass('External widget E2E AI Chat interaction', 'Chat reply rendered in Shadow DOM');
    } else {
      runner.fail('External widget E2E AI Chat interaction', JSON.stringify(chatInteraction));
    }

    // Switch to Call Now tab, submit Name + Phone, verify WhatsApp "Hi" permission message
    const callNowInteraction = await cdp.eval(`(async () => {
      const findShadow = () => {
        for (const el of document.body.querySelectorAll('*')) {
          if (el.shadowRoot) return el.shadowRoot;
        }
        return null;
      };
      const sr = findShadow();
      if (!sr) return { ok: false, reason: 'no_shadow_root' };

      const allButtons = Array.from(sr.querySelectorAll('button'));
      const callNowTab = allButtons.find((b) => /call\\s*now/i.test(b.textContent || ''));
      if (!callNowTab) {
        return {
          ok: false,
          reason: 'no_call_now_tab',
          buttons: allButtons.map((b) => ({ cls: b.className, text: b.textContent })),
          text: (sr.textContent || '').slice(0, 400)
        };
      }
      callNowTab.click();
      await new Promise((r) => setTimeout(r, 200));

      const inputs = Array.from(sr.querySelectorAll('input'));
      const nameInput = inputs.find((i) => /name|patel|aarav/i.test((i.placeholder || '') + ' ' + (i.name || '') + ' ' + (i.getAttribute('aria-label') || ''))) || inputs[0];
      const phoneInput = inputs.find((i) => i.type === 'tel' || /phone|mobile|whatsapp|98250/i.test((i.placeholder || '') + ' ' + (i.name || '') + ' ' + (i.getAttribute('aria-label') || ''))) || inputs[1];
      if (!nameInput || !phoneInput) return { ok: false, reason: 'missing_call_now_inputs', count: inputs.length };

      nameInput.value = 'Aarav E2E';
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
      phoneInput.value = '9825099881';
      phoneInput.dispatchEvent(new Event('input', { bubbles: true }));

      const submitBtn =
        sr.querySelector('button[type="submit"]') ||
        Array.from(sr.querySelectorAll('button')).find(
          (b) =>
            !b.classList.contains('enx-tab') &&
            /request|call|submit|whatsapp/i.test(b.textContent || '')
        );
      const form = phoneInput.closest('form');
      if (submitBtn) submitBtn.click();
      else if (form) form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

      for (let i = 0; i < 40; i++) {
        await new Promise((r) => setTimeout(r, 200));
        const err = sr.querySelector('.enx-msg.error');
        if (err) {
          return { ok: false, reason: 'call_now_error', error: err.textContent };
        }
        const card = sr.querySelector('.enx-card');
        const txt = card ? (card.textContent || '') : '';
        if (/WhatsApp|Reply YES|permission/i.test(txt)) {
          return { ok: true, snippet: txt.slice(0, 260) };
        }
      }
      return { ok: false, reason: 'call_now_status_timeout', text: (sr.querySelector('.enx-body')?.textContent || '').slice(0, 300) };
    })()`);

    if (callNowInteraction?.ok) {
      runner.pass('External widget E2E Call Now submission', 'WhatsApp Hi permission status shown in Shadow DOM');
    } else {
      runner.fail('External widget E2E Call Now submission', JSON.stringify(callNowInteraction));
    }

    const extShot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(
      path.join(screenshotsOut, 'external-widget-embed-1440x900.png'),
      Buffer.from(extShot.data, 'base64')
    );

    const extLogos = await cdp.eval(`(() => {
      const out = [];
      const scan = (root) => {
        for (const img of root.querySelectorAll('img[src*="/logo.png"]')) {
          const style = window.getComputedStyle(img);
          const rect = img.getBoundingClientRect();
          const visible = style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
          if (visible) {
            out.push({
              src: img.getAttribute('src') || '',
              complete: img.complete,
              naturalWidth: img.naturalWidth,
              naturalHeight: img.naturalHeight
            });
          }
        }
        for (const el of root.querySelectorAll('*')) {
          if (el.shadowRoot) scan(el.shadowRoot);
        }
      };
      scan(document);
      return out;
    })()`);
    if (Array.isArray(extLogos) && extLogos.length > 0) {
      const allExtLoaded = extLogos.every((i) => i.complete && i.naturalWidth > 0);
      if (allExtLoaded) {
        runner.pass('External widget /logo.png loaded cleanly', `${extLogos.length} visible logo(s) in Shadow DOM`);
      } else {
        runner.fail('External widget /logo.png loaded cleanly', JSON.stringify(extLogos));
      }
    }

    // Also capture mobile 375x812 on external widget page
    const { consoleErrors: extMobConsole, networkErrors: extMobNet } = await navigateAndCollect(
      cdp,
      embedTestUrl,
      375,
      812
    );
    const extMobShot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(
      path.join(screenshotsOut, 'external-widget-embed-375x812.png'),
      Buffer.from(extMobShot.data, 'base64')
    );
    if (extMobConsole.length === 0 && extMobNet.length === 0) {
      runner.pass('External widget page mobile render (375x812)', '0 console/network errors');
    } else {
      runner.fail('External widget page mobile render (375x812)', `console=${JSON.stringify(extMobConsole)} net=${JSON.stringify(extMobNet)}`);
    }

    // Direct API Contract + Negative Security Checks from Node fetch
    const cfgRes = await fetch(`${apiUrl}/api/v1/widget/config`, {
      headers: {
        'X-Widget-Key': opts.widgetKey,
        Origin: externalOrigin
      }
    });
    const cfgJson = await cfgRes.json().catch(() => ({}));
    if (cfgRes.status === 200 && cfgJson?.data?.publicKey === opts.widgetKey) {
      runner.pass('API GET /api/v1/widget/config (valid key + allowlisted Origin)', '200 OK');
    } else {
      runner.fail('API GET /api/v1/widget/config', `status=${cfgRes.status} body=${JSON.stringify(cfgJson)}`);
    }

    const chatApiRes = await fetch(`${apiUrl}/api/v1/widget/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Widget-Key': opts.widgetKey,
        Origin: externalOrigin
      },
      body: JSON.stringify({
        message: 'Tell me about EmperorNexus AI Voice Calls and pricing.',
        visitorName: 'E2E Reviewer'
      })
    });
    const chatApiJson = await chatApiRes.json().catch(() => ({}));
    if (chatApiRes.ok && typeof chatApiJson?.data?.reply === 'string' && chatApiJson.data.reply.length > 5) {
      runner.pass('API POST /api/v1/widget/chat', `${chatApiRes.status} replyLen=${chatApiJson.data.reply.length}`);
    } else {
      runner.fail('API POST /api/v1/widget/chat', `status=${chatApiRes.status} body=${JSON.stringify(chatApiJson)}`);
    }

    const callNowApiRes = await fetch(`${apiUrl}/api/v1/widget/call-now`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Widget-Key': opts.widgetKey,
        Origin: externalOrigin
      },
      body: JSON.stringify({
        name: 'Meera Shah',
        phone: '+919825099882',
        topic: 'E2E Verification'
      })
    });
    const callNowApiJson = await callNowApiRes.json().catch(() => ({}));
    const reqId = callNowApiJson?.data?.requestId;
    if (
      callNowApiRes.status === 201 &&
      callNowApiJson?.data?.status === 'PENDING_WHATSAPP_PERMISSION' &&
      reqId
    ) {
      runner.pass('API POST /api/v1/widget/call-now', `201 PENDING_WHATSAPP_PERMISSION requestId=${reqId}`);

      const statusRes = await fetch(`${apiUrl}/api/v1/widget/call-now/${encodeURIComponent(reqId)}`, {
        headers: { 'X-Widget-Key': opts.widgetKey, Origin: externalOrigin }
      });
      const statusJson = await statusRes.json().catch(() => ({}));
      const d = statusJson?.data || {};
      if (
        statusRes.status === 200 &&
        d.status === 'PENDING_WHATSAPP_PERMISSION' &&
        d.visitorName === undefined &&
        d.phoneNormalized === undefined &&
        d.topic === undefined
      ) {
        runner.pass('API GET /api/v1/widget/call-now/:requestId (zero PII)', '200 OK, PII stripped');
      } else {
        runner.fail('API GET /api/v1/widget/call-now/:requestId', `status=${statusRes.status} data=${JSON.stringify(d)}`);
      }
    } else {
      runner.fail('API POST /api/v1/widget/call-now', `status=${callNowApiRes.status} body=${JSON.stringify(callNowApiJson)}`);
    }

    // Negative security checks: 401 invalid key, 403 unauthorized origin, 403 missing origin
    const invalidKeyRes = await fetch(`${apiUrl}/api/v1/widget/config`, {
      headers: { 'X-Widget-Key': 'enx_pub_invalid_999999', Origin: externalOrigin }
    });
    if (invalidKeyRes.status === 401) {
      runner.pass('Security: Invalid X-Widget-Key rejected', '401 Unauthorized');
    } else {
      runner.fail('Security: Invalid X-Widget-Key rejected', `Expected 401, got ${invalidKeyRes.status}`);
    }

    const badOriginRes = await fetch(`${apiUrl}/api/v1/widget/config`, {
      headers: { 'X-Widget-Key': opts.widgetKey, Origin: 'https://evil-unallowlisted.example' }
    });
    if (badOriginRes.status === 403) {
      runner.pass('Security: Unauthorized Origin rejected', '403 Forbidden');
    } else {
      runner.fail('Security: Unauthorized Origin rejected', `Expected 403, got ${badOriginRes.status}`);
    }

    const noOriginRes = await fetch(`${apiUrl}/api/v1/widget/config`, {
      headers: { 'X-Widget-Key': opts.widgetKey }
    });
    if (noOriginRes.status === 403) {
      runner.pass('Security: Missing Origin when allowAnyOrigin=false rejected', '403 Forbidden');
    } else {
      runner.fail('Security: Missing Origin when allowAnyOrigin=false rejected', `Expected 403, got ${noOriginRes.status}`);
    }

    console.log(`\n  Screenshots saved to: ${screenshotsOut}`);
  } finally {
    if (cdp) cdp.close();
    if (chromeProc && !chromeProc.killed) {
      chromeProc.kill('SIGTERM');
    }
    for (const child of spawnedChildren) {
      if (!child.killed) {
        if (process.platform === 'win32' && child.pid) {
          spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
        } else {
          child.kill('SIGTERM');
        }
      }
    }
    for (const srv of serversToClose) {
      try {
        srv.close();
      } catch {
        // ignore
      }
    }
    if (chromeProfileDir && fs.existsSync(chromeProfileDir)) {
      try {
        fs.rmSync(chromeProfileDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
    }
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const runner = new CheckRunner();
  const scratchDir = fs.mkdtempSync(path.join(os.tmpdir(), 'emperornexus-e2e-'));

  console.log('=== EmperorNexus Black-Box Acceptance & E2E Suite ===');
  try {
    runStaticBrandingScan(runner);
    await runBrandAssetsCheck(runner);
    if (!opts.skipBrowser) {
      await runBrowserAndE2EChecks(runner, opts, scratchDir);
    }
  } catch (err) {
    runner.fail('Unhandled suite error', err instanceof Error ? err.stack || err.message : String(err));
  }

  const summary = runner.summary();
  console.log(`\n=== Summary: ${summary.passed}/${summary.total} checks passed (${summary.failed} failed) ===`);
  if (summary.failed > 0) {
    process.exitCode = 1;
  }
}

main();
