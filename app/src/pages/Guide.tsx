import { Link } from 'react-router';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  Boxes,
  Compass,
  FolderGit2,
  GitBranch,
  Lock,
  Radio,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { capabilities } from '@/lib/landscape';

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

interface TourStep {
  step: number;
  title: string;
  route: string;
  duration: string;
  icon: typeof GitBranch;
  summary: string;
  tryIt: string[];
}

const TOUR_STEPS: TourStep[] = [
  {
    step: 1,
    title: 'Ontology Browser & Version History',
    route: '/app/studio',
    duration: '1 min',
    icon: GitBranch,
    summary:
      'Inspect the 6 seeded OWL/SHACL modules (HR, Legal, Compliance, Finance, Logistics, Digital Twins), traverse the rdfs:subClassOf hierarchy, inspect datatype and object properties, and export valid W3C Turtle (.ttl) or OWL (.owl).',
    tryIt: [
      'Open Ontology Studio (/app/studio) or Module Library (/app/library) to browse classes and properties across the 6 modules.',
      'Open the Version History sheet to compare v2.1.0 vs v2.0.0 structural diffs.',
      'Click Export → Export Turtle (.ttl) to download the complete W3C ontology module.',
    ],
  },
  {
    step: 2,
    title: 'Explainable SHACL Validation',
    route: '/app/studio',
    duration: '1 min',
    icon: ShieldCheck,
    summary:
      'Run W3C SHACL shape validation over the workspace RDF graph in Oxigraph. Each violation produces a 4-node justification tree (conclusion → premise, evidence, remediation), a canonical 16-hex SHA-256 signature, a plain-English explanation, and a concrete remediation.',
    tryIt: [
      'In Ontology Studio (/app/studio), inspect the compiled SHACL shapes across the 39 shaped classes (30 domain + 9 digital twin).',
      'Click Validate SHACL to check the seeded Acme Corp workspace (3,621 nodes) in Oxigraph.',
      'Expand any violation to inspect its 4-node justification tree and canonical 16-character SHA-256 signature.',
    ],
  },
  {
    step: 3,
    title: 'Knowledge-Graph Explorer & Read-Only SPARQL 1.1',
    route: '/app/explorer',
    duration: '1 min',
    icon: Compass,
    summary:
      'Explore the seeded Acme Corp knowledge graph (3,621 nodes and 7,744 edges across 6 modules), run shortest-path queries between entities, and execute read-only SPARQL 1.1 SELECT/ASK queries guarded by isReadOnlySparql.',
    tryIt: [
      'Open Graph Explorer (/app/explorer) and click any node to inspect its properties and connected edges.',
      'Open the SPARQL 1.1 drawer at the bottom and run a preset SELECT query against Oxigraph.',
      'Verify that mutating SPARQL keywords (INSERT, DELETE, DROP, CLEAR) are refused by the read-only guard.',
    ],
  },
  {
    step: 4,
    title: 'Deterministic Anomaly Detection (No LLM)',
    route: '/app/insights',
    duration: '1 min',
    icon: Sparkles,
    summary:
      'Inspect the planted enterprise anomalies surfaced by the 4 deterministic graph-pattern rules (vendor-payment-without-contract, transaction-without-cost-center, control-without-evidence-90d, twin-cold-chain-excursion) with zero LLM dependency.',
    tryIt: [
      'Open Insights (/app/insights) to review all 4 deterministic rule findings across Finance, Legal, Compliance, and Twins.',
      'Click Trace in Graph on any finding to open the Trace Drawer with the exact evidence subgraph and rule logic.',
      'Switch to Graph Analytics to inspect PageRank, degree centrality, and connected components.',
    ],
  },
  {
    step: 5,
    title: 'Digital Twins & Microsoft DTDL v3 Export',
    route: '/app/twins',
    duration: '30 sec',
    icon: Radio,
    summary:
      'Browse 130 digital twins (warehouses, cold-chain zones, equipment, fleet carriers, shipments, and inventory) with live state, 48-hour telemetry sparklines, graph topology, and valid DTDL v3 (dtmi:dtdl:context;3) JSON export.',
    tryIt: [
      'Open Digital Twins (/app/twins) and select WH-Dublin — cold-chain zone (dtwin:log/warehouse-01/zone-cold-chain) to see its cold-chain excursion alert (7.2 °C > 6.0 °C target band [2, 6] °C).',
      'Switch to the Topology tab to view twin-to-twin and twin-to-warehouse relationships.',
      'Switch to the DTDL v3 tab to inspect or export the Microsoft Digital Twins Definition Language v3 interface.',
    ],
  },
  {
    step: 6,
    title: 'Hash-Linked Audit Chain & Tamper Detection',
    route: '/app/audit',
    duration: '30 sec',
    icon: Lock,
    summary:
      'Verify the cryptographic SHA-256 hash chain over audit_log. Every entry chains SHA-256(prev_hash + canonical_json(payload)) from genesis (prev_hash = null), immediately exposing any payload edit, hash edit, broken link, or deleted row.',
    tryIt: [
      'Open Audit Log (/app/audit) and click Verify Chain to recompute every SHA-256 link from genesis.',
      'Expand any audit row to inspect its canonical JSON payload, stored SHA-256 hash, and previous-entry hash.',
      'Export the filtered audit trail as CSV.',
    ],
  },
];

