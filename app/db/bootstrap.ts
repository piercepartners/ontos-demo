/**
 * One-shot database bootstrap for ontos-demo (the `init` service in compose.yaml):
 *   1. Apply pending SQL migrations from db/migrations.
 *   2. Seed the fictional Acme Corp workspace + Digital Twin module when empty or incomplete.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/mysql2/migrator";
import { ontologyModules, workspaces } from "./schema";
import { getDb } from "../api/queries/connection";

const here = path.dirname(fileURLToPath(import.meta.url));
const log = (msg: string) => console.log(`[bootstrap] ${msg}`);

type SeedState = "empty" | "partial" | "complete";

async function seedState(): Promise<SeedState> {
  const db = getDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(workspaces);
  if (Number(n) === 0) return "empty";
  const twin = await db
    .select({ id: ontologyModules.id })
    .from(ontologyModules)
    .where(eq(ontologyModules.key, "twin"))
    .limit(1);
  return twin.length > 0 ? "complete" : "partial";
}

function runSeed(file: string) {
  log(`running ${file}`);
  const result = spawnSync(process.execPath, [path.join(here, file)], {
    stdio: "inherit",
    env: process.env,
  });
  if (result.status !== 0) {
    throw new Error(`${file} exited with status ${result.status ?? result.signal}`);
  }
}

async function main() {
  const db = getDb();
  const migrationsFolder = path.resolve(here, "../../db/migrations");
  log(`applying migrations from ${migrationsFolder}`);
  await migrate(db, { migrationsFolder });
  log("migrations applied");

  const state = await seedState();
  if (state === "complete") {
    log("demo workspace already seeded — skipping seed");
  } else {
    log(`workspace state is '${state}' — seeding Acme Corp workspace`);
    runSeed("seed.js");
    runSeed("seed-twins.js");
  }
  log("bootstrap complete");
  process.exit(0);
}

main().catch((err) => {
  console.error("[bootstrap] failed:", err);
  process.exit(1);
});
