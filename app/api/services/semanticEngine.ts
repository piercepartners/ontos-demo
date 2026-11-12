import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { AsyncLocalStorage } from "node:async_hooks";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { and, eq, inArray, isNull } from "drizzle-orm";
import {
  ontologyModules,
  ontologyClasses,
  ontologyProperties,
  kgNodes,
  kgEdges,
} from "@db/schema";
import { getDb } from "../queries/connection";
import {
  buildPrefixMap,
  datatypeRanges,
  knowledgeGraphSubjects,
  moduleSubjects,
  modulePrefixes,
  packTurtle,
  type TurtleSubject,
} from "./rdfBridge";
import { EngineRequestError } from "./engineErrors";

export { EngineRequestError };

export type SemanticEngineHealth = {
  alive: boolean;
  version?: string;
  url: string;
  latencyMs?: number;
  error?: string;
};

export type OwlReasoningProfile = "rdfs" | "owl-rl" | "owl-rl-ext" | "owl-dl";

export type InferredSubClass = {
  child: string;
  ancestor: string;
  via?: string;
};

export type ReasoningResult = {
  ok: boolean;
  profile: string;
  initialTriples: number;
  finalTriples: number;
  inferredCount: number;
  iterations: number;
  sampleInferences: string[];
  inferredSubClassOf: InferredSubClass[];
  consistent: boolean;
  issues: string[];
  warnings: string[];
  durationMs: number;
  engineVersion: string;
  error?: string;
};

export type ShaclViolation = {
  constraint: string;
  focusNode: string;
  path?: string;
  severity?: "Violation" | "Warning" | "Info";
  message?: string;
  value?: string;
};

export type ShaclValidationResult = {
  conforms: boolean;
  focusNodes: number;
  violationCount: number;
  violations: ShaclViolation[];
  raw?: unknown;
  error?: string;
};

export type SparqlResult = {
  variables: string[];
  results: Record<string, string>[];
};

function httpFailure(what: string, res: Response): Error {
  const message = `${what}: HTTP ${res.status} ${res.statusText}`.trim();
  return res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429 ? new EngineRequestError(message) : new Error(message);
}

export const LOAD_REQUEST_BYTES = 1_800_000;

export function engineRefusal(answer: unknown): string | null {
  if (answer === null || typeof answer !== "object") return "the engine refused the request and could not say why";
  const { error, raw } = answer as { error?: unknown; raw?: unknown };
  if (typeof error === "string" && error) return error;
  if (typeof raw === "string") return raw.replace(/^\{"error":"/, "").replace(/"\}$/, "") || "the engine refused the request and could not say why";
  return null;
}

function firstBatchItem(answer: unknown): { result?: unknown; error?: string } | undefined {
  const item = Array.isArray(answer) ? (answer[0] as unknown) : undefined;
  return item !== null && typeof item === "object" ? (item as { result?: unknown; error?: string }) : undefined;
}

export type EngineLock = <T>(task: (signal: AbortSignal) => Promise<T>, signal?: AbortSignal) => Promise<T>;

type EngineTask = {
  signal: AbortSignal;
  inFlight: Set<Promise<unknown>>;
  abandoned: boolean;
  ended: boolean;
};

const currentTask = new AsyncLocalStorage<EngineTask>();

const runningTask = () => {
  const task = currentTask.getStore();
  return task && !task.ended ? task : undefined;
};

const NEVER = new AbortController().signal;

const SETTLE_MS = 30_000;

export class EngineInterference extends Error {}

function untilSettled(p: Promise<unknown>, signal?: AbortSignal): Promise<void> {
  if (!signal) return p.then(
    () => undefined,
    () => undefined,
  );
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    p.catch(() => undefined).finally(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    });
  });
}

export class SemanticEngineClient {
  private baseUrl: string;
  private token?: string;
  private binaryPath?: string;
  private queue: Promise<unknown> = Promise.resolve();
  private loadedWorkspaceId: number | null = null;
  private sharedLock: EngineLock | null = null;

