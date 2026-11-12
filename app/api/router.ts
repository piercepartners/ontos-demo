import { createRouter, publicQuery } from "./middleware";
import { ontologyRouter } from "./ontologyRouter";
import { graphRouter } from "./graphRouter";
import { insightsRouter } from "./insightsRouter";
import { dashboardRouter } from "./dashboardRouter";
import { twinRouter } from "./twinRouter";
import { searchRouter } from "./searchRouter";
import { auditRouter } from "./auditRouter";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  ontology: ontologyRouter,
  graph: graphRouter,
  insights: insightsRouter,
  dashboard: dashboardRouter,
  twin: twinRouter,
  search: searchRouter,
  audit: auditRouter,
});

export type AppRouter = typeof appRouter;
