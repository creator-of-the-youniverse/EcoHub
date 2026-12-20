import express from 'express';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

export interface NormalizedLiveYouniverse {
  id: string;
  handle: string;
  displayName: string;
  domain: string;
  kind: 'PERSON' | 'AGENT' | 'SYSTEM';
  tier: 'FREE' | 'PAID' | 'ENTERPRISE';
  isHomeverse: boolean;
  parentHomeverseHandle: string;
  squad: string;
  monetizationStage: string;
  region: string;
  city: string;
  lat: number;
  lng: number;
  bio: string;
  activeUsers: number;
  weaverWidgetsCount: number;
  booksShelfCount: number;
  oracleSessionsCount: number;
  status: 'active' | 'archived';
  isPublic: boolean;
  ownerId: string;
  ownerName: string;
  createdAt: string;
  updatedAt: string;
}

interface IngestedEcosystemEvent {
  id: string;
  receivedAt: string;
  source: string;
  eventType:
    | 'NEON_YOUNIVERSE_SYNC'
    | 'AT_LINE_CLAIM'
    | 'NOTNOTES_WIDGET_PUBLISH'
    | 'BOOKS_OS_COMMIT'
    | 'BATCH_SUBDOMAIN_SYNC';
  normalizedYouniverse: NormalizedLiveYouniverse;
}

// Live in-memory registry & ring buffer populated strictly from real webhooks, batch syncs, and upstream pulls (zero mock data)
const liveYouniverseRegistry = new Map<string, NormalizedLiveYouniverse>();
const recentWebhookEvents: IngestedEcosystemEvent[] = [];

// Runtime-adjustable upstream endpoints (initialized from env vars, configurable from Admin Bridge UI)
const runtimeConfig = {
  upstreamApiUrl: process.env.ITSYOUONLINE_API_URL || 'https://itsyouonline.com/api',
  booksOsUrl: process.env.BOOKS_OS_API_URL || 'https://books.itsyouonline.com/api',
  webhookSecretConfigured: Boolean(process.env.ITSYOUONLINE_WEBHOOK_SECRET),
};

const REGION_COORDINATE_DEFAULTS: Record<string, { city: string; lat: number; lng: number }> = {
  'North America': { city: 'San Francisco', lat: 37.7749, lng: -122.4194 },
  Europe: { city: 'Berlin', lat: 52.52, lng: 13.405 },
  'Asia-Pacific': { city: 'Singapore', lat: 1.3521, lng: 103.8198 },
  'Latin America': { city: 'São Paulo', lat: -23.5505, lng: -46.6333 },
  'Middle East & Africa': { city: 'Dubai', lat: 25.2048, lng: 55.2708 },
};

const VALID_STAGES = new Set([
  'STAGE_0',
  'STAGE_1',
  'STAGE_2',
  'STAGE_3',
  'STAGE_4',
  'STAGE_5',
  'STAGE_6',
  'STAGE_7',
]);

function cleanHandleValue(raw: unknown, fallback = ''): string {
  const cleaned = String(raw ?? '')
    .toLowerCase()
    .replace(/^@/, '')
    .replace(/\.itsyouonline\.com$/i, '')
    .replace(/[^a-z0-9\-]/g, '')
    .slice(0, 32);
  return cleaned.length >= 2 ? cleaned : fallback;
}

function isSafeHttpsUpstreamUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.endsWith('.internal') ||
      host.endsWith('.local')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function verifyWebhookSecret(req: express.Request): boolean {
  const configured = process.env.ITSYOUONLINE_WEBHOOK_SECRET;
  if (!configured) return true;
  // Allow same-origin Admin Bridge test requests from the dashboard UI
  const origin = req.headers.origin || '';
  const host = req.headers.host || '';
  if (origin && host && origin.includes(host)) return true;

  const provided = String(req.headers['x-youniverse-signature'] || '');
  if (!provided || provided.length !== configured.length) return false;
  return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(configured));
}

