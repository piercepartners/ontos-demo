/**
 * Deterministic seed for the Ontos read-only demo workspace ("Acme Corp — Production").
 *
 * Uses a seeded mulberry32 PRNG so that node counts, edge counts, and planted
 * anomalies are reproducible on every run.
 */
import "dotenv/config";
import { createHash } from "crypto";
import { and, eq } from "drizzle-orm";
import {
  workspaces,
  ontologyModules,
  ontologyClasses,
  ontologyProperties,
  ontologyVersions,
  kgNodes,
  kgEdges,
  insights,
  auditLog,
  graphSnapshots,
  twinStateLog,
} from "./schema";
import { SEED_SHACL } from "./seedShacl";
import { getDb } from "../api/queries/connection";
import { reconcileInsights } from "../api/insightsRouter";
import { recordGraphReplaced } from "../api/services/graphChanges";

/* ── deterministic PRNG (mulberry32) ─────────────────────────── */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NOW = Date.now();
const DAY = 86_400_000;
const daysAgo = (d: number, h = 0) => new Date(NOW - d * DAY - h * 3_600_000);
const iso = (d: Date) => d.toISOString().slice(0, 10);

/* ── realistic name pools (fictional Acme Corp dataset) ─────── */
const FIRST = [
  "Amara", "Devon", "Soren", "Priya", "Mateo", "Linnea", "Kwame", "Elena", "Tariq", "Nadia",
  "Callum", "Yuki", "Rafael", "Ingrid", "Zainab", "Henrik", "Chiara", "Idris", "Mei", "Tomas",
  "Ananya", "Bram", "Celeste", "Dario", "Esme", "Farid", "Greta", "Hugo", "Imani", "Joren",
  "Kiran", "Leila", "Marek", "Noor", "Orla", "Pavel", "Quinn", "Rohan", "Sable", "Teo",
];
const LAST = [
  "Okafor", "Chen", "Alvarez", "Park", "Lindqvist", "Bhatt", "Kowalski", "Moreau", "Haddad", "Tanaka",
  "Vance", "Subramanian", "Novak", "Ferreira", "Solberg", "Mensah", "Rossi", "Adebayo", "Varga", "Nakamura",
  "Delgado", "Bergstrom", "Krishnan", "dubois", "Sato", "Ibrahim", "Virtanen", "Costa", "Mercer", "Keita",
];

/* ── module metadata ─────────────────────────────────────────── */
const MODULES = [
  {
    key: "hr",
    name: "Human Resources",
    prefix: "hr",
    color: "#FB7185",
    version: "2.3",
    description: "People, roles, org structure, skills, compensation, and reporting lines.",
    documentation:
      "# HR module\n\nModel people as `hr:Person` with subclasses `hr:Employee` and `hr:Contractor`. Org structure via `hr:OrgUnit` trees (`hr:parentUnit`) and `hr:memberOf`. Reporting lines via `hr:reportsTo`. Employment terms via `hr:EmploymentContract`; never store comp on the person node.",
  },
  {
    key: "legal",
    name: "Legal",
    prefix: "lgl",
    color: "#A78BFA",
    version: "1.8",
    description: "Contracts, clauses, parties, obligations, jurisdictions, matters, and precedent.",
    documentation:
      "# Legal module\n\n`lgl:Contract` is the hub: clauses (`lgl:hasClause`), parties (`lgl:withParty`), jurisdiction (`lgl:inJurisdiction`), obligations, matters. Signatures come from HR via `hr:signs`.",
  },
  {
    key: "compliance",
    name: "Compliance",
    prefix: "cmp",
    color: "#34D399",
    version: "3.1",
    description: "Controls, policies, regulations, risks, audit findings, evidence, attestations, and SOX/GDPR/ISO-27001 crosswalks.",
    documentation:
      "# Compliance module\n\n`cmp:Control` mapped to frameworks through `cmp:ControlMapping`. Evidence freshness policy: every control must have `cmp:hasEvidence` younger than 90 days. Policies govern contracts (`cmp:governs`).",
  },
  {
    key: "finance",
    name: "Finance",
    prefix: "fin",
    color: "#FBBF24",
    version: "2.0",
    description: "Accounts, cost centers, transactions, budgets, invoices, vendors, fiscal periods, GL mappings.",
    documentation:
      "# Finance module\n\nEvery `fin:Transaction` should be `fin:bookedTo` a `fin:CostCenter`. Vendor payments via `fin:paidTo`. Three-way match expects an active `lgl:Contract` party link for paid vendors.",
  },
  {
    key: "logistics",
    name: "Logistics",
    prefix: "log",
    color: "#38BDF8",
    version: "1.5",
    description: "Shipments, routes, warehouses, carriers, inventory, purchase orders, delivery windows, Incoterms.",
    documentation:
      "# Logistics module\n\n`log:Shipment` connects route, carrier, warehouse, PO and delivery window. Track `status` (delivered / in_transit / delayed) against `log:DeliveryWindow`.",
  },
] as const;

/* class inventory: [label, parentLabel|null, definition] */
const CLASS_DEFS: Record<string, [string, string | null, string][]> = {
  hr: [
    ["Person", null, "A human being known to the enterprise."],
    ["Employee", "Person", "A person employed by Acme under an employment contract."],
    ["Contractor", "Person", "External worker engaged via an agency; extends Person."],
    ["Role", null, "A named job role with a responsibility set."],
    ["OrgUnit", null, "An organizational unit in the company tree."],
    ["EmploymentContract", null, "The employment agreement between Acme and a person."],
    ["TempAgreement", "EmploymentContract", "Legacy fixed-term agreement — superseded by EmploymentContract."],
    ["Skill", null, "A certifiable skill."],
    ["ReportingLine", null, "A manager→report relationship record."],
    ["CompensationBand", null, "A salary band with min/max."],
    ["PerformanceReview", null, "A periodic performance assessment."],
  ],
  legal: [
    ["Contract", null, "A legally binding agreement."],
    ["Clause", null, "A single clause within a contract."],
    ["Party", null, "A legal party to an agreement."],
    ["Obligation", null, "A duty arising from a contract."],
    ["Jurisdiction", null, "A governing-law jurisdiction."],
    ["Matter", null, "A legal matter or case file."],
    ["Regulation", null, "A regulation tracked by Legal."],
    ["Precedent", null, "A precedent relevant to Acme's positions."],
  ],
  compliance: [
    ["Control", null, "A compliance control."],
    ["Policy", null, "An internal policy."],
    ["Regulation", null, "A regulatory framework (SOX, GDPR, ISO-27001…)."],
    ["Risk", null, "A registered risk."],
    ["AuditFinding", null, "A finding raised by an audit."],
    ["Evidence", null, "Evidence supporting a control's operation."],
    ["Attestation", null, "A signed attestation of control operation."],
    ["ControlMapping", null, "Crosswalk between a control and a framework clause."],
  ],
  finance: [
    ["Account", null, "A general-ledger account."],
    ["CostCenter", null, "A cost center for spend allocation."],
    ["Transaction", null, "A booked financial transaction."],
    ["Budget", null, "A budget for a cost center and fiscal period."],
    ["Invoice", null, "A vendor invoice."],
    ["Vendor", null, "A supplier of goods or services."],
    ["FiscalPeriod", null, "A fiscal period (quarter/year)."],
    ["GLMapping", null, "Mapping from source accounts to the GL."],
  ],
  logistics: [
    ["Shipment", null, "A physical shipment of goods."],
    ["Route", null, "A named logistics route."],
    ["Warehouse", null, "A warehouse facility."],
    ["Carrier", null, "A freight carrier."],
    ["InventoryItem", null, "A stocked item."],
    ["PurchaseOrder", null, "A purchase order issued to a vendor."],
    ["DeliveryWindow", null, "A promised delivery time window."],
    ["Incoterm", null, "An Incoterms 2020 rule (FOB, DAP…)."],
  ],
};

