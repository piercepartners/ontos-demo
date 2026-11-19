# Ontos: Read-Only Enterprise Ontology and Digital Twin Demonstration

Ontos connects enterprise business operations and physical asset telemetry inside a single governed knowledge graph. Organizations use Ontos to unify fragmented domain records across Human Resources, Legal, Compliance, Finance, and Logistics with digital twin telemetry so operational teams and software systems work from one shared model, detect policy and supply-chain risks deterministically without language-model guesswork, and verify audit history cryptographically.

> **30-second evaluation summary:** In one command (`./demo.ps1` or `./demo.sh`), `ontos-demo` launches a self-contained, strictly read-only evaluation stack preloaded with the fictional **Acme Corp (Production)** workspace (`3,621` nodes, `7,744` edges, `6` OWL/SHACL modules, and `130` digital twins). For software teams, every ontology class and rule compiles to W3C OWL 2 RL and SHACL over Oxigraph, every SHACL violation carries a 4-node justification tree and canonical 16-hex SHA-256 signature (`xpSHACL`), four deterministic graph-pattern rules surface planted business and operational anomalies with zero LLM dependency, digital twins export to Microsoft DTDL v3 (`dtmi:dtdl:context;3`), and a SHA-256 hash-linked audit chain pinpoints any tampered database row.

![Ontos Read-Only Demo Overview](docs/hero-overview.svg)

---

## Run it

**Prerequisites:** Docker Engine or Docker Desktop with Compose v2 (`docker compose version`). No API keys, cloud accounts, or external network endpoints are used.

### Windows (PowerShell 7)

```powershell
./demo.ps1
```

### Linux & macOS

```bash
./demo.sh
```

Both commands run `docker compose up --build -d`, wait for MySQL 8.4 and the Oxigraph semantic engine (`open-ontologies`) to pass healthchecks, materialize the deterministic Acme Corp workspace (`3,482` domain nodes + `139` twin nodes = `3,621` nodes; `7,357` domain edges + `387` twin edges = `7,744` edges), mirror the RDF graph into Oxigraph, verify `GET http://127.0.0.1:3000/api/health`, and print:

```text
Ontos read-only demo is ready: http://127.0.0.1:3000
```

To stop the stack and remove volumes:

```powershell
./demo.ps1 -Down
# or on Linux/macOS:
./demo.sh --down
```

---

## A guided tour of six things to click

1. **Ontology Sandbox (`/app/sandbox`): Paste Text -> Live Ontology Construction (`AT-7`)**
   Paste plain-English business rules, entities, and operational facts (or click any of four built-in presets) to watch a deterministic, client-side constructor synthesize OWL classes, `rdfs:subClassOf` hierarchies, object and datatype properties, SHACL shapes, live conformance checks (including RDFS subclass inheritance), an interactive Cytoscape graph, and downloadable W3C Turtle (`.ttl`) entirely in the browser with zero server writes and zero LLM calls.

2. **Dashboard (`/app`): Workspace Overview and Business Risk Findings (`AT-1`, `AT-2`)**
   Review the Acme Corp operational posture (`3,621` nodes, `7,744` edges, and `6` domain modules: `hr`, `legal`, `compliance`, `finance`, `logistics`, `twin`) alongside the anomaly feed produced by 4 deterministic graph rules (`vendor-payment-without-contract`, `transaction-without-cost-center`, `control-without-evidence-90d`, and `twin-cold-chain-excursion`).

3. **Ontology Studio (`/app/studio`): Explainable Validation and OWL-RL Reasoning (`AT-3`)**
   Select a domain module (`Human Resources` or `Compliance`), inspect the class hierarchy (`57` classes and `65` properties), view compiled W3C SHACL shapes, and run **Validate SHACL** or **Run Reasoner**. Every validation finding includes its canonical 16-hex SHA-256 signature, 4-node justification tree (`conclusion` -> `premise`, `evidence`, `remediation`), plain-English business explanation, and concrete remediation step.

   ![Explainable SHACL Justification Tree](docs/shacl-justification.svg)

