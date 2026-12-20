import React, { useState } from 'react';
import {
  Shield,
  Check,
  X,
  Lock,
  UserCheck,
  KeyRound,
  Plus,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  PlatformRole,
  UserRoleProfileRecord,
  YouniverseRecord,
  formatFirestoreTimestamp,
} from '../types';
import { ROLE_PERMISSIONS_MATRIX } from '../data/ecosystemData';

interface RbacGovernancePanelProps {
  currentUser: User | null;
  currentUserRole: PlatformRole;
  currentUserHandle: string;
  isAdmin: boolean;
  roleProfiles: UserRoleProfileRecord[];
  ownedYouniverses: YouniverseRecord[];
  onAdminAssignRole: (targetProfile: UserRoleProfileRecord, nextRole: PlatformRole) => Promise<void>;
  onElevateToCreator: (ownedHandle: string) => Promise<void>;
  onOpenClaimModal: () => void;
  onRequestSignIn: () => Promise<void>;
}

export const RbacGovernancePanel: React.FC<RbacGovernancePanelProps> = ({
  currentUser,
  currentUserRole,
  currentUserHandle,
  isAdmin,
  roleProfiles,
  ownedYouniverses,
  onAdminAssignRole,
  onElevateToCreator,
  onOpenClaimModal,
  onRequestSignIn,
}) => {
  const [selectedRoleLens, setSelectedRoleLens] = useState<'ALL' | PlatformRole>('ALL');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const handleRoleUpdate = async (
    profile: UserRoleProfileRecord,
    nextRole: PlatformRole
  ) => {
    try {
      setUpdatingId(profile.id);
      setActionMessage(null);
      await onAdminAssignRole(profile, nextRole);
      setActionMessage(`Updated @${profile.primaryHandle} role to ${nextRole} in Firestore.`);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Role update rejected by security rules.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSelfElevate = async (handle: string) => {
    try {
      setUpdatingId('self');
      setActionMessage(null);
      await onElevateToCreator(handle);
      setActionMessage(`Role elevated to Creator via verified ownership of @${handle}.itsyouonline.com.`);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Could not elevate role.');
    } finally {
      setUpdatingId(null);
    }
  };

  const filteredProfiles = roleProfiles.filter((p) =>
    selectedRoleLens === 'ALL' ? true : p.role === selectedRoleLens
  );

  return (
    <div className="space-y-6">
      {/* Top Banner: Active Identity & RBAC Tier Summary */}
      <section className="border border-slate-800 bg-slate-900/60 rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-sky-400" />
              <h2 className="text-base font-semibold text-slate-100">
                Role-Based Access Control (RBAC) & Sovereign Permissions
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl">
              Zero-trust Attribute-Based Access Control enforced simultaneously in the React client and Firestore Security Rules (/user_roles, /youniverses, /chat_messages, /messages).
            </p>
          </div>

          {currentUser ? (
            <div className="p-3.5 rounded-lg border border-slate-800 bg-slate-950/80 text-xs space-y-1">
              <div className="text-slate-400">
                Authenticated Identity:{' '}
                <span className="text-slate-100 font-medium">
                  {currentUser.displayName || currentUser.email}
                </span>
              </div>
              <div className="font-mono">
                <span>Active Platform Role: </span>
                <span
                  className={
                    currentUserRole === 'Admin'
                      ? 'text-amber-400 font-semibold'
                      : currentUserRole === 'Creator'
                      ? 'text-emerald-400 font-semibold'
                      : 'text-sky-400 font-semibold'
                  }
                >
                  {currentUserRole}
                </span>
                <span className="mx-1.5 text-slate-600">·</span>
                <span className="text-slate-300">@{currentUserHandle}</span>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={onRequestSignIn}
              className="px-4 py-2 bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-semibold rounded-lg transition-colors"
            >
              Sign In with Google to Verify Role
            </button>
          )}
        </div>

        {/* Role Progression Cards: User -> Creator -> Admin */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
          <div
            className={`p-4 rounded-xl border ${
              currentUserRole === 'User'
                ? 'border-sky-500/50 bg-slate-950/90'
                : 'border-slate-800 bg-slate-950/50'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-mono text-sky-400">
              <span>TIER 1 ROLE</span>
              {currentUserRole === 'User' && <span>ACTIVE</span>}
            </div>
            <h3 className="text-sm font-semibold text-white mt-1">User (Explorer)</h3>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Default role assigned on verified sign-in. Grants read access to global map telemetry, directory filtering, and real-time chat with the Creator.
            </p>
          </div>

          <div
            className={`p-4 rounded-xl border ${
              currentUserRole === 'Creator'
                ? 'border-emerald-500/50 bg-slate-950/90'
                : 'border-slate-800 bg-slate-950/50'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-mono text-emerald-400">
              <span>TIER 2 ROLE</span>
              {currentUserRole === 'Creator' && <span>ACTIVE</span>}
            </div>
            <h3 className="text-sm font-semibold text-white mt-1">
              Creator (Sovereign Realm Owner)
            </h3>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Granted upon claiming a @handle.itsyouonline.com territory. Unlocks Portals OS Owner Environment mutations (Weaver applets, Books OS commits, Oracle runs).
            </p>
            {currentUser && currentUserRole === 'User' && (
              <div className="mt-3 pt-3 border-t border-slate-800">
                {ownedYouniverses.length > 0 ? (
                  <button
                    type="button"
                    disabled={updatingId === 'self'}
                    onClick={() => handleSelfElevate(ownedYouniverses[0].handle)}
                    className="w-full py-1.5 px-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold rounded-md transition-colors"
                  >
                    {updatingId === 'self'
                      ? 'Verifying Ownership...'
                      : `Activate Creator Role (@${ownedYouniverses[0].handle})`}
                  </button>
                ) : (
                  <a
                    href="https://itsyouonline.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-1.5 px-3 bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium rounded-md transition-colors inline-flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Claim @Handle on itsyouonline.com</span>
                  </a>
                )}
              </div>
            )}
          </div>

          <div
            className={`p-4 rounded-xl border ${
              currentUserRole === 'Admin'
                ? 'border-amber-500/50 bg-slate-950/90'
                : 'border-slate-800 bg-slate-950/50'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-mono text-amber-400">
              <span>TIER 3 ROLE</span>
              {currentUserRole === 'Admin' && <span>ACTIVE</span>}
            </div>
            <h3 className="text-sm font-semibold text-white mt-1">
              Admin (Creator of the Youniverse)
            </h3>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Platform steward role (itsyouonlinedotcom@gmail.com & verified /admins). Full authority over official Creator replies, SYSTEM nodes, and RBAC assignments.
            </p>
          </div>
        </div>

        {actionMessage && (
          <div className="mt-4 p-3 rounded-lg bg-slate-950 border border-sky-500/40 text-xs font-mono text-sky-300">
            {actionMessage}
          </div>
        )}
      </section>

      {/* Permission Matrix Table */}
      <section className="border border-slate-800 bg-slate-900/60 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800">
          <h3 className="text-base font-semibold text-slate-100">
            Platform Permission & Feature Utilization Matrix
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Explicit mapping of Data Access, Feature Utilization, and Platform Governance rules across User, Creator, and Admin roles
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/50 text-[11px] font-medium text-slate-400">
                <th className="py-3 px-4">Capability & Security Boundary</th>
                <th className="py-3 px-4">Scope</th>
                <th className="py-3 px-4 text-center">User</th>
                <th className="py-3 px-4 text-center">Creator</th>
                <th className="py-3 px-4 text-center">Admin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs">
              {ROLE_PERMISSIONS_MATRIX.map((row) => (
                <tr key={row.id} className="hover:bg-slate-800/30">
                  <td className="py-3.5 px-4">
                    <div className="font-medium text-slate-100">{row.capability}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{row.description}</div>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-[11px] text-slate-300 whitespace-nowrap">
                    {row.scope}
                  </td>
                  {(['User', 'Creator', 'Admin'] as PlatformRole[]).map((r) => (
                    <td key={r} className="py-3.5 px-4 text-center">
                      {row.roles[r] ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-mono text-[11px]">
                          <Check className="w-3.5 h-3.5" />
                          <span>Allowed</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-500 font-mono text-[11px]">
                          <X className="w-3.5 h-3.5" />
                          <span>Restricted</span>
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Live RBAC Directory (/user_roles) */}
      <section className="border border-slate-800 bg-slate-900/60 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              Registered Ecosystem Role Directory (/user_roles)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {isAdmin
                ? 'Admin Mode Active: You can promote or modify user roles directly in Firestore.'
                : 'Read-only directory view. Only Admin accounts can arbitrarily reassign roles.'}
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
            {(['ALL', 'Admin', 'Creator', 'User'] as const).map((roleOpt) => (
              <button
                key={roleOpt}
                type="button"
                onClick={() => setSelectedRoleLens(roleOpt)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedRoleLens === roleOpt
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {roleOpt === 'ALL' ? 'All Roles' : roleOpt}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/50 text-[11px] font-medium text-slate-400">
                <th className="py-3 px-4">Operator & Primary @Handle</th>
                <th className="py-3 px-4">Assigned Role</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Last Updated</th>
                <th className="py-3 px-4 text-right">Governance Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs">
              {filteredProfiles.map((prof) => (
                <tr key={prof.id} className="hover:bg-slate-800/30">
                  <td className="py-3 px-4">
                    <div className="font-medium text-white">{prof.displayName}</div>
                    <div className="text-[11px] font-mono text-sky-400">
                      @{prof.primaryHandle}.itsyouonline.com
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono">
                    <span
                      className={
                        prof.role === 'Admin'
                          ? 'text-amber-400 font-semibold'
                          : prof.role === 'Creator'
                          ? 'text-emerald-400 font-semibold'
                          : 'text-slate-300'
                      }
                    >
                      {prof.role}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-300">{prof.status}</td>
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-400">
                    {formatFirestoreTimestamp(prof.updatedAt, true)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {isAdmin ? (
                      <div className="inline-flex items-center gap-1">
                        {(['User', 'Creator', 'Admin'] as PlatformRole[]).map((targetRole) => (
                          <button
                            key={targetRole}
                            type="button"
                            disabled={prof.role === targetRole || updatingId === prof.id}
                            onClick={() => handleRoleUpdate(prof, targetRole)}
                            className={`px-2 py-1 text-[11px] font-mono rounded transition-colors ${
                              prof.role === targetRole
                                ? 'bg-slate-800 text-slate-500 cursor-default'
                                : 'bg-slate-950 hover:bg-sky-500 hover:text-slate-950 text-slate-300 border border-slate-800'
                            }`}
                          >
                            Set {targetRole}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span className="text-[11px] font-mono text-slate-500">
                        Verified by Firestore Rules
                      </span>
                    )}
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
