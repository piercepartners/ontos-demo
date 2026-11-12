import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BookOpenText, Check, Copy, Loader2, Pencil, Play, ShieldAlert } from 'lucide-react';
import { cn } from '@/lib/utils';
import { explainLine, findWriteOp, highlightQuery } from './highlight';

export interface QueryEditorProps {
  sparql: string;
  onSparqlChange: (v: string) => void;
  onRun: () => void;
  running: boolean;
}

const MONO = 'font-mono text-[13px] leading-[1.65]';

/**
 * QueryEditor — read-only SPARQL 1.1 editor with syntax highlighting,
 * per-line plain-English tooltips, and client + server write-refusal guard.
 */
export function QueryEditor({ sparql, onSparqlChange, onRun, running }: QueryEditorProps) {
  const [editable, setEditable] = useState(true);
  const [explain, setExplain] = useState(false);
  const [copied, setCopied] = useState(false);

  const tokens = useMemo(() => highlightQuery(sparql), [sparql]);
  const lines = useMemo(() => sparql.split('\n'), [sparql]);
  const writeOp = useMemo(() => findWriteOp(sparql), [sparql]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sparql);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      /* clipboard unavailable */
    }
  };

  const chromeBtn =
    'flex items-center gap-1.5 rounded-md border border-border-hairline bg-bg-panel px-2 py-1 font-mono text-[10.5px] text-text-secondary transition-colors duration-150 hover:border-border-glow hover:bg-bg-panel-raised hover:text-text-primary';

  return (
    <div
      className={cn(
        'overflow-hidden rounded-xl border bg-bg-inset transition-colors duration-200',
        writeOp ? 'border-risk/70' : 'border-border-hairline',
      )}
    >
      {/* Chrome: header + actions */}
      <div className="flex items-center gap-2 border-b border-border-hairline bg-bg-panel px-3 py-2">
        <span className="rounded-md bg-iris/15 px-2.5 py-1 font-mono text-[10.5px] uppercase tracking-[0.08em] text-text-accent">
          SPARQL 1.1
        </span>
        <span className="ml-1 hidden font-mono text-[10px] text-text-muted sm:inline">
          Oxigraph W3C SPARQL · read-only guard active
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <button type="button" onClick={copy} className={chromeBtn} title="Copy query">
            {copied ? <Check className="size-3 text-ok" /> : <Copy className="size-3" />}
            Copy
          </button>
          <button
            type="button"
            onClick={() => {
              setEditable((e) => !e);
              setExplain(false);
            }}
            className={cn(chromeBtn, editable && 'border-iris/50 text-text-accent')}
            title={editable ? 'Lock editor' : 'Edit query'}
          >
            <Pencil className="size-3" />
            {editable ? 'Editable' : 'Locked'}
          </button>
          <button
            type="button"
            onClick={() => setExplain((e) => !e)}
            className={cn(chromeBtn, explain && 'border-iris/50 text-text-accent')}
            title="Explain this query"
          >
            <BookOpenText className="size-3" />
            Explain
          </button>
          <button
            type="button"
            onClick={onRun}
            disabled={running}
            className="flex items-center gap-1.5 rounded-md bg-gradient-to-br from-iris-deep to-iris px-2.5 py-1 font-mono text-[10.5px] font-medium text-white transition-all duration-150 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
            title="Execute SPARQL query"
          >
            {running ? <Loader2 className="size-3 animate-spin" /> : <Play className="size-3" />}
            Run SPARQL
          </button>
        </div>
      </div>

      {/* Editor body */}
      <div className="relative max-h-[280px] overflow-auto">
        {explain ? (
          <div className={cn('px-3 py-3 pl-12', MONO)}>
            {lines.map((line, i) => {
              const tip = explainLine(line);
              return (
                <div key={i} className="group relative whitespace-pre-wrap">
                  <span>
                    {highlightQuery(line).map((t, j) => (
                      <span key={j} style={{ color: t.color, fontWeight: t.weight, fontStyle: t.italic ? 'italic' : undefined }}>
                        {t.text}
                      </span>
                    ))}
                    {line === '' && ' '}
                  </span>
                  {tip && (
                    <span
                      role="tooltip"
                      className="pointer-events-none absolute left-8 top-full z-20 mt-0.5 hidden w-64 rounded-lg border border-border-hairline bg-bg-panel-raised p-2 font-sans text-[11.5px] leading-relaxed text-text-secondary shadow-xl group-hover:block"
                    >
                      {tip}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="relative">
            <pre aria-hidden className={cn('min-h-[140px] whitespace-pre px-3 py-3 pl-12', MONO)}>
              {tokens.map((t, i) => (
                <span key={i} style={{ color: t.color, fontWeight: t.weight, fontStyle: t.italic ? 'italic' : undefined }}>
                  {t.text}
                </span>
              ))}
              {'\n'}
            </pre>
            <textarea
              value={sparql}
              onChange={(e) => onSparqlChange(e.target.value)}
              readOnly={!editable}
              spellCheck={false}
              aria-label="SPARQL query editor"
              className={cn(
                'absolute inset-0 h-full w-full resize-none overflow-hidden whitespace-pre bg-transparent px-3 py-3 pl-12 outline-none',
                MONO,
                'text-transparent caret-iris-bright selection:bg-iris/30 selection:text-transparent',
                !editable && 'cursor-default',
              )}
              style={{ caretColor: '#818CF8' }}
            />
            {/* Line-number gutter */}
            <div
              aria-hidden
              className={cn(
                'pointer-events-none absolute inset-y-0 left-0 w-9 select-none border-r border-border-hairline bg-bg-inset py-3 text-right pr-2 text-text-muted/60',
                MONO,
              )}
            >
              {lines.map((_, i) => (
                <div key={i}>{i + 1}</div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Guard banner */}
      <AnimatePresence>
        {writeOp && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="border-l-2 border-risk bg-risk/10"
          >
            <div className="flex items-center gap-2 px-3 py-2 font-mono text-[11.5px] text-risk">
              <ShieldAlert className="size-3.5 shrink-0" />
              Write keyword detected ({writeOp}) — running this query will be refused by the server-side read-only SPARQL guard.
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default QueryEditor;
