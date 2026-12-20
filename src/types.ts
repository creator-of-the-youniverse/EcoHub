import { Timestamp } from 'firebase/firestore';

export type YouniverseKind = 'PERSON' | 'AGENT' | 'SYSTEM';
export type YouniverseTier = 'FREE' | 'PAID' | 'ENTERPRISE';
export type PlatformRole = 'Admin' | 'Creator' | 'User';

export type MonetizationStage =
  | 'STAGE_0'
  | 'STAGE_1'
  | 'STAGE_2'
  | 'STAGE_3'
  | 'STAGE_4'
  | 'STAGE_5'
  | 'STAGE_6'
  | 'STAGE_7';

export type MacroRegion =
  | 'North America'
  | 'Europe'
  | 'Asia-Pacific'
  | 'Latin America'
  | 'Middle East & Africa';

export interface YouniverseRecord {
  id: string;
  handle: string;
  displayName: string;
  domain: string;
  kind: YouniverseKind;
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
  status: 'active' | 'archived';
  isPublic: boolean;
  ownerId: string;
  ownerName: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export type MessageCategory =
  | 'General Transmission'
  | 'Architecture & Portals OS'
  | 'Nexus Squads & Agents'
  | 'Weaver & Sovereign Applets'
  | 'Ecosystem Partnerships';

export interface CreatorMessageRecord {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  category: MessageCategory;
  subject: string;
  body: string;
  creatorReply: string;
  upvotes: number;
  status: 'open' | 'resolved' | 'archived';
  isPublic: boolean;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export type ChatChannel =
  | 'Global Creator Lounge'
  | 'Portals OS Support'
  | 'Nexus Squad Dispatch';

export interface ChatMessageRecord {
  id: string;
  senderId: string;
  senderName: string;
  senderHandle: string;
  senderRole: PlatformRole;
  channel: ChatChannel;
  text: string;
  recipientHandle: string;
  status: 'sent' | 'archived';
  isPublic: boolean;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface UserRoleProfileRecord {
  id: string;
  ownerId: string;
  displayName: string;
  primaryHandle: string;
  role: PlatformRole;
  status: 'active' | 'suspended';
  isPublic: boolean;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export type NotificationEventType = 'CLAIM' | 'MESSAGE' | 'MILESTONE' | 'AGENT_DISPATCH';

export interface EcosystemNotificationRecord {
  id: string;
  actorId: string;
  actorHandle: string;
  eventType: NotificationEventType;
  title: string;
  detail: string;
  region: string;
  status: 'live' | 'archived';
  isPublic: boolean;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export type ActiveEnvironmentType =
  | 'Portals OS Desktop'
  | 'Oracle Diagnostic'
  | 'Weaver Studio'
  | 'Books OS Vault'
  | 'Club Youniverse'
  | 'Public Front Lawn';

export type DeviceTrustClass = 'Terminal' | 'Phone' | 'Watch' | 'Car';

export interface PresenceSessionRecord {
  id: string;
  ownerId: string;
  displayName: string;
  handle: string;
  activeEnvironment: ActiveEnvironmentType;
  deviceType: DeviceTrustClass;
  region: MacroRegion;
  status: 'online' | 'offline';
  isPublic: boolean;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export const HANDLE_REGEX = /^[a-z0-9\-]+$/;
export const DOMAIN_REGEX = /^[a-z0-9\-]+\.itsyouonline\.com$/;
export const ID_REGEX = /^[a-zA-Z0-9_\-]+$/;

export const FIELD_LIMITS = {
  HANDLE_MIN: 2,
  HANDLE_MAX: 32,
  DISPLAY_NAME_MAX: 80,
  BIO_MIN: 4,
  BIO_MAX: 280,
  CITY_MIN: 2,
  CITY_MAX: 64,
  SUBJECT_MIN: 3,
  SUBJECT_MAX: 120,
  BODY_MIN: 5,
  BODY_MAX: 1000,
  CHAT_TEXT_MIN: 1,
  CHAT_TEXT_MAX: 600,
};

export function formatFirestoreTimestamp(
  ts?: Timestamp | string | null,
  includeTime = true
): string {
  if (!ts) return 'Just synced';
  try {
    let date: Date;
    if (typeof ts === 'string') {
      date = new Date(ts);
    } else if (typeof (ts as Timestamp).toDate === 'function') {
      date = (ts as Timestamp).toDate();
    } else {
      return 'Just synced';
    }
    if (isNaN(date.getTime())) return 'Just synced';
    return date.toLocaleString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
      ...(includeTime ? { hour: '2-digit', minute: '2-digit' } : {}),
    });
  } catch {
    return 'Just synced';
  }
}
