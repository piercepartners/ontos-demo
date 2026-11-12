import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { motion } from 'framer-motion';
import { ChevronDown, Lock, PencilRuler, RefreshCw, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { trpc } from '@/providers/trpc';
import { MODULES } from '@/lib/modules';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { ModuleCard, ModuleCardSkeleton, type DrawerTab } from '@/components/library/ModuleCard';
import { ModuleDrawer } from '@/components/library/ModuleDrawer';
import { RuleMap } from '@/components/library/RuleMap';
import { ToastHost } from '@/components/library/Toasts';
import { useToasts } from '@/components/library/useToasts';
import { toDate, type LibraryModule } from '@/components/library/lib';

type Filter = 'all' | 'active' | 'available';
type Sort = 'module' | 'recent';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'available', label: 'Available' },
];

export default function Library() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('module');
  const [drawer, setDrawer] = useState<{ key: string; tab: DrawerTab } | null>(null);
  const { toasts, push } = useToasts();

  const modulesQ = trpc.ontology.listModules.useQuery();
  const mods = useMemo(() => (modulesQ.data ?? []) as LibraryModule[], [modulesQ.data]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    let out = mods;
    if (filter === 'active') out = out.filter((m) => m.status === 'active');
    if (filter === 'available') out = out.filter((m) => m.status !== 'active');
    if (q) {
      out = out.filter((m) =>
        [m.name, m.key, m.prefix, m.description ?? ''].join(' ').toLowerCase().includes(q),
      );
    }
    const order = new Map<string, number>(MODULES.map((m, i) => [m.key, i]));
    if (sort === 'module') {
      out = [...out].sort((a, b) => (order.get(a.key) ?? 99) - (order.get(b.key) ?? 99));
    } else {
      out = [...out].sort(
        (a, b) => (toDate(b.updatedAt)?.getTime() ?? 0) - (toDate(a.updatedAt)?.getTime() ?? 0),
      );
    }
    return out;
  }, [mods, search, filter, sort]);

  const openDrawer = (key: string, tab: DrawerTab = 'overview') => setDrawer({ key, tab });

  return (
    <div className="mx-auto w-full max-w-[1400px] px-6 py-8 lg:px-8">
      <motion.header
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      >
        <h1 className="font-display text-[32px] font-semibold leading-[1.2] tracking-[-0.02em] text-text-primary">
          Module Library
        </h1>
        <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-text-secondary">
          Versioned OWL 2 RL and RDFS modules — the semantic layer of the enterprise. Inspect classes, properties,
          and explainable SHACL shapes across all six seeded modules.
        </p>
      </motion.header>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
        className="mt-6 flex flex-wrap items-center gap-2.5"
      >
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter classes, properties…"
            className="w-64 rounded-lg border border-border-hairline bg-bg-inset py-2 pl-9 pr-3 font-mono text-[12px] text-text-primary placeholder:text-text-muted outline-none transition-colors focus:border-iris"
          />
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-border-hairline bg-bg-inset p-1">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={cn(
                'rounded-md px-3 py-1 text-[12px] font-medium transition-colors',
                filter === f.id
                  ? 'bg-bg-panel-raised text-text-accent shadow-sm'
                  : 'text-text-muted hover:text-text-primary',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <select
            aria-label="Sort modules"
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            className="appearance-none rounded-lg border border-border-hairline bg-bg-inset py-2 pl-3 pr-8 text-[12px] text-text-secondary outline-none transition-colors hover:border-border-glow focus:border-iris"
          >
            <option value="module">By module</option>
            <option value="recent">Recently published</option>
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-text-muted" />
        </div>

        <div className="ml-auto flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-border-hairline bg-bg-panel px-3 py-2 font-mono text-[11.5px] text-text-muted">
            <Lock className="size-3.5 text-iris-bright" />
            Read-Only Demo
          </span>
          <Link
            to="/app/studio"
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-iris-deep to-iris px-3.5 py-2 text-[12.5px] font-semibold text-white transition-opacity hover:opacity-90"
          >
            <PencilRuler className="size-3.5" />
            Browse in Studio
          </Link>
        </div>
      </motion.div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        {modulesQ.isLoading ? (
          <>
            <ModuleCardSkeleton />
            <ModuleCardSkeleton />
            <ModuleCardSkeleton />
            <ModuleCardSkeleton />
          </>
        ) : modulesQ.error ? (
          <div className="xl:col-span-2">
            <Empty className="border border-dashed border-border-hairline bg-bg-panel">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <RefreshCw className="text-text-muted" />
                </EmptyMedia>
                <EmptyTitle className="text-text-primary">Failed to load modules</EmptyTitle>
                <EmptyDescription className="font-mono text-[12px] text-text-muted">
                  {modulesQ.error.message}
                </EmptyDescription>
              </EmptyHeader>
              <button
                type="button"
                onClick={() => modulesQ.refetch()}
                className="rounded-lg border border-iris/40 bg-iris/15 px-4 py-2 text-[12.5px] font-medium text-text-accent transition-colors hover:bg-iris/25"
              >
                Retry
              </button>
            </Empty>
          </div>
        ) : visible.length === 0 ? (
          <div className="xl:col-span-2">
            <Empty className="border border-dashed border-border-hairline bg-bg-panel">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Search className="text-text-muted" />
                </EmptyMedia>
                <EmptyTitle className="text-text-primary">No modules match</EmptyTitle>
                <EmptyDescription className="text-text-secondary">
                  Try clearing the search or switching the filter.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          </div>
        ) : (
          visible.map((m, i) => (
            <ModuleCard key={m.key} mod={m} index={i} onOpen={openDrawer} onToast={push} />
          ))
        )}
      </div>

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="mt-8"
      >
        <RuleMap />
      </motion.div>

      <ModuleDrawer
        moduleKey={drawer?.key ?? null}
        initialTab={drawer?.tab ?? 'overview'}
        onClose={() => setDrawer(null)}
        onToast={push}
      />

      <ToastHost toasts={toasts} />
    </div>
  );
}
