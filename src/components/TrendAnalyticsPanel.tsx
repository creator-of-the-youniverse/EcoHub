import React, { useState, useMemo } from 'react';
import { TrendingUp, Home, ExternalLink } from 'lucide-react';
import { YouniverseRecord } from '../types';
import { MONETIZATION_STAGES, TrendSeriesPoint } from '../data/ecosystemData';

interface TrendAnalyticsPanelProps {
  youniverses: YouniverseRecord[];
  onFilterByStage: (stageId: string) => void;
  onInspectYouniverse: (youniverse: YouniverseRecord) => void;
}

type TimeRange = '24h' | '7d' | '30d' | '90d';
type MetricKey =
  | 'claims'
  | 'homeverses'
  | 'purchasedSatellites'
  | 'dailyActiveYouniverses'
  | 'weaverApplets'
  | 'booksCommits';

const METRIC_META: {
  key: MetricKey;
  label: string;
  description: string;
}[] = [
  {
    key: 'claims',
    label: 'Tracked Subdomains',
    description: 'Cumulative active *.itsyouonline.com subdomains synced into the live registry.',
  },
  {
    key: 'homeverses',
    label: 'Homeverse Hubs (Free)',
    description: 'Primary free initial Homeverse hubs anchoring each individual owner.',
  },
  {
    key: 'purchasedSatellites',
    label: 'Purchased Sub-Youniverses',
    description: 'Additional purchased subdomains linked and tracked inside each owner Homeverse.',
  },
  {
    key: 'dailyActiveYouniverses',
    label: 'Live Active Sessions',
    description: 'Concurrent active users operating across synced *.itsyouonline.com environments.',
  },
  {
    key: 'weaverApplets',
    label: 'Weaver Sovereign Applets',
    description: 'Sandboxed React micro-applications persisted in owner NotNotes.',
  },
  {
    key: 'booksCommits',
    label: 'Books OS Vault Shelves',
    description: 'Committed 10-Book weekly shelves synced from books.itsyouonline.com.',
  },
];

function getTimestampMs(ts: YouniverseRecord['createdAt']): number {
  if (!ts) return Date.now();
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? Date.now() : parsed;
  }
  if (typeof ts.toMillis === 'function') {
    return ts.toMillis();
  }
  return Date.now();
}

