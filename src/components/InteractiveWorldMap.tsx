import React, { useState, useMemo, useEffect } from 'react';
import {
  Globe,
  List,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Compass,
  ArrowUpRight,
  Plus,
  X,
  MessageSquare,
  Calendar,
  User as UserIcon,
  ExternalLink,
  Home,
  GitBranch,
} from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import {
  YouniverseRecord,
  MacroRegion,
  formatFirestoreTimestamp,
} from '../types';
import { MONETIZATION_STAGES } from '../data/ecosystemData';

interface InteractiveWorldMapProps {
  youniverses: YouniverseRecord[];
  selectedRegion: MacroRegion | 'ALL';
  isAuthenticated: boolean;
  onSelectRegion: (region: MacroRegion | 'ALL') => void;
  onInspectYouniverse: (youniverse: YouniverseRecord) => void;
  onOpenClaimModal: (prefillRegion?: MacroRegion) => void;
  onChatWithOwner?: (ownerHandle: string) => void;
}

const REGIONS: (MacroRegion | 'ALL')[] = [
  'ALL',
  'North America',
  'Europe',
  'Asia-Pacific',
  'Latin America',
  'Middle East & Africa',
];

type HierarchyLens = 'ALL' | 'HOMEVERSE' | 'SATELLITE';

// Project lat (-90..90) and lng (-180..180) onto 960x460 equirectangular SVG canvas
function projectCoords(lat: number, lng: number): { x: number; y: number } {
  const x = ((lng + 180) / 360) * 960;
  const y = ((90 - lat) / 180) * 460;
  return {
    x: Math.max(24, Math.min(936, x)),
    y: Math.max(24, Math.min(436, y)),
  };
}

