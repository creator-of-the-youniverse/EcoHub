import React, { useState, useMemo } from 'react';
import {
  Search,
  Plus,
  ArrowUpDown,
  Compass,
  RotateCcw,
  ExternalLink,
  Home,
  GitBranch,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import {
  YouniverseRecord,
  YouniverseKind,
  YouniverseTier,
  MacroRegion,
} from '../types';
import { MONETIZATION_STAGES, NEXUS_SQUADS } from '../data/ecosystemData';

interface YouniverseDirectoryProps {
  youniverses: YouniverseRecord[];
  initialStageFilter?: string;
  onInspectYouniverse: (youniverse: YouniverseRecord) => void;
  onOpenClaimModal: () => void;
}

type SortField = 'activeUsers' | 'weaverWidgetsCount' | 'booksShelfCount' | 'oracleSessionsCount' | 'handle';
type HierarchyFilter = 'ALL' | 'HOMEVERSE' | 'SATELLITE';

export const YouniverseDirectory: React.FC<YouniverseDirectoryProps> = ({
  youniverses,
  initialStageFilter = 'ALL',
  onInspectYouniverse,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'ALL' | YouniverseKind>('ALL');
  const [tierFilter, setTierFilter] = useState<'ALL' | YouniverseTier>('ALL');
  const [hierarchyFilter, setHierarchyFilter] = useState<HierarchyFilter>('ALL');
  const [groupByHomeverse, setGroupByHomeverse] = useState<boolean>(true);
  const [collapsedHubs, setCollapsedHubs] = useState<Set<string>>(new Set());
  const [stageFilter, setStageFilter] = useState<string>(initialStageFilter);
  const [regionFilter, setRegionFilter] = useState<'ALL' | MacroRegion>('ALL');
  const [squadFilter, setSquadFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<SortField>('activeUsers');

  React.useEffect(() => {
    if (initialStageFilter) {
      setStageFilter(initialStageFilter);
    }
  }, [initialStageFilter]);

  const activeAll = useMemo(
    () => youniverses.filter((y) => y.status === 'active'),
    [youniverses]
  );

  // Full lookup of purchased satellites per Homeverse handle
  const satellitesByHomeverse = useMemo(() => {
    const map = new Map<string, YouniverseRecord[]>();
    for (const node of activeAll) {
      if (!node.isHomeverse && node.parentHomeverseHandle) {
        const list = map.get(node.parentHomeverseHandle) || [];
        list.push(node);
        map.set(node.parentHomeverseHandle, list);
      }
    }
    return map;
  }, [activeAll]);

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeAll
      .filter((item) => {
        if (kindFilter !== 'ALL' && item.kind !== kindFilter) return false;
        if (tierFilter !== 'ALL' && item.tier !== tierFilter) return false;
        if (hierarchyFilter === 'HOMEVERSE' && !item.isHomeverse) return false;
        if (
          hierarchyFilter === 'SATELLITE' &&
          (item.isHomeverse || !item.parentHomeverseHandle)
        ) {
          return false;
        }
        if (stageFilter !== 'ALL' && item.monetizationStage !== stageFilter) return false;
        if (regionFilter !== 'ALL' && item.region !== regionFilter) return false;
        if (squadFilter !== 'ALL' && item.squad !== squadFilter) return false;
        if (!q) return true;
        return (
          item.handle.toLowerCase().includes(q) ||
          item.displayName.toLowerCase().includes(q) ||
          item.domain.toLowerCase().includes(q) ||
          item.city.toLowerCase().includes(q) ||
          item.bio.toLowerCase().includes(q) ||
          item.ownerName.toLowerCase().includes(q) ||
          item.parentHomeverseHandle.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'handle') return a.handle.localeCompare(b.handle);
        return (b[sortBy] as number) - (a[sortBy] as number);
      });
  }, [
    activeAll,
    searchQuery,
    kindFilter,
    tierFilter,
    hierarchyFilter,
    stageFilter,
    regionFilter,
    squadFilter,
    sortBy,
  ]);

  // Grouped rows: Homeverse hubs followed immediately by their nested purchased satellite subdomains
  const groupedDisplayRows = useMemo(() => {
    if (!groupByHomeverse || hierarchyFilter === 'SATELLITE') {
      return filteredAndSorted.map((item) => ({
        item,
        isNestedSatellite: false,
        satellitesCount: satellitesByHomeverse.get(item.handle)?.length || 0,
      }));
    }

    const filteredIds = new Set(filteredAndSorted.map((y) => y.id));
    const renderedIds = new Set<string>();
    const rows: { item: YouniverseRecord; isNestedSatellite: boolean; satellitesCount: number }[] = [];

    // 1. Render Homeverse hubs first with their nested purchased subdomains directly beneath
    for (const item of filteredAndSorted) {
      if (item.isHomeverse) {
        const linkedSats = (satellitesByHomeverse.get(item.handle) || []).filter((s) =>
          filteredIds.has(s.id)
        );
        rows.push({
          item,
          isNestedSatellite: false,
          satellitesCount: satellitesByHomeverse.get(item.handle)?.length || 0,
        });
        renderedIds.add(item.id);

        if (!collapsedHubs.has(item.handle)) {
          for (const sat of linkedSats) {
            rows.push({
              item: sat,
              isNestedSatellite: true,
              satellitesCount: 0,
            });
            renderedIds.add(sat.id);
          }
        } else {
          for (const sat of linkedSats) {
            renderedIds.add(sat.id);
          }
        }
      }
    }

    // 2. Render any remaining non-Homeverse nodes (standalone system/agent nodes or satellites whose parent wasn't matched by filter)
    for (const item of filteredAndSorted) {
      if (!renderedIds.has(item.id)) {
        rows.push({
          item,
          isNestedSatellite: false,
          satellitesCount: 0,
        });
      }
    }

    return rows;
  }, [
    groupByHomeverse,
    hierarchyFilter,
    filteredAndSorted,
    satellitesByHomeverse,
    collapsedHubs,
  ]);

  const toggleHubCollapse = (handle: string) => {
    setCollapsedHubs((prev) => {
      const next = new Set(prev);
      if (next.has(handle)) {
        next.delete(handle);
      } else {
        next.add(handle);
      }
      return next;
    });
  };

  const resetFilters = () => {
    setSearchQuery('');
    setKindFilter('ALL');
    setTierFilter('ALL');
    setHierarchyFilter('ALL');
    setStageFilter('ALL');
    setRegionFilter('ALL');
    setSquadFilter('ALL');
    setSortBy('activeUsers');
  };

  const getStageShort = (stageId: string) =>
    MONETIZATION_STAGES.find((s) => s.id === stageId)?.shortLabel || stageId;

  return (
    <section className="border border-slate-800 bg-slate-900/60 rounded-xl overflow-hidden">
      {/* Header Bar */}
      <div className="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-100 tracking-tight">
            Active *.itsyouonline.com Subdomain Directory & Homeverse Registry
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Every person gets one free initial Homeverse hub — all additional purchased subdomain Youniverses are tracked directly inside their Homeverse
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setGroupByHomeverse((v) => !v)}
            className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              groupByHomeverse
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                : 'bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-800'
            }`}
          >
            <Home className="w-3.5 h-3.5" />
            <span>{groupByHomeverse ? 'Grouped by Homeverse' : 'Flat Subdomain List'}</span>
          </button>

          <button
            type="button"
            onClick={resetFilters}
            className="px-3 py-2 text-xs font-medium text-slate-300 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          <a
            href="https://itsyouonline.com"
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Claim @Youniverse</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {/* Advanced Filtering & Categorization Bar */}
      <div className="p-4 bg-slate-950/60 border-b border-slate-800 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Search Input */}
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search @handle, Homeverse, subdomain, owner, or city..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
            />
          </div>

          {/* Hierarchy Segmented Control */}
          <div className="md:col-span-4 flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg">
            {(
              [
                { id: 'ALL', label: 'All Subdomains' },
                { id: 'HOMEVERSE', label: 'Homeverses (Free)' },
                { id: 'SATELLITE', label: 'Purchased Satellites' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setHierarchyFilter(opt.id)}
                className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  hierarchyFilter === opt.id
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Kind & Tier Controls */}
          <div className="md:col-span-2 flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg">
            {(['ALL', 'PERSON', 'AGENT', 'SYSTEM'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => setKindFilter(kind)}
                className={`flex-1 py-1.5 px-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  kindFilter === kind
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {kind === 'ALL' ? 'All' : kind === 'PERSON' ? 'Per' : kind === 'AGENT' ? 'Agt' : 'Sys'}
              </button>
            ))}
          </div>

          <div className="md:col-span-2 flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg">
            {(['ALL', 'FREE', 'PAID', 'ENTERPRISE'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setTierFilter(tier)}
                className={`flex-1 py-1.5 px-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  tierFilter === tier
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tier === 'ALL' ? 'All' : tier === 'ENTERPRISE' ? 'ENT' : tier}
              </button>
            ))}
          </div>
        </div>

        {/* Secondary Dropdown Row: Stage, Squad, Region, Sort */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            aria-label="Filter by Monetization Stage"
            className="px-3 py-2 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-sky-500"
          >
            <option value="ALL">All Monetization Stages ($0 → Exit)</option>
            {MONETIZATION_STAGES.map((st) => (
              <option key={st.id} value={st.id}>
                {st.label} ({st.target})
              </option>
            ))}
          </select>

          <select
            value={squadFilter}
            onChange={(e) => setSquadFilter(e.target.value)}
            aria-label="Filter by Nexus PPSA Squad"
            className="px-3 py-2 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-sky-500"
          >
            <option value="ALL">All 10 Nexus PPSA Squads</option>
            {NEXUS_SQUADS.map((sq) => (
              <option key={sq} value={sq}>
                Squad {sq}
              </option>
            ))}
          </select>

          <select
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value as 'ALL' | MacroRegion)}
            aria-label="Filter by Geographic Region"
            className="px-3 py-2 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-sky-500"
          >
            <option value="ALL">All Geographic Regions</option>
            <option value="North America">North America</option>
            <option value="Europe">Europe</option>
            <option value="Asia-Pacific">Asia-Pacific</option>
            <option value="Latin America">Latin America</option>
            <option value="Middle East & Africa">Middle East & Africa</option>
          </select>

          <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-lg px-3 py-2">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortField)}
              aria-label="Sort Youniverses"
              className="w-full text-xs bg-transparent text-slate-200 focus:outline-none"
            >
              <option value="activeUsers" className="bg-slate-900">
                Sort: Active Users (High → Low)
              </option>
              <option value="weaverWidgetsCount" className="bg-slate-900">
                Sort: Weaver Applets Count
              </option>
              <option value="booksShelfCount" className="bg-slate-900">
                Sort: Books OS Longitudinal Depth
              </option>
              <option value="oracleSessionsCount" className="bg-slate-900">
                Sort: Oracle Diagnostic Sessions
              </option>
              <option value="handle" className="bg-slate-900">
                Sort: Handle (@a → @z)
              </option>
            </select>
          </div>
        </div>
      </div>

      {/* High-Density Data Table */}
      {groupedDisplayRows.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/40 text-[11px] font-medium text-slate-400">
                <th className="py-3 px-4">Sovereign Subdomain & Homeverse Link</th>
                <th className="py-3 px-4">Role & Classification</th>
                <th className="py-3 px-4">Location</th>
                <th className="py-3 px-4 text-right">Active Users</th>
                <th className="py-3 px-4 text-right">Weaver Applets</th>
                <th className="py-3 px-4 text-right">Books OS</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs">
              {groupedDisplayRows.map(({ item, isNestedSatellite, satellitesCount }) => {
                const isCollapsed = collapsedHubs.has(item.handle);
                return (
                  <tr
                    key={item.id}
                    onClick={() => onInspectYouniverse(item)}
                    className={`transition-colors cursor-pointer ${
                      isNestedSatellite
                        ? 'bg-slate-950/50 hover:bg-slate-800/40'
                        : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <td className={`py-3 px-4 align-top ${isNestedSatellite ? 'pl-10' : ''}`}>
                      <div className="flex items-start gap-2">
                        {item.isHomeverse && satellitesCount > 0 && groupByHomeverse && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleHubCollapse(item.handle);
                            }}
                            className="mt-0.5 text-slate-400 hover:text-white"
                            aria-label={isCollapsed ? 'Expand satellites' : 'Collapse satellites'}
                          >
                            {isCollapsed ? (
                              <ChevronRight className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                        {isNestedSatellite && (
                          <GitBranch className="w-3.5 h-3.5 text-sky-400 mt-0.5 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-white">
                            @{item.handle}
                            <span className="mx-1.5 text-slate-600 font-normal">·</span>
                            <span className="font-normal text-slate-300">{item.displayName}</span>
                          </div>
                          <div className="font-mono text-[11px] text-sky-400 mt-0.5">
                            {item.domain}
                          </div>
                          <p className="text-slate-400 text-[11px] mt-1 line-clamp-1 max-w-md">
                            {item.bio}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="font-medium">
                        {item.isHomeverse ? (
                          <span className="text-emerald-400">
                            Homeverse Hub · {satellitesCount} tracked{' '}
                            {satellitesCount === 1 ? 'satellite' : 'satellites'}
                          </span>
                        ) : item.parentHomeverseHandle ? (
                          <span className="text-sky-300">
                            Purchased Sub-Youniverse → @{item.parentHomeverseHandle}
                          </span>
                        ) : (
                          <span className="text-slate-200">{item.kind}</span>
                        )}
                        <span className="mx-1.5 text-slate-600">·</span>
                        <span className="text-slate-300">{item.tier}</span>
                        <span className="mx-1.5 text-slate-600">·</span>
                        <span className="text-amber-400">{getStageShort(item.monetizationStage)}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Squad {item.squad} · Owner: {item.ownerName}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="text-slate-200">{item.city}</div>
                      <div className="text-[11px] text-slate-400">{item.region}</div>
                    </td>
                    <td className="py-3 px-4 align-top text-right font-mono tabular-nums font-semibold text-emerald-400">
                      {item.activeUsers.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 align-top text-right font-mono tabular-nums text-slate-200">
                      {item.weaverWidgetsCount.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 align-top text-right font-mono tabular-nums text-slate-300">
                      {item.booksShelfCount} / 420
                    </td>
                    <td className="py-3 px-4 align-top text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onInspectYouniverse(item);
                        }}
                        className="px-2.5 py-1 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-md transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <Compass className="w-3 h-3 text-sky-400" />
                        <span>Inspect</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-12 text-center">
          <p className="text-sm font-medium text-slate-200">
            {activeAll.length === 0
              ? 'No live *.itsyouonline.com subdomains synced yet'
              : 'No sovereign Youniverses match your current filter criteria'}
          </p>
          <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
            {activeAll.length === 0
              ? 'All mock entries have been cleared. Claim your free initial Homeverse at itsyouonline.com or push live Neon DB subdomain feeds via the Integration Bridge.'
              : 'Try clearing your search query or adjusting the Homeverse / region filters.'}
          </p>
          <div className="mt-4 flex items-center justify-center gap-3">
            {activeAll.length > 0 && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-3.5 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
              >
                Reset All Filters
              </button>
            )}
            <a
              href="https://itsyouonline.com"
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg transition-colors inline-flex items-center gap-1.5"
            >
              <span>Claim Free Homeverse on itsyouonline.com</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      )}
    </section>
  );
};