export default function Guide() {
  return (
    <div className="mx-auto w-full max-w-[1240px] space-y-10">
      <motion.header
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: EASE }}
        className="max-w-[840px]"
      >
        <p className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.14em] text-iris-bright">
          <BookOpen className="size-3.5" />
          Five-Minute Walkthrough
        </p>
        <h1 className="mt-2 font-display text-[32px] font-semibold leading-[1.2] tracking-[-0.02em] text-text-primary">
          Architect’s Guide to <code className="font-mono text-[28px] text-iris-bright">ontos-demo</code>
        </h1>
        <p className="mt-3 text-[15px] leading-[1.6] text-text-secondary">
          This repository is a self-contained, <strong className="text-text-primary">strictly read-only</strong>{' '}
          demonstration of Ontos running on the fictional <strong className="text-text-primary">Acme Corp</strong>{' '}
          enterprise workspace (<span className="font-mono text-[13.5px]">3,621</span> nodes and{' '}
          <span className="font-mono text-[13.5px]">7,744</span> edges across 6 OWL/SHACL modules and 130 digital twins).
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            to="/app/studio"
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-iris px-3.5 py-2 text-[13px] font-medium text-white shadow-glow-iris"
          >
            Start in Ontology Studio <ArrowRight className="size-3.5" />
          </Link>
          <Link
            to="/app/library"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-hairline bg-bg-panel px-3.5 py-2 text-[13px] text-text-secondary transition-colors hover:border-border-glow hover:text-text-primary"
          >
            <FolderGit2 className="size-3.5" /> Browse 6 Modules
          </Link>
          <Link
            to="/app/landscape"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-hairline bg-bg-panel px-3.5 py-2 text-[13px] text-text-secondary transition-colors hover:border-border-glow hover:text-text-primary"
          >
            <Boxes className="size-3.5" /> Architecture & Scope
          </Link>
        </div>
      </motion.header>

      {/* 6-step walkthrough */}
      <section aria-label="Six-step walkthrough" className="grid gap-4 md:grid-cols-2">
        {TOUR_STEPS.map((item, idx) => {
          const Icon = item.icon;
          return (
            <motion.article
              key={item.step}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: idx * 0.05, ease: EASE }}
              className="flex flex-col justify-between rounded-xl border border-border-hairline bg-bg-panel p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-iris-bright">
                    <Icon className="size-3.5" /> Step {item.step}
                  </span>
                  <span className="rounded-full border border-border-hairline bg-bg-inset px-2 py-0.5 font-mono text-[10.5px] text-text-muted">
                    {item.duration}
                  </span>
                </div>
                <h2 className="mt-2 font-display text-[18px] font-semibold text-text-primary">{item.title}</h2>
                <p className="mt-1.5 text-[13px] leading-[1.55] text-text-secondary">{item.summary}</p>
                <ul className="mt-3.5 space-y-1.5 border-t border-border-hairline pt-3">
                  {item.tryIt.map((bullet) => (
                    <li key={bullet} className="flex gap-2 text-[12.5px] leading-[1.5] text-text-secondary">
                      <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-iris-bright" aria-hidden />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-4 pt-2">
                <Link
                  to={item.route}
                  className="inline-flex items-center gap-1.5 font-mono text-[12px] text-text-accent hover:underline"
                >
                  Open {item.route} <ArrowRight className="size-3.5" />
                </Link>
              </div>
            </motion.article>
          );
        })}
      </section>

      {/* Two-column scope table required by §5.8 */}
      <section aria-labelledby="scope-boundary" className="space-y-4">
        <div>
          <h2 id="scope-boundary" className="font-display text-[22px] font-semibold text-text-primary">
            Scope Boundary: Demonstrated Here vs. Full Platform
          </h2>
          <p className="mt-1 max-w-[720px] text-[13.5px] text-text-muted">
            Every capability mentioned in this repository is listed below according to whether it runs in this read-only
            demonstration or belongs to the full Ontos platform (not in this repository).
          </p>
        </div>
        <div className="overflow-hidden rounded-xl border border-border-hairline">
          <table className="w-full table-fixed text-left">
            <colgroup>
              <col className="w-[22%]" />
              <col className="w-[39%]" />
              <col className="w-[39%]" />
            </colgroup>
            <thead>
              <tr className="border-b border-border-hairline bg-bg-panel">
                <th className="px-3.5 py-2.5 text-[11px] font-medium uppercase tracking-[0.06em] text-text-muted">
                  Capability Area
                </th>
                <th className="px-3.5 py-2.5 text-[11px] font-medium uppercase tracking-[0.06em] text-ok">
                  Demonstrated here (ontos-demo)
                </th>
                <th className="px-3.5 py-2.5 text-[11px] font-medium uppercase tracking-[0.06em] text-text-muted">
                  In the full platform (not in this repo)
                </th>
              </tr>
            </thead>
            <tbody>
              {capabilities.map((cap) => (
                <tr
                  key={cap.area}
                  className="border-b border-border-hairline/60 align-top last:border-0 hover:bg-bg-panel-raised/40"
                >
                  <td className="px-3.5 py-3 text-[13px] font-medium text-text-primary">{cap.area}</td>
                  <td className="px-3.5 py-3 text-[12.5px] leading-[1.55] text-text-primary">{cap.palantir}</td>
                  <td className="px-3.5 py-3 text-[12.5px] leading-[1.55] text-text-secondary">{cap.ontos}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
