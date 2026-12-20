import React, { useState, useEffect } from 'react';
import {
  Network,
  Webhook,
  CheckCircle2,
  RefreshCw,
  Copy,
  Check,
  Play,
  FileText,
  Download,
  BookOpen,
  Settings2,
  CloudDownload,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  MacroRegion,
  YouniverseTier,
  MonetizationStage,
} from '../types';

interface SchemaMappingItem {
  hubField: string;
  neonSqlSource: string;
  resolutionRule: string;
}

interface HealthResponse {
  status: string;
  databaseDriver?: string;
  hubDomain: string;
  parentDomain: string;
  upstreamApiUrl: string;
  booksOsUrl: string;
  webhookAuthConfigured: boolean;
  trackedSubdomainsCount?: number;
  homeverseCount?: number;
  satelliteYouniverseCount?: number;
  ingestedEventsCount: number;
  timestamp: string;
}

interface IntegrationBridgePanelProps {
  currentUser: User | null;
  isAdmin: boolean;
  firestoreCount: number;
  onPullUpstreamFromItsYouOnline: () => Promise<{ syncedCount: number; message: string }>;
  onIngestWebhookToFirestore: (normalized: {
    handle: string;
    displayName: string;
    kind: 'PERSON' | 'AGENT';
    tier: YouniverseTier;
    isHomeverse: boolean;
    parentHomeverseHandle: string;
    squad: string;
    monetizationStage: MonetizationStage;
    region: MacroRegion;
    city: string;
    lat: number;
    lng: number;
    bio: string;
    activeUsers: number;
    weaverWidgetsCount: number;
    booksShelfCount: number;
    oracleSessionsCount: number;
    ownerName: string;
  }) => Promise<void>;
  onRefreshLiveFeed: () => Promise<void>;
  onRequestSignIn: () => Promise<void>;
}

