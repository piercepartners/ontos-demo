import { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CalendarDays, Plus, Sparkles } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { trpc } from '@/providers/trpc';
import { cn } from '@/lib/utils';
import { MODULES, type ModuleKey } from '@/lib/modules';
import { ModuleBadge } from '@/components/ui/module-badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster } from '@/components/ui/sonner';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { NarrativeCard } from '@/components/insights/NarrativeCard';
import { InsightCard } from '@/components/insights/InsightCard';
import { TraceDrawer, type TraceTarget } from '@/components/insights/TraceDrawer';
import { AnalyticsPanel } from '@/components/insights/AnalyticsPanel';
import type { InsightRow } from '@/components/insights/types';
import {
  SEVERITY_ORDER,
  SEVERITY_COLOR,
  insightModules,
  resolveInstanceIri,
  type Severity,
} from '@/components/insights/ruleMeta';

type DateRange = 7 | 30 | 90 | 0;
const DATE_RANGES: { value: DateRange; label: string }[] = [
  { value: 7, label: 'last 7 days' },
  { value: 30, label: 'last 30 days' },
  { value: 90, label: 'last 90 days' },
  { value: 0, label: 'all time' },
];

export default function Insights() {
  const [params] = useSearchParams();

  const list = trpc.insights.list.useQuery({ limit: 100 }, { staleTime: 30_000, retry: 1 });
  const stats = trpc.graph.stats.useQuery(undefined, { staleTime: 60_000 });

  const [severity, setSeverity] = useState<'all' | Severity>('all');
  const [moduleFilter, setModuleFilter] = useState<Set<ModuleKey>>(new Set());
  const [dateRange, setDateRange] = useState<DateRange>(0);
  const [trace, setTrace] = useState<TraceTarget | null>(null);
  const narrativeRef = useRef<HTMLDivElement>(null);

  const anomalies = useMemo(
    () => ((list.data ?? []) as InsightRow[]).filter((i) => i.type === 'anomaly'),
    [list.data],
  );

  const [now] = useState(() => Date.now());
  const inRange = useMemo(() => {
    if (dateRange === 0) return anomalies;
    const cutoff = now - dateRange * 24 * 3600 * 1000;
    return anomalies.filter((i) => new Date(i.createdAt).getTime() >= cutoff);
  }, [anomalies, dateRange, now]);

  const moduleFiltered = useMemo(() => {
    if (moduleFilter.size === 0) return inRange;
    return inRange.filter((i) => insightModules(i).some((m) => moduleFilter.has(m)));
  }, [inRange, moduleFilter]);

  const counts = useMemo(() => {
    const c: Record<Severity, number> = { risk: 0, warn: 0, info: 0 };
    for (const i of moduleFiltered) c[i.severity] += 1;
    return c;
  }, [moduleFiltered]);

  const feed = useMemo(() => {
    const visible = moduleFiltered.filter(
      (i) => severity === 'all' || i.severity === severity,
    );
    const order = (s: Severity) => SEVERITY_ORDER.indexOf(s);
    return [...visible].sort((a, b) => order(a.severity) - order(b.severity) || b.id - a.id);
  }, [moduleFiltered, severity]);

  const openCount = anomalies.filter((i) => i.status === 'open').length;

  const hubIri = useMemo(() => {
    const sorted = [...anomalies].sort(
      (a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity),
    );
    for (const i of sorted) {
      const iri = resolveInstanceIri(i.evidenceJson, i.summary, i.title);
      if (iri) return iri;
    }
    return null;
  }, [anomalies]);

  const deepLinkId = Number(params.get('insight')) || null;
  const [handledDeepLink, setHandledDeepLink] = useState<number | null>(null);
  if (deepLinkId && handledDeepLink !== deepLinkId && list.data) {
    const found = (list.data as InsightRow[]).find((i) => i.id === deepLinkId);
    if (found) {
      setHandledDeepLink(deepLinkId);
      setTrace({ kind: 'insight', insight: found });
    }
  }

  const openTrace = (insight: InsightRow) => {
    setTrace({ kind: 'insight', insight });
  };

  const toggleModule = (k: ModuleKey) =>
    setModuleFilter((s) => {
      const next = new Set(s);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });

  return (
    <div className="mx-auto w-full max-w-[1400px] px-6 py-8 lg:px-8">
      <Toaster position="bottom-right" theme="dark" />

      {/* ── Header ─────────────────────────────────────────── */}
      <motion.header
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[32px] font-semibold leading-[1.2] tracking-[-0.02em] text-text-primary">
              Insights
            </h1>
            <p className="mt-1 text-[15px] text-text-secondary">
              Deterministic anomaly rules over the knowledge graph — every finding traceable to evidence with no LLM in the rule path.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => narrativeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-iris-deep to-iris px-3.5 py-2 text-[13px] font-medium text-white transition-all hover:from-iris hover:to-iris-bright"
            >
              <Sparkles className="size-3.5" /> Graph brief
            </button>
          </div>
        </div>

        {/* KPI mini-strip */}
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-[12px] text-text-muted">
          <span>
            <span className="text-text-primary">{openCount}</span> open findings
          </span>
          <span aria-hidden className="text-border-glow">·</span>
          <span>
            4 deterministic anomaly rules active
          </span>
          <span aria-hidden className="text-border-glow">·</span>
          <span>
            mean time-to-evidence <span className="text-text-primary">1 click</span>
          </span>
          {stats.data?.snapshot && (
            <>
              <span aria-hidden className="text-border-glow">·</span>
              <span>
                snapshot <span className="text-text-primary">{stats.data.snapshot.label}</span>
              </span>
            </>
          )}
        </div>

        {/* Controls row */}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5" role="group" aria-label="Severity filter">
            <button
              type="button"
              onClick={() => setSeverity('all')}
              className={cn(
                'rounded-full border px-3 py-1 font-mono text-[11.5px] transition-colors',
                severity === 'all'
                  ? 'border-iris/50 bg-iris/15 text-text-accent'
                  : 'border-border-hairline text-text-muted hover:text-text-secondary',
              )}
            >
              All {moduleFiltered.length}
            </button>
            {SEVERITY_ORDER.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSeverity(severity === s ? 'all' : s)}
                className={cn(
                  'rounded-full border px-3 py-1 font-mono text-[11.5px] transition-colors',
                  severity === s ? 'text-text-primary' : 'text-text-muted hover:text-text-secondary',
                )}
                style={
                  severity === s
                    ? { borderColor: `${SEVERITY_COLOR[s]}80`, backgroundColor: `${SEVERITY_COLOR[s]}26` }
                    : { borderColor: '#1E293B' }
                }
              >
                {s[0].toUpperCase() + s.slice(1)} {counts[s]}
              </button>
            ))}
          </div>

          <span className="hidden h-4 w-px bg-border-hairline sm:block" aria-hidden />

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Module filter">
            {MODULES.map((m) => {
              const on = moduleFilter.has(m.key);
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => toggleModule(m.key)}
                  aria-pressed={on}
                  className={cn('transition-all', !on && moduleFilter.size > 0 && 'opacity-35 grayscale')}
                >
                  <ModuleBadge module={m.key} />
                </button>
              );
            })}
          </div>

          <span className="hidden h-4 w-px bg-border-hairline sm:block" aria-hidden />

          <div className="flex items-center gap-1.5">
            <CalendarDays className="size-3.5 text-text-muted" />
            <Select value={String(dateRange)} onValueChange={(v) => setDateRange(Number(v) as DateRange)}>
              <SelectTrigger
                aria-label="Date range"
                className="h-8 w-[136px] border-border-hairline bg-bg-inset font-mono text-[11.5px] text-text-secondary"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DATE_RANGES.map((r) => (
                  <SelectItem key={r.value} value={String(r.value)} className="font-mono text-[12px]">
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </motion.header>

      {/* ── Narrative ──────────────────────────────────────── */}
      <div ref={narrativeRef} className="mt-6 scroll-mt-20">
        <NarrativeCard
          onViewGrounding={() =>
            setTrace({ kind: 'grounding', centerIri: hubIri, snapshot: stats.data?.snapshot?.label ?? null })
          }
        />
      </div>

      {/* ── Feed ───────────────────────────────────────────── */}
      <section className="relative mt-6" aria-label="Insight feed">
        {list.isLoading ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-44 w-full rounded-xl" />
            ))}
          </div>
        ) : list.isError ? (
          <div className="rounded-xl border border-border-hairline bg-bg-panel p-8 text-center">
            <p className="text-[14px] text-text-secondary">The insight feed could not be loaded.</p>
            <button
              type="button"
              onClick={() => void list.refetch()}
              className="mt-3 rounded-lg border border-border-hairline px-3 py-1.5 text-[13px] text-text-secondary transition-colors hover:border-border-glow hover:text-text-primary"
            >
              Retry
            </button>
          </div>
        ) : feed.length === 0 ? (
          <div className="flex flex-col items-center rounded-xl border border-dashed border-border-hairline bg-bg-panel/50 px-6 py-14 text-center">
            <motion.span
              animate={{ y: [0, -4, 0] }}
              transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
              className="flex size-16 items-center justify-center rounded-full border border-dashed border-border-glow"
              aria-hidden
            >
              <Plus className="size-5 text-text-muted" />
            </motion.span>
            <p className="mt-4 text-[14px] text-text-secondary">No findings match the current filters.</p>
            <p className="mt-1 font-mono text-[11.5px] text-text-muted">
              loosen severity, module, or date filters
            </p>
          </div>
        ) : (
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <AnimatePresence>
              {feed.map((insight) => (
                <InsightCard
                  key={insight.id}
                  insight={insight}
                  onTrace={openTrace}
                />
              ))}
            </AnimatePresence>
          </div>
        )}
      </section>

      {/* ── Analytics ──────────────────────────────────────── */}
      <div className="mt-6">
        <AnalyticsPanel hubIri={hubIri} />
      </div>

      {/* ── Trace drawer ───────────────────────────────────── */}
      <TraceDrawer target={trace} onClose={() => setTrace(null)} />
    </div>
  );
}
