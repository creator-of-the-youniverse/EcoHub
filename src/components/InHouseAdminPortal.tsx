import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Sliders,
  Megaphone,
  Save,
  Trash2,
  CheckCircle2,
  Lock,
  ExternalLink,
  Search,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  YouniverseRecord,
  YouniverseTier,
  MonetizationStage,
  MacroRegion,
  NotificationEventType,
  FIELD_LIMITS,
} from '../types';
import {
  NEXUS_SQUADS,
  MONETIZATION_STAGES,
  CITY_PRESETS,
} from '../data/ecosystemData';

interface InHouseAdminPortalProps {
  currentUser: User | null;
  isFirestoreAdmin: boolean;
  youniverses: YouniverseRecord[];
  selectedTargetForEdit?: YouniverseRecord | null;
  onAdminSaveYouniverse: (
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
  ) => Promise<void>;
  onAdminArchiveYouniverse: (target: YouniverseRecord) => Promise<void>;
  onAdminBroadcastAlert: (payload: {
    eventType: NotificationEventType;
    title: string;
    detail: string;
    region: MacroRegion;
  }) => Promise<void>;
  onRequestSignIn: () => Promise<void>;
}

export const InHouseAdminPortal: React.FC<InHouseAdminPortalProps> = ({
  currentUser,
  isFirestoreAdmin,
  youniverses,
  selectedTargetForEdit,
  onAdminSaveYouniverse,
  onAdminArchiveYouniverse,
  onAdminBroadcastAlert,
  onRequestSignIn,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(
    selectedTargetForEdit?.id || youniverses[0]?.id || ''
  );

  // Node Editor Form State
  const [displayName, setDisplayName] = useState('');
  const [tier, setTier] = useState<YouniverseTier>('FREE');
  const [isHomeverse, setIsHomeverse] = useState<boolean>(true);
  const [parentHomeverseHandle, setParentHomeverseHandle] = useState<string>('');
  const [squad, setSquad] = useState<string>(NEXUS_SQUADS[0]);
  const [monetizationStage, setMonetizationStage] = useState<MonetizationStage>('STAGE_0');
  const [region, setRegion] = useState<MacroRegion>('North America');
  const [city, setCity] = useState('San Francisco');
  const [lat, setLat] = useState(37.7749);
  const [lng, setLng] = useState(-122.4194);
  const [bio, setBio] = useState('');
  const [activeUsers, setActiveUsers] = useState(1);
  const [weaverWidgetsCount, setWeaverWidgetsCount] = useState(0);
  const [booksShelfCount, setBooksShelfCount] = useState(0);
  const [oracleSessionsCount, setOracleSessionsCount] = useState(0);

  const [savingNode, setSavingNode] = useState(false);
  const [archivingNode, setArchivingNode] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Broadcast Alert Form State
  const [alertType, setAlertType] = useState<NotificationEventType>('MILESTONE');
  const [alertRegion, setAlertRegion] = useState<MacroRegion>('North America');
  const [alertTitle, setAlertTitle] = useState('');
  const [alertDetail, setAlertDetail] = useState('');
  const [broadcasting, setBroadcasting] = useState(false);

  useEffect(() => {
    if (selectedTargetForEdit) {
      setSelectedId(selectedTargetForEdit.id);
    }
  }, [selectedTargetForEdit]);

  const activeTarget =
    youniverses.find((y) => y.id === selectedId) || youniverses[0] || null;

  useEffect(() => {
    if (!activeTarget) return;
    setDisplayName(activeTarget.displayName);
    setTier(activeTarget.tier);
    setIsHomeverse(activeTarget.isHomeverse);
    setParentHomeverseHandle(activeTarget.parentHomeverseHandle || '');
    setSquad(activeTarget.squad);
    setMonetizationStage(activeTarget.monetizationStage);
    setRegion(activeTarget.region);
    setCity(activeTarget.city);
    setLat(activeTarget.lat);
    setLng(activeTarget.lng);
    setBio(activeTarget.bio);
    setActiveUsers(activeTarget.activeUsers);
    setWeaverWidgetsCount(activeTarget.weaverWidgetsCount);
    setBooksShelfCount(activeTarget.booksShelfCount);
    setOracleSessionsCount(activeTarget.oracleSessionsCount);
  }, [activeTarget]);

  const availableHomeverses = youniverses.filter(
    (y) => y.isHomeverse && y.handle !== activeTarget?.handle
  );

  const filteredYouniverses = youniverses.filter((y) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      y.handle.toLowerCase().includes(q) ||
      y.displayName.toLowerCase().includes(q) ||
      y.ownerName.toLowerCase().includes(q) ||
      y.city.toLowerCase().includes(q)
    );
  });

  const handleSaveAdjustments = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTarget) return;
    if (!currentUser) {
      await onRequestSignIn();
      return;
    }

    const cleanParent = isHomeverse
      ? ''
      : parentHomeverseHandle
          .trim()
          .toLowerCase()
          .replace(/^@/, '')
          .replace(/[^a-z0-9\-]/g, '')
          .slice(0, 32);

    try {
      setSavingNode(true);
      setStatusMessage(null);
      await onAdminSaveYouniverse(activeTarget, {
        displayName: displayName.trim().slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX),
        tier,
        isHomeverse,
        parentHomeverseHandle: cleanParent === activeTarget.handle ? '' : cleanParent,
        squad,
        monetizationStage,
        region,
        city: city.trim().slice(0, 64),
        lat: Number(lat),
        lng: Number(lng),
        bio: bio.trim().slice(0, FIELD_LIMITS.BIO_MAX),
        activeUsers: Math.max(0, Number(activeUsers)),
        weaverWidgetsCount: Math.max(0, Number(weaverWidgetsCount)),
        booksShelfCount: Math.min(420, Math.max(0, Number(booksShelfCount))),
        oracleSessionsCount: Math.max(0, Number(oracleSessionsCount)),
      });
      setStatusMessage(
        `In-house admin adjustments saved for @${activeTarget.handle} (${activeTarget.domain}). Public dashboard updated in real time.`
      );
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Failed to save node adjustments.'
      );
    } finally {
      setSavingNode(false);
    }
  };

  const handleArchive = async () => {
    if (!activeTarget) return;
    if (!currentUser) {
      await onRequestSignIn();
      return;
    }
    try {
      setArchivingNode(true);
      setStatusMessage(null);
      await onAdminArchiveYouniverse(activeTarget);
      setStatusMessage(
        `Node @${activeTarget.handle} archived from public directory.`
      );
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Failed to archive node.'
      );
    } finally {
      setArchivingNode(false);
    }
  };

  const handleSendAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      await onRequestSignIn();
      return;
    }
    if (!alertTitle.trim() || !alertDetail.trim()) return;
    try {
      setBroadcasting(true);
      setStatusMessage(null);
      await onAdminBroadcastAlert({
        eventType: alertType,
        region: alertRegion,
        title: alertTitle.trim().slice(0, FIELD_LIMITS.SUBJECT_MAX),
        detail: alertDetail.trim().slice(0, FIELD_LIMITS.BIO_MAX),
      });
      setAlertTitle('');
      setAlertDetail('');
      setStatusMessage(
        'Official Multiverse Admin Dispatch broadcasted live to all public dashboard visitors.'
      );
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Failed to broadcast alert.'
      );
    } finally {
      setBroadcasting(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="border border-amber-500/40 bg-slate-900/80 rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-amber-400" />
              <h2 className="text-base font-semibold text-white">
                In-House Dashboard Admin Portal (Multiverse & Homeverse Overrides)
              </h2>
            </div>
            <p className="text-xs text-slate-300 mt-1 max-w-3xl leading-relaxed">
              Strictly for <span className="text-amber-300 font-semibold">in-house dashboard administration</span> on <span className="font-mono text-slate-100">creatoroftheyouniverse.itsyouonline.com</span> — adjust any synced subdomain&apos;s Homeverse linkage, metrics, tier, squad, or placement without needing to be that Youniverse&apos;s owner. Owners always operate inside <span className="font-semibold text-sky-400">Portals OS (BOH)</span>.
            </p>
          </div>

          <a
            href="https://itsyouonline.com"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 text-xs font-medium text-slate-200 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg inline-flex items-center gap-1.5 transition-colors shrink-0"
          >
            <span>Open Portals OS (BOH Gateway)</span>
            <ExternalLink className="w-3.5 h-3.5 text-sky-400" />
          </a>
        </div>

        {!isFirestoreAdmin && (
          <div className="mt-4 p-3.5 rounded-lg bg-amber-950/40 border border-amber-500/40 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                To write permanent overrides to Firestore across other owners&apos; Youniverses, sign in with your master admin Google account (<span className="font-mono">itsyouonlinedotcom@gmail.com</span>).
              </span>
            </div>
            {!currentUser && (
              <button
                type="button"
                onClick={onRequestSignIn}
                className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold rounded-lg transition-colors shrink-0"
              >
                Sign In with Admin Google
              </button>
            )}
          </div>
        )}

        {statusMessage && (
          <div className="mt-4 p-3.5 rounded-lg bg-emerald-950/50 border border-emerald-500/40 text-xs font-mono text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 4 Columns: Select Synced Youniverse Node */}
        <section className="lg:col-span-4 border border-slate-800 bg-slate-900/60 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-800">
            <h3 className="text-sm font-semibold text-white">
              Select Live Subdomain Node
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Override any synced Homeverse or purchased satellite subdomain
            </p>
            <div className="mt-3 flex items-center bg-slate-950 border border-slate-800 rounded-lg px-3 py-2">
              <Search className="w-3.5 h-3.5 text-slate-400 mr-2 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search @handle, owner, or city..."
                className="w-full bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="max-h-[520px] overflow-y-auto divide-y divide-slate-800/70">
            {filteredYouniverses.length > 0 ? (
              filteredYouniverses.map((ynv) => {
                const isSelected = activeTarget?.id === ynv.id;
                return (
                  <button
                    key={ynv.id}
                    type="button"
                    onClick={() => setSelectedId(ynv.id)}
                    className={`w-full text-left p-3.5 transition-colors flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'bg-sky-500/15 border-l-2 border-sky-400'
                        : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-semibold text-white truncate">
                          @{ynv.handle}
                        </span>
                        <span
                          className={`text-[11px] font-mono ${
                            ynv.isHomeverse ? 'text-emerald-400' : 'text-sky-400'
                          }`}
                        >
                          {ynv.isHomeverse ? 'HOMEVERSE' : ynv.tier}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 truncate mt-0.5">
                        {ynv.displayName}
                        {!ynv.isHomeverse && ynv.parentHomeverseHandle
                          ? ` → @${ynv.parentHomeverseHandle}`
                          : ''}
                      </div>
                    </div>
                    <div className="text-right font-mono text-xs text-emerald-400 tabular-nums shrink-0">
                      {ynv.activeUsers} online
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="p-8 text-center text-xs text-slate-400">
                No live subdomains synced yet. Use the Neon DB Bridge tab to pull from itsyouonline.com or ingest a live webhook.
              </div>
            )}
          </div>
        </section>

        {/* Middle 5 Columns: In-House Node Override Editor */}
        <section className="lg:col-span-5 border border-slate-800 bg-slate-900/60 rounded-xl p-6">
          {activeTarget ? (
            <form onSubmit={handleSaveAdjustments} className="space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <div className="text-xs font-mono text-amber-400">
                    IN-HOUSE OVERRIDE TARGET
                  </div>
                  <h3 className="text-base font-semibold text-white">
                    @{activeTarget.handle} ({activeTarget.domain})
                  </h3>
                  <div className="text-xs text-slate-400">
                    Sovereign Owner: {activeTarget.ownerName}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleArchive}
                  disabled={archivingNode}
                  className="px-2.5 py-1.5 text-xs font-medium text-red-300 hover:text-white bg-red-950/50 hover:bg-red-900 border border-red-800/60 rounded-lg inline-flex items-center gap-1 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Archive</span>
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Public Display Title
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                  required
                />
              </div>

              {/* Homeverse Hub vs Purchased Satellite Link Editor */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-slate-950/70 border border-slate-800">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Homeverse Hierarchy Role
                  </label>
                  <select
                    value={isHomeverse ? 'HOMEVERSE' : 'SATELLITE'}
                    onChange={(e) => {
                      const nextIsHub = e.target.value === 'HOMEVERSE';
                      setIsHomeverse(nextIsHub);
                      if (nextIsHub) setParentHomeverseHandle('');
                    }}
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-white"
                  >
                    <option value="HOMEVERSE">Free Homeverse Hub (Primary Node)</option>
                    <option value="SATELLITE">Purchased Sub-Youniverse (Satellite)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Parent Homeverse @Handle
                  </label>
                  <input
                    type="text"
                    disabled={isHomeverse}
                    value={isHomeverse ? '' : parentHomeverseHandle}
                    onChange={(e) => setParentHomeverseHandle(e.target.value)}
                    list="homeverse-handles-datalist"
                    placeholder={isHomeverse ? 'Primary Hub (no parent)' : 'e.g. alice'}
                    className="w-full bg-slate-900 disabled:opacity-40 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-emerald-300"
                  />
                  <datalist id="homeverse-handles-datalist">
                    {availableHomeverses.map((hub) => (
                      <option key={hub.id} value={hub.handle} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Claim Tier
                  </label>
                  <select
                    value={tier}
                    onChange={(e) => setTier(e.target.value as YouniverseTier)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-white"
                  >
                    <option value="FREE">FREE</option>
                    <option value="PAID">PAID</option>
                    <option value="ENTERPRISE">ENTERPRISE</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Monetization Stage
                  </label>
                  <select
                    value={monetizationStage}
                    onChange={(e) =>
                      setMonetizationStage(e.target.value as MonetizationStage)
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-white"
                  >
                    {MONETIZATION_STAGES.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Macro-Region
                  </label>
                  <select
                    value={region}
                    onChange={(e) => {
                      const nextReg = e.target.value as MacroRegion;
                      setRegion(nextReg);
                      const presets = CITY_PRESETS[nextReg];
                      if (presets && presets[0]) {
                        setCity(presets[0].city);
                        setLat(presets[0].lat);
                        setLng(presets[0].lng);
                      }
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-white"
                  >
                    {Object.keys(CITY_PRESETS).map((reg) => (
                      <option key={reg} value={reg}>
                        {reg}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Nexus PPSA Squad
                  </label>
                  <select
                    value={squad}
                    onChange={(e) => setSquad(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-white"
                  >
                    {NEXUS_SQUADS.map((sq) => (
                      <option key={sq} value={sq}>
                        {sq}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    City Label
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    Active Users
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={activeUsers}
                    onChange={(e) => setActiveUsers(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs font-mono text-emerald-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    Weaver Applets
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={weaverWidgetsCount}
                    onChange={(e) => setWeaverWidgetsCount(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs font-mono text-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    Books Shelves
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={420}
                    value={booksShelfCount}
                    onChange={(e) => setBooksShelfCount(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs font-mono text-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    Oracle Runs
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={oracleSessionsCount}
                    onChange={(e) => setOracleSessionsCount(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs font-mono text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Public Manifesto / Description
                </label>
                <textarea
                  rows={3}
                  value={bio}
                  maxLength={FIELD_LIMITS.BIO_MAX}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-white"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={savingNode}
                className="w-full py-2.5 px-4 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 text-xs font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>
                  {savingNode
                    ? 'Applying In-House Override...'
                    : `Save Admin Adjustments to @${activeTarget.handle}`}
                </span>
              </button>
            </form>
          ) : (
            <div className="py-12 text-center text-xs text-slate-400">
              Select a live synced Youniverse node on the left to adjust its Homeverse linkage or metrics.
            </div>
          )}
        </section>

        {/* Right 3 Columns: Broadcast Official Multiverse Alert */}
        <section className="lg:col-span-3 border border-slate-800 bg-slate-900/60 rounded-xl p-6">
          <div className="flex items-center justify-between gap-2 mb-1">
            <h3 className="text-base font-semibold text-white">
              Multiverse Alert Dispatch
            </h3>
            <Megaphone className="w-4 h-4 text-sky-400" />
          </div>
          <p className="text-xs text-slate-400 mb-4">
            Push an in-house announcement directly to the public dashboard&apos;s real-time notification banner and drawer.
          </p>

          <form onSubmit={handleSendAlert} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Alert Category
              </label>
              <select
                value={alertType}
                onChange={(e) =>
                  setAlertType(e.target.value as NotificationEventType)
                }
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
              >
                <option value="MILESTONE">Multiverse Milestone</option>
                <option value="AGENT_DISPATCH">Nexus Squad Dispatch</option>
                <option value="CLAIM">Featured Realm Spotlight</option>
                <option value="MESSAGE">Creator Announcement</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Target Macro-Region
              </label>
              <select
                value={alertRegion}
                onChange={(e) => setAlertRegion(e.target.value as MacroRegion)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
              >
                {Object.keys(CITY_PRESETS).map((reg) => (
                  <option key={reg} value={reg}>
                    {reg}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Headline
              </label>
              <input
                type="text"
                value={alertTitle}
                onChange={(e) => setAlertTitle(e.target.value)}
                placeholder="e.g., Homeverse Tracking Live Across All Subdomains"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Broadcast Detail
              </label>
              <textarea
                rows={3}
                value={alertDetail}
                onChange={(e) => setAlertDetail(e.target.value)}
                placeholder="Enter the public announcement details..."
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-white"
                required
              />
            </div>

            <button
              type="submit"
              disabled={broadcasting}
              className="w-full py-2.5 px-4 bg-sky-400 hover:bg-sky-300 disabled:opacity-50 text-slate-950 text-xs font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>
                {broadcasting ? 'Broadcasting...' : 'Broadcast to Public Hub'}
              </span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
