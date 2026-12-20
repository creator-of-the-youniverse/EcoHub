/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  collection,
  query,
  where,
  onSnapshot,
  doc,
  setDoc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import {
  Bell,
  LogOut,
  ArrowRight,
  Shield,
  Network,
  Lock,
  Sliders,
  ExternalLink,
} from 'lucide-react';
import {
  auth,
  db,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
  handleFirestoreError,
  OperationType,
  isFirebaseConfigured,
} from './firebase';
import {
  YouniverseRecord,
  CreatorMessageRecord,
  ChatMessageRecord,
  UserRoleProfileRecord,
  EcosystemNotificationRecord,
  PresenceSessionRecord,
  MacroRegion,
  YouniverseTier,
  MonetizationStage,
  MessageCategory,
  ChatChannel,
  PlatformRole,
  NotificationEventType,
} from './types';
import { InteractiveWorldMap } from './components/InteractiveWorldMap';
import { TrendAnalyticsPanel } from './components/TrendAnalyticsPanel';
import { YouniverseDirectory } from './components/YouniverseDirectory';
import { CreatorMessageBoard } from './components/CreatorMessageBoard';
import { RbacGovernancePanel } from './components/RbacGovernancePanel';
import { IntegrationBridgePanel } from './components/IntegrationBridgePanel';
import { InHouseAdminPortal } from './components/InHouseAdminPortal';
import {
  ClaimYouniverseModal,
  YouniverseInspectModal,
  AdminLoginModal,
  NotificationDrawer,
} from './components/ModalsAndDrawers';

type ActiveSection =
  | 'overview'
  | 'trends'
  | 'directory'
  | 'messages'
  | 'admin'
  | 'rbac'
  | 'bridge';

