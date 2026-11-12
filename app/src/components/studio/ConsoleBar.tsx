import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, ChevronRight, ChevronUp, Cpu, Crosshair, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { StatusDot } from '@/components/ui/status-dot';
import { IRIChip } from '@/components/ui/iri-chip';
import type {
  ExplainableJustificationNode,
  ExplainableShaclReport,
  ReasonerResult,
} from './studio-utils';

export interface ConsoleBarProps {
  result: ReasonerResult | null;
  shaclReport: ExplainableShaclReport | null;
  running: boolean;
  lastRunAt: Date | null;
  showInferred: boolean;
  onToggleInferred: (v: boolean) => void;
  onLocate: (iri: string) => void;
}

function now(): string {
  return new Date().toTimeString().slice(0, 8);
}

function JustificationTreeView({
  node,
  depth = 0,
}: {
  node: ExplainableJustificationNode;
  depth?: number;
}) {
  return (
    <div className={cn('space-y-1', depth > 0 && 'ml-3.5 border-l border-border-hairline/70 pl-2.5')}>
      <div className="flex flex-wrap items-baseline gap-1.5 font-mono text-[10.5px]">
        <span className="rounded bg-bg-panel px-1 py-0.5 text-[9.5px] uppercase tracking-wider text-text-accent">
          {node.kind}
        </span>
        <span className="font-medium text-text-primary">{node.label}</span>
        <span className="text-text-muted">— {node.detail}</span>
      </div>
      {node.children?.map((child, idx) => (
        <JustificationTreeView key={idx} node={child} depth={depth + 1} />
      ))}
    </div>
  );
}

/**
 * ConsoleBar — 40px bottom bar (expandable to 260px) with Explainable SHACL
 * validation (justification tree, signature, explanation, remediation) and
 * OWL-RL reasoner log.
 */
