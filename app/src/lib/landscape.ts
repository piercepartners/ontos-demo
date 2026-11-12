/**
 * Architecture and capability matrix for the read-only Ontos demonstration (`ontos-demo`).
 *
 * Separates capabilities demonstrated in this repository from capabilities
 * that belong to the full Ontos platform (not in this repo).
 */

export const LANDSCAPE_AS_OF = "2026-11-10";

/* ── architecture (demo stack) ───────────────────────────────── */

export type ServiceKind = "client" | "process" | "store" | "engine" | "external";

export type Service = {
  id: string;
  name: string;
  kind: ServiceKind;
  /** What it runs as. */
  runtime: string;
  responsibilities: string[];
  since?: string;
};

export type Link = { from: string; to: string; label: string };

export const services: Service[] = [
  {
    id: "spa",
    name: "Web app (Read-Only SPA)",
    kind: "client",
    runtime: "React 19 single-page app · served by `app`",
    responsibilities: [
      "Dashboard, Module Library, Ontology Studio, Graph Explorer, Insights, Digital Twins, Hash-Linked Audit Log",
      "Read-only tRPC queries against `/api/trpc`",
    ],
  },
  {
    id: "app",
    name: "Demo API server",
    kind: "process",
    runtime: "Node 22 · Hono + tRPC · container `app`",
    responsibilities: [
      "Enforces strict HTTP read-only middleware (`POST`, `PUT`, `PATCH`, `DELETE` to `/api/*` return `403`)",
      "Ontology, knowledge-graph, explainable SHACL, deterministic insight, twin, and audit verification queries",
      "Read-only SPARQL 1.1 endpoint (`GET /api/sparql`) guarded by `isReadOnlySparql`",
    ],
  },
  {
    id: "db",
    name: "MySQL 8.4",
    kind: "store",
    runtime: "MySQL 8.4 · container `db`",
    responsibilities: [
      "Seeded Acme Corp workspace: 6 ontology modules, 3,621 graph nodes, 7,744 edges",
      "130 digital twins with live state, telemetry history, and DTDL v3 definitions",
      "SHA-256 hash-linked `audit_log` chain",
    ],
  },
  {
    id: "engine",
    name: "Semantic engine",
    kind: "engine",
    runtime: "open-ontologies over Oxigraph · container `engine`",
    responsibilities: [
      "Read-only SPARQL 1.1 evaluation over the workspace RDF graph",
      "OWL-RL reasoning and W3C SHACL shape validation",
    ],
  },
];

export const links: Link[] = [
  { from: "spa", to: "app", label: "tRPC (GET)" },
  { from: "app", to: "db", label: "read queries" },
  { from: "app", to: "engine", label: "SPARQL · OWL-RL · SHACL" },
];

export type RoadmapStatus = "shipped" | "next" | "planned";

export const roadmap: { increment: number; title: string; status: RoadmapStatus; summary: string }[] = [
  {
    increment: 1,
    title: "W3C Semantic Core & Explainable SHACL",
    status: "shipped",
    summary:
      "OWL classes, datatype/object properties, SHACL shapes with justification trees, canonical SHA-256 violation signatures, and Turtle/OWL export.",
  },
  {
    increment: 2,
    title: "Deterministic Graph Anomaly Detection & Digital Twins",
    status: "shipped",
    summary:
      "Four deterministic graph-pattern anomaly rules (no LLM) with traceable evidence subgraphs, plus 130 digital twins with DTDL v3 export.",
  },
  {
    increment: 3,
    title: "Tamper-Evident Audit Chain & Read-Only Guardrails",
    status: "shipped",
    summary:
      "SHA-256 hash-linked audit log with live tamper verification, read-only SPARQL guard, and server-side HTTP write refusal.",
  },
];

/* ── capabilities: Demonstrated here vs Full platform ────────── */

export type CapabilityStatus = "has" | "partial" | "gap" | "planned" | "by-design";

export type Capability = {
  area: string;
  /** Demonstrated in this repository (`ontos-demo`). */
  palantir: string;
  /** In the full Ontos platform (not in this repo). */
  ontos: string;
  status: CapabilityStatus;
  increment?: number;
};

