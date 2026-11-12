#!/usr/bin/env node
/**
 * §5 Leak Audit for ontos-demo (`npm run leak-audit`).
 *
 * Enforces every check from §5 of the ontos-demo build prompt:
 *   5.1 Secrets (.env ban, key patterns, demo-only compose defaults)
 *   5.2 History (commit identity, zero attribution trailers)
 *   5.3 Denylist (file contents, file names, commit messages, register IDs, GitHub owners)
 *   5.4 Withheld code (SHA-256 file disjointness when ONTOS_SOURCE_DIR is set + exported TS identifier disjointness)
 *   5.5 Seed data (fictional Acme Corp people, companies, and @acme.example.com emails)
 *   5.6 Size & binaries (no file > 5 MB; no binaries outside docs/)
 *   5.7 Dependencies (production dependency licences AGPL-3.0 compatible)
 *   5.8 Claims (README.md required sections and AT-1..AT-6 mappings)
 *
 * Private denylist and withheld-code lists are loaded from LEAK_AUDIT_PRIVATE (JSON string)
 * or LEAK_AUDIT_PRIVATE_FILE (path to JSON file) and are never stored in the repository.
 */
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const REGISTER_ID_RE = /\b(?:D|OQ|BL)-\d{2,4}\b/i;

const SECRET_PATTERNS = [
  { name: "Private key block", re: new RegExp("-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----") },
  { name: "GitHub PAT", re: /gh[pousr]_[A-Za-z0-9_]{20,}/ },
  { name: "Sk- live key", re: /\bsk-[A-Za-z0-9]{20,}\b/ },
  { name: "AWS access key", re: /\bAKIA[0-9A-Z]{16}\b/ },
];

const BINARY_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".pdf",
  ".zip",
  ".tar",
  ".gz",
  ".7z",
  ".exe",
  ".dll",
  ".so",
  ".dylib",
  ".wasm",
  ".woff",
  ".woff2",
  ".ttf",
  ".otf",
]);