export const TrendAnalyticsPanel: React.FC<TrendAnalyticsPanelProps> = ({
  youniverses,
  onFilterByStage,
  onInspectYouniverse,
}) => {
  const [timeRange, setTimeRange] = useState<TimeRange>('7d');
  const [activeMetric, setActiveMetric] = useState<MetricKey>('claims');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const activeYouniverses = useMemo(
    () => youniverses.filter((y) => y.status === 'active'),
    [youniverses]
  );

  // Derive longitudinal trend buckets strictly from real synced Youniverse records (zero mock baselines)
  const series = useMemo<TrendSeriesPoint[]>(() => {
    const now = Date.now();
    const config: Record<TimeRange, { buckets: number; stepMs: number; format: (ms: number, idx: number, total: number) => string }> = {
      '24h': {
        buckets: 8,
        stepMs: 3 * 60 * 60 * 1000,
        format: (ms, idx, total) =>
          idx === total - 1
            ? 'Now'
            : new Date(ms).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }),
      },
      '7d': {
        buckets: 7,
        stepMs: 24 * 60 * 60 * 1000,
        format: (ms, idx, total) =>
          idx === total - 1
            ? 'Today'
            : new Date(ms).toLocaleDateString('en-US', { month: 'short', day: '2-digit' }),
      },
      '30d': {
        buckets: 6,
        stepMs: 5 * 24 * 60 * 60 * 1000,
        format: (ms, idx, total) =>
          idx === total - 1
            ? 'Today'
            : new Date(ms).toLocaleDateString('en-US', { month: 'short', day: '2-digit' }),
      },
      '90d': {
        buckets: 6,
        stepMs: 15 * 24 * 60 * 60 * 1000,
        format: (ms, idx, total) =>
          idx === total - 1
            ? 'Today'
            : new Date(ms).toLocaleDateString('en-US', { month: 'short', day: '2-digit' }),
      },
    };

    const { buckets, stepMs, format } = config[timeRange];
    const points: TrendSeriesPoint[] = [];

    for (let i = 0; i < buckets; i++) {
      const cutoff = now - (buckets - 1 - i) * stepMs;
      const nodesUpToCutoff = activeYouniverses.filter((y) => getTimestampMs(y.createdAt) <= cutoff);

      points.push({
        label: format(cutoff, i, buckets),
        claims: nodesUpToCutoff.length,
        homeverses: nodesUpToCutoff.filter((y) => y.isHomeverse).length,
        purchasedSatellites: nodesUpToCutoff.filter(
          (y) => !y.isHomeverse && Boolean(y.parentHomeverseHandle)
        ).length,
        dailyActiveYouniverses: nodesUpToCutoff.reduce((sum, y) => sum + y.activeUsers, 0),
        oracleSessions: nodesUpToCutoff.reduce((sum, y) => sum + y.oracleSessionsCount, 0),
        weaverApplets: nodesUpToCutoff.reduce((sum, y) => sum + y.weaverWidgetsCount, 0),
        booksCommits: nodesUpToCutoff.reduce((sum, y) => sum + y.booksShelfCount, 0),
      });
    }

    return points;
  }, [timeRange, activeYouniverses]);

  const currentMetricMeta = useMemo(
    () => METRIC_META.find((m) => m.key === activeMetric) || METRIC_META[0],
    [activeMetric]
  );

  const values = useMemo(() => series.map((pt) => pt[activeMetric]), [series, activeMetric]);
  const maxVal = Math.max(...values, 1);
  const minVal = Math.min(...values, 0);

  const activePoint: TrendSeriesPoint =
    hoveredIndex !== null && series[hoveredIndex]
      ? series[hoveredIndex]
      : series[series.length - 1];

  // Stage distribution calculation from live synced nodes only
  const stageBreakdown = useMemo(() => {
    const total = activeYouniverses.length;
    return MONETIZATION_STAGES.map((stage) => {
      const matching = activeYouniverses.filter((y) => y.monetizationStage === stage.id);
      const activeSum = matching.reduce((sum, item) => sum + item.activeUsers, 0);
      return {
        ...stage,
        count: matching.length,
        percentage: total > 0 ? Math.round((matching.length / total) * 100) : 0,
        activeSum,
      };
    });
  }, [activeYouniverses]);

  // Top Homeverse Hubs ranked by tracked purchased satellite count + combined portfolio activity
  const homeversePortfolios = useMemo(() => {
    const hubs = activeYouniverses.filter((y) => y.isHomeverse);
    return hubs
      .map((hub) => {
        const satellites = activeYouniverses.filter(
          (s) => !s.isHomeverse && s.parentHomeverseHandle === hub.handle
        );
        const totalActive =
          hub.activeUsers + satellites.reduce((acc, s) => acc + s.activeUsers, 0);
        const totalApplets =
          hub.weaverWidgetsCount +
          satellites.reduce((acc, s) => acc + s.weaverWidgetsCount, 0);
        const totalShelves =
          hub.booksShelfCount + satellites.reduce((acc, s) => acc + s.booksShelfCount, 0);
        return {
          hub,
          satellites,
          totalActive,
          totalApplets,
          totalShelves,
        };
      })
      .sort((a, b) => b.satellites.length - a.satellites.length || b.totalActive - a.totalActive);
  }, [activeYouniverses]);

  // Real calculated Homeverse ecosystem ratios (zero hardcoded stats)
  const ecosystemRatios = useMemo(() => {
    const total = activeYouniverses.length;
    const hubs = activeYouniverses.filter((y) => y.isHomeverse).length;
    const satellites = activeYouniverses.filter(
      (y) => !y.isHomeverse && Boolean(y.parentHomeverseHandle)
    ).length;
    const avgSatellites = hubs > 0 ? (satellites / hubs).toFixed(1) : '0.0';
    const homeverseShare = total > 0 ? Math.round((hubs / total) * 100) : 0;
    const avgBooks =
      total > 0
        ? Math.round(
            activeYouniverses.reduce((sum, y) => sum + y.booksShelfCount, 0) / total
          )
        : 0;

    return {
      homeverseShare,
      avgSatellites,
      avgBooks,
    };
  }, [activeYouniverses]);

  return (
    <div className="space-y-6">
      {/* Primary Live Trend Analysis Card */}
      <section className="border border-slate-800 bg-slate-900/60 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100 tracking-tight">
              Live Ecosystem Growth & Subdomain Telemetry Trends
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Derived strictly from synced *.itsyouonline.com Homeverse hubs, purchased satellite subdomains, and live session telemetry
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
            {(['24h', '7d', '30d', '90d'] as TimeRange[]).map((range) => (
              <button
                key={range}
                type="button"
                onClick={() => {
                  setTimeRange(range);
                  setHoveredIndex(null);
                }}
                className={`px-3 py-1 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  timeRange === range
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {range}
              </button>
            ))}
          </div>
        </div>

        {/* Metric Selector Strip */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 divide-y md:divide-y-0 md:divide-x divide-slate-800 border-b border-slate-800 bg-slate-950/40">
          {METRIC_META.map((metric) => {
            const latestVal = series[series.length - 1]?.[metric.key] ?? 0;
            const firstVal = series[0]?.[metric.key] ?? 0;
            const delta = latestVal - firstVal;
            const isSelected = activeMetric === metric.key;
            return (
              <button
                key={metric.key}
                type="button"
                onClick={() => setActiveMetric(metric.key)}
                className={`p-4 text-left transition-colors ${
                  isSelected
                    ? 'bg-slate-800/80 text-white'
                    : 'hover:bg-slate-900/80 text-slate-400'
                }`}
              >
                <div className="text-xs font-medium truncate text-slate-300">{metric.label}</div>
                <div className="text-lg font-mono font-semibold text-white tabular-nums mt-1">
                  {latestVal.toLocaleString()}
                </div>
                <div className="text-[11px] font-mono text-slate-400 mt-0.5 truncate">
                  {activeYouniverses.length === 0
                    ? 'Awaiting live sync'
                    : delta > 0
                    ? `+${delta.toLocaleString()} in ${timeRange}`
                    : `Live in ${timeRange}`}
                </div>
              </button>
            );
          })}
        </div>

        {/* Interactive SVG Area Chart or Empty State */}
        <div className="p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-4 mb-4">
            <div>
              <div className="text-sm font-semibold text-white">{currentMetricMeta.label}</div>
              <div className="text-xs text-slate-400">{currentMetricMeta.description}</div>
            </div>
            <div className="text-right font-mono tabular-nums">
              <span className="text-xs text-slate-400 mr-2">Window Point ({activePoint.label}):</span>
              <span className="text-base font-semibold text-sky-400">
                {activePoint[activeMetric].toLocaleString()}
              </span>
            </div>
          </div>

          {activeYouniverses.length === 0 ? (
            <div className="h-56 w-full bg-slate-950/70 border border-slate-800/80 rounded-lg p-6 flex flex-col items-center justify-center text-center">
              <p className="text-sm font-medium text-slate-200">
                No live *.itsyouonline.com telemetry ingested yet
              </p>
              <p className="text-xs text-slate-400 mt-1 max-w-md">
                All mock data has been cleared. Trend lines populate automatically as Homeverses and purchased subdomain Youniverses sync from itsyouonline.com.
              </p>
              <a
                href="https://itsyouonline.com"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 px-4 py-2 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg inline-flex items-center gap-1.5 transition-colors"
              >
                <span>Claim Your Free Homeverse on itsyouonline.com</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          ) : (
            <div className="relative h-64 w-full bg-slate-950/70 border border-slate-800/80 rounded-lg p-4">
              <svg viewBox="0 0 800 200" className="w-full h-full overflow-visible">
                <defs>
                  <linearGradient id="trendAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.32" />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {[0.2, 0.5, 0.8].map((ratio, idx) => (
                  <line
                    key={idx}
                    x1="0"
                    y1={200 * ratio}
                    x2="800"
                    y2={200 * ratio}
                    stroke="#1e293b"
                    strokeWidth="1"
                    strokeDasharray="4 4"
                  />
                ))}

                {(() => {
                  const coords = series.map((pt, idx) => {
                    const x =
                      series.length === 1
                        ? 400
                        : 40 + (idx / (series.length - 1)) * 720;
                    const norm =
                      maxVal === minVal
                        ? pt[activeMetric] > 0
                          ? 0.65
                          : 0.08
                        : (pt[activeMetric] - minVal * 0.85) / (maxVal - minVal * 0.85);
                    const y = 175 - Math.max(0.05, Math.min(0.95, norm)) * 150;
                    return { x, y, pt, idx };
                  });

                  const linePath = coords
                    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`)
                    .join(' ');
                  const areaPath = `${linePath} L ${coords[coords.length - 1].x} 185 L ${coords[0].x} 185 Z`;

                  return (
                    <>
                      <path d={areaPath} fill="url(#trendAreaGrad)" />
                      <path
                        d={linePath}
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {coords.map((c) => {
                        const isHovered =
                          hoveredIndex === c.idx ||
                          (hoveredIndex === null && c.idx === coords.length - 1);
                        return (
                          <g
                            key={`${c.pt.label}-${c.idx}`}
                            className="cursor-pointer"
                            onMouseEnter={() => setHoveredIndex(c.idx)}
                          >
                            <line
                              x1={c.x}
                              y1={20}
                              x2={c.x}
                              y2={185}
                              stroke={isHovered ? '#38bdf8' : 'transparent'}
                              strokeWidth="1"
                              strokeDasharray="2 2"
                            />
                            <circle
                              cx={c.x}
                              cy={c.y}
                              r={isHovered ? 6 : 4}
                              fill={isHovered ? '#38bdf8' : '#0f172a'}
                              stroke="#38bdf8"
                              strokeWidth="2"
                            />
                            <text
                              x={c.x}
                              y={198}
                              textAnchor="middle"
                              fill={isHovered ? '#f8fafc' : '#64748b'}
                              fontSize="11"
                              fontFamily="JetBrains Mono, monospace"
                            >
                              {c.pt.label}
                            </text>
                          </g>
                        );
                      })}
                    </>
                  );
                })()}
              </svg>
            </div>
          )}
        </div>
      </section>

      {/* Bottom 2-Column Split: $0 to Exit Monetization Funnel + Homeverse Hub Portfolio Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left 7 Cols: Monetization Engine Stage Distribution */}
        <section className="lg:col-span-7 border border-slate-800 bg-slate-900/60 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <h3 className="text-base font-semibold text-slate-100">
                Monetization Engine Progression ($0 to Brand Exit)
              </h3>
              <TrendingUp className="w-4 h-4 text-sky-400" />
            </div>
            <p className="text-xs text-slate-400 mb-5">
              Live distribution of synced Youniverses across the 8 canonical ascension stages. Click any stage to filter the Directory.
            </p>

            <div className="space-y-3">
              {stageBreakdown.map((stage) => (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => onFilterByStage(stage.id)}
                  className="w-full text-left p-3 rounded-lg border border-slate-800/90 bg-slate-950/50 hover:bg-slate-800/50 hover:border-slate-700 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="font-medium text-slate-100">
                      <span>{stage.label}</span>
                      <span className="mx-2 text-slate-600">·</span>
                      <span className="font-mono text-sky-400">{stage.target}</span>
                    </div>
                    <div className="font-mono tabular-nums text-slate-300">
                      <span>{stage.count} realms</span>
                      <span className="mx-1.5 text-slate-600">·</span>
                      <span>{stage.activeSum.toLocaleString()} users</span>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">{stage.description}</div>
                  <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden mt-2">
                    <div
                      className="h-full bg-sky-500 rounded-full transition-all duration-200"
                      style={{ width: `${stage.count > 0 ? Math.max(6, stage.percentage) : 0}%` }}
                    />
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Right 5 Cols: Active Homeverse Hubs & Tracked Sub-Youniverse Portfolios */}
        <section className="lg:col-span-5 border border-slate-800 bg-slate-900/60 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <h3 className="text-base font-semibold text-slate-100">
                Homeverse Hubs & Tracked Sub-Youniverses
              </h3>
              <Home className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-xs text-slate-400 mb-5">
              Each person&apos;s free initial Homeverse acts as their primary tracking hub for every additional purchased *.itsyouonline.com subdomain
            </p>

            {homeversePortfolios.length > 0 ? (
              <div className="divide-y divide-slate-800">
                {homeversePortfolios.slice(0, 6).map(({ hub, satellites, totalActive, totalApplets, totalShelves }) => (
                  <div
                    key={hub.id}
                    className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onInspectYouniverse(hub)}
                        className="text-sm font-semibold text-white hover:text-sky-400 transition-colors truncate block text-left"
                      >
                        {hub.displayName}
                      </button>
                      <div className="text-xs font-mono text-emerald-400 mt-0.5">
                        {hub.domain} · Homeverse Hub
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400 font-mono tabular-nums mt-1.5">
                        <span className="text-sky-400">
                          {satellites.length} purchased {satellites.length === 1 ? 'sub-youniverse' : 'sub-youniverses'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{totalActive.toLocaleString()} active</span>
                        <span aria-hidden="true">·</span>
                        <span>{totalApplets} applets</span>
                        <span aria-hidden="true">·</span>
                        <span>{totalShelves} shelves</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onInspectYouniverse(hub)}
                      className="px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      Inspect Hub
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-6 rounded-lg border border-slate-800 bg-slate-950/60 text-center">
                <p className="text-xs font-medium text-slate-200">
                  No Homeverse hubs synced yet
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  When owners claim their free initial Homeverse on itsyouonline.com, their hub and any purchased satellite subdomains appear here in real time.
                </p>
              </div>
            )}
          </div>

          {/* Real Computed Homeverse Topology Metrics Footer */}
          <div className="mt-6 pt-4 border-t border-slate-800 grid grid-cols-3 gap-3 text-center">
            <div className="p-2.5 rounded-lg bg-slate-950/60 border border-slate-800/80">
              <div className="text-[11px] text-slate-400">Homeverse Share</div>
              <div className="text-sm font-mono font-semibold text-emerald-400 tabular-nums mt-0.5">
                {ecosystemRatios.homeverseShare}%
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-950/60 border border-slate-800/80">
              <div className="text-[11px] text-slate-400">Satellites / Hub</div>
              <div className="text-sm font-mono font-semibold text-sky-400 tabular-nums mt-0.5">
                {ecosystemRatios.avgSatellites}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-950/60 border border-slate-800/80">
              <div className="text-[11px] text-slate-400">Avg Books Shelves</div>
              <div className="text-sm font-mono font-semibold text-amber-400 tabular-nums mt-0.5">
                {ecosystemRatios.avgBooks} / 420
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