function normalizeYouniversePayload(
  body: Record<string, unknown>,
  existing?: NormalizedLiveYouniverse
): NormalizedLiveYouniverse {
  const handle = cleanHandleValue(body.handle, existing?.handle || 'sovereign-node');
  const rawRegion = String(body.region || existing?.region || 'North America');
  const region = REGION_COORDINATE_DEFAULTS[rawRegion] ? rawRegion : 'North America';
  const geoDefault = REGION_COORDINATE_DEFAULTS[region];

  const kindRaw = String(body.type || body.kind || existing?.kind || 'PERSON');
  const kind = (['PERSON', 'AGENT', 'SYSTEM'].includes(kindRaw)
    ? kindRaw
    : 'PERSON') as 'PERSON' | 'AGENT' | 'SYSTEM';

  // Resolve Homeverse hub vs. purchased satellite subdomain relationship
  const rawParent = cleanHandleValue(
    body.parentHomeverseHandle ?? body.parent_homeverse_handle ?? existing?.parentHomeverseHandle,
    ''
  );
  const validParent = rawParent && rawParent !== handle ? rawParent : '';

  let isHomeverse: boolean;
  if (typeof body.isHomeverse === 'boolean') {
    isHomeverse = body.isHomeverse;
  } else if (typeof body.is_homeverse === 'boolean') {
    isHomeverse = body.is_homeverse;
  } else if (existing) {
    isHomeverse = existing.isHomeverse;
  } else {
    isHomeverse = kind === 'PERSON' && !validParent;
  }

  // Enforce invariant: a Homeverse cannot have a parentHomeverseHandle
  const parentHomeverseHandle = isHomeverse ? '' : validParent;

  const tierRaw = String(
    body.tier || existing?.tier || (isHomeverse ? 'FREE' : 'PAID')
  );
  const tier = (['FREE', 'PAID', 'ENTERPRISE'].includes(tierRaw)
    ? tierRaw
    : isHomeverse
    ? 'FREE'
    : 'PAID') as 'FREE' | 'PAID' | 'ENTERPRISE';

  const notNotesList = Array.isArray(body.notNotes) ? body.notNotes : [];
  const sessionsList = Array.isArray(body.sessions) ? body.sessions : [];

  const approvedWidgets =
    typeof body.weaverWidgetsCount === 'number'
      ? Math.max(0, body.weaverWidgetsCount)
      : typeof body.weaver_widgets_count === 'number'
      ? Math.max(0, body.weaver_widgets_count)
      : notNotesList.length > 0
      ? notNotesList.filter((n: { status?: string }) => n.status === 'APPROVED').length
      : existing?.weaverWidgetsCount ?? 0;

  const archivedBooks =
    typeof body.booksShelfCount === 'number'
      ? Math.min(420, Math.max(0, body.booksShelfCount))
      : typeof body.books_shelf_count === 'number'
      ? Math.min(420, Math.max(0, body.books_shelf_count))
      : notNotesList.length > 0
      ? notNotesList.filter((n: { status?: string }) => n.status === 'ARCHIVED_TO_BOOKS').length
      : existing?.booksShelfCount ?? 0;

  const activeUsers =
    typeof body.activeUsers === 'number'
      ? Math.max(0, body.activeUsers)
      : typeof body.active_users === 'number'
      ? Math.max(0, body.active_users)
      : sessionsList.length > 0
      ? sessionsList.length
      : existing?.activeUsers ?? 1;

  const oracleSessionsCount =
    typeof body.oracleSessionsCount === 'number'
      ? Math.max(0, body.oracleSessionsCount)
      : typeof body.oracle_sessions_count === 'number'
      ? Math.max(0, body.oracle_sessions_count)
      : existing?.oracleSessionsCount ?? 0;

  const stageRaw = String(
    body.monetizationStage || body.monetization_stage || existing?.monetizationStage || 'STAGE_0'
  );
  const monetizationStage = VALID_STAGES.has(stageRaw) ? stageRaw : 'STAGE_0';

  const nowIso = new Date().toISOString();
  const createdAt =
    typeof body.claimedAt === 'string' && body.claimedAt
      ? body.claimedAt
      : typeof body.createdAt === 'string' && body.createdAt
      ? body.createdAt
      : typeof body.created_at === 'string' && body.created_at
      ? body.created_at
      : existing?.createdAt || nowIso;

  const ownerIdRaw = String(body.ownerId || body.owner_id || existing?.ownerId || `owner_${handle}`)
    .replace(/[^a-zA-Z0-9_\-]/g, '')
    .slice(0, 128);

  return {
    id: `ynv_${handle}`,
    handle,
    displayName: String(
      body.displayName || body.display_name || existing?.displayName || `@${handle} ${isHomeverse ? 'Homeverse' : 'Youniverse'}`
    ).slice(0, 80),
    domain: `${handle}.itsyouonline.com`,
    kind,
    tier,
    isHomeverse,
    parentHomeverseHandle,
    squad: String(body.squad || existing?.squad || '1. Identity & Foundation').slice(0, 64),
    monetizationStage,
    region,
    city: String(body.city || existing?.city || geoDefault.city).slice(0, 64),
    lat: typeof body.lat === 'number' ? body.lat : existing?.lat ?? geoDefault.lat,
    lng: typeof body.lng === 'number' ? body.lng : existing?.lng ?? geoDefault.lng,
    bio: String(
      body.bio ||
        existing?.bio ||
        (isHomeverse
          ? `Primary free Homeverse hub at ${handle}.itsyouonline.com tracking linked sovereign subdomains.`
          : parentHomeverseHandle
          ? `Purchased subdomain Youniverse tracked under @${parentHomeverseHandle} Homeverse.`
          : `Live sovereign territory synced from itsyouonline.com Neon DB.`)
    ).slice(0, 280),
    activeUsers,
    weaverWidgetsCount: approvedWidgets,
    booksShelfCount: archivedBooks,
    oracleSessionsCount,
    status: body.status === 'archived' ? 'archived' : 'active',
    isPublic: body.isPublic === false ? false : true,
    ownerId: ownerIdRaw || `owner_${handle}`,
    ownerName: String(body.ownerName || body.owner_name || existing?.ownerName || `@${handle}`).slice(0, 80),
    createdAt,
    updatedAt: nowIso,
  };
}