/* property inventory: [name, kind, domainLabel, rangeLabel|null, datatype|null, cardinality] */
type PropDef = [string, "object" | "datatype", string | null, string | null, string | null, string | null, string];
const PROP_DEFS: Record<string, PropDef[]> = {
  hr: [
    ["fullName", "datatype", "Person", null, "xsd:string", "1..1", "Legal full name."],
    ["email", "datatype", "Person", null, "xsd:string", "1..1", "Work email."],
    ["empId", "datatype", "Person", null, "xsd:string", "1..1", "Employee identifier."],
    ["hireDate", "datatype", "EmploymentContract", null, "xsd:date", "1..1", "Start date."],
    ["reportsTo", "object", "Person", "Person", null, "0..1", "Manager reporting line."],
    ["memberOf", "object", "Person", "OrgUnit", null, "1..1", "Org membership."],
    ["parentUnit", "object", "OrgUnit", "OrgUnit", null, "0..1", "Parent org unit."],
    ["hasSkill", "object", "Person", "Skill", null, "0..*", "Certified skills."],
    ["employedUnder", "object", "Person", "EmploymentContract", null, "0..1", "Employment terms."],
    ["signs", "object", "Person", null, null, "0..*", "Contract signature (range lgl:Contract — cross-module link)."],
    ["inBand", "object", "Person", "CompensationBand", null, "0..1", "Compensation band."],
    ["hasReview", "object", "Person", "PerformanceReview", null, "0..*", "Reviews received."],
  ],
  legal: [
    ["contractNumber", "datatype", "Contract", null, "xsd:string", "1..1", "Contract number."],
    ["effectiveDate", "datatype", "Contract", null, "xsd:date", "1..1", "Effective date."],
    ["contractValue", "datatype", "Contract", null, "xsd:decimal", "0..1", "Total value."],
    ["hasClause", "object", "Contract", "Clause", null, "1..*", "Clauses of the contract."],
    ["withParty", "object", "Contract", "Party", null, "1..*", "Counterparties (may reference fin:Vendor nodes — cross-module link)."],
    ["inJurisdiction", "object", "Contract", "Jurisdiction", null, "1..1", "Governing law."],
    ["hasObligation", "object", "Contract", "Obligation", null, "0..*", "Duties arising."],
    ["relatesToMatter", "object", "Contract", "Matter", null, "0..*", "Linked matters."],
  ],
  compliance: [
    ["controlId", "datatype", "Control", null, "xsd:string", "1..1", "Control identifier."],
    ["severity", "datatype", "AuditFinding", null, "xsd:string", "1..1", "Finding severity."],
    ["governs", "object", "Policy", null, null, "0..*", "Policy governs contract (range lgl:Contract — cross-module link)."],
    ["againstPolicy", "object", "AuditFinding", "Policy", null, "0..1", "Finding raised against a policy."],
    ["hasEvidence", "object", "Control", "Evidence", null, "0..*", "Evidence of operation."],
    ["monitors", "object", "Control", null, null, "0..*", "Control monitors transaction (range fin:Transaction — cross-module link)."],
    ["mitigates", "object", "Control", "Risk", null, "0..*", "Risk mitigation."],
    ["attestedBy", "object", "Control", "Attestation", null, "0..*", "Attestations."],
    ["mappedVia", "object", "Control", "ControlMapping", null, "0..*", "Framework crosswalk."],
    ["mapsToRegulation", "object", "ControlMapping", "Regulation", null, "1..1", "Target framework."],
  ],
  finance: [
    ["amount", "datatype", "Transaction", null, "xsd:decimal", "1..1", "Transaction amount."],
    ["currency", "datatype", "Transaction", null, "xsd:string", "1..1", "ISO currency."],
    ["txnDate", "datatype", "Transaction", null, "xsd:date", "1..1", "Booking date."],
    ["bookedTo", "object", "Transaction", "CostCenter", null, "1..1", "Cost-center allocation."],
    ["paidTo", "object", "Transaction", "Vendor", null, "0..1", "Vendor payment."],
    ["billedTo", "object", "Invoice", "Vendor", null, "1..1", "Invoice issuer."],
    ["budgetFor", "object", "Budget", "CostCenter", null, "1..1", "Budget allocation."],
    ["inPeriod", "object", "Transaction", "FiscalPeriod", null, "1..1", "Fiscal period."],
    ["mapsTo", "object", "GLMapping", "Account", null, "1..1", "GL target account."],
  ],
  logistics: [
    ["status", "datatype", "Shipment", null, "xsd:string", "1..1", "Shipment status."],
    ["eta", "datatype", "Shipment", null, "xsd:date", "0..1", "Estimated arrival."],
    ["trackingId", "datatype", "Shipment", null, "xsd:string", "1..1", "Tracking number."],
    ["onRoute", "object", "Shipment", "Route", null, "1..1", "Route taken."],
    ["shippedBy", "object", "Shipment", "Carrier", null, "1..1", "Carrier."],
    ["fromWarehouse", "object", "Shipment", "Warehouse", null, "1..1", "Origin warehouse."],
    ["fulfills", "object", "Shipment", "PurchaseOrder", null, "0..1", "Fulfilled PO."],
    ["poVendor", "object", "PurchaseOrder", null, null, "1..1", "PO vendor (range fin:Vendor — cross-module link)."],
    ["hasWindow", "object", "Shipment", "DeliveryWindow", null, "0..1", "Promised window."],
    ["underIncoterm", "object", "Shipment", "Incoterm", null, "1..1", "Incoterm."],
    ["stocks", "object", "Warehouse", "InventoryItem", null, "0..*", "Stocked items."],
  ],
};

/* ── seed body ───────────────────────────────────────────────── */

export { MODULES as DOMAIN_MODULES, CLASS_DEFS as DOMAIN_CLASS_DEFS, PROP_DEFS as DOMAIN_PROP_DEFS };

export type NodeSpec = {
  iri: string;
  moduleKey: string;
  classIri: string;
  label: string;
  props?: Record<string, unknown>;
  createdAt?: Date;
};
export type EdgeSpec = {
  from: string;
  to: string;
  predicate: string;
  moduleKey?: string | null;
};

