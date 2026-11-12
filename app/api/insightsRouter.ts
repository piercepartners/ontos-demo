import { z } from "zod";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import {
  auditLog,
  graphSnapshots,
  insights,
  kgEdges,
  kgNodes,
} from "@db/schema";
import type { KgEdge, KgNode } from "@db/schema";
import { createRouter, workspaceQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { withDeadlockRetry } from "./lib/mysqlErrors";

type Evidence = {
  nodeIds: number[];
  edgeIds: number[];
  missingEdges: { fromIri: string; toIri: string; predicate: string }[];
};

type RuleFinding = {
  ruleId: string;
  severity: "info" | "warn" | "risk";
  title: string;
  summary: string;
  evidence: Evidence;
};

async function loadGraph(workspaceId: number) {
  const db = getDb();
  const nodes = await db
    .select()
    .from(kgNodes)
    .where(and(eq(kgNodes.workspaceId, workspaceId), isNull(kgNodes.deletedAt)));
  const edges = await db
    .select()
    .from(kgEdges)
    .where(and(eq(kgEdges.workspaceId, workspaceId), isNull(kgEdges.deletedAt)));
  return { nodes, edges };
}

function props(n: KgNode): Record<string, unknown> {
  return (n.propsJson ?? {}) as Record<string, unknown>;
}

/**
 * Deterministic anomaly rules over the knowledge graph.
 * Evaluates the 4 demonstration anomaly rules with zero LLM calls.
 */
export const INSIGHT_RULES_SHOWN = [
  "vendor-payment-without-contract",
  "transaction-without-cost-center",
  "control-without-evidence-90d",
  "twin-cold-chain-excursion",
] as const;

export function runRules(nodes: KgNode[], edges: KgEdge[]): RuleFinding[] {
  const findings: RuleFinding[] = [];
  const out = new Map<number, KgEdge[]>();
  const inc = new Map<number, KgEdge[]>();
  for (const e of edges) {
    (out.get(e.fromNodeId) ?? out.set(e.fromNodeId, []).get(e.fromNodeId)!).push(e);
    (inc.get(e.toNodeId) ?? inc.set(e.toNodeId, []).get(e.toNodeId)!).push(e);
  }
  const byIri = new Map(nodes.map((n) => [n.iri, n]));

  // Rule 1: vendors with payment transactions but no active contract
  {
    const vendors = nodes.filter((n) => n.classIri === "fin:Vendor");
    const bad: { v: KgNode; payEdges: KgEdge[] }[] = [];
    for (const v of vendors) {
      const payEdges = (inc.get(v.id) ?? []).filter((e) => e.predicateIri === "fin:paidTo");
      if (payEdges.length === 0) continue;
      const contractEdges = (inc.get(v.id) ?? []).filter((e) => e.predicateIri === "lgl:withParty");
      const hasActive = contractEdges.some((e) => {
        const c = byIri.get(nodes.find((n) => n.id === e.fromNodeId)?.iri ?? "");
        return c && props(c).status === "active";
      });
      if (!hasActive) bad.push({ v, payEdges });
    }
    if (bad.length) {
      findings.push({
        ruleId: "vendor-payment-without-contract",
        severity: "risk",
        title: `${bad.length} vendors received payments but have no active contract`,
        summary: `Payment transactions settle to vendors with no active lgl:Contract party link: ${bad
          .map((b) => b.v.label)
          .join(", ")}. Expected by rule: fin:payment —settles→ lgl:Contract.`,
        evidence: {
          nodeIds: bad.flatMap((b) => [b.v.id, ...b.payEdges.map((e) => e.fromNodeId)]),
          edgeIds: bad.flatMap((b) => b.payEdges.map((e) => e.id)),
          missingEdges: bad.map((b) => ({
            fromIri: b.v.iri,
            toIri: "lgl:Contract",
            predicate: "lgl:partyTo",
          })),
        },
      });
    }
  }

  // Rule 2: controls with no fresh evidence (>90 days) or none at all
  {
    const now = Date.now();
    const stale = nodes.filter((n) => n.classIri === "cmp:Control").filter((c) => {
      const evEdges = (out.get(c.id) ?? []).filter((e) => e.predicateIri === "cmp:hasEvidence");
      if (evEdges.length === 0) return true;
      const freshest = Math.max(
        ...evEdges.map((e) => {
          const ev = nodes.find((n) => n.id === e.toNodeId);
          const d = ev ? Date.parse(String(props(ev).collectedAt ?? "")) : NaN;
          return Number.isFinite(d) ? d : 0;
        }),
      );
      return now - freshest > 90 * 24 * 3600 * 1000;
    });
    if (stale.length) {
      findings.push({
        ruleId: "control-without-evidence-90d",
        severity: "warn",
        title: `${stale.length} controls have no evidence in 90+ days`,
        summary: `Controls breaching the 90-day evidence freshness policy: ${stale
          .map((c) => c.label)
          .join("; ")}.`,
        evidence: {
          nodeIds: stale.map((c) => c.id),
          edgeIds: stale.flatMap((c) =>
            (out.get(c.id) ?? []).filter((e) => e.predicateIri === "cmp:hasEvidence").map((e) => e.id),
          ),
          missingEdges: stale.map((c) => ({
            fromIri: c.iri,
            toIri: "cmp:Evidence",
            predicate: "cmp:hasEvidence",
          })),
        },
      });
    }
  }

  // Rule 3: transactions with no cost center
  {
    const txs = nodes.filter((n) => n.classIri === "fin:Transaction");
    const unbooked = txs.filter(
      (t) => !(out.get(t.id) ?? []).some((e) => e.predicateIri === "fin:bookedTo"),
    );
    if (unbooked.length) {
      findings.push({
        ruleId: "transaction-without-cost-center",
        severity: "risk",
        title: `${unbooked.length} transactions have no cost center`,
        summary: `Transactions missing fin:bookedTo: ${unbooked
          .map((t) => t.iri)
          .join(", ")} — total ${unbooked
          .reduce((s, t) => s + (Number(props(t).amount) || 0), 0)
          .toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })}.`,
        evidence: {
          nodeIds: unbooked.map((t) => t.id),
          edgeIds: [],
          missingEdges: unbooked.map((t) => ({
            fromIri: t.iri,
            toIri: "fin:CostCenter",
            predicate: "fin:bookedTo",
          })),
        },
      });
    }
  }

  // Rule 4: digital twin cold-chain excursion — temperature outside 2°C–6°C
  {
    const COLD_MIN = 2;
    const COLD_MAX = 6;
    const twinNodes = nodes.filter(
      (n) =>
        (n.classIri === "dtwin:ZoneTwin" && props(n).zoneType === "cold-chain") ||
        n.classIri === "dtwin:ShipmentTwin",
    );
    const excursions = twinNodes.filter((n) => {
      const temp = Number(props(n).temperature);
      return Number.isFinite(temp) && (temp < COLD_MIN || temp > COLD_MAX);
    });
    if (excursions.length) {
      findings.push({
        ruleId: "twin-cold-chain-excursion",
        severity: "risk",
        title: `${excursions.length} digital twin${excursions.length === 1 ? "" : "s"} report temperature excursion`,
        summary: `Cold-chain breach (outside ${COLD_MIN}–${COLD_MAX}°C): ${excursions
          .map((n) => `${n.label} (${props(n).temperature}°C)`)
          .join("; ")}.`,
        evidence: {
          nodeIds: excursions.map((n) => n.id),
          edgeIds: [],
          missingEdges: [],
        },
      });
    }
  }

  return findings;
}

export type ReconcileResult = { ruleId: string; status: "created" | "updated"; insightId: number };

export async function reconcileInsights(
  workspaceId: number,
): Promise<{ scanned: { nodes: number; edges: number }; results: ReconcileResult[] }> {
  const db = getDb();
  const { nodes, edges } = await loadGraph(workspaceId);
  const findings = runRules(nodes, edges);
  const existing = await db.select({ ruleId: insights.ruleId }).from(insights).where(eq(insights.workspaceId, workspaceId));
  const known = new Set(existing.map((i) => i.ruleId));
  const results: ReconcileResult[] = [];
  for (const f of findings) {
    const [res] = await withDeadlockRetry(() =>
      db
        .insert(insights)
        .values({
          workspaceId,
          type: "anomaly",
          severity: f.severity,
          ruleId: f.ruleId,
          title: f.title,
          summary: f.summary,
          evidenceJson: f.evidence,
          status: "open",
        })
        .onDuplicateKeyUpdate({
          set: {
            id: sql`last_insert_id(${insights.id})`,
            title: f.title,
            summary: f.summary,
            severity: f.severity,
            evidenceJson: f.evidence,
          },
        }),
    );
    results.push({ ruleId: f.ruleId, status: known.has(f.ruleId) ? "updated" : "created", insightId: Number(res.insertId) });
  }
  return { scanned: { nodes: nodes.length, edges: edges.length }, results };
}

export const insightsRouter = createRouter({
  list: workspaceQuery
    .input(
      z
        .object({
          severity: z.enum(["info", "warn", "risk"]).optional(),
          type: z.enum(["anomaly", "analytics", "narrative"]).optional(),
          status: z.enum(["open", "acknowledged"]).optional(),
          limit: z.number().int().min(1).max(200).default(50),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const ws = ctx.workspace;
      const db = getDb();
      const conds = [eq(insights.workspaceId, ws.id)];
      if (input?.severity) conds.push(eq(insights.severity, input.severity));
      if (input?.type) conds.push(eq(insights.type, input.type));
      if (input?.status) conds.push(eq(insights.status, input.status));
      return db
        .select()
        .from(insights)
        .where(and(...conds))
        .orderBy(desc(insights.id))
        .limit(input?.limit ?? 50);
    }),

  narrative: workspaceQuery
    .input(z.object({ period: z.enum(["week", "month"]).default("week") }))
    .query(async ({ ctx, input }) => {
      const ws = ctx.workspace;
      const db = getDb();
      const { nodes, edges } = await loadGraph(ws.id);
      const byModule = new Map<string, number>();
      for (const n of nodes) byModule.set(n.moduleKey, (byModule.get(n.moduleKey) ?? 0) + 1);
      const openInsights = await db
        .select()
        .from(insights)
        .where(and(eq(insights.workspaceId, ws.id), eq(insights.status, "open")));
      const riskCount = openInsights.filter((i) => i.severity === "risk").length;
      const warnCount = openInsights.filter((i) => i.severity === "warn").length;
      const infoCount = openInsights.filter((i) => i.severity === "info").length;
      const [snap] = await db
        .select()
        .from(graphSnapshots)
        .where(eq(graphSnapshots.workspaceId, ws.id))
        .orderBy(desc(graphSnapshots.id))
        .limit(1);
      const since = new Date(Date.now() - (input.period === "week" ? 7 : 30) * 24 * 3600 * 1000);
      const recentAudit = await db
        .select()
        .from(auditLog)
        .where(eq(auditLog.workspaceId, ws.id))
        .orderBy(desc(auditLog.id))
        .limit(200);
      const recent = recentAudit.filter((a) => a.createdAt >= since);
      const ontologyChanges = recent.filter((a) => a.entityType === "ontology_class").length;
      const people = byModule.get("hr") ?? 0;
      const contracts = nodes.filter((n) => n.classIri === "lgl:Contract").length;
      const controls = nodes.filter((n) => n.classIri === "cmp:Control").length;
      const transactions = nodes.filter((n) => n.classIri === "fin:Transaction").length;
      const shipments = nodes.filter((n) => n.classIri === "log:Shipment").length;

      const title = `What changed this ${input.period} — ${ws.name.replace(/ —.*/, "")}`;
      const body =
        `The knowledge graph holds ${nodes.length.toLocaleString()} instances and ${edges.length.toLocaleString()} edges across ${byModule.size} modules` +
        `${snap ? ` (snapshot ${snap.label})` : ""}. ` +
        `HR tracks ${people} people nodes; Legal holds ${contracts} contracts; Compliance monitors ${controls} controls; ` +
        `Finance recorded ${transactions} transactions; Logistics moved ${shipments} shipments. ` +
        `Over the last ${input.period}, the platform logged ${recent.length} audited events (${ontologyChanges} ontology changes). ` +
        `The insight engine reports ${openInsights.length} open findings — ${riskCount} risk, ${warnCount} warnings, ${infoCount} informational. ` +
        (riskCount > 0
          ? `Most urgent: “${openInsights.find((i) => i.severity === "risk")?.title}”. Every finding is traceable to its evidence subgraph.`
          : `No risk-level findings are open.`);

      return {
        period: input.period,
        title,
        body,
        grounding: {
          snapshot: snap?.label ?? null,
          nodes: nodes.length,
          edges: edges.length,
          openInsights: openInsights.length,
          syncJobsTotal: 0,
          auditEventsInPeriod: recent.length,
        },
        generatedAt: new Date(),
      };
    }),
});