export const InteractiveWorldMap: React.FC<InteractiveWorldMapProps> = ({
  youniverses,
  selectedRegion,
  isAuthenticated,
  onSelectRegion,
  onInspectYouniverse,
  onChatWithOwner,
}) => {
  const [viewMode, setViewMode] = useState<'globe' | 'list'>('globe');
  const [zoom, setZoom] = useState<number>(1);
  const [clickedNodeId, setClickedNodeId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [liveClickedDoc, setLiveClickedDoc] = useState<YouniverseRecord | null>(null);
  const [activeKindFilter, setActiveKindFilter] = useState<'ALL' | 'PERSON' | 'AGENT' | 'SYSTEM'>('ALL');
  const [hierarchyLens, setHierarchyLens] = useState<HierarchyLens>('ALL');

  const activeAllNodes = useMemo(
    () => youniverses.filter((y) => y.status === 'active'),
    [youniverses]
  );

  // Map Homeverse handle -> array of linked purchased satellite subdomains
  const satellitesByHomeverse = useMemo(() => {
    const map = new Map<string, YouniverseRecord[]>();
    for (const node of activeAllNodes) {
      if (!node.isHomeverse && node.parentHomeverseHandle) {
        const list = map.get(node.parentHomeverseHandle) || [];
        list.push(node);
        map.set(node.parentHomeverseHandle, list);
      }
    }
    return map;
  }, [activeAllNodes]);

  const nodesByHandle = useMemo(() => {
    const map = new Map<string, YouniverseRecord>();
    for (const node of activeAllNodes) {
      map.set(node.handle, node);
    }
    return map;
  }, [activeAllNodes]);

  const filteredNodes = useMemo(() => {
    return activeAllNodes.filter((item) => {
      const matchesRegion = selectedRegion === 'ALL' || item.region === selectedRegion;
      const matchesKind = activeKindFilter === 'ALL' || item.kind === activeKindFilter;
      const matchesHierarchy =
        hierarchyLens === 'ALL' ||
        (hierarchyLens === 'HOMEVERSE' && item.isHomeverse) ||
        (hierarchyLens === 'SATELLITE' && !item.isHomeverse && Boolean(item.parentHomeverseHandle));
      return matchesRegion && matchesKind && matchesHierarchy;
    });
  }, [activeAllNodes, selectedRegion, activeKindFilter, hierarchyLens]);

  const baseSelectedNode = useMemo(() => {
    const targetId = clickedNodeId || hoveredNodeId;
    if (!targetId) return filteredNodes[0] || null;
    return filteredNodes.find((n) => n.id === targetId) || filteredNodes[0] || null;
  }, [filteredNodes, clickedNodeId, hoveredNodeId]);

  // Real-time document listener on the clicked map node so its Name, Owner, and Creation Date stream live from Firestore
  useEffect(() => {
    if (!clickedNodeId || !isAuthenticated) {
      setLiveClickedDoc(null);
      return;
    }

    const target = activeAllNodes.find((y) => y.id === clickedNodeId);
    if (!target) {
      setLiveClickedDoc(null);
      return;
    }

    const firestoreDocId = target.id.startsWith('ynv_') ? target.id : `ynv_${target.handle}`;

    const unsub = onSnapshot(
      doc(db, 'youniverses', firestoreDocId),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Omit<YouniverseRecord, 'id'>;
          setLiveClickedDoc({
            id: snap.id,
            ...data,
            isHomeverse: typeof data.isHomeverse === 'boolean' ? data.isHomeverse : target.isHomeverse,
            parentHomeverseHandle:
              typeof data.parentHomeverseHandle === 'string'
                ? data.parentHomeverseHandle
                : target.parentHomeverseHandle,
          });
        } else {
          setLiveClickedDoc(target);
        }
      },
      () => {
        setLiveClickedDoc(target);
      }
    );

    return () => unsub();
  }, [clickedNodeId, isAuthenticated, activeAllNodes]);

  const focusedNode: YouniverseRecord | null = useMemo(() => {
    if (clickedNodeId && liveClickedDoc && liveClickedDoc.handle === baseSelectedNode?.handle) {
      return liveClickedDoc;
    }
    return baseSelectedNode;
  }, [clickedNodeId, liveClickedDoc, baseSelectedNode]);

  const clickedPopupNode: YouniverseRecord | null = useMemo(() => {
    if (!clickedNodeId) return null;
    if (liveClickedDoc) return liveClickedDoc;
    return filteredNodes.find((n) => n.id === clickedNodeId) || null;
  }, [clickedNodeId, liveClickedDoc, filteredNodes]);

  const regionalStats = useMemo(() => {
    const macroRegions: MacroRegion[] = [
      'North America',
      'Europe',
      'Asia-Pacific',
      'Latin America',
      'Middle East & Africa',
    ];
    const totalClaims = activeAllNodes.length;
    return macroRegions.map((reg) => {
      const items = activeAllNodes.filter((y) => y.region === reg);
      const hubs = items.filter((y) => y.isHomeverse).length;
      const sats = items.filter((y) => !y.isHomeverse && Boolean(y.parentHomeverseHandle)).length;
      const activeUsers = items.reduce((acc, cur) => acc + cur.activeUsers, 0);
      const share = totalClaims > 0 ? Math.round((items.length / totalClaims) * 100) : 0;
      return {
        region: reg,
        count: items.length,
        hubs,
        sats,
        activeUsers,
        share,
      };
    });
  }, [activeAllNodes]);

  const stageLabel = (stageId: string) => {
    return MONETIZATION_STAGES.find((s) => s.id === stageId)?.shortLabel || stageId;
  };

  // Hub-and-spoke link lines between every visible purchased satellite Youniverse and its owner's Homeverse hub
  const homeverseLinks = useMemo(() => {
    const links: { id: string; x1: number; y1: number; x2: number; y2: number; active: boolean }[] = [];
    for (const sat of filteredNodes) {
      if (!sat.isHomeverse && sat.parentHomeverseHandle) {
        const parentHub = nodesByHandle.get(sat.parentHomeverseHandle);
        if (parentHub) {
          const p1 = projectCoords(parentHub.lat, parentHub.lng);
          const p2 = projectCoords(sat.lat, sat.lng);
          const isHighlighted =
            focusedNode?.handle === parentHub.handle ||
            focusedNode?.handle === sat.handle ||
            clickedPopupNode?.handle === parentHub.handle ||
            clickedPopupNode?.handle === sat.handle;
          links.push({
            id: `link-${parentHub.handle}-${sat.handle}`,
            x1: p1.x,
            y1: p1.y,
            x2: p2.x,
            y2: p2.y,
            active: isHighlighted,
          });
        }
      }
    }
    return links;
  }, [filteredNodes, nodesByHandle, focusedNode, clickedPopupNode]);

  const focusByHandle = (handle: string) => {
    const target = nodesByHandle.get(handle);
    if (target) {
      setClickedNodeId(target.id);
    }
  };

  const focusedSatellites = focusedNode
    ? satellitesByHomeverse.get(focusedNode.handle) || []
    : [];
  const popupSatellites = clickedPopupNode
    ? satellitesByHomeverse.get(clickedPopupNode.handle) || []
    : [];

  return (
    <section className="border border-slate-800 bg-slate-900/60 rounded-xl overflow-hidden">
      {/* Section Header */}
      <div className="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-100 tracking-tight">
            Global Sovereign Topology & Homeverse Tracking Map
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Tracks every live *.itsyouonline.com subdomain — linking each person&apos;s purchased Youniverses directly to their free Homeverse hub
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Globe vs List View Toggle Control */}
          <div
            role="group"
            aria-label="Map Content View Mode"
            className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg"
          >
            <button
              type="button"
              onClick={() => setViewMode('globe')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                viewMode === 'globe'
                  ? 'bg-sky-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Globe</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                viewMode === 'list'
                  ? 'bg-sky-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>List</span>
            </button>
          </div>

          {/* Homeverse vs Satellite Hierarchy Filter */}
          <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
            {(
              [
                { id: 'ALL', label: 'All Realms' },
                { id: 'HOMEVERSE', label: 'Homeverses' },
                { id: 'SATELLITE', label: 'Purchased Subdomains' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setHierarchyLens(opt.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  hierarchyLens === opt.id
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Kind Filter Segmented Control */}
          <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
            {(['ALL', 'PERSON', 'AGENT', 'SYSTEM'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => setActiveKindFilter(kind)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeKindFilter === kind
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {kind === 'ALL'
                  ? 'All Kinds'
                  : kind === 'PERSON'
                  ? 'Person'
                  : kind === 'AGENT'
                  ? 'Agent'
                  : 'System'}
              </button>
            ))}
          </div>

          {/* Map Zoom Controls */}
          {viewMode === 'globe' && (
            <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.2).toFixed(1))))}
                className="p-1.5 text-slate-400 hover:text-slate-100 transition-colors"
                title="Zoom In"
                aria-label="Zoom In"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.2).toFixed(1))))}
                className="p-1.5 text-slate-400 hover:text-slate-100 transition-colors"
                title="Zoom Out"
                aria-label="Zoom Out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setClickedNodeId(null);
                  onSelectRegion('ALL');
                  setActiveKindFilter('ALL');
                  setHierarchyLens('ALL');
                }}
                className="p-1.5 text-slate-400 hover:text-slate-100 transition-colors"
                title="Reset Map Viewport"
                aria-label="Reset Map Viewport"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Macro-Region Selector Bar */}
      <div className="px-6 py-3 bg-slate-950/60 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {REGIONS.map((region) => {
            const count =
              region === 'ALL'
                ? activeAllNodes.length
                : activeAllNodes.filter((y) => y.region === region).length;
            return (
              <button
                key={region}
                type="button"
                onClick={() => onSelectRegion(region)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  selectedRegion === region
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                }`}
              >
                {region === 'ALL' ? 'All Regions' : region} ({count})
              </button>
            );
          })}
        </div>

        <div className="text-xs text-slate-400 font-mono tabular-nums">
          <span>View: {viewMode === 'globe' ? 'Globe Projection' : 'Geographic List'}</span>
          <span className="mx-2 text-slate-600">·</span>
          <span>Showing {filteredNodes.length} live subdomains</span>
          {viewMode === 'globe' && (
            <>
              <span className="mx-2 text-slate-600">·</span>
              <span>Zoom {Math.round(zoom * 100)}%</span>
            </>
          )}
        </div>
      </div>

      {/* Main Split: Interactive Map / List Viewport (Left 8 cols) + Live Node Telemetry & Regional Matrix (Right 4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-8 relative bg-[#070b12] border-b lg:border-b-0 lg:border-r border-slate-800 overflow-hidden flex flex-col justify-between min-h-[440px]">
          {viewMode === 'globe' ? (
            <div className="relative w-full overflow-hidden flex-1 flex items-center justify-center p-3">
              <svg
                viewBox="0 0 960 460"
                className="w-full h-auto max-h-[430px] select-none transition-transform duration-200"
                style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
                role="img"
                aria-label="Interactive geographic map of live itsyouonline.com Homeverses and purchased subdomain Youniverses"
              >
                <defs>
                  <radialGradient id="nodeGlowSky" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.45" />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                  </radialGradient>
                  <radialGradient id="nodeGlowAmber" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.5" />
                    <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
                  </radialGradient>
                  <radialGradient id="nodeGlowEmerald" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.55" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Lat/Lng Graticule Grid */}
                {[76, 153, 230, 306, 383].map((yLine) => (
                  <line
                    key={`lat-${yLine}`}
                    x1="0"
                    y1={yLine}
                    x2="960"
                    y2={yLine}
                    stroke="#1e293b"
                    strokeWidth="0.75"
                    strokeDasharray={yLine === 230 ? 'none' : '3 3'}
                  />
                ))}
                {[160, 320, 480, 640, 800].map((xLine) => (
                  <line
                    key={`lng-${xLine}`}
                    x1={xLine}
                    y1="0"
                    x2={xLine}
                    y2="460"
                    stroke="#1e293b"
                    strokeWidth="0.75"
                    strokeDasharray={xLine === 480 ? 'none' : '3 3'}
                  />
                ))}

                {/* Stylized Continental Landmass Polygons */}
                <g fill="#0f172a" stroke="#1e293b" strokeWidth="1.2">
                  <path d="M 75,65 L 210,55 L 285,105 L 250,175 L 205,215 L 155,195 L 110,145 Z" />
                  <path d="M 215,230 L 295,250 L 335,310 L 295,410 L 250,415 L 230,315 Z" />
                  <path d="M 435,68 L 545,60 L 575,115 L 530,155 L 445,150 L 425,110 Z" />
                  <path d="M 445,170 L 585,168 L 620,235 L 575,375 L 505,380 L 450,265 Z" />
                  <path d="M 565,65 L 835,70 L 875,165 L 805,255 L 690,260 L 605,190 Z" />
                  <path d="M 745,305 L 865,300 L 880,380 L 765,390 Z" />
                </g>

                {/* Homeverse Hub -> Purchased Satellite Subdomain Orbital Links */}
                {homeverseLinks.map((lnk) => (
                  <line
                    key={lnk.id}
                    x1={lnk.x1}
                    y1={lnk.y1}
                    x2={lnk.x2}
                    y2={lnk.y2}
                    stroke={lnk.active ? '#34d399' : '#38bdf8'}
                    strokeOpacity={lnk.active ? '0.85' : '0.35'}
                    strokeWidth={lnk.active ? '1.8' : '1.1'}
                    strokeDasharray="4 3"
                  />
                ))}

                {/* Plotted Live Sovereign Youniverse Nodes */}
                {filteredNodes.map((node) => {
                  const { x, y } = projectCoords(node.lat, node.lng);
                  const isSelected = focusedNode?.id === node.id || clickedPopupNode?.id === node.id;
                  const linkedCount = satellitesByHomeverse.get(node.handle)?.length || 0;
                  const baseRadius = node.isHomeverse ? 6.5 : 4.5;
                  const radius = Math.min(
                    9.5,
                    Math.max(baseRadius, baseRadius + Math.log10(Math.max(1, node.activeUsers)) * 1.1)
                  );
                  const color = node.isHomeverse
                    ? '#10b981'
                    : node.kind === 'SYSTEM'
                    ? '#f59e0b'
                    : '#38bdf8';
                  const glowId = node.isHomeverse
                    ? 'url(#nodeGlowEmerald)'
                    : node.kind === 'SYSTEM'
                    ? 'url(#nodeGlowAmber)'
                    : 'url(#nodeGlowSky)';

                  return (
                    <g
                      key={node.id}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredNodeId(node.id)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setClickedNodeId(node.id);
                      }}
                    >
                      <circle cx={x} cy={y} r={isSelected ? radius * 3.6 : radius * 2.3} fill={glowId} />
                      {/* Distinct outer hub halo for Homeverse primary tracking nodes */}
                      {node.isHomeverse && (
                        <circle
                          cx={x}
                          cy={y}
                          r={radius + 3.5}
                          fill="none"
                          stroke="#10b981"
                          strokeOpacity={isSelected ? '1' : '0.65'}
                          strokeWidth="1.2"
                        />
                      )}
                      {isSelected && (
                        <circle
                          cx={x}
                          cy={y}
                          r={radius + 7}
                          fill="none"
                          stroke={color}
                          strokeWidth="1.5"
                        />
                      )}
                      <circle
                        cx={x}
                        cy={y}
                        r={radius}
                        fill={color}
                        stroke="#090d16"
                        strokeWidth="1.5"
                      />
                      <text
                        x={x}
                        y={y - radius - 6}
                        textAnchor="middle"
                        fill={isSelected ? '#f8fafc' : '#94a3b8'}
                        fontSize={isSelected ? '11' : '9.5'}
                        fontWeight={isSelected ? '600' : '500'}
                        fontFamily="JetBrains Mono, monospace"
                      >
                        @{node.handle}
                        {node.isHomeverse && linkedCount > 0 ? ` (+${linkedCount})` : ''}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* Clean Empty State Overlay when Zero Live Nodes Synced Yet */}
              {activeAllNodes.length === 0 && (
                <div className="absolute inset-0 flex items-center justify-center p-6 pointer-events-none">
                  <div className="pointer-events-auto max-w-md bg-slate-950/90 border border-slate-800 rounded-xl p-6 text-center shadow-2xl">
                    <div className="text-xs font-mono text-emerald-400">
                      LIVE FEED READY · ZERO MOCK DATA
                    </div>
                    <h3 className="text-sm font-semibold text-white mt-1.5">
                      Listening for Live *.itsyouonline.com Subdomain Youniverses
                    </h3>
                    <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                      Every person&apos;s free initial <span className="text-emerald-300 font-medium">Homeverse</span> and all of their purchased satellite subdomains will plot onto this map in real time as they sync from <span className="font-mono text-sky-400">itsyouonline.com</span>.
                    </p>
                    <a
                      href="https://itsyouonline.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 px-4 py-2 bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors"
                    >
                      <span>Claim Your Free Homeverse at itsyouonline.com</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              )}

              {/* Real-Time On-Map Popover Card when a Geographic Location is Clicked */}
              {clickedPopupNode && (
                <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:w-96 bg-slate-900/95 border border-sky-500/40 rounded-xl p-4 shadow-2xl z-20">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[11px] font-mono text-sky-400">
                        {clickedPopupNode.isHomeverse
                          ? 'HOMEVERSE HUB (FREE PRIMARY NODE)'
                          : clickedPopupNode.parentHomeverseHandle
                          ? `PURCHASED SUB-YOUNIVERSE · TRACKED BY @${clickedPopupNode.parentHomeverseHandle}`
                          : 'LIVE SUBDOMAIN TELEMETRY'}{' '}
                        · {clickedPopupNode.city}
                      </div>
                      <h4 className="text-sm font-semibold text-white mt-0.5 truncate">
                        {clickedPopupNode.displayName}
                      </h4>
                      <div className="text-xs font-mono text-slate-300">
                        @{clickedPopupNode.handle} · {clickedPopupNode.domain}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setClickedNodeId(null)}
                      className="p-1 text-slate-400 hover:text-white rounded"
                      aria-label="Close coordinate card"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Required Real-Time Fields: Name, Owner, Creation Date, and Homeverse Links */}
                  <div className="mt-3 pt-3 border-t border-slate-800 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400 inline-flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-sky-400" />
                        <span>Universe Name:</span>
                      </span>
                      <span className="font-medium text-white truncate max-w-[200px]">
                        {clickedPopupNode.displayName}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400 inline-flex items-center gap-1.5">
                        <UserIcon className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Sovereign Owner:</span>
                      </span>
                      <span className="font-medium text-slate-100">
                        {clickedPopupNode.ownerName}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400 inline-flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-amber-400" />
                        <span>Creation Date:</span>
                      </span>
                      <span className="font-mono text-slate-200 tabular-nums">
                        {formatFirestoreTimestamp(clickedPopupNode.createdAt, true)}
                      </span>
                    </div>

                    {clickedPopupNode.isHomeverse && (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-slate-400 inline-flex items-center gap-1.5">
                          <GitBranch className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Purchased Satellites:</span>
                        </span>
                        <span className="font-mono text-emerald-400 font-semibold tabular-nums">
                          {popupSatellites.length} tracked under hub
                        </span>
                      </div>
                    )}

                    {!clickedPopupNode.isHomeverse && clickedPopupNode.parentHomeverseHandle && (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-slate-400 inline-flex items-center gap-1.5">
                          <Home className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Parent Homeverse:</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => focusByHandle(clickedPopupNode.parentHomeverseHandle)}
                          className="font-mono text-emerald-400 hover:text-emerald-300 underline"
                        >
                          @{clickedPopupNode.parentHomeverseHandle}
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-800 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onInspectYouniverse(clickedPopupNode)}
                      className="flex-1 py-1.5 px-3 bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      <span>Open Profile & Satellites</span>
                    </button>
                    {onChatWithOwner && (
                      <button
                        type="button"
                        onClick={() => onChatWithOwner(clickedPopupNode.handle)}
                        className="py-1.5 px-3 bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-1.5"
                      >
                        <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
                        <span>Live Chat</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* 'List' View Mode for Map Content */
            <div className="flex-1 overflow-x-auto overflow-y-auto max-h-[430px]">
              {filteredNodes.length > 0 ? (
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 bg-slate-950/95 border-b border-slate-800 text-[11px] font-medium text-slate-400 z-10">
                    <tr>
                      <th className="py-3 px-4">Universe Name & @Handle</th>
                      <th className="py-3 px-4">Homeverse Hierarchy</th>
                      <th className="py-3 px-4">Sovereign Owner</th>
                      <th className="py-3 px-4">Location & Date</th>
                      <th className="py-3 px-4 text-right">Active</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 text-xs">
                    {filteredNodes.map((node) => {
                      const isPinned = focusedNode?.id === node.id;
                      const satCount = satellitesByHomeverse.get(node.handle)?.length || 0;
                      return (
                        <tr
                          key={node.id}
                          onClick={() => setClickedNodeId(node.id)}
                          className={`cursor-pointer transition-colors ${
                            isPinned ? 'bg-sky-950/30' : 'hover:bg-slate-900/60'
                          }`}
                        >
                          <td className="py-3 px-4 align-top">
                            <div className="font-semibold text-white">{node.displayName}</div>
                            <div className="font-mono text-[11px] text-sky-400 mt-0.5">
                              @{node.handle} · {node.domain}
                            </div>
                          </td>
                          <td className="py-3 px-4 align-top">
                            {node.isHomeverse ? (
                              <div className="text-emerald-400 font-medium">
                                Homeverse Hub (Free)
                                <div className="font-mono text-[11px] text-slate-400">
                                  {satCount} purchased {satCount === 1 ? 'subdomain' : 'subdomains'}
                                </div>
                              </div>
                            ) : node.parentHomeverseHandle ? (
                              <div className="text-sky-300 font-medium">
                                Purchased Sub-Youniverse
                                <div className="font-mono text-[11px] text-slate-400">
                                  Hub: @{node.parentHomeverseHandle}
                                </div>
                              </div>
                            ) : (
                              <div className="text-slate-300 font-medium">
                                {node.kind} · {node.tier}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 align-top">
                            <div className="text-slate-200 font-medium">{node.ownerName}</div>
                            <div className="text-[11px] text-slate-400">
                              {node.tier}
                            </div>
                          </td>
                          <td className="py-3 px-4 align-top">
                            <div className="text-slate-200">
                              {node.city}, {node.region}
                            </div>
                            <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                              {formatFirestoreTimestamp(node.createdAt, false)}
                            </div>
                          </td>
                          <td className="py-3 px-4 align-top text-right font-mono font-semibold text-emerald-400 tabular-nums">
                            {node.activeUsers.toLocaleString()}
                          </td>
                          <td className="py-3 px-4 align-top text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onInspectYouniverse(node);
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
              ) : (
                <div className="p-12 text-center text-xs text-slate-400">
                  {activeAllNodes.length === 0
                    ? 'No live *.itsyouonline.com subdomains have synced yet. Claim your free Homeverse on itsyouonline.com to begin tracking.'
                    : 'No live Youniverses match the selected region or hierarchy filter.'}
                </div>
              )}
            </div>
          )}

          {/* Map Legend & Claim Bar */}
          <div className="px-5 py-3 bg-slate-950/90 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-emerald-400 font-medium">Double-Ring: Free Homeverse Hub</span>
              <span aria-hidden="true">·</span>
              <span className="text-sky-400 font-medium">Linked Dot: Purchased Sub-Youniverse</span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-400 font-medium">Core System Node</span>
            </div>
            <a
              href="https://itsyouonline.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sky-400 hover:text-sky-300 font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Claim Free Homeverse on itsyouonline.com</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        {/* Right Column: Focused Node Telemetry + Regional Distribution Table */}
        <div className="lg:col-span-4 flex flex-col justify-between bg-slate-900/40">
          <div className="p-5 border-b border-slate-800">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-medium text-slate-400">
                {clickedNodeId ? 'Pinned Geographic Node (Live)' : 'Focused Sovereign Coordinate'}
              </span>
              {focusedNode && (
                <span className="text-xs font-mono tabular-nums text-slate-400">
                  {focusedNode.lat.toFixed(2)}°, {focusedNode.lng.toFixed(2)}°
                </span>
              )}
            </div>

            {focusedNode ? (
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-base font-semibold text-white truncate">
                    {focusedNode.displayName}
                  </h3>
                  <span className="text-xs font-mono text-sky-400 shrink-0">
                    @{focusedNode.handle}
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-1 line-clamp-2">{focusedNode.bio}</p>

                {/* Explicit Name, Owner, Creation Date & Homeverse Hub Link Block */}
                <div className="mt-3 p-3 rounded-lg bg-slate-950/70 border border-slate-800/80 space-y-1.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Node Role:</span>
                    <span
                      className={
                        focusedNode.isHomeverse
                          ? 'text-emerald-400 font-semibold'
                          : 'text-sky-400 font-medium'
                      }
                    >
                      {focusedNode.isHomeverse
                        ? 'Homeverse Hub (1st Free Node)'
                        : focusedNode.parentHomeverseHandle
                        ? 'Purchased Sub-Youniverse'
                        : focusedNode.kind}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Owner:</span>
                    <span className="text-slate-100 font-medium">
                      {focusedNode.ownerName}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Claimed On:</span>
                    <span className="font-mono text-sky-400 tabular-nums">
                      {formatFirestoreTimestamp(focusedNode.createdAt, true)}
                    </span>
                  </div>

                  {focusedNode.isHomeverse && (
                    <div className="pt-1.5 border-t border-slate-800/80">
                      <div className="text-[11px] text-slate-400 mb-1">
                        Tracked Purchased Sub-Youniverses ({focusedSatellites.length}):
                      </div>
                      {focusedSatellites.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {focusedSatellites.map((sat) => (
                            <button
                              key={sat.id}
                              type="button"
                              onClick={() => setClickedNodeId(sat.id)}
                              className="px-2 py-0.5 text-[11px] font-mono text-sky-300 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded"
                            >
                              @{sat.handle}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-500">
                          No additional purchased subdomains linked yet.
                        </div>
                      )}
                    </div>
                  )}

                  {!focusedNode.isHomeverse && focusedNode.parentHomeverseHandle && (
                    <div className="flex justify-between gap-2 pt-1.5 border-t border-slate-800/80">
                      <span className="text-slate-400">Parent Homeverse:</span>
                      <button
                        type="button"
                        onClick={() => focusByHandle(focusedNode.parentHomeverseHandle)}
                        className="font-mono text-emerald-400 hover:text-emerald-300 underline"
                      >
                        @{focusedNode.parentHomeverseHandle}.itsyouonline.com
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400 mt-3">
                  <span className="text-slate-200 font-medium">{focusedNode.tier}</span>
                  <span aria-hidden="true">·</span>
                  <span>{focusedNode.city}, {focusedNode.region}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-400">{stageLabel(focusedNode.monetizationStage)}</span>
                </div>

                <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-slate-800/80">
                  <div>
                    <div className="text-[11px] text-slate-400">Active Users</div>
                    <div className="text-sm font-mono font-semibold text-white tabular-nums">
                      {focusedNode.activeUsers.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Weaver Applets</div>
                    <div className="text-sm font-mono font-semibold text-white tabular-nums">
                      {focusedNode.weaverWidgetsCount.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Books Shelves</div>
                    <div className="text-sm font-mono font-semibold text-white tabular-nums">
                      {focusedNode.booksShelfCount} / 420
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onInspectYouniverse(focusedNode)}
                    className="w-full py-2 px-3 bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium rounded-lg transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Compass className="w-3.5 h-3.5 text-sky-400" />
                    <span>Inspect @{focusedNode.handle} Portfolio</span>
                    <ArrowUpRight className="w-3.5 h-3.5 ml-auto text-slate-400" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-slate-400">
                {activeAllNodes.length === 0
                  ? 'Awaiting live subdomain sync from itsyouonline.com.'
                  : 'No Youniverses match the current filter.'}
              </div>
            )}
          </div>

          {/* Regional Density Table */}
          <div className="p-5 flex-1 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs font-semibold text-slate-300">
                  Geographic Growth & Homeverse Breakdown
                </h4>
                <Globe className="w-3.5 h-3.5 text-slate-400" />
              </div>

              <div className="divide-y divide-slate-800/70">
                {regionalStats.map((stat) => (
                  <button
                    key={stat.region}
                    type="button"
                    onClick={() =>
                      onSelectRegion(selectedRegion === stat.region ? 'ALL' : stat.region)
                    }
                    className={`w-full py-2.5 flex items-center justify-between text-left transition-colors hover:bg-slate-800/40 px-2 rounded ${
                      selectedRegion === stat.region ? 'bg-slate-800/70' : ''
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="text-xs font-medium text-slate-200 truncate">
                        {stat.region}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                        <span>{stat.hubs} hubs</span>
                        <span className="mx-1.5">·</span>
                        <span>{stat.sats} satellites</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-mono font-semibold text-sky-400 tabular-nums">
                        {stat.activeUsers.toLocaleString()} online
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {stat.share}% share
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
