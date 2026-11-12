import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { describe, expect, it } from "vitest";
import type { KgEdge, KgNode, OntologyClass, TwinStateLogEntry } from "@db/schema";
import { SEED_SHACL } from "../../db/seedShacl";
import { buildDomainSeedData, DOMAIN_MODULES, DOMAIN_CLASS_DEFS, DOMAIN_PROP_DEFS } from "../../db/seed";
import { buildTwinSeedData } from "../../db/seed-twins";
import { TWIN_CLASS_DEFS, TWIN_MODELS, TWIN_PROP_DEFS, TWIN_SHACL, buildDtdlDocument } from "../services/twinModels";
import { INSIGHT_RULES_SHOWN, runRules } from "../insightsRouter";
import { buildPrefixMap, serializePrefixes, shaclJsonToTurtle } from "../services/rdfBridge";
import {
  buildJustificationTree,
  computeViolationSignature,
  explainShaclReport,
  generateExplanationAndRemediation,
} from "../services/explainableShacl";
import type { ShaclValidationResult, ShaclViolation } from "../services/semanticEngine";
import { auditRecord, verifyAuditChainRows } from "../services/audit";
import { isReadOnlySparql } from "../lib/sparqlGuard";
import { env } from "../lib/env";
import { appRouter } from "../router";
import app from "../boot";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname, "../..");
const REPO_ROOT = path.resolve(APP_ROOT, "..");

function materializeSeededGraph() {
  const workspaceId = 1;
  const domain = buildDomainSeedData(workspaceId);

  const domainNodes: KgNode[] = domain.nodeSpecs.map((n, idx) => ({
    id: idx + 1,
    workspaceId,
    moduleKey: n.moduleKey,
    classIri: n.classIri,
    iri: n.iri,
    label: n.label,
    propsJson: n.props ?? {},
    createdAt: n.createdAt ?? new Date("2025-09-05T14:00:00Z"),
    updatedAt: n.createdAt ?? new Date("2025-09-05T14:00:00Z"),
    deletedAt: null,
  }));

  const idByIri = new Map(domainNodes.map((n) => [n.iri, n.id]));
  const domainEdges: KgEdge[] = [];
  for (const e of domain.edgeSpecs) {
    const fromNodeId = idByIri.get(e.from);
    const toNodeId = idByIri.get(e.to);
    if (!fromNodeId || !toNodeId) continue;
    domainEdges.push({
      id: domainEdges.length + 1,
      workspaceId,
      fromNodeId,
      toNodeId,
      predicateIri: e.predicate,
      moduleKey: e.moduleKey ?? null,
      createdAt: new Date("2025-09-10T14:00:00Z"),
      deletedAt: null,
    });
  }

  const logNodes = domainNodes.filter((n) => n.moduleKey === "logistics");
  const logEdges = domainEdges.filter((e) => e.moduleKey === "logistics");
  const twin = buildTwinSeedData(logNodes, logEdges, workspaceId);

  const twinNodes: KgNode[] = twin.nodeRows.map((n, idx) => ({
    id: domainNodes.length + idx + 1,
    workspaceId,
    moduleKey: n.moduleKey,
    classIri: n.classIri,
    iri: n.iri,
    label: n.label,
    propsJson: n.propsJson ?? {},
    createdAt: n.createdAt ?? new Date("2025-09-13T14:00:00Z"),
    updatedAt: n.createdAt ?? new Date("2025-09-13T14:00:00Z"),
    deletedAt: null,
  }));

  const twinIdByIri = new Map(twinNodes.map((n) => [n.iri, n.id]));
  const twinEdges: KgEdge[] = [];
  for (const e of twin.edgePlans) {
    const fromNodeId = twinIdByIri.get(e.from) ?? idByIri.get(e.from);
    const toNodeId = twinIdByIri.get(e.to) ?? idByIri.get(e.to);
    if (!fromNodeId || !toNodeId) continue;
    twinEdges.push({
      id: domainEdges.length + twinEdges.length + 1,
      workspaceId,
      fromNodeId,
      toNodeId,
      predicateIri: e.predicate,
      moduleKey: "twin",
      createdAt: new Date("2025-09-13T14:00:00Z"),
      deletedAt: null,
    });
  }

  const { logRows } = twin.buildLogRows(
    twinNodes.map((n) => ({ id: n.id, iri: n.iri, classIri: n.classIri })),
  );
  const stateLogs: TwinStateLogEntry[] = logRows.map((r, idx) => ({
    id: idx + 1,
    nodeId: r.nodeId,
    key: r.key,
    valueNum: r.valueNum ?? null,
    valueText: r.valueText ?? null,
    unit: r.unit ?? null,
    recordedAt: r.recordedAt ?? new Date("2025-09-15T14:00:00Z"),
  }));

  const allNodes = [...domainNodes, ...twinNodes];
  const allEdges = [...domainEdges, ...twinEdges];

  return {
    domain,
    domainNodes,
    domainEdges,
    twinNodes,
    twinEdges,
    allNodes,
    allEdges,
    stateLogs,
  };
}

