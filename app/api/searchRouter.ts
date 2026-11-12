import { z } from "zod";
import { and, eq, isNull, like, or, sql } from "drizzle-orm";
import {
  kgNodes,
  ontologyClasses,
  ontologyProperties,
  ontologyModules,
  insights,
} from "@db/schema";
import { createRouter, workspaceQuery } from "./middleware";
import { getDb } from "./queries/connection";

export type SearchCategory =
  | "instance"
  | "class"
  | "property"
  | "insight";

export interface SearchResult {
  id: number;
  category: SearchCategory;
  title: string;
  subtitle: string;
  moduleKey: string | null;
  href: string;
  meta?: Record<string, unknown>;
}

const RESULT_LIMIT = 8;

export const searchRouter = createRouter({
  global: workspaceQuery
    .input(
      z.object({
        query: z.string().min(1).max(200),
      }),
    )
    .query(async ({ ctx, input }) => {
      const ws = ctx.workspace;
      const db = getDb();
      const q = input.query.trim();
      const literal = q.replace(/[\\%_]/g, (c) => `\\${c}`);
      const pattern = `%${literal}%`;

      const [
        nodeResults,
        classResults,
        propResults,
        insightResults,
      ] = await Promise.all([
        db
          .select({
            id: kgNodes.id,
            label: kgNodes.label,
            iri: kgNodes.iri,
            classIri: kgNodes.classIri,
            moduleKey: kgNodes.moduleKey,
          })
          .from(kgNodes)
          .where(
            and(
              eq(kgNodes.workspaceId, ws.id),
              isNull(kgNodes.deletedAt),
              or(
                like(kgNodes.label, pattern),
                like(kgNodes.iri, pattern),
              ),
            ),
          )
          .orderBy(
            sql`CASE WHEN ${kgNodes.label} LIKE ${literal + "%"} THEN 0 ELSE 1 END`,
            kgNodes.label,
          )
          .limit(RESULT_LIMIT),

        db
          .select({
            id: ontologyClasses.id,
            label: ontologyClasses.label,
            iri: ontologyClasses.iri,
            definition: ontologyClasses.definition,
            moduleId: ontologyClasses.moduleId,
          })
          .from(ontologyClasses)
          .innerJoin(ontologyModules, eq(ontologyClasses.moduleId, ontologyModules.id))
          .where(
            and(
              eq(ontologyModules.workspaceId, ws.id),
              or(
                like(ontologyClasses.label, pattern),
                like(ontologyClasses.iri, pattern),
                like(ontologyClasses.definition, pattern),
              ),
            ),
          )
          .orderBy(
            sql`CASE WHEN ${ontologyClasses.label} LIKE ${literal + "%"} THEN 0 ELSE 1 END`,
            ontologyClasses.label,
          )
          .limit(RESULT_LIMIT),

        db
          .select({
            id: ontologyProperties.id,
            label: ontologyProperties.label,
            iri: ontologyProperties.iri,
            kind: ontologyProperties.kind,
            moduleId: ontologyProperties.moduleId,
            domainClassIri: ontologyClasses.iri,
          })
          .from(ontologyProperties)
          .innerJoin(ontologyModules, eq(ontologyProperties.moduleId, ontologyModules.id))
          .leftJoin(ontologyClasses, eq(ontologyProperties.domainClassId, ontologyClasses.id))
          .where(
            and(
              eq(ontologyModules.workspaceId, ws.id),
              or(
                like(ontologyProperties.label, pattern),
                like(ontologyProperties.iri, pattern),
              ),
            ),
          )
          .orderBy(
            sql`CASE WHEN ${ontologyProperties.label} LIKE ${literal + "%"} THEN 0 ELSE 1 END`,
            ontologyProperties.label,
          )
          .limit(RESULT_LIMIT),

        db
          .select({
            id: insights.id,
            title: insights.title,
            summary: insights.summary,
            severity: insights.severity,
            ruleId: insights.ruleId,
            status: insights.status,
          })
          .from(insights)
          .where(
            and(
              eq(insights.workspaceId, ws.id),
              or(
                like(insights.title, pattern),
                like(insights.summary, pattern),
              ),
            ),
          )
          .orderBy(
            sql`CASE WHEN ${insights.title} LIKE ${literal + "%"} THEN 0 ELSE 1 END`,
            insights.title,
          )
          .limit(RESULT_LIMIT),
      ]);

      const moduleIds = new Set<number>();
      for (const c of classResults) moduleIds.add(c.moduleId);
      for (const p of propResults) moduleIds.add(p.moduleId);

      let moduleKeyMap = new Map<number, string>();
      if (moduleIds.size > 0) {
        const modules = await db
          .select({ id: ontologyModules.id, key: ontologyModules.key })
          .from(ontologyModules)
          .where(eq(ontologyModules.workspaceId, ws.id));
        moduleKeyMap = new Map(modules.map((m) => [m.id, m.key]));
      }

      const results: SearchResult[] = [];

      for (const n of nodeResults) {
        const href =
          n.moduleKey === "twin" && n.classIri !== "dtwin:TwinModel"
            ? `/app/twins?twin=${encodeURIComponent(n.iri)}`
            : `/app/explorer?iri=${encodeURIComponent(n.iri)}`;
        results.push({
          id: n.id,
          category: "instance",
          title: n.label,
          subtitle: n.classIri.split(":")[1] ?? n.classIri,
          moduleKey: n.moduleKey,
          href,
        });
      }

      for (const c of classResults) {
        const mk = moduleKeyMap.get(c.moduleId) ?? null;
        const href = mk
          ? `/app/studio?module=${encodeURIComponent(mk)}&class=${encodeURIComponent(c.iri)}`
          : `/app/studio?class=${encodeURIComponent(c.iri)}`;
        results.push({
          id: c.id,
          category: "class",
          title: c.label,
          subtitle: c.iri,
          moduleKey: mk,
          href,
          meta: c.definition ? { definition: c.definition } : undefined,
        });
      }

      for (const p of propResults) {
        const mk = moduleKeyMap.get(p.moduleId) ?? null;
        const qs = new URLSearchParams();
        if (mk) qs.set("module", mk);
        if (p.domainClassIri) qs.set("class", p.domainClassIri);
        qs.set("property", p.iri);
        const href = `/app/studio?${qs.toString()}`;
        results.push({
          id: p.id,
          category: "property",
          title: p.label,
          subtitle: `${p.kind} · ${p.iri}`,
          moduleKey: mk,
          href,
        });
      }

      for (const i of insightResults) {
        results.push({
          id: i.id,
          category: "insight",
          title: i.title,
          subtitle: `${i.severity} · ${i.status}`,
          moduleKey: null,
          href: `/app/insights?insight=${i.id}`,
          meta: { severity: i.severity, status: i.status, ruleId: i.ruleId },
        });
      }

      return {
        query: q,
        total: results.length,
        results,
      };
    }),
});