export function ConsoleBar({
  result,
  shaclReport,
  running,
  lastRunAt,
  showInferred,
  onToggleInferred,
  onLocate,
}: ConsoleBarProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'validation' | 'reasoner'>('validation');
  const [expandedViolation, setExpandedViolation] = useState<string | null>(null);

  const shaclViolations = shaclReport?.violations ?? [];
  const reasonerIssues = result?.issues.length ?? 0;
  const warnings = result?.warnings.length ?? 0;
  const inferences = result?.inferredSubClassOf.length ?? 0;
  const ok = (result ? result.consistent : true) && shaclViolations.length === 0;

  return (
    <div className="shrink-0 border-t border-border-hairline bg-bg-panel">
      {/* collapsed row */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex h-10 w-full items-center gap-3 px-4 text-left transition-colors hover:bg-bg-panel-raised/50"
      >
        <StatusDot status={running ? 'info' : ok ? 'ok' : 'warn'} pulse={running} />
        <span className="text-[12.5px] text-text-secondary">
          {running
            ? 'Validation & reasoner running…'
            : shaclReport || result
              ? `${shaclViolations.length} SHACL violation${shaclViolations.length === 1 ? '' : 's'} · ${reasonerIssues} ontology issue${reasonerIssues === 1 ? '' : 's'} · ${warnings} warning${warnings === 1 ? '' : 's'}`
              : 'Press "Validate" or "Run reasoner" in the toolbar to inspect SHACL justifications & OWL-RL inferences'}
        </span>
        <span className="ml-auto hidden items-center gap-2 font-mono text-[10.5px] text-text-muted sm:flex">
          <Cpu className="size-3" />
          {result ? result.reasoner.split(' ')[0] : 'oxigraph-owl-rl'}
          {lastRunAt && ` · last run ${lastRunAt.toTimeString().slice(0, 5)}`}
          {result && ` · ${inferences} inferences`}
        </span>
        {open ? <ChevronDown className="size-3.5 text-text-muted" /> : <ChevronUp className="size-3.5 text-text-muted" />}
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0 }}
            animate={{ height: 260 }}
            exit={{ height: 0 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="flex h-[260px] flex-col border-t border-border-hairline">
              {/* tabs */}
              <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border-hairline px-3">
                {(
                  [
                    {
                      key: 'validation',
                      label: `Explainable SHACL (${shaclViolations.length})`,
                      icon: ShieldCheck,
                    },
                    { key: 'reasoner', label: 'OWL-RL Reasoner', icon: Cpu },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setTab(t.key)}
                    className={cn(
                      'flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] transition-colors',
                      tab === t.key ? 'bg-bg-panel-raised text-text-accent' : 'text-text-muted hover:text-text-primary',
                    )}
                  >
                    <t.icon className="size-3" /> {t.label}
                  </button>
                ))}
                {tab === 'reasoner' && result && (
                  <label className="ml-auto flex cursor-pointer items-center gap-2 font-mono text-[10.5px] text-text-secondary">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={showInferred}
                      onClick={() => onToggleInferred(!showInferred)}
                      className={cn('h-3.5 w-6 rounded-full p-px transition-colors', showInferred ? 'bg-ok' : 'bg-border-hairline')}
                    >
                      <span className={cn('block size-3 rounded-full bg-text-primary transition-transform', showInferred && 'translate-x-2.5')} />
                    </button>
                    Show inferred on canvas
                  </label>
                )}
              </div>

              {/* body */}
              <div className="min-h-0 flex-1 overflow-y-auto p-2">
                {tab === 'validation' ? (
                  !shaclReport ? (
                    <p className="px-2 py-4 text-center font-mono text-[11.5px] text-text-muted">
                      No SHACL validation run yet — press “Validate” in the toolbar.
                    </p>
                  ) : shaclViolations.length === 0 ? (
                    <p className="px-2 py-4 text-center font-mono text-[11.5px] text-ok">
                      ✓ Conforms — 0 SHACL violations across {shaclReport.shapesCount} active shapes ({shaclReport.dataTriplesCount} triples)
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {shaclViolations.map((v, i) => {
                        const isExpanded = expandedViolation === `${v.signature}-${i}`;
                        return (
                          <div
                            key={`${v.signature}-${i}`}
                            className="rounded-md border border-border-hairline bg-bg-inset/70 p-2"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedViolation(isExpanded ? null : `${v.signature}-${i}`)
                                }
                                className="flex items-center gap-1 font-mono text-[11px] text-text-accent hover:underline"
                              >
                                <ChevronRight
                                  className={cn('size-3.5 transition-transform', isExpanded && 'rotate-90')}
                                />
                                {v.focusLabel ?? v.focusNode}
                              </button>
                              <IRIChip iri={v.resultPath} />
                              <span className="rounded bg-risk/15 px-1.5 py-0.5 font-mono text-[9.5px] text-risk">
                                {v.severity}
                              </span>
                              <span
                                className="font-mono text-[10px] text-text-muted"
                                title={`Canonical SHA-256 signature: ${v.signature}`}
                              >
                                sig:{v.signature.slice(0, 12)}…
                              </span>
                              <span className="min-w-0 flex-1 truncate text-[12px] text-text-secondary">
                                {v.message}
                              </span>
                              <button
                                type="button"
                                onClick={() => onLocate(v.sourceShape.replace(/Shape$/, ''))}
                                className="flex shrink-0 items-center gap-1 rounded border border-border-hairline px-1.5 py-0.5 font-mono text-[10px] text-text-accent transition-colors hover:border-border-glow"
                              >
                                <Crosshair className="size-2.5" /> Shape
                              </button>
                            </div>
                            {isExpanded && (
                              <div className="mt-2 space-y-2 border-t border-border-hairline/70 pt-2 text-[11.5px]">
                                <div className="grid gap-2 md:grid-cols-2">
                                  <div className="rounded border border-border-hairline bg-bg-panel p-2">
                                    <div className="mb-0.5 font-mono text-[9.5px] uppercase tracking-wider text-text-muted">
                                      Explanation
                                    </div>
                                    <p className="text-text-secondary">{v.explanation}</p>
                                  </div>
                                  <div className="rounded border border-border-hairline bg-bg-panel p-2">
                                    <div className="mb-0.5 font-mono text-[9.5px] uppercase tracking-wider text-ok">
                                      Remediation
                                    </div>
                                    <p className="text-text-secondary">{v.remediation}</p>
                                  </div>
                                </div>
                                <div className="rounded border border-border-hairline bg-bg-panel p-2">
                                  <div className="mb-1 flex items-center justify-between font-mono text-[9.5px] uppercase tracking-wider text-text-muted">
                                    <span>Justification Tree</span>
                                    <span>SHA-256: {v.signature}</span>
                                  </div>
                                  <JustificationTreeView node={v.justificationTree} />
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : !result ? (
                  <p className="px-2 py-4 text-center font-mono text-[11.5px] text-text-muted">
                    No reasoner run yet — press “Run reasoner” in the toolbar.
                  </p>
                ) : (
                  <div className="space-y-0.5 font-mono text-[11.5px]">
                    <AnimatePresence initial={false}>
                      {[`[${lastRunAt ? lastRunAt.toTimeString().slice(0, 8) : now()}] ${result.reasoner}`]
                        .concat(result.log)
                        .map((line, i) => (
                          <motion.div
                            key={`${i}-${line}`}
                            initial={{ opacity: 0, y: -8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.25, delay: i * 0.04 }}
                            className={cn(
                              'px-2 py-0.5',
                              line.startsWith('inferred')
                                ? 'text-info'
                                : line.startsWith('consistent')
                                  ? result.consistent
                                    ? 'text-ok'
                                    : 'text-risk'
                                  : 'text-text-secondary',
                            )}
                          >
                            {i === 0 ? line : `[${lastRunAt ? lastRunAt.toTimeString().slice(0, 8) : now()}] ${line}`}
                          </motion.div>
                        ))}
                    </AnimatePresence>
                    <div className="px-2 pt-1 text-text-muted">
                      {result.classesClassified} classes classified · {result.durationMs}ms ·{' '}
                      {result.consistent ? 'consistent: true' : 'consistent: false'} ·{' '}
                      {result.inferredSubClassOf.length} inferred subclass links (log shows first 12)
                    </div>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default ConsoleBar;
