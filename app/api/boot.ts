import { Hono, type Context } from "hono";
import type { HttpBindings } from "@hono/node-server";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { appRouter } from "./router";
import { createContext } from "./context";
import { env } from "./lib/env";
import { shutDownInOrder, type ClosableServer } from "./lib/shutdown";

import { randomUUID } from "node:crypto";
import { secureHeaders } from "hono/secure-headers";
import { cors } from "hono/cors";

import { sql } from "drizzle-orm";
import { getDb } from "./queries/connection";
import { getDemoWorkspace } from "./services/audit";
import { semanticEngine } from "./services/semanticEngine";
import { isReadOnlySparql, MAX_SPARQL_LENGTH } from "./lib/sparqlGuard";

const app = new Hono<{ Bindings: HttpBindings }>();

const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  "*",
  secureHeaders({
    xFrameOptions: "DENY",
    xContentTypeOptions: "nosniff",
    referrerPolicy: "strict-origin-when-cross-origin",
    strictTransportSecurity: "max-age=31536000; includeSubDomains",
    xXssProtection: "1; mode=block",
  }),
);

app.use(
  "*",
  cors({
    origin: (origin) => {
      if (!origin) return "";
      if (
        !env.isProduction &&
        (origin.startsWith("http://localhost:") ||
          origin.startsWith("http://127.0.0.1:") ||
          origin.startsWith("https://localhost:"))
      ) {
        return origin;
      }
      if (allowedOrigins.includes(origin)) {
        return origin;
      }
      return "";
    },
    credentials: true,
    allowMethods: ["GET", "HEAD", "OPTIONS"],
    allowHeaders: ["Content-Type", "x-trpc-source", "x-request-id", "x-auto-sync"],
    maxAge: 86400,
  }),
);

app.use("*", async (c, next) => {
  const reqId = c.req.header("x-request-id") || randomUUID();
  c.header("x-request-id", reqId);
  await next();
});

// Enforce read-only HTTP verbs across the entire server: every POST, PUT, PATCH, DELETE fails with 403.
app.use("*", async (c, next) => {
  const method = c.req.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    return c.json(
      {
        error: "Read-only demonstration build: mutating HTTP methods (POST, PUT, PATCH, DELETE) are disabled.",
      },
      403,
    );
  }
  await next();
});

const healthCheck = async (c: Context<{ Bindings: HttpBindings }>) => {
  try {
    const db = getDb();
    await db.execute(sql`SELECT 1`);
    const engineHealth = await semanticEngine.checkHealth();
    return c.json({
      status: "ok",
      readOnly: true,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      database: "connected",
      semanticEngine: {
        status: engineHealth.alive ? "connected" : "offline",
        version: engineHealth.version,
        url: engineHealth.url,
        latencyMs: engineHealth.latencyMs,
      },
    });
  } catch (err) {
    return c.json(
      {
        status: "error",
        readOnly: true,
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
        database: "disconnected",
        error: err instanceof Error ? err.message : "Database check failed",
      },
      503,
    );
  }
};
app.get("/health", healthCheck);
app.get("/api/health", healthCheck);

// Read-only SPARQL 1.1 GET endpoint (/api/sparql?query=...).
// Refuses INSERT, DELETE, LOAD, CLEAR, CREATE, DROP with HTTP 403.
app.get("/api/sparql", async (c) => {
  const queryText = (c.req.query("query") ?? "").trim();
  if (!queryText) {
    return c.json({ error: "Missing SPARQL query string (parameter 'query')" }, 400);
  }

  if (queryText.length > MAX_SPARQL_LENGTH) {
    return c.json(
      { error: `SPARQL query exceeds the ${MAX_SPARQL_LENGTH} character limit.` },
      400,
    );
  }

  if (!isReadOnlySparql(queryText)) {
    return c.json(
      {
        error:
          "Only read-only SPARQL queries are accepted here (SELECT, ASK, CONSTRUCT, DESCRIBE). Mutating SPARQL operations (INSERT, DELETE, LOAD, CLEAR, CREATE, DROP) are forbidden.",
      },
      403,
    );
  }

  const workspace = await getDemoWorkspace();
  const resync = c.req.header("x-auto-sync") !== "false";

  const isAlive = await semanticEngine.ensureEngineRunning();
  if (!isAlive) {
    return c.json(
      { error: "Semantic engine is currently unavailable. Ensure open-ontologies service is active." },
      503,
    );
  }

  const outcome = await semanticEngine.exclusive(async () => {
    if (resync) {
      await semanticEngine.syncWorkspace(workspace.id);
    } else {
      await semanticEngine.ensureWorkspaceLoaded(workspace.id);
    }
    try {
      return { res: await semanticEngine.querySparql(queryText) };
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) };
    }
  });

  if ("error" in outcome) {
    return c.json({ error: outcome.error }, 400);
  }

  return c.json(sparqlJson(outcome.res));
});

function sparqlJson(res: { variables: string[]; results: Record<string, string>[] }) {
  return {
    head: { vars: res.variables },
    results: {
      bindings: res.results.map((r) => {
        const row: Record<string, { type: string; value: string }> = {};
        for (const [k, v] of Object.entries(r)) {
          const clean = v.replace(/^<|>$/g, "");
          row[k] = {
            type: v.startsWith("<") && v.endsWith(">") ? "uri" : "literal",
            value: clean,
          };
        }
        return row;
      }),
    },
  };
}

app.use("/api/trpc/*", async (c) => {
  return fetchRequestHandler({
    endpoint: "/api/trpc",
    req: c.req.raw,
    router: appRouter,
    createContext,
  });
});

app.all("/api/*", (c) => c.json({ error: "Not Found" }, 404));

app.onError((err, c) => {
  const reqId = c.req.header("x-request-id") || "unknown";
  console.error(`[error] Request ${reqId} failed on ${c.req.method} ${c.req.url}:`, err);
  return c.json(
    {
      error: "Internal Server Error",
      requestId: reqId,
      ...(env.isProduction ? {} : { details: err.message }),
    },
    500,
  );
});

process.on("uncaughtException", (err) => {
  console.error("[process] Fatal Uncaught Exception:", err);
});

process.on("unhandledRejection", (reason) => {
  console.error("[process] Unhandled Promise Rejection:", reason);
});

export default app;

let serverHandle: ClosableServer | undefined;

if (env.isProduction) {
  const { serve } = await import("@hono/node-server");
  const { serveStaticFiles } = await import("./lib/vite");
  serveStaticFiles(app);

  const port = parseInt(process.env.PORT || "3000");
  serverHandle = serve({ fetch: app.fetch, port }, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
}

let shuttingDown = false;
const gracefulShutdown = async (signal: string) => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[process] Received ${signal}. Initiating deterministic graceful teardown...`);
  const code = await shutDownInOrder({
    server: serverHandle,
    graceMs: 5_000,
    closeDatabase: async () => {
      const { closeDb } = await import("./queries/connection");
      await closeDb();
    },
  });
  process.exit(code);
};

process.on("SIGTERM", () => void gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => void gracefulShutdown("SIGINT"));
