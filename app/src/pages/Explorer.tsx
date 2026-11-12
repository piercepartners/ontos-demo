import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { AnimatePresence, motion } from 'framer-motion';
import { Code2, Loader2, Play, Search, ShieldAlert, Square, X } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { cn } from '@/lib/utils';
import { getModule, MODULES, type ModuleKey } from '@/lib/modules';
import { ModuleBadge } from '@/components/ui/module-badge';
import { QueryEditor } from '@/components/explorer/QueryEditor';
import { ResultsPanel } from '@/components/explorer/ResultsPanel';
import { ExplorerGraph, type ExplorerLayout } from '@/components/explorer/ExplorerGraph';
import { NodeDrawer } from '@/components/explorer/NodeDrawer';
import { QueryHistoryRail } from '@/components/explorer/QueryHistoryRail';
import type { ExecResult, ExplorerEdge, ExplorerNode, HistoryEntry } from '@/components/explorer/types';

interface SparqlPreset {
  id: string;
  label: string;
  description: string;
  sparql: string;
}

const SPARQL_PRESETS: SparqlPreset[] = [
  {
    id: 'employees-open-findings',
    label: 'Employees signing contracts with open findings',
    description: 'Cross-module 4-hop traversal (HR → Legal → Compliance)',
    sparql: [
      'PREFIX hr: <https://ontos.dev/ontology/hr/>',
      'PREFIX lgl: <https://ontos.dev/ontology/lgl/>',
      'PREFIX cmp: <https://ontos.dev/ontology/cmp/>',
      'PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>',
      'SELECT DISTINCT ?person ?personLabel ?contract ?policy ?finding WHERE {',
      '  ?person a hr:Employee ; rdfs:label ?personLabel ; hr:signs ?contract .',
      '  ?policy cmp:governs ?contract .',
      '  ?finding cmp:againstPolicy ?policy ; cmp:status "Open" .',
      '} LIMIT 25',
    ].join('\n'),
  },
  {
    id: 'vendor-payments-no-contract',
    label: 'Vendor payments without active contract',
    description: 'Closed-world negation (FILTER NOT EXISTS) across Finance & Legal',
    sparql: [
      'PREFIX fin: <https://ontos.dev/ontology/fin/>',
      'PREFIX lgl: <https://ontos.dev/ontology/lgl/>',
      'PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>',
      'SELECT ?vendor ?vendorLabel ?tx ?amount WHERE {',
      '  ?tx a fin:Transaction ; fin:paidTo ?vendor ; fin:amount ?amount .',
      '  ?vendor rdfs:label ?vendorLabel .',
      '  FILTER NOT EXISTS { ?contract a lgl:Contract ; lgl:withParty ?vendor . }',
      '} LIMIT 25',
    ].join('\n'),
  },
  {
    id: 'unallocated-transactions',
    label: 'Transactions missing a cost center',
    description: 'Planted financial governance anomaly (fin:bookedTo missing)',
    sparql: [
      'PREFIX fin: <https://ontos.dev/ontology/fin/>',
      'PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>',
      'SELECT ?tx ?label ?amount WHERE {',
      '  ?tx a fin:Transaction ; rdfs:label ?label ; fin:amount ?amount .',
      '  FILTER NOT EXISTS { ?tx fin:bookedTo ?cc . }',
      '} LIMIT 25',
    ].join('\n'),
  },
  {
    id: 'twin-sensors',
    label: 'Digital twin equipment & attached sensors',
    description: 'IoT / Digital Twin topology (dtwin:hasSensor)',
    sparql: [
      'PREFIX dtwin: <https://ontos.dev/ontology/dtwin/>',
      'PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>',
      'SELECT ?equipment ?equipLabel ?sensor ?sensorLabel WHERE {',
      '  ?equipment dtwin:hasSensor ?sensor ; rdfs:label ?equipLabel .',
      '  ?sensor rdfs:label ?sensorLabel .',
      '} LIMIT 25',
    ].join('\n'),
  },
  {
    id: 'write-guard-demo',
    label: 'Write guard test (refused)',
    description: 'Demonstrates server-side refusal of mutating SPARQL keywords',
    sparql: 'INSERT DATA { <https://ontos.dev/instance/test> <http://www.w3.org/2000/01/rdf-schema#label> "Blocked" }',
  },
];