function recordIngestedNode(
  node: NormalizedLiveYouniverse,
  source: string,
  eventType: IngestedEcosystemEvent['eventType']
): IngestedEcosystemEvent {
  liveYouniverseRegistry.set(node.handle, node);
  const eventRecord: IngestedEcosystemEvent = {
    id: `evt_${Date.now()}_${node.handle}`,
    receivedAt: new Date().toISOString(),
    source,
    eventType,
    normalizedYouniverse: node,
  };
  recentWebhookEvents.unshift(eventRecord);
  if (recentWebhookEvents.length > 100) {
    recentWebhookEvents.pop();
  }
  return eventRecord;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Allow CORS from *.itsyouonline.com subdomains and local dev
  app.use((req, res, next) => {
    const origin = req.headers.origin || '*';
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Youniverse-Signature'
    );
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // 1. Health & Topology Endpoint for creatoroftheyouniverse.itsyouonline.com
  app.get('/api/ecosystem/health', (_req, res) => {
    const nodes = Array.from(liveYouniverseRegistry.values()).filter((n) => n.status === 'active');
    const homeverseCount = nodes.filter((n) => n.isHomeverse).length;
    const satelliteCount = nodes.filter((n) => !n.isHomeverse && Boolean(n.parentHomeverseHandle)).length;

    res.json({
      status: 'operational',
      databaseDriver: '@neondatabase/serverless (NEON ONLY — ZERO ORM)',
      hubDomain: 'creatoroftheyouniverse.itsyouonline.com',
      parentDomain: 'itsyouonline.com',
      upstreamApiUrl: runtimeConfig.upstreamApiUrl,
      booksOsUrl: runtimeConfig.booksOsUrl,
      webhookAuthConfigured: runtimeConfig.webhookSecretConfigured,
      trackedSubdomainsCount: nodes.length,
      homeverseCount,
      satelliteYouniverseCount: satelliteCount,
      ingestedEventsCount: recentWebhookEvents.length,
      timestamp: new Date().toISOString(),
    });
  });

  // 1b. Update Upstream Portals OS & Books OS API Endpoints at Runtime
  app.post('/api/ecosystem/config', (req, res) => {
    const { upstreamApiUrl, booksOsUrl } = req.body || {};
    if (typeof upstreamApiUrl === 'string' && upstreamApiUrl.trim()) {
      if (!isSafeHttpsUpstreamUrl(upstreamApiUrl.trim())) {
        res.status(400).json({ ok: false, error: 'Portals OS API URL must be a valid public HTTPS endpoint.' });
        return;
      }
      runtimeConfig.upstreamApiUrl = upstreamApiUrl.trim().replace(/\/+$/, '');
    }
    if (typeof booksOsUrl === 'string' && booksOsUrl.trim()) {
      if (!isSafeHttpsUpstreamUrl(booksOsUrl.trim())) {
        res.status(400).json({ ok: false, error: 'Books OS API URL must be a valid public HTTPS endpoint.' });
        return;
      }
      runtimeConfig.booksOsUrl = booksOsUrl.trim().replace(/\/+$/, '');
    }
    res.json({
      ok: true,
      upstreamApiUrl: runtimeConfig.upstreamApiUrl,
      booksOsUrl: runtimeConfig.booksOsUrl,
    });
  });

  // 2. Canonical Field-by-Field Mapping Specification (Neon Serverless SQL -> Creator Hub)
  app.get('/api/ecosystem/schema-mapping', (_req, res) => {
    res.json({
      mappings: [
        {
          hubField: 'handle / domain',
          neonSqlSource: 'SELECT handle FROM youniverses WHERE id = $1',
          resolutionRule:
            'Normalized lowercase @handle mapped to `${handle}.itsyouonline.com` across all *.itsyouonline.com subdomains.',
        },
        {
          hubField: 'isHomeverse & parentHomeverseHandle',
          neonSqlSource:
            'SELECT is_homeverse, parent_homeverse_handle FROM youniverses WHERE id = $1',
          resolutionRule:
            'Enforces 1 free initial Homeverse hub per person (is_homeverse = TRUE) and tracks all of that owner’s purchased satellite subdomains via parent_homeverse_handle.',
        },
        {
          hubField: 'kind & tier',
          neonSqlSource: 'SELECT type, tier FROM youniverses WHERE id = $1',
          resolutionRule:
            'Direct 1:1 Neon SQL enum sync: type (PERSON | AGENT | SYSTEM) & tier (FREE for initial Homeverse | PAID | ENTERPRISE for purchased subdomains).',
        },
        {
          hubField: 'ownerId & ownerName',
          neonSqlSource:
            'SELECT u.id, u.display_name FROM youniverses y JOIN users u ON u.id = y.owner_id',
          resolutionRule:
            'Mapped to sovereign owner UUID and public display alias (raw email PII stripped at edge).',
        },
        {
          hubField: 'activeUsers & deviceType',
          neonSqlSource:
            'SELECT COUNT(*) FROM sessions WHERE user_id = $1 AND expires_at > NOW() AND revoked_at IS NULL',
          resolutionRule:
            'Aggregates live JWT sessions in Neon DB + NFC device_trust handoffs across Homeverse & linked satellite subdomains.',
        },
        {
          hubField: 'weaverWidgetsCount',
          neonSqlSource:
            "SELECT COUNT(*) FROM not_notes WHERE youniverse_id = $1 AND status = 'APPROVED'",
          resolutionRule:
            'Counts sandboxed React applets persisted in the owner not_notes Neon table.',
        },
        {
          hubField: 'booksShelfCount',
          neonSqlSource:
            "SELECT COUNT(*) FROM books_shelves WHERE handle = $1 (or not_notes WHERE status = 'ARCHIVED_TO_BOOKS')",
          resolutionRule:
            'Tracks 10-Book weekly shelves committed to the 14-Tower / 420-Shelf Books OS Neon DB vault.',
        },
        {
          hubField: 'region, city, lat, lng',
          neonSqlSource:
            'SELECT region, city, lat, lng FROM youniverses WHERE id = $1 (or edge GeoIP headers)',
          resolutionRule:
            'Plots real-time geographic coordinates & Homeverse-to-Satellite orbital connections on InteractiveWorldMap.',
        },
      ],
    });
  });

  // 3. Single Subdomain Neon DB Webhook Ingestion Endpoint
  app.post('/api/ecosystem/webhook/neon-sync', (req, res) => {
    if (!verifyWebhookSecret(req)) {
      res.status(401).json({ ok: false, error: 'Invalid X-Youniverse-Signature header.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const handle = cleanHandleValue(body.handle);
    if (!handle) {
      res.status(400).json({ ok: false, error: 'A valid lowercase handle (2-32 chars) is required.' });
      return;
    }

    const existing = liveYouniverseRegistry.get(handle);
    const normalizedYouniverse = normalizeYouniversePayload(body, existing);
    const eventType = (['NEON_YOUNIVERSE_SYNC', 'AT_LINE_CLAIM', 'NOTNOTES_WIDGET_PUBLISH', 'BOOKS_OS_COMMIT'].includes(
      String(body.eventType)
    )
      ? body.eventType
      : 'NEON_YOUNIVERSE_SYNC') as IngestedEcosystemEvent['eventType'];

    const eventRecord = recordIngestedNode(
      normalizedYouniverse,
      String(body.source || 'itsyouonline.com/neon-webhook'),
      eventType
    );

    res.status(200).json({
      ok: true,
      event: eventRecord,
    });
  });

  // 3b. Bulk Subdomain Batch Sync Endpoint (Ingests all *.itsyouonline.com Homeverses + Purchased Satellites from Neon DB)
  app.post('/api/ecosystem/webhook/batch-sync', (req, res) => {
    if (!verifyWebhookSecret(req)) {
      res.status(401).json({ ok: false, error: 'Invalid X-Youniverse-Signature header.' });
      return;
    }

    const body = (req.body || {}) as { source?: string; youniverses?: Record<string, unknown>[] };
    const list = Array.isArray(body.youniverses) ? body.youniverses : [];
    if (list.length === 0) {
      res.status(400).json({ ok: false, error: 'Provide a non-empty youniverses[] array.' });
      return;
    }

    const source = String(body.source || 'itsyouonline.com/neon-batch-sync');
    const synced: NormalizedLiveYouniverse[] = [];

    for (const rawItem of list.slice(0, 500)) {
      const handle = cleanHandleValue(rawItem?.handle);
      if (!handle) continue;
      const existing = liveYouniverseRegistry.get(handle);
      const normalized = normalizeYouniversePayload(rawItem, existing);
      recordIngestedNode(normalized, source, 'BATCH_SUBDOMAIN_SYNC');
      synced.push(normalized);
    }

    res.status(200).json({
      ok: true,
      syncedCount: synced.length,
      homeverseCount: synced.filter((s) => s.isHomeverse).length,
      satelliteCount: synced.filter((s) => !s.isHomeverse && Boolean(s.parentHomeverseHandle)).length,
      youniverses: synced,
    });
  });

  // 3c. Books OS Dedicated Webhook Endpoint (books.itsyouonline.com Neon DB -> 14 Towers / 420 Shelves / 4,200 Books)
  app.post('/api/ecosystem/webhook/books-sync', (req, res) => {
    if (!verifyWebhookSecret(req)) {
      res.status(401).json({ ok: false, error: 'Invalid X-Youniverse-Signature header.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const handle = cleanHandleValue(body.handle);
    if (!handle) {
      res.status(400).json({ ok: false, error: 'A valid lowercase handle (2-32 chars) is required.' });
      return;
    }

    const tower = Math.min(14, Math.max(1, Number(body.tower) || 1));
    const shelf = Math.min(420, Math.max(1, Number(body.shelf) || 1));
    const bookSlot = Math.min(10, Math.max(1, Number(body.bookSlot) || 8));
    const committedShelvesCount = Math.min(
      420,
      Math.max(1, Number(body.committedShelvesCount) || shelf)
    );

    const existing = liveYouniverseRegistry.get(handle);
    const normalizedYouniverse = normalizeYouniversePayload(
      {
        ...body,
        handle,
        booksShelfCount: committedShelvesCount,
        bio: body.summaryTitle
          ? `Books OS Neon Vault Commit: Tower ${tower} · Shelf ${shelf} · Book ${bookSlot} (${String(body.summaryTitle)})`
          : existing?.bio || `Books OS Neon Vault Synced from books.itsyouonline.com (Tower ${tower}, Shelf ${shelf}).`,
      },
      existing
    );

    const eventRecord = recordIngestedNode(
      normalizedYouniverse,
      'books.itsyouonline.com/neon-vault-webhook',
      'BOOKS_OS_COMMIT'
    );

    res.status(200).json({
      ok: true,
      tower,
      shelf,
      bookSlot,
      event: eventRecord,
    });
  });

  // 3d. On-Demand Pull from Upstream itsyouonline.com Subdomain Export API
  app.post('/api/ecosystem/pull-upstream', async (_req, res) => {
    const baseUrl = runtimeConfig.upstreamApiUrl.replace(/\/+$/, '');
    const targetUrl = `${baseUrl}/ecosystem/export-subdomains`;

    if (!isSafeHttpsUpstreamUrl(targetUrl)) {
      res.status(400).json({
        ok: false,
        error: 'Configured upstreamApiUrl must be a public HTTPS URL.',
      });
      return;
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const upstreamRes = await fetch(targetUrl, {
        headers: {
          Accept: 'application/json',
          ...(process.env.ITSYOUONLINE_WEBHOOK_SECRET
            ? { 'X-Youniverse-Signature': process.env.ITSYOUONLINE_WEBHOOK_SECRET }
            : {}),
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!upstreamRes.ok) {
        res.status(502).json({
          ok: false,
          upstreamUrl: targetUrl,
          error: `Upstream itsyouonline.com returned HTTP ${upstreamRes.status}. Ensure GET ${targetUrl} is deployed from the Master PRD.`,
        });
        return;
      }

      const data = (await upstreamRes.json()) as {
        youniverses?: Record<string, unknown>[];
      };
      const items = Array.isArray(data.youniverses) ? data.youniverses : [];
      const synced: NormalizedLiveYouniverse[] = [];

      for (const rawItem of items.slice(0, 500)) {
        const handle = cleanHandleValue(rawItem?.handle);
        if (!handle) continue;
        const existing = liveYouniverseRegistry.get(handle);
        const normalized = normalizeYouniversePayload(rawItem, existing);
        recordIngestedNode(normalized, targetUrl, 'BATCH_SUBDOMAIN_SYNC');
        synced.push(normalized);
      }

      res.json({
        ok: true,
        upstreamUrl: targetUrl,
        syncedCount: synced.length,
        youniverses: synced,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        upstreamUrl: targetUrl,
        error:
          err instanceof Error
            ? `Could not reach ${targetUrl}: ${err.message}`
            : `Could not reach ${targetUrl}.`,
      });
    }
  });

  // 4. Outbound JSON Feed Endpoint (Full Live Subdomain Registry + Homeverse Rollups)
  app.get('/api/ecosystem/feed', (_req, res) => {
    const youniverses = Array.from(liveYouniverseRegistry.values()).filter(
      (n) => n.status === 'active' && n.isPublic
    );
    const homeverses = youniverses.filter((n) => n.isHomeverse);
    const satellites = youniverses.filter(
      (n) => !n.isHomeverse && Boolean(n.parentHomeverseHandle)
    );

    res.json({
      hub: 'creatoroftheyouniverse.itsyouonline.com',
      databaseArchitecture: 'NEON_ONLY_SERVERLESS_POSTGRES',
      generatedAt: new Date().toISOString(),
      totalTrackedSubdomains: youniverses.length,
      homeverseCount: homeverses.length,
      satelliteYouniverseCount: satellites.length,
      youniverses,
      recentIngestedEvents: recentWebhookEvents,
    });
  });

  // 4b. Dedicated Homeverse Tracking Node Endpoint (Returns a Homeverse + All Purchased Satellite Subdomains Under It)
  app.get('/api/ecosystem/homeverse/:handle', (req, res) => {
    const handle = cleanHandleValue(req.params.handle);
    if (!handle) {
      res.status(400).json({ ok: false, error: 'Invalid Homeverse handle.' });
      return;
    }

    const homeverse = liveYouniverseRegistry.get(handle) || null;
    const purchasedSubYouniverses = Array.from(liveYouniverseRegistry.values()).filter(
      (n) => n.status === 'active' && n.parentHomeverseHandle === handle
    );

    const portfolio = homeverse ? [homeverse, ...purchasedSubYouniverses] : purchasedSubYouniverses;
    res.json({
      ok: Boolean(homeverse),
      homeverseHandle: handle,
      homeverse,
      purchasedSubYouniverses,
      portfolioTotals: {
        totalSubdomains: portfolio.length,
        purchasedSubdomainsCount: purchasedSubYouniverses.length,
        totalActiveUsers: portfolio.reduce((acc, n) => acc + n.activeUsers, 0),
        totalWeaverApplets: portfolio.reduce((acc, n) => acc + n.weaverWidgetsCount, 0),
        totalBooksShelves: portfolio.reduce((acc, n) => acc + n.booksShelfCount, 0),
      },
    });
  });

  // Mount Vite middleware in development or static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[Creator of the Youniverse Hub] Listening on http://0.0.0.0:${PORT}`
    );
  });
}

startServer();