  constructor() {
    this.baseUrl =
      process.env.OPEN_ONTOLOGIES_URL ||
      `http://127.0.0.1:${process.env.OPEN_ONTOLOGIES_PORT || "8085"}`;
    this.token = process.env.OPEN_ONTOLOGIES_TOKEN;
    this.binaryPath = this.resolveBinaryPath();
  }

  public getUrl(): string {
    return this.baseUrl;
  }

  public exclusive<T>(task: () => Promise<T>, opts: { signal?: AbortSignal } = {}): Promise<T> {
    if (runningTask()) return Promise.reject(new Error("exclusive() is not re-entrant: this task already has the engine"));
    const { signal } = opts;
    const lock = this.sharedLock;
    const previous = this.queue;
    const run = (async () => {
      await untilSettled(previous, signal);
      signal?.throwIfAborted();
      if (!lock) return this.runTask(task, signal ?? NEVER);
      return lock((held) => {
        this.loadedWorkspaceId = null;
        return this.runTask(task, held);
      }, signal);
    })();
    this.queue = Promise.allSettled([previous, run]).then(() => undefined);
    return run;
  }

  private async runTask<T>(task: () => Promise<T>, signal: AbortSignal): Promise<T> {
    const state: EngineTask = { signal, inFlight: new Set(), abandoned: false, ended: false };
    try {
      return await currentTask.run(state, task);
    } finally {
      await Promise.allSettled([...state.inFlight]);
      if (state.abandoned) await this.settle();
      state.ended = true;
    }
  }

  private async settle(): Promise<void> {
    const deadline = Date.now() + SETTLE_MS;
    for (;;) {
      const left = deadline - Date.now();
      if (left <= 0) return;
      const answered = await fetch(`${this.baseUrl}/api/query`, {
        method: "POST",
        headers: this.getHeaders(),
        body: JSON.stringify({ query: "ASK { ?s ?p ?o }" }),
        signal: AbortSignal.timeout(left),
      }).then(
        async (res) => {
          await res.arrayBuffer();
          return res.ok;
        },
        () => false,
      );
      if (answered) return;
      await new Promise((r) => setTimeout(r, Math.min(1_000, Math.max(0, deadline - Date.now()))));
    }
  }

  public currentTaskSignal(): AbortSignal | undefined {
    return runningTask()?.signal;
  }

  private send(path: string, init: { method: "GET" | "POST"; body?: string }, timeoutMs: number): Promise<Response> {
    const task = runningTask();
    try {
      task?.signal.throwIfAborted();
    } catch (err) {
      return Promise.reject(err);
    }
    const signal = AbortSignal.timeout(timeoutMs);
    const sending = (async () => {
      try {
        return await fetch(`${this.baseUrl}${path}`, { ...init, headers: this.getHeaders(), signal });
      } catch (err) {
        if (task && signal.aborted) task.abandoned = true;
        throw err;
      }
    })();
    if (task) {
      task.inFlight.add(sending);
      sending.then(
        () => task.inFlight.delete(sending),
        () => task.inFlight.delete(sending),
      );
    }
    return sending;
  }

  public async countTriples(): Promise<number> {
    const { results } = await this.querySparql("SELECT (COUNT(*) AS ?n) WHERE { ?s ?p ?o }");
    const n = Number(/\d+/.exec(String(results[0]?.n ?? ""))?.[0]);
    if (!Number.isSafeInteger(n)) throw new Error(`the engine counted '${String(results[0]?.n)}' triples`);
    return n;
  }

  public async checkLoaded<T>(load: () => Promise<number>, check: () => Promise<T>): Promise<T> {
    await this.clearStore();
    const loaded = await load();
    const before = await this.countTriples();
    const result = await check();
    const after = await this.countTriples();
    if (before > loaded || (loaded > 0 && before === 0) || after !== before) {
      throw new EngineInterference(`the engine's store changed under the check: ${loaded} triples loaded, ${before} there before it ran, ${after} after`);
    }
    return result;
  }

  public shareWith(lock: EngineLock | null): void {
    this.sharedLock = lock;
  }

  public async ensureWorkspaceLoaded(workspaceId: number): Promise<void> {
    if (this.loadedWorkspaceId === workspaceId) return;
    await this.syncWorkspace(workspaceId);
  }

