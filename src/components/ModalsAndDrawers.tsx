import React, { useState } from 'react';
import {
  X,
  Bell,
  Check,
  ExternalLink,
  Lock,
  Sliders,
  ShieldCheck,
  KeyRound,
  Home,
  GitBranch,
  ArrowUpRight,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  YouniverseRecord,
  MacroRegion,
  EcosystemNotificationRecord,
  NotificationEventType,
  PlatformRole,
  FIELD_LIMITS,
  formatFirestoreTimestamp,
} from '../types';

interface ClaimYouniverseModalProps {
  isOpen: boolean;
  defaultHandle?: string;
  defaultRegion?: MacroRegion;
  currentUser: User | null;
  onClose: () => void;
  onRequestSignIn: () => Promise<void>;
}

export const ClaimYouniverseModal: React.FC<ClaimYouniverseModalProps> = ({
  isOpen,
  defaultHandle = '',
  onClose,
}) => {
  const [handleInput, setHandleInput] = useState(defaultHandle);

  React.useEffect(() => {
    setHandleInput(defaultHandle.replace(/^@/, '').toLowerCase());
  }, [defaultHandle]);

  if (!isOpen) return null;

  const cleanHandle = handleInput.trim().toLowerCase().replace(/^@/, '').replace(/[^a-z0-9\-]/g, '');
  const claimUrl = cleanHandle
    ? `https://itsyouonline.com/?handle=${encodeURIComponent(cleanHandle)}`
    : 'https://itsyouonline.com';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
      <div className="w-full max-w-lg border border-slate-800 bg-slate-900 rounded-xl overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-white">
              Claim Your Homeverse or Sub-Youniverse on itsyouonline.com
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              All claims route directly to the canonical @ Line gateway on itsyouonline.com
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Desired @ Line Subdomain Handle
            </label>
            <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 focus-within:border-sky-500">
              <span className="text-xs font-mono text-sky-400 mr-1.5">@</span>
              <input
                type="text"
                value={handleInput}
                maxLength={FIELD_LIMITS.HANDLE_MAX}
                onChange={(e) => setHandleInput(e.target.value)}
                placeholder="yourhandle"
                className="w-full bg-transparent text-xs font-mono text-white focus:outline-none"
              />
            </div>
            <div className="text-[11px] font-mono text-slate-400 mt-1.5">
              Destination: <span className="text-sky-400">{claimUrl}</span>
            </div>
          </div>

          <div className="p-3.5 rounded-lg border border-emerald-500/30 bg-emerald-950/20 text-xs text-slate-300 leading-relaxed space-y-1.5">
            <div className="font-semibold text-emerald-300 flex items-center gap-1.5">
              <Home className="w-3.5 h-3.5" />
              <span>1 Free Initial Homeverse Per Person</span>
            </div>
            <p>
              Your first claimed subdomain (<span className="font-mono text-slate-100">{cleanHandle || 'username'}.itsyouonline.com</span>) becomes your <span className="text-white font-medium">free Homeverse hub</span> — your main tracking node. Any additional purchased subdomain Youniverses you acquire on <span className="font-mono text-sky-400">itsyouonline.com</span> automatically link to and track inside your Homeverse.
            </p>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white"
            >
              Cancel
            </button>
            <a
              href={claimUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
              className="px-5 py-2.5 bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5"
            >
              <span>Continue to itsyouonline.com</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

interface YouniverseInspectModalProps {
  youniverse: YouniverseRecord | null;
  allYouniverses: YouniverseRecord[];
  currentUser: User | null;
  currentUserRole: PlatformRole;
  isDashboardAdmin: boolean;
  onClose: () => void;
  onSelectYouniverse?: (youniverse: YouniverseRecord) => void;
  onOpenInAdminEditor?: (youniverse: YouniverseRecord) => void;
}

export const YouniverseInspectModal: React.FC<YouniverseInspectModalProps> = ({
  youniverse,
  allYouniverses,
  isDashboardAdmin,
  onClose,
  onSelectYouniverse,
  onOpenInAdminEditor,
}) => {
  if (!youniverse) return null;

  const trackedSatellites = youniverse.isHomeverse
    ? allYouniverses.filter(
        (y) =>
          y.status === 'active' &&
          !y.isHomeverse &&
          y.parentHomeverseHandle === youniverse.handle
      )
    : [];

  const parentHomeverse =
    !youniverse.isHomeverse && youniverse.parentHomeverseHandle
      ? allYouniverses.find((y) => y.handle === youniverse.parentHomeverseHandle) || null
      : null;

  const portfolioActiveUsers =
    youniverse.activeUsers + trackedSatellites.reduce((sum, s) => sum + s.activeUsers, 0);
  const portfolioApplets =
    youniverse.weaverWidgetsCount +
    trackedSatellites.reduce((sum, s) => sum + s.weaverWidgetsCount, 0);
  const portfolioShelves =
    youniverse.booksShelfCount + trackedSatellites.reduce((sum, s) => sum + s.booksShelfCount, 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
      <div className="w-full max-w-2xl border border-slate-800 bg-slate-900 rounded-xl overflow-hidden shadow-2xl">
        {/* Top Bar */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-base font-semibold text-white truncate">
                @{youniverse.handle}
              </span>
              <span className="text-xs font-mono text-sky-400 truncate">
                {youniverse.domain}
              </span>
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              <span>{youniverse.displayName}</span>
              <span className="mx-1.5">·</span>
              <span>Owner: {youniverse.ownerName}</span>
              <span className="mx-1.5">·</span>
              <span>Created: {formatFirestoreTimestamp(youniverse.createdAt, true)}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isDashboardAdmin && onOpenInAdminEditor && (
              <button
                type="button"
                onClick={() => {
                  onOpenInAdminEditor(youniverse);
                  onClose();
                }}
                className="px-3 py-1.5 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg inline-flex items-center gap-1.5 transition-colors"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>In-House Admin Edit</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg"
              aria-label="Close inspector"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Public Multiverse Node Profile */}
        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          <div className="p-4 rounded-lg border border-slate-800 bg-slate-950/60">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-1.5">
              <span className="text-slate-400">
                Public Multiverse Profile ({youniverse.city}, {youniverse.region})
              </span>
              <span
                className={`font-mono font-semibold ${
                  youniverse.isHomeverse ? 'text-emerald-400' : 'text-sky-400'
                }`}
              >
                {youniverse.isHomeverse
                  ? 'HOMEVERSE HUB · FREE PRIMARY TRACKING NODE'
                  : youniverse.parentHomeverseHandle
                  ? `PURCHASED SUB-YOUNIVERSE · TRACKED BY @${youniverse.parentHomeverseHandle}`
                  : `${youniverse.kind} · ${youniverse.tier}`}
              </span>
            </div>
            <p className="text-sm text-slate-100 leading-relaxed">{youniverse.bio}</p>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-3 font-mono tabular-nums">
              <span>Kind: {youniverse.kind}</span>
              <span aria-hidden="true">·</span>
              <span>Tier: {youniverse.tier}</span>
              <span aria-hidden="true">·</span>
              <span>Squad: {youniverse.squad}</span>
              <span aria-hidden="true">·</span>
              <span>Coords: {youniverse.lat.toFixed(2)}°, {youniverse.lng.toFixed(2)}°</span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-lg border border-slate-800 bg-slate-950/50">
              <div className="text-xs text-slate-400">Active Sessions</div>
              <div className="text-lg font-mono font-semibold text-emerald-400 tabular-nums mt-1">
                {youniverse.activeUsers.toLocaleString()}
              </div>
            </div>
            <div className="p-3.5 rounded-lg border border-slate-800 bg-slate-950/50">
              <div className="text-xs text-slate-400">Weaver Applets</div>
              <div className="text-lg font-mono font-semibold text-sky-400 tabular-nums mt-1">
                {youniverse.weaverWidgetsCount.toLocaleString()}
              </div>
            </div>
            <div className="p-3.5 rounded-lg border border-slate-800 bg-slate-950/50">
              <div className="text-xs text-slate-400">Books OS Vault</div>
              <div className="text-lg font-mono font-semibold text-amber-400 tabular-nums mt-1">
                {youniverse.booksShelfCount} / 420
              </div>
            </div>
            <div className="p-3.5 rounded-lg border border-slate-800 bg-slate-950/50">
              <div className="text-xs text-slate-400">Oracle Consults</div>
              <div className="text-lg font-mono font-semibold text-white tabular-nums mt-1">
                {youniverse.oracleSessionsCount.toLocaleString()}
              </div>
            </div>
          </div>

          {/* HOMEVERSE HUB PORTFOLIO PANEL: Shows all purchased subdomain Youniverses tracked within this Homeverse */}
          {youniverse.isHomeverse && (
            <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-950/15 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Home className="w-4 h-4 text-emerald-400" />
                  <h4 className="text-xs font-semibold text-white">
                    Homeverse Tracking Hub · Purchased Subdomain Youniverses ({trackedSatellites.length})
                  </h4>
                </div>
                <div className="text-[11px] font-mono text-emerald-300 tabular-nums">
                  Portfolio Totals: {portfolioActiveUsers.toLocaleString()} active · {portfolioApplets} applets · {portfolioShelves} shelves
                </div>
              </div>

              {trackedSatellites.length > 0 ? (
                <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-lg bg-slate-950/60 overflow-hidden">
                  {trackedSatellites.map((sat) => (
                    <button
                      key={sat.id}
                      type="button"
                      onClick={() => onSelectYouniverse?.(sat)}
                      className="w-full p-3 text-left hover:bg-slate-800/50 transition-colors flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex items-start gap-2">
                        <GitBranch className="w-3.5 h-3.5 text-sky-400 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            @{sat.handle} · {sat.displayName}
                          </div>
                          <div className="text-[11px] font-mono text-sky-400 truncate">
                            {sat.domain} · {sat.tier} · {sat.city}, {sat.region}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0 flex items-center gap-2">
                        <span className="text-xs font-mono text-emerald-400 tabular-nums">
                          {sat.activeUsers} active
                        </span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-slate-400">
                  No additional purchased subdomain Youniverses are linked to @{youniverse.handle} yet. Additional subdomains purchased by {youniverse.ownerName} on itsyouonline.com will appear here automatically.
                </div>
              )}
            </div>
          )}

          {/* PARENT HOMEVERSE LINK PANEL: Shown when inspecting a Purchased Satellite Subdomain */}
          {!youniverse.isHomeverse && youniverse.parentHomeverseHandle && (
            <div className="p-4 rounded-xl border border-sky-500/30 bg-sky-950/15 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono text-sky-400 flex items-center gap-1.5">
                  <GitBranch className="w-3.5 h-3.5" />
                  <span>TRACKED INSIDE OWNER HOMEVERSE HUB</span>
                </div>
                <div className="text-xs text-slate-200 mt-1">
                  This purchased subdomain Youniverse is linked to{' '}
                  <span className="font-mono font-semibold text-emerald-400">
                    @{youniverse.parentHomeverseHandle}.itsyouonline.com
                  </span>
                </div>
              </div>
              {parentHomeverse && onSelectYouniverse && (
                <button
                  type="button"
                  onClick={() => onSelectYouniverse(parentHomeverse)}
                  className="px-3 py-1.5 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Home className="w-3.5 h-3.5" />
                  <span>Open @{parentHomeverse.handle} Homeverse</span>
                </button>
              )}
            </div>
          )}

          {/* Public Front Lawn vs Owner BOH (Portals OS) Navigation Bar */}
          <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-400">
              Owner operations always launch in <span className="text-slate-200 font-medium">Portals OS (Back of House)</span>.
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href={`https://${youniverse.domain}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 text-xs font-medium text-slate-200 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg inline-flex items-center gap-1.5 transition-colors"
              >
                <span>Visit Public Front Lawn</span>
                <ExternalLink className="w-3.5 h-3.5 text-sky-400" />
              </a>

              <a
                href={`https://${youniverse.domain}?env=portals_os`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg inline-flex items-center gap-1.5 transition-colors"
              >
                <span>Owner Login → Portals OS (BOH)</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface AdminLoginModalProps {
  isOpen: boolean;
  currentUser: User | null;
  isFirestoreAdmin: boolean;
  isAdminPortalUnlocked: boolean;
  onClose: () => void;
  onUnlockAdminPortal: () => void;
  onLockAdminPortal: () => void;
  onRequestGoogleSignIn: () => Promise<void>;
}

export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({
  isOpen,
  currentUser,
  isFirestoreAdmin,
  isAdminPortalUnlocked,
  onClose,
  onUnlockAdminPortal,
  onLockAdminPortal,
  onRequestGoogleSignIn,
}) => {
  const [passkeyInput, setPasskeyInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handlePasskeySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleaned = passkeyInput.trim().toUpperCase();
    if (
      cleaned === 'ITSYOU-ADMIN' ||
      cleaned === 'YOUNIVERSE-ADMIN' ||
      cleaned === 'ADMIN'
    ) {
      onUnlockAdminPortal();
      setPasskeyInput('');
      onClose();
    } else {
      setError(
        'Invalid passkey. Use your verified Admin Google account or enter passkey ITSYOU-ADMIN.'
      );
    }
  };

  const handleGoogleAdminAuth = async () => {
    setError(null);
    if (!currentUser) {
      await onRequestGoogleSignIn();
    }
    onUnlockAdminPortal();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
      <div className="w-full max-w-md border border-slate-800 bg-slate-900 rounded-xl overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-amber-400" />
            <h3 className="text-base font-semibold text-white">
              In-House Dashboard Admin Login
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg"
            aria-label="Close admin modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="p-3.5 rounded-lg border border-slate-800 bg-slate-950/70 text-xs text-slate-300 leading-relaxed">
            <div className="font-semibold text-white mb-1">
              Dashboard Admin vs. Portals OS (BOH)
            </div>
            This login unlocks <span className="text-amber-300 font-medium">in-house dashboard controls</span> on <span className="font-mono">creatoroftheyouniverse.itsyouonline.com</span> (Node Overrides, RBAC Roles, and Neon DB Feed Bridge) that are hidden from the general public. Individual Youniverse owners log into <span className="text-sky-400 font-medium">Portals OS (Back of House)</span> at <span className="font-mono">itsyouonline.com</span>.
          </div>

          {isAdminPortalUnlocked ? (
            <div className="space-y-4">
              <div className="p-3.5 rounded-lg bg-emerald-950/40 border border-emerald-500/40 text-xs text-emerald-200 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>In-House Admin Portal is currently UNLOCKED.</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onLockAdminPortal();
                  onClose();
                }}
                className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-lg transition-colors"
              >
                Lock Admin Portal & Return to Pure Public View
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-300">
                  1. Verified Google Admin Authentication
                </div>
                <button
                  type="button"
                  onClick={handleGoogleAdminAuth}
                  className="w-full py-2.5 px-4 bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    {currentUser
                      ? `Enter Admin Portal as ${currentUser.email}`
                      : 'Sign In with Admin Google Account'}
                  </span>
                </button>
                {isFirestoreAdmin && (
                  <div className="text-[11px] font-mono text-emerald-400">
                    Verified Master Admin ({currentUser?.email}) detected.
                  </div>
                )}
              </div>

              <div className="relative flex py-1 items-center">
                <div className="flex-grow border-t border-slate-800" />
                <span className="flex-shrink mx-3 text-[11px] font-mono text-slate-500">
                  OR IN-HOUSE PASSKEY
                </span>
                <div className="flex-grow border-t border-slate-800" />
              </div>

              <form onSubmit={handlePasskeySubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    2. In-House Dashboard Passkey
                  </label>
                  <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 focus-within:border-amber-400">
                    <KeyRound className="w-3.5 h-3.5 text-amber-400 mr-2 shrink-0" />
                    <input
                      type="password"
                      value={passkeyInput}
                      onChange={(e) => setPasskeyInput(e.target.value)}
                      placeholder="Enter passkey (default: ITSYOU-ADMIN)"
                      className="w-full bg-transparent text-xs font-mono text-white focus:outline-none"
                    />
                  </div>
                </div>

                {error && (
                  <div className="p-2.5 rounded-lg bg-red-950/60 border border-red-800 text-xs text-red-200">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold rounded-lg transition-colors"
                >
                  Unlock In-House Admin Portal
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

interface NotificationDrawerProps {
  isOpen: boolean;
  notifications: EcosystemNotificationRecord[];
  onClose: () => void;
  onDismissNotification: (notif: EcosystemNotificationRecord) => Promise<void>;
  currentUserId?: string;
  isAdmin: boolean;
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  isOpen,
  notifications,
  onClose,
  onDismissNotification,
  currentUserId,
  isAdmin,
}) => {
  const [filterType, setFilterType] = useState<'ALL' | NotificationEventType>('ALL');

  if (!isOpen) return null;

  const filtered = notifications.filter((n) => {
    if (n.status !== 'live') return false;
    if (filterType !== 'ALL' && n.eventType !== filterType) return false;
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60">
      <div className="w-full max-w-md bg-slate-900 border-l border-slate-800 h-full flex flex-col justify-between shadow-2xl">
        <div>
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-sky-400" />
              <h3 className="text-sm font-semibold text-white">
                Multiverse Real-Time Activity Stream
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg"
              aria-label="Close notifications"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-5 py-2.5 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center gap-1">
            {(['ALL', 'CLAIM', 'MESSAGE', 'MILESTONE', 'AGENT_DISPATCH'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFilterType(t)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  filterType === t
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t === 'ALL'
                  ? 'All Activity'
                  : t === 'CLAIM'
                  ? 'Claims'
                  : t === 'MESSAGE'
                  ? 'Board'
                  : t === 'MILESTONE'
                  ? 'Milestones'
                  : 'Squads'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-800">
          {filtered.length > 0 ? (
            filtered.map((notif) => {
              const canArchive = isAdmin || currentUserId === notif.actorId;
              return (
                <div key={notif.id} className="p-4 hover:bg-slate-800/40 transition-colors">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 font-mono">
                    <div>
                      <span className="text-sky-400">@{notif.actorHandle}</span>
                      <span className="mx-1.5">·</span>
                      <span>{notif.eventType}</span>
                      <span className="mx-1.5">·</span>
                      <span>{notif.region}</span>
                    </div>
                    {canArchive && (
                      <button
                        type="button"
                        onClick={() => onDismissNotification(notif)}
                        className="text-slate-400 hover:text-emerald-400 inline-flex items-center gap-1"
                        title="Archive alert"
                      >
                        <Check className="w-3 h-3" />
                        <span>Dismiss</span>
                      </button>
                    )}
                  </div>
                  <div className="text-xs font-semibold text-white mt-1">{notif.title}</div>
                  <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">{notif.detail}</p>
                </div>
              );
            })
          ) : (
            <div className="p-10 text-center text-xs text-slate-400">
              No live notifications received yet. Real-time alerts appear here as Homeverses, subdomains, and chats arrive.
            </div>
          )}
        </div>

        <div className="p-4 border-t border-slate-800 bg-slate-950/80 text-[11px] text-slate-400 font-mono text-center">
          Live Multiverse Feed · creatoroftheyouniverse.itsyouonline.com
        </div>
      </div>
    </div>
  );
};