const ANTIGRAVITY_PROMPTS = {
  portalsBackend: `CRITICAL ARCHITECTURAL RULE: DO NOT USE PRISMA OR ANY ORM.
Use ONLY Neon Serverless PostgreSQL (@neondatabase/serverless) with raw parameterized SQL tagged-template queries:
  import { neon } from '@neondatabase/serverless';
  export const sql = neon(process.env.DATABASE_URL!);

You are building in the itsyouonline.com (Portals OS v2.0) repository. Implement the Homeverse + Purchased Satellite Subdomain Neon SQL schema and webhook emitter connecting itsyouonline.com to https://creatoroftheyouniverse.itsyouonline.com:

1. HOMEVERSE ARCHITECTURE IN NEON POSTGRESQL (sql/001_neon_schema.sql):
   - Every person gets ONE free initial subdomain Youniverse called their Homeverse (is_homeverse = TRUE, tier = 'FREE', parent_homeverse_handle = NULL).
   - Every additional subdomain Youniverse purchased by that person is linked to their Homeverse (is_homeverse = FALSE, tier IN ('PAID', 'ENTERPRISE'), parent_homeverse_handle = '<owner-homeverse-handle>').
   - Enforce max 1 free Homeverse per owner with:
     CREATE UNIQUE INDEX IF NOT EXISTS uniq_one_free_homeverse_per_user ON youniverses(owner_id) WHERE is_homeverse = TRUE;

2. NEON SQL WEBHOOK EMITTER & BATCH EXPORT (src/server/services/creatorHubBridge.ts):
   - On single claim/update, POST normalized payload (including isHomeverse & parentHomeverseHandle) to:
     https://creatoroftheyouniverse.itsyouonline.com/api/ecosystem/webhook/neon-sync
   - For full subdomain sync, POST all live *.itsyouonline.com rows to:
     https://creatoroftheyouniverse.itsyouonline.com/api/ecosystem/webhook/batch-sync
   - Also expose GET /api/ecosystem/export-subdomains returning { youniverses: [...] } so Creator Hub can pull live subdomains on demand.`,

  booksOsApi: `CRITICAL ARCHITECTURAL RULE: DO NOT USE PRISMA OR ANY ORM.
Use ONLY Neon Serverless PostgreSQL (@neondatabase/serverless) with raw parameterized SQL tagged-template queries:
  import { neon } from '@neondatabase/serverless';
  export const sql = neon(process.env.DATABASE_URL!);

You are building in the books.itsyouonline.com (Books OS — The Younique Archives) repository. Create the Neon SQL table, REST API, and webhook emitter that links Books OS (14 Towers, 420 Shelves, 4,200 Books) to both itsyouonline.com and https://creatoroftheyouniverse.itsyouonline.com:

1. NEON SQL TABLE (books_shelves):
   CREATE TABLE IF NOT EXISTS books_shelves (
     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
     handle TEXT NOT NULL REFERENCES youniverses(handle) ON DELETE CASCADE,
     tower INTEGER NOT NULL CHECK (tower BETWEEN 1 AND 14),
     shelf INTEGER NOT NULL CHECK (shelf BETWEEN 1 AND 420),
     book_slot INTEGER NOT NULL CHECK (book_slot BETWEEN 1 AND 10),
     summary_title TEXT NOT NULL,
     book_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
     source_not_note_id UUID REFERENCES not_notes(id) ON DELETE SET NULL,
     committed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
     UNIQUE (handle, tower, shelf, book_slot)
   );

2. EMIT REAL-TIME WEBHOOK TO CREATOR HUB:
   - Whenever POST /api/books-os/commit-shelf succeeds, POST to:
     https://creatoroftheyouniverse.itsyouonline.com/api/ecosystem/webhook/books-sync
     with { handle, tower, shelf, bookSlot, committedShelvesCount, summaryTitle }.`,

  portalsDesktop: `You are building in the itsyouonline.com (Portals OS v2.0 Frontend) repository. Integrate https://creatoroftheyouniverse.itsyouonline.com directly into Portals OS:

1. @ LINE GATEWAY & START MENU:
   - Resolve "@creator" or "@creatoroftheyouniverse" to https://creatoroftheyouniverse.itsyouonline.com and register "Youniverse Command Hub" in the Start Menu.

2. POSTMESSAGE TELEMETRY BRIDGE (BrowserWindowApp.tsx):
   - When loading creatoroftheyouniverse.itsyouonline.com inside Portals OS, post either PORTALS_OS_TELEMETRY_SYNC (single Homeverse/subdomain) or PORTALS_OS_BATCH_SYNC (user's Homeverse + all purchased satellite subdomains):
     iframeRef.current?.contentWindow?.postMessage({
       type: 'PORTALS_OS_TELEMETRY_SYNC',
       payload: {
         handle: currentYouniverse.handle,
         displayName: currentYouniverse.displayName,
         kind: currentYouniverse.type,
         tier: currentYouniverse.tier,
         isHomeverse: currentYouniverse.isHomeverse,
         parentHomeverseHandle: currentYouniverse.parentHomeverseHandle || '',
         region: currentYouniverse.region || 'North America',
         city: currentYouniverse.city || 'San Francisco',
         lat: currentYouniverse.lat || 37.7749,
         lng: currentYouniverse.lng || -122.4194,
         activeUsers: activeSessionsCount,
         weaverWidgetsCount: approvedNotNotesCount,
         booksShelfCount: booksVaultShelvesCount,
         oracleSessionsCount: oracleRunsCount,
         ownerName: currentUser.displayName || ('@' + currentYouniverse.handle)
       }
     }, '*');`,
};

