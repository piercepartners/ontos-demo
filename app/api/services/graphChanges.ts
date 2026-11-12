import { sql } from "drizzle-orm";
import { graphDirty, graphVersions } from "@db/schema";
import { getDb } from "../queries/connection";

type Db = ReturnType<typeof getDb>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export type GraphChange = {
  nodes?: Iterable<number>;
  appearedOrGone?: Iterable<number>;
  classes?: Iterable<number>;
  properties?: Iterable<number>;
  everything?: boolean;
};

export type GraphSubjectKind = (typeof graphDirty.$inferInsert)["subjectKind"];

const CHUNK = 1000;

export function markedSubjects(change: GraphChange): { subjectKind: GraphSubjectKind; subjectId: number }[] {
  const out: { subjectKind: GraphSubjectKind; subjectId: number }[] = [];
  const add = (subjectKind: GraphSubjectKind, ids: Iterable<number> | undefined) => {
    for (const subjectId of new Set(ids ?? [])) {
      if (!Number.isSafeInteger(subjectId) || subjectId <= 0) throw new Error(`not a ${subjectKind} id: ${subjectId}`);
      out.push({ subjectKind, subjectId });
    }
  };
  add("node", [...(change.nodes ?? []), ...(change.appearedOrGone ?? [])]);
  add("incoming", change.appearedOrGone);
  add("class", change.classes);
  add("property", change.properties);
  if (change.everything) out.push({ subjectKind: "workspace", subjectId: 0 });
  return out;
}

export async function recordGraphChange(tx: Tx, workspaceId: number, change: GraphChange): Promise<number | null> {
  const subjects = markedSubjects(change);
  if (subjects.length === 0) return null;

  const [bumped] = await tx
    .insert(graphVersions)
    .values({ workspaceId, version: sql`LAST_INSERT_ID(1)`, epoch: sql`UUID()` })
    .onDuplicateKeyUpdate({ set: { version: sql`LAST_INSERT_ID(${graphVersions.version} + 1)` } });
  const version = Number(bumped.insertId);
  if (!Number.isSafeInteger(version) || version <= 0) throw new Error(`graph version of workspace ${workspaceId} came back as ${bumped.insertId}`);

  for (let i = 0; i < subjects.length; i += CHUNK) {
    await tx
      .insert(graphDirty)
      .values(subjects.slice(i, i + CHUNK).map((s) => ({ workspaceId, ...s, version })))
      .onDuplicateKeyUpdate({ set: { version } });
  }
  return version;
}

export async function recordGraphReplaced(workspaceId: number, db: Db | Tx = getDb()): Promise<void> {
  await db
    .insert(graphVersions)
    .values({ workspaceId, version: 1, epoch: sql`UUID()` })
    .onDuplicateKeyUpdate({ set: { version: sql`${graphVersions.version} + 1`, epoch: sql`UUID()` } });
}
