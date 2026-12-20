import {
  MonetizationStage,
  MacroRegion,
  PlatformRole,
} from '../types';

export const NEXUS_SQUADS = [
  '1. Identity & Foundation',
  '2. The First Dollar',
  '3. The First $100',
  '4. The $1,000 Milestone',
  '5. The $10K Monthly Engine',
  '6. The $100K Ecosystem',
  '7. Brand Monopoly',
  '8. Shadow Automation',
  '9. The Executive Command',
  '10. The Final Exit',
] as const;

export const MONETIZATION_STAGES: {
  id: MonetizationStage;
  label: string;
  shortLabel: string;
  target: string;
  description: string;
}[] = [
  {
    id: 'STAGE_0',
    label: 'Stage 0 · Ground Zero',
    shortLabel: 'Ground Zero',
    target: '$0 / 0 Audience',
    description: 'ONEAI discovery, voice & skill extraction, 1st Free Homeverse claimed.',
  },
  {
    id: 'STAGE_1',
    label: 'Stage 1 · First Dollar',
    shortLabel: 'First $1',
    target: '$0 → $1',
    description: 'Break zero inertia, sovereign micro-offer, validated proof of work.',
  },
  {
    id: 'STAGE_2',
    label: 'Stage 2 · First $100',
    shortLabel: 'First $100',
    target: '$100 Milestone',
    description: 'Repeatable micro-sales, validated niche, starter digital product.',
  },
  {
    id: 'STAGE_3',
    label: 'Stage 3 · First $1,000',
    shortLabel: 'First $1K',
    target: '$1,000 Milestone',
    description: 'Productized service, automated email lead engine, self-serve asset.',
  },
  {
    id: 'STAGE_4',
    label: 'Stage 4 · First $10,000',
    shortLabel: '$10K Engine',
    target: '$10,000 / mo',
    description: 'High-ticket funnel, recurring community subscriptions, retainers.',
  },
  {
    id: 'STAGE_5',
    label: 'Stage 5 · First $100,000',
    shortLabel: '$100K Ecosystem',
    target: '$100,000 Run Rate',
    description: 'Full squad orchestration, multi-channel distribution, automated ops.',
  },
  {
    id: 'STAGE_6',
    label: 'Stage 6 · First $1,000,000',
    shortLabel: '$1M Autonomous',
    target: '$1M+ Autonomous',
    description: 'Money while you sleep, autonomous multi-asset sovereign ecosystem.',
  },
  {
    id: 'STAGE_7',
    label: 'Stage 7 · Unicorn / Exit',
    shortLabel: 'Brand Exit',
    target: 'Institutional Exit',
    description: 'Brand equity structuring, institutional data room, sellable enterprise.',
  },
];

export const CITY_PRESETS: Record<
  MacroRegion,
  { city: string; lat: number; lng: number }[]
> = {
  'North America': [
    { city: 'San Francisco', lat: 37.7749, lng: -122.4194 },
    { city: 'New York', lat: 40.7128, lng: -74.006 },
    { city: 'Austin', lat: 30.2672, lng: -97.7431 },
    { city: 'Toronto', lat: 43.6532, lng: -79.3832 },
    { city: 'Seattle', lat: 47.6062, lng: -122.3321 },
  ],
  Europe: [
    { city: 'London', lat: 51.5072, lng: -0.1276 },
    { city: 'Berlin', lat: 52.52, lng: 13.405 },
    { city: 'Zurich', lat: 47.3769, lng: 8.5417 },
    { city: 'Stockholm', lat: 59.3293, lng: 18.0686 },
    { city: 'Amsterdam', lat: 52.3676, lng: 4.9041 },
  ],
  'Asia-Pacific': [
    { city: 'Tokyo', lat: 35.6762, lng: 139.6503 },
    { city: 'Singapore', lat: 1.3521, lng: 103.8198 },
    { city: 'Seoul', lat: 37.5665, lng: 126.978 },
    { city: 'Sydney', lat: -33.8688, lng: 151.2093 },
    { city: 'Bengaluru', lat: 12.9716, lng: 77.5946 },
  ],
  'Latin America': [
    { city: 'São Paulo', lat: -23.5505, lng: -46.6333 },
    { city: 'Buenos Aires', lat: -34.6037, lng: -58.3816 },
    { city: 'Mexico City', lat: 19.4326, lng: -99.1332 },
    { city: 'Medellín', lat: 6.2442, lng: -75.5812 },
  ],
  'Middle East & Africa': [
    { city: 'Dubai', lat: 25.2048, lng: 55.2708 },
    { city: 'Tel Aviv', lat: 32.0853, lng: 34.7818 },
    { city: 'Lagos', lat: 6.5244, lng: 3.3792 },
    { city: 'Nairobi', lat: -1.2921, lng: 36.8219 },
  ],
};

