import { z } from "zod";
import { and, desc, eq, inArray, isNull, like, or } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { kgEdges, kgNodes, ontologyClasses, ontologyModules, twinStateLog } from "@db/schema";
import { createRouter, workspaceQuery } from "./middleware";
import { getDb } from "./queries/connection";
import {
  TWIN_MODELS,
  TWIN_MODULE_KEY,
  TWIN_TOPOLOGY_PREDICATES,
  buildDtdlDocument,
  type TwinState,
} from "./services/twinModels";

type KgNodeRow = typeof kgNodes.$inferSelect;

const listInput = z
  .object({
    classIri: z.string().max(512).optional(),
    q: z.string().max(255).optional(),
    limit: z.number().int().min(1).max(500).default(100),
  })
  .optional();

function stateSummary(props: unknown): TwinState {
  const p = (props ?? {}) as TwinState;
  const out: TwinState = {};
  for (const k of [
    "status",
    "temperature",
    "humidity",
    "utilization",
    "etaMinutes",
    "batteryLevel",
    "lat",
    "lng",
    "zoneType",
    "equipmentType",
    "mirroredIri",
    "lastTickAt",
  ]) {
    if (p[k] !== undefined) out[k] = p[k];
  }
  return out;
}

async function fetchTwinByIri(workspaceId: number, iri: string): Promise<KgNodeRow> {
  const db = getDb();
  const [node] = await db
    .select()
    .from(kgNodes)
    .where(
      and(
        eq(kgNodes.workspaceId, workspaceId),
        eq(kgNodes.moduleKey, TWIN_MODULE_KEY),
        eq(kgNodes.iri, iri),
        isNull(kgNodes.deletedAt),
      ),
    )
    .limit(1);
  if (!node) {
    throw new TRPCError({ code: "NOT_FOUND", message: `Twin '${iri}' not found` });
  }
  return node;
}

