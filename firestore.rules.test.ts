/**
 * Adversarial Security Rules Test Specification (Dirty Dozen Verification)
 * Verifies that all 12 adversarial payloads against /youniverses, /messages,
 * /notifications, /presence, and /admins are rejected with PERMISSION_DENIED.
 */

export interface DirtyDozenTestCase {
  id: number;
  name: string;
  collection: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  auth: { uid: string; email: string; email_verified: boolean } | null;
  docId: string;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TEST_CASES: DirtyDozenTestCase[] = [
  {
    id: 1,
    name: 'Shadow Field Injection on Youniverse Create',
    collection: 'youniverses',
    operation: 'create',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    docId: 'youniverse_alpha',
    payload: {
      handle: 'alpha',
      displayName: 'Alpha Realm',
      domain: 'alpha.itsyouonline.com',
      kind: 'PERSON',
      tier: 'FREE',
      squad: 'Identity & Foundation',
      monetizationStage: 'STAGE_0',
      region: 'North America',
      city: 'San Francisco',
      lat: 37.7749,
      lng: -122.4194,
      bio: 'Sovereign digital territory.',
      activeUsers: 1,
      weaverWidgetsCount: 2,
      booksShelfCount: 1,
      oracleSessionsCount: 1,
      status: 'active',
      isPublic: true,
      ownerId: 'user_1',
      ownerName: 'Alpha Creator',
      isSystemVerified: true // Ghost field
    },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 2,
    name: 'Identity Spoofing on Youniverse Create',
    collection: 'youniverses',
    operation: 'create',
    auth: { uid: 'attacker_uid', email: 'attacker@example.com', email_verified: true },
    docId: 'youniverse_spoof',
    payload: {
      handle: 'spoofed',
      displayName: 'Spoofed Realm',
      domain: 'spoofed.itsyouonline.com',
      kind: 'PERSON',
      tier: 'FREE',
      squad: 'Identity & Foundation',
      monetizationStage: 'STAGE_0',
      region: 'Europe',
      city: 'Berlin',
      lat: 52.52,
      lng: 13.405,
      bio: 'Spoofing ownerId.',
      activeUsers: 1,
      weaverWidgetsCount: 0,
      booksShelfCount: 0,
      oracleSessionsCount: 0,
      status: 'active',
      isPublic: true,
      ownerId: 'victim_uid',
      ownerName: 'Victim'
    },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 3,
    name: 'Unverified Admin Email Spoof on Admins Collection',
    collection: 'admins',
    operation: 'create',
    auth: { uid: 'spoof_admin', email: 'itsyouonlinedotcom@gmail.com', email_verified: false },
    docId: 'spoof_admin',
    payload: {
      ownerId: 'spoof_admin',
      grantedNote: 'Spoofed unverified email',
      status: 'active'
    },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 4,
    name: 'Immutable Owner Mutation on Youniverse Update',
    collection: 'youniverses',
    operation: 'update',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    docId: 'youniverse_alpha',
    payload: {
      ownerId: 'user_2'
    },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 5,
    name: 'Client Timestamp Forgery on Message Create',
    collection: 'messages',
    operation: 'create',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    docId: 'msg_forged_time',
    payload: {
      authorId: 'user_1',
      authorName: 'Alpha',
      authorHandle: 'alpha',
      category: 'General Transmission',
      subject: 'Forged time test',
      body: 'Testing forged timestamp rejection.',
      creatorReply: '',
      upvotes: 1,
      status: 'open',
      isPublic: true,
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z'
    },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 6,
    name: 'Terminal State Bypass on Archived Message',
    collection: 'messages',
    operation: 'update',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    docId: 'msg_archived_1',
    payload: {
      body: 'Attempting to mutate archived message'
    },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 7,
    name: 'Value Poisoning on Message Upvote',
    collection: 'messages',
    operation: 'update',
    auth: { uid: 'user_2', email: 'user2@example.com', email_verified: true },
    docId: 'msg_open_1',
    payload: {
      upvotes: 999999,
      body: 'Hijacked message body during upvote'
    },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 8,
    name: 'ID Poisoning with Illegal Characters',
    collection: 'youniverses',
    operation: 'create',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    docId: 'invalid$id/with spaces!',
    payload: {},
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 9,
    name: 'Unauthenticated List Query on Youniverses',
    collection: 'youniverses',
    operation: 'list',
    auth: null,
    docId: '*',
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 10,
    name: 'Unauthorized Creator Official Reply by Non-Admin',
    collection: 'messages',
    operation: 'create',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    docId: 'msg_fake_reply',
    payload: {
      authorId: 'user_1',
      authorName: 'Alpha',
      authorHandle: 'alpha',
      category: 'General Transmission',
      subject: 'Fake creator response',
      body: 'Body text here.',
      creatorReply: 'Impersonating the Creator of the Youniverse',
      upvotes: 1,
      status: 'open',
      isPublic: true
    },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 11,
    name: 'Geographic Coordinate Out-of-Bounds on Youniverse Create',
    collection: 'youniverses',
    operation: 'create',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    docId: 'youniverse_bad_coords',
    payload: {
      handle: 'badcoords',
      displayName: 'Bad Coords',
      domain: 'badcoords.itsyouonline.com',
      kind: 'PERSON',
      tier: 'FREE',
      squad: 'Identity & Foundation',
      monetizationStage: 'STAGE_0',
      region: 'North America',
      city: 'Nowhere',
      lat: 240,
      lng: -400,
      bio: 'Invalid lat/lng coordinates.',
      activeUsers: 1,
      weaverWidgetsCount: 0,
      booksShelfCount: 0,
      oracleSessionsCount: 0,
      status: 'active',
      isPublic: true,
      ownerId: 'user_1',
      ownerName: 'User 1'
    },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 12,
    name: 'Presence Session Impersonation (Mismatched sessionId and auth.uid)',
    collection: 'presence',
    operation: 'create',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    docId: 'user_2',
    payload: {
      ownerId: 'user_1',
      displayName: 'User 1',
      handle: 'alpha',
      activeEnvironment: 'Portals OS Desktop',
      deviceType: 'Terminal',
      region: 'North America',
      status: 'online',
      isPublic: true
    },
    expectedResult: 'PERMISSION_DENIED'
  }
];
