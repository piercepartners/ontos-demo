#!/usr/bin/env node
/**
 * Full-stack end-to-end integration, security, and tamper-detection smoke suite
 * for ontos-demo (`npm run smoke`).
 *
 * Exercises the live Docker Compose stack (`app` + `db` MySQL 8.4 + `engine`
 * Oxigraph `open-ontologies` + one-shot `init` bootstrap):
 *   SMK-01  Localhost-only port binding on the running `app` container (`AT-6`)
 *   SMK-02  `/api/health` and `/health` readiness (MySQL + live Oxigraph engine)
 *   SMK-03  SPA client routes, HTTP security headers, and `/api/*` 404 boundary
 *   SMK-04  Live Acme Corp graph, module, class, property, and Turtle export parity (`AT-1`)
 *   SMK-05  Live deterministic anomaly findings (4 rules) and grounded narrative (`AT-2`)
 *   SMK-06  Live Oxigraph explainable SHACL (`xpSHACL`) and native OWL-RL reasoning (`AT-3`)
 *   SMK-07  Live SHA-256 audit chain verification + MySQL row tamper & recovery (`AT-4`)
 *   SMK-08  Live HTTP method lockdown (403) + SPARQL guard + Oxigraph triple count (`AT-5`)
 *   SMK-09  Live Digital Twins, 48-point telemetry history, DTDL v3 export & search deep-links
 *   SMK-10  Idempotent `init` container re-execution without row duplication
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const BASE_URL = (process.env.BASE_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");
const COMPOSE_PROJECT_NAME = process.env.COMPOSE_PROJECT_NAME || "";
const SKIP_DOCKER = process.env.SMOKE_SKIP_DOCKER === "1";

const composeArgs = COMPOSE_PROJECT_NAME ? ["compose", "-p", COMPOSE_PROJECT_NAME] : ["compose"];

function runDocker(args, input) {
  return execFileSync("docker", [...composeArgs, ...args], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    input,
    stdio: [input !== undefined ? "pipe" : "ignore", "pipe", "pipe"],
  });
}

async function trpcGet(procedure, input) {
  const qs =
    input === undefined
      ? ""
      : `?input=${encodeURIComponent(JSON.stringify({ json: input }))}`;
  const url = `${BASE_URL}/api/trpc/${procedure}${qs}`;
  const res = await fetch(url, { method: "GET" });
  const text = await res.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`Non-JSON response from ${url} (${res.status}): ${text.slice(0, 240)}`);
  }
  if (!res.ok) {
    throw new Error(`tRPC ${procedure} failed (${res.status}): ${text.slice(0, 300)}`);
  }
  return parsed?.result?.data?.json;
}

async function main() {
  console.log(`Running ontos-demo full-stack smoke suite against ${BASE_URL}...`);

  /* ── SMK-01: Localhost-only Docker port binding (AT-6) ────────── */
  if (!SKIP_DOCKER) {
    const portOut = runDocker(["port", "app", "3000"]).trim();
    const lines = portOut.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    assert.ok(lines.length > 0, "Expected `docker compose port app 3000` to report a bound host port");
    for (const line of lines) {
      assert.ok(
        line.startsWith("127.0.0.1:"),
        `Expected app port binding on 127.0.0.1 only, got '${line}'`,
      );
    }
    console.log(`PASS [SMK-01] Container port binding restricted to localhost (${lines.join(", ")}).`);
  }

  /* ── SMK-02: Health & readiness endpoints ─────────────────────── */
  for (const route of ["/api/health", "/health"]) {
    const res = await fetch(`${BASE_URL}${route}`);
    assert.equal(res.status, 200, `${route} expected HTTP 200`);
    const body = await res.json();
    assert.equal(body.status, "ok", `${route} expected status 'ok'`);
    assert.equal(body.readOnly, true, `${route} expected readOnly=true`);
    assert.equal(body.database, "connected", `${route} expected database='connected'`);
    assert.equal(
      body.semanticEngine?.status,
      "connected",
      `${route} expected semanticEngine.status='connected'`,
    );
    assert.ok(
      typeof body.semanticEngine?.version === "string" && body.semanticEngine.version.length > 0,
      `${route} expected non-empty semanticEngine.version`,
    );
  }
  console.log("PASS [SMK-02] /api/health and /health report connected MySQL + Oxigraph semantic engine.");

  /* ── SMK-03: SPA routes, built assets, security headers & 404 ─── */
  const spaRoutes = [
    "/",
    "/app",
    "/app/library",
    "/app/studio",
    "/app/sandbox",
    "/app/explorer",
    "/app/insights",
    "/app/twins",
    "/app/audit",
    "/app/guide",
    "/app/landscape",
  ];
  let rootHtml = "";
  for (const route of spaRoutes) {
    const res = await fetch(`${BASE_URL}${route}`, {
      headers: { accept: "text/html,application/xhtml+xml,*/*;q=0.8" },
    });
    assert.equal(res.status, 200, `SPA route ${route} expected HTTP 200`);
    const ct = res.headers.get("content-type") || "";
    assert.ok(ct.includes("text/html"), `SPA route ${route} expected text/html, got '${ct}'`);
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
    assert.ok((res.headers.get("x-request-id") || "").length > 0, "Expected x-request-id header");
    const html = await res.text();
    assert.ok(html.includes('<div id="root">'), `SPA route ${route} missing root mount element`);
    if (route === "/") rootHtml = html;
  }
  const assetRefs = [...rootHtml.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(assetRefs.length >= 2, "Expected built JS and CSS /assets/* references in index.html");
  for (const assetPath of assetRefs) {
    const assetRes = await fetch(`${BASE_URL}${assetPath}`);
    assert.equal(assetRes.status, 200, `Built asset ${assetPath} expected HTTP 200`);
    const body = await assetRes.text();
    assert.ok(body.length > 100, `Built asset ${assetPath} unexpectedly empty`);
  }
  const notFoundRes = await fetch(`${BASE_URL}/api/nonexistent-probe`, {
    headers: { accept: "application/json" },
  });
  assert.equal(notFoundRes.status, 404, "Unknown /api/* route must return HTTP 404");
  console.log(
    `PASS [SMK-03] Verified ${spaRoutes.length} SPA routes, ${assetRefs.length} compiled assets, security headers, and 404 boundary.`,
  );

  /* ── SMK-04: Seeded Acme Corp graph & ontology parity (AT-1) ──── */
  const overview = await trpcGet("dashboard.overview");
  assert.equal(overview.kpis.totalNodes, 3621);
  assert.equal(overview.kpis.totalEdges, 7744);
  assert.equal(overview.kpis.totalClasses, 57);
  assert.equal(overview.kpis.modulesActive, 6);
  assert.ok(overview.kpis.openInsights >= 4);

  const graphStats = await trpcGet("graph.stats");
  assert.equal(graphStats.totals.nodes, 3621);
  assert.equal(graphStats.totals.edges, 7744);

  const modules = await trpcGet("ontology.listModules");
  assert.deepEqual(
    modules.map((m) => m.key),
    ["compliance", "finance", "hr", "legal", "logistics", "twin"],
  );
  assert.equal(
    modules.reduce((s, m) => s + m.classCount, 0),
    57,
  );
  assert.equal(
    modules.reduce((s, m) => s + m.propertyCount, 0),
    65,
  );
  assert.equal(
    modules.reduce((s, m) => s + m.instanceCount, 0),
    3621,
  );

  for (const mod of modules) {
    const exported = await trpcGet("ontology.exportModule", {
      moduleKey: mod.key,
      format: "turtle",
    });
    assert.ok(
      exported.content.includes("@prefix"),
      `Expected Turtle @prefix header for module ${mod.key}`,
    );
  }
  console.log("PASS [SMK-04] Verified live Acme Corp counts (3,621 nodes, 7,744 edges, 57 classes, 65 properties, 6 modules).");

  /* ── SMK-05: Deterministic anomaly detection & narrative (AT-2) ─ */
  const anomalies = await trpcGet("insights.list", { type: "anomaly" });
  assert.equal(anomalies.length, 4, "Expected exactly 4 anomaly findings");
  assert.deepEqual(
    new Set(anomalies.map((a) => a.ruleId)),
    new Set([
      "vendor-payment-without-contract",
      "transaction-without-cost-center",
      "control-without-evidence-90d",
      "twin-cold-chain-excursion",
    ]),
  );
  for (const finding of anomalies) {
    assert.ok(
      Array.isArray(finding.evidenceJson?.nodeIds) && finding.evidenceJson.nodeIds.length > 0,
      `Anomaly ${finding.ruleId} missing evidence nodeIds`,
    );
  }
  const narrative = await trpcGet("insights.narrative", { period: "week" });
  assert.equal(narrative.grounding.nodes, 3621);
  assert.equal(narrative.grounding.edges, 7744);
  assert.ok(narrative.body.length > 80);
  console.log("PASS [SMK-05] Verified 4 deterministic anomaly rules with evidence subgraphs and grounded narrative.");

  /* ── SMK-06: Live Oxigraph SHACL & OWL-RL reasoning (AT-3) ────── */
  const expectedNonConforming = new Set(["compliance", "finance", "hr", "legal"]);
  let totalExplainedViolations = 0;
  for (const mod of modules) {
    const shacl = await trpcGet("ontology.validateShacl", { moduleKey: mod.key });
    assert.ok(!shacl.engineOffline, `Semantic engine unexpectedly offline during SHACL validation of ${mod.key}`);
    assert.ok(!shacl.noConstraints, `Expected SHACL constraints on module ${mod.key}`);
    if (expectedNonConforming.has(mod.key)) {
      assert.equal(shacl.conforms, false, `Expected planted SHACL violations in ${mod.key}`);
      assert.ok(shacl.explainedViolations.length > 0, `Expected explainedViolations in ${mod.key}`);
      totalExplainedViolations += shacl.explainedViolations.length;
      for (const ev of shacl.explainedViolations.slice(0, 15)) {
        assert.match(ev.signature, /^[0-9a-f]{16}$/);
        assert.equal(ev.justificationTree?.root?.type, "conclusion");
        const childTypes = (ev.justificationTree?.root?.children ?? []).map((c) => c.type).sort();
        assert.deepEqual(childTypes, ["evidence", "premise", "remediation"]);
        assert.ok(ev.humanExplanation.length > 20);
        assert.ok(ev.remediationAction.length > 20);
      }
    } else {
      assert.equal(shacl.conforms, true, `Expected module ${mod.key} to conform to SHACL`);
      assert.equal(shacl.violationCount, 0);
    }
  }
  assert.ok(totalExplainedViolations >= 600, `Expected >= 600 seeded SHACL violations, got ${totalExplainedViolations}`);

  const reasoner = await trpcGet("ontology.runReasoner", { moduleKey: "hr", profile: "owl-rl" });
  assert.ok(
    reasoner.reasoner.startsWith("open-ontologies ("),
    `Expected native Oxigraph reasoner, got '${reasoner.reasoner}'`,
  );
  assert.equal(reasoner.consistent, true);
  assert.ok(reasoner.inferredCount > 0, "Expected OWL-RL reasoner to materialize inferred triples");
  console.log(
    `PASS [SMK-06] Verified live Oxigraph xpSHACL (${totalExplainedViolations} explained violations) and native OWL-RL reasoner (${reasoner.inferredCount} inferred triples).`,
  );

  /* ── SMK-07: SHA-256 audit chain + live DB tamper & restore (AT-4) */
  const initialVerify = await trpcGet("audit.verify");
  assert.equal(initialVerify.intact, true, "Initial audit chain must verify intact=true");
  assert.equal(initialVerify.totalRows, 25);
  assert.equal(initialVerify.brokenAtRowId, null);

  const auditList = await trpcGet("audit.list", { limit: 30 });
  assert.equal(auditList.entries.length, 25);
  assert.equal(auditList.chainValid, true);

  if (!SKIP_DOCKER) {
    const mysqlArgs = [
      "exec",
      "-T",
      "db",
      "mysql",
      "-uontos_demo",
      "-pontos_demo_only_pass",
      "-N",
      "-B",
      "ontos_demo",
      "-e",
    ];
    const origHash = runDocker([...mysqlArgs, "SELECT hash FROM audit_log WHERE id = 7;"]).trim();
    assert.match(origHash, /^[0-9a-f]{64}$/, `Expected 64-hex hash on audit_log id=7, got '${origHash}'`);

    try {
      runDocker([...mysqlArgs, "UPDATE audit_log SET hash = REPEAT('0', 64) WHERE id = 7;"]);
      const tamperedVerify = await trpcGet("audit.verify");
      assert.equal(tamperedVerify.intact, false, "Tampered audit chain must report intact=false");
      assert.equal(tamperedVerify.brokenAtRowId, 7, "Tampered audit chain must pinpoint brokenAtRowId=7");
      assert.match(String(tamperedVerify.brokenReason), /hash mismatch/i);

      const tamperedList = await trpcGet("audit.list", { limit: 5 });
      assert.equal(tamperedList.chainValid, false, "audit.list must report chainValid=false while tampered");
    } finally {
      runDocker([...mysqlArgs, `UPDATE audit_log SET hash = '${origHash}' WHERE id = 7;`]);
    }

    const restoredVerify = await trpcGet("audit.verify");
    assert.equal(restoredVerify.intact, true, "Restored audit chain must verify intact=true");
    assert.equal(restoredVerify.totalRows, 25);
    assert.equal(restoredVerify.brokenAtRowId, null);
  }
  console.log("PASS [SMK-07] Verified SHA-256 audit chain integrity (25 rows) and live MySQL row #7 tamper detection + restore.");

  /* ── SMK-08: HTTP verb lockdown & SPARQL guard + triple count (AT-5) */
  const blockedMethods = ["POST", "PUT", "PATCH", "DELETE"];
  const blockedPaths = [
    "/api/health",
    "/api/sparql",
    "/api/trpc/dashboard.overview",
    "/api/import",
    "/api/admin",
  ];
  for (const method of blockedMethods) {
    for (const target of blockedPaths) {
      const res = await fetch(`${BASE_URL}${target}`, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ probe: true }),
      });
      assert.equal(res.status, 403, `Expected ${method} ${target} to fail with HTTP 403, got ${res.status}`);
    }
  }

  const forbiddenSparql = [
    'INSERT DATA { <urn:a> <urn:b> "c" }',
    "DELETE WHERE { ?s ?p ?o }",
    "DROP GRAPH <urn:g>",
  ];
  for (const q of forbiddenSparql) {
    const res = await fetch(`${BASE_URL}/api/sparql?query=${encodeURIComponent(q)}`);
    assert.equal(res.status, 403, `Expected mutating SPARQL on /api/sparql to return 403`);
  }

  const trpcMutateSparql = await fetch(
    `${BASE_URL}/api/trpc/graph.sparqlQuery?input=${encodeURIComponent(
      JSON.stringify({ json: { query: 'INSERT DATA { <urn:a> <urn:b> "c" }' } }),
    )}`,
  );
  assert.equal(trpcMutateSparql.status, 400, "Expected graph.sparqlQuery to reject INSERT DATA with 400");

  const countQuery = "SELECT (COUNT(*) AS ?n) WHERE { ?s ?p ?o }";
  const sparqlHttpRes = await fetch(`${BASE_URL}/api/sparql?query=${encodeURIComponent(countQuery)}`);
  assert.equal(sparqlHttpRes.status, 200);
  const sparqlHttpBody = await sparqlHttpRes.json();
  const rawCount = sparqlHttpBody?.results?.bindings?.[0]?.n?.value ?? "";
  const tripleCount = Number(String(rawCount).replace(/^"?(\d+)"?.*$/, "$1"));
  assert.equal(tripleCount, 28502, `Expected 28,502 synced RDF triples in Oxigraph, got '${rawCount}'`);

  const sparqlTrpc = await trpcGet("graph.sparqlQuery", { query: countQuery, autoSync: false });
  assert.equal(sparqlTrpc.count, 1);
  console.log(`PASS [SMK-08] Verified HTTP 403 write lockdown, SPARQL mutation refusal, and ${tripleCount.toLocaleString("en-US")} RDF triples in Oxigraph.`);

  /* ── SMK-09: Digital Twins, telemetry, DTDL v3 & search links ──── */
  const twinsList = await trpcGet("twin.listTwins", { limit: 500 });
  assert.equal(twinsList.total, 130);

  const whDublin = await trpcGet("twin.getTwin", { iri: "dtwin:log/warehouse-01" });
  assert.equal(whDublin.twinOf?.iri, "log:Warehouse/WH-Dublin");

  const whRotterdam = await trpcGet("twin.getTwin", { iri: "dtwin:log/warehouse-04" });
  assert.equal(whRotterdam.twinOf?.iri, "log:Warehouse/WH-Rotterdam");

  const coldZone = await trpcGet("twin.getTwin", {
    iri: "dtwin:log/warehouse-01/zone-cold-chain",
  });
  assert.equal(coldZone.twin.label, "WH-Dublin — cold-chain zone");
  assert.equal(coldZone.state.zoneType, "cold-chain");
  assert.ok(Number(coldZone.state.temperature) > 6, "Expected cold-chain excursion > 6 °C on WH-Dublin zone");

  const history = await trpcGet("twin.getStateHistory", {
    iri: "dtwin:log/warehouse-01/zone-cold-chain",
    key: "temperature",
    points: 48,
  });
  assert.equal(history.points.length, 48);

  const dtdlExport = await trpcGet("twin.exportDtdl", {});
  assert.equal(dtdlExport.models.length, 10);
  const dtdlParsed = JSON.parse(dtdlExport.content);
  assert.equal(Array.isArray(dtdlParsed), true);
  assert.equal(dtdlParsed.length, 10);
  for (const iface of dtdlParsed) {
    const ctx = Array.isArray(iface["@context"]) ? iface["@context"] : [iface["@context"]];
    assert.equal(ctx[0], "dtmi:dtdl:context;3");
    assert.equal(iface["@type"], "Interface");
  }

  const searchRes = await trpcGet("search.global", { query: "Rotterdam" });
  assert.ok(searchRes.total > 0, "Expected search.global('Rotterdam') to return matches");
  for (const item of searchRes.results) {
    assert.ok(item.href.startsWith("/app/"), `Unexpected search href '${item.href}'`);
    assert.ok(!item.href.includes("?focus="), `Stale '?focus=' deep-link found: '${item.href}'`);
  }
  assert.ok(
    searchRes.results.some((r) => r.href.startsWith("/app/twins?twin=")),
    "Expected twin search result to deep-link to /app/twins?twin=",
  );
  assert.ok(
    searchRes.results.some((r) => r.href.startsWith("/app/explorer?iri=")),
    "Expected domain search result to deep-link to /app/explorer?iri=",
  );

  const subgraph = await trpcGet("graph.getSubgraph", {
    centerIri: "fin:Vendor/V-2291",
    depth: 1,
    limit: 80,
  });
  assert.ok(subgraph.nodes.length > 1 && subgraph.edges.length > 0);
  console.log("PASS [SMK-09] Verified 130 digital twins, 48-point cold-chain telemetry, 10 DTDL v3 interfaces, subgraph, and search deep-links.");

  /* ── SMK-10: Idempotent bootstrap re-run ──────────────────────── */
  if (!SKIP_DOCKER) {
    const initOut = runDocker(["run", "--rm", "--no-deps", "init"]);
    assert.ok(
      initOut.includes("demo workspace already seeded"),
      `Expected idempotent init skip message, got:\n${initOut}`,
    );
    assert.ok(initOut.includes("bootstrap complete"));

    const afterInit = await trpcGet("dashboard.overview");
    assert.equal(afterInit.kpis.totalNodes, 3621);
    assert.equal(afterInit.kpis.totalEdges, 7744);
    console.log("PASS [SMK-10] Verified idempotent `init` re-run preserves exact workspace totals (3,621 nodes, 7,744 edges).");
  }

  /* ── AT-1: UI loads and workspace reports node and edge counts within 1% of the seed's own totals ── */
  {
    const uiRes = await fetch(`${BASE_URL}/app`, {
      headers: { accept: "text/html,application/xhtml+xml,*/*;q=0.8" },
    });
    assert.equal(uiRes.status, 200, "AT-1 expected /app UI HTML HTTP 200");
    const uiHtml = await uiRes.text();
    assert.ok(uiHtml.includes('<div id="root">'), "AT-1 expected root mount element in /app HTML");

    const liveOverview = await trpcGet("dashboard.overview");
    const liveAudit = await trpcGet("audit.list", { limit: 30 });
    const snapStats = liveOverview?.kpis?.snapshot?.statsJson;
    assert.ok(
      snapStats && typeof snapStats.nodes === "number" && typeof snapStats.edges === "number",
      "AT-1 expected seed snapshot v48 statsJson on dashboard.overview",
    );
    const twinBatchEntry = liveAudit.entries.find(
      (entry) => entry.entityType === "twin_batch" && entry.entityId === "twin",
    );
    const twinBatchPayload = twinBatchEntry?.payloadJson?.payload ?? twinBatchEntry?.payloadJson;
    assert.ok(twinBatchPayload, "AT-1 expected twin_batch seed audit payload");

    const seedOwnNodes = Number(snapStats.nodes) + Number(twinBatchPayload.totalTwinNodes);
    const seedOwnEdges = Number(snapStats.edges) + Number(twinBatchPayload.edges);
    assert.ok(seedOwnNodes > 0 && seedOwnEdges > 0, "AT-1 expected positive seed totals");

    const liveNodes = Number(liveOverview.kpis.totalNodes);
    const liveEdges = Number(liveOverview.kpis.totalEdges);
    const nodeRelDiff = Math.abs(liveNodes - seedOwnNodes) / seedOwnNodes;
    const edgeRelDiff = Math.abs(liveEdges - seedOwnEdges) / seedOwnEdges;
    assert.ok(
      nodeRelDiff <= 0.01,
      `AT-1 expected live nodes (${liveNodes}) within 1% of seed total (${seedOwnNodes}), got ${(nodeRelDiff * 100).toFixed(3)}%`,
    );
    assert.ok(
      edgeRelDiff <= 0.01,
      `AT-1 expected live edges (${liveEdges}) within 1% of seed total (${seedOwnEdges}), got ${(edgeRelDiff * 100).toFixed(3)}%`,
    );
    console.log(
      `PASS [AT-1] UI loaded; workspace reports ${liveNodes} nodes (seed total ${seedOwnNodes}, diff ${(nodeRelDiff * 100).toFixed(2)}%) and ${liveEdges} edges (seed total ${seedOwnEdges}, diff ${(edgeRelDiff * 100).toFixed(2)}%).`,
    );
  }

  /* ── AT-6: Running stack makes no network call outside compose network and names no model provider or API key ── */
  if (!SKIP_DOCKER) {
    const containerIds = runDocker(["ps", "-q"])
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    assert.ok(containerIds.length >= 3, `AT-6 expected >= 3 running compose containers, got ${containerIds.length}`);

    const inspected = JSON.parse(
      execFileSync("docker", ["inspect", ...containerIds], {
        cwd: REPO_ROOT,
        encoding: "utf8",
      }),
    );

    const ipv4ToUint32 = (ip) => {
      const p = ip.split(".").map((n) => Number(n));
      return (((p[0] << 24) | (p[1] << 16) | (p[2] << 8) | p[3]) >>> 0);
    };
    const inCidr = (ip, baseIp, prefixLen) => {
      if (!prefixLen || prefixLen <= 0) return false;
      const mask = prefixLen >= 32 ? 0xffffffff : (~((1 << (32 - prefixLen)) - 1)) >>> 0;
      return (ipv4ToUint32(ip) & mask) === (ipv4ToUint32(baseIp) & mask);
    };
    const decodeIpv4Le = (hex8) => {
      const b0 = parseInt(hex8.slice(6, 8), 16);
      const b1 = parseInt(hex8.slice(4, 6), 16);
      const b2 = parseInt(hex8.slice(2, 4), 16);
      const b3 = parseInt(hex8.slice(0, 2), 16);
      return `${b0}.${b1}.${b2}.${b3}`;
    };

    const composeCidrs = [];
    const disallowedEnvNameRe = /(?:API_KEY|MODEL|PROVIDER|LLM|EMBEDDING|SECRET)/i;
    const allowedContainerEnvKeys = new Set([
      "PATH",
      "HOSTNAME",
      "HOME",
      "TERM",
      "SHLVL",
      "PWD",
      "LANG",
      "LC_ALL",
      "TZ",
      "NODE_VERSION",
      "YARN_VERSION",
      "NODE_ENV",
      "ONTOS_DEMO_READONLY",
      "PORT",
      "DATABASE_URL",
      "OPEN_ONTOLOGIES_URL",
      "SHACL_EXCHANGE_DIR",
      "GOSU_VERSION",
      "MYSQL_MAJOR",
      "MYSQL_VERSION",
      "MYSQL_SHELL_VERSION",
      "MYSQL_ROOT_PASSWORD",
      "MYSQL_DATABASE",
      "MYSQL_USER",
      "MYSQL_PASSWORD",
      "SSL_CERT_FILE",
      "RUST_LOG",
    ]);
    const allowedUrlHosts = new Set(["engine", "db", "localhost", "127.0.0.1"]);

    for (const c of inspected) {
      const cName = String(c.Name || c.Id || "").replace(/^\//, "");
      const ports = c?.NetworkSettings?.Ports || {};
      for (const [portSpec, bindings] of Object.entries(ports)) {
        if (!Array.isArray(bindings)) continue;
        for (const b of bindings) {
          assert.equal(
            b.HostIp,
            "127.0.0.1",
            `AT-6 expected container ${cName} port ${portSpec} bound to 127.0.0.1, got '${b.HostIp}'`,
          );
        }
      }

      const nets = c?.NetworkSettings?.Networks || {};
      for (const net of Object.values(nets)) {
        if (net?.IPAddress && net?.IPPrefixLen) {
          composeCidrs.push({ ip: net.IPAddress, prefixLen: Number(net.IPPrefixLen) });
        }
      }

      for (const envEntry of c?.Config?.Env || []) {
        const eqIdx = envEntry.indexOf("=");
        const key = eqIdx >= 0 ? envEntry.slice(0, eqIdx) : envEntry;
        const val = eqIdx >= 0 ? envEntry.slice(eqIdx + 1) : "";
        assert.ok(
          !disallowedEnvNameRe.test(key),
          `AT-6 disallowed model-provider or API-key env var '${key}' on container ${cName}`,
        );
        assert.ok(
          allowedContainerEnvKeys.has(key),
          `AT-6 unexpected unallowlisted env var '${key}' on container ${cName}`,
        );
        for (const m of val.matchAll(/https?:\/\/([^/:?#\s]+)/gi)) {
          assert.ok(
            allowedUrlHosts.has(m[1].toLowerCase()),
            `AT-6 disallowed external URL host '${m[1]}' in ${cName} env '${key}'`,
          );
        }
      }
    }
    assert.ok(composeCidrs.length > 0, "AT-6 expected at least one compose network subnet");

    const procNetRaw = runDocker([
      "exec",
      "-T",
      "app",
      "node",
      "-e",
      "const fs=require('fs'); console.log(JSON.stringify({tcp:fs.existsSync('/proc/net/tcp')?fs.readFileSync('/proc/net/tcp','utf8'):'',tcp6:fs.existsSync('/proc/net/tcp6')?fs.readFileSync('/proc/net/tcp6','utf8'):''}));",
    ]).trim();
    const procNet = JSON.parse(procNetRaw);

    const checkSocketTable = (tableText, isV6) => {
      const rows = tableText.split(/\r?\n/).slice(1).map((l) => l.trim()).filter(Boolean);
      for (const row of rows) {
        const cols = row.split(/\s+/);
        if (cols.length < 4) continue;
        const [, localAddr, remAddr] = cols;
        const localPort = parseInt(localAddr.split(":")[1] || "0", 16);
        const [remHex, remPortHex] = remAddr.split(":");
        const remPort = parseInt(remPortHex || "0", 16);
        // Skip listening sockets (remPort === 0) and inbound host-forwarded requests to app listener (:3000)
        if (remPort === 0 || localPort === 3000) continue;

        let remoteIp = "";
        if (!isV6) {
          remoteIp = decodeIpv4Le(remHex);
        } else if (/^0{32}$/i.test(remHex)) {
          continue;
        } else if (/^0{24}01000000$/i.test(remHex)) {
          continue;
        } else {
          const v4Mapped = remHex.match(/^0{16}FFFF0000([0-9A-F]{8})$/i);
          remoteIp = v4Mapped ? decodeIpv4Le(v4Mapped[1]) : `ipv6:${remHex}`;
        }

        const allowed =
          remoteIp === "0.0.0.0" ||
          remoteIp.startsWith("127.") ||
          (!remoteIp.startsWith("ipv6:") &&
            composeCidrs.some((cidr) => inCidr(remoteIp, cidr.ip, cidr.prefixLen)));
        assert.ok(
          allowed,
          `AT-6 detected outbound socket outside compose network: ${remoteIp}:${remPort}`,
        );
      }
    };

    checkSocketTable(procNet.tcp || "", false);
    checkSocketTable(procNet.tcp6 || "", true);
    console.log(
      `PASS [AT-6] Verified ${inspected.length} running containers have zero model-provider/API-key env vars, 127.0.0.1-only host bindings, and zero sockets outside the compose network.`,
    );
  }

  console.log("\nALL FULL-STACK SMOKE CHECKS PASSED.");
}

main().catch((err) => {
  console.error("\nSMOKE SUITE FAILED:", err);
  process.exitCode = 1;
});
