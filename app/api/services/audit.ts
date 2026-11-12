import { createHash } from "crypto";
import { desc, eq, sql } from "drizzle-orm";
import { auditChainLock, auditLog, workspaces, type AuditEntry } from "@db/schema";
import { getDb } from "../queries/connection";

export const DEMO_WORKSPACE_SLUG = "acme-corp-production";

/** Resolve the demo workspace (single-tenant demo). Throws if not seeded. */
export async function getDemoWorkspace() {
  const db = getDb();
  const [ws] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.slug, DEMO_WORKSPACE_SLUG))
    .limit(1);
  if (!ws) {
    const [any] = await db.select().from(workspaces).limit(1);
    if (!any) throw new Error("No workspace seeded — run db/seed.ts");
    return any;
  }
  return ws;
}

/** Stable JSON stringify (sorted keys) for hash-chain canonical payloads. */
export function canonicalize(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${canonicalize(obj[k])}`)
    .join(",")}}`;
}

export function auditHash(prevHash: string | null, canonicalPayload: string) {
  return createHash("sha256")
    .update((prevHash ?? "") + canonicalPayload)
    .digest("hex");
}

export function actorLabelFor(user?: { name?: string | null; email?: string | null }): string {
  return user?.name?.trim() || user?.email || "anonymous (demo)";
}

export type AuditFields = {
  actor: string;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  payload?: unknown;
};

/**
 * The payload an entry stores and the hash that chains it. The hash is taken
 * over the payload as the JSON column will hold it: undefined members dropped,
 * dates as strings. Hashing the value before that round trip would chain
 * something verifyAuditChain can never read back.
 */
export function auditRecord(prevHash: string | null, f: AuditFields): { payloadJson: Record<string, unknown>; hash: string } {
  const payloadJson = JSON.parse(
    JSON.stringify({
      actor: f.actor,
      action: f.action,
      entityType: f.entityType,
      entityId: f.entityId ?? null,
      payload: f.payload ?? null,
    }),
  ) as Record<string, unknown>;
  return { payloadJson, hash: auditHash(prevHash, canonicalize(payloadJson)) };
}

type Db = ReturnType<typeof getDb>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * Append a hash-chained audit entry. Returns the inserted row. Given `inTx`,
 * the entry is written inside that transaction, so it commits or rolls back
 * with the change it records.
 */
export async function writeAudit(opts: AuditFields & { workspaceId: number }, inTx?: Tx) {
  const write = async (tx: Tx) => {
    await tx
      .insert(auditChainLock)
      .values({ id: 1 })
      .onDuplicateKeyUpdate({ set: { id: sql`${auditChainLock.id}` } });

    const [last] = await tx
      .select()
      .from(auditLog)
      .where(eq(auditLog.workspaceId, opts.workspaceId))
      .orderBy(desc(auditLog.id))
      .limit(1)
      .for("update");

    const prevHash = last?.hash ?? null;
    const { payloadJson, hash } = auditRecord(prevHash, opts);
    const [{ id }] = await tx
      .insert(auditLog)
      .values({
        workspaceId: opts.workspaceId,
        actorLabel: opts.actor,
        action: opts.action,
        entityType: opts.entityType,
        entityId: opts.entityId != null ? String(opts.entityId) : null,
        payloadJson,
        hash,
        prevHash,
      })
      .$returningId();
    const [row] = await tx.select().from(auditLog).where(eq(auditLog.id, id));
    return row;
  };
  return inTx ? write(inTx) : getDb().transaction(write);
}

export type AuditChainVerification = {
  intact: boolean;
  totalRows: number;
  brokenAtRowId: number | null;
  brokenReason: string | null;
};

/**
 * Pure verification of an ordered sequence of audit rows.
 * Recomputes each entry's SHA-256 hash over (prevHash ?? "") + canonicalPayload
 * and detects payload edits, hash tampering, prevHash link breakage, or row deletion.
 */
export function verifyAuditChainRows(
  rows: Pick<AuditEntry, "id" | "actorLabel" | "action" | "entityType" | "entityId" | "payloadJson" | "hash" | "prevHash">[],
): AuditChainVerification {
  let prev: string | null = null;
  for (const row of rows) {
    if (row.prevHash !== prev) {
      return {
        intact: false,
        totalRows: rows.length,
        brokenAtRowId: row.id,
        brokenReason: `prevHash mismatch at entry #${row.id}: expected ${prev ?? "null"}, found ${row.prevHash ?? "null"}`,
      };
    }
    const payload = row.payloadJson as Record<string, unknown> | null;
    const canonicalPayload = canonicalize({
      actor: payload?.actor ?? row.actorLabel,
      action: payload?.action ?? row.action,
      entityType: payload?.entityType ?? row.entityType,
      entityId: payload?.entityId ?? row.entityId ?? null,
      payload: payload?.payload ?? null,
    });
    const expected = auditHash(prev, canonicalPayload);
    if (row.hash !== expected) {
      return {
        intact: false,
        totalRows: rows.length,
        brokenAtRowId: row.id,
        brokenReason: `hash mismatch at entry #${row.id}: expected ${expected}, found ${row.hash}`,
      };
    }
    prev = row.hash;
  }
  return {
    intact: true,
    totalRows: rows.length,
    brokenAtRowId: null,
    brokenReason: null,
  };
}

/** Recompute the hash chain with detailed diagnostic information. */
export async function verifyAuditChainDetailed(workspaceId: number): Promise<AuditChainVerification> {
  const db = getDb();
  const rows = await db
    .select()
    .from(auditLog)
    .where(eq(auditLog.workspaceId, workspaceId))
    .orderBy(auditLog.id);
  return verifyAuditChainRows(rows);
}

/** Recompute the hash chain; returns true if intact. */
export async function verifyAuditChain(workspaceId: number): Promise<boolean> {
  const detail = await verifyAuditChainDetailed(workspaceId);
  return detail.intact;
}
