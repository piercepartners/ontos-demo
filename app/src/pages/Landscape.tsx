import { motion } from 'framer-motion';
import { Info, MapIcon } from 'lucide-react';
import {
  LANDSCAPE_AS_OF,
  STATUS_LABEL,
  capabilities,
  links,
  roadmap,
  services,
} from '@/lib/landscape';
import { ArchitectureDiagram } from '@/components/landscape/ArchitectureDiagram';
import { Roadmap } from '@/components/landscape/Roadmap';
import { CapabilityTable } from '@/components/landscape/CapabilityTable';

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

function SectionHead({ id, title, sub }: { id: string; title: string; sub: string }) {
  return (
    <div className="mb-5">
      <h2 id={id} className="scroll-mt-20 font-display text-[22px] font-semibold text-text-primary">
        {title}
      </h2>
      <p className="mt-1 max-w-[680px] text-[13.5px] text-text-muted">{sub}</p>
    </div>
  );
}

/**
 * Landscape — /app/landscape. Architecture of the `ontos-demo` stack and the
 * two-column boundary between capabilities demonstrated in this repository and
 * capabilities in the full Ontos platform (not in this repo).
 */
export default function Landscape() {
  return (
    <div className="mx-auto w-full max-w-[1240px] space-y-12">
      <motion.header
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: EASE }}
        className="max-w-[880px]"
      >
        <p className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.14em] text-iris-bright">
          <MapIcon className="size-3.5" />
          Architecture & Scope
        </p>
        <h1 className="mt-2 font-display text-[32px] font-semibold leading-[1.2] tracking-[-0.02em] text-text-primary">
          Landscape
        </h1>
        <p className="mt-3 max-w-[720px] text-[15px] leading-[1.6] text-text-secondary">
          How the read-only <code className="font-mono text-[13.5px] text-text-primary">ontos-demo</code> stack is
          composed, and the exact boundary between what is demonstrated in this repository versus what lives in the
          full Ontos platform.
        </p>
        <p className="mt-3 font-mono text-[12px] text-text-muted">
          as of <span className="text-text-secondary">{LANDSCAPE_AS_OF}</span> · {services.length} services ·{' '}
          {capabilities.length} capability areas
        </p>
        <div className="mt-4 flex max-w-[720px] items-start gap-2.5 rounded-lg border border-border-hairline bg-bg-inset px-3.5 py-2.5">
          <Info className="mt-0.5 size-3.5 shrink-0 text-info" />
          <p className="text-[12.5px] leading-[1.55] text-text-secondary">
            Every mutating HTTP route (<code className="font-mono text-[11.5px]">POST</code>,{' '}
            <code className="font-mono text-[11.5px]">PUT</code>,{' '}
            <code className="font-mono text-[11.5px]">PATCH</code>,{' '}
            <code className="font-mono text-[11.5px]">DELETE</code>) is refused at the server middleware layer with{' '}
            <code className="font-mono text-[11.5px]">403 Forbidden</code>, and SPARQL queries are restricted to
            read-only <code className="font-mono text-[11.5px]">SELECT</code> and{' '}
            <code className="font-mono text-[11.5px]">ASK</code>.
          </p>
        </div>
      </motion.header>

      <section aria-labelledby="architecture">
        <SectionHead
          id="architecture"
          title="Demo Stack Architecture"
          sub="The processes, semantic engine, and relational store running in this read-only demonstration. Hover or select a service for its runtime and responsibilities."
        />
        <div className="rounded-xl border border-border-hairline bg-bg-panel p-4 sm:p-5">
          <ArchitectureDiagram services={services} links={links} />
        </div>
      </section>

      <section aria-labelledby="roadmap">
        <SectionHead
          id="roadmap"
          title="Architectural Pillars Demonstrated"
          sub="The three core verification pillars included in this read-only demonstration."
        />
        <Roadmap entries={roadmap} services={services} capabilities={capabilities} />
      </section>

      <section aria-labelledby="capabilities">
        <SectionHead
          id="capabilities"
          title="Demonstrated Here vs. Full Platform"
          sub="Two-column scope table separating what runs in this read-only demonstration from what belongs to the full Ontos platform (not in this repository)."
        />
        <CapabilityTable capabilities={capabilities} labels={STATUS_LABEL} />
      </section>
    </div>
  );
}