  private resolveBinaryPath(): string | undefined {
    if (process.env.OPEN_ONTOLOGIES_BIN && fs.existsSync(process.env.OPEN_ONTOLOGIES_BIN)) {
      return process.env.OPEN_ONTOLOGIES_BIN;
    }
    const candidates = [
      path.resolve(process.cwd(), "bin", "open-ontologies.exe"),
      path.resolve(process.cwd(), "app", "bin", "open-ontologies.exe"),
      path.resolve(process.cwd(), "..", "bin", "open-ontologies.exe"),
      path.resolve(process.cwd(), "bin", "open-ontologies"),
      path.resolve(process.cwd(), "app", "bin", "open-ontologies"),
      path.resolve(process.cwd(), "..", "bin", "open-ontologies"),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
    }
    return undefined;
  }

  private getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json",
    };
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }
    return headers;
  }

  public async checkHealth(): Promise<SemanticEngineHealth> {
    const start = Date.now();
    try {
      const res = await this.send("/health", { method: "GET" }, 2000);
      if (!res.ok) {
        return {
          alive: false,
          url: this.baseUrl,
          latencyMs: Date.now() - start,
          error: `HTTP ${res.status}: ${res.statusText}`,
        };
      }
      const data = (await res.json()) as { status: string; version: string };
      return {
        alive: data.status === "ok",
        version: data.version,
        url: this.baseUrl,
        latencyMs: Date.now() - start,
      };
    } catch (err) {
      return {
        alive: false,
        url: this.baseUrl,
        latencyMs: Date.now() - start,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  public async ensureEngineRunning(): Promise<boolean> {
    const health = await this.checkHealth();
    if (health.alive) return true;

    if (!this.binaryPath || this.currentTaskSignal()?.aborted) {
      return false;
    }

    try {
      const port = new URL(this.baseUrl).port || "8085";
      const host = new URL(this.baseUrl).hostname || "127.0.0.1";

      const child = spawn(
        this.binaryPath,
        ["daemon", "start", "--host", host, "--port", port],
        {
          detached: true,
          stdio: "ignore",
          windowsHide: true,
        },
      );
      child.unref();

      for (let i = 0; i < 16; i++) {
        if (this.currentTaskSignal()?.aborted) return false;
        await new Promise((r) => setTimeout(r, 250));
        const check = await this.checkHealth();
        if (check.alive) return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  public async loadTurtle(turtle: string, baseIri?: string): Promise<{ ok: boolean; triplesLoaded: number }> {
    this.loadedWorkspaceId = null;
    await this.ensureEngineRunning();
    const res = await this.send("/api/load-turtle", { method: "POST", body: JSON.stringify({ turtle, base: baseIri }) }, 15000);
    if (!res.ok) throw httpFailure("Failed to load Turtle", res);
    const data = (await res.json()) as { triples_loaded?: number } | null;
    const refused = engineRefusal(data);
    if (refused) throw new EngineRequestError(`Oxigraph load error: ${refused}`);
    return { ok: true, triplesLoaded: data?.triples_loaded ?? 0 };
  }

  public async loadSubjects(prefixMap: Map<string, string>, subjects: TurtleSubject[]): Promise<{ triplesLoaded: number; requests: number }> {
    let docs: string[];
    try {
      docs = packTurtle(prefixMap, subjects, LOAD_REQUEST_BYTES);
    } catch (err) {
      throw new EngineRequestError(err instanceof Error ? err.message : String(err));
    }
    let triplesLoaded = 0;
    for (const doc of docs) triplesLoaded += (await this.loadTurtle(doc)).triplesLoaded;
    return { triplesLoaded, requests: docs.length };
  }

  public async clearStore(): Promise<boolean> {
    this.loadedWorkspaceId = null;
    await this.ensureEngineRunning();
    const res = await this.send("/api/batch", { method: "POST", body: JSON.stringify([{ command: "clear", args: [] }]) }, 5000);
    if (!res.ok) {
      throw new Error(`Failed to clear the engine store: HTTP ${res.status}`);
    }
    const item = firstBatchItem(await res.json());
    const refused = item ? (item.error ?? engineRefusal(item.result)) : "the engine returned no result";
    if (refused) throw new Error(`Failed to clear the engine store: ${refused}`);
    return true;
  }

  public async querySparql(sparqlQuery: string): Promise<SparqlResult> {
    await this.ensureEngineRunning();
    const res = await this.send("/api/query", { method: "POST", body: JSON.stringify({ query: sparqlQuery }) }, 30000);
    if (!res.ok) {
      throw new Error(`SPARQL query failed: HTTP ${res.status} ${res.statusText}`);
    }
    const data = (await res.json()) as {
      variables?: string[];
      results?: Record<string, string>[];
    } | null;
    const refused = engineRefusal(data);
    if (refused) throw new Error(`SPARQL error: ${refused}`);
    return {
      variables: data?.variables ?? [],
      results: data?.results ?? [],
    };
  }

  public async validateShacl(shapesTurtle: string): Promise<ShaclValidationResult> {
    await this.ensureEngineRunning();

    type ShaclAnswer = {
      conforms?: boolean;
      focus_nodes?: number;
      violation_count?: number;
      violations?: Array<{
        constraint?: string;
        focus_node?: string;
        path?: string;
        severity?: "Violation" | "Warning" | "Info";
        message?: string;
        value?: string;
      }>;
    };

    const exchangeDir = process.env.SHACL_EXCHANGE_DIR || os.tmpdir();
    const shapesFile = path.join(exchangeDir, `ontos-shacl-${randomUUID()}.ttl`);
    fs.writeFileSync(shapesFile, shapesTurtle, "utf-8");

    try {
      const res = await this.send("/api/batch", { method: "POST", body: JSON.stringify([{ command: "shacl", args: [shapesFile] }]) }, 30000);
      if (!res.ok) throw httpFailure("SHACL validation request failed", res);

      const item = firstBatchItem(await res.json());
      if (item?.error) throw new EngineRequestError(item.error);
      if (item?.result === undefined) throw new Error("SHACL validation failed: the engine returned no result");
      const refused = engineRefusal(item.result);
      if (refused) throw new EngineRequestError(refused);
      const shaclRes = item.result as ShaclAnswer;
      if (typeof shaclRes.conforms !== "boolean") throw new Error("SHACL validation failed: the engine's answer has no verdict");

      const violations: ShaclViolation[] = (shaclRes.violations ?? []).map((v) => ({
        constraint: v.constraint ?? "unknown",
        focusNode: v.focus_node ?? "",
        path: v.path,
        severity: v.severity ?? "Violation",
        message: v.message,
        value: v.value,
      }));

      return {
        conforms: shaclRes.conforms,
        focusNodes: shaclRes.focus_nodes ?? 0,
        violationCount: shaclRes.violation_count ?? violations.length,
        violations,
        raw: shaclRes,
      };
    } finally {
      try {
        fs.unlinkSync(shapesFile);
      } catch {
        // already gone
      }
    }
  }

  public async runReasoning(profile: OwlReasoningProfile = "owl-rl"): Promise<ReasoningResult> {
    const started = Date.now();
    this.loadedWorkspaceId = null;
    await this.ensureEngineRunning();

    const health = await this.checkHealth();
    const engineVersion = health.version || "open-ontologies";

    const res = await this.send("/api/batch", { method: "POST", body: JSON.stringify([{ command: "reason", args: ["--profile", profile] }]) }, 30000);

    if (!res.ok) {
      throw new Error(`Reasoning request failed: HTTP ${res.status}`);
    }

    type ReasonAnswer = {
      initial_triples?: number;
      final_triples?: number;
      inferred_count?: number;
      iterations?: number;
      profile_used?: string;
      sample_inferences?: string[];
    };

    const batchItem = firstBatchItem(await res.json());
    const refused = batchItem?.error || (batchItem?.result === undefined ? "Reasoning execution failed" : engineRefusal(batchItem.result));
    if (refused) throw new Error(refused);
    const item = batchItem?.result as ReasonAnswer;

    const sparql = `
      PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
      PREFIX owl: <http://www.w3.org/2002/07/owl#>
      SELECT DISTINCT ?child ?ancestor WHERE {
        ?child rdfs:subClassOf ?ancestor .
        FILTER(?child != ?ancestor && ?ancestor != owl:Thing)
      }
    `;

    let inferredSubClassOf: InferredSubClass[] = [];
    try {
      const qRes = await this.querySparql(sparql);
      inferredSubClassOf = qRes.results.map((r) => ({
        child: r.child?.replace(/^<|>$/g, "") ?? "",
        ancestor: r.ancestor?.replace(/^<|>$/g, "") ?? "",
      }));
    } catch (err) {
      if (this.currentTaskSignal()?.aborted) throw err;
    }

    const issues: string[] = [];
    const warnings: string[] = [];
    try {
      const checkInconsistent = await this.querySparql(`
        PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
        PREFIX owl: <http://www.w3.org/2002/07/owl#>
        SELECT ?c WHERE {
          ?c rdfs:subClassOf owl:Nothing .
        }
      `);
      if (checkInconsistent.results.length > 0) {
        for (const row of checkInconsistent.results) {
          issues.push(`Unsatisfiable/inconsistent class detected: ${row.c}`);
        }
      }
    } catch (err) {
      if (this.currentTaskSignal()?.aborted) throw err;
    }

    const durationMs = Date.now() - started;

    return {
      ok: issues.length === 0,
      profile: item.profile_used ?? profile,
      initialTriples: item.initial_triples ?? 0,
      finalTriples: item.final_triples ?? 0,
      inferredCount: item.inferred_count ?? 0,
      iterations: item.iterations ?? 0,
      sampleInferences: item.sample_inferences ?? [],
      inferredSubClassOf,
      consistent: issues.length === 0,
      issues,
      warnings,
      durationMs,
      engineVersion,
    };
  }

  public async syncWorkspace(workspaceId: number): Promise<{
    classesLoaded: number;
    propertiesLoaded: number;
    instancesLoaded: number;
    triplesLoaded: number;
  }> {
    const db = getDb();
    const modules = await db
      .select()
      .from(ontologyModules)
      .where(eq(ontologyModules.workspaceId, workspaceId));

    if (modules.length === 0) {
      await this.clearStore();
      this.loadedWorkspaceId = workspaceId;
      return { classesLoaded: 0, propertiesLoaded: 0, instancesLoaded: 0, triplesLoaded: 0 };
    }

    const moduleIds = modules.map((m) => m.id);
    const classes = await db
      .select()
      .from(ontologyClasses)
      .where(and(inArray(ontologyClasses.moduleId, moduleIds), eq(ontologyClasses.deprecated, false)));

    const properties = await db
      .select()
      .from(ontologyProperties)
      .where(inArray(ontologyProperties.moduleId, moduleIds));

    const nodes = await db
      .select()
      .from(kgNodes)
      .where(and(eq(kgNodes.workspaceId, workspaceId), isNull(kgNodes.deletedAt)));

    const edges = await db
      .select()
      .from(kgEdges)
      .where(and(eq(kgEdges.workspaceId, workspaceId), isNull(kgEdges.deletedAt)));

    await this.clearStore();

    const prefixMap = buildPrefixMap(modules);

    const subjects: TurtleSubject[] = modules.flatMap((mod) =>
      moduleSubjects(
        classes.filter((c) => c.moduleId === mod.id),
        properties.filter((p) => p.moduleId === mod.id),
        prefixMap,
      ),
    );
    subjects.push(...knowledgeGraphSubjects(nodes, edges, prefixMap, datatypeRanges(properties), modulePrefixes(modules)));
    const { triplesLoaded: totalTriples } = await this.loadSubjects(prefixMap, subjects);

    this.loadedWorkspaceId = workspaceId;
    return {
      classesLoaded: classes.filter((c) => moduleIds.includes(c.moduleId)).length,
      propertiesLoaded: properties.filter((p) => moduleIds.includes(p.moduleId)).length,
      instancesLoaded: nodes.length,
      triplesLoaded: totalTriples,
    };
  }
}

export const semanticEngine = new SemanticEngineClient();