export function buildDomainSeedData(workspaceId = 1) {
  const rng = mulberry32(20250914);
  const ri = (min: number, max: number) => Math.floor(rng() * (max - min + 1)) + min;
  const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)];
  const usedNames = new Set<string>();
  function personName(): string {
    for (let tries = 0; tries < 200; tries++) {
      const n = `${pick(FIRST)} ${pick(LAST)}`;
      if (!usedNames.has(n)) {
        usedNames.add(n);
        return n;
      }
    }
    return `${pick(FIRST)} ${pick(LAST)} Jr.`;
  }

  /* ── KG instances ──────────────────────────────────────────── */
  const nodeSpecs: NodeSpec[] = [];
  const edgeSpecs: EdgeSpec[] = [];
  const node = (s: NodeSpec) => nodeSpecs.push(s);
  const edge = (from: string, predicate: string, to: string, moduleKey?: string) =>
    edgeSpecs.push({ from, to, predicate, moduleKey: moduleKey ?? null });

  /* HR: org units */
  const UNITS: [string, string, string | null][] = [
    ["OU-00", "Acme Corp", null],
    ["OU-10", "Engineering", "OU-00"],
    ["OU-11", "Product", "OU-00"],
    ["OU-20", "Sales", "OU-00"],
    ["OU-30", "Finance Operations", "OU-00"],
    ["OU-40", "People & Culture", "OU-00"],
    ["OU-50", "Logistics Operations", "OU-00"],
    ["OU-90", "Special Projects", null],
    ["OU-91", "Innovation Lab", null],
  ];
  for (const [code, name, parent] of UNITS) {
    node({
      iri: `hr:OrgUnit/${code}`,
      moduleKey: "hr",
      classIri: "hr:OrgUnit",
      label: name,
      props: { deptCode: code, ...(code === "OU-00" ? { isRoot: true } : {}) },
      createdAt: daysAgo(28),
    });
    if (parent) edge(`hr:OrgUnit/${code}`, "hr:parentUnit", `hr:OrgUnit/${parent}`, "hr");
  }

  /* HR: skills, bands */
  const SKILLS = ["TypeScript", "SAP FI", "Contract Drafting", "SOC 2 Auditing", "SQL", "Route Optimization", "GDPR", "React", "Procurement", "Forecasting", "ISO 27001", "Freight Brokerage"];
  for (const s of SKILLS)
    node({ iri: `hr:Skill/${s.replace(/\s+/g, "-")}`, moduleKey: "hr", classIri: "hr:Skill", label: s, createdAt: daysAgo(25) });
  const BANDS = ["B1", "B2", "B3", "B4", "B5", "B6"];
  for (const b of BANDS)
    node({ iri: `hr:CompensationBand/${b}`, moduleKey: "hr", classIri: "hr:CompensationBand", label: `Band ${b}`, props: { min: 52000 + ri(0, 4) * 12000, max: 98000 + ri(0, 8) * 14000 }, createdAt: daysAgo(25) });

  /* HR: 340 persons — org tree with CEO on top */
  const HEADCOUNT = 340;
  const CEO = { id: "E-0001", name: "Marcus Webb" };
  usedNames.add(CEO.name);
  const people: { id: string; name: string; unit: string; manager: string | null; title: string; band: string }[] = [];
  people.push({ id: CEO.id, name: CEO.name, unit: "OU-00", manager: null, title: "Chief Executive Officer", band: "B6" });
  const VP_UNITS = ["OU-10", "OU-11", "OU-20", "OU-30", "OU-40", "OU-50"];
  const TITLES = ["Engineer", "Senior Engineer", "Account Executive", "Analyst", "Counsel", "Auditor", "Coordinator", "Specialist", "Manager", "Lead"];
  for (let i = 0; i < VP_UNITS.length; i++) {
    people.push({ id: `E-${String(2 + i).padStart(4, "0")}`, name: personName(), unit: VP_UNITS[i], manager: CEO.id, title: `VP ${UNITS.find((u) => u[0] === VP_UNITS[i])![1]}`, band: "B5" });
  }
  const ORPHAN_IDS = new Set(["E-0173", "E-0201", "E-0287", "E-0312"]);
  for (let i = 8; i <= HEADCOUNT; i++) {
    const id = `E-${String(i).padStart(4, "0")}`;
    const unit = i >= HEADCOUNT - 20 ? (i % 2 === 0 ? "OU-90" : "OU-91") : pick(VP_UNITS);
    const unitPool = people.filter((p) => p.unit === unit && p.id !== id);
    const vp = people.find((p) => p.unit === unit && p.manager === CEO.id);
    const manager = ORPHAN_IDS.has(id) ? null : (unitPool.length && rng() < 0.7 ? pick(unitPool) : vp)?.id ?? CEO.id;
    people.push({ id, name: personName(), unit, manager, title: pick(TITLES), band: pick(BANDS.slice(0, 4)) });
  }
  for (const p of people) {
    node({
      iri: `hr:Person/${p.id}`,
      moduleKey: "hr",
      classIri: "hr:Person",
      label: p.name,
      props: {
        empId: p.id,
        title: p.title,
        email: `${p.name.toLowerCase().replace(/[^a-z]+/g, ".")}@acme.example.com`,
        hireDate: iso(daysAgo(ri(30, 1500))),
        band: p.band,
        status: "active",
        ...(p.id === CEO.id ? { isCeo: true } : {}),
      },
      createdAt: daysAgo(ri(20, 27)),
    });
    if (p.manager) edge(`hr:Person/${p.id}`, "hr:reportsTo", `hr:Person/${p.manager}`, "hr");
    edge(`hr:Person/${p.id}`, "hr:memberOf", `hr:OrgUnit/${p.unit}`, "hr");
    edge(`hr:Person/${p.id}`, "hr:inBand", `hr:CompensationBand/${p.band}`, "hr");
    for (let k = 0; k < ri(1, 3); k++) edge(`hr:Person/${p.id}`, "hr:hasSkill", `hr:Skill/${pick(SKILLS).replace(/\s+/g, "-")}`, "hr");
  }

  /* HR: ~45 contractors */
  for (let i = 1; i <= 45; i++) {
    const id = `C-${String(i).padStart(4, "0")}`;
    const unit = pick(VP_UNITS);
    const vp = people.find((p) => p.unit === unit && p.manager === CEO.id)!;
    node({
      iri: `hr:Contractor/${id}`,
      moduleKey: "hr",
      classIri: "hr:Contractor",
      label: personName(),
      props: { contractorId: id, agency: pick(["Apex Staffing", "Veritas Talent", "Northstar Agency", "Meridian Works"]), contractRate: ri(55, 140), status: "active" },
      createdAt: daysAgo(ri(2, 6)),
    });
    edge(`hr:Contractor/${id}`, "hr:reportsTo", `hr:Person/${vp.id}`, "hr");
    edge(`hr:Contractor/${id}`, "hr:memberOf", `hr:OrgUnit/${unit}`, "hr");
  }

  /* HR: sample employment contracts + performance reviews */
  const sampled = new Set<string>();
  for (let i = 0; i < 90; i++) {
    const p = people[ri(1, HEADCOUNT - 1)];
    if (sampled.has(p.id)) continue;
    sampled.add(p.id);
    const ec = `hr:EmploymentContract/EC-${p.id}`;
    node({ iri: ec, moduleKey: "hr", classIri: "hr:EmploymentContract", label: `Employment — ${p.name}`, props: { startDate: iso(daysAgo(ri(100, 1200))), type: "indefinite" }, createdAt: daysAgo(24) });
    edge(`hr:Person/${p.id}`, "hr:employedUnder", ec, "hr");
    const pr = `hr:PerformanceReview/PR-${p.id}-2025H1`;
    node({ iri: pr, moduleKey: "hr", classIri: "hr:PerformanceReview", label: `2025 H1 review — ${p.name}`, props: { period: "2025-H1", rating: ri(2, 5) }, createdAt: daysAgo(90) });
    edge(`hr:Person/${p.id}`, "hr:hasReview", pr, "hr");
  }

  /* ── Legal ─────────────────────────────────────────────────── */
  const JURISDICTIONS = ["Delaware", "New York", "England & Wales", "Germany", "Singapore", "California", "Netherlands", "Ireland"];
  for (const j of JURISDICTIONS)
    node({ iri: `lgl:Jurisdiction/${j.replace(/[\s&]+/g, "-")}`, moduleKey: "legal", classIri: "lgl:Jurisdiction", label: j, createdAt: daysAgo(24) });
  const LGL_REGULATIONS = ["GDPR", "CCPA", "SOX", "HIPAA", "DORA"];
  for (const r of LGL_REGULATIONS)
    node({ iri: `lgl:Regulation/${r}`, moduleKey: "legal", classIri: "lgl:Regulation", label: r, createdAt: daysAgo(24) });
  for (let i = 1; i <= 22; i++)
    node({ iri: `lgl:Matter/M-${String(i).padStart(3, "0")}`, moduleKey: "legal", classIri: "lgl:Matter", label: `Matter M-${String(i).padStart(3, "0")}`, props: { opened: iso(daysAgo(ri(10, 300))), status: pick(["open", "closed"]) }, createdAt: daysAgo(20) });
  for (let i = 1; i <= 15; i++)
    node({ iri: `lgl:Precedent/P-${String(i).padStart(2, "0")}`, moduleKey: "legal", classIri: "lgl:Precedent", label: `Precedent ${pick(["Roe", "Peak", "Halcyon", "Meridian", "Vortex"])} v. ${pick(["State", "Global Inc", "Union", "Board"])} (${ri(1998, 2024)})`, createdAt: daysAgo(20) });
  for (let i = 1; i <= 60; i++)
    node({ iri: `lgl:Party/PTY-${String(i).padStart(3, "0")}`, moduleKey: "legal", classIri: "lgl:Party", label: `${pick(LAST)} ${pick(["Ltd.", "GmbH", "Inc.", "BV", "SAS"])}`, createdAt: daysAgo(22) });

  const CLAUSE_KINDS = ["Liability Cap", "Termination for Convenience", "Data Processing", "IP Assignment", "Governing Law", "Indemnification", "Confidentiality", "Force Majeure"];
  const BAD_VENDORS = new Set(["V-2291", "V-2410", "V-2555", "V-2618", "V-2734"]); // planted anomaly (a)
  const vendorIds: string[] = [];
  for (let i = 0; i < 48; i++) vendorIds.push(`V-${2200 + ri(0, 600)}`);
  const VENDORS = [...new Set([...BAD_VENDORS, ...vendorIds])].slice(0, 48);
  while (VENDORS.length < 48) VENDORS.push(`V-${2800 + VENDORS.length}`);
  const goodVendors = VENDORS.filter((v) => !BAD_VENDORS.has(v));
  const MEGA_VENDOR = goodVendors[0];

  const NUM_CONTRACTS = 95;
  for (let i = 1; i <= NUM_CONTRACTS; i++) {
    const num = `ACME-CTR-${String(i).padStart(4, "0")}`;
    const status = i <= 69 ? "active" : i <= 85 ? "expired" : "draft";
    const signer = people[ri(1, HEADCOUNT - 1)];
    const jur = pick(JURISDICTIONS);
    node({
      iri: `lgl:Contract/${num}`,
      moduleKey: "legal",
      classIri: "lgl:Contract",
      label: `Contract ${num}`,
      props: { number: num, status, value: ri(10, 900) * 1000, startDate: iso(daysAgo(ri(30, 700))), endDate: iso(daysAgo(ri(-365, -30))) },
      createdAt: daysAgo(ri(15, 24)),
    });
    edge(`hr:Person/${signer.id}`, "hr:signs", `lgl:Contract/${num}`, "hr");
    edge(`lgl:Contract/${num}`, "lgl:inJurisdiction", `lgl:Jurisdiction/${jur.replace(/[\s&]+/g, "-")}`, "legal");
    if (status === "active" && i <= goodVendors.length) {
      edge(`lgl:Contract/${num}`, "lgl:withParty", `fin:Vendor/${goodVendors[i - 1]}`, "legal");
    } else {
      edge(`lgl:Contract/${num}`, "lgl:withParty", `lgl:Party/PTY-${String(ri(1, 60)).padStart(3, "0")}`, "legal");
    }
    for (let c = 0; c < ri(2, 4); c++) {
      const cl = `lgl:Clause/${num}-CL${c + 1}`;
      node({ iri: cl, moduleKey: "legal", classIri: "lgl:Clause", label: `${pick(CLAUSE_KINDS)} (${num})`, props: { kind: pick(CLAUSE_KINDS) }, createdAt: daysAgo(20) });
      edge(`lgl:Contract/${num}`, "lgl:hasClause", cl, "legal");
    }
    if (rng() < 0.5) {
      const ob = `lgl:Obligation/${num}-OB1`;
      node({ iri: ob, moduleKey: "legal", classIri: "lgl:Obligation", label: `Obligation — ${pick(["deliver", "pay", "report", "maintain"])} (${num})`, createdAt: daysAgo(19) });
      edge(`lgl:Contract/${num}`, "lgl:hasObligation", ob, "legal");
    }
    if (rng() < 0.3)
      edge(`lgl:Contract/${num}`, "lgl:relatesToMatter", `lgl:Matter/M-${String(ri(1, 22)).padStart(3, "0")}`, "legal");
  }

  for (let k = 0; k < 5; k++) {
    const num = `ACME-CTR-${String(NUM_CONTRACTS + 1 + k).padStart(4, "0")}`;
    const signer = people[ri(1, HEADCOUNT - 1)];
    node({
      iri: `lgl:Contract/${num}`,
      moduleKey: "legal",
      classIri: "lgl:Contract",
      label: `Contract ${num}`,
      props: { number: num, status: "active", value: ri(40, 600) * 1000, startDate: iso(daysAgo(ri(200, 700))), endDate: iso(daysAgo(-ri(5, 25))) },
      createdAt: daysAgo(ri(15, 24)),
    });
    edge(`hr:Person/${signer.id}`, "hr:signs", `lgl:Contract/${num}`, "hr");
    edge(`lgl:Contract/${num}`, "lgl:inJurisdiction", `lgl:Jurisdiction/${pick(JURISDICTIONS).replace(/[\s&]+/g, "-")}`, "legal");
    edge(`lgl:Contract/${num}`, "lgl:withParty", `lgl:Party/PTY-${String(ri(1, 60)).padStart(3, "0")}`, "legal");
  }

  /* ── Compliance ────────────────────────────────────────────── */
  const CMP_REGS = ["SOX", "GDPR", "ISO27001"];
  for (const r of CMP_REGS)
    node({ iri: `cmp:Regulation/${r}`, moduleKey: "compliance", classIri: "cmp:Regulation", label: r, props: { framework: r }, createdAt: daysAgo(18) });
  const POLICIES: [string, string][] = [
    ["POL-01", "Code of Conduct"], ["POL-02", "Information Security Policy"], ["POL-03", "Vendor Onboarding Policy"],
    ["POL-04", "Expense Policy"], ["POL-05", "Access Management Policy"], ["POL-06", "Records Retention Policy"],
    ["POL-07", "Data Protection Policy"], ["POL-08", "Anti-Bribery Policy"], ["POL-09", "Business Continuity Policy"],
    ["POL-10", "Acceptable Use Policy"], ["POL-11", "Change Management Policy"], ["POL-12", "Incident Response Policy"],
  ];
  for (const [pid, name] of POLICIES)
    node({ iri: `cmp:Policy/${pid}`, moduleKey: "compliance", classIri: "cmp:Policy", label: name, props: { policyId: pid, version: `v${ri(1, 4)}.${ri(0, 9)}` }, createdAt: daysAgo(18) });

  edge("cmp:Policy/POL-07", "cmp:governs", "lgl:Contract/ACME-CTR-0042", "compliance");
  for (const pid of ["POL-03", "POL-04", "POL-08"]) {
    for (let k = 0; k < 4; k++) edge(`cmp:Policy/${pid}`, "cmp:governs", `lgl:Contract/ACME-CTR-${String(ri(5, 44)).padStart(4, "0")}`, "compliance");
  }

  const UNMITIGATED_HIGH_RISKS = new Set(["RISK-20", "RISK-21", "RISK-22"]);
  for (let i = 1; i <= 22; i++) {
    const rid = `RISK-${String(i).padStart(2, "0")}`;
    const high = UNMITIGATED_HIGH_RISKS.has(rid);
    node({
      iri: `cmp:Risk/${rid}`,
      moduleKey: "compliance",
      classIri: "cmp:Risk",
      label: `Risk ${pick(["vendor concentration", "data leakage", "fraud", "outage", "regulatory drift"])} #${i}`,
      props: { likelihood: high ? 5 : ri(1, 5), impact: high ? 5 : ri(1, 5) },
      createdAt: daysAgo(17),
    });
  }

  const STALE_NO_EVIDENCE = new Set(["CMP-131", "CMP-150"]); // planted anomaly (c1)
  const STALE_OLD_EVIDENCE = new Set(["CMP-118", "CMP-142"]); // planted anomaly (c2)
  const CONTROL_NAMES = ["Access recertification", "Change approval", "Vendor due diligence", "Backup verification", "Log review", "Segregation of duties", "Encryption at rest", "Incident drills", "Data deletion SLA", "Penetration testing"];
  const NUM_CONTROLS = 60;
  for (let i = 1; i <= NUM_CONTROLS; i++) {
    const cid = `CMP-${100 + i}`;
    node({
      iri: `cmp:Control/${cid}`,
      moduleKey: "compliance",
      classIri: "cmp:Control",
      label: `${cid} '${i === 18 ? "Access recertification" : pick(CONTROL_NAMES)}'`,
      props: { controlId: cid, framework: pick(CMP_REGS), owner: pick(people).name },
      createdAt: daysAgo(17),
    });
    const cm = `cmp:ControlMapping/${cid}-MAP`;
    node({ iri: cm, moduleKey: "compliance", classIri: "cmp:ControlMapping", label: `${cid} ↔ ${pick(CMP_REGS)}`, createdAt: daysAgo(16) });
    edge(`cmp:Control/${cid}`, "cmp:mappedVia", cm, "compliance");
    edge(cm, "cmp:mapsToRegulation", `cmp:Regulation/${pick(CMP_REGS)}`, "compliance");
    if (rng() < 0.5) edge(`cmp:Control/${cid}`, "cmp:mitigates", `cmp:Risk/RISK-${String(ri(1, 19)).padStart(2, "0")}`, "compliance");
    if (rng() < 0.35) {
      const att = `cmp:Attestation/ATT-${cid}`;
      node({ iri: att, moduleKey: "compliance", classIri: "cmp:Attestation", label: `Attestation ${cid} 2025-Q3`, props: { signedBy: pick(people).name, signedAt: iso(daysAgo(ri(5, 60))) }, createdAt: daysAgo(15) });
      edge(`cmp:Control/${cid}`, "cmp:attestedBy", att, "compliance");
    }
    if (STALE_NO_EVIDENCE.has(cid)) continue;
    const evCount = ri(1, 3);
    for (let e = 0; e < evCount; e++) {
      const ageDays = STALE_OLD_EVIDENCE.has(cid) ? 94 + e : ri(2, 80);
      const ev = `cmp:Evidence/${cid}-EV${e + 1}`;
      node({ iri: ev, moduleKey: "compliance", classIri: "cmp:Evidence", label: `Evidence ${cid}.${e + 1}`, props: { collectedAt: iso(daysAgo(ageDays)), kind: pick(["screenshot", "log extract", "signed PDF", "ticket export"]) }, createdAt: daysAgo(ageDays) });
      edge(`cmp:Control/${cid}`, "cmp:hasEvidence", ev, "compliance");
    }
  }

  for (let i = 1; i <= 35; i++) {
    const fid = `AF-2025-${String(i).padStart(3, "0")}`;
    const open = i <= 11 || i === 14;
    node({
      iri: `cmp:AuditFinding/${fid}`,
      moduleKey: "compliance",
      classIri: "cmp:AuditFinding",
      label: `${fid} — ${pick(["missing approval trail", "stale evidence", "policy exception", "access review gap", "documentation drift"])}`,
      props: { findingId: fid, status: open ? "open" : "closed", severity: pick(["low", "medium", "high"]), raisedAt: iso(daysAgo(ri(3, 120))) },
      createdAt: daysAgo(14),
    });
    if (fid === "AF-2025-014") edge(`cmp:AuditFinding/${fid}`, "cmp:againstPolicy", "cmp:Policy/POL-07", "compliance");
    else if (open && rng() < 0.5) {
      edge(`cmp:AuditFinding/${fid}`, "cmp:againstPolicy", `cmp:Policy/${pick(["POL-02", "POL-05", "POL-10"])}`, "compliance");
    } else if (!open && rng() < 0.5) {
      edge(`cmp:AuditFinding/${fid}`, "cmp:againstPolicy", `cmp:Policy/POL-${String(ri(1, 12)).padStart(2, "0")}`, "compliance");
    }
  }

  /* ── Finance ───────────────────────────────────────────────── */
  for (const v of VENDORS)
    node({
      iri: `fin:Vendor/${v}`,
      moduleKey: "finance",
      classIri: "fin:Vendor",
      label: `${pick(LAST)} ${pick(["Supply Co", "Logistics Ltd", "Consulting", "Industries", "Group"])} (${v})`,
      props: { vendorId: v, since: ri(2015, 2024), country: pick(["US", "DE", "NL", "SG", "IE"]) },
      createdAt: daysAgo(14),
    });

  const COST_CENTERS: [string, string][] = [
    ["CC-100", "Engineering"], ["CC-110", "Platform Infra"], ["CC-120", "Product"], ["CC-200", "Sales"],
    ["CC-210", "Marketing"], ["CC-300", "Finance"], ["CC-310", "Legal"], ["CC-320", "Compliance"],
    ["CC-400", "People Ops"], ["CC-500", "Logistics"], ["CC-510", "Warehousing"], ["CC-600", "Executive"],
  ];
  for (const [code, name] of COST_CENTERS)
    node({ iri: `fin:CostCenter/${code}`, moduleKey: "finance", classIri: "fin:CostCenter", label: `${name} (${code})`, props: { code, name }, createdAt: daysAgo(14) });
  for (const [code, name] of COST_CENTERS) {
    const b = `fin:Budget/BUD-2025-${code}`;
    node({ iri: b, moduleKey: "finance", classIri: "fin:Budget", label: `FY2025 budget — ${name}`, props: { amount: ri(3200, 5200) * 1000, fiscalYear: 2025 }, createdAt: daysAgo(13) });
    edge(b, "fin:budgetFor", `fin:CostCenter/${code}`, "finance");
  }
  for (let i = 1; i <= 10; i++)
    node({ iri: `fin:Account/GL-${4000 + i * 10}`, moduleKey: "finance", classIri: "fin:Account", label: `GL ${4000 + i * 10} ${pick(["Operating Expenses", "COGS", "Payroll", "Travel", "Software", "Freight"])}`, createdAt: daysAgo(13) });
  for (let i = 1; i <= 12; i++) {
    const g = `fin:GLMapping/GLM-${String(i).padStart(2, "0")}`;
    node({ iri: g, moduleKey: "finance", classIri: "fin:GLMapping", label: `GL mapping src-${1000 + i} → GL`, createdAt: daysAgo(13) });
    edge(g, "fin:mapsTo", `fin:Account/GL-${4000 + ri(1, 10) * 10}`, "finance");
  }
  const PERIODS = ["2025-Q1", "2025-Q2", "2025-Q3", "2025-Q4"];
  for (const per of PERIODS)
    node({ iri: `fin:FiscalPeriod/${per}`, moduleKey: "finance", classIri: "fin:FiscalPeriod", label: per, createdAt: daysAgo(13) });

  // 1500 transactions; TXN-000801..809 have NO cost-center edge (planted anomaly d)
  const NO_CC = new Set([801, 802, 803, 804, 805, 806, 807, 808, 809]);
  const NUM_TXNS = 1500;
  for (let i = 1; i <= NUM_TXNS; i++) {
    const tid = `TXN-${String(i).padStart(6, "0")}`;
    const vendor = rng() < 0.38 ? pick(VENDORS) : null;
    node({
      iri: `fin:Transaction/${tid}`,
      moduleKey: "finance",
      classIri: "fin:Transaction",
      label: tid,
      props: { txnId: tid, amount: ri(50, 48000) + ri(0, 99) / 100, currency: "USD", date: iso(daysAgo(ri(0, 120))), vendorRef: vendor },
      createdAt: daysAgo(ri(0, 12)),
    });
    if (!NO_CC.has(i)) edge(`fin:Transaction/${tid}`, "fin:bookedTo", `fin:CostCenter/${pick(COST_CENTERS)[0]}`, "finance");
    if (vendor) edge(`fin:Transaction/${tid}`, "fin:paidTo", `fin:Vendor/${vendor}`, "finance");
    edge(`fin:Transaction/${tid}`, "fin:inPeriod", `fin:FiscalPeriod/${pick(PERIODS)}`, "finance");
  }
  // guarantee each planted bad vendor has payments (anomaly a): 3-5 payment txns each
  let extraTxn = NUM_TXNS + 100;
  for (const bv of BAD_VENDORS) {
    for (let k = 0; k < ri(3, 5); k++) {
      const tid = `TXN-${String(extraTxn++).padStart(6, "0")}`;
      node({
        iri: `fin:Transaction/${tid}`,
        moduleKey: "finance",
        classIri: "fin:Transaction",
        label: tid,
        props: { txnId: tid, amount: ri(1200, 22000), currency: "USD", date: iso(daysAgo(ri(3, 60))), vendorRef: bv },
        createdAt: daysAgo(5),
      });
      edge(`fin:Transaction/${tid}`, "fin:bookedTo", `fin:CostCenter/CC-500`, "finance");
      edge(`fin:Transaction/${tid}`, "fin:paidTo", `fin:Vendor/${bv}`, "finance");
      edge(`fin:Transaction/${tid}`, "fin:inPeriod", `fin:FiscalPeriod/2025-Q3`, "finance");
    }
  }
  for (let k = 0; k < 50; k++) {
    const tid = `TXN-${String(extraTxn++).padStart(6, "0")}`;
    node({
      iri: `fin:Transaction/${tid}`,
      moduleKey: "finance",
      classIri: "fin:Transaction",
      label: tid,
      props: { txnId: tid, amount: ri(60000, 110000), currency: "USD", date: iso(daysAgo(ri(1, 90))), vendorRef: MEGA_VENDOR },
      createdAt: daysAgo(6),
    });
    edge(`fin:Transaction/${tid}`, "fin:bookedTo", `fin:CostCenter/${pick(COST_CENTERS)[0]}`, "finance");
    edge(`fin:Transaction/${tid}`, "fin:paidTo", `fin:Vendor/${MEGA_VENDOR}`, "finance");
    edge(`fin:Transaction/${tid}`, "fin:inPeriod", `fin:FiscalPeriod/2025-Q4`, "finance");
  }
  for (let i = 1; i <= 130; i++) {
    const inv = `fin:Invoice/INV-${String(i).padStart(4, "0")}`;
    const v = pick(goodVendors);
    node({ iri: inv, moduleKey: "finance", classIri: "fin:Invoice", label: `INV-${String(i).padStart(4, "0")}`, props: { amount: ri(500, 60000), issued: iso(daysAgo(ri(2, 90))), status: pick(["paid", "open", "overdue"]) }, createdAt: daysAgo(ri(1, 12)) });
    edge(inv, "fin:billedTo", `fin:Vendor/${v}`, "finance");
  }

  /* ── Logistics ─────────────────────────────────────────────── */
  const ROUTES = ["EU-Central", "EU-Nordic", "NA-East", "NA-West", "APAC-SG", "Transatlantic", "Iberia", "DACH-Feeder"];
  for (const r of ROUTES)
    node({ iri: `log:Route/${r}`, moduleKey: "logistics", classIri: "log:Route", label: r, props: { distanceKm: ri(300, 9000) }, createdAt: daysAgo(12) });
  const WAREHOUSES = ["WH-Rotterdam", "WH-Memphis", "WH-Singapore", "WH-Leipzig", "WH-Dublin"];
  for (const w of WAREHOUSES)
    node({ iri: `log:Warehouse/${w}`, moduleKey: "logistics", classIri: "log:Warehouse", label: w, props: { capacity: ri(5000, 40000) }, createdAt: daysAgo(12) });
  const CARRIERS = ["C-01", "C-02", "C-03", "C-04", "C-05", "C-06", "C-07", "C-08"];
  for (const c of CARRIERS)
    node({ iri: `log:Carrier/${c}`, moduleKey: "logistics", classIri: "log:Carrier", label: `${pick(["NordFreight", "BlueRoad", "TransGlobe", "SwiftHaul"])} (${c})`, createdAt: daysAgo(12) });
  const INCOTERMS = ["EXW", "FOB", "CIF", "DAP", "DDP", "FCA"];
  for (const t of INCOTERMS)
    node({ iri: `log:Incoterm/${t}`, moduleKey: "logistics", classIri: "log:Incoterm", label: t, createdAt: daysAgo(12) });
  for (let i = 1; i <= 10; i++)
    node({ iri: `log:DeliveryWindow/DW-${String(i).padStart(2, "0")}`, moduleKey: "logistics", classIri: "log:DeliveryWindow", label: `Window ${iso(daysAgo(-ri(1, 21)))} ${pick(["08-12", "12-16", "16-20"])}`, createdAt: daysAgo(11) });
  for (let i = 1; i <= 55; i++) {
    const it = `log:InventoryItem/SKU-${String(1000 + i)}`;
    node({ iri: it, moduleKey: "logistics", classIri: "log:InventoryItem", label: `SKU-${1000 + i} ${pick(["brackets", "sensors", "packaging", "cabling", "fasteners"])}`, props: { onHand: ri(0, 4000) }, createdAt: daysAgo(11) });
    edge(pick(WAREHOUSES.map((w) => `log:Warehouse/${w}`)), "log:stocks", it, "logistics");
  }
  const NUM_POS = 95;
  for (let i = 1; i <= NUM_POS; i++) {
    const po = `log:PurchaseOrder/PO-${String(i).padStart(4, "0")}`;
    node({ iri: po, moduleKey: "logistics", classIri: "log:PurchaseOrder", label: `PO-${String(i).padStart(4, "0")}`, props: { amount: ri(800, 90000), issued: iso(daysAgo(ri(2, 100))) }, createdAt: daysAgo(10) });
    edge(po, "log:poVendor", `fin:Vendor/${pick(goodVendors)}`, "logistics");
  }
  for (let i = 1; i <= 75; i++) {
    const sid = `SHP-${String(i).padStart(3, "0")}`;
    const status = i <= 10 ? "delayed" : pick(["delivered", "delivered", "in_transit"]);
    const s = `log:Shipment/${sid}`;
    node({
      iri: s,
      moduleKey: "logistics",
      classIri: "log:Shipment",
      label: sid,
      props: { shipmentId: sid, status, eta: iso(daysAgo(-ri(1, 14))), trackingId: `TRK${ri(10 ** 8, 10 ** 9 - 1)}`, origin: pick(WAREHOUSES), dest: pick(["Berlin", "Austin", "Singapore", "Rotterdam", "Dublin"]) },
      createdAt: daysAgo(ri(1, 9)),
    });
    edge(s, "log:onRoute", `log:Route/${pick(ROUTES)}`, "logistics");
    edge(s, "log:shippedBy", `log:Carrier/${rng() < 0.66 ? "C-08" : pick(CARRIERS)}`, "logistics");
    edge(s, "log:fromWarehouse", `log:Warehouse/${pick(WAREHOUSES)}`, "logistics");
    edge(s, "log:underIncoterm", `log:Incoterm/${pick(INCOTERMS)}`, "logistics");
    if (rng() < 0.7) edge(s, "log:fulfills", `log:PurchaseOrder/PO-${String(ri(1, NUM_POS)).padStart(4, "0")}`, "logistics");
    if (rng() < 0.5) edge(s, "log:hasWindow", `log:DeliveryWindow/DW-${String(ri(1, 10)).padStart(2, "0")}`, "logistics");
  }
  // cross-module link: a handful of controls monitor transactions
  for (let i = 0; i < 20; i++)
    edge(`cmp:Control/CMP-${100 + ri(1, NUM_CONTROLS)}`, "cmp:monitors", `fin:Transaction/TXN-${String(ri(1, NUM_TXNS)).padStart(6, "0")}`, "compliance");

  // Keep PRNG stream aligned with the full platform seed
  for (let i = 0; i < 12; i++) ri(100, 900);

  /* ── hash-chained audit log specs ──────────────────────────── */
  const auditRows: {
    id: number;
    workspaceId: number;
    actorLabel: string;
    action: string;
    entityType: string;
    entityId: string | null;
    payloadJson: Record<string, unknown>;
    hash: string;
    prevHash: string | null;
    createdAt: Date;
  }[] = [];
  let prevHash: string | null = null;
  let auditId = 1;
  const addAudit = (
    actor: string,
    action: string,
    entityType: string,
    entityId: string | number | null,
    payload: unknown,
    atDate: Date,
  ) => {
    const canonical = canonicalPayload(actor, action, entityType, entityId, payload);
    const hash = createHash("sha256").update((prevHash ?? "") + canonical).digest("hex");
    auditRows.push({
      id: auditId++,
      workspaceId,
      actorLabel: actor,
      action,
      entityType,
      entityId: entityId != null ? String(entityId) : null,
      payloadJson: { actor, action, entityType, entityId: entityId ?? null, payload },
      hash,
      prevHash,
      createdAt: atDate,
    });
    prevHash = hash;
  };

  let t = 30;
  const at = () => {
    t -= 0.5;
    return new Date(NOW - Math.max(t, 0) * DAY);
  };
  addAudit("D. Chen", "Created workspace 'Acme Corp — Production'", "workspace", workspaceId, { plan: "enterprise" }, at());
  for (const m of MODULES)
    addAudit("D. Chen", `Activated module ${m.name} v${m.version}`, "ontology_module", m.key, { version: m.version }, at());
  addAudit("Amara Okafor", "Published hr v2.2 — CompensationBand + PerformanceReview", "ontology_version", "hr@2.2", { moduleKey: "hr", version: "2.2" }, at());
  addAudit("R. Alvarez", "Reviewed module coverage report", "ontology_module", "hr", { note: "coverage 96%" }, at());
  addAudit("Amara Okafor", "Opened draft: extend HR with Contractor", "ontology_module", "hr", { draft: true }, at());
  addAudit("Amara Okafor", "Published hr v2.3 — added class hr:Contractor", "ontology_class", "hr:Contractor", { moduleKey: "hr", version: "2.3", parent: "hr:Person" }, at());
  addAudit("system", "Reasoner inferred 34 subclass relations (consistent: true)", "reasoner_run", "hr", { inferences: 34 }, at());
  addAudit("insight-engine", "Insight scan — 3 domain rules fired", "insight_scan", null, { fired: ["vendor-payment-without-contract", "control-without-evidence-90d", "transaction-without-cost-center"] }, at());
  addAudit("insight-engine", "Raised risk finding: 5 vendors with payments but no active contract", "insight", "fin:Vendor/V-2291", { ruleId: "vendor-payment-without-contract" }, at());
  addAudit("insight-engine", "Raised warn finding: CMP-118 no evidence in 94 days", "insight", "cmp:Control/CMP-118", { ruleId: "control-without-evidence-90d" }, at());
  addAudit("S. Park", "Exported module legal v1.8 as Turtle", "ontology_module", "legal", { format: "turtle" }, at());
  addAudit("Amara Okafor", "Validated module hr v2.3 — 0 violations, 2 warnings", "ontology_module", "hr", { violations: 0, warnings: 2 }, at());
  addAudit("S. Park", "Viewed insight evidence trace", "insight", "fin:Vendor/V-2410", {}, at());
  addAudit("Amara Okafor", "Ran reasoner on hr (consistent)", "reasoner_run", "hr", {}, at());
  addAudit("system", "Graph snapshot v48 captured", "graph_snapshot", "v48", {}, at());
  addAudit("S. Park", "Searched graph: 'log:Carrier/C-08'", "graph_search", null, {}, at());
  addAudit("Amara Okafor", "Compared versions hr v2.2 → v2.3", "ontology_version", "hr@2.3", {}, at());
  addAudit("system", "Snapshot diff v47 → v48: +40 nodes, +80 edges", "graph_snapshot", "v48", {}, at());

  return { nodeSpecs, edgeSpecs, headcount: HEADCOUNT, auditRows };
}