// Role-Based Access Control (RBAC) Permission Definitions
export interface RolePermissionCapability {
  id: string;
  capability: string;
  scope: 'Data Access' | 'Feature Utilization' | 'Platform Governance';
  description: string;
  roles: Record<PlatformRole, boolean>;
}

export const ROLE_PERMISSIONS_MATRIX: RolePermissionCapability[] = [
  {
    id: 'perm_public_directory',
    capability: 'View Interactive Geographic Map & Public Youniverse Directory',
    scope: 'Data Access',
    description: 'Inspect live @handle.itsyouonline.com Homeverses, linked purchased subdomains, owners, and creation timestamps.',
    roles: { User: true, Creator: true, Admin: true },
  },
  {
    id: 'perm_realtime_chat',
    capability: 'Send & Receive Real-Time Live Chat & Community Board Transmissions',
    scope: 'Feature Utilization',
    description: 'Instant bidirectional messaging with the Creator of the Youniverse and community endorsements.',
    roles: { User: true, Creator: true, Admin: true },
  },
  {
    id: 'perm_claim_handle',
    capability: 'Claim 1 Free Initial Homeverse Hub (Auto-Elevates to Creator)',
    scope: 'Feature Utilization',
    description: 'Claim your primary free @handle.itsyouonline.com Homeverse on itsyouonline.com to anchor all future subdomain tracking.',
    roles: { User: true, Creator: true, Admin: true },
  },
  {
    id: 'perm_portals_os_mutations',
    capability: 'Operate Portals OS Owner Environment (Weaver, Books OS, Oracle)',
    scope: 'Feature Utilization',
    description: 'Synthesize Weaver Sovereign Applets in NotNotes, commit 10-Book weekly shelves to Books OS, and execute Oracle diagnostics.',
    roles: { User: false, Creator: true, Admin: true },
  },
  {
    id: 'perm_multi_realm_packs',
    capability: 'Purchase & Link Satellite Subdomain Youniverses Under Your Homeverse',
    scope: 'Data Access',
    description: 'Expand beyond your free Homeverse hub by purchasing additional *.itsyouonline.com subdomains tracked directly inside your Homeverse.',
    roles: { User: false, Creator: true, Admin: true },
  },
  {
    id: 'perm_official_creator_reply',
    capability: 'Publish Official Creator of the Youniverse Responses & System Nodes',
    scope: 'Platform Governance',
    description: 'Post verified Creator replies on the Message Board and provision SYSTEM infrastructure nodes.',
    roles: { User: false, Creator: false, Admin: true },
  },
  {
    id: 'perm_rbac_management',
    capability: 'Assign & Audit Platform Roles (Admin, Creator, User) in Firestore',
    scope: 'Platform Governance',
    description: 'Modify /user_roles/{userId} privileges, moderate ecosystem threads, and archive global alerts.',
    roles: { User: false, Creator: false, Admin: true },
  },
];

export interface TrendSeriesPoint {
  label: string;
  claims: number;
  homeverses: number;
  purchasedSatellites: number;
  dailyActiveYouniverses: number;
  oracleSessions: number;
  weaverApplets: number;
  booksCommits: number;
}
