# MASTER INTEGRATION & API CREATION PRD (NEON-ONLY + HOMEVERSE EDITION)
## Building & Connecting `itsyouonline.com` (Portals OS v2.0), `books.itsyouonline.com` (Books OS), and `creatoroftheyouniverse.itsyouonline.com` in Antigravity

> **CRITICAL ARCHITECTURAL MANDATE:**  
> **NO PRISMA. ZERO ORM.**  
> All persistence across `itsyouonline.com` and `books.itsyouonline.com` uses **Neon Serverless PostgreSQL (`@neondatabase/serverless`)** with direct parameterized SQL tagged-template queries (`const sql = neon(process.env.DATABASE_URL!)`).

**Document Version:** 4.0 (Neon-Only + Homeverse Hub Hierarchy Blueprint)  
**Primary Hub Domain:** `creatoroftheyouniverse.itsyouonline.com`  
**Core Parent OS Domain:** `itsyouonline.com` (Portals OS v2.0)  
**Long-Term Memory Domain:** `books.itsyouonline.com` (Books OS — 14 Towers / 420 Shelves / 4,200 Books)  
**Tracked Subdomain Scope:** Every live `*.itsyouonline.com` subdomain (Free Homeverse Hubs + Purchased Satellite Youniverses)

---

## 1. The Homeverse Tracking Architecture

Every person joining `itsyouonline.com` receives **one free initial subdomain Youniverse called their `Homeverse`** (`is_homeverse = TRUE`, `tier = 'FREE'`, `parent_homeverse_handle = NULL`):