async function main() {
  const db = getDb();
  console.log("Wiping Ontos demo tables…");
  await db.delete(auditLog);
  await db.delete(graphSnapshots);
  await db.delete(insights);
  await db.delete(twinStateLog);
  await db.delete(kgEdges);
  await db.delete(kgNodes);
  await db.delete(ontologyVersions);
  await db.delete(ontologyProperties);
  await db.delete(ontologyClasses);
  await db.delete(ontologyModules);
  await db.delete(workspaces);

  /* workspace */
  const [{ id: workspaceId }] = await db
    .insert(workspaces)
    .values({ name: "Acme Corp — Production", slug: "acme-corp-production", plan: "enterprise" })
    .$returningId();
  console.log("workspace id", workspaceId);

  /* modules */
  const moduleIdByKey = new Map<string, number>();
  for (const m of MODULES) {
    const [{ id }] = await db
      .insert(ontologyModules)
      .values({
        workspaceId,
        key: m.key,
        name: m.name,
        prefix: m.prefix,
        color: m.color,
        version: m.version,
        status: "active",
        description: m.description,
        documentation: m.documentation,
        createdAt: daysAgo(28),
      })
      .$returningId();
    moduleIdByKey.set(m.key, id);
  }

  /* classes (two passes: insert, then wire parents) */
  const classIdByIri = new Map<string, number>();
  for (const m of MODULES) {
    const mid = moduleIdByKey.get(m.key)!;
    for (const [label, , def] of CLASS_DEFS[m.key]) {
      const iri = `${m.prefix}:${label}`;
      const [{ id }] = await db
        .insert(ontologyClasses)
        .values({
          moduleId: mid,
          iri,
          label,
          definition: def,
          isCustom: m.key === "hr" && label === "Contractor",
          deprecated: m.key === "hr" && label === "TempAgreement",
          shaclJson: SEED_SHACL[iri] ?? null,
          createdAt: daysAgo(label === "Contractor" ? 6 : 28),
        })
        .$returningId();
      classIdByIri.set(iri, id);
    }
  }
  for (const m of MODULES) {
    for (const [label, parent] of CLASS_DEFS[m.key]) {
      if (!parent) continue;
      const iri = `${m.prefix}:${label}`;
      await db
        .update(ontologyClasses)
        .set({ parentId: classIdByIri.get(`${m.prefix}:${parent}`)! })
        .where(eq(ontologyClasses.id, classIdByIri.get(iri)!));
    }
  }

  /* properties */
  for (const m of MODULES) {
    const mid = moduleIdByKey.get(m.key)!;
    for (const [name, kind, domain, range, datatype, card, def] of PROP_DEFS[m.key]) {
      await db.insert(ontologyProperties).values({
        moduleId: mid,
        iri: `${m.prefix}:${name}`,
        label: name,
        kind,
        domainClassId: domain ? (classIdByIri.get(`${m.prefix}:${domain}`) ?? null) : null,
        rangeClassId:
          kind === "object" && range ? (classIdByIri.get(`${m.prefix}:${range}`) ?? null) : null,
        rangeDatatype: kind === "datatype" ? datatype : null,
        cardinality: card,
        definition: def,
        createdAt: daysAgo(28),
      });
    }
  }

  /* version histories (oldest → newest) */
  const VERSIONS: Record<string, [string, string, unknown, number][]> = {
    hr: [
      ["1.0", "Initial HR module: Person, Role, OrgUnit, EmploymentContract, Skill.", { added: { classes: ["hr:Person", "hr:Role", "hr:OrgUnit", "hr:EmploymentContract", "hr:Skill"], properties: ["hr:fullName", "hr:email", "hr:reportsTo", "hr:memberOf"] }, removed: { classes: [], properties: [] }, changed: [] }, 27],
      ["2.2", "Added CompensationBand, PerformanceReview; ReportingLine reified; deprecated hr:TempAgreement.", { added: { classes: ["hr:CompensationBand", "hr:PerformanceReview", "hr:ReportingLine"], properties: ["hr:inBand", "hr:hasReview"] }, removed: { classes: [], properties: [] }, changed: [{ iri: "hr:TempAgreement", note: "deprecated" }] }, 20],
      ["2.3", "Added custom class hr:Contractor (subclass of hr:Person) with contractRate/agency properties; hr:hasSkill cardinality relaxed 1..* → 0..*.", { added: { classes: ["hr:Contractor"], properties: ["hr:contractRate", "hr:agency"] }, removed: { classes: [], properties: [] }, changed: [{ iri: "hr:hasSkill", note: "cardinality 1..* → 0..*" }] }, 6],
    ],
    legal: [
      ["1.5", "Initial Legal module.", { added: { classes: ["lgl:Contract", "lgl:Clause", "lgl:Party", "lgl:Obligation"], properties: ["lgl:hasClause", "lgl:withParty"] }, removed: { classes: [], properties: [] }, changed: [] }, 26],
      ["1.8", "Added Jurisdiction, Matter, Regulation, Precedent; lgl:inJurisdiction mandatory.", { added: { classes: ["lgl:Jurisdiction", "lgl:Matter", "lgl:Regulation", "lgl:Precedent"], properties: ["lgl:inJurisdiction", "lgl:relatesToMatter"] }, removed: { classes: [], properties: [] }, changed: [] }, 12],
    ],
    compliance: [
      ["3.0", "SOX/GDPR/ISO-27001 crosswalks via ControlMapping.", { added: { classes: ["cmp:ControlMapping"], properties: ["cmp:mappedVia", "cmp:mapsToRegulation"] }, removed: { classes: [], properties: [] }, changed: [] }, 18],
      ["3.1", "Evidence freshness rule (90 days) encoded as SHACL Warning.", { added: { classes: [], properties: [] }, removed: { classes: [], properties: [] }, changed: [{ iri: "cmp:ControlShape", note: "evidence freshness constraint added" }] }, 9],
    ],
    finance: [
      ["1.9", "Initial Finance module.", { added: { classes: ["fin:Account", "fin:CostCenter", "fin:Transaction", "fin:Vendor"], properties: ["fin:bookedTo", "fin:paidTo"] }, removed: { classes: [], properties: [] }, changed: [] }, 24],
      ["2.0", "Added Budget, Invoice, FiscalPeriod, GLMapping.", { added: { classes: ["fin:Budget", "fin:Invoice", "fin:FiscalPeriod", "fin:GLMapping"], properties: ["fin:budgetFor", "fin:inPeriod", "fin:mapsTo"] }, removed: { classes: [], properties: [] }, changed: [] }, 10],
    ],
    logistics: [
      ["1.4", "Initial Logistics module.", { added: { classes: ["log:Shipment", "log:Route", "log:Warehouse", "log:Carrier"], properties: ["log:onRoute", "log:shippedBy"] }, removed: { classes: [], properties: [] }, changed: [] }, 22],
      ["1.5", "Added InventoryItem, PurchaseOrder, DeliveryWindow, Incoterm.", { added: { classes: ["log:InventoryItem", "log:PurchaseOrder", "log:DeliveryWindow", "log:Incoterm"], properties: ["log:fulfills", "log:hasWindow", "log:underIncoterm"] }, removed: { classes: [], properties: [] }, changed: [] }, 8],
    ],
  };
  for (const m of MODULES) {
    const mid = moduleIdByKey.get(m.key)!;
    for (const [v, changelog, diff, daysBefore] of VERSIONS[m.key]) {
      await db.insert(ontologyVersions).values({
        moduleId: mid,
        version: v,
        changelog,
        diffJson: diff,
        publishedAt: daysAgo(daysBefore),
      });
    }
  }
  console.log("ontology seeded");

  const { nodeSpecs, edgeSpecs, headcount: HEADCOUNT, auditRows } = buildDomainSeedData(workspaceId);
  console.log("all instances planned:", nodeSpecs.length, "nodes,", edgeSpecs.length, "edges");

  /* ── materialize KG ────────────────────────────────────────── */
  const CHUNK = 150;
  for (let i = 0; i < nodeSpecs.length; i += CHUNK) {
    await db.insert(kgNodes).values(
      nodeSpecs.slice(i, i + CHUNK).map((n) => ({
        workspaceId,
        moduleKey: n.moduleKey,
        classIri: n.classIri,
        iri: n.iri,
        label: n.label,
        propsJson: n.props ?? {},
        createdAt: n.createdAt ?? daysAgo(10),
      })),
    );
  }
  const idRows = await db.select({ id: kgNodes.id, iri: kgNodes.iri }).from(kgNodes).where(eq(kgNodes.workspaceId, workspaceId));
  const idByIri = new Map(idRows.map((r) => [r.iri, r.id]));
  const edgeRows: (typeof kgEdges.$inferInsert)[] = [];
  for (const e of edgeSpecs) {
    const fromId = idByIri.get(e.from);
    const toId = idByIri.get(e.to);
    if (!fromId || !toId) continue;
    edgeRows.push({
      workspaceId,
      fromNodeId: fromId,
      toNodeId: toId,
      predicateIri: e.predicate,
      moduleKey: e.moduleKey,
      createdAt: daysAgo(5),
    });
  }
  for (let i = 0; i < edgeRows.length; i += CHUNK) {
    await db.insert(kgEdges).values(edgeRows.slice(i, i + CHUNK));
  }

  /* ── insight engine: run the shown deterministic rules ─────── */
  const allNodes = await db.select().from(kgNodes).where(eq(kgNodes.workspaceId, workspaceId));
  const allEdges = await db.select().from(kgEdges).where(eq(kgEdges.workspaceId, workspaceId));
  const { results: fired } = await reconcileInsights(workspaceId);
  console.log("rules fired:", fired.map((f) => f.ruleId).join(", "));
  const [topRisk] = await db
    .select()
    .from(insights)
    .where(and(eq(insights.workspaceId, workspaceId), eq(insights.type, "anomaly"), eq(insights.severity, "risk")))
    .orderBy(insights.id)
    .limit(1);
  const txCount = allNodes.filter((n) => n.classIri === "fin:Transaction").length;
  await db.insert(insights).values({
    workspaceId,
    type: "narrative",
    severity: "info",
    ruleId: "weekly-summary",
    title: "What changed this week — Acme Corp",
    summary:
      `The living graph holds ${allNodes.length.toLocaleString()} instances and ${allEdges.length.toLocaleString()} edges across 5 domain modules. ` +
      `Finance recorded ${txCount} transactions across ${HEADCOUNT} personnel records. ` +
      `The deterministic insight engine raised ${fired.length} findings, including ${topRisk?.title ?? "risk-level anomalies"} — all traceable to graph evidence.`,
    evidenceJson: { nodeIds: [], edgeIds: [], missingEdges: [] },
    status: "open",
    createdAt: daysAgo(0, 6),
  });

  /* ── graph snapshots ───────────────────────────────────────── */
  const byModule: Record<string, number> = {};
  for (const n of allNodes) byModule[n.moduleKey] = (byModule[n.moduleKey] ?? 0) + 1;
  const OLD_SNAPS: [string, number, number, number][] = [
    ["v44", 6, allNodes.length - 260, allEdges.length - 480],
    ["v45", 5, allNodes.length - 190, allEdges.length - 350],
    ["v46", 3, allNodes.length - 120, allEdges.length - 210],
    ["v47", 2, allNodes.length - 40, allEdges.length - 80],
  ];
  for (const [label, daysBefore, nn, ne] of OLD_SNAPS)
    await db.insert(graphSnapshots).values({
      workspaceId,
      label,
      statsJson: { nodes: Math.max(nn, 0), edges: Math.max(ne, 0), byModule },
      createdAt: daysAgo(daysBefore),
    });
  await db.insert(graphSnapshots).values({
    workspaceId,
    label: "v48",
    statsJson: { nodes: allNodes.length, edges: allEdges.length, byModule },
  });

  /* ── hash-chained audit log ────────────────────────────────── */
  for (const row of auditRows) {
    await db.insert(auditLog).values({
      workspaceId: row.workspaceId,
      actorLabel: row.actorLabel,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      payloadJson: row.payloadJson,
      hash: row.hash,
      prevHash: row.prevHash,
      createdAt: row.createdAt,
    });
  }

  await recordGraphReplaced(workspaceId);
  console.log("SEED COMPLETE", {
    nodes: allNodes.length,
    edges: allEdges.length,
    insights: fired.length,
  });
  process.exit(0);
}

export function canonicalPayload(actor: string, action: string, entityType: string, entityId: string | number | null, payload: unknown): string {
  const canon = (v: unknown): string => {
    if (v === null || typeof v !== "object") return JSON.stringify(v);
    if (Array.isArray(v)) return `[${v.map(canon).join(",")}]`;
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${canon(o[k])}`).join(",")}}`;
  };
  return canon({ actor, action, entityType, entityId: entityId ?? null, payload: payload ?? null });
}

const isMain = process.argv[1] && /(?:^|[\\/])seed\.(?:ts|js)$/.test(process.argv[1]);
if (isMain) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