const MODULE_KEYS = new Set<string>(['hr', 'legal', 'compliance', 'finance', 'logistics', 'twin']);
const HISTORY_KEY = 'ontos-demo-explorer-history';

function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? (JSON.parse(raw) as HistoryEntry[]) : [];
  } catch {
    return [];
  }
}

function createHistoryEntry(label: string, sparql: string): HistoryEntry {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    question: label,
    intent: 'SPARQL 1.1',
    sparql,
    ts: Date.now(),
    saved: false,
  };
}

function nowMs(): number {
  return performance.now();
}

interface Waypoint {
  module: ModuleKey | null;
  caption: string;
}

export default function Explorer() {
  const utils = trpc.useUtils();
  const stats = trpc.graph.stats.useQuery();

  const [sparqlText, setSparqlText] = useState(SPARQL_PRESETS[0].sparql);
  const [activePresetLabel, setActivePresetLabel] = useState(SPARQL_PRESETS[0].label);
  const [runningQuery, setRunningQuery] = useState(false);
  const [exec, setExec] = useState<ExecResult | null>(null);
  const [elapsed, setElapsed] = useState<number | null>(null);
  const [execError, setExecError] = useState<string | null>(null);
  const [selectedIri, setSelectedIri] = useState<string | null>(null);
  const [drawerIri, setDrawerIri] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>(loadHistory);

  /* ── Browse / canvas state ──────────────────────────────────── */
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [browseCenter, setBrowseCenter] = useState<string | null>(null);
  const [depth, setDepth] = useState<1 | 2>(2);
  const [layout, setLayout] = useState<ExplorerLayout>('force');
  const [hidden, setHidden] = useState<Set<ModuleKey>>(new Set());
  const [flow, setFlow] = useState(false);
  const [tourOn, setTourOn] = useState(false);
  const [tourIdx, setTourIdx] = useState(0);
  const [focusSignal, setFocusSignal] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  const searchQ = trpc.graph.searchNodes.useQuery(
    { q: debounced, limit: 12 },
    { enabled: debounced.length > 0 },
  );
  const hubQ = trpc.graph.searchNodes.useQuery({ q: 'a', limit: 1 });
  const subQ = trpc.graph.getSubgraph.useQuery(
    { centerIri: browseCenter ?? '', depth, limit: 140 },
    { enabled: !!browseCenter },
  );

  const [searchParams] = useSearchParams();
  const linkedIri = searchParams.get('iri');
  const linkedSparql = searchParams.get('sparql');
  const [lastLinkedIri, setLastLinkedIri] = useState<string | null>(null);
  const [lastLinkedSparql, setLastLinkedSparql] = useState<string | null>(null);

  if (linkedIri && linkedIri !== lastLinkedIri) {
    setLastLinkedIri(linkedIri);
    setBrowseCenter(linkedIri);
    setSelectedIri(linkedIri);
    setDrawerIri(linkedIri);
  }

  if (linkedSparql && linkedSparql !== lastLinkedSparql) {
    setLastLinkedSparql(linkedSparql);
    setSparqlText(linkedSparql);
    setActivePresetLabel('Dashboard shortcut');
  }

  if (!browseCenter && !linkedIri && hubQ.data?.[0]) {
    setBrowseCenter(hubQ.data[0].iri);
  }

  const persistHistory = (entries: HistoryEntry[]) => {
    setHistory(entries);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(entries));
    } catch {
      /* storage unavailable */
    }
  };

  const pushHistory = (label: string, sparql: string) => {
    const entry = createHistoryEntry(label, sparql);
    persistHistory([entry, ...history].slice(0, 40));
  };

  const runSparql = async (queryToRun: string, label = activePresetLabel) => {
    setExecError(null);
    setRunningQuery(true);
    const t0 = nowMs();
    try {
      const res = await utils.graph.sparqlQuery.fetch({ query: queryToRun });
      setElapsed(Math.max(1, Math.round(nowMs() - t0)));
      const rows = (res.results ?? []) as Record<string, unknown>[];
      setExec({
        columns: res.variables ?? [],
        rows,
        subgraph: { nodes: [], edges: [] },
        intent: label,
      });
      pushHistory(label, queryToRun);

      // Center the graph on the first compact IRI returned in the result set
      const firstIri = rows
        .flatMap((r) => Object.values(r))
        .find((v): v is string => typeof v === 'string' && /^[a-z][a-z0-9]{1,5}:\S+$/.test(v));
      if (firstIri) {
        setBrowseCenter(firstIri);
        setSelectedIri(firstIri);
      }
    } catch (err) {
      setExec(null);
      setExecError(err instanceof Error ? err.message : 'Query refused');
    } finally {
      setRunningQuery(false);
    }
  };

  const restore = (entry: HistoryEntry) => {
    if (!entry.sparql) return;
    setSparqlText(entry.sparql);
    setActivePresetLabel(entry.question);
    void runSparql(entry.sparql, entry.question);
  };

  /* ── Tour waypoints from real stats ─────────────────────────── */
  const waypoints = useMemo<Waypoint[]>(() => {
    const bm = stats.data?.byModule;
    const n = (k: string) => bm?.[k]?.nodes ?? 0;
    return [
      { module: 'hr', caption: `${n('hr')} people, contracts & org units` },
      { module: 'legal', caption: `${n('legal')} contracts, clauses & jurisdictions` },
      { module: 'compliance', caption: `${n('compliance')} policies, controls & findings` },
      { module: 'finance', caption: `${n('finance')} transactions, vendors & cost centers` },
      { module: 'logistics', caption: `${n('logistics')} shipments, routes & carriers` },
      { module: null, caption: `the full Acme graph — ${stats.data?.totals.nodes ?? '…'} nodes · ${stats.data?.totals.edges ?? '…'} edges` },
    ];
  }, [stats.data]);

  useEffect(() => {
    if (!tourOn) return;
    const iv = setInterval(() => {
      setTourIdx((i) => (i + 1) % waypoints.length);
      setFocusSignal((s) => s + 1);
    }, 3400);
    return () => clearInterval(iv);
  }, [tourOn, waypoints.length]);

  const focusModule = tourOn ? waypoints[tourIdx]?.module ?? null : null;

  /* ── Canvas data ─── */
  const canvasData = useMemo(() => {
    const src = subQ.data ?? null;
    if (!src) return { nodes: [] as ExplorerNode[], edges: [] as ExplorerEdge[] };
    const nodes = (src.nodes as ExplorerNode[]).filter(
      (n) => !hidden.has(MODULE_KEYS.has(n.moduleKey) ? (n.moduleKey as ModuleKey) : 'custom'),
    );
    const ids = new Set(nodes.map((n) => n.id));
    const edges = (src.edges as ExplorerEdge[]).filter((e) => ids.has(e.fromNodeId) && ids.has(e.toNodeId));
    return { nodes, edges };
  }, [subQ.data, hidden]);

  const toggleModule = (k: ModuleKey) => {
    setHidden((h) => {
      const next = new Set(h);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  };

  const openNode = (iri: string) => {
    setSelectedIri(iri);
    setDrawerIri(iri);
  };

  const navigateNode = (iri: string) => {
    setDrawerIri(iri);
    setSelectedIri(iri);
    setBrowseCenter(iri);
  };

  const communityChips = MODULES.map((m) => ({
    m,
    count: stats.data?.byModule?.[m.key]?.nodes ?? 0,
  }));

  return (
    <div className="-m-4 flex h-[calc(100dvh-3.5rem)] md:-m-6 flex-col lg:-m-8">
      {/* Top bar — Read-only SPARQL 1.1 preset selector */}
      <div className="border-b border-border-hairline bg-bg-panel/90 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Code2 className="size-4 text-iris-bright" />
              <span className="font-display text-[14px] font-semibold text-text-primary">
                Knowledge Graph Explorer &amp; Read-Only SPARQL 1.1
              </span>
              <span className="rounded-full border border-ok/40 bg-ok/10 px-2 py-0.5 font-mono text-[10px] text-ok">
                isReadOnlySparql enforced
              </span>
            </div>
            <span className="font-mono text-[11px] text-text-muted">
              {stats.data?.totals.nodes?.toLocaleString() ?? '…'} nodes · {stats.data?.totals.edges?.toLocaleString() ?? '…'} edges in Oxigraph
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {SPARQL_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setSparqlText(p.sparql);
                  setActivePresetLabel(p.label);
                  void runSparql(p.sparql, p.label);
                }}
                title={p.description}
                className={cn(
                  'rounded-full border px-2.5 py-1 font-mono text-[11px] transition-colors',
                  activePresetLabel === p.label
                    ? 'border-iris/50 bg-iris/15 text-text-accent'
                    : 'border-border-hairline bg-bg-inset text-text-secondary hover:border-border-glow hover:text-text-primary',
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1">
        {/* History rail */}
        <QueryHistoryRail
          entries={history}
          onRestore={restore}
          onToggleSave={(id) =>
            persistHistory(history.map((e) => (e.id === id ? { ...e, saved: !e.saved } : e)))
          }
        />

        <div className="grid min-h-0 flex-1 grid-cols-1 pl-12 lg:grid-cols-[46%_54%]">
          {/* Left pane — SPARQL editor & results */}
          <div className="min-h-0 space-y-3 overflow-y-auto border-b border-border-hairline p-4 lg:border-b-0 lg:border-r">
            {execError && (
              <div className="rounded-xl border border-risk/40 border-l-2 border-l-risk bg-risk/10 px-4 py-3">
                <div className="flex items-center gap-2 font-mono text-[12px] font-medium text-risk">
                  <ShieldAlert className="size-4" /> Server-side read-only SPARQL guard
                </div>
                <p className="mt-1 font-mono text-[11.5px] leading-relaxed text-risk/80">{execError}</p>
              </div>
            )}

            <QueryEditor
              sparql={sparqlText}
              onSparqlChange={setSparqlText}
              onRun={() => void runSparql(sparqlText, 'Custom SPARQL')}
              running={runningQuery}
            />

            <ResultsPanel
              exec={exec}
              running={runningQuery}
              elapsedMs={elapsed}
              execError={null}
              onSelectIri={(iri) => {
                setSelectedIri(iri);
                setBrowseCenter(iri);
              }}
              onOpenNode={openNode}
            />
          </div>

          {/* Right pane — living graph canvas */}
          <div className="relative min-h-[420px] lg:min-h-0">
            <div className="absolute left-3 right-3 top-3 z-20 flex flex-wrap items-center gap-2">
              <div className="relative">
                <div className="flex h-8 items-center gap-2 rounded-lg border border-border-hairline bg-bg-panel/90 px-2.5 backdrop-blur">
                  <Search className="size-3.5 text-text-muted" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search nodes…"
                    className="w-40 bg-transparent font-mono text-[11.5px] text-text-primary outline-none placeholder:text-text-muted"
                  />
                  {search && (
                    <button type="button" onClick={() => setSearch('')} aria-label="Clear search" className="text-text-muted hover:text-text-primary">
                      <X className="size-3" />
                    </button>
                  )}
                </div>
                {debounced && searchQ.data && (
                  <div className="absolute left-0 top-9 z-20 max-h-64 w-72 overflow-auto rounded-lg border border-border-hairline bg-bg-panel-raised shadow-xl">
                    {searchQ.data.length === 0 && (
                      <div className="px-3 py-2.5 font-mono text-[11px] text-text-muted">no nodes match “{debounced}”</div>
                    )}
                    {searchQ.data.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          setBrowseCenter(n.iri);
                          setSelectedIri(n.iri);
                          setSearch('');
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-bg-panel"
                      >
                        <span
                          className="size-2 shrink-0 rounded-full"
                          style={{ backgroundColor: getModule(MODULE_KEYS.has(n.moduleKey) ? (n.moduleKey as ModuleKey) : 'custom').color }}
                        />
                        <span className="min-w-0 flex-1 truncate text-[12px] text-text-primary">{n.label}</span>
                        <span className="shrink-0 font-mono text-[9.5px] text-text-muted">{n.classIri}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Depth toggle */}
              <div className="flex overflow-hidden rounded-lg border border-border-hairline bg-bg-panel/90 backdrop-blur">
                {([1, 2] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDepth(d)}
                    className={cn(
                      'px-2 py-1.5 font-mono text-[10px] transition-colors',
                      depth === d ? 'bg-iris/15 text-text-accent' : 'text-text-muted hover:text-text-secondary',
                    )}
                  >
                    depth {d}
                  </button>
                ))}
              </div>
            </div>

            {/* Floating pill: layout + module toggles + provenance */}
            <div className="absolute left-3 top-14 z-10 flex flex-wrap items-center gap-1.5 rounded-xl border border-border-hairline bg-bg-panel/90 px-2 py-1.5 backdrop-blur">
              {(['force', 'radial', 'hierarchy', 'timeline'] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLayout(l)}
                  className={cn(
                    'rounded-md px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.06em] transition-colors',
                    layout === l ? 'bg-iris/15 text-text-accent' : 'text-text-muted hover:text-text-secondary',
                  )}
                >
                  {l}
                </button>
              ))}
              <span className="mx-1 h-4 w-px bg-border-hairline" />
              {communityChips.map(({ m, count }) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => toggleModule(m.key)}
                  className={cn('transition-opacity duration-200', hidden.has(m.key) && 'opacity-30')}
                  title={`${m.name} — ${count} nodes`}
                >
                  <ModuleBadge module={m.key} />
                </button>
              ))}
              <span className="mx-1 h-4 w-px bg-border-hairline" />
              <button
                type="button"
                onClick={() => setFlow((f) => !f)}
                className={cn(
                  'rounded-md px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.06em] transition-colors',
                  flow ? 'bg-info/15 text-info' : 'text-text-muted hover:text-text-secondary',
                )}
              >
                provenance
              </button>
            </div>

            {/* Tour button */}
            <button
              type="button"
              onClick={() => {
                if (tourOn) {
                  setTourOn(false);
                } else {
                  setTourIdx(0);
                  setTourOn(true);
                  setFocusSignal((s) => s + 1);
                }
              }}
              className="absolute bottom-3 left-12 z-10 ml-10 flex items-center gap-1.5 rounded-lg border border-border-hairline bg-bg-panel/90 px-2.5 py-2 font-mono text-[10px] text-text-secondary backdrop-blur transition-colors hover:border-border-glow hover:text-text-primary"
            >
              {tourOn ? <Square className="size-3" /> : <Play className="size-3" />}
              {tourOn ? 'stop tour' : 'cinematic tour'}
            </button>

            {/* Tour caption */}
            <AnimatePresence>
              {tourOn && waypoints[tourIdx] && (
                <motion.div
                  key={tourIdx}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.4 }}
                  className="absolute bottom-16 left-1/2 z-10 -translate-x-1/2 rounded-lg border border-border-hairline bg-bg-void/85 px-3 py-1.5 font-mono text-[11px] text-text-secondary backdrop-blur"
                >
                  <span className="text-iris-bright">{tourIdx + 1}/{waypoints.length}</span>{' '}
                  {waypoints[tourIdx].caption}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Canvas */}
            {canvasData.nodes.length > 0 ? (
              <ExplorerGraph
                nodes={canvasData.nodes}
                edges={canvasData.edges}
                className="absolute inset-0"
                layout={layout}
                provenanceFlow={flow}
                focusModule={focusModule}
                focusSignal={focusSignal}
                selectedIri={selectedIri}
                onNodeClick={openNode}
              />
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-bg-void">
                {subQ.isLoading || hubQ.isLoading ? (
                  <>
                    <Loader2 className="size-5 animate-spin text-iris-bright" />
                    <span className="font-mono text-[12px] text-text-muted">loading the living graph …</span>
                  </>
                ) : (
                  <>
                    <motion.img
                      src="/empty-graph.svg"
                      alt=""
                      className="size-20 opacity-80"
                      animate={{ y: [0, -4, 0] }}
                      transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
                    />
                    <span className="font-mono text-[12px] text-text-muted">
                      Search for a node above, or run a SPARQL query to explore the graph.
                    </span>
                  </>
                )}
              </div>
            )}

            {/* Community count legend */}
            <div className="absolute right-3 top-3 z-10 hidden flex-col items-end gap-1 xl:flex">
              {communityChips.map(({ m, count }) => (
                <span key={m.key} className="font-mono text-[9.5px] uppercase tracking-[0.08em]" style={{ color: m.color }}>
                  {m.label} · {count}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Node drawer */}
      <NodeDrawer iri={drawerIri} onClose={() => setDrawerIri(null)} onNavigate={navigateNode} />
    </div>
  );
}