- **Homeverse = Primary Hub & Main Tracking Node**: Each individual's free initial `@handle.itsyouonline.com` anchors their sovereign identity in Neon DB and on `creatoroftheyouniverse.itsyouonline.com`.
- **Purchased Satellite Subdomain Youniverses**: Every additional subdomain Youniverse purchased by that person (`is_homeverse = FALSE`, `tier IN ('PAID', 'ENTERPRISE')`, `parent_homeverse_handle = '<owner-homeverse-handle>'`) is automatically tracked inside and from their Homeverse hub.
- **Database-Level Guarantee**: A PostgreSQL partial unique index (`uniq_one_free_homeverse_per_user`) guarantees at most one free Homeverse per `owner_id`, while a `CHECK` constraint ensures Homeverses never point to another parent.

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│            ITSYOUONLINE.COM NEON-ONLY + HOMEVERSE HUB TOPOLOGY                       │
├─────────────────────────────┬──────────────────────────┬─────────────────────────────┤
│   itsyouonline.com          │  books.itsyouonline.com  │ creatoroftheyouniverse.     │
│   (Portals OS v2.0)         │  (Books OS Vault)        │ itsyouonline.com (Hub)      │
├─────────────────────────────┼──────────────────────────┼─────────────────────────────┤
│ • 1 Free Homeverse / person │ • 14 Towers              │ • Live Map (Globe & List)   │
│   (is_homeverse = TRUE)     │ • 420 Weekly Shelves     │ • Homeverse → Satellite     │
│ • Purchased Subdomains      │ • 4,200 Longitudinal     │   Hub-and-Spoke Tracking    │
│   (parent_homeverse_handle) │   Books (Books 1–10)     │ • Zero Mock Data (Live Only)│
│ • NEON SERVERLESS DB ONLY   │ • Neon table:            │ • Sovereign Directory       │
│ • @neondatabase/serverless  │   books_shelves          │ • Creator Live Chat         │
│ • Export Endpoint:          │ • Books OS REST API      │ • /api/ecosystem/* Bridge   │
│   GET /api/ecosystem/       │                          │   - webhook/neon-sync       │
│       export-subdomains     │                          │   - webhook/batch-sync      │
│                             │                          │   - webhook/books-sync      │
│                             │                          │   - homeverse/:handle       │
└──────────────┬──────────────┴─────────────┬────────────┴──────────────▲──────────────┘
               │                            │                           │
               │ 1. Single/Batch Neon Sync  │ 2. Books Shelf Webhook    │
               └────────────────────────────┴───────────────────────────┘
                         POST /api/ecosystem/webhook/neon-sync
                         POST /api/ecosystem/webhook/batch-sync
                         POST /api/ecosystem/webhook/books-sync
                         window.postMessage('PORTALS_OS_TELEMETRY_SYNC' | 'PORTALS_OS_BATCH_SYNC')
```

---

## 2. Exact Field-by-Field Data Contract (Neon SQL $\rightarrow$ Creator Hub)

| Hub Field (`creatoroftheyouniverse`) | Source System | Neon SQL Table & Column (`@neondatabase/serverless`) | Resolution & Calculation Rule |
| :--- | :--- | :--- | :--- |
| `handle` | `itsyouonline.com` | `youniverses.handle` | Normalized lowercase string (`alice` $\rightarrow$ `alice.itsyouonline.com`). |
| `isHomeverse` | `itsyouonline.com` | `youniverses.is_homeverse` | `TRUE` for the user's 1 free initial Homeverse hub; `FALSE` for purchased satellite subdomains or core system nodes. |
| `parentHomeverseHandle` | `itsyouonline.com` | `youniverses.parent_homeverse_handle` | `""` (NULL in SQL) for Homeverse hubs; set to owner's Homeverse handle for all purchased satellite subdomains. |
| `displayName` | `itsyouonline.com` | `youniverses.display_name` | Public title of the Homeverse or purchased Youniverse. |
| `kind` | `itsyouonline.com` | `youniverses.type` | `'PERSON'` \| `'AGENT'` \| `'SYSTEM'`. |
| `tier` | `itsyouonline.com` | `youniverses.tier` | `'FREE'` (initial Homeverse) \| `'PAID'` \| `'ENTERPRISE'` (purchased subdomains). |
| `ownerId` / `ownerName` | `itsyouonline.com` | `youniverses.owner_id` $\rightarrow$ `users.id`, `users.display_name` | Sovereign owner UUID and public alias (raw email PII stripped). |
| `squad` | `itsyouonline.com` | `youniverses.squad` | Active Nexus PPSA Squad (`1. Identity & Foundation` through `10. The Final Exit`). |
| `monetizationStage` | `itsyouonline.com` | `youniverses.monetization_stage` | `'STAGE_0'` ($0 Ground Zero) through `'STAGE_7'` (Unicorn / Exit). |
| `activeUsers` | `itsyouonline.com` | `sessions` (`expires_at > NOW() AND revoked_at IS NULL`) | Live active sessions in Neon DB + `device_trust` handoffs. |
| `weaverWidgetsCount` | `itsyouonline.com` | `not_notes` (`status = 'APPROVED'`) | Count of approved Weaver sovereign applets in `not_notes`. |
| `booksShelfCount` | `books.itsyouonline.com` | `books_shelves` / `not_notes` (`status = 'ARCHIVED_TO_BOOKS'`) | Count of committed 10-Book weekly shelves in Books OS (`0–420`). |
| `oracleSessionsCount` | `itsyouonline.com` | `youniverses.oracle_sessions_count` | Count of Tourniquet Protocol diagnostic runs completed. |
| `region`, `city`, `lat`, `lng` | `itsyouonline.com` | `youniverses.region`, `city`, `lat`, `lng` | Edge GeoIP headers (`x-vercel-ip-latitude`, `x-vercel-ip-longitude`, `x-vercel-ip-city`). |
| `claimedAt` | `itsyouonline.com` | `youniverses.created_at` | ISO-8601 timestamp when the `@` handle was claimed. |

---

## 3. Part A — Pure Neon PostgreSQL Schema DDL (`sql/001_neon_schema.sql`)

Run this pure SQL migration directly against your **Neon Serverless Database**. **Do not install or use Prisma.**

```sql
-- sql/001_neon_schema.sql (NEON SERVERLESS POSTGRES ONLY — NO PRISMA)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Sovereign Users Table
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  display_name TEXT,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Youniverses Table (*.itsyouonline.com — Homeverse Hub + Linked Purchased Subdomains)
CREATE TABLE IF NOT EXISTS youniverses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  handle TEXT UNIQUE NOT NULL,
  display_name TEXT,
  bio TEXT,
  type TEXT NOT NULL DEFAULT 'PERSON' CHECK (type IN ('PERSON', 'AGENT', 'SYSTEM')),
  tier TEXT NOT NULL DEFAULT 'FREE' CHECK (tier IN ('FREE', 'PAID', 'ENTERPRISE')),
  -- Homeverse Hub Architecture: 1 free initial Homeverse per owner; purchased subdomains link back here
  is_homeverse BOOLEAN NOT NULL DEFAULT TRUE,
  parent_homeverse_handle TEXT REFERENCES youniverses(handle) ON DELETE SET NULL,
  squad TEXT NOT NULL DEFAULT '1. Identity & Foundation',
  monetization_stage TEXT NOT NULL DEFAULT 'STAGE_0',
  region TEXT NOT NULL DEFAULT 'North America',
  city TEXT NOT NULL DEFAULT 'San Francisco',
  lat DOUBLE PRECISION NOT NULL DEFAULT 37.7749,
  lng DOUBLE PRECISION NOT NULL DEFAULT -122.4194,
  oracle_sessions_count INTEGER NOT NULL DEFAULT 0,
  books_shelf_count INTEGER NOT NULL DEFAULT 0,
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  is_live BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_homeverse_has_no_parent CHECK (
    NOT (is_homeverse = TRUE AND parent_homeverse_handle IS NOT NULL)
  ),
  CONSTRAINT chk_parent_not_self CHECK (
    parent_homeverse_handle IS NULL OR parent_homeverse_handle <> handle
  )
);

-- Enforce exactly ONE free initial Homeverse hub per person
CREATE UNIQUE INDEX IF NOT EXISTS uniq_one_free_homeverse_per_user
  ON youniverses(owner_id)
  WHERE is_homeverse = TRUE;

CREATE INDEX IF NOT EXISTS idx_youniverses_parent_homeverse
  ON youniverses(parent_homeverse_handle)
  WHERE parent_homeverse_handle IS NOT NULL;

-- 3. NotNotes Working Memory & Weaver Sovereign Applets Table
CREATE TABLE IF NOT EXISTS not_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  youniverse_id UUID NOT NULL REFERENCES youniverses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'ARCHIVED_TO_BOOKS')),
  books_tower INTEGER CHECK (books_tower BETWEEN 1 AND 14),
  books_shelf INTEGER CHECK (books_shelf BETWEEN 1 AND 420),
  books_slot INTEGER CHECK (books_slot BETWEEN 1 AND 10),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Active Sessions Table
CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token TEXT UNIQUE NOT NULL,
  user_agent TEXT,
  ip_address TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Cross-Device NFC Trust Table
CREATE TABLE IF NOT EXISTS device_trust (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id TEXT UNIQUE NOT NULL,
  device_type TEXT NOT NULL CHECK (device_type IN ('phone', 'watch', 'car', 'terminal', 'tv')),
  public_key TEXT NOT NULL,
  revoked_at TIMESTAMPTZ,
  last_sync_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Books OS Vault Table (14 Towers, 420 Shelves, 4,200 Books)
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

CREATE INDEX IF NOT EXISTS idx_youniverses_handle ON youniverses(handle);
CREATE INDEX IF NOT EXISTS idx_not_notes_youniverse_status ON not_notes(youniverse_id, status);
CREATE INDEX IF NOT EXISTS idx_sessions_user_active ON sessions(user_id, expires_at) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_books_shelves_handle ON books_shelves(handle);
```

---

## 4. Part B — Neon Serverless Client, Homeverse Provisioning & Sync Bridge (`itsyouonline.com`)

### 1. Neon Connection Module (`src/server/db/neon.ts`)
```typescript
import { neon } from '@neondatabase/serverless';

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL (Neon Serverless connection string) is required.');
}

export const sql = neon(process.env.DATABASE_URL);
```

### 2. Claiming a Free Homeverse vs. Purchasing a Linked Satellite Subdomain (`src/server/services/homeverseService.ts`)
```typescript
import { sql } from '../db/neon';
import { syncYouniverseToCreatorHub } from './creatorHubBridge';

export async function claimSubdomainYouniverse(params: {
  ownerId: string;
  handle: string;
  displayName?: string;
  region?: string;
  city?: string;
  lat?: number;
  lng?: number;
  isPaidPurchase?: boolean;
}) {
  // Check if this person already owns their 1 free initial Homeverse hub
  const existingHomeverse = await sql`
    SELECT handle FROM youniverses
    WHERE owner_id = ${params.ownerId} AND is_homeverse = TRUE
    LIMIT 1
  `;

  const hasHomeverse = existingHomeverse.length > 0;
  const isHomeverse = !hasHomeverse;
  const parentHomeverseHandle = hasHomeverse ? existingHomeverse[0].handle : null;
  const tier = isHomeverse ? 'FREE' : params.isPaidPurchase ? 'PAID' : 'PAID';

  const inserted = await sql`
    INSERT INTO youniverses (
      handle, display_name, type, tier, is_homeverse, parent_homeverse_handle,
      region, city, lat, lng, owner_id
    )
    VALUES (
      ${params.handle.toLowerCase()},
      ${params.displayName || '@' + params.handle.toLowerCase()},
      'PERSON',
      ${tier},
      ${isHomeverse},
      ${parentHomeverseHandle},
      ${params.region || 'North America'},
      ${params.city || 'San Francisco'},
      ${params.lat ?? 37.7749},
      ${params.lng ?? -122.4194},
      ${params.ownerId}
    )
    RETURNING id
  `;

  await syncYouniverseToCreatorHub(inserted[0].id, 'AT_LINE_CLAIM');
  return inserted[0];
}
```

### 3. Single & Bulk Subdomain Sync to `creatoroftheyouniverse.itsyouonline.com` (`src/server/services/creatorHubBridge.ts`)
```typescript
import { sql } from '../db/neon';

const CREATOR_HUB_URL =
  process.env.CREATOR_HUB_URL || 'https://creatoroftheyouniverse.itsyouonline.com';

export async function querySubdomainsSnapshot(youniverseId?: string) {
  return sql`
    SELECT
      y.id,
      y.handle,
      COALESCE(y.display_name, '@' || y.handle) AS display_name,
      y.bio,
      y.type,
      y.tier,
      y.is_homeverse,
      COALESCE(y.parent_homeverse_handle, '') AS parent_homeverse_handle,
      y.squad,
      y.monetization_stage,
      y.region,
      y.city,
      y.lat,
      y.lng,
      y.oracle_sessions_count,
      y.books_shelf_count,
      y.owner_id,
      y.created_at,
      COALESCE(u.display_name, '@' || y.handle) AS owner_name,
      (
        SELECT COUNT(*)::int FROM sessions s
        WHERE s.user_id = y.owner_id AND s.revoked_at IS NULL AND s.expires_at > NOW()
      ) AS active_users,
      (
        SELECT COUNT(*)::int FROM not_notes n
        WHERE n.youniverse_id = y.id AND n.status = 'APPROVED'
      ) AS weaver_widgets_count,
      (
        SELECT COUNT(*)::int FROM not_notes n
        WHERE n.youniverse_id = y.id AND n.status = 'ARCHIVED_TO_BOOKS'
      ) AS archived_notes_count
    FROM youniverses y
    JOIN users u ON u.id = y.owner_id
    WHERE y.is_live = TRUE
      AND (${youniverseId || null}::uuid IS NULL OR y.id = ${youniverseId || null}::uuid)
    ORDER BY y.is_homeverse DESC, y.created_at DESC
  `;
}

export async function syncYouniverseToCreatorHub(
  youniverseId: string,
  eventType:
    | 'NEON_YOUNIVERSE_SYNC'
    | 'AT_LINE_CLAIM'
    | 'NOTNOTES_WIDGET_PUBLISH'
    | 'BOOKS_OS_COMMIT' = 'NEON_YOUNIVERSE_SYNC'
) {
  const rows = await querySubdomainsSnapshot(youniverseId);
  if (!rows.length) return;
  const row = rows[0];

  await fetch(`${CREATOR_HUB_URL}/api/ecosystem/webhook/neon-sync`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Youniverse-Signature': process.env.ITSYOUONLINE_WEBHOOK_SECRET || '',
    },
    body: JSON.stringify({
      source: 'itsyouonline.com/neon-serverless',
      eventType,
      handle: row.handle,
      displayName: row.display_name,
      type: row.type,
      tier: row.tier,
      isHomeverse: Boolean(row.is_homeverse),
      parentHomeverseHandle: row.parent_homeverse_handle || '',
      squad: row.squad,
      monetizationStage: row.monetization_stage,
      region: row.region,
      city: row.city,
      lat: Number(row.lat),
      lng: Number(row.lng),
      bio: row.bio,
      ownerId: row.owner_id,
      ownerName: row.owner_name,
      claimedAt: row.created_at,
      activeUsers: Number(row.active_users),
      weaverWidgetsCount: Number(row.weaver_widgets_count),
      booksShelfCount: Math.max(Number(row.books_shelf_count), Number(row.archived_notes_count)),
      oracleSessionsCount: Number(row.oracle_sessions_count),
    }),
  });
}

// Expose GET /api/ecosystem/export-subdomains in itsyouonline.com so Creator Hub can pull all *.itsyouonline.com nodes on demand
export async function pushFullSubdomainBatchToCreatorHub() {
  const rows = await querySubdomainsSnapshot();
  await fetch(`${CREATOR_HUB_URL}/api/ecosystem/webhook/batch-sync`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Youniverse-Signature': process.env.ITSYOUONLINE_WEBHOOK_SECRET || '',
    },
    body: JSON.stringify({
      source: 'itsyouonline.com/neon-batch-export',
      youniverses: rows.map((row) => ({
        handle: row.handle,
        displayName: row.display_name,
        type: row.type,
        tier: row.tier,
        isHomeverse: Boolean(row.is_homeverse),
        parentHomeverseHandle: row.parent_homeverse_handle || '',
        squad: row.squad,
        monetizationStage: row.monetization_stage,
        region: row.region,
        city: row.city,
        lat: Number(row.lat),
        lng: Number(row.lng),
        bio: row.bio,
        ownerId: row.owner_id,
        ownerName: row.owner_name,
        claimedAt: row.created_at,
        activeUsers: Number(row.active_users),
        weaverWidgetsCount: Number(row.weaver_widgets_count),
        booksShelfCount: Math.max(Number(row.books_shelf_count), Number(row.archived_notes_count)),
        oracleSessionsCount: Number(row.oracle_sessions_count),
      })),
    }),
  });
}
```

---

## 5. Part C — Books OS API (`books.itsyouonline.com`) with Neon DB

Books OS (`books.itsyouonline.com`) uses `@neondatabase/serverless` to manage the **14 Towers, 420 Shelves, and 4,200 Books** and pushes commits directly to `POST https://creatoroftheyouniverse.itsyouonline.com/api/ecosystem/webhook/books-sync` with `{ handle, tower, shelf, bookSlot, committedShelvesCount, summaryTitle }`.