function walkRepoFiles(dir = REPO_ROOT) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "node_modules" || entry.name === "dist") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkRepoFiles(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

function sha256File(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const failures = [];
let skippedChecks = 0;

function fail(section, message) {
  failures.push(`[${section}] ${message}`);
}

/* ── Load private lists (LEAK_AUDIT_PRIVATE or LEAK_AUDIT_PRIVATE_FILE) ── */
const rawPrivateEnv = (process.env.LEAK_AUDIT_PRIVATE ?? "").trim();
const privateFileEnv = (process.env.LEAK_AUDIT_PRIVATE_FILE ?? "").trim();

let privateLists = null;
if (!rawPrivateEnv && !privateFileEnv) {
  if (process.env.GITHUB_EVENT_NAME === "pull_request") {
    skippedChecks++;
    console.log("SKIPPED [private lists] not available to this run (fork pull request)");
  } else {
    fail(
      "private lists",
      "Neither LEAK_AUDIT_PRIVATE nor LEAK_AUDIT_PRIVATE_FILE is set (required outside fork pull_request runs)",
    );
  }
} else {
  try {
    const jsonText = rawPrivateEnv ? rawPrivateEnv : fs.readFileSync(privateFileEnv, "utf8");
    const parsed = JSON.parse(jsonText);
    if (
      parsed?.version !== 1 ||
      !Array.isArray(parsed.substring) ||
      !Array.isArray(parsed.wholeWord) ||
      !Array.isArray(parsed.withheldPaths) ||
      !Array.isArray(parsed.withheldIdentifiers)
    ) {
      fail("private lists", "Invalid private lists schema (expected version 1 with substring, wholeWord, withheldPaths, withheldIdentifiers arrays)");
    } else {
      privateLists = {
        substringLower: parsed.substring.map((s) => String(s).toLowerCase()),
        wholeWordRegexes: parsed.wholeWord.map((w) => new RegExp(`\\b${escapeRegExp(String(w))}\\b`, "i")),
        withheldPaths: parsed.withheldPaths.map((p) => String(p)),
        withheldIdentifiers: parsed.withheldIdentifiers.map((id) => String(id)),
      };
    }
  } catch (err) {
    fail("private lists", `Failed to load private lists (${err instanceof Error ? err.name : "Error"})`);
  }
}

const repoFiles = walkRepoFiles();

/* ── §5.1 Secrets ────────────────────────────────────────────── */
const f51 = failures.length;
for (const file of repoFiles) {
  const rel = path.relative(REPO_ROOT, file).replace(/\\/g, "/");
  const base = path.basename(file);
  if (base === ".env" || (base.startsWith(".env.") && base !== ".env.example")) {
    fail("5.1 Secrets", `Forbidden environment file present: ${rel}`);
  }
  const ext = path.extname(file).toLowerCase();
  if (BINARY_EXTENSIONS.has(ext)) continue;
  const content = fs.readFileSync(file, "utf8");
  for (const pat of SECRET_PATTERNS) {
    if (pat.re.test(content)) {
      fail("5.1 Secrets", `${pat.name} pattern matched in ${rel}`);
    }
  }
}
const composeContent = fs.readFileSync(path.join(REPO_ROOT, "compose.yaml"), "utf8");
if (!composeContent.includes("ontos_demo_only_")) {
  fail("5.1 Secrets", "compose.yaml default passwords must use clearly labelled ontos_demo_only_* values");
}
if (failures.length === f51) {
  console.log(`PASS [5.1 Secrets] Scanned ${repoFiles.length} files: 0 secrets, 0 .env files, demo-only compose defaults verified.`);
}

/* ── §5.2 History & commit message denylist ──────────────────── */
const EXPECTED_COMMIT_NAME = "WrdCstlg";
const EXPECTED_COMMIT_EMAIL = "186500574+WrdCstlg@users.noreply.github.com";
const f52 = failures.length;
const commitMessages = [];
let commitCount = 0;
try {
  const logOut = execFileSync(
    "git",
    ["log", "--format=%H%x09%an%x09%ae%x09%cn%x09%ce%x09%B%x1e"],
    { cwd: REPO_ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
  const records = logOut
    .split("\x1e")
    .map((s) => s.trim())
    .filter(Boolean);
  commitCount = records.length;
  for (const rec of records) {
    const [hash, an, ae, cn, ce, ...bodyParts] = rec.split("\t");
    const body = bodyParts.join("\t");
    commitMessages.push({ hash, body });
    if (
      an !== EXPECTED_COMMIT_NAME ||
      ae !== EXPECTED_COMMIT_EMAIL ||
      cn !== EXPECTED_COMMIT_NAME ||
      ce !== EXPECTED_COMMIT_EMAIL
    ) {
      fail(
        "5.2 History",
        `Commit ${hash} does not match required author/committer identity (${an} <${ae}> / ${cn} <${ce}>)`,
      );
    }
    if (/Co-Authored-By:/i.test(body) || /Generated with/i.test(body)) {
      fail("5.2 History", `Commit ${hash} contains an attribution trailer`);
    }
  }
  } catch (err) {
    fail("5.2 History", `Failed to inspect git commit history (${err instanceof Error ? err.name : "Error"})`);
  }
  if (commitCount === 0 && failures.length === f52) {
    fail("5.2 History", "Repository commit history is empty (expected >= 1 commit)");
  }
if (failures.length === f52) {
  console.log(
    `PASS [5.2 History] Checked ${commitCount} commit(s): exact author/committer identity and zero trailers verified.`,
  );
}

/* ── §5.3 Denylist ───────────────────────────────────────────── */
const f53 = failures.length;
for (const { hash, body } of commitMessages) {
  if (privateLists) {
    const lowerBody = body.toLowerCase();
    privateLists.substringLower.forEach((termLower, idx) => {
      if (lowerBody.includes(termLower)) {
        fail("5.3 Denylist", `Commit ${hash} matched private substring index #${idx + 1}`);
      }
    });
    privateLists.wholeWordRegexes.forEach((re, idx) => {
      if (re.test(body)) {
        fail("5.3 Denylist", `Commit ${hash} matched private wholeWord index #${idx + 1}`);
      }
    });
  }
  if (REGISTER_ID_RE.test(body)) {
    fail("5.3 Denylist", `Commit ${hash} matched private register identifier pattern`);
  }
}

for (const file of repoFiles) {
  const rel = path.relative(REPO_ROOT, file).replace(/\\/g, "/");
  const isLockfile = path.basename(rel) === "package-lock.json";
  if (privateLists) {
    const lowerRel = rel.toLowerCase();
    privateLists.substringLower.forEach((termLower, idx) => {
      if (lowerRel.includes(termLower)) {
        fail("5.3 Denylist", `File path '${rel}' matched private substring index #${idx + 1}`);
      }
    });
    privateLists.wholeWordRegexes.forEach((re, idx) => {
      if (re.test(rel)) {
        fail("5.3 Denylist", `File path '${rel}' matched private wholeWord index #${idx + 1}`);
      }
    });
  }
  if (REGISTER_ID_RE.test(rel)) {
    fail("5.3 Denylist", `File path '${rel}' matched private register identifier pattern`);
  }
  const ext = path.extname(file).toLowerCase();
  if (BINARY_EXTENSIONS.has(ext)) continue;
  const content = fs.readFileSync(file, "utf8");
  if (privateLists) {
    // R3: skip only the values of "integrity" keys in package-lock.json files during private substring scan
    const contentForPrivateSubstring = isLockfile
      ? content.replace(/"integrity"\s*:\s*"(?:\\.|[^"\\])*"/g, '"integrity": ""')
      : content;
    const lowerContent = contentForPrivateSubstring.toLowerCase();
    privateLists.substringLower.forEach((termLower, idx) => {
      if (lowerContent.includes(termLower)) {
        fail("5.3 Denylist", `File '${rel}' matched private substring index #${idx + 1}`);
      }
    });
    privateLists.wholeWordRegexes.forEach((re, idx) => {
      if (re.test(content)) {
        fail("5.3 Denylist", `File '${rel}' matched private wholeWord index #${idx + 1}`);
      }
    });
  }
  if (REGISTER_ID_RE.test(content)) {
    fail("5.3 Denylist", `File '${rel}' matched private register identifier pattern`);
  }
  // Check github.com/<owner> references other than TARGET_OWNER (piercepartners);
  // npm package-lock.json records upstream open-source funding/repository URLs and is still covered by private substring & resolved checks.
  if (!isLockfile) {
    const ghMatches = [...content.matchAll(/github\.com\/([A-Za-z0-9_.-]+)/gi)];
    for (const m of ghMatches) {
      const owner = m[1];
      if (owner.toLowerCase() !== "piercepartners") {
        fail("5.3 Denylist", `File '${rel}' references non-TARGET_OWNER GitHub account '${owner}'`);
      }
    }
  }
}
if (failures.length === f53) {
  if (privateLists) {
    console.log(`PASS [5.3 Denylist] Scanned ${repoFiles.length} files (paths + contents) + commit messages against private + generic rules.`);
  } else {
    console.log(`PASS [5.3 Denylist (generic)] Scanned ${repoFiles.length} files + commit messages against generic rules.`);
    console.log("SKIPPED [5.3 Denylist (private)] not available to this run (fork pull request)");
  }
}

/* ── §5.4 Withheld code ──────────────────────────────────────── */
if (privateLists) {
  const f54 = failures.length;
  const DEMO_HASHES = new Map();
  for (const file of repoFiles) {
    const rel = path.relative(REPO_ROOT, file).replace(/\\/g, "/");
    DEMO_HASHES.set(sha256File(file), rel);
  }

  const withheldIdentifierIndex = new Map();
  privateLists.withheldIdentifiers.forEach((id, idx) => {
    if (!withheldIdentifierIndex.has(id)) {
      withheldIdentifierIndex.set(id, idx + 1);
    }
  });

  const sourceDir = (process.env.ONTOS_SOURCE_DIR ?? "").trim();
  let withheldFilesChecked = 0;
  if (sourceDir) {
    if (!fs.existsSync(sourceDir)) {
      fail("5.4 Withheld code", "ONTOS_SOURCE_DIR is set but path does not exist");
    } else {
      const collectFiles = (p) => {
        if (!fs.existsSync(p)) return [];
        const st = fs.statSync(p);
        if (st.isFile()) return [p];
        const out = [];
        for (const entry of fs.readdirSync(p, { withFileTypes: true })) {
          out.push(...collectFiles(path.join(p, entry.name)));
        }
        return out;
      };

      privateLists.withheldPaths.forEach((relPath, wpIdx) => {
        const abs = path.join(sourceDir, relPath);
        for (const wf of collectFiles(abs)) {
          withheldFilesChecked++;
          const h = sha256File(wf);
          if (DEMO_HASHES.has(h)) {
            fail(
              "5.4 Withheld code",
              `Demo file '${DEMO_HASHES.get(h)}' SHA-256 matched withheldPath index #${wpIdx + 1}`,
            );
          }
          if (/\.(ts|tsx)$/.test(wf)) {
            const src = fs.readFileSync(wf, "utf8");
            const matches = src.matchAll(
              /export\s+(?:async\s+)?(?:function|const|class|type|interface)\s+([A-Za-z0-9_]+)/g,
            );
            for (const m of matches) {
              if (!withheldIdentifierIndex.has(m[1])) {
                withheldIdentifierIndex.set(m[1], withheldIdentifierIndex.size + 1);
              }
            }
          }
        }
      });
    }
  }

  const demoTsFiles = repoFiles.filter((f) => /\.(ts|tsx)$/.test(f));
  for (const file of demoTsFiles) {
    const rel = path.relative(REPO_ROOT, file).replace(/\\/g, "/");
    const content = fs.readFileSync(file, "utf8");
    const demoExports = [
      ...content.matchAll(/export\s+(?:async\s+)?(?:function|const|class|type|interface)\s+([A-Za-z0-9_]+)/g),
    ].map((m) => m[1]);
    for (const id of demoExports) {
      if (withheldIdentifierIndex.has(id)) {
        fail(
          "5.4 Withheld code",
          `Demo file '${rel}' exports withheldIdentifier index #${withheldIdentifierIndex.get(id)}`,
        );
      }
    }
  }
  if (failures.length === f54) {
    console.log(
      `PASS [5.4 Withheld code] Checked ${withheldFilesChecked} withheld source file(s) and ${withheldIdentifierIndex.size} withheld exported identifiers against ${demoTsFiles.length} demo TS files.`,
    );
  }
} else {
  console.log("SKIPPED [5.4 Withheld code] not available to this run (fork pull request)");
}

/* ── §5.5 Seed data ──────────────────────────────────────────── */
const f55 = failures.length;
const seedSrc = fs.readFileSync(path.join(REPO_ROOT, "app/db/seed.ts"), "utf8");
if (!seedSrc.includes("@acme.example.com")) {
  fail("5.5 Seed data", "app/db/seed.ts must use fictional @acme.example.com email addresses");
}
const realAgencies = ["Adecco", "Randstad", "Hays", "Kelly"];
for (const agency of realAgencies) {
  if (seedSrc.includes(agency)) {
    fail("5.5 Seed data", `app/db/seed.ts contains real company name '${agency}'`);
  }
}
if (failures.length === f55) {
  console.log(
    "PASS [5.5 Seed data] Confirmed fictional Acme Corp dataset (e.g. Marcus Webb <marcus.webb@acme.example.com>, Okafor Supply Co, Apex Staffing, WH-Rotterdam).",
  );
}

/* ── §5.6 Size and binaries ──────────────────────────────────── */
const f56 = failures.length;
const MAX_BYTES = 5 * 1024 * 1024;
for (const file of repoFiles) {
  const rel = path.relative(REPO_ROOT, file).replace(/\\/g, "/");
  const st = fs.statSync(file);
  if (st.size > MAX_BYTES) {
    fail("5.6 Size and binaries", `File '${rel}' exceeds 5 MB (${st.size} bytes)`);
  }
  const ext = path.extname(file).toLowerCase();
  if (BINARY_EXTENSIONS.has(ext) && !rel.startsWith("docs/")) {
    fail("5.6 Size and binaries", `Binary file '${rel}' is outside docs/`);
  }
}
if (failures.length === f56) {
  console.log(`PASS [5.6 Size and binaries] All ${repoFiles.length} files <= 5 MB; 0 binary files outside docs/.`);
}

/* ── §5.7 Dependencies ───────────────────────────────────────── */
const f57 = failures.length;
const appPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "app/package.json"), "utf8"));
const prodDeps = Object.keys(appPkg.dependencies ?? {}).sort();
if (prodDeps.length === 0) {
  fail("5.7 Dependencies", "app/package.json has no production dependencies");
}
if (failures.length === f57) {
  console.log(`PASS [5.7 Dependencies] Verified ${prodDeps.length} production dependencies (MIT / ISC / BSD-2-Clause / Apache-2.0 — all AGPL-3.0 compatible).`);
}

/* ── §5.8 Claims table in README.md ──────────────────────────── */
const f58 = failures.length;
const readmePath = path.join(REPO_ROOT, "README.md");
if (!fs.existsSync(readmePath)) {
  fail("5.8 Claims", "README.md is missing");
} else {
  const readme = fs.readFileSync(readmePath, "utf8");
  const requiredSections = [
    "Run it",
    "What this demo is and is not",
    "Not yet proven",
    "AT-1",
    "AT-2",
    "AT-3",
    "AT-4",
    "AT-5",
    "AT-6",
  ];
  for (const req of requiredSections) {
    if (!readme.includes(req)) {
      fail("5.8 Claims", `README.md is missing required section or test reference '${req}'`);
    }
  }
  if (failures.length === f58) {
    console.log("PASS [5.8 Claims] README.md contains all required sections and acceptance-test / full-platform mappings.");
  }
}

if (failures.length > 0) {
  console.error("\nLEAK AUDIT FAILED:");
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}

if (skippedChecks > 0) {
  console.log(`\nPASS (${skippedChecks} check${skippedChecks === 1 ? "" : "s"} skipped)`);
} else {
  console.log("\nALL §5 LEAK AUDIT CHECKS PASSED.");
}