4. **Knowledge Graph Explorer (`/app/explorer`): Cross-Domain Traversal and Read-Only SPARQL (`AT-1`, `AT-5`)**
   Press `Ctrl+K` / `Cmd+K` to locate `fin:Vendor/V-2291` or `log:Warehouse/WH-Rotterdam`, trace multi-hop relationships across business units, compute shortest paths, or open the **SPARQL 1.1** drawer to run read-only `SELECT` and `ASK` queries. Submitting `INSERT DATA` or `DELETE WHERE` demonstrates how the server-side `isReadOnlySparql` guard refuses every mutating query (`HTTP 400` via the tRPC query endpoint and `HTTP 403` on `GET /api/sparql`).

5. **Digital Twins (`/app/twins`): Cold-Chain Telemetry and DTDL v3 Export (`AT-1`, `AT-2`)**
   Select the Dublin warehouse cold-chain zone (`dtwin:log/warehouse-01/zone-cold-chain`) to inspect its active temperature excursion (`7.2 °C` above the `6 °C` ceiling of the `[2, 6] °C` operating band), 48-hour telemetry history (`10,512` seeded state-log points across `130` twins), parent warehouse topology (`log:Warehouse/WH-Dublin`), and **Export DTDL v3** (`dtmi:dtdl:context;3` `Interface` JSON-LD document).

6. **Audit Chain (`/app/audit`): Cryptographic Integrity and Tamper Detection (`AT-4`)**
   Click **Verify Chain** to recompute `SHA-256((prevHash ?? "") + canonicalJson(payload))` across all `25` seeded governance events (`intact: true`). Modifying any row's payload, hash, or `prevHash` pointer in MySQL causes verification to fail (`intact: false`) and report the exact `brokenAtRowId`.

   ![SHA-256 Audit Chain Verification](docs/audit-chain.svg)

---

## What this demo is and is not

This repository is a **read-only evaluation build** of the Ontos core semantic, risk-detection, digital-twin, and audit-verification engines. To keep local evaluation self-contained and safe to inspect, server-side middleware rejects all `POST`, `PUT`, `PATCH`, and `DELETE` requests to `/api/*` with `HTTP 403` (`AT-5`), `appRouter` registers zero mutation procedures (`AT-5`), and the SPARQL guard refuses `INSERT`, `DELETE`, `LOAD`, `CLEAR`, `CREATE`, and `DROP` (`AT-5`).

| Capability area | Demonstrated here (`ontos-demo`) | In the full platform (not in this repo) | Verification mapping |
|---|---|---|---|
| Seeded Acme Corp workspace (`3,621` nodes, `7,744` edges, `6` modules, `57` classes, `65` properties) | Deterministic `mulberry32` generator with 100% fictional entities (`@acme.example.com`), cross-module edges, and UI/API count parity within 1% | Multi-workspace persistence and custom workspace creation | `AT-1` |
| Ontology browser & W3C export (`/app/library`, `/app/studio`) | Class tree, property domain/range inspector, version diff viewer, and Turtle / OWL export | Interactive class, property, and SHACL shape authoring and publishing | `AT-1`, `AT-3` |
| Interactive text-to-ontology sandbox (`/app/sandbox`) | Deterministic client-side browser parser constructing OWL classes, hierarchies, properties, SHACL shapes, live conformance checks, Cytoscape graph, and downloadable W3C Turtle from pasted prose with zero server writes | Multi-user ontology authoring, persistent data ingestion, and approval workflows | `AT-5`, `AT-6`, `AT-7` |
| Explainable SHACL (`xpSHACL`) & OWL-RL reasoning | W3C SHACL validation over Oxigraph; justification tree (`conclusion`, `premise`, `evidence`, `remediation`), canonical 16-hex SHA-256 signature, explanation, and remediation | Pre-commit SHACL import gates on external data ingestion | `AT-3` |
| Deterministic anomaly detection (no LLM) | `4` deterministic graph-pattern rules (`vendor-payment-without-contract`, `transaction-without-cost-center`, `control-without-evidence-90d`, `twin-cold-chain-excursion`) surfacing planted anomalies with evidence subgraphs | Full enterprise anomaly rule library and scheduled background scans | `AT-2` |
| Digital twins & DTDL v3 export (`/app/twins`) | `130` digital twins + `9` `dtwin:TwinModel` descriptors, `10,512` telemetry points, topology graph, and Microsoft DTDL v3 (`dtmi:dtdl:context;3`) export | Live IoT/MQTT/webhook telemetry ingestion and twin state mutation | `AT-1`, `AT-2` |
| Hash-linked audit chain (`/app/audit`) | SHA-256 hash-linked `audit_log` (`25` seeded entries) with cryptographic link verification and exact row-level tamper detection | Continuous transactional audit logging across user write operations | `AT-4` |
| Server-side read-only enforcement & SPARQL guard | Zero tRPC mutations; `POST`/`PUT`/`PATCH`/`DELETE` to `/api/*` return `403`; `isReadOnlySparql` refuses `INSERT`, `DELETE`, `LOAD`, `CLEAR`, `CREATE`, `DROP` | Role-based write procedures and governed mutations | `AT-5` |
| Offline-first compose stack (`127.0.0.1` binding, zero LLM keys) | Runs offline on the internal compose network with zero model-provider keys or outbound API calls | Optional enterprise integrations | `AT-6` |
| Data mapping & external import pipeline | Not in this repo | External CSV/SQL connectors, schema mapping, and import workers | Full platform only |
| Durable background job system | Not in this repo | Durable job queue, distributed leases, and background workers | Full platform only |
| Multi-tenancy, authentication & RBAC administration | Not in this repo | Multi-tenant workspace isolation, OAuth/session management, and RBAC | Full platform only |
| Governed write actions & external REST write APIs | Not in this repo | Governed action workflows, developer API keys, and write endpoints | Full platform only |

