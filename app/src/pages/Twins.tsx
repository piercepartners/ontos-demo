import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useSearchParams } from 'react-router';
import { Toaster } from '@/components/ui/sonner';
import { trpc } from '@/providers/trpc';
import { DisclosureChip } from '@/components/twins/DisclosureChip';
import { TwinRegistry } from '@/components/twins/TwinRegistry';
import { TwinDetail } from '@/components/twins/TwinDetail';
import type { TwinGroup } from '@/components/twins/meta';

const EASE = [0.16, 1, 0.3, 1] as [number, number, number, number];
const EMPTY_MAP = new Map<string, Set<string>>();
const EMPTY_SET = new Set<string>();

export default function Twins() {
  const [params] = useSearchParams();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  const list = trpc.twin.listTwins.useQuery(
    debounced ? { q: debounced, limit: 500 } : { limit: 500 },
    { refetchOnWindowFocus: false },
  );

  const linkedTwin = params.get('twin');
  const [selectedIri, setSelectedIri] = useState<string | null>(linkedTwin);
  const [lastLinkedTwin, setLastLinkedTwin] = useState<string | null>(linkedTwin);
  if (linkedTwin && linkedTwin !== lastLinkedTwin) {
    setLastLinkedTwin(linkedTwin);
    setSelectedIri(linkedTwin);
  }

  return (
    <div className="-m-4 flex h-[calc(100dvh-3.5rem)] md:-m-6 flex-col gap-4 p-6 lg:-m-8 lg:p-6">
      <Toaster position="bottom-right" theme="dark" />

      {/* Section 1 — page header */}
      <motion.header
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: EASE }}
        className="flex flex-wrap items-end gap-x-6 gap-y-3"
      >
        <div className="min-w-0">
          <div className="font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-module-twin">
            Digital Twin module · DTDL v3 · prefix dtwin:
          </div>
          <h1 className="mt-1 font-display text-[32px] font-semibold leading-none tracking-[-0.02em] text-text-primary">
            Twin Explorer
          </h1>
          <p className="mt-1.5 text-[13px] text-text-secondary">
            {list.data?.total ?? 130} digital twins mirroring physical logistics &amp; facilities assets in the knowledge graph with DTDL v3 export.
          </p>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2.5">
          {[0, 1].map((i) => (
            <motion.span
              key={i}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.15 + i * 0.06, ease: EASE }}
            >
              <DisclosureChip variant={i === 0 ? 'simulated' : 'dtdl'} />
            </motion.span>
          ))}
        </div>
      </motion.header>

      {/* Registry ⇄ Detail states */}
      <AnimatePresence mode="wait" initial={false}>
        {selectedIri ? (
          <motion.div
            key={`detail-${selectedIri}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.25, ease: EASE }}
            className="flex min-h-0 flex-1 flex-col"
          >
            <TwinDetail
              iri={selectedIri}
              tickId={0}
              changedKeys={EMPTY_SET}
              onBack={() => setSelectedIri(null)}
              onSelectTwin={setSelectedIri}
            />
          </motion.div>
        ) : (
          <motion.div
            key="registry"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.25, ease: EASE }}
            className="flex min-h-0 flex-1 flex-col"
          >
            <TwinRegistry
              groups={(list.data?.groups ?? []) as unknown as TwinGroup[]}
              loading={list.isLoading}
              error={list.isError ? list.error.message : null}
              onRetry={() => void list.refetch()}
              search={search}
              onSearchChange={setSearch}
              tickId={0}
              changedByTwin={EMPTY_MAP}
              onSelect={setSelectedIri}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