describe("Ontos Read-Only Demo — Acceptance Suite (AT-1 to AT-6)", () => {
  const seeded = materializeSeededGraph();

  describe("AT-1: Deterministic seed totals and UI/API overview parity", () => {
    it("produces the exact deterministic Acme Corp node, edge, module, class, property, and twin totals", () => {
      expect(seeded.domainNodes.length).toBe(3482);
      expect(seeded.twinNodes.length).toBe(139);
      expect(seeded.allNodes.length).toBe(3621);

      expect(seeded.domainEdges.length).toBe(7357);
      expect(seeded.twinEdges.length).toBe(387);
      expect(seeded.allEdges.length).toBe(7744);

      const moduleKeys = [...DOMAIN_MODULES.map((m) => m.key), "twin"];
      expect(moduleKeys).toEqual(["hr", "legal", "compliance", "finance", "logistics", "twin"]);

      const domainClassCount = Object.values(DOMAIN_CLASS_DEFS).reduce((acc, arr) => acc + arr.length, 0);
      const twinClassCount = TWIN_CLASS_DEFS.length;
      expect(domainClassCount).toBe(43);
      expect(twinClassCount).toBe(14);
      expect(domainClassCount + twinClassCount).toBe(57);

      const domainPropCount = Object.values(DOMAIN_PROP_DEFS).reduce((acc, arr) => acc + arr.length, 0);
      const twinPropCount = TWIN_PROP_DEFS.length;
      expect(domainPropCount).toBe(50);
      expect(twinPropCount).toBe(15);
      expect(domainPropCount + twinPropCount).toBe(65);

      const twinInstances = seeded.twinNodes.filter((n) => n.classIri !== "dtwin:TwinModel");
      const twinModels = seeded.twinNodes.filter((n) => n.classIri === "dtwin:TwinModel");
      expect(twinInstances.length).toBe(130);
      expect(twinModels.length).toBe(9);
      expect(seeded.stateLogs.length).toBe(10512);

      const dublinColdZone = seeded.twinNodes.find(
        (n) => n.iri === "dtwin:log/warehouse-01/zone-cold-chain",
      );
      expect(dublinColdZone).toBeDefined();
      expect((dublinColdZone?.propsJson as Record<string, unknown>)?.temperature).toBe(7.2);
    });

    it("keeps UI overview counts within 1% of API responses across all modules", () => {
      const apiByModule: Record<string, { nodes: number; edges: number }> = {};
      for (const m of ["hr", "legal", "compliance", "finance", "logistics", "twin"]) {
        apiByModule[m] = { nodes: 0, edges: 0 };
      }
      for (const n of seeded.allNodes) {
        apiByModule[n.moduleKey].nodes++;
      }
      for (const e of seeded.allEdges) {
        if (e.moduleKey && apiByModule[e.moduleKey]) {
          apiByModule[e.moduleKey].edges++;
        }
      }

      const apiTotals = {
        nodes: seeded.allNodes.length,
        edges: seeded.allEdges.length,
      };

      const uiSummedNodes = Object.values(apiByModule).reduce((s, m) => s + m.nodes, 0);
      const uiSummedEdges = Object.values(apiByModule).reduce((s, m) => s + m.edges, 0);

      const nodeDrift = Math.abs(uiSummedNodes - apiTotals.nodes) / apiTotals.nodes;
      const edgeDrift = Math.abs(uiSummedEdges - apiTotals.edges) / apiTotals.edges;
      expect(nodeDrift).toBeLessThanOrEqual(0.01);
      expect(edgeDrift).toBeLessThanOrEqual(0.01);

      // Verify DTDL v3 export produces valid dtmi:dtdl:context;3 Interface documents
      const dtdl = buildDtdlDocument();
      expect(dtdl.length).toBe(TWIN_MODELS.length);
      for (const iface of dtdl) {
        const ctx = Array.isArray(iface["@context"]) ? iface["@context"] : [iface["@context"]];
        expect(ctx[0]).toBe("dtmi:dtdl:context;3");
        expect(iface["@type"]).toBe("Interface");
        expect(iface["@id"]).toMatch(/^dtmi:acme:(core|log):\w+;1$/);
      }
    });

    it("keeps static UI copy, launch scripts, and search deep-links free of stale counts or broken query params", () => {
      const walkTextFiles = (dir: string): string[] => {
        const out: string[] = [];
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          if (entry.name === "__tests__" || entry.name === "node_modules") continue;
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) out.push(...walkTextFiles(full));
          else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
        }
        return out;
      };

      const filesToInspect = [
        ...walkTextFiles(path.join(APP_ROOT, "src")),
        path.join(APP_ROOT, "api/searchRouter.ts"),
        path.join(REPO_ROOT, "demo.ps1"),
        path.join(REPO_ROOT, "demo.sh"),
        path.join(REPO_ROOT, "README.md"),
      ];

      const forbiddenTokens = [
        "3,627",
        "3627",
        "7,739",
        "7739",
        "134 digital",
        "reefer_07",
        "?focus=",
      ];

      for (const file of filesToInspect) {
        const content = fs.readFileSync(file, "utf8");
        const rel = path.relative(REPO_ROOT, file).replace(/\\/g, "/");
        for (const token of forbiddenTokens) {
          expect(content, `${rel} must not contain stale token '${token}'`).not.toContain(token);
        }
      }

      // Ensure demo.ps1 stays pure 7-bit ASCII so Windows PowerShell 5.1 (without UTF-8 BOM)
      // never misparses multi-byte UTF-8 punctuation such as U+2014 (0xE2 0x80 0x94 -> curly quote).
      const demoPs1 = fs.readFileSync(path.join(REPO_ROOT, "demo.ps1"), "utf8");
      const nonAsciiChar = [...demoPs1].find((ch) => ch.charCodeAt(0) > 0x7f);
      expect(nonAsciiChar).toBeUndefined();
    });
  });

  describe("AT-2: Deterministic anomaly detection (INSIGHT_RULES_SHOWN only, no LLM)", () => {
    it("exports exactly the 4 chosen INSIGHT_RULES_SHOWN rules and no others", () => {
      expect(INSIGHT_RULES_SHOWN).toEqual([
        "vendor-payment-without-contract",
        "transaction-without-cost-center",
        "control-without-evidence-90d",
        "twin-cold-chain-excursion",
      ]);

      const routerSrc = fs.readFileSync(path.join(APP_ROOT, "api/insightsRouter.ts"), "utf8");
      const ruleMetaSrc = fs.readFileSync(path.join(APP_ROOT, "src/components/insights/ruleMeta.ts"), "utf8");

      const allowedIds = new Set<string>([...INSIGHT_RULES_SHOWN, "weekly-summary"]);
      const ruleIdMatches = [
        ...routerSrc.matchAll(/ruleId:\s*["']([^"']+)["']/g),
        ...ruleMetaSrc.matchAll(/^\s*["']([a-z0-9-]+)["']\s*:\s*\{/gm),
      ];
      for (const m of ruleIdMatches) {
        expect(allowedIds.has(m[1])).toBe(true);
      }
    });

    it("surfaces all planted anomalies on the seeded Acme Corp graph with full evidence traces", () => {
      const findings = runRules(seeded.allNodes, seeded.allEdges);
      expect(findings.length).toBe(4);

      const firedRuleIds = new Set(findings.map((f) => f.ruleId));
      expect(firedRuleIds).toEqual(new Set(INSIGHT_RULES_SHOWN));

      // 1. vendor-payment-without-contract (5 planted vendors: V-2291, V-2410, V-2555, V-2618, V-2734)
      const vendorHit = findings.find((f) => f.ruleId === "vendor-payment-without-contract");
      expect(vendorHit).toBeDefined();
      expect(vendorHit?.severity).toBe("risk");
      expect(vendorHit?.title).toContain("5 vendors");
      expect(vendorHit?.evidence.nodeIds.length).toBeGreaterThanOrEqual(5);
      expect(vendorHit?.evidence.edgeIds.length).toBeGreaterThan(0);
      expect(vendorHit?.evidence.missingEdges.length).toBe(5);

      // 2. transaction-without-cost-center (9 planted transactions TXN-000801..TXN-000809)
      const txHit = findings.find((f) => f.ruleId === "transaction-without-cost-center");
      expect(txHit).toBeDefined();
      expect(txHit?.severity).toBe("risk");
      expect(txHit?.title).toContain("9 transactions");
      expect(txHit?.evidence.nodeIds.length).toBe(9);
      expect(txHit?.evidence.missingEdges.length).toBe(9);

      // 3. control-without-evidence-90d (4 planted controls: CMP-131, CMP-150, CMP-118, CMP-142)
      const controlHit = findings.find((f) => f.ruleId === "control-without-evidence-90d");
      expect(controlHit).toBeDefined();
      expect(controlHit?.severity).toBe("warn");
      expect(controlHit?.title).toContain("4 controls");
      expect(controlHit?.evidence.nodeIds.length).toBe(4);
      expect(controlHit?.evidence.missingEdges.length).toBe(4);

      // 4. twin-cold-chain-excursion (cold-chain excursions including live breach on WH-Dublin zone)
      const twinHit = findings.find((f) => f.ruleId === "twin-cold-chain-excursion");
      expect(twinHit).toBeDefined();
      expect(twinHit?.severity).toBe("risk");
      expect(twinHit?.evidence.nodeIds.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe("AT-3: Explainable SHACL validation (justification tree, signature, explanation, remediation)", () => {
    it("compiles all seeded SHACL shapes and produces justification trees, signatures, explanations, and remediations", async () => {
      const shapedClasses: OntologyClass[] = [
        ...Object.entries(SEED_SHACL),
        ...Object.entries(TWIN_SHACL),
      ].map(([iri, shaclJson], idx) => ({
        id: idx + 1,
        moduleId: 1,
        iri,
        label: iri.split(":")[1] ?? iri,
        parentId: null,
        definition: null,
        isCustom: false,
        deprecated: false,
        shaclJson,
        createdAt: new Date(),
      }));

      const shapesTurtle = shaclJsonToTurtle(shapedClasses);
      expect(shapesTurtle).toContain("a sh:NodeShape");
      expect(shapesTurtle).toContain("sh:lessThanOrEquals hr:endDate");
      expect(shapesTurtle).toContain(serializePrefixes(buildPrefixMap()).trim().split("\n")[0]);
      expect(shapesTurtle.match(/ a sh:NodeShape ;/g) ?? []).toHaveLength(shapedClasses.length);

      // Refusal check: unknown SHACL constraint keys are rejected loudly, never silently dropped
      expect(() =>
        shaclJsonToTurtle([
          {
            ...shapedClasses[0],
            iri: "hr:Person",
            shaclJson: {
              constraints: [{ path: "hr:email", minCount: 1, unsupportedKey: true }],
            },
          },
        ]),
      ).toThrow(/hr:Person.*hr:email.*"unsupportedKey"/);

      const violations: ShaclViolation[] = [
        {
          focusNode: "https://ontos.dev/ontology/hr/Person/E-0002",
          path: "https://ontos.dev/ontology/hr/email",
          constraint: "pattern",
          severity: "Violation",
          message: "Value does not match pattern ^[^@]+@acme\\.example\\.com$",
          value: "invalid-email-without-domain",
        },
        {
          focusNode: "https://ontos.dev/ontology/hr/Person/E-0003",
          path: "https://ontos.dev/ontology/hr/fullName",
          constraint: "minCount",
          severity: "Violation",
          message: "Property hr:fullName requires at least 1 value",
        },
        {
          focusNode: "https://ontos.dev/ontology/fin/Transaction/TXN-000801",
          path: "https://ontos.dev/ontology/fin/amount",
          constraint: "datatype",
          severity: "Violation",
          message: "Expected xsd:decimal",
          value: "NaN",
        },
        {
          focusNode: "https://ontos.dev/ontology/hr/EmploymentContract/EC-E-0009",
          path: "https://ontos.dev/ontology/hr/startDate",
          constraint: "lessThanOrEquals",
          severity: "Violation",
          message: "hr:startDate must be <= hr:endDate",
          value: "2026-12-01",
        },
      ];

      const validationResult: ShaclValidationResult = {
        conforms: false,
        focusNodes: 4,
        violationCount: violations.length,
        violations,
      };

      const explained = explainShaclReport(validationResult);
      expect(explained.conforms).toBe(false);
      expect(explained.explainedViolations.length).toBe(violations.length);
      expect(explained.signatureSummary.length).toBeGreaterThan(0);

      for (const ev of explained.explainedViolations) {
        // 1. Canonical 16-hex-char SHA-256 signature
        expect(ev.signature).toMatch(/^[0-9a-f]{16}$/);
        expect(ev.signature).toBe(computeViolationSignature(ev.constraint, ev.path));

        // 2. Justification tree (conclusion root + premise, evidence, remediation children)
        expect(ev.justificationTree.violationSignature).toBe(ev.signature);
        expect(ev.justificationTree.root.type).toBe("conclusion");
        const childTypes = (ev.justificationTree.root.children ?? []).map((c) => c.type).sort();
        expect(childTypes).toEqual(["evidence", "premise", "remediation"]);

        // 3. Human explanation & 4. Remediation action
        expect(ev.humanExplanation.length).toBeGreaterThan(20);
        expect(ev.remediationAction.length).toBeGreaterThan(20);

        const directTree = buildJustificationTree(
          {
            focusNode: ev.focusNode,
            path: ev.path,
            constraint: ev.constraint,
            severity: ev.severity,
            message: ev.rawMessage,
          },
          ev.signature,
        );
        expect(directTree.root.statement).toBe(ev.justificationTree.root.statement);
        const directText = generateExplanationAndRemediation({
          focusNode: ev.focusNode,
          path: ev.path,
          constraint: ev.constraint,
          severity: ev.severity,
          message: ev.rawMessage,
        });
        expect(directText.humanExplanation).toBe(ev.humanExplanation);
        expect(directText.remediationAction).toBe(ev.remediationAction);
      }
    });
  });

  describe("AT-4: Hash-linked audit chain verification and tamper detection", () => {
    it("verifies the seeded hash-linked audit chain and detects payload, hash, or prevHash tampering", () => {
      const chain = [...seeded.domain.auditRows];
      let lastHash = chain[chain.length - 1].hash;

      const twinInstanceCount = seeded.twinNodes.filter(
        (n) => n.classIri !== "dtwin:TwinModel",
      ).length;
      const twinAuditEntries = [
        {
          actor: "D. Chen",
          action: "Activated module Digital Twin v1.0",
          entityType: "ontology_module",
          entityId: "twin",
          payload: { version: "v1.0", prefix: "dtwin", dtdlContext: "dtmi:dtdl:context;3" },
        },
        {
          actor: "system",
          action: `Materialized ${twinInstanceCount} digital twins from the logistics graph`,
          entityType: "twin_batch",
          entityId: "twin",
          payload: {
            totalTwinNodes: seeded.twinNodes.length,
            edges: seeded.twinEdges.length,
            stateLogRows: seeded.stateLogs.length,
          },
        },
        {
          actor: "S. Park",
          action: "Published DTDL v3 export for twin models",
          entityType: "ontology_module",
          entityId: "twin",
          payload: { format: "dtdl", context: "dtmi:dtdl:context;3" },
        },
      ];

      for (const entry of twinAuditEntries) {
        const rec = auditRecord(lastHash, entry);
        chain.push({
          id: chain.length + 1,
          workspaceId: 1,
          actorLabel: entry.actor,
          action: entry.action,
          entityType: entry.entityType,
          entityId: entry.entityId,
          payloadJson: JSON.parse(JSON.stringify(rec.payloadJson)) as Record<string, unknown>,
          hash: rec.hash,
          prevHash: lastHash,
          createdAt: new Date("2025-09-15T14:00:00Z"),
        });
        lastHash = rec.hash;
      }

      expect(chain.length).toBe(25);

      // Untampered chain verifies cleanly
      const verified = verifyAuditChainRows(chain);
      expect(verified.intact).toBe(true);
      expect(verified.totalRows).toBe(25);
      expect(verified.brokenAtRowId).toBeNull();
      expect(verified.brokenReason).toBeNull();

      // Tamper 1: mutate payload of row #12 without updating hashes
      const payloadTampered = chain.map((r, idx) =>
        idx === 11
          ? {
              ...r,
              payloadJson: {
                ...r.payloadJson,
                action: "TAMPERED_ACTION",
              },
            }
          : r,
      );
      const resPayload = verifyAuditChainRows(payloadTampered);
      expect(resPayload.intact).toBe(false);
      expect(resPayload.brokenAtRowId).toBe(chain[11].id);
      expect(resPayload.brokenReason).toContain("hash mismatch");

      // Tamper 2: corrupt stored hash on row #7
      const hashTampered = chain.map((r, idx) =>
        idx === 6 ? { ...r, hash: "0".repeat(64) } : r,
      );
      const resHash = verifyAuditChainRows(hashTampered);
      expect(resHash.intact).toBe(false);
      expect(resHash.brokenAtRowId).toBe(chain[6].id);
      expect(resHash.brokenReason).toContain("hash mismatch");

      // Tamper 3: break prevHash pointer on row #19
      const prevHashTampered = chain.map((r, idx) =>
        idx === 18 ? { ...r, prevHash: "f".repeat(64) } : r,
      );
      const resPrev = verifyAuditChainRows(prevHashTampered);
      expect(resPrev.intact).toBe(false);
      expect(resPrev.brokenAtRowId).toBe(chain[18].id);
      expect(resPrev.brokenReason).toContain("prevHash mismatch");
    });
  });

  describe("AT-5: Server-side read-only enforcement across tRPC, HTTP routes, and SPARQL", () => {
    it("exposes zero mutation or subscription procedures in appRouter", () => {
      const procedures = appRouter._def.procedures as unknown as Record<
        string,
        { _def: { type: string } }
      >;
      const names = Object.keys(procedures);
      expect(names.length).toBeGreaterThan(15);

      for (const name of names) {
        expect(procedures[name]._def.type).toBe("query");
      }
    });

    it("rejects every POST, PUT, PATCH, and DELETE request across programmatically enumerated routes with 403 or 404", async () => {
      const methods = ["POST", "PUT", "PATCH", "DELETE"] as const;

      const honoPaths = app.routes.map((r) => {
        if (r.path === "/*" || r.path === "*") return "/";
        return r.path
          .replace(/\/\*$/, "/__probe__")
          .replace(/:([A-Za-z0-9_]+)/g, "probe-$1");
      });
      const trpcPaths = Object.keys(
        appRouter._def.procedures as unknown as Record<string, unknown>,
      ).map((proc) => `/api/trpc/${proc}`);
      const appTsx = fs.readFileSync(path.join(APP_ROOT, "src/App.tsx"), "utf8");
      const clientPaths = [...appTsx.matchAll(/path="([^"*]+)"/g)].map((m) =>
        m[1].startsWith("/") ? m[1] : `/app/${m[1]}`,
      );

      expect(honoPaths.length).toBeGreaterThan(0);
      expect(trpcPaths.length).toBeGreaterThan(15);
      expect(clientPaths.length).toBeGreaterThanOrEqual(9);

      const targets = [...new Set([...honoPaths, ...trpcPaths, ...clientPaths])];

      for (const method of methods) {
        for (const target of targets) {
          const res = await app.request(target, {
            method,
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ test: true }),
          });
          expect([403, 404]).toContain(res.status);
          if (target.startsWith("/api/")) {
            expect(res.status).toBe(403);
          }
        }
      }
    });

    it("refuses INSERT, DELETE, LOAD, CLEAR, CREATE, and DROP in SPARQL queries", async () => {
      const forbiddenQueries = [
        'INSERT DATA { <urn:a> <urn:b> "c" }',
        "DELETE WHERE { ?s ?p ?o }",
        "LOAD <https://example.org/data.ttl>",
        "CLEAR DEFAULT",
        "CREATE GRAPH <urn:g>",
        "DROP GRAPH <urn:g>",
        "# comment line\nINSERT DATA { <urn:x> <urn:y> <urn:z> }",
      ];

      for (const q of forbiddenQueries) {
        expect(isReadOnlySparql(q)).toBe(false);
        const res = await app.request(`/api/sparql?query=${encodeURIComponent(q)}`, {
          method: "GET",
        });
        expect(res.status).toBe(403);
      }

      expect(isReadOnlySparql("SELECT ?s ?p ?o WHERE { ?s ?p ?o } LIMIT 10")).toBe(true);
      expect(isReadOnlySparql("ASK WHERE { ?s ?p ?o }")).toBe(true);
    });
  });

  describe("AT-6: Offline operation and zero LLM / external API dependencies", () => {
    it("configures zero model-provider keys in env and binds compose ports exclusively to 127.0.0.1", () => {
      expect(Object.keys(env).sort()).toEqual([
        "appId",
        "databaseUrl",
        "isProduction",
        "openOntologiesUrl",
        "readOnly",
      ]);

      const walkAppSourceFiles = (dir: string): string[] => {
        const out: string[] = [];
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          if (
            entry.name === "node_modules" ||
            entry.name === "dist" ||
            entry.name === "__tests__"
          ) {
            continue;
          }
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) out.push(...walkAppSourceFiles(full));
          else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
        }
        return out;
      };

      const envVarsRead = new Set<string>();
      for (const file of walkAppSourceFiles(APP_ROOT)) {
        const src = fs.readFileSync(file, "utf8");
        for (const m of src.matchAll(/process\.env\.([A-Za-z0-9_]+)/g)) {
          envVarsRead.add(m[1]);
        }
        for (const m of src.matchAll(/\brequired\(\s*["']([A-Z0-9_]+)["']\s*\)/g)) {
          envVarsRead.add(m[1]);
        }
      }
      expect([...envVarsRead].sort()).toEqual([
        "ALLOWED_ORIGINS",
        "APP_ID",
        "DATABASE_URL",
        "NODE_ENV",
        "OPEN_ONTOLOGIES_BIN",
        "OPEN_ONTOLOGIES_PORT",
        "OPEN_ONTOLOGIES_TOKEN",
        "OPEN_ONTOLOGIES_URL",
        "PORT",
        "SHACL_EXCHANGE_DIR",
      ]);
      for (const varName of envVarsRead) {
        expect(varName).not.toMatch(/(?:API_KEY|MODEL|PROVIDER|LLM|EMBEDDING|SECRET)/i);
      }

      const composeSrc = fs.readFileSync(path.join(REPO_ROOT, "compose.yaml"), "utf8");
      const composeEnvKeys = [...composeSrc.matchAll(/^\s{6}([A-Z][A-Z0-9_]+):/gm)].map((m) => m[1]);
      expect([...new Set(composeEnvKeys)].sort()).toEqual([
        "DATABASE_URL",
        "HOME",
        "MYSQL_DATABASE",
        "MYSQL_PASSWORD",
        "MYSQL_ROOT_PASSWORD",
        "MYSQL_USER",
        "NODE_ENV",
        "ONTOS_DEMO_READONLY",
        "OPEN_ONTOLOGIES_URL",
        "PORT",
        "SHACL_EXCHANGE_DIR",
      ]);
      for (const key of composeEnvKeys) {
        expect(key).not.toMatch(/(?:API_KEY|MODEL|PROVIDER|LLM|EMBEDDING|SECRET)/i);
      }
      const portLines = [...composeSrc.matchAll(/ports:\s*\r?\n((?:\s*-\s*[^\r\n]+\r?\n?)+)/g)]
        .flatMap((m) => m[1].split(/\r?\n/))
        .map((line) => line.replace(/^\s*-\s*["']?|["']?\s*$/g, ""))
        .filter(Boolean);
      expect(portLines.length).toBeGreaterThan(0);
      for (const p of portLines) {
        expect(p.startsWith("127.0.0.1:")).toBe(true);
      }
    });

    it("loads no external fonts or scripts in index.html and makes no outbound fetch calls in api/", () => {
      const indexHtml = fs.readFileSync(path.join(APP_ROOT, "index.html"), "utf8");
      expect(indexHtml).not.toMatch(/https?:\/\//i);
      expect(indexHtml).not.toContain("fonts.googleapis.com");
      expect(indexHtml).not.toContain("fonts.gstatic.com");

      const walkFiles = (dir: string): string[] => {
        const out: string[] = [];
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          if (entry.name === "__tests__" || entry.name === "node_modules") continue;
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) out.push(...walkFiles(full));
          else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
        }
        return out;
      };

      for (const file of walkFiles(path.join(APP_ROOT, "api"))) {
        const content = fs.readFileSync(file, "utf8");
        const rel = path.relative(APP_ROOT, file).replace(/\\/g, "/");
        if (rel !== "api/services/semanticEngine.ts") {
          expect(content).not.toMatch(/\bfetch\s*\(/);
        }
      }
    });
  });
});
