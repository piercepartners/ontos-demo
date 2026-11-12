import { z } from "zod";
import { and, desc, eq, lt } from "drizzle-orm";
import { auditLog } from "@db/schema";
import { createRouter, workspaceQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { verifyAuditChain, verifyAuditChainDetailed } from "./services/audit";

export const auditRouter = createRouter({
  list: workspaceQuery
    .input(
      z
        .object({
          cursor: z.number().int().positive().optional(),
          limit: z.number().int().min(1).max(100).default(30),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const ws = ctx.workspace;
      const db = getDb();
      const conds = [eq(auditLog.workspaceId, ws.id)];
      if (input?.cursor) conds.push(lt(auditLog.id, input.cursor));
      const rows = await db
        .select()
        .from(auditLog)
        .where(and(...conds))
        .orderBy(desc(auditLog.id))
        .limit((input?.limit ?? 30) + 1);
      const limit = input?.limit ?? 30;
      const entries = rows.slice(0, limit);
      const nextCursor = rows.length > limit ? entries[entries.length - 1]?.id ?? null : null;
      const chainValid = await verifyAuditChain(ws.id);
      return { entries, nextCursor, chainValid };
    }),

  verify: workspaceQuery.query(async ({ ctx }) => {
    return verifyAuditChainDetailed(ctx.workspace.id);
  }),
});