---

## Not yet proven

1. **Throughput at $10^7+$ triples:** This demonstration seeds `3,621` nodes and `7,744` edges (`28,502` synced RDF triples in Oxigraph, plus `385` OWL-RL inferred triples on the `hr` module). Sub-second SHACL validation and OWL-RL materialization at $10^7+$ triples require partitioned graph stores and incremental reasoning not benchmarked in this repository.
2. **High-frequency streaming twin ingestion:** Telemetry history here is deterministically seeded (`48` hourly points per metric across `130` twins = `10,512` points). Sustained high-frequency broker ingestion and backpressure handling belong to the full platform.
3. **Distributed multi-writer audit serialization:** The hash-chain verifier here proves tamper detection over a single workspace's linear chain (`25` entries); multi-region concurrent writer contention is not exercised in a read-only build.
4. **Automated remediation execution:** Explainable SHACL (`xpSHACL`) deterministically produces human-readable remediation instructions and justification trees (`AT-3`), but applying remediations automatically is out of scope for this read-only demo.

---

## Verification & CI

Run the full acceptance test suite (`AT-1` to `AT-6`), TypeScript check, ESLint, production build, and the §5 leak audit locally:

```powershell
cd app
npm test
npm run check
npm run lint
npm run build
cd ..
npm run leak-audit
```

With the Docker Compose stack running (`./demo.ps1` or `./demo.sh`), run the full-stack end-to-end smoke suite (`SMK-01` to `SMK-10`, covering live MySQL 8.4, Oxigraph `xpSHACL` and OWL-RL reasoning, SPARQL write refusal, HTTP `403` verb lockdown, DTDL v3 export, live row-level audit tamper and restore, and idempotent `init` re-run):

```powershell
npm run smoke
```

GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) enforces two sequential jobs on every push and pull request:
1. **`verify`:** zero Drizzle schema-to-migration drift, strict TypeScript (`tsc -b`), ESLint, `AT-1..AT-6` Vitest suite, production bundle build, `npm run leak-audit`, and `gitleaks` git + working-tree secret scans.
2. **`docker-e2e`:** builds and boots the full Compose stack via `./demo.sh`, runs `npm run smoke` (`SMK-01..SMK-10`), captures container logs on failure, and tears down cleanly.

---

## Licence and contact

- **Licence:** GNU Affero General Public License v3.0 only ([`AGPL-3.0-only`](LICENSE)). See [`NOTICE`](NOTICE): *"This is a read-only demonstration build of ontos. The production platform is proprietary and is not included."*
- **Organization:** Pierce Partners (`https://github.com/piercepartners/ontos-demo`)