export const IntegrationBridgePanel: React.FC<IntegrationBridgePanelProps> = ({
  currentUser,
  firestoreCount,
  onPullUpstreamFromItsYouOnline,
  onIngestWebhookToFirestore,
  onRefreshLiveFeed,
  onRequestSignIn,
}) => {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [mappings, setMappings] = useState<SchemaMappingItem[]>([]);
  const [loadingHealth, setLoadingHealth] = useState(false);
  const [masterPrdText, setMasterPrdText] = useState<string>('');
  const [activeBlueprintTab, setActiveBlueprintTab] = useState<
    'portalsBackend' | 'booksOsApi' | 'portalsDesktop' | 'fullPrd'
  >('portalsBackend');

  const [upstreamApiInput, setUpstreamApiInput] = useState('https://itsyouonline.com/api');
  const [booksOsApiInput, setBooksOsApiInput] = useState('https://books.itsyouonline.com/api');
  const [savingConfig, setSavingConfig] = useState(false);

  const [pullingUpstream, setPullingUpstream] = useState(false);
  const [simulatingWebhook, setSimulatingWebhook] = useState(false);
  const [simulatingBooks, setSimulatingBooks] = useState(false);

  // Live Neon DB Subdomain Webhook Tester State (supports Homeverse & Linked Purchased Satellite)
  const [simHandle, setSimHandle] = useState('');
  const [simIsHomeverse, setSimIsHomeverse] = useState<boolean>(true);
  const [simParentHomeverse, setSimParentHomeverse] = useState<string>('');
  const [simRegion, setSimRegion] = useState<MacroRegion>('North America');
  const [simWidgets, setSimWidgets] = useState(0);
  const [simBooks, setSimBooks] = useState(0);

  // Books OS Simulator State
  const [booksHandle, setBooksHandle] = useState('');
  const [booksTower, setBooksTower] = useState(1);
  const [booksShelf, setBooksShelf] = useState(1);
  const [booksSlot, setBooksSlot] = useState(8);
  const [booksTitle, setBooksTitle] = useState('');

  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fetchBridgeTelemetry = async () => {
    try {
      setLoadingHealth(true);
      const [hRes, mRes, prdRes] = await Promise.all([
        fetch('/api/ecosystem/health'),
        fetch('/api/ecosystem/schema-mapping'),
        fetch('/MASTER_INTEGRATION_PRD.md'),
      ]);
      if (hRes.ok) {
        const hData: HealthResponse = await hRes.json();
        setHealth(hData);
        setUpstreamApiInput(hData.upstreamApiUrl);
        setBooksOsApiInput(hData.booksOsUrl);
      }
      if (mRes.ok) {
        const data = await mRes.json();
        setMappings(data.mappings || []);
      }
      if (prdRes.ok) {
        setMasterPrdText(await prdRes.text());
      }
    } catch (err) {
      console.error('Bridge check error:', err);
    } finally {
      setLoadingHealth(false);
    }
  };

  useEffect(() => {
    fetchBridgeTelemetry();
  }, []);

  const handleSaveEndpoints = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingConfig(true);
      const res = await fetch('/api/ecosystem/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          upstreamApiUrl: upstreamApiInput,
          booksOsUrl: booksOsApiInput,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        await fetchBridgeTelemetry();
        setStatusNotice(
          `Updated upstream Neon DB API endpoints: Portals OS (${data.upstreamApiUrl}) & Books OS (${data.booksOsUrl}).`
        );
      } else {
        setStatusNotice(data.error || 'Failed to update endpoints.');
      }
    } catch (err) {
      setStatusNotice(err instanceof Error ? err.message : 'Failed to update endpoints.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handlePullUpstream = async () => {
    try {
      setPullingUpstream(true);
      setStatusNotice(null);
      const result = await onPullUpstreamFromItsYouOnline();
      await fetchBridgeTelemetry();
      setStatusNotice(result.message);
    } catch (err) {
      setStatusNotice(err instanceof Error ? err.message : 'Upstream sync failed.');
    } finally {
      setPullingUpstream(false);
    }
  };

  const handleTestNeonWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedHandle = simHandle.trim().toLowerCase().replace(/^@/, '').replace(/[^a-z0-9\-]/g, '');
    if (cleanedHandle.length < 2) {
      setStatusNotice('Enter a valid lowercase subdomain handle (at least 2 characters).');
      return;
    }

    const cleanedParent = simIsHomeverse
      ? ''
      : simParentHomeverse.trim().toLowerCase().replace(/^@/, '').replace(/[^a-z0-9\-]/g, '');

    if (!simIsHomeverse && cleanedParent.length < 2) {
      setStatusNotice('Enter the owner’s parent Homeverse @handle to link this purchased subdomain.');
      return;
    }

    try {
      setSimulatingWebhook(true);
      setStatusNotice(null);

      const response = await fetch('/api/ecosystem/webhook/neon-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'itsyouonline.com/neon-serverless',
          eventType: 'AT_LINE_CLAIM',
          handle: cleanedHandle,
          displayName: simIsHomeverse
            ? `@${cleanedHandle} Homeverse`
            : `@${cleanedHandle} Sub-Youniverse`,
          type: 'PERSON',
          tier: simIsHomeverse ? 'FREE' : 'PAID',
          isHomeverse: simIsHomeverse,
          parentHomeverseHandle: cleanedParent,
          squad: '1. Identity & Foundation',
          monetizationStage: simIsHomeverse ? 'STAGE_0' : 'STAGE_1',
          region: simRegion,
          bio: simIsHomeverse
            ? `Primary free Homeverse hub at ${cleanedHandle}.itsyouonline.com tracking linked sovereign subdomains.`
            : `Purchased satellite subdomain Youniverse tracked inside @${cleanedParent} Homeverse.`,
          ownerName: currentUser?.displayName || `@${cleanedParent || cleanedHandle}`,
          weaverWidgetsCount: Number(simWidgets),
          booksShelfCount: Number(simBooks),
          activeUsers: 1,
          oracleSessionsCount: 0,
        }),
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'Neon webhook endpoint returned an error.');
      }

      const norm = result.event.normalizedYouniverse;

      if (currentUser) {
        await onIngestWebhookToFirestore({
          handle: norm.handle,
          displayName: norm.displayName,
          kind: norm.kind === 'SYSTEM' ? 'PERSON' : norm.kind,
          tier: norm.tier,
          isHomeverse: Boolean(norm.isHomeverse),
          parentHomeverseHandle: norm.parentHomeverseHandle || '',
          squad: norm.squad,
          monetizationStage: norm.monetizationStage as MonetizationStage,
          region: norm.region as MacroRegion,
          city: norm.city,
          lat: norm.lat,
          lng: norm.lng,
          bio: norm.bio,
          activeUsers: norm.activeUsers,
          weaverWidgetsCount: norm.weaverWidgetsCount,
          booksShelfCount: norm.booksShelfCount,
          oracleSessionsCount: norm.oracleSessionsCount,
          ownerName: norm.ownerName,
        });
      }

      await onRefreshLiveFeed();
      await fetchBridgeTelemetry();
      setSimHandle('');
      setStatusNotice(
        norm.isHomeverse
          ? `Free Homeverse hub @${norm.handle} (${norm.domain}) ingested live and ready to track purchased satellite subdomains.`
          : `Purchased Sub-Youniverse @${norm.handle} (${norm.domain}) linked under @${norm.parentHomeverseHandle} Homeverse.`
      );
    } catch (err) {
      setStatusNotice(err instanceof Error ? err.message : 'Neon webhook sync failed.');
    } finally {
      setSimulatingWebhook(false);
    }
  };

  const handleTestBooksOsWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedHandle = booksHandle.trim().toLowerCase().replace(/^@/, '').replace(/[^a-z0-9\-]/g, '');
    if (cleanedHandle.length < 2) {
      setStatusNotice('Enter a valid lowercase @handle for the Books OS shelf commit.');
      return;
    }

    try {
      setSimulatingBooks(true);
      setStatusNotice(null);

      const response = await fetch('/api/ecosystem/webhook/books-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          handle: cleanedHandle,
          tower: Number(booksTower),
          shelf: Number(booksShelf),
          bookSlot: Number(booksSlot),
          committedShelvesCount: Number(booksShelf),
          summaryTitle: booksTitle.trim() || `Shelf ${booksShelf} Commit`,
          ownerName: currentUser?.displayName || `@${cleanedHandle}`,
        }),
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'Books OS webhook endpoint returned an error.');
      }

      const norm = result.event.normalizedYouniverse;
      if (currentUser) {
        await onIngestWebhookToFirestore({
          handle: norm.handle,
          displayName: norm.displayName,
          kind: 'PERSON',
          tier: norm.tier,
          isHomeverse: Boolean(norm.isHomeverse),
          parentHomeverseHandle: norm.parentHomeverseHandle || '',
          squad: norm.squad,
          monetizationStage: norm.monetizationStage as MonetizationStage,
          region: norm.region as MacroRegion,
          city: norm.city,
          lat: norm.lat,
          lng: norm.lng,
          bio: norm.bio,
          activeUsers: norm.activeUsers,
          weaverWidgetsCount: norm.weaverWidgetsCount,
          booksShelfCount: norm.booksShelfCount,
          oracleSessionsCount: norm.oracleSessionsCount,
          ownerName: norm.ownerName,
        });
      }

      await onRefreshLiveFeed();
      await fetchBridgeTelemetry();
      setStatusNotice(
        `Books OS Neon Vault Commit ingested: @${norm.handle} Tower ${booksTower} · Shelf ${booksShelf} · Book ${booksSlot}.`
      );
    } catch (err) {
      setStatusNotice(err instanceof Error ? err.message : 'Books OS webhook test failed.');
    } finally {
      setSimulatingBooks(false);
    }
  };

  const copySnippet = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const downloadMasterPrd = () => {
    const content = masterPrdText || ANTIGRAVITY_PROMPTS.portalsBackend;
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'MASTER_INTEGRATION_PRD.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const activePromptContent =
    activeBlueprintTab === 'fullPrd'
      ? masterPrdText || 'Loading MASTER_INTEGRATION_PRD.md...'
      : ANTIGRAVITY_PROMPTS[activeBlueprintTab];

  return (
    <div className="space-y-6">
      <section className="border border-slate-800 bg-slate-900/60 rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Network className="w-4 h-4 text-sky-400" />
              <h2 className="text-base font-semibold text-slate-100">
                itsyouonline.com & Homeverse Master Integration Hub (NEON-ONLY DB)
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-1 max-w-3xl">
              Zero mock data, zero ORM (<span className="font-mono text-emerald-400">@neondatabase/serverless</span>). Tracks every live <span className="font-mono text-slate-200">*.itsyouonline.com</span> subdomain — linking each person&apos;s purchased satellite Youniverses to their free initial <span className="text-emerald-300 font-medium">Homeverse hub</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={fetchBridgeTelemetry}
              disabled={loadingHealth}
              className="px-3 py-2 text-xs font-medium text-slate-200 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-sky-400 ${loadingHealth ? 'animate-spin' : ''}`} />
              <span>Verify API Bridge</span>
            </button>

            <button
              type="button"
              onClick={handlePullUpstream}
              disabled={pullingUpstream}
              className="px-4 py-2 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 disabled:opacity-50 rounded-lg transition-colors inline-flex items-center gap-1.5"
            >
              <CloudDownload className="w-3.5 h-3.5" />
              <span>
                {pullingUpstream
                  ? 'Pulling Live Subdomains...'
                  : `Pull Live Subdomains from itsyouonline.com (${firestoreCount} in Firestore)`}
              </span>
            </button>
          </div>
        </div>

        {/* 4-Column Ingestion Pipeline Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-6">
          <div className="p-4 rounded-xl border border-slate-800 bg-slate-950/60">
            <div className="text-xs font-mono text-sky-400">01. SINGLE & BATCH NEON SYNC</div>
            <div className="text-sm font-semibold text-white mt-1">
              /webhook/neon-sync & /batch-sync
            </div>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Ingests single or bulk <span className="font-mono">*.itsyouonline.com</span> subdomains with <span className="font-mono">isHomeverse</span> & <span className="font-mono">parentHomeverseHandle</span>.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-slate-800 bg-slate-950/60">
            <div className="text-xs font-mono text-emerald-400">02. HOMEVERSE HUB QUERY API</div>
            <div className="text-sm font-semibold text-white mt-1">
              GET /api/ecosystem/homeverse/:handle
            </div>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Returns any owner&apos;s free Homeverse tracking node, all linked purchased satellite subdomains, and aggregated portfolio totals.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-slate-800 bg-slate-950/60">
            <div className="text-xs font-mono text-amber-400">03. BOOKS OS NEON VAULT</div>
            <div className="text-sm font-semibold text-white mt-1">
              POST /api/ecosystem/webhook/books-sync
            </div>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Receives 10-Book weekly shelf commits (<span className="font-mono">Tower 1–14</span>, <span className="font-mono">Shelf 1–420</span>) from <span className="font-mono">books.itsyouonline.com</span>.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-slate-800 bg-slate-950/60">
            <div className="text-xs font-mono text-sky-400">04. LIVE OUTBOUND & IFRAME BUS</div>
            <div className="text-sm font-semibold text-white mt-1">
              GET /api/ecosystem/feed
            </div>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Powers live public feeds & <span className="font-mono">PORTALS_OS_TELEMETRY_SYNC</span> / <span className="font-mono">PORTALS_OS_BATCH_SYNC</span> postMessage ingestion.
            </p>
          </div>
        </div>

        {statusNotice && (
          <div className="mt-4 p-3.5 rounded-lg bg-sky-950/50 border border-sky-500/40 text-xs font-mono text-sky-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" />
            <span>{statusNotice}</span>
          </div>
        )}
      </section>

      {/* Master PRD & Antigravity Execution Prompts */}
      <section className="border border-slate-800 bg-slate-900/60 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-sky-400" />
              <h3 className="text-base font-semibold text-slate-100">
                Neon-Only + Homeverse Master PRD & Antigravity Build Prompts
              </h3>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Zero ORM — direct <span className="font-mono text-emerald-400">@neondatabase/serverless</span> SQL enforcing 1 free Homeverse per person + linked purchased subdomains.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => copySnippet('active-blueprint', activePromptContent)}
              className="px-3 py-1.5 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg inline-flex items-center gap-1.5 transition-colors"
            >
              {copiedId === 'active-blueprint' ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Copied to Clipboard</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Active Prompt / PRD</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={downloadMasterPrd}
              className="px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg inline-flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-sky-400" />
              <span>Download MASTER_INTEGRATION_PRD.md</span>
            </button>
          </div>
        </div>

        <div className="px-6 py-3 bg-slate-950/70 border-b border-slate-800 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveBlueprintTab('portalsBackend')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              activeBlueprintTab === 'portalsBackend'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            Step 1: itsyouonline.com Homeverse Neon SQL & Webhooks
          </button>
          <button
            type="button"
            onClick={() => setActiveBlueprintTab('booksOsApi')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              activeBlueprintTab === 'booksOsApi'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            Step 2: books.itsyouonline.com (Neon Vault API)
          </button>
          <button
            type="button"
            onClick={() => setActiveBlueprintTab('portalsDesktop')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              activeBlueprintTab === 'portalsDesktop'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            Step 3: Portals OS Desktop & Iframe Bridge
          </button>
          <button
            type="button"
            onClick={() => setActiveBlueprintTab('fullPrd')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              activeBlueprintTab === 'fullPrd'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            Full Neon-Only Master PRD (.md)
          </button>
        </div>

        <div className="p-6 bg-slate-950/90">
          <pre className="text-xs font-mono text-slate-200 whitespace-pre-wrap leading-relaxed max-h-96 overflow-y-auto p-4 rounded-xl border border-slate-800 bg-slate-900/50">
            {activePromptContent}
          </pre>
        </div>
      </section>

      {/* Live Endpoint Configurator + Homeverse/Subdomain & Books OS Live Ingest Forms */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 4 Columns: Upstream Endpoint Configurator */}
        <section className="lg:col-span-4 border border-slate-800 bg-slate-900/60 rounded-xl p-6">
          <div className="flex items-center justify-between gap-2 mb-1">
            <h3 className="text-base font-semibold text-slate-100">
              Configure Upstream API URLs
            </h3>
            <Settings2 className="w-4 h-4 text-sky-400" />
          </div>
          <p className="text-xs text-slate-400 mb-5">
            Bind your production <span className="font-mono">itsyouonline.com</span> and <span className="font-mono">books.itsyouonline.com</span> HTTPS endpoints.
          </p>

          <form onSubmit={handleSaveEndpoints} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Portals OS Neon API Base URL (itsyouonline.com)
              </label>
              <input
                type="url"
                value={upstreamApiInput}
                onChange={(e) => setUpstreamApiInput(e.target.value)}
                placeholder="https://itsyouonline.com/api"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-sky-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Books OS Neon API Base URL (books.itsyouonline.com)
              </label>
              <input
                type="url"
                value={booksOsApiInput}
                onChange={(e) => setBooksOsApiInput(e.target.value)}
                placeholder="https://books.itsyouonline.com/api"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                required
              />
            </div>

            <button
              type="submit"
              disabled={savingConfig}
              className="w-full py-2.5 px-4 bg-slate-100 hover:bg-white disabled:opacity-50 text-slate-950 text-xs font-semibold rounded-lg transition-colors"
            >
              {savingConfig ? 'Saving Endpoints...' : 'Bind Upstream API Endpoints'}
            </button>
          </form>

          {!currentUser && (
            <div className="mt-4 pt-4 border-t border-slate-800 text-xs text-slate-400">
              Sign in with Google to also mirror ingested webhooks into Firestore permanently.
              <button
                type="button"
                onClick={onRequestSignIn}
                className="mt-2 w-full py-2 px-3 bg-slate-800 hover:bg-slate-700 text-sky-400 font-semibold rounded-lg transition-colors"
              >
                Sign In with Google
              </button>
            </div>
          )}
        </section>

        {/* Middle 4 Columns: Live Homeverse / Satellite Subdomain Webhook Test */}
        <section className="lg:col-span-4 border border-slate-800 bg-slate-900/60 rounded-xl p-6">
          <div className="flex items-center justify-between gap-2 mb-1">
            <h3 className="text-base font-semibold text-slate-100">
              Ingest Live Subdomain Webhook
            </h3>
            <Webhook className="w-4 h-4 text-sky-400" />
          </div>
          <p className="text-xs text-slate-400 mb-4">
            Push a real <span className="font-mono">*.itsyouonline.com</span> Homeverse hub or linked purchased satellite subdomain via <span className="font-mono">/api/ecosystem/webhook/neon-sync</span>.
          </p>

          <form onSubmit={handleTestNeonWebhook} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setSimIsHomeverse(true);
                  setSimParentHomeverse('');
                }}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                  simIsHomeverse
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Free Homeverse Hub
              </button>
              <button
                type="button"
                onClick={() => setSimIsHomeverse(false)}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                  !simIsHomeverse
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Purchased Satellite
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Subdomain @Handle
              </label>
              <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg px-3 py-2">
                <span className="text-xs font-mono text-sky-400 mr-1">@</span>
                <input
                  type="text"
                  value={simHandle}
                  onChange={(e) => setSimHandle(e.target.value)}
                  placeholder={simIsHomeverse ? 'e.g. yourname' : 'e.g. yourname-studio'}
                  className="w-full bg-transparent text-xs font-mono text-white focus:outline-none"
                  required
                />
              </div>
            </div>

            {!simIsHomeverse && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Parent Homeverse @Handle (Main Tracking Hub)
                </label>
                <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg px-3 py-2">
                  <span className="text-xs font-mono text-emerald-400 mr-1">@</span>
                  <input
                    type="text"
                    value={simParentHomeverse}
                    onChange={(e) => setSimParentHomeverse(e.target.value)}
                    placeholder="owner homeverse handle"
                    className="w-full bg-transparent text-xs font-mono text-emerald-300 focus:outline-none"
                    required
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Region
                </label>
                <select
                  value={simRegion}
                  onChange={(e) => setSimRegion(e.target.value as MacroRegion)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-2 text-xs text-white"
                >
                  <option value="North America">North America</option>
                  <option value="Europe">Europe</option>
                  <option value="Asia-Pacific">Asia-Pacific</option>
                  <option value="Latin America">Latin America</option>
                  <option value="Middle East & Africa">MEA</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  NotNotes
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={simWidgets}
                  onChange={(e) => setSimWidgets(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs font-mono text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Shelves
                </label>
                <input
                  type="number"
                  min={0}
                  max={420}
                  value={simBooks}
                  onChange={(e) => setSimBooks(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs font-mono text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={simulatingWebhook}
              className="w-full py-2.5 px-4 bg-sky-400 hover:bg-sky-300 disabled:opacity-50 text-slate-950 text-xs font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" />
              <span>
                {simulatingWebhook
                  ? 'Ingesting Neon Payload...'
                  : simIsHomeverse
                  ? 'Ingest Free Homeverse Hub'
                  : 'Ingest Linked Purchased Subdomain'}
              </span>
            </button>
          </form>
        </section>

        {/* Right 4 Columns: Books OS Shelf Commit Webhook */}
        <section className="lg:col-span-4 border border-slate-800 bg-slate-900/60 rounded-xl p-6">
          <div className="flex items-center justify-between gap-2 mb-1">
            <h3 className="text-base font-semibold text-slate-100">
              Ingest Books OS Vault Webhook
            </h3>
            <BookOpen className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-xs text-slate-400 mb-5">
            Test <span className="font-mono">books.itsyouonline.com</span> committing a 10-Book shelf in Neon DB to <span className="font-mono">/api/ecosystem/webhook/books-sync</span>.
          </p>

          <form onSubmit={handleTestBooksOsWebhook} className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  @ Handle
                </label>
                <input
                  type="text"
                  value={booksHandle}
                  onChange={(e) => setBooksHandle(e.target.value)}
                  placeholder="target handle"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Weekly Artifact Title
                </label>
                <input
                  type="text"
                  value={booksTitle}
                  onChange={(e) => setBooksTitle(e.target.value)}
                  placeholder="Weekly synthesis title"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Tower (1–14)
                </label>
                <input
                  type="number"
                  min={1}
                  max={14}
                  value={booksTower}
                  onChange={(e) => setBooksTower(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs font-mono text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Shelf (1–420)
                </label>
                <input
                  type="number"
                  min={1}
                  max={420}
                  value={booksShelf}
                  onChange={(e) => setBooksShelf(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs font-mono text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Book (1–10)
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={booksSlot}
                  onChange={(e) => setBooksSlot(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs font-mono text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={simulatingBooks}
              className="w-full py-2.5 px-4 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 text-xs font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" />
              <span>
                {simulatingBooks
                  ? 'Syncing Books OS Shelf...'
                  : 'Fire Books OS Neon Webhook'}
              </span>
            </button>
          </form>
        </section>
      </div>

      {/* Field-by-Field Mapping Table: Neon Serverless SQL -> Creator Hub Fields */}
      <section className="border border-slate-800 bg-slate-900/60 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              Field-by-Field Data Resolution Matrix (Neon Serverless SQL → Creator Hub)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Exact Neon SQL queries mapping Homeverse hubs, purchased subdomains, and telemetry from itsyouonline.com
            </p>
          </div>
          {health && (
            <div className="text-xs font-mono text-emerald-400">
              API Bridge: {health.status.toUpperCase()} · {health.homeverseCount ?? 0} Hubs · {health.satelliteYouniverseCount ?? 0} Satellites
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/50 text-[11px] font-medium text-slate-400">
                <th className="py-3 px-4">Creator Hub Field</th>
                <th className="py-3 px-4">Neon Serverless SQL Query (@neondatabase/serverless)</th>
                <th className="py-3 px-4">Real-Time Resolution & Transformation Rule</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs">
              {mappings.map((row) => (
                <tr key={row.hubField} className="hover:bg-slate-800/30">
                  <td className="py-3 px-4 font-mono font-semibold text-sky-400 whitespace-nowrap">
                    {row.hubField}
                  </td>
                  <td className="py-3 px-4 font-mono text-emerald-300">
                    {row.neonSqlSource}
                  </td>
                  <td className="py-3 px-4 text-slate-300">
                    {row.resolutionRule}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