export const twinRouter = createRouter({
  listTwins: workspaceQuery.input(listInput).query(async ({ ctx, input }) => {
    const ws = ctx.workspace;
    const db = getDb();
    const conds = [
      eq(kgNodes.workspaceId, ws.id),
      eq(kgNodes.moduleKey, TWIN_MODULE_KEY),
      isNull(kgNodes.deletedAt),
    ];
    if (input?.classIri) conds.push(eq(kgNodes.classIri, input.classIri));
    if (input?.q) {
      const pattern = `%${input.q}%`;
      conds.push(or(like(kgNodes.label, pattern), like(kgNodes.iri, pattern))!);
    }
    const rows = await db
      .select()
      .from(kgNodes)
      .where(and(...conds))
      .orderBy(kgNodes.classIri, kgNodes.iri)
      .limit(input?.limit ?? 100);
    const twins = rows.filter((r) => r.classIri !== "dtwin:TwinModel");

    const facilityIds = twins
      .filter((t) => t.classIri === "dtwin:WarehouseTwin" || t.classIri === "dtwin:ZoneTwin")
      .map((t) => t.id);
    const countsByTwin = new Map<number, { zones: number; equipment: number }>();
    if (facilityIds.length) {
      const edges = await db
        .select()
        .from(kgEdges)
        .where(
          and(
            eq(kgEdges.workspaceId, ws.id),
            eq(kgEdges.predicateIri, "dtwin:contains"),
            inArray(kgEdges.fromNodeId, facilityIds),
            isNull(kgEdges.deletedAt),
          ),
        )
        .limit(2000);
      const targetIds = [...new Set(edges.map((e) => e.toNodeId))];
      const targets = targetIds.length
        ? await db.select().from(kgNodes).where(inArray(kgNodes.id, targetIds))
        : [];
      const classById = new Map(targets.map((t) => [t.id, t.classIri]));
      for (const e of edges) {
        const cls = classById.get(e.toNodeId);
        const bucket = countsByTwin.get(e.fromNodeId) ?? { zones: 0, equipment: 0 };
        if (cls === "dtwin:ZoneTwin") bucket.zones++;
        if (cls === "dtwin:EquipmentTwin") bucket.equipment++;
        countsByTwin.set(e.fromNodeId, bucket);
      }
    }

    const groups = new Map<string, { classIri: string; count: number; twins: unknown[] }>();
    for (const t of twins) {
      const g = groups.get(t.classIri) ?? { classIri: t.classIri, count: 0, twins: [] };
      g.count++;
      g.twins.push({
        iri: t.iri,
        label: t.label,
        classIri: t.classIri,
        state: stateSummary(t.propsJson),
        contains: countsByTwin.get(t.id) ?? undefined,
        updatedAt: t.updatedAt,
      });
      groups.set(t.classIri, g);
    }
    return {
      workspace: { id: ws.id, name: ws.name, slug: ws.slug },
      total: twins.length,
      groups: [...groups.values()],
    };
  }),

  getTwin: workspaceQuery
    .input(z.object({ iri: z.string().min(1).max(512) }))
    .query(async ({ ctx, input }) => {
      const ws = ctx.workspace;
      const db = getDb();
      const node = await fetchTwinByIri(ws.id, input.iri);

      const [twinModule] = await db
        .select()
        .from(ontologyModules)
        .where(and(eq(ontologyModules.workspaceId, ws.id), eq(ontologyModules.key, TWIN_MODULE_KEY)))
        .limit(1);
      const [klass] = twinModule
        ? await db
            .select()
            .from(ontologyClasses)
            .where(and(eq(ontologyClasses.moduleId, twinModule.id), eq(ontologyClasses.iri, node.classIri)))
            .limit(1)
        : [undefined];
      const hasModelEdges = await db
        .select()
        .from(kgEdges)
        .where(
          and(
            eq(kgEdges.workspaceId, ws.id),
            eq(kgEdges.fromNodeId, node.id),
            eq(kgEdges.predicateIri, "dtwin:hasModel"),
            isNull(kgEdges.deletedAt),
          ),
        )
        .limit(1);
      let modelNode: KgNodeRow | null = null;
      if (hasModelEdges[0]) {
        const [m] = await db.select().from(kgNodes).where(eq(kgNodes.id, hasModelEdges[0].toNodeId)).limit(1);
        modelNode = m ?? null;
      }

      const nodeMap = new Map<number, KgNodeRow>([[node.id, node]]);
      const edgeMap = new Map<number, typeof kgEdges.$inferSelect>();
      let frontier = [node.id];
      for (let d = 0; d < 2; d++) {
        const edges = await db
          .select()
          .from(kgEdges)
          .where(
            and(
              eq(kgEdges.workspaceId, ws.id),
              isNull(kgEdges.deletedAt),
              inArray(kgEdges.predicateIri, [...TWIN_TOPOLOGY_PREDICATES]),
              or(inArray(kgEdges.fromNodeId, frontier), inArray(kgEdges.toNodeId, frontier)),
            ),
          )
          .limit(400);
        const nextIds = new Set<number>();
        for (const e of edges) {
          edgeMap.set(e.id, e);
          if (!nodeMap.has(e.fromNodeId)) nextIds.add(e.fromNodeId);
          if (!nodeMap.has(e.toNodeId)) nextIds.add(e.toNodeId);
        }
        if (!nextIds.size) break;
        const ids = [...nextIds].slice(0, 120);
        const nodes = await db
          .select()
          .from(kgNodes)
          .where(and(inArray(kgNodes.id, ids), isNull(kgNodes.deletedAt)));
        for (const n of nodes) nodeMap.set(n.id, n);
        frontier = ids;
      }
      const subgraphEdges = [...edgeMap.values()].filter(
        (e) => nodeMap.has(e.fromNodeId) && nodeMap.has(e.toNodeId),
      );

      const twinOfEdge = [...edgeMap.values()].find(
        (e) => e.fromNodeId === node.id && e.predicateIri === "dtwin:twinOf",
      );
      const twinOfTarget = twinOfEdge ? (nodeMap.get(twinOfEdge.toNodeId) ?? null) : null;

      return {
        twin: node,
        state: stateSummary(node.propsJson),
        model: {
          class: klass ?? null,
          modelNode,
          dtdlId: modelNode
            ? ((modelNode.propsJson as { dtdlId?: string } | null)?.dtdlId ?? null)
            : null,
        },
        twinOf: twinOfTarget
          ? {
              iri: twinOfTarget.iri,
              label: twinOfTarget.label,
              classIri: twinOfTarget.classIri,
              moduleKey: twinOfTarget.moduleKey,
              props: twinOfTarget.propsJson,
            }
          : null,
        topology: {
          nodes: [...nodeMap.values()].map((n) => ({
            id: n.id,
            iri: n.iri,
            label: n.label,
            classIri: n.classIri,
            moduleKey: n.moduleKey,
          })),
          edges: subgraphEdges,
        },
      };
    }),

  getStateHistory: workspaceQuery
    .input(
      z.object({
        iri: z.string().min(1).max(512),
        key: z.string().min(1).max(64),
        points: z.number().int().min(1).max(500).default(48),
      }),
    )
    .query(async ({ ctx, input }) => {
      const ws = ctx.workspace;
      const db = getDb();
      const node = await fetchTwinByIri(ws.id, input.iri);
      const rows = await db
        .select()
        .from(twinStateLog)
        .where(and(eq(twinStateLog.nodeId, node.id), eq(twinStateLog.key, input.key)))
        .orderBy(desc(twinStateLog.recordedAt))
        .limit(input.points);
      rows.reverse();
      return {
        iri: node.iri,
        label: node.label,
        key: input.key,
        unit: rows[0]?.unit ?? null,
        points: rows.map((r) => ({
          recordedAt: r.recordedAt,
          valueNum: r.valueNum,
          valueText: r.valueText,
        })),
      };
    }),

  exportDtdl: workspaceQuery
    .input(z.object({ iri: z.string().min(1).max(512).optional() }).optional())
    .query(async ({ ctx, input }) => {
      const ws = ctx.workspace;
      let modelNames = TWIN_MODELS.map((m) => m.name);
      let forTwin: { iri: string; label: string; classIri: string } | null = null;
      if (input?.iri) {
        const node = await fetchTwinByIri(ws.id, input.iri);
        const name = node.classIri.replace(/^dtwin:/, "");
        if (!TWIN_MODELS.some((m) => m.name === name)) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `No DTDL model registered for class '${node.classIri}'`,
          });
        }
        modelNames = [name];
        forTwin = { iri: node.iri, label: node.label, classIri: node.classIri };
      }

      const interfaces = buildDtdlDocument(modelNames);
      const doc: unknown =
        interfaces.length === 1 ? interfaces[0] : interfaces;
      return {
        forTwin,
        models: interfaces.map((i) => i["@id"]),
        content: JSON.stringify(doc, null, 2),
      };
    }),
});