export const STATUS_LABEL: Record<CapabilityStatus, string> = {
  has: "Demonstrated here",
  partial: "Read-only subset here",
  gap: "Full platform only",
  planned: "Planned",
  "by-design": "Open standard",
};

export const capabilities: Capability[] = [
  {
    area: "Ontology browser & version history",
    palantir:
      "Demonstrated here: 6 seeded OWL/SHACL modules (HR, legal, compliance, finance, logistics, twins), class hierarchy, property domain/range inspector, version diffs, and Turtle/OWL export.",
    ontos:
      "In the full platform (not in this repo): interactive ontology editing, class/property/shape authoring, and module publishing.",
    status: "has",
  },
  {
    area: "Knowledge-graph explorer & SPARQL 1.1",
    palantir:
      "Demonstrated here: interactive Cytoscape graph explorer over 3,621 nodes and 7,744 edges, ⌘K search, shortest-path finder, and read-only SPARQL 1.1 (`SELECT` / `ASK`) guarded by `isReadOnlySparql`.",
    ontos:
      "In the full platform (not in this repo): graph instance mutations and natural-language query compilation.",
    status: "has",
  },
  {
    area: "Explainable SHACL validation",
    palantir:
      "Demonstrated here: W3C SHACL shape validation over the workspace RDF graph; every violation carries a 4-step justification tree (`focus` → `path` → `constraint` → `shape`), canonical SHA-256 signature, plain-English explanation, and remediation.",
    ontos:
      "In the full platform (not in this repo): pre-commit SHACL import gates on external data ingestion.",
    status: "has",
  },
  {
    area: "Deterministic anomaly detection (no LLM)",
    palantir:
      "Demonstrated here: 4 deterministic graph-pattern rules (`vendor-payment-without-contract`, `transaction-without-cost-center`, `control-without-evidence-90d`, `twin-cold-chain-excursion`) surfacing planted anomalies with evidence subgraphs.",
    ontos:
      "In the full platform (not in this repo): the extended enterprise anomaly rule library and scheduled scans.",
    status: "partial",
  },
  {
    area: "Digital twins & DTDL v3 export",
    palantir:
      "Demonstrated here: 130 digital twins (warehouses, cold-chain zones, equipment, fleet carriers, shipments, inventory) with telemetry sparklines, graph topology, and Microsoft DTDL v3 (`dtmi:dtdl:context;3`) export.",
    ontos:
      "In the full platform (not in this repo): live MQTT/webhook telemetry ingestion and twin registration.",
    status: "has",
  },
  {
    area: "Hash-linked audit chain",
    palantir:
      "Demonstrated here: SHA-256 hash-linked `audit_log` chain (`SHA-256(prevHash + canonicalJson)`) with live verification (`audit.verify`) that detects payload edits, hash tampering, broken links, or row deletions.",
    ontos:
      "In the full platform (not in this repo): continuous transactional audit logging across user mutations.",
    status: "has",
  },
  {
    area: "Data mapping & import pipeline",
    palantir: "Not in this repo (read-only demonstration uses the deterministic seeded Acme Corp workspace).",
    ontos: "In the full platform (not in this repo): external data connectors and mapping pipelines.",
    status: "gap",
  },
  {
    area: "Background job system",
    palantir: "Not in this repo (all demonstration queries run synchronously against MySQL and Oxigraph).",
    ontos: "In the full platform (not in this repo): durable background job execution.",
    status: "gap",
  },
  {
    area: "Multi-tenancy, RBAC & administration",
    palantir: "Not in this repo (single seeded workspace with an anonymous read-only viewer session).",
    ontos: "In the full platform (not in this repo): multi-workspace isolation, authentication, and role-based access control.",
    status: "gap",
  },
  {
    area: "Governed actions & LLM features",
    palantir: "Not in this repo (all write operations are refused with HTTP 403; no LLM provider is used).",
    ontos: "In the full platform (not in this repo): governed write actions, public write APIs, and optional LLM integrations.",
    status: "gap",
  },
];
