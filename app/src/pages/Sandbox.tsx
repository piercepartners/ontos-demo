import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  FileDown,
  FlaskConical,
  GitBranch,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Table2,
  Trash2,
  Waypoints,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { getModule } from '@/lib/modules';
import {
  extractOntologyFromText,
  MAX_INPUT_CHARS,
  SANDBOX_PRESETS,
  type SandboxGraphNode,
} from '@/lib/textToOntology';
import { GraphCanvas, type GraphEdge, type GraphNode } from '@/components/graph/GraphCanvas';
import { IRIChip } from '@/components/ui/iri-chip';
import { StatusDot } from '@/components/ui/status-dot';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { downloadText } from '@/components/studio/studio-utils';

export default function Sandbox() {
  const [activePresetId, setActivePresetId] = useState<string>(SANDBOX_PRESETS[0].id);
  const [text, setText] = useState<string>(SANDBOX_PRESETS[0].text);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const result = useMemo(() => extractOntologyFromText(text), [text]);

  const canvasNodes: GraphNode[] = useMemo(
    () =>
      result.graph.nodes.map((n) => ({
        id: n.id,
        label: n.label,
        module: n.module,
        glyph: n.glyph,
        size: n.size,
      })),
    [result.graph.nodes],
  );

  const canvasEdges: GraphEdge[] = useMemo(
    () =>
      result.graph.edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.label,
      })),
    [result.graph.edges],
  );

  const selectedNode: SandboxGraphNode | null = useMemo(() => {
    if (!selectedNodeId) return null;
    return result.graph.nodes.find((n) => n.id === selectedNodeId) ?? null;
  }, [result.graph.nodes, selectedNodeId]);

  const selectedInstance = useMemo(() => {
    if (!selectedNode || selectedNode.kind !== 'instance') return null;
    return result.instances.find((i) => i.iri === selectedNode.iri) ?? null;
  }, [result.instances, selectedNode]);

  const selectPreset = (presetId: string) => {
    const preset = SANDBOX_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(preset.id);
    setText(preset.text);
    setSelectedNodeId(null);
  };

  const handleCopyTurtle = async () => {
    if (!result.turtle) return;
    try {
      await navigator.clipboard.writeText(result.turtle);
      setCopied(true);
      toast.success('Copied W3C Turtle to clipboard');
      setTimeout(() => setCopied(false), 1400);
    } catch {
      toast.error('Clipboard copy unavailable in this browser context');
    }
  };

  const handleExportTurtle = () => {
    if (!result.turtle) return;
    downloadText('ontos-sandbox-ontology.ttl', result.turtle, 'text/turtle');
    toast.success('Downloaded ontos-sandbox-ontology.ttl');
  };

  const turtleLines = result.turtle ? result.turtle.split('\n') : [];

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 rounded-full border border-iris/30 bg-iris/10 px-3 py-1 font-mono text-[11px] text-text-accent">
            <FlaskConical className="size-3.5" />
            <span>Client-Side Sandbox · Deterministic · Zero Server Writes · No LLM</span>
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
            Text-to-Ontology Constructor
          </h1>
          <p className="max-w-3xl text-[14px] leading-relaxed text-text-secondary">
            Paste plain-English domain rules, entities, and operational facts below to see how Ontos structures
            unstructured prose into an OWL class hierarchy, typed properties, SHACL validation shapes, live conformance
            checks, and W3C Turtle entirely inside your browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => selectPreset(activePresetId)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-hairline bg-bg-panel px-3 py-1.5 text-[12px] text-text-secondary transition-colors hover:border-border-glow hover:text-text-primary"
          >
            <RotateCcw className="size-3.5" />
            Reset Preset
          </button>
          <button
            type="button"
            onClick={() => {
              setText('');
              setSelectedNodeId(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-hairline bg-bg-panel px-3 py-1.5 text-[12px] text-text-secondary transition-colors hover:border-risk/40 hover:text-risk"
          >
            <Trash2 className="size-3.5" />
            Clear
          </button>
        </div>
      </div>

      {/* Live KPI strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'OWL Classes', value: result.stats.classCount, accent: 'text-iris-bright' },
          { label: 'Properties', value: result.stats.propertyCount, accent: 'text-module-logistics' },
          { label: 'Instances', value: result.stats.instanceCount, accent: 'text-module-twin' },
          { label: 'SHACL Rules', value: result.stats.shaclRuleCount, accent: 'text-module-legal' },
          {
            label: 'Violations',
            value: result.stats.shaclViolationCount,
            accent: result.stats.shaclViolationCount > 0 ? 'text-risk' : 'text-ok',
          },
          { label: 'RDF Triples', value: result.stats.tripleCount, accent: 'text-text-primary' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-border-hairline bg-bg-panel px-4 py-3"
          >
            <div className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
              {kpi.label}
            </div>
            <div className={cn('mt-1 font-display text-2xl font-bold tabular-nums', kpi.accent)}>
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Preset selector */}
      <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
        {SANDBOX_PRESETS.map((preset) => {
          const active = activePresetId === preset.id && text === preset.text;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => selectPreset(preset.id)}
              className={cn(
                'flex flex-col items-start rounded-xl border p-3.5 text-left transition-all',
                active
                  ? 'border-iris/60 bg-iris/10 shadow-[0_0_24px_-12px_rgba(99,102,241,0.7)]'
                  : 'border-border-hairline bg-bg-panel hover:border-border-glow hover:bg-bg-panel-raised',
              )}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-text-primary">{preset.title}</span>
                <span className="rounded-full border border-border-hairline bg-bg-inset px-2 py-0.5 font-mono text-[10px] text-text-muted">
                  {preset.domain}
                </span>
              </div>
              <p className="mt-1.5 text-[12px] leading-snug text-text-secondary">{preset.summary}</p>
            </button>
          );
        })}
      </div>

      {/* Main workspace split */}
      <div className="grid gap-6 xl:grid-cols-12">
        {/* Left: Input + Pipeline Trace */}
        <div className="flex flex-col gap-4 xl:col-span-5">
          <div className="flex flex-col overflow-hidden rounded-xl border border-border-hairline bg-bg-panel">
            <div className="flex items-center justify-between border-b border-border-hairline px-4 py-2.5">
              <div className="flex items-center gap-2">
                <StatusDot status={result.status === 'ok' ? 'ok' : 'warn'} pulse={false} />
                <span className="text-[12.5px] font-medium text-text-primary">Source Domain Text</span>
              </div>
              <span
                className={cn(
                  'font-mono text-[11px] tabular-nums',
                  text.length > MAX_INPUT_CHARS ? 'text-risk' : 'text-text-muted',
                )}
              >
                {text.length.toLocaleString('en-US')} / {MAX_INPUT_CHARS.toLocaleString('en-US')} chars ·{' '}
                {result.stats.sentenceCount} sentences
              </span>
            </div>

            <div className="p-3">
              <Textarea
                aria-label="Domain text input"
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={11}
                spellCheck={false}
                placeholder={`Paste plain-English statements, one per line. Examples:\nEvery ColdChainZone is a type of StorageZone.\nEvery ColdChainZone must maintain a temperature between 2 and 6 C.\nColdChainZone Zone-B4 has temperature 7.8 C.`}
                className="min-h-[240px] resize-y border-border-hairline bg-bg-inset font-mono text-[12.5px] leading-relaxed text-text-primary placeholder:text-text-muted/60 focus-visible:ring-iris"
              />
            </div>

            {result.error && (
              <div className="mx-3 mb-3 flex items-start gap-2.5 rounded-lg border border-warn/40 bg-warn/10 px-3 py-2.5 text-[12.5px] text-warn">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <span>{result.error}</span>
              </div>
            )}

            <div className="border-t border-border-hairline bg-bg-inset/50 px-4 py-2.5 text-[11.5px] text-text-muted">
              Supported patterns: taxonomy (<code className="text-text-secondary">Every X is a type of Y</code>),
              relations (<code className="text-text-secondary">A contains / pays / references / monitors B</code>),
              attributes (<code className="text-text-secondary">X has temperature 7.8 C</code>), and SHACL rules (
              <code className="text-text-secondary">must maintain ... between A and B</code>,{' '}
              <code className="text-text-secondary">must have at least one ...</code>,{' '}
              <code className="text-text-secondary">status must be one of ...</code>).
            </div>
          </div>

          {/* Transparent step-by-step sentence trace */}
          <div className="flex flex-col overflow-hidden rounded-xl border border-border-hairline bg-bg-panel">
            <div className="flex items-center justify-between border-b border-border-hairline px-4 py-2.5">
              <span className="flex items-center gap-2 text-[12.5px] font-medium text-text-primary">
                <GitBranch className="size-3.5 text-iris" />
                Sentence-by-Sentence Construction Trace
              </span>
              <span className="font-mono text-[11px] text-text-muted">
                {result.sentences.length} step{result.sentences.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="max-h-[300px] divide-y divide-border-hairline overflow-y-auto">
              {result.sentences.length === 0 ? (
                <p className="p-4 text-[12.5px] text-text-muted">
                  Enter statements above to inspect how each sentence maps to OWL classes, properties, and SHACL rules.
                </p>
              ) : (
                result.sentences.map((s) => (
                  <div key={s.id} className="space-y-1 px-4 py-2.5">
                    <div className="flex items-start gap-2">
                      <span className="mt-0.5 shrink-0 rounded bg-bg-inset px-1.5 py-0.5 font-mono text-[10px] font-semibold text-iris-bright">
                        {s.id}
                      </span>
                      <span className="text-[12.5px] text-text-primary">{s.text}</span>
                    </div>
                    <div className="pl-7 space-y-0.5">
                      {s.extractions.map((ext, idx) => (
                        <div key={idx} className="font-mono text-[11px] text-text-secondary">
                          → {ext}
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right: Tabbed Ontology Inspector */}
        <div className="flex flex-col xl:col-span-7">
          <Tabs defaultValue="graph" className="flex h-full flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
              <TabsList className="border border-border-hairline bg-bg-panel">
                <TabsTrigger value="graph" className="gap-1.5 text-[12.5px]">
                  <Waypoints className="size-3.5" />
                  Live Graph
                </TabsTrigger>
                <TabsTrigger value="schema" className="gap-1.5 text-[12.5px]">
                  <Table2 className="size-3.5" />
                  Schema & Entities
                </TabsTrigger>
                <TabsTrigger value="shacl" className="gap-1.5 text-[12.5px]">
                  {result.stats.shaclViolationCount > 0 ? (
                    <ShieldAlert className="size-3.5 text-risk" />
                  ) : (
                    <ShieldCheck className="size-3.5 text-ok" />
                  )}
                  SHACL Checks
                  {result.shaclFindings.length > 0 && (
                    <span
                      className={cn(
                        'ml-1 rounded-full px-1.5 py-0 font-mono text-[10px]',
                        result.stats.shaclViolationCount > 0
                          ? 'bg-risk/15 text-risk'
                          : 'bg-ok/15 text-ok',
                      )}
                    >
                      {result.stats.shaclViolationCount > 0
                        ? `${result.stats.shaclViolationCount} fail`
                        : `${result.stats.shaclPassCount} ok`}
                    </span>
                  )}
                </TabsTrigger>
                <TabsTrigger value="turtle" className="gap-1.5 text-[12.5px]">
                  <Code2 className="size-3.5" />
                  W3C Turtle (.ttl)
                </TabsTrigger>
              </TabsList>
            </div>

            {/* Tab 1: Interactive Cytoscape Graph */}
            <TabsContent value="graph" className="mt-0 flex flex-1 flex-col gap-3">
              {canvasNodes.length === 0 ? (
                <div className="flex min-h-[460px] items-center justify-center rounded-xl border border-border-hairline bg-bg-panel p-8 text-center">
                  <div className="max-w-sm space-y-2">
                    <Waypoints className="mx-auto size-8 text-text-muted/50" />
                    <p className="text-[13.5px] font-medium text-text-primary">No ontology graph constructed yet</p>
                    <p className="text-[12.5px] text-text-muted">
                      Pick one of the presets above or paste statements describing classes, relationships, and rules.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <GraphCanvas
                    nodes={canvasNodes}
                    edges={canvasEdges}
                    onNodeClick={(id) => setSelectedNodeId(id)}
                    className="h-[460px] w-full"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-hairline bg-bg-panel px-4 py-3 text-[12px]">
                    <div className="flex flex-wrap items-center gap-3 text-text-secondary">
                      <span className="font-mono text-[11px] text-text-muted">Legend:</span>
                      <span>Large circle = OWL Class</span>
                      <span>·</span>
                      <span>Small circle = Named Individual</span>
                      <span>·</span>
                      <span className="font-mono">hollow arrow = rdfs:subClassOf</span>
                      <span>·</span>
                      <span className="font-mono">dotted = rdf:type</span>
                    </div>
                  </div>

                  {selectedNode && (
                    <div className="rounded-xl border border-iris/40 bg-bg-panel p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="inline-block size-2.5 rounded-full"
                            style={{ backgroundColor: getModule(selectedNode.module).color }}
                          />
                          <span className="text-[14px] font-semibold text-text-primary">{selectedNode.label}</span>
                          <span className="rounded border border-border-hairline bg-bg-inset px-1.5 py-0.5 font-mono text-[10px] uppercase text-text-secondary">
                            {selectedNode.kind === 'class' ? 'owl:Class' : 'owl:NamedIndividual'}
                          </span>
                        </div>
                        <IRIChip iri={selectedNode.iri} />
                      </div>
                      <div className="mt-2 flex flex-wrap gap-4 font-mono text-[11.5px] text-text-secondary">
                        {selectedNode.parentOrType && (
                          <span>
                            {selectedNode.kind === 'class' ? 'rdfs:subClassOf' : 'rdf:type'}:{' '}
                            <strong className="text-text-primary">{selectedNode.parentOrType}</strong>
                          </span>
                        )}
                        <span>
                          Provenance: <strong className="text-iris-bright">{selectedNode.sourceSentenceIds.join(', ')}</strong>
                        </span>
                      </div>
                      {selectedInstance && selectedInstance.attributes.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {selectedInstance.attributes.map((a, idx) => (
                            <span
                              key={idx}
                              className="rounded-md border border-border-hairline bg-bg-inset px-2 py-1 font-mono text-[11px] text-text-primary"
                            >
                              {a.propertyLabel}: {a.value}
                              {a.unit ? ` ${a.unit}` : ''} <span className="text-text-muted">({a.datatype})</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </TabsContent>

            {/* Tab 2: Structured Schema & Entities */}
            <TabsContent value="schema" className="mt-0 space-y-4">
              {/* Classes */}
              <div className="overflow-hidden rounded-xl border border-border-hairline bg-bg-panel">
                <div className="border-b border-border-hairline px-4 py-2.5 text-[12.5px] font-medium text-text-primary">
                  Extracted OWL Classes ({result.classes.length})
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[12.5px]">
                    <thead className="border-b border-border-hairline bg-bg-inset/60 font-mono text-[10.5px] uppercase text-text-muted">
                      <tr>
                        <th className="px-4 py-2">Class IRI</th>
                        <th className="px-4 py-2">Superclass (rdfs:subClassOf)</th>
                        <th className="px-4 py-2">Domain Hue</th>
                        <th className="px-4 py-2">Source</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-hairline">
                      {result.classes.map((c) => {
                        const mod = getModule(c.moduleKey);
                        return (
                          <tr key={c.iri} className="hover:bg-bg-panel-raised/50">
                            <td className="px-4 py-2 font-mono text-text-primary">{c.iri}</td>
                            <td className="px-4 py-2 font-mono text-text-secondary">{c.parentIri ?? 'owl:Thing'}</td>
                            <td className="px-4 py-2">
                              <span
                                className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px]"
                                style={{
                                  borderColor: `${mod.color}40`,
                                  backgroundColor: `${mod.color}15`,
                                  color: mod.color,
                                }}
                              >
                                {mod.label}
                              </span>
                            </td>
                            <td className="px-4 py-2 font-mono text-[11px] text-iris-bright">
                              {c.sourceSentenceIds.join(', ')}
                            </td>
                          </tr>
                        );
                      })}
                      {result.classes.length === 0 && (
                        <tr>
                          <td colSpan={4} className="px-4 py-4 text-center text-text-muted">
                            No classes extracted yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Properties */}
              <div className="overflow-hidden rounded-xl border border-border-hairline bg-bg-panel">
                <div className="border-b border-border-hairline px-4 py-2.5 text-[12.5px] font-medium text-text-primary">
                  Extracted Properties ({result.properties.length})
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[12.5px]">
                    <thead className="border-b border-border-hairline bg-bg-inset/60 font-mono text-[10.5px] uppercase text-text-muted">
                      <tr>
                        <th className="px-4 py-2">Property IRI</th>
                        <th className="px-4 py-2">Kind</th>
                        <th className="px-4 py-2">Domain → Range</th>
                        <th className="px-4 py-2">Source</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-hairline">
                      {result.properties.map((p) => (
                        <tr key={p.iri} className="hover:bg-bg-panel-raised/50">
                          <td className="px-4 py-2 font-mono text-text-primary">{p.iri}</td>
                          <td className="px-4 py-2 font-mono text-[11px] text-text-secondary">
                            {p.kind === 'object' ? 'owl:ObjectProperty' : 'owl:DatatypeProperty'}
                          </td>
                          <td className="px-4 py-2 font-mono text-[11.5px] text-text-secondary">
                            {p.domainIri ?? 'rdfs:Resource'} → {p.rangeIri ?? p.datatype ?? 'rdfs:Literal'}
                          </td>
                          <td className="px-4 py-2 font-mono text-[11px] text-iris-bright">
                            {p.sourceSentenceIds.join(', ')}
                          </td>
                        </tr>
                      ))}
                      {result.properties.length === 0 && (
                        <tr>
                          <td colSpan={4} className="px-4 py-4 text-center text-text-muted">
                            No properties extracted yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Named Individuals */}
              <div className="overflow-hidden rounded-xl border border-border-hairline bg-bg-panel">
                <div className="border-b border-border-hairline px-4 py-2.5 text-[12.5px] font-medium text-text-primary">
                  Named Individuals ({result.instances.length})
                </div>
                <div className="divide-y divide-border-hairline">
                  {result.instances.map((inst) => (
                    <div key={inst.iri} className="flex flex-col gap-1.5 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[12.5px] font-medium text-text-primary">{inst.iri}</span>
                          <span className="font-mono text-[11px] text-text-muted">rdf:type {inst.classIri}</span>
                        </div>
                        {inst.attributes.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {inst.attributes.map((a, idx) => (
                              <span
                                key={idx}
                                className="rounded bg-bg-inset px-2 py-0.5 font-mono text-[11px] text-text-secondary"
                              >
                                {a.propertyLabel} = {a.value}
                                {a.unit ? ` ${a.unit}` : ''}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <span className="font-mono text-[11px] text-iris-bright">{inst.sourceSentenceIds.join(', ')}</span>
                    </div>
                  ))}
                  {result.instances.length === 0 && (
                    <p className="px-4 py-4 text-center text-[12.5px] text-text-muted">No instances extracted yet.</p>
                  )}
                </div>
              </div>
            </TabsContent>

            {/* Tab 3: SHACL Rules & Live Conformance Evaluation */}
            <TabsContent value="shacl" className="mt-0 space-y-4">
              <div className="overflow-hidden rounded-xl border border-border-hairline bg-bg-panel">
                <div className="flex items-center justify-between border-b border-border-hairline px-4 py-2.5">
                  <span className="text-[12.5px] font-medium text-text-primary">
                    Live Conformance Evaluation ({result.shaclFindings.length} checks)
                  </span>
                  <div className="flex items-center gap-2 font-mono text-[11px]">
                    <span className="text-ok">{result.stats.shaclPassCount} conforming</span>
                    <span className="text-text-muted">·</span>
                    <span className={result.stats.shaclViolationCount > 0 ? 'text-risk' : 'text-text-muted'}>
                      {result.stats.shaclViolationCount} violation{result.stats.shaclViolationCount === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>
                <div className="divide-y divide-border-hairline">
                  {result.shaclFindings.length === 0 ? (
                    <p className="p-4 text-[12.5px] text-text-muted">
                      Add both a rule (e.g., &quot;Every ColdChainZone must maintain a temperature between 2 and 6 C.&quot;)
                      and an instance statement to see live browser-side SHACL checks.
                    </p>
                  ) : (
                    result.shaclFindings.map((f) => {
                      const isViolation = f.status === 'violation';
                      return (
                        <div key={f.id} className="space-y-1.5 px-4 py-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              {isViolation ? (
                                <ShieldAlert className="size-4 shrink-0 text-risk" />
                              ) : (
                                <CheckCircle2 className="size-4 shrink-0 text-ok" />
                              )}
                              <span className="font-mono text-[12.5px] font-medium text-text-primary">
                                {f.focusNodeIri}
                              </span>
                              <span
                                className={cn(
                                  'rounded-full px-2 py-0.5 font-mono text-[10px] uppercase',
                                  isViolation ? 'bg-risk/15 text-risk' : 'bg-ok/15 text-ok',
                                )}
                              >
                                {isViolation ? 'violation' : 'conforms'}
                              </span>
                            </div>
                            <span className="font-mono text-[11px] text-text-muted">
                              Rule {f.ruleSentenceId} · Fact {f.instanceSentenceId}
                            </span>
                          </div>
                          <p className="pl-6 text-[12.5px] text-text-secondary">{f.message}</p>
                          {isViolation && (
                            <p className="pl-6 font-mono text-[11.5px] text-iris-bright">
                              Remediation: {f.remediation}
                            </p>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-border-hairline bg-bg-panel">
                <div className="border-b border-border-hairline px-4 py-2.5 text-[12.5px] font-medium text-text-primary">
                  Synthesized SHACL Shapes ({result.shaclRules.length})
                </div>
                <div className="divide-y divide-border-hairline">
                  {result.shaclRules.map((r) => (
                    <div key={r.id} className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <div className="font-mono text-[12px] text-text-primary">
                          {r.shapeIri} → <span className="text-iris-bright">{r.propertyIri}</span>{' '}
                          <span className="text-text-muted">({r.kind})</span>
                        </div>
                        <div className="text-[12px] text-text-secondary">{r.message}</div>
                      </div>
                      <span className="font-mono text-[11px] text-iris-bright">{r.sourceSentenceId}</span>
                    </div>
                  ))}
                  {result.shaclRules.length === 0 && (
                    <p className="p-4 text-[12.5px] text-text-muted">No SHACL constraints synthesized yet.</p>
                  )}
                </div>
              </div>
            </TabsContent>

            {/* Tab 4: W3C Turtle (.ttl) Output */}
            <TabsContent value="turtle" className="mt-0 flex flex-1 flex-col">
              <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-border-hairline bg-bg-inset">
                <div className="flex h-11 shrink-0 items-center justify-between border-b border-border-hairline px-4">
                  <span className="font-mono text-[11.5px] text-text-muted">
                    ontos-sandbox-ontology.ttl · {result.stats.tripleCount} triples · W3C Turtle
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyTurtle}
                      disabled={!result.turtle}
                      className="flex items-center gap-1 rounded-md border border-border-hairline px-2.5 py-1 text-[11.5px] text-text-secondary transition-colors hover:border-border-glow hover:text-text-primary disabled:opacity-40"
                    >
                      {copied ? <Check className="size-3 text-ok" /> : <Copy className="size-3" />}
                      Copy
                    </button>
                    <button
                      type="button"
                      onClick={handleExportTurtle}
                      disabled={!result.turtle}
                      className="flex items-center gap-1 rounded-md border border-iris/40 bg-iris/10 px-2.5 py-1 text-[11.5px] text-text-accent transition-colors hover:bg-iris/20 disabled:opacity-40"
                    >
                      <FileDown className="size-3" />
                      Export .ttl
                    </button>
                  </div>
                </div>
                <div className="max-h-[520px] flex-1 overflow-auto">
                  {result.turtle ? (
                    <pre className="flex p-4 font-mono text-[12px] leading-relaxed">
                      <span aria-hidden className="select-none pr-4 text-right text-text-muted/50">
                        {turtleLines.map((_, idx) => (
                          <span key={idx} className="block">
                            {idx + 1}
                          </span>
                        ))}
                      </span>
                      <code className="text-text-secondary">{result.turtle}</code>
                    </pre>
                  ) : (
                    <p className="p-4 font-mono text-[12px] text-text-muted">
                      No Turtle generated yet. Paste domain text on the left.
                    </p>
                  )}
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