function normalizeRecordHomeverseFields(raw: Partial<YouniverseRecord> & { id: string }): YouniverseRecord {
  const parentRaw = typeof raw.parentHomeverseHandle === 'string' ? raw.parentHomeverseHandle : '';
  const isHomeverse =
    typeof raw.isHomeverse === 'boolean'
      ? raw.isHomeverse
      : raw.kind === 'PERSON' && !parentRaw;
  return {
    ...(raw as YouniverseRecord),
    isHomeverse,
    parentHomeverseHandle: isHomeverse ? '' : parentRaw,
  };
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);

  // Navigation & UI State
  const [activeSection, setActiveSection] = useState<ActiveSection>('overview');
  const [selectedRegion, setSelectedRegion] = useState<MacroRegion | 'ALL'>('ALL');
  const [directoryStageFilter, setDirectoryStageFilter] = useState<string>('ALL');
  const [chatRecipientPrefill, setChatRecipientPrefill] = useState<string>('creator');

  // @ Line Identity Resolution State
  const [atLineInput, setAtLineInput] = useState('');
  const [atLineFeedback, setAtLineFeedback] = useState<string | null>(null);

  // Modals & Drawers
  const [claimModalOpen, setClaimModalOpen] = useState(false);
  const [claimDefaultHandle, setClaimDefaultHandle] = useState('');
  const [claimDefaultRegion, setClaimDefaultRegion] = useState<MacroRegion>('North America');
  const [inspectedYouniverse, setInspectedYouniverse] = useState<YouniverseRecord | null>(null);
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);
  const [liveToast, setLiveToast] = useState<EcosystemNotificationRecord | null>(null);

  // In-House Dashboard Admin Portal State (Hidden from public by default)
  const [adminLoginModalOpen, setAdminLoginModalOpen] = useState(false);
  const [isAdminPortalUnlocked, setIsAdminPortalUnlocked] = useState(false);
  const [adminEditTarget, setAdminEditTarget] = useState<YouniverseRecord | null>(null);

  // Live Server Feed State (/api/ecosystem/feed — zero mock data, serves live synced *.itsyouonline.com subdomains to public & admins alike)
  const [feedYouniverses, setFeedYouniverses] = useState<YouniverseRecord[]>([]);

  // Live Firestore Streams (zero mock baselines)
  const [firestoreYouniverses, setFirestoreYouniverses] = useState<YouniverseRecord[]>([]);
  const [firestoreMessages, setFirestoreMessages] = useState<CreatorMessageRecord[]>([]);
  const [firestoreChatMessages, setFirestoreChatMessages] = useState<ChatMessageRecord[]>([]);
  const [firestoreRoleProfiles, setFirestoreRoleProfiles] = useState<UserRoleProfileRecord[]>([]);
  const [firestoreNotifications, setFirestoreNotifications] = useState<EcosystemNotificationRecord[]>([]);
  const [presenceSessions, setPresenceSessions] = useState<PresenceSessionRecord[]>([]);

  const isBootstrappedAdmin = Boolean(
    currentUser?.emailVerified &&
      currentUser?.email === 'itsyouonlinedotcom@gmail.com'
  );

  // Fetch live *.itsyouonline.com subdomains ingested via webhooks / upstream pulls
  const fetchLiveEcosystemFeed = useCallback(async () => {
    try {
      const res = await fetch('/api/ecosystem/feed');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.youniverses)) {
        setFeedYouniverses(
          data.youniverses.map((item: Partial<YouniverseRecord> & { id: string }) =>
            normalizeRecordHomeverseFields(item)
          )
        );
      }
    } catch {
      // Ignore transient network errors during poll
    }
  }, []);

  useEffect(() => {
    fetchLiveEcosystemFeed();
    const timer = setInterval(fetchLiveEcosystemFeed, 15000);
    return () => clearInterval(timer);
  }, [fetchLiveEcosystemFeed]);

  // 1. Validate connection & monitor Firebase Auth state
  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setIsAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Ingest normalized Neon DB webhook or Portals OS postMessage payload into Firestore
  const handleIngestWebhookToFirestore = useCallback(
    async (normalized: {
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
    }) => {
      if (!currentUser) return;
      const cleanHandle = normalized.handle.toLowerCase().replace(/[^a-z0-9\-]/g, '').slice(0, 32);
      if (cleanHandle.length < 2) return;
      const docId = `ynv_${cleanHandle}`;
      const domain = `${cleanHandle}.itsyouonline.com`;
      const cleanParent = normalized.isHomeverse
        ? ''
        : normalized.parentHomeverseHandle
            .toLowerCase()
            .replace(/[^a-z0-9\-]/g, '')
            .slice(0, 32);
      const safeParent = cleanParent === cleanHandle ? '' : cleanParent;
      const exists = firestoreYouniverses.some((y) => y.id === docId);

      try {
        if (!exists) {
          await setDoc(doc(db, 'youniverses', docId), {
            handle: cleanHandle,
            displayName: normalized.displayName,
            domain,
            kind: normalized.kind,
            tier: normalized.tier,
            isHomeverse: normalized.isHomeverse,
            parentHomeverseHandle: safeParent,
            squad: normalized.squad,
            monetizationStage: normalized.monetizationStage,
            region: normalized.region,
            city: normalized.city,
            lat: normalized.lat,
            lng: normalized.lng,
            bio: normalized.bio,
            activeUsers: normalized.activeUsers,
            weaverWidgetsCount: normalized.weaverWidgetsCount,
            booksShelfCount: normalized.booksShelfCount,
            oracleSessionsCount: normalized.oracleSessionsCount,
            status: 'active',
            isPublic: true,
            ownerId: currentUser.uid,
            ownerName: normalized.ownerName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(doc(db, 'youniverses', docId), {
            displayName: normalized.displayName,
            tier: normalized.tier,
            isHomeverse: normalized.isHomeverse,
            parentHomeverseHandle: safeParent,
            squad: normalized.squad,
            monetizationStage: normalized.monetizationStage,
            region: normalized.region,
            city: normalized.city,
            lat: normalized.lat,
            lng: normalized.lng,
            bio: normalized.bio,
            activeUsers: normalized.activeUsers,
            weaverWidgetsCount: normalized.weaverWidgetsCount,
            booksShelfCount: normalized.booksShelfCount,
            oracleSessionsCount: normalized.oracleSessionsCount,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `youniverses/${docId}`);
      }

      const notifId = `notif_sync_${cleanHandle}_${Date.now()}`;
      try {
        await setDoc(doc(db, 'notifications', notifId), {
          actorId: currentUser.uid,
          actorHandle: cleanHandle,
          eventType: 'CLAIM',
          title: normalized.isHomeverse
            ? `Homeverse Hub Synced: @${cleanHandle}`
            : `Purchased Sub-Youniverse Synced: @${cleanHandle}`,
          detail: normalized.isHomeverse
            ? `${domain} synced as primary free Homeverse hub (${normalized.city}, ${normalized.region}).`
            : `${domain} linked under @${safeParent || 'owner'} Homeverse (${normalized.weaverWidgetsCount} applets, ${normalized.booksShelfCount} Books shelves).`,
          region: normalized.region,
          status: 'live',
          isPublic: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `notifications/${notifId}`);
      }
    },
    [currentUser, firestoreYouniverses]
  );

  // 2. Listen for Portals OS window.postMessage telemetry (single & batch *.itsyouonline.com subdomain syncs)
  useEffect(() => {
    const handlePortalsOsMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;

      if (data.type === 'PORTALS_OS_TELEMETRY_SYNC' && data.payload) {
        const p = data.payload;
        fetch('/api/ecosystem/webhook/neon-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...p,
            source: 'itsyouonline.com/portals-os-postmessage',
          }),
        })
          .then((res) => (res.ok ? res.json() : null))
          .then((result) => {
            fetchLiveEcosystemFeed();
            if (result?.event?.normalizedYouniverse && currentUser) {
              const norm = result.event.normalizedYouniverse;
              handleIngestWebhookToFirestore({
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
              }).catch(() => {});
            }
          })
          .catch(() => {});
      }

      if (data.type === 'PORTALS_OS_BATCH_SYNC' && Array.isArray(data.payload?.youniverses)) {
        fetch('/api/ecosystem/webhook/batch-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            source: 'itsyouonline.com/portals-os-batch-postmessage',
            youniverses: data.payload.youniverses,
          }),
        })
          .then(() => fetchLiveEcosystemFeed())
          .catch(() => {});
      }
    };

    window.addEventListener('message', handlePortalsOsMessage);
    return () => window.removeEventListener('message', handlePortalsOsMessage);
  }, [currentUser, fetchLiveEcosystemFeed, handleIngestWebhookToFirestore]);

  // 3. Attach real-time Firestore listeners once authenticated
  useEffect(() => {
    if (!isAuthReady || !currentUser) {
      setFirestoreYouniverses([]);
      setFirestoreMessages([]);
      setFirestoreChatMessages([]);
      setFirestoreRoleProfiles([]);
      setFirestoreNotifications([]);
      setPresenceSessions([]);
      return;
    }

    const youniversesQuery = query(
      collection(db, 'youniverses'),
      where('isPublic', '==', true)
    );
    const unsubYouniverses = onSnapshot(
      youniversesQuery,
      (snapshot) => {
        const items: YouniverseRecord[] = snapshot.docs.map((d) =>
          normalizeRecordHomeverseFields({
            id: d.id,
            ...(d.data() as Omit<YouniverseRecord, 'id'>),
          })
        );
        setFirestoreYouniverses(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'youniverses');
      }
    );

    const messagesQuery = query(
      collection(db, 'messages'),
      where('isPublic', '==', true)
    );
    const unsubMessages = onSnapshot(
      messagesQuery,
      (snapshot) => {
        const items: CreatorMessageRecord[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CreatorMessageRecord, 'id'>),
        }));
        setFirestoreMessages(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'messages');
      }
    );

    const chatQuery = query(
      collection(db, 'chat_messages'),
      where('isPublic', '==', true)
    );
    const unsubChat = onSnapshot(
      chatQuery,
      (snapshot) => {
        const items: ChatMessageRecord[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatMessageRecord, 'id'>),
        }));
        setFirestoreChatMessages(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'chat_messages');
      }
    );

    const rolesQuery = query(
      collection(db, 'user_roles'),
      where('isPublic', '==', true)
    );
    const unsubRoles = onSnapshot(
      rolesQuery,
      (snapshot) => {
        const items: UserRoleProfileRecord[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<UserRoleProfileRecord, 'id'>),
        }));
        setFirestoreRoleProfiles(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'user_roles');
      }
    );

    const notificationsQuery = query(
      collection(db, 'notifications'),
      where('isPublic', '==', true)
    );
    const unsubNotifications = onSnapshot(
      notificationsQuery,
      (snapshot) => {
        const items: EcosystemNotificationRecord[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<EcosystemNotificationRecord, 'id'>),
        }));
        setFirestoreNotifications((prev) => {
          if (prev.length > 0 && items.length > prev.length) {
            const newest = items[0];
            if (newest) setLiveToast(newest);
          }
          return items;
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'notifications');
      }
    );

    const presenceQuery = query(
      collection(db, 'presence'),
      where('isPublic', '==', true)
    );
    const unsubPresence = onSnapshot(
      presenceQuery,
      (snapshot) => {
        const items: PresenceSessionRecord[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PresenceSessionRecord, 'id'>),
        }));
        setPresenceSessions(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'presence');
      }
    );

    return () => {
      unsubYouniverses();
      unsubMessages();
      unsubChat();
      unsubRoles();
      unsubNotifications();
      unsubPresence();
    };
  }, [isAuthReady, currentUser]);

  // 4. Auto-provision initial UserRoleProfile document on login if not yet present
  useEffect(() => {
    if (!isAuthReady || !currentUser || !currentUser.emailVerified) return;

    const existingProfile = firestoreRoleProfiles.find(
      (r) => r.id === currentUser.uid
    );
    if (existingProfile) return;

    const rawHandle = (currentUser.displayName || 'explorer')
      .toLowerCase()
      .replace(/[^a-z0-9\-]/g, '')
      .slice(0, 24);
    const cleanHandle = rawHandle.length >= 2 ? rawHandle : 'explorer';
    const displayName = (currentUser.displayName || 'Sovereign Explorer').slice(0, 80);
    const initialRole: PlatformRole = isBootstrappedAdmin ? 'Admin' : 'User';

    setDoc(doc(db, 'user_roles', currentUser.uid), {
      ownerId: currentUser.uid,
      displayName,
      primaryHandle: isBootstrappedAdmin ? 'creator' : cleanHandle,
      role: initialRole,
      status: 'active',
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }, [isAuthReady, currentUser, firestoreRoleProfiles, isBootstrappedAdmin]);

  // 5. Merge ONLY real live data (live /api/ecosystem/feed + Firestore streams — ZERO mock data!)
  const allYouniverses = useMemo(() => {
    const mapByHandle = new Map<string, YouniverseRecord>();
    for (const item of feedYouniverses) {
      mapByHandle.set(item.handle, item);
    }
    for (const item of firestoreYouniverses) {
      mapByHandle.set(item.handle, item);
    }
    return Array.from(mapByHandle.values());
  }, [feedYouniverses, firestoreYouniverses]);

  const allMessages = firestoreMessages;
  const allChatMessages = firestoreChatMessages;
  const allRoleProfiles = firestoreRoleProfiles;
  const allNotifications = firestoreNotifications;

  // Resolve current user's active RBAC role and primary handle
  const myRoleProfile = useMemo(() => {
    if (!currentUser) return null;
    return firestoreRoleProfiles.find((r) => r.id === currentUser.uid) || null;
  }, [currentUser, firestoreRoleProfiles]);

  const currentUserRole: PlatformRole = useMemo(() => {
    if (isBootstrappedAdmin) return 'Admin';
    if (myRoleProfile?.role) return myRoleProfile.role;
    return 'User';
  }, [isBootstrappedAdmin, myRoleProfile]);

  const isAdmin = currentUserRole === 'Admin';

  const ownedYouniverses = useMemo(() => {
    if (!currentUser) return [];
    return firestoreYouniverses.filter((y) => y.ownerId === currentUser.uid);
  }, [currentUser, firestoreYouniverses]);

  const currentUserHandle = useMemo(() => {
    if (isBootstrappedAdmin) return 'creator';
    if (myRoleProfile?.primaryHandle) return myRoleProfile.primaryHandle;
    if (ownedYouniverses.length > 0) return ownedYouniverses[0].handle;
    if (currentUser?.displayName) {
      const cleaned = currentUser.displayName
        .toLowerCase()
        .replace(/[^a-z0-9\-]/g, '')
        .slice(0, 24);
      if (cleaned.length >= 2) return cleaned;
    }
    return 'explorer';
  }, [isBootstrappedAdmin, myRoleProfile, ownedYouniverses, currentUser]);

  // Keep inspected modal synced with live updates
  useEffect(() => {
    if (inspectedYouniverse) {
      const updated = allYouniverses.find((y) => y.handle === inspectedYouniverse.handle);
      if (updated) setInspectedYouniverse(updated);
    }
  }, [allYouniverses, inspectedYouniverse]);

  // Aggregate Live Ecosystem KPIs (including Homeverse Hubs & Purchased Satellite Sub-Youniverses)
  const ecosystemMetrics = useMemo(() => {
    const activeNodes = allYouniverses.filter((y) => y.status === 'active');
    const homeverseCount = activeNodes.filter((y) => y.isHomeverse).length;
    const purchasedSatellitesCount = activeNodes.filter(
      (y) => !y.isHomeverse && Boolean(y.parentHomeverseHandle)
    ).length;
    const totalConcurrentUsers =
      activeNodes.reduce((sum, y) => sum + y.activeUsers, 0) +
      presenceSessions.filter((p) => p.status === 'online').length;
    const totalWeaverApplets = activeNodes.reduce((sum, y) => sum + y.weaverWidgetsCount, 0);
    const totalBooksShelves = activeNodes.reduce((sum, y) => sum + y.booksShelfCount, 0);
    return {
      claimedCount: activeNodes.length,
      homeverseCount,
      purchasedSatellitesCount,
      totalConcurrentUsers,
      totalWeaverApplets,
      totalBooksShelves,
    };
  }, [allYouniverses, presenceSessions]);

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Sign-in cancelled or failed:', err);
    }
  };

  // Resolve @ Line Gateway Input
  const handleAtLineResolve = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = atLineInput.trim().toLowerCase().replace(/^@/, '');
    if (!clean) return;

    const existing = allYouniverses.find((y) => y.handle.toLowerCase() === clean);
    if (existing) {
      setAtLineFeedback(`Inspecting live node @${existing.handle} (${existing.domain})...`);
      setInspectedYouniverse(existing);
    } else {
      setAtLineFeedback(
        `Handle @${clean} is not synced yet — claim your free Homeverse or purchased subdomain directly at itsyouonline.com.`
      );
      setClaimDefaultHandle(clean);
      setClaimModalOpen(true);
    }
  };

  // Pull live *.itsyouonline.com subdomains directly from configured upstream itsyouonline.com API
  const handlePullUpstreamFromItsYouOnline = async (): Promise<{
    syncedCount: number;
    message: string;
  }> => {
    const res = await fetch('/api/ecosystem/pull-upstream', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      return {
        syncedCount: 0,
        message:
          data.error ||
          'Upstream itsyouonline.com export endpoint is not live yet. Deploy GET /api/ecosystem/export-subdomains using the Neon-Only Master PRD.',
      };
    }

    await fetchLiveEcosystemFeed();

    // Mirror pulled subdomains to Firestore when an authenticated user triggers the sync
    if (currentUser && Array.isArray(data.youniverses)) {
      for (const norm of data.youniverses) {
        await handleIngestWebhookToFirestore({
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
    }

    return {
      syncedCount: data.syncedCount || 0,
      message: `Pulled ${data.syncedCount || 0} live *.itsyouonline.com subdomains from ${data.upstreamUrl}.`,
    };
  };

  // Send a Real-Time Instant Chat Message (/chat_messages)
  const handleSendChatMessage = async (payload: {
    senderHandle: string;
    channel: ChatChannel;
    text: string;
    recipientHandle: string;
  }) => {
    if (!currentUser) {
      await handleSignIn();
      return;
    }

    const chatId = `chat_${Date.now()}_${currentUser.uid.slice(0, 6)}`;
    const senderName = (currentUser.displayName || 'Sovereign Operator').slice(0, 80);

    try {
      await setDoc(doc(db, 'chat_messages', chatId), {
        senderId: currentUser.uid,
        senderName,
        senderHandle: payload.senderHandle,
        senderRole: currentUserRole,
        channel: payload.channel,
        text: payload.text,
        recipientHandle: payload.recipientHandle,
        status: 'sent',
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `chat_messages/${chatId}`);
    }

    const notifId = `notif_chat_${Date.now()}`;
    try {
      await setDoc(doc(db, 'notifications', notifId), {
        actorId: currentUser.uid,
        actorHandle: payload.senderHandle,
        eventType: 'MESSAGE',
        title: `Live Chat from @${payload.senderHandle} (${currentUserRole})`,
        detail: `[${payload.channel}] → @${payload.recipientHandle}: "${payload.text.slice(0, 120)}"`,
        region: 'North America',
        status: 'live',
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `notifications/${notifId}`);
    }
  };

  // Post a structured thread to the Creator Board (/messages)
  const handlePostCreatorMessage = async (payload: {
    authorHandle: string;
    category: MessageCategory;
    subject: string;
    body: string;
  }) => {
    if (!currentUser) return;
    const msgId = `msg_${Date.now()}_${currentUser.uid.slice(0, 6)}`;
    const authorName = (currentUser.displayName || 'Sovereign Creator').slice(0, 80);

    try {
      await setDoc(doc(db, 'messages', msgId), {
        authorId: currentUser.uid,
        authorName,
        authorHandle: payload.authorHandle,
        category: payload.category,
        subject: payload.subject,
        body: payload.body,
        creatorReply: '',
        upvotes: 1,
        status: 'open',
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `messages/${msgId}`);
    }

    const notifId = `notif_msg_${Date.now()}`;
    try {
      await setDoc(doc(db, 'notifications', notifId), {
        actorId: currentUser.uid,
        actorHandle: payload.authorHandle,
        eventType: 'MESSAGE',
        title: `New Creator Board Dispatch from @${payload.authorHandle}`,
        detail: `${payload.category}: "${payload.subject.slice(0, 140)}"`,
        region: 'North America',
        status: 'live',
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `notifications/${notifId}`);
    }
  };

  // Endorse / Upvote a message
  const handleUpvoteMessage = async (message: CreatorMessageRecord) => {
    if (!currentUser) {
      await handleSignIn();
      return;
    }
    try {
      await updateDoc(doc(db, 'messages', message.id), {
        upvotes: message.upvotes + 1,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `messages/${message.id}`);
    }
  };

  // Official Creator Reply (Admin RBAC Only)
  const handleCreatorReply = async (
    message: CreatorMessageRecord,
    replyText: string,
    markResolved: boolean
  ) => {
    if (!currentUser || !isAdmin) return;
    try {
      await updateDoc(doc(db, 'messages', message.id), {
        creatorReply: replyText.slice(0, 1000),
        status: markResolved ? 'resolved' : message.status,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `messages/${message.id}`);
    }
  };

  // Toggle Message Status (Author or Admin)
  const handleToggleMessageStatus = async (
    message: CreatorMessageRecord,
    nextStatus: 'open' | 'resolved'
  ) => {
    if (!currentUser) return;
    try {
      await updateDoc(doc(db, 'messages', message.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `messages/${message.id}`);
    }
  };

  // Admin Assign User Role (/user_roles)
  const handleAdminAssignRole = async (
    targetProfile: UserRoleProfileRecord,
    nextRole: PlatformRole
  ) => {
    if (!currentUser || !isAdmin) return;
    try {
      await updateDoc(doc(db, 'user_roles', targetProfile.id), {
        role: nextRole,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `user_roles/${targetProfile.id}`);
    }
  };

  // Self-Elevate from User to Creator via Verified Owned Youniverse
  const handleElevateToCreator = async (ownedHandle: string) => {
    if (!currentUser) return;
    try {
      await updateDoc(doc(db, 'user_roles', currentUser.uid), {
        primaryHandle: ownedHandle,
        role: 'Creator',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `user_roles/${currentUser.uid}`);
    }
  };

  // Dismiss / Archive Notification
  const handleDismissNotification = async (notif: EcosystemNotificationRecord) => {
    if (!currentUser) return;
    try {
      await updateDoc(doc(db, 'notifications', notif.id), {
        status: 'archived',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `notifications/${notif.id}`);
    }
  };

  // In-House Admin Override: Save adjustments to any Youniverse node
  const handleAdminSaveYouniverse = async (
    target: YouniverseRecord,
    updates: {
      displayName: string;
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
    }
  ) => {
    if (!currentUser) return;
    const docId = target.id.startsWith('ynv_') ? target.id : `ynv_${target.handle}`;
    const existsInFirestore = firestoreYouniverses.some((y) => y.id === docId);
    const safeParent = updates.isHomeverse ? '' : updates.parentHomeverseHandle;

    try {
      if (!existsInFirestore) {
        await setDoc(doc(db, 'youniverses', docId), {
          handle: target.handle,
          displayName: updates.displayName,
          domain: target.domain,
          kind: target.kind === 'SYSTEM' && !isAdmin ? 'PERSON' : target.kind,
          tier: updates.tier,
          isHomeverse: updates.isHomeverse,
          parentHomeverseHandle: safeParent,
          squad: updates.squad,
          monetizationStage: updates.monetizationStage,
          region: updates.region,
          city: updates.city,
          lat: updates.lat,
          lng: updates.lng,
          bio: updates.bio,
          activeUsers: updates.activeUsers,
          weaverWidgetsCount: updates.weaverWidgetsCount,
          booksShelfCount: updates.booksShelfCount,
          oracleSessionsCount: updates.oracleSessionsCount,
          status: 'active',
          isPublic: true,
          ownerId: currentUser.uid,
          ownerName: target.ownerName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'youniverses', docId), {
          displayName: updates.displayName,
          tier: updates.tier,
          isHomeverse: updates.isHomeverse,
          parentHomeverseHandle: safeParent,
          squad: updates.squad,
          monetizationStage: updates.monetizationStage,
          region: updates.region,
          city: updates.city,
          lat: updates.lat,
          lng: updates.lng,
          bio: updates.bio,
          activeUsers: updates.activeUsers,
          weaverWidgetsCount: updates.weaverWidgetsCount,
          booksShelfCount: updates.booksShelfCount,
          oracleSessionsCount: updates.oracleSessionsCount,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `youniverses/${docId}`);
    }
  };

  // In-House Admin Override: Archive a Youniverse node
  const handleAdminArchiveYouniverse = async (target: YouniverseRecord) => {
    if (!currentUser) return;
    const docId = target.id.startsWith('ynv_') ? target.id : `ynv_${target.handle}`;
    const existsInFirestore = firestoreYouniverses.some((y) => y.id === docId);
    if (!existsInFirestore) return;
    try {
      await updateDoc(doc(db, 'youniverses', docId), {
        status: 'archived',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `youniverses/${docId}`);
    }
  };

  // In-House Admin Override: Broadcast official Multiverse notification
  const handleAdminBroadcastAlert = async (payload: {
    eventType: NotificationEventType;
    title: string;
    detail: string;
    region: MacroRegion;
  }) => {
    if (!currentUser) return;
    const notifId = `notif_admin_${Date.now()}`;
    try {
      await setDoc(doc(db, 'notifications', notifId), {
        actorId: currentUser.uid,
        actorHandle: 'creator',
        eventType: payload.eventType,
        title: payload.title,
        detail: payload.detail,
        region: payload.region,
        status: 'live',
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `notifications/${notifId}`);
    }
  };

  const hasAdminAccess = isAdmin || isAdminPortalUnlocked;

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex flex-col">
      {!isFirebaseConfigured && (
        <div className="bg-amber-950/80 border-b border-amber-500/40 px-6 py-2 text-xs text-amber-200">
          Firebase is not configured: set the VITE_FIREBASE_* variables in
          <code className="mx-1 rounded bg-amber-900/60 px-1">.env.local</code>
          (see <code className="mx-1 rounded bg-amber-900/60 px-1">.env.example</code>)
          and restart the dev server. Live auth and Firestore are disabled until then.
        </div>
      )}
      {/* Strict 3-Zone Top Bar Contract (Pure Public Multiverse Navigation) */}
      <header className="flex items-center justify-between gap-8 px-6 py-4 border-b border-slate-800/90 bg-[#090d16]/95 sticky top-0 z-30">
        <a
          href="#overview"
          onClick={(e) => {
            e.preventDefault();
            setActiveSection('overview');
          }}
          className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          creatoroftheyouniverse.itsyouonline.com
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
          <button
            type="button"
            onClick={() => setActiveSection('overview')}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
              activeSection === 'overview'
                ? 'text-white border-sky-400'
                : 'border-transparent'
            }`}
          >
            Multiverse Map & Overview
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('trends')}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
              activeSection === 'trends'
                ? 'text-white border-sky-400'
                : 'border-transparent'
            }`}
          >
            Trend Analytics
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('directory')}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
              activeSection === 'directory'
                ? 'text-white border-sky-400'
                : 'border-transparent'
            }`}
          >
            Subdomain Directory
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('messages')}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
              activeSection === 'messages'
                ? 'text-white border-sky-400'
                : 'border-transparent'
            }`}
          >
            Creator Live Chat
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <a
            href="https://itsyouonline.com"
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <span>Claim @Youniverse</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </header>

      {/* Mobile Navigation Bar (Public Views Only) */}
      <div className="flex md:hidden items-center justify-around border-b border-slate-800 bg-slate-950 px-3 py-2 text-xs font-medium overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveSection('overview')}
          className={`px-2.5 py-1 rounded whitespace-nowrap shrink-0 ${
            activeSection === 'overview' ? 'bg-slate-800 text-white' : 'text-slate-400'
          }`}
        >
          Map
        </button>
        <button
          type="button"
          onClick={() => setActiveSection('trends')}
          className={`px-2.5 py-1 rounded whitespace-nowrap shrink-0 ${
            activeSection === 'trends' ? 'bg-slate-800 text-white' : 'text-slate-400'
          }`}
        >
          Trends
        </button>
        <button
          type="button"
          onClick={() => setActiveSection('directory')}
          className={`px-2.5 py-1 rounded whitespace-nowrap shrink-0 ${
            activeSection === 'directory' ? 'bg-slate-800 text-white' : 'text-slate-400'
          }`}
        >
          Directory
        </button>
        <button
          type="button"
          onClick={() => setActiveSection('messages')}
          className={`px-2.5 py-1 rounded whitespace-nowrap shrink-0 ${
            activeSection === 'messages' ? 'bg-slate-800 text-white' : 'text-slate-400'
          }`}
        >
          Live Chat
        </button>
      </div>

      {/* Public Workspace Toolbar: @ Line Identity Gateway + Portals OS (BOH) Owner Link + Alerts + Discreet Admin Login */}
      <div className="border-b border-slate-800/80 bg-slate-950/70 px-6 py-3">
        <div className="max-w-[1400px] mx-auto flex flex-wrap items-center justify-between gap-4">
          <form
            onSubmit={handleAtLineResolve}
            className="flex items-center gap-2 flex-1 min-w-[260px] max-w-lg"
          >
            <div className="flex items-center flex-1 bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 focus-within:border-sky-500">
              <span className="text-xs font-mono font-semibold text-sky-400 mr-1.5">
                @
              </span>
              <input
                type="text"
                value={atLineInput}
                onChange={(e) => {
                  setAtLineInput(e.target.value);
                  setAtLineFeedback(null);
                }}
                placeholder="Type any *.itsyouonline.com Homeverse or subdomain handle to inspect or claim..."
                className="w-full bg-transparent text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>Resolve @ Line</span>
              <ArrowRight className="w-3 h-3 text-sky-400" />
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href="https://itsyouonline.com"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              title="Owner Operating Environment — Portals OS Back of House"
            >
              <span>Owner Login: Portals OS (BOH)</span>
              <ExternalLink className="w-3.5 h-3.5 text-sky-400" />
            </a>

            <button
              type="button"
              onClick={() => setNotifDrawerOpen(true)}
              className="px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Bell className="w-3.5 h-3.5 text-sky-400" />
              <span>Activity</span>
              <span className="font-mono text-sky-400 tabular-nums">
                ({allNotifications.filter((n) => n.status === 'live').length})
              </span>
            </button>

            {currentUser ? (
              <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs">
                <span className="text-slate-300 truncate max-w-[140px]">
                  {currentUser.displayName || currentUser.email}
                </span>
                <button
                  type="button"
                  onClick={signOutUser}
                  className="text-slate-400 hover:text-white ml-1"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="px-3 py-1.5 text-xs font-medium text-sky-400 hover:text-sky-300 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}

            <button
              type="button"
              onClick={() => setAdminLoginModalOpen(true)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border ${
                isAdminPortalUnlocked
                  ? 'bg-amber-400/20 text-amber-300 border-amber-500/40'
                  : 'bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border-slate-800'
              }`}
            >
              <Lock className="w-3.5 h-3.5 text-amber-400" />
              <span>{isAdminPortalUnlocked ? 'Admin Active' : 'Admin Login'}</span>
            </button>
          </div>
        </div>

        {atLineFeedback && (
          <div className="max-w-[1400px] mx-auto mt-2 text-xs font-mono text-sky-400">
            {atLineFeedback}
          </div>
        )}
      </div>

      {/* IN-HOUSE ADMIN COMMAND BAR (Strictly Hidden from Public — Only Visible When Admin Portal is Unlocked) */}
      {isAdminPortalUnlocked && (
        <div className="border-b border-amber-500/40 bg-amber-950/30 px-6 py-2.5">
          <div className="max-w-[1400px] mx-auto flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs font-mono text-amber-300">
              <Sliders className="w-4 h-4 text-amber-400 shrink-0" />
              <span>IN-HOUSE DASHBOARD ADMIN PORTAL UNLOCKED</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveSection('admin')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  activeSection === 'admin'
                    ? 'bg-amber-400 text-slate-950 font-semibold'
                    : 'bg-slate-900 text-slate-200 hover:bg-slate-800 border border-slate-800'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>In-House Node Adjustments</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSection('rbac')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  activeSection === 'rbac'
                    ? 'bg-amber-400 text-slate-950 font-semibold'
                    : 'bg-slate-900 text-slate-200 hover:bg-slate-800 border border-slate-800'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                <span>RBAC & Staff Roles</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSection('bridge')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  activeSection === 'bridge'
                    ? 'bg-amber-400 text-slate-950 font-semibold'
                    : 'bg-slate-900 text-slate-200 hover:bg-slate-800 border border-slate-800'
                }`}
              >
                <Network className="w-3.5 h-3.5" />
                <span>Neon DB Bridge & Master PRD</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsAdminPortalUnlocked(false);
                  if (
                    activeSection === 'admin' ||
                    activeSection === 'rbac' ||
                    activeSection === 'bridge'
                  ) {
                    setActiveSection('overview');
                  }
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-slate-950 border border-slate-800 transition-colors"
              >
                Lock Admin & View as Public
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Real-Time Toast Banner */}
      {liveToast && (
        <div className="bg-sky-950/80 border-b border-sky-500/40 px-6 py-2">
          <div className="max-w-[1400px] mx-auto flex items-center justify-between gap-4 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="font-semibold text-white truncate">
                {liveToast.title}
              </span>
              <span className="text-slate-400 hidden sm:inline truncate">
                — {liveToast.detail}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setLiveToast(null)}
              className="text-slate-400 hover:text-white text-[11px] font-mono shrink-0"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1400px] w-full mx-auto px-6 py-6 space-y-6">
        {/* Full-Width 5-Column Live Multiverse & Homeverse KPI Strip */}
        <section
          aria-label="Ecosystem Real-Time Metrics"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4"
        >
          <div className="p-4 rounded-xl border border-slate-800 bg-slate-900/60">
            <div className="text-xs text-slate-400">Real-Time Multiverse Users</div>
            <div className="text-2xl font-mono font-semibold text-emerald-400 tabular-nums mt-1">
              {ecosystemMetrics.totalConcurrentUsers.toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              <span>Live Across *.itsyouonline.com</span>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-800 bg-slate-900/60">
            <div className="text-xs text-slate-400">Homeverse Hubs (Free)</div>
            <div className="text-2xl font-mono font-semibold text-emerald-300 tabular-nums mt-1">
              {ecosystemMetrics.homeverseCount.toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              <span>1 Free Primary Tracking Node / Owner</span>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-800 bg-slate-900/60">
            <div className="text-xs text-slate-400">Purchased Sub-Youniverses</div>
            <div className="text-2xl font-mono font-semibold text-sky-400 tabular-nums mt-1">
              {ecosystemMetrics.purchasedSatellitesCount.toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              <span>Tracked Under Owner Homeverses ({ecosystemMetrics.claimedCount} Total)</span>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-800 bg-slate-900/60">
            <div className="text-xs text-slate-400">Weaver Sovereign Applets</div>
            <div className="text-2xl font-mono font-semibold text-white tabular-nums mt-1">
              {ecosystemMetrics.totalWeaverApplets.toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              <span>Published Interactive Widgets</span>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-800 bg-slate-900/60">
            <div className="text-xs text-slate-400">Books OS Vault Depth</div>
            <div className="text-2xl font-mono font-semibold text-amber-400 tabular-nums mt-1">
              {ecosystemMetrics.totalBooksShelves.toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              <span>Shelves Archived (books.itsyouonline.com)</span>
            </div>
          </div>
        </section>

        {/* PUBLIC VIEW 1: Multiverse Overview & Interactive Geographic Map */}
        {activeSection === 'overview' && (
          <div className="space-y-6">
            <InteractiveWorldMap
              youniverses={allYouniverses}
              selectedRegion={selectedRegion}
              isAuthenticated={Boolean(currentUser)}
              onSelectRegion={setSelectedRegion}
              onInspectYouniverse={setInspectedYouniverse}
              onOpenClaimModal={(prefillRegion) => {
                if (prefillRegion) setClaimDefaultRegion(prefillRegion);
                setClaimModalOpen(true);
              }}
              onChatWithOwner={(ownerHandle) => {
                setChatRecipientPrefill(ownerHandle);
                setActiveSection('messages');
              }}
            />

            <TrendAnalyticsPanel
              youniverses={allYouniverses}
              onFilterByStage={(stageId) => {
                setDirectoryStageFilter(stageId);
                setActiveSection('directory');
              }}
              onInspectYouniverse={setInspectedYouniverse}
            />

            <YouniverseDirectory
              youniverses={allYouniverses}
              initialStageFilter={directoryStageFilter}
              onInspectYouniverse={setInspectedYouniverse}
              onOpenClaimModal={() => setClaimModalOpen(true)}
            />

            <CreatorMessageBoard
              messages={allMessages}
              chatMessages={allChatMessages}
              currentUser={currentUser}
              currentUserRole={currentUserRole}
              currentUserHandle={currentUserHandle}
              isAdmin={hasAdminAccess}
              prefilledRecipient={chatRecipientPrefill}
              onPostMessage={handlePostCreatorMessage}
              onSendChatMessage={handleSendChatMessage}
              onUpvoteMessage={handleUpvoteMessage}
              onCreatorReply={handleCreatorReply}
              onToggleMessageStatus={handleToggleMessageStatus}
              onRequestSignIn={handleSignIn}
            />
          </div>
        )}

        {/* PUBLIC VIEW 2: Focused Trend Analytics */}
        {activeSection === 'trends' && (
          <TrendAnalyticsPanel
            youniverses={allYouniverses}
            onFilterByStage={(stageId) => {
              setDirectoryStageFilter(stageId);
              setActiveSection('directory');
            }}
            onInspectYouniverse={setInspectedYouniverse}
          />
        )}

        {/* PUBLIC VIEW 3: Focused Active Subdomain Directory */}
        {activeSection === 'directory' && (
          <YouniverseDirectory
            youniverses={allYouniverses}
            initialStageFilter={directoryStageFilter}
            onInspectYouniverse={setInspectedYouniverse}
            onOpenClaimModal={() => setClaimModalOpen(true)}
          />
        )}

        {/* PUBLIC VIEW 4: Focused Creator Live Chat & Message Board */}
        {activeSection === 'messages' && (
          <CreatorMessageBoard
            messages={allMessages}
            chatMessages={allChatMessages}
            currentUser={currentUser}
            currentUserRole={currentUserRole}
            currentUserHandle={currentUserHandle}
            isAdmin={hasAdminAccess}
            prefilledRecipient={chatRecipientPrefill}
            onPostMessage={handlePostCreatorMessage}
            onSendChatMessage={handleSendChatMessage}
            onUpvoteMessage={handleUpvoteMessage}
            onCreatorReply={handleCreatorReply}
            onToggleMessageStatus={handleToggleMessageStatus}
            onRequestSignIn={handleSignIn}
          />
        )}

        {/* HIDDEN ADMIN VIEW 1: In-House Node Adjustments & Alert Dispatch */}
        {activeSection === 'admin' && isAdminPortalUnlocked && (
          <InHouseAdminPortal
            currentUser={currentUser}
            isFirestoreAdmin={isAdmin}
            youniverses={allYouniverses}
            selectedTargetForEdit={adminEditTarget}
            onAdminSaveYouniverse={handleAdminSaveYouniverse}
            onAdminArchiveYouniverse={handleAdminArchiveYouniverse}
            onAdminBroadcastAlert={handleAdminBroadcastAlert}
            onRequestSignIn={handleSignIn}
          />
        )}

        {/* HIDDEN ADMIN VIEW 2: RBAC & Role Assignments */}
        {activeSection === 'rbac' && isAdminPortalUnlocked && (
          <RbacGovernancePanel
            currentUser={currentUser}
            currentUserRole={currentUserRole}
            currentUserHandle={currentUserHandle}
            isAdmin={isAdmin}
            roleProfiles={allRoleProfiles}
            ownedYouniverses={ownedYouniverses}
            onAdminAssignRole={handleAdminAssignRole}
            onElevateToCreator={handleElevateToCreator}
            onOpenClaimModal={() => setClaimModalOpen(true)}
            onRequestSignIn={handleSignIn}
          />
        )}

        {/* HIDDEN ADMIN VIEW 3: Neon DB Bridge & Master Integration PRD */}
        {activeSection === 'bridge' && isAdminPortalUnlocked && (
          <IntegrationBridgePanel
            currentUser={currentUser}
            isAdmin={isAdmin}
            firestoreCount={firestoreYouniverses.length}
            onPullUpstreamFromItsYouOnline={handlePullUpstreamFromItsYouOnline}
            onIngestWebhookToFirestore={handleIngestWebhookToFirestore}
            onRefreshLiveFeed={fetchLiveEcosystemFeed}
            onRequestSignIn={handleSignIn}
          />
        )}
      </main>

      {/* Clean Public Footer */}
      <footer className="border-t border-slate-800/80 bg-slate-950/60 px-6 py-5 mt-8">
        <div className="max-w-[1400px] mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
          <div>
            <span className="font-semibold text-slate-200">
              ItsYouOnline Multiverse Public Hub
            </span>
            <span className="mx-2 text-slate-600">·</span>
            <span className="font-mono">creatoroftheyouniverse.itsyouonline.com</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href="https://itsyouonline.com"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-sky-400 transition-colors"
            >
              Owner Portals OS (BOH) → itsyouonline.com
            </a>
            <span className="text-slate-700">|</span>
            <button
              type="button"
              onClick={() => setAdminLoginModalOpen(true)}
              className="text-slate-500 hover:text-amber-400 transition-colors font-mono"
            >
              In-House Admin
            </button>
          </div>
        </div>
      </footer>

      {/* Modals & Drawers */}
      <ClaimYouniverseModal
        isOpen={claimModalOpen}
        defaultHandle={claimDefaultHandle}
        defaultRegion={claimDefaultRegion}
        currentUser={currentUser}
        onClose={() => {
          setClaimModalOpen(false);
          setClaimDefaultHandle('');
        }}
        onRequestSignIn={handleSignIn}
      />

      <YouniverseInspectModal
        youniverse={inspectedYouniverse}
        allYouniverses={allYouniverses}
        currentUser={currentUser}
        currentUserRole={currentUserRole}
        isDashboardAdmin={isAdminPortalUnlocked}
        onClose={() => setInspectedYouniverse(null)}
        onSelectYouniverse={(target) => setInspectedYouniverse(target)}
        onOpenInAdminEditor={(target) => {
          setAdminEditTarget(target);
          setActiveSection('admin');
        }}
      />

      <AdminLoginModal
        isOpen={adminLoginModalOpen}
        currentUser={currentUser}
        isFirestoreAdmin={isAdmin}
        isAdminPortalUnlocked={isAdminPortalUnlocked}
        onClose={() => setAdminLoginModalOpen(false)}
        onUnlockAdminPortal={() => {
          setIsAdminPortalUnlocked(true);
          setActiveSection('admin');
        }}
        onLockAdminPortal={() => {
          setIsAdminPortalUnlocked(false);
          if (
            activeSection === 'admin' ||
            activeSection === 'rbac' ||
            activeSection === 'bridge'
          ) {
            setActiveSection('overview');
          }
        }}
        onRequestGoogleSignIn={handleSignIn}
      />

      <NotificationDrawer
        isOpen={notifDrawerOpen}
        notifications={allNotifications}
        onClose={() => setNotifDrawerOpen(false)}
        onDismissNotification={handleDismissNotification}
        currentUserId={currentUser?.uid}
        isAdmin={isAdmin}
      />
    </div>
  );
}
