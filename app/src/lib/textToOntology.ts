import type { ModuleKey } from '@/lib/modules';

export const MAX_INPUT_CHARS = 12_000;
export const MAX_SENTENCES = 80;
export const SANDBOX_NAMESPACE = 'https://ontos.example/sandbox/';

export type ExtractionStatus = 'ok' | 'empty' | 'too_large' | 'too_many_sentences';

export interface SourceSentence {
  id: string;
  text: string;
  extractions: string[];
}

export interface ExtractedClass {
  iri: string;
  localName: string;
  label: string;
  parentIri: string | null;
  moduleKey: ModuleKey;
  sourceSentenceIds: string[];
}

export interface ExtractedProperty {
  iri: string;
  localName: string;
  label: string;
  kind: 'object' | 'datatype';
  domainIri: string | null;
  rangeIri: string | null;
  datatype: string | null;
  sourceSentenceIds: string[];
}

export interface InstanceAttribute {
  propertyIri: string;
  propertyLabel: string;
  value: string;
  numericValue: number | null;
  unit: string | null;
  datatype: string;
  sourceSentenceId: string;
}

export interface ExtractedInstance {
  iri: string;
  slug: string;
  label: string;
  classIri: string;
  classLabel: string;
  moduleKey: ModuleKey;
  attributes: InstanceAttribute[];
  sourceSentenceIds: string[];
}

export interface ExtractedRelation {
  id: string;
  subjectIri: string;
  subjectLabel: string;
  subjectKind: 'class' | 'instance';
  predicateIri: string;
  predicateLabel: string;
  objectIri: string;
  objectLabel: string;
  objectKind: 'class' | 'instance';
  sourceSentenceId: string;
}

export type ShaclConstraintKind =
  | 'minCount'
  | 'maxCount'
  | 'range'
  | 'minInclusive'
  | 'maxInclusive'
  | 'in'
  | 'pattern';

export interface ExtractedShaclRule {
  id: string;
  shapeIri: string;
  targetClassIri: string;
  targetClassLabel: string;
  propertyIri: string;
  propertyLabel: string;
  kind: ShaclConstraintKind;
  minCount?: number;
  maxCount?: number;
  minInclusive?: number;
  maxInclusive?: number;
  unit?: string | null;
  inValues?: string[];
  pattern?: string;
  datatype?: string;
  message: string;
  sourceSentenceId: string;
}

export interface SandboxShaclFinding {
  id: string;
  status: 'pass' | 'violation';
  ruleId: string;
  shapeIri: string;
  targetClassIri: string;
  focusNodeIri: string;
  focusNodeLabel: string;
  propertyIri: string;
  constraintKind: ShaclConstraintKind;
  observedValue: string | null;
  message: string;
  remediation: string;
  ruleSentenceId: string;
  instanceSentenceId: string;
}

export interface SandboxGraphNode {
  id: string;
  label: string;
  kind: 'class' | 'instance';
  module: ModuleKey;
  glyph: string;
  size: number;
  iri: string;
  parentOrType: string | null;
  sourceSentenceIds: string[];
}

export interface SandboxGraphEdge {
  id: string;
  source: string;
  target: string;
  label: string;
  kind: 'subclass' | 'type' | 'relation';
}

export interface SandboxExtractionResult {
  status: ExtractionStatus;
  error: string | null;
  sentences: SourceSentence[];
  classes: ExtractedClass[];
  properties: ExtractedProperty[];
  instances: ExtractedInstance[];
  relations: ExtractedRelation[];
  shaclRules: ExtractedShaclRule[];
  shaclFindings: SandboxShaclFinding[];
  turtle: string;
  graph: {
    nodes: SandboxGraphNode[];
    edges: SandboxGraphEdge[];
  };
  stats: {
    sentenceCount: number;
    classCount: number;
    propertyCount: number;
    instanceCount: number;
    relationCount: number;
    shaclRuleCount: number;
    shaclViolationCount: number;
    shaclPassCount: number;
    tripleCount: number;
  };
}

export interface SandboxPreset {
  id: string;
  title: string;
  domain: string;
  summary: string;
  text: string;
}

export const SANDBOX_PRESETS: readonly SandboxPreset[] = [
  {
    id: 'cold-chain',
    title: 'Cold-Chain Digital Twin',
    domain: 'Logistics & Twins',
    summary: 'Warehouse hierarchy, temperature range rule, and a live 7.8 C excursion caught by SHACL.',
    text: [
      'Every ColdChainZone is a type of StorageZone.',
      'Every StorageZone is a type of FacilityAsset.',
      'Every ColdChainZone must maintain a temperature between 2 and 6 C.',
      'Every ColdChainZone must have at least one TelemetrySensor.',
      'Warehouse WH-Dublin contains ColdChainZone Zone-B4.',
      'Warehouse WH-Rotterdam contains ColdChainZone Zone-R2.',
      'TelemetrySensor TEMP-101 monitors ColdChainZone Zone-B4.',
      'TelemetrySensor TEMP-204 monitors ColdChainZone Zone-R2.',
      'ColdChainZone Zone-B4 has temperature 7.8 C.',
      'ColdChainZone Zone-R2 has temperature 4.1 C.',
    ].join('\n'),
  },
  {
    id: 'procurement',
    title: 'Procurement & Vendor Controls',
    domain: 'Finance & Legal',
    summary: 'Vendor-contract-invoice model with required contract coverage and a missing-contract violation.',
    text: [
      'Every MasterServiceAgreement is a type of Contract.',
      'Every Invoice must reference a Contract.',
      'Every Vendor status must be one of Active, Suspended, Offboarded.',
      'Every Vendor must have a valid email.',
      'Vendor Northwind Supply has status Active.',
      'Vendor Northwind Supply has email billing@northwind.example.com.',
      'Vendor Solis Freight has status PendingReview.',
      'Contract CTR-402 governs Vendor Northwind Supply.',
      'Invoice INV-704 references Contract CTR-402.',
      'Invoice INV-704 pays Vendor Northwind Supply.',
      'Invoice INV-704 has amount $42,500.',
      'Invoice INV-819 pays Vendor Solis Freight.',
      'Invoice INV-819 has amount $18,900.',
    ].join('\n'),
  },
  {
    id: 'biorepository',
    title: 'Lab Sample Chain of Custody',
    domain: 'Compliance & Operations',
    summary: 'Ultra-low freezer limits, required custodian attribution, and automated compliance verification.',
    text: [
      'Every CryoFreezer is a type of StorageUnit.',
      'Every BiologicalSample must have at least one Custodian.',
      'Every CryoFreezer must maintain a temperature between -85 and -70 C.',
      'CryoFreezer FRZ-02 stores BiologicalSample SMP-301.',
      'CryoFreezer FRZ-02 stores BiologicalSample SMP-309.',
      'Custodian Dr-Lina-Park owns BiologicalSample SMP-301.',
      'CryoFreezer FRZ-02 has temperature -79.4 C.',
      'BiologicalSample SMP-301 has collectedDate 2026-10-12.',
      'BiologicalSample SMP-309 has collectedDate 2026-10-14.',
    ].join('\n'),
  },
  {
    id: 'cloud-governance',
    title: 'Service Ownership & Backup Policy',
    domain: 'Platform Governance',
    summary: 'Production services, databases, uptime targets, and mandatory backup ownership.',
    text: [
      'Every PaymentService is a type of ProductionService.',
      'Every ProductionService must have at least one OwnerTeam.',
      'Every Database must reference a BackupPolicy.',
      'Every ProductionService must maintain availability at least 99.9 %.',
      'OwnerTeam CoreLedger owns PaymentService LedgerAPI.',
      'PaymentService LedgerAPI depends on Database LedgerDB.',
      'BackupPolicy Policy-Daily-30d protects Database LedgerDB.',
      'Database LedgerDB references BackupPolicy Policy-Daily-30d.',
      'PaymentService LedgerAPI has availability 99.95 %.',
      'Database AnalyticsDB has tier Standard.',
    ].join('\n'),
  },
] as const;

/* ------------------------------------------------------------------ *
 * Clean-room linguistic normalization and slug helpers
 * ------------------------------------------------------------------ */

const DETERMINER_RE = /^(?:every|each|any|all|the|an|a)\s+/i;

const IRREGULAR_SINGULARS: Record<string, string> = {
  facilities: 'Facility',
  policies: 'Policy',
  companies: 'Company',
  entities: 'Entity',
  inventories: 'Inventory',
  deliveries: 'Delivery',
  categories: 'Category',
  dependencies: 'Dependency',
  properties: 'Property',
  statuses: 'Status',
  processes: 'Process',
  addresses: 'Address',
  boxes: 'Box',
  batches: 'Batch',
  people: 'Person',
};

function singularizeWord(word: string): string {
  const lower = word.toLowerCase();
  if (IRREGULAR_SINGULARS[lower]) {
    return IRREGULAR_SINGULARS[lower];
  }
  if (word.length > 4 && /ies$/i.test(word)) {
    return `${word.slice(0, -3)}y`;
  }
  if (word.length > 4 && /(?:ches|shes|xes|zes)$/i.test(word)) {
    return word.slice(0, -2);
  }
  if (word.length > 3 && /s$/i.test(word) && !/(?:ss|us|is|as|os)$/i.test(word)) {
    return word.slice(0, -1);
  }
  return word;
}

function cleanPhrase(raw: string): string {
  return raw
    .replace(/^[\s"'`([•*]+/, '')
    .replace(/[\s"'`\],;:!?]+$/, '')
    .replace(/\.$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripDeterminer(raw: string): string {
  return cleanPhrase(raw).replace(DETERMINER_RE, '').trim();
}

function splitTokens(raw: string): string[] {
  const spaced = raw
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .trim();
  return spaced ? spaced.split(/\s+/).filter(Boolean) : [];
}

export function toPascalCase(raw: string): string {
  const tokens = splitTokens(stripDeterminer(raw));
  if (tokens.length === 0) return 'Concept';
  const normalized = tokens.map((tok, idx) => {
    const word = idx === tokens.length - 1 ? singularizeWord(tok) : tok;
    if (/^[A-Z0-9]{2,5}$/.test(word)) return word;
    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
  });
  const joined = normalized.join('');
  return /^[0-9]/.test(joined) ? `C${joined}` : joined;
}

export function toCamelCase(raw: string): string {
  const tokens = splitTokens(stripDeterminer(raw));
  if (tokens.length === 0) return 'relatesTo';
  const joined = tokens
    .map((tok, idx) => {
      const lower = tok.toLowerCase();
      return idx === 0 ? lower : lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join('');
  return /^[0-9]/.test(joined) ? `p${joined}` : joined;
}

export function toInstanceSlug(raw: string): string {
  const cleaned = cleanPhrase(raw)
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  if (!cleaned) return 'Item';
  return /^[0-9]/.test(cleaned) ? `N-${cleaned}` : cleaned;
}

function humanizePascal(name: string): string {
  return name.replace(/([a-z0-9])([A-Z])/g, '$1 $2');
}

function escapeTurtleString(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
    .replace(/\t/g, '\\t');
}

function inferModuleKey(text: string): ModuleKey {
  const lower = text.toLowerCase();
  if (/(?:sensor|twin|telemetry|freezer|coldchain|temperature|zone|thermostat|asset|actuator)/.test(lower)) {
    return 'twin';
  }
  if (/(?:warehouse|shipment|freight|logistics|supply|storage|facility|route|fleet|inventory|carrier)/.test(lower)) {
    return 'logistics';
  }
  if (/(?:invoice|vendor|payment|budget|cost|ledger|finance|account|transaction|currency|billing|amount)/.test(lower)) {
    return 'finance';
  }
  if (/(?:contract|agreement|msa|legal|clause|liability|nda|license|patent|terms)/.test(lower)) {
    return 'legal';
  }
  if (/(?:compliance|audit|policy|control|custodian|sample|regulation|backup|governance|security|sla|slo)/.test(lower)) {
    return 'compliance';
  }
  if (/(?:employee|person|manager|team|owner|hr|department|role|officer|engineer|staff)/.test(lower)) {
    return 'hr';
  }
  return 'custom';
}

function makeGlyph(label: string): string {
  const words = label.split(/[\s_-]+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase();
  }
  return label.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || 'ON';
}

/* ------------------------------------------------------------------ *
 * Sentence segmentation
 * ------------------------------------------------------------------ */

function splitIntoSentences(input: string): string[] {
  const normalized = input.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const out: string[] = [];
  for (const rawLine of normalized.split(/\n+/)) {
    const line = rawLine.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim();
    if (!line) continue;
    // Split on punctuation followed by whitespace + uppercase/digit, preserving decimals & abbreviations
    const parts = line.split(/(?<=[.!?])\s+(?=[A-Z0-9])/);
    for (const part of parts) {
      const cleaned = part.trim().replace(/[.!?]+$/, '').trim();
      if (cleaned.length >= 3) {
        out.push(cleaned);
      }
    }
  }
  return out;
}

/* ------------------------------------------------------------------ *
 * Entity reference resolution (Class vs NamedIndividual)
 * ------------------------------------------------------------------ */

interface ResolvedEntity {
  kind: 'class' | 'instance';
  classLocalName: string;
  classLabel: string;
  instanceLabel?: string;
  instanceSlug?: string;
}

const KNOWN_CLASS_WORDS = new Set([
  'warehouse',
  'zone',
  'coldchainzone',
  'storagezone',
  'storageunit',
  'facility',
  'facilityasset',
  'sensor',
  'telemetrysensor',
  'freezer',
  'cryofreezer',
  'vendor',
  'supplier',
  'contract',
  'agreement',
  'masterserviceagreement',
  'invoice',
  'payment',
  'transaction',
  'account',
  'order',
  'shipment',
  'product',
  'sample',
  'biologicalsample',
  'custodian',
  'employee',
  'person',
  'manager',
  'officer',
  'complianceofficer',
  'team',
  'ownerteam',
  'department',
  'service',
  'productionservice',
  'paymentservice',
  'database',
  'policy',
  'backuppolicy',
  'control',
  'audit',
  'asset',
  'device',
  'equipment',
  'machine',
  'building',
  'site',
  'location',
  'customer',
  'client',
  'organization',
  'company',
  'project',
  'system',
  'application',
  'server',
  'cluster',
  'document',
  'record',
  'report',
  'ticket',
  'incident',
  'risk',
  'patient',
  'study',
  'trial',
]);

function looksLikeCodeOrProperInstance(token: string): boolean {
  if (/^[A-Z]{2,6}-\d+[A-Za-z0-9-]*$/.test(token)) return true;
  if (/^[A-Z][a-z]+-[A-Z0-9][A-Za-z0-9-]*$/.test(token)) return true;
  if (/[0-9]/.test(token) && /[A-Za-z]/.test(token)) return true;
  if (/^[A-Z][a-z]+[A-Z]{2,}$/.test(token)) return true; // e.g., LedgerDB, PaymentsAPI
  return false;
}

function resolveEntityPhrase(
  rawPhrase: string,
  knownClasses: Map<string, ExtractedClass>,
  knownInstances: Map<string, ExtractedInstance>,
): ResolvedEntity | null {
  const trimmed = cleanPhrase(rawPhrase);
  if (!trimmed) return null;

  const hasUniversalDet = /^(?:every|each|any|all|an|a)\s+/i.test(trimmed);
  const withoutDet = stripDeterminer(trimmed);
  if (!withoutDet) return null;

  // 1. Exact match to already-known instance by label or slug
  const candidateSlug = toInstanceSlug(withoutDet);
  for (const inst of knownInstances.values()) {
    if (
      inst.label.toLowerCase() === withoutDet.toLowerCase() ||
      inst.slug.toLowerCase() === candidateSlug.toLowerCase()
    ) {
      const clsLocal = inst.classIri.replace(/^sbx:/, '');
      return {
        kind: 'instance',
        classLocalName: clsLocal,
        classLabel: inst.classLabel,
        instanceLabel: inst.label,
        instanceSlug: inst.slug,
      };
    }
  }

  // 2. If explicitly quantified as a class ("Every X", "a Contract", "an Invoice")
  if (hasUniversalDet) {
    const cls = toPascalCase(withoutDet);
    return {
      kind: 'class',
      classLocalName: cls,
      classLabel: humanizePascal(cls),
    };
  }

  const words = withoutDet.split(/\s+/).filter(Boolean);

  // 3. Pattern: "<ClassWord> <InstanceIdentifier...>" e.g. "Warehouse WH-Dublin", "Vendor Northwind Supply"
  if (words.length >= 2) {
    const firstPascal = toPascalCase(words[0]);
    const firstLower = words[0].toLowerCase();
    const rest = words.slice(1).join(' ');

    if (
      knownClasses.has(`sbx:${firstPascal}`) ||
      KNOWN_CLASS_WORDS.has(firstLower) ||
      KNOWN_CLASS_WORDS.has(firstPascal.toLowerCase())
    ) {
      return {
        kind: 'instance',
        classLocalName: firstPascal,
        classLabel: humanizePascal(firstPascal),
        instanceLabel: rest,
        instanceSlug: toInstanceSlug(rest),
      };
    }

    // Two-word class prefix e.g. "Cold Chain Zone Zone-B4"
    if (words.length >= 3) {
      const twoPascal = toPascalCase(`${words[0]} ${words[1]}`);
      if (knownClasses.has(`sbx:${twoPascal}`) || KNOWN_CLASS_WORDS.has(twoPascal.toLowerCase())) {
        const rest2 = words.slice(2).join(' ');
        return {
          kind: 'instance',
          classLocalName: twoPascal,
          classLabel: humanizePascal(twoPascal),
          instanceLabel: rest2,
          instanceSlug: toInstanceSlug(rest2),
        };
      }
    }
  }

  // 4. Single token matching a known class (or plural of a known class)
  const asClass = toPascalCase(withoutDet);
  if (knownClasses.has(`sbx:${asClass}`)) {
    return {
      kind: 'class',
      classLocalName: asClass,
      classLabel: humanizePascal(asClass),
    };
  }

  // 5. Coded ID or compound proper name (e.g. "Zone-B4", "LedgerDB", "WH-Dublin")
  if (words.length === 1 && looksLikeCodeOrProperInstance(words[0])) {
    return {
      kind: 'instance',
      classLocalName: 'Entity',
      classLabel: 'Entity',
      instanceLabel: words[0],
      instanceSlug: toInstanceSlug(words[0]),
    };
  }

  // 6. Default: treat as a class concept
  return {
    kind: 'class',
    classLocalName: asClass,
    classLabel: humanizePascal(asClass),
  };
}

/* ------------------------------------------------------------------ *
 * Value parsing (numeric, currency, unit, date, email, string)
 * ------------------------------------------------------------------ */

interface ParsedLiteral {
  value: string;
  numericValue: number | null;
  unit: string | null;
  datatype: string;
}

function parseLiteralValue(raw: string): ParsedLiteral {
  const cleaned = cleanPhrase(raw);

  // ISO date YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
    return { value: cleaned, numericValue: null, unit: null, datatype: 'xsd:date' };
  }

  // Boolean
  if (/^(?:true|false)$/i.test(cleaned)) {
    return { value: cleaned.toLowerCase(), numericValue: null, unit: null, datatype: 'xsd:boolean' };
  }

  // Currency prefix: $42,500 or USD 50000 or EUR 12,400.50
  const currencyMatch = cleaned.match(/^([$€£]|USD|EUR|GBP)\s*(-?\d[\d,]*(?:\.\d+)?)$/i);
  if (currencyMatch) {
    const unit = currencyMatch[1].toUpperCase();
    const num = Number(currencyMatch[2].replace(/,/g, ''));
    if (Number.isFinite(num)) {
      return {
        value: String(num),
        numericValue: num,
        unit,
        datatype: Number.isInteger(num) ? 'xsd:integer' : 'xsd:decimal',
      };
    }
  }

  // Number with optional unit: "7.8 °C", "-79.4 C", "99.95 %", "90 days"
  const numUnitMatch = cleaned.match(/^(-?\d[\d,]*(?:\.\d+)?)\s*(°?[A-Za-z%]+)?$/);
  if (numUnitMatch) {
    const num = Number(numUnitMatch[1].replace(/,/g, ''));
    const unit = numUnitMatch[2] ? numUnitMatch[2].replace(/^°/, '') : null;
    if (Number.isFinite(num)) {
      return {
        value: String(num),
        numericValue: num,
        unit,
        datatype: Number.isInteger(num) && !cleaned.includes('.') ? 'xsd:integer' : 'xsd:decimal',
      };
    }
  }

  return { value: cleaned, numericValue: null, unit: null, datatype: 'xsd:string' };
}

/* ------------------------------------------------------------------ *
 * Relation verb catalog (multi-word ordered before single-word)
 * ------------------------------------------------------------------ */

const RELATION_VERBS: readonly { phrase: string; predicate: string; label: string; passive?: boolean }[] = [
  { phrase: 'is located in', predicate: 'locatedIn', label: 'located in' },
  { phrase: 'is stored in', predicate: 'storedIn', label: 'stored in' },
  { phrase: 'is managed by', predicate: 'managedBy', label: 'managed by' },
  { phrase: 'is owned by', predicate: 'ownedBy', label: 'owned by' },
  { phrase: 'is operated by', predicate: 'operatedBy', label: 'operated by' },
  { phrase: 'is governed by', predicate: 'governedBy', label: 'governed by' },
  { phrase: 'is approved by', predicate: 'approvedBy', label: 'approved by' },
  { phrase: 'is monitored by', predicate: 'monitoredBy', label: 'monitored by' },
  { phrase: 'is audited by', predicate: 'auditedBy', label: 'audited by' },
  { phrase: 'is supplied by', predicate: 'suppliedBy', label: 'supplied by' },
  { phrase: 'is backed by', predicate: 'backedBy', label: 'backed by' },
  { phrase: 'is covered by', predicate: 'coveredBy', label: 'covered by' },
  { phrase: 'is assigned to', predicate: 'assignedTo', label: 'assigned to' },
  { phrase: 'is linked to', predicate: 'linkedTo', label: 'linked to' },
  { phrase: 'belongs to', predicate: 'belongsTo', label: 'belongs to' },
  { phrase: 'reports to', predicate: 'reportsTo', label: 'reports to' },
  { phrase: 'depends on', predicate: 'dependsOn', label: 'depends on' },
  { phrase: 'connects to', predicate: 'connectsTo', label: 'connects to' },
  { phrase: 'ships to', predicate: 'shipsTo', label: 'ships to' },
  { phrase: 'backs up', predicate: 'backsUp', label: 'backs up' },
  { phrase: 'references', predicate: 'references', label: 'references' },
  { phrase: 'reference', predicate: 'references', label: 'references' },
  { phrase: 'contains', predicate: 'contains', label: 'contains' },
  { phrase: 'contain', predicate: 'contains', label: 'contains' },
  { phrase: 'monitors', predicate: 'monitors', label: 'monitors' },
  { phrase: 'monitor', predicate: 'monitors', label: 'monitors' },
  { phrase: 'governs', predicate: 'governs', label: 'governs' },
  { phrase: 'govern', predicate: 'governs', label: 'governs' },
  { phrase: 'protects', predicate: 'protects', label: 'protects' },
  { phrase: 'protect', predicate: 'protects', label: 'protects' },
  { phrase: 'manages', predicate: 'manages', label: 'manages' },
  { phrase: 'manage', predicate: 'manages', label: 'manages' },
  { phrase: 'operates', predicate: 'operates', label: 'operates' },
  { phrase: 'operate', predicate: 'operates', label: 'operates' },
  { phrase: 'approves', predicate: 'approves', label: 'approves' },
  { phrase: 'approve', predicate: 'approves', label: 'approves' },
  { phrase: 'supplies', predicate: 'supplies', label: 'supplies' },
  { phrase: 'supply', predicate: 'supplies', label: 'supplies' },
  { phrase: 'stores', predicate: 'stores', label: 'stores' },
  { phrase: 'store', predicate: 'stores', label: 'stores' },
  { phrase: 'audits', predicate: 'audits', label: 'audits' },
  { phrase: 'audit', predicate: 'audits', label: 'audits' },
  { phrase: 'owns', predicate: 'owns', label: 'owns' },
  { phrase: 'own', predicate: 'owns', label: 'owns' },
  { phrase: 'pays', predicate: 'pays', label: 'pays' },
  { phrase: 'pay', predicate: 'pays', label: 'pays' },
  { phrase: 'issues', predicate: 'issues', label: 'issues' },
  { phrase: 'issue', predicate: 'issues', label: 'issues' },
  { phrase: 'tracks', predicate: 'tracks', label: 'tracks' },
  { phrase: 'track', predicate: 'tracks', label: 'tracks' },
  { phrase: 'reviews', predicate: 'reviews', label: 'reviews' },
  { phrase: 'review', predicate: 'reviews', label: 'reviews' },
  { phrase: 'validates', predicate: 'validates', label: 'validates' },
  { phrase: 'validate', predicate: 'validates', label: 'validates' },
  { phrase: 'enforces', predicate: 'enforces', label: 'enforces' },
  { phrase: 'enforce', predicate: 'enforces', label: 'enforces' },
  { phrase: 'hosts', predicate: 'hosts', label: 'hosts' },
  { phrase: 'host', predicate: 'hosts', label: 'hosts' },
  { phrase: 'includes', predicate: 'includes', label: 'includes' },
  { phrase: 'include', predicate: 'includes', label: 'includes' },
];

const VERB_PATTERN_RE = new RegExp(
  `^(.+?)\\s+(${RELATION_VERBS.map((v) => v.phrase.replace(/\s+/g, '\\s+')).join('|')})\\s+(.+)$`,
  'i',
);

const VERB_BY_NORMALIZED = new Map(
  RELATION_VERBS.map((v) => [v.phrase.toLowerCase(), v]),
);

/* ------------------------------------------------------------------ *
 * Main deterministic pipeline
 * ------------------------------------------------------------------ */

function emptyResult(status: ExtractionStatus, error: string | null): SandboxExtractionResult {
  return {
    status,
    error,
    sentences: [],
    classes: [],
    properties: [],
    instances: [],
    relations: [],
    shaclRules: [],
    shaclFindings: [],
    turtle: '',
    graph: { nodes: [], edges: [] },
    stats: {
      sentenceCount: 0,
      classCount: 0,
      propertyCount: 0,
      instanceCount: 0,
      relationCount: 0,
      shaclRuleCount: 0,
      shaclViolationCount: 0,
      shaclPassCount: 0,
      tripleCount: 0,
    },
  };
}

export function extractOntologyFromText(input: string): SandboxExtractionResult {
  if (typeof input !== 'string' || input.trim().length === 0) {
    return emptyResult(
      'empty',
      'Paste one or more sentences describing entities, relationships, or rules to construct an ontology.',
    );
  }

  if (input.length > MAX_INPUT_CHARS) {
    return emptyResult(
      'too_large',
      `Input length (${input.length.toLocaleString('en-US')} chars) exceeds the ${MAX_INPUT_CHARS.toLocaleString('en-US')}-character client sandbox limit.`,
    );
  }

  const rawSentences = splitIntoSentences(input);
  if (rawSentences.length === 0) {
    return emptyResult(
      'empty',
      'No complete sentences detected. Paste descriptive statements such as "Every ColdChainZone is a type of StorageZone."',
    );
  }

  if (rawSentences.length > MAX_SENTENCES) {
    return emptyResult(
      'too_many_sentences',
      `Input contains ${rawSentences.length} sentences, exceeding the ${MAX_SENTENCES}-sentence sandbox limit.`,
    );
  }

  const sentences: SourceSentence[] = rawSentences.map((text, idx) => ({
    id: `S${idx + 1}`,
    text,
    extractions: [],
  }));

  const classes = new Map<string, ExtractedClass>();
  const properties = new Map<string, ExtractedProperty>();
  const instances = new Map<string, ExtractedInstance>();
  const relations: ExtractedRelation[] = [];
  const relationSeen = new Set<string>();
  const shaclRules: ExtractedShaclRule[] = [];

  const ensureClass = (
    localName: string,
    sentenceId: string,
    parentIri: string | null = null,
  ): ExtractedClass => {
    const iri = `sbx:${localName}`;
    const existing = classes.get(iri);
    if (existing) {
      if (parentIri && !existing.parentIri && parentIri !== iri) {
        existing.parentIri = parentIri;
      }
      if (!existing.sourceSentenceIds.includes(sentenceId)) {
        existing.sourceSentenceIds.push(sentenceId);
      }
      return existing;
    }
    const created: ExtractedClass = {
      iri,
      localName,
      label: humanizePascal(localName),
      parentIri: parentIri && parentIri !== iri ? parentIri : null,
      moduleKey: inferModuleKey(localName),
      sourceSentenceIds: [sentenceId],
    };
    classes.set(iri, created);
    return created;
  };

  const ensureProperty = (
    localName: string,
    label: string,
    kind: 'object' | 'datatype',
    sentenceId: string,
    domainIri: string | null = null,
    rangeIri: string | null = null,
    datatype: string | null = null,
  ): ExtractedProperty => {
    const iri = `sbx:${localName}`;
    const existing = properties.get(iri);
    if (existing) {
      if (!existing.domainIri && domainIri) existing.domainIri = domainIri;
      if (!existing.rangeIri && rangeIri) existing.rangeIri = rangeIri;
      if (!existing.datatype && datatype) existing.datatype = datatype;
      if (!existing.sourceSentenceIds.includes(sentenceId)) {
        existing.sourceSentenceIds.push(sentenceId);
      }
      return existing;
    }
    const created: ExtractedProperty = {
      iri,
      localName,
      label,
      kind,
      domainIri,
      rangeIri,
      datatype,
      sourceSentenceIds: [sentenceId],
    };
    properties.set(iri, created);
    return created;
  };

  const ensureInstance = (
    classLocalName: string,
    instanceLabel: string,
    sentenceId: string,
  ): ExtractedInstance => {
    const cls = ensureClass(classLocalName, sentenceId);
    const slug = toInstanceSlug(instanceLabel);
    const iri = `sbx:${cls.localName}/${slug}`;
    const existing = instances.get(iri);
    if (existing) {
      if (!existing.sourceSentenceIds.includes(sentenceId)) {
        existing.sourceSentenceIds.push(sentenceId);
      }
      return existing;
    }
    // Check if an existing instance shares the same slug under generic sbx:Entity and upgrade its class
    for (const [oldIri, inst] of instances.entries()) {
      if (inst.slug.toLowerCase() === slug.toLowerCase()) {
        if (inst.classIri === 'sbx:Entity' && cls.iri !== 'sbx:Entity') {
          instances.delete(oldIri);
          inst.iri = iri;
          inst.classIri = cls.iri;
          inst.classLabel = cls.label;
          inst.moduleKey = cls.moduleKey;
          instances.set(iri, inst);
        }
        if (!inst.sourceSentenceIds.includes(sentenceId)) {
          inst.sourceSentenceIds.push(sentenceId);
        }
        return inst;
      }
    }
    const created: ExtractedInstance = {
      iri,
      slug,
      label: instanceLabel,
      classIri: cls.iri,
      classLabel: cls.label,
      moduleKey: cls.moduleKey,
      attributes: [],
      sourceSentenceIds: [sentenceId],
    };
    instances.set(iri, created);
    return created;
  };

  const addRelation = (
    subjectIri: string,
    subjectLabel: string,
    subjectKind: 'class' | 'instance',
    predicateIri: string,
    predicateLabel: string,
    objectIri: string,
    objectLabel: string,
    objectKind: 'class' | 'instance',
    sentenceId: string,
  ) => {
    const key = `${subjectIri}|${predicateIri}|${objectIri}`;
    if (relationSeen.has(key)) return;
    relationSeen.add(key);
    relations.push({
      id: `R${relations.length + 1}`,
      subjectIri,
      subjectLabel,
      subjectKind,
      predicateIri,
      predicateLabel,
      objectIri,
      objectLabel,
      objectKind,
      sourceSentenceId: sentenceId,
    });
  };

  /* ── Pass 1: Taxonomy & SHACL rules (defines vocabulary first) ── */
  const handledSentences = new Set<string>();

  for (const s of sentences) {
    const text = s.text;

    // 1A. Explicit subclass / taxonomy: "Every ColdChainZone is a type of StorageZone"
    const subMatch = text.match(
      /^(?:every|each|any|an?|the)?\s*(.+?)\s+(?:is\s+a\s+(?:type|kind|subclass|specialization|category)\s+of|extends|inherits\s+from)\s+(?:an?|the)?\s*(.+)$/i,
    );
    if (subMatch) {
      const subName = toPascalCase(subMatch[1]);
      const supName = toPascalCase(subMatch[2]);
      const sup = ensureClass(supName, s.id);
      const sub = ensureClass(subName, s.id, sup.iri);
      s.extractions.push(`Taxonomy: ${sub.iri} rdfs:subClassOf ${sup.iri}`);
      handledSentences.add(s.id);
      continue;
    }

    // 1B. Universal taxonomy: "Every Warehouse is a Facility"
    const univSubMatch = text.match(/^(?:every|each)\s+([A-Za-z][A-Za-z0-9\s-]{1,40})\s+is\s+(?:an?|the)\s+([A-Za-z][A-Za-z0-9\s-]{1,40})$/i);
    if (univSubMatch) {
      const subName = toPascalCase(univSubMatch[1]);
      const supName = toPascalCase(univSubMatch[2]);
      const sup = ensureClass(supName, s.id);
      const sub = ensureClass(subName, s.id, sup.iri);
      s.extractions.push(`Taxonomy: ${sub.iri} rdfs:subClassOf ${sup.iri}`);
      handledSentences.add(s.id);
      continue;
    }

    // 1C. SHACL Range: "Every ColdChainZone must maintain a temperature between 2 and 6 C"
    const rangeMatch = text.match(
      /^(?:every|each|an?|the)\s+([A-Za-z][A-Za-z0-9\s-]{1,40}?)\s+must\s+(?:maintain|keep|have|operate\s+at|stay\s+within)\s+(?:an?|the)?\s*([A-Za-z][A-Za-z0-9\s-]{1,30}?)\s+between\s+(-?\d+(?:\.\d+)?)\s+and\s+(-?\d+(?:\.\d+)?)(?:\s*(°?[A-Za-z%]+))?$/i,
    );
    if (rangeMatch) {
      const cls = ensureClass(toPascalCase(rangeMatch[1]), s.id);
      const propLabel = cleanPhrase(rangeMatch[2]);
      const propLocal = toCamelCase(propLabel);
      const minVal = Number(rangeMatch[3]);
      const maxVal = Number(rangeMatch[4]);
      const unit = rangeMatch[5] ? rangeMatch[5].replace(/^°/, '') : null;
      const prop = ensureProperty(propLocal, propLabel, 'datatype', s.id, cls.iri, null, 'xsd:decimal');
      const ruleId = `SH-${shaclRules.length + 1}`;
      shaclRules.push({
        id: ruleId,
        shapeIri: `${cls.iri}Shape`,
        targetClassIri: cls.iri,
        targetClassLabel: cls.label,
        propertyIri: prop.iri,
        propertyLabel: prop.label,
        kind: 'range',
        minInclusive: Math.min(minVal, maxVal),
        maxInclusive: Math.max(minVal, maxVal),
        unit,
        datatype: 'xsd:decimal',
        message: `${cls.label} ${prop.label} must stay within [${Math.min(minVal, maxVal)}, ${Math.max(minVal, maxVal)}]${unit ? ` ${unit}` : ''}.`,
        sourceSentenceId: s.id,
      });
      s.extractions.push(`SHACL range: ${cls.iri} ${prop.iri} in [${Math.min(minVal, maxVal)}, ${Math.max(minVal, maxVal)}]${unit ? ` ${unit}` : ''}`);
      handledSentences.add(s.id);
      continue;
    }

    // 1D. SHACL lower/upper bound: "Every ProductionService must maintain availability at least 99.9 %"
    const boundMatch = text.match(
      /^(?:every|each|an?|the)\s+([A-Za-z][A-Za-z0-9\s-]{1,40}?)\s+must\s+(?:maintain|keep|have)\s+(?:an?|the)?\s*([A-Za-z][A-Za-z0-9\s-]{1,30}?)\s+(at\s+least|at\s+most|no\s+less\s+than|no\s+more\s+than|>=|<=)\s+(-?\d+(?:\.\d+)?)(?:\s*(°?[A-Za-z%]+))?$/i,
    );
    if (boundMatch) {
      const cls = ensureClass(toPascalCase(boundMatch[1]), s.id);
      const propLabel = cleanPhrase(boundMatch[2]);
      const propLocal = toCamelCase(propLabel);
      const op = boundMatch[3].toLowerCase();
      const val = Number(boundMatch[4]);
      const unit = boundMatch[5] ? boundMatch[5].replace(/^°/, '') : null;
      const isMin = op.includes('least') || op.includes('less') || op === '>=';
      const prop = ensureProperty(propLocal, propLabel, 'datatype', s.id, cls.iri, null, 'xsd:decimal');
      const ruleId = `SH-${shaclRules.length + 1}`;
      shaclRules.push({
        id: ruleId,
        shapeIri: `${cls.iri}Shape`,
        targetClassIri: cls.iri,
        targetClassLabel: cls.label,
        propertyIri: prop.iri,
        propertyLabel: prop.label,
        kind: isMin ? 'minInclusive' : 'maxInclusive',
        ...(isMin ? { minInclusive: val } : { maxInclusive: val }),
        unit,
        datatype: 'xsd:decimal',
        message: `${cls.label} ${prop.label} must be ${isMin ? '>=' : '<='} ${val}${unit ? ` ${unit}` : ''}.`,
        sourceSentenceId: s.id,
      });
      s.extractions.push(`SHACL bound: ${cls.iri} ${prop.iri} ${isMin ? '>=' : '<='} ${val}${unit ? ` ${unit}` : ''}`);
      handledSentences.add(s.id);
      continue;
    }

    // 1E. SHACL sh:in enum: "Every Vendor status must be one of Active, Suspended, Offboarded"
    const enumMatch = text.match(
      /^(?:every|each|an?|the)\s+([A-Za-z][A-Za-z0-9\s-]{1,40}?)\s+([A-Za-z][A-Za-z0-9_-]{1,25})\s+must\s+be\s+one\s+of\s+(.+)$/i,
    );
    if (enumMatch) {
      const cls = ensureClass(toPascalCase(enumMatch[1]), s.id);
      const propLabel = cleanPhrase(enumMatch[2]);
      const propLocal = toCamelCase(propLabel);
      const values = enumMatch[3]
        .split(/,\s*|\s+or\s+/i)
        .map((v) => cleanPhrase(v))
        .filter(Boolean);
      if (values.length >= 2) {
        const prop = ensureProperty(propLocal, propLabel, 'datatype', s.id, cls.iri, null, 'xsd:string');
        shaclRules.push({
          id: `SH-${shaclRules.length + 1}`,
          shapeIri: `${cls.iri}Shape`,
          targetClassIri: cls.iri,
          targetClassLabel: cls.label,
          propertyIri: prop.iri,
          propertyLabel: prop.label,
          kind: 'in',
          inValues: values,
          datatype: 'xsd:string',
          message: `${cls.label} ${prop.label} must be one of: ${values.join(', ')}.`,
          sourceSentenceId: s.id,
        });
        s.extractions.push(`SHACL enum: ${cls.iri} ${prop.iri} in (${values.join(', ')})`);
        handledSentences.add(s.id);
        continue;
      }
    }

    // 1F. SHACL valid email: "Every Vendor must have a valid email"
    const emailRuleMatch = text.match(
      /^(?:every|each|an?|the)\s+([A-Za-z][A-Za-z0-9\s-]{1,40}?)\s+must\s+have\s+(?:a\s+)?valid\s+email(?:\s+address)?$/i,
    );
    if (emailRuleMatch) {
      const cls = ensureClass(toPascalCase(emailRuleMatch[1]), s.id);
      const prop = ensureProperty('email', 'email', 'datatype', s.id, cls.iri, null, 'xsd:string');
      shaclRules.push({
        id: `SH-${shaclRules.length + 1}`,
        shapeIri: `${cls.iri}Shape`,
        targetClassIri: cls.iri,
        targetClassLabel: cls.label,
        propertyIri: prop.iri,
        propertyLabel: 'email',
        kind: 'pattern',
        minCount: 1,
        pattern: '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$',
        datatype: 'xsd:string',
        message: `${cls.label} requires a valid email address.`,
        sourceSentenceId: s.id,
      });
      s.extractions.push(`SHACL pattern: ${cls.iri} ${prop.iri} valid email (minCount 1)`);
      handledSentences.add(s.id);
      continue;
    }

    // 1G. SHACL Cardinality: "Every ColdChainZone must have at least one TelemetrySensor" / "Every Invoice must reference a Contract"
    const cardMatch = text.match(
      /^(?:every|each|an?|the)\s+([A-Za-z][A-Za-z0-9\s-]{1,40}?)\s+(?:must\s+(have|reference|specify|carry|belong\s+to|be\s+governed\s+by|be\s+approved\s+by)|requires)\s+(?:(at\s+least|at\s+most)\s+(one|\d+)\s+)?(?:an?|the)?\s*([A-Za-z][A-Za-z0-9\s-]{1,40})$/i,
    );
    if (cardMatch) {
      const cls = ensureClass(toPascalCase(cardMatch[1]), s.id);
      const verb = (cardMatch[2] ?? 'has').toLowerCase().trim();
      const quantifier = (cardMatch[3] ?? 'at least').toLowerCase();
      const countRaw = (cardMatch[4] ?? '1').toLowerCase();
      const count = countRaw === 'one' ? 1 : Math.max(1, Number(countRaw) || 1);
      const targetRaw = cleanPhrase(cardMatch[5]);
      const targetCls = ensureClass(toPascalCase(targetRaw), s.id);

      const propLocal =
        verb === 'reference'
          ? 'references'
          : verb === 'belong to'
            ? 'belongsTo'
            : verb === 'be governed by'
              ? 'governedBy'
              : verb === 'be approved by'
                ? 'approvedBy'
                : `has${targetCls.localName}`;
      const propLabel =
        verb === 'reference'
          ? 'references'
          : verb === 'belong to'
            ? 'belongs to'
            : verb === 'be governed by'
              ? 'governed by'
              : verb === 'be approved by'
                ? 'approved by'
                : `has ${targetCls.label}`;
      const prop = ensureProperty(propLocal, propLabel, 'object', s.id, cls.iri, targetCls.iri, null);
      const isMax = quantifier.includes('most');

      shaclRules.push({
        id: `SH-${shaclRules.length + 1}`,
        shapeIri: `${cls.iri}Shape`,
        targetClassIri: cls.iri,
        targetClassLabel: cls.label,
        propertyIri: prop.iri,
        propertyLabel: prop.label,
        kind: isMax ? 'maxCount' : 'minCount',
        ...(isMax ? { maxCount: count } : { minCount: count }),
        message: `${cls.label} must ${isMax ? `have at most ${count}` : `have at least ${count}`} ${targetCls.label} via ${prop.iri}.`,
        sourceSentenceId: s.id,
      });
      s.extractions.push(`SHACL cardinality: ${cls.iri} ${prop.iri} (${isMax ? 'maxCount' : 'minCount'} ${count}, class ${targetCls.iri})`);
      handledSentences.add(s.id);
      continue;
    }
  }

  /* ── Pass 2: Named instance declarations, attributes, and relations ── */
  for (const s of sentences) {
    if (handledSentences.has(s.id)) continue;
    const text = s.text;

    // 2A. Explicit typing: "Zone-B4 is a ColdChainZone"
    const typeMatch = text.match(/^([A-Za-z0-9][A-Za-z0-9\s_-]{1,40}?)\s+is\s+(?:an?|the)\s+([A-Za-z][A-Za-z0-9\s-]{1,40})$/i);
    if (typeMatch && !/^(?:every|each|any)\b/i.test(typeMatch[1])) {
      const clsName = toPascalCase(typeMatch[2]);
      const instLabel = cleanPhrase(typeMatch[1]);
      const inst = ensureInstance(clsName, instLabel, s.id);
      s.extractions.push(`Instance: ${inst.iri} rdf:type ${inst.classIri}`);
      handledSentences.add(s.id);
      continue;
    }

    // 2B. Datatype attribute: "<Subject> has <prop> <value>"
    const attrMatch = text.match(
      /^(.+?)\s+(?:has|records|reports|measures|reads)\s+(?:an?|the)?\s*([A-Za-z][A-Za-z0-9_-]{1,30})\s+(?:of\s+|at\s+)?(.+)$/i,
    );
    if (attrMatch) {
      const subj = resolveEntityPhrase(attrMatch[1], classes, instances);
      const propLabel = cleanPhrase(attrMatch[2]);
      const propLocal = toCamelCase(propLabel);
      const lit = parseLiteralValue(attrMatch[3]);
      if (subj) {
        const cls = ensureClass(subj.classLocalName, s.id);
        const prop = ensureProperty(propLocal, propLabel, 'datatype', s.id, cls.iri, null, lit.datatype);
        if (subj.kind === 'instance' && subj.instanceLabel) {
          const inst = ensureInstance(subj.classLocalName, subj.instanceLabel, s.id);
          inst.attributes.push({
            propertyIri: prop.iri,
            propertyLabel: prop.label,
            value: lit.value,
            numericValue: lit.numericValue,
            unit: lit.unit,
            datatype: lit.datatype,
            sourceSentenceId: s.id,
          });
          s.extractions.push(
            `Attribute: ${inst.iri} ${prop.iri} "${lit.value}"^^${lit.datatype}${lit.unit ? ` (${lit.unit})` : ''}`,
          );
        } else {
          s.extractions.push(`DatatypeProperty: ${cls.iri} -> ${prop.iri} (${lit.datatype})`);
        }
        handledSentences.add(s.id);
        continue;
      }
    }

    // 2C. Object relation: "<Subject> <relation verb> <Object>"
    const relMatch = text.match(VERB_PATTERN_RE);
    if (relMatch) {
      const subjRaw = relMatch[1];
      const verbRaw = relMatch[2].replace(/\s+/g, ' ').toLowerCase();
      const objRaw = relMatch[3];
      const verbMeta = VERB_BY_NORMALIZED.get(verbRaw);

      const subj = resolveEntityPhrase(subjRaw, classes, instances);
      const obj = resolveEntityPhrase(objRaw, classes, instances);
      if (subj && obj && verbMeta) {
        const subjCls = ensureClass(subj.classLocalName, s.id);
        const objCls = ensureClass(obj.classLocalName, s.id);
        const prop = ensureProperty(
          verbMeta.predicate,
          verbMeta.label,
          'object',
          s.id,
          subjCls.iri,
          objCls.iri,
          null,
        );

        const subjNode =
          subj.kind === 'instance' && subj.instanceLabel
            ? ensureInstance(subj.classLocalName, subj.instanceLabel, s.id)
            : null;
        const objNode =
          obj.kind === 'instance' && obj.instanceLabel
            ? ensureInstance(obj.classLocalName, obj.instanceLabel, s.id)
            : null;

        addRelation(
          subjNode ? subjNode.iri : subjCls.iri,
          subjNode ? subjNode.label : subjCls.label,
          subjNode ? 'instance' : 'class',
          prop.iri,
          prop.label,
          objNode ? objNode.iri : objCls.iri,
          objNode ? objNode.label : objCls.label,
          objNode ? 'instance' : 'class',
          s.id,
        );

        s.extractions.push(
          `Relation: ${subjNode ? subjNode.iri : subjCls.iri} ${prop.iri} ${objNode ? objNode.iri : objCls.iri}`,
        );
        handledSentences.add(s.id);
        continue;
      }
    }

    // 2D. Fallback: extract any capitalized domain noun phrases so free-form prose still yields classes
    const fallbackNouns = [...text.matchAll(/\b([A-Z][a-z]+(?:[A-Z][a-z]+)+|[A-Z]{2,5}-\d+[A-Za-z0-9-]*)\b/g)]
      .map((m) => m[1])
      .slice(0, 6);
    if (fallbackNouns.length > 0) {
      const noted: string[] = [];
      for (const token of fallbackNouns) {
        if (looksLikeCodeOrProperInstance(token)) {
          const inst = ensureInstance('Entity', token, s.id);
          noted.push(inst.iri);
        } else {
          const cls = ensureClass(toPascalCase(token), s.id);
          noted.push(cls.iri);
        }
      }
      s.extractions.push(`Concepts: ${[...new Set(noted)].join(', ')}`);
    } else {
      s.extractions.push('Note: no explicit ontology pattern matched (try Subject + verb + Object or "Every X must...").');
    }
  }

  /* ── Pass 3: Client-side SHACL Evaluation with RDFS subclass inheritance ── */
  const classList = [...classes.values()];
  const propertyList = [...properties.values()];
  const instanceList = [...instances.values()];

  const isSubclassOrSame = (classIri: string, targetIri: string): boolean => {
    let cur: string | null = classIri;
    const seen = new Set<string>();
    while (cur && !seen.has(cur)) {
      if (cur === targetIri) return true;
      seen.add(cur);
      cur = classes.get(cur)?.parentIri ?? null;
    }
    return false;
  };

  const shaclFindings: SandboxShaclFinding[] = [];

  for (const rule of shaclRules) {
    const matchingInstances = instanceList.filter((inst) =>
      isSubclassOrSame(inst.classIri, rule.targetClassIri),
    );
    const propMeta = properties.get(rule.propertyIri);

    for (const inst of matchingInstances) {
      const instSentenceId = inst.sourceSentenceIds[0] ?? rule.sourceSentenceId;

      if (rule.kind === 'range' || rule.kind === 'minInclusive' || rule.kind === 'maxInclusive') {
        const attrs = inst.attributes.filter((a) => a.propertyIri === rule.propertyIri);
        const numericAttrs = attrs.filter((a) => a.numericValue !== null);
        if (numericAttrs.length === 0) {
          shaclFindings.push({
            id: `F-${shaclFindings.length + 1}`,
            status: 'violation',
            ruleId: rule.id,
            shapeIri: rule.shapeIri,
            targetClassIri: rule.targetClassIri,
            focusNodeIri: inst.iri,
            focusNodeLabel: inst.label,
            propertyIri: rule.propertyIri,
            constraintKind: rule.kind,
            observedValue: null,
            message: `${inst.label} is missing a numeric ${rule.propertyLabel} value required by ${rule.shapeIri}.`,
            remediation: `Add a statement such as "${inst.classLabel} ${inst.label} has ${rule.propertyLabel} ${rule.minInclusive ?? rule.maxInclusive ?? 0}${rule.unit ? ` ${rule.unit}` : ''}."`,
            ruleSentenceId: rule.sourceSentenceId,
            instanceSentenceId: instSentenceId,
          });
          continue;
        }
        for (const attr of numericAttrs) {
          const val = attr.numericValue!;
          const tooLow = rule.minInclusive !== undefined && val < rule.minInclusive;
          const tooHigh = rule.maxInclusive !== undefined && val > rule.maxInclusive;
          const unitStr = attr.unit ?? rule.unit ?? '';
          const observed = `${val}${unitStr ? ` ${unitStr}` : ''}`;
          if (tooLow || tooHigh) {
            shaclFindings.push({
              id: `F-${shaclFindings.length + 1}`,
              status: 'violation',
              ruleId: rule.id,
              shapeIri: rule.shapeIri,
              targetClassIri: rule.targetClassIri,
              focusNodeIri: inst.iri,
              focusNodeLabel: inst.label,
              propertyIri: rule.propertyIri,
              constraintKind: rule.kind,
              observedValue: observed,
              message: `${inst.label} has ${rule.propertyLabel} ${observed}, violating ${rule.message}`,
              remediation: `Bring ${inst.label}'s ${rule.propertyLabel} within the allowed bound (${rule.message}).`,
              ruleSentenceId: rule.sourceSentenceId,
              instanceSentenceId: attr.sourceSentenceId,
            });
          } else {
            shaclFindings.push({
              id: `F-${shaclFindings.length + 1}`,
              status: 'pass',
              ruleId: rule.id,
              shapeIri: rule.shapeIri,
              targetClassIri: rule.targetClassIri,
              focusNodeIri: inst.iri,
              focusNodeLabel: inst.label,
              propertyIri: rule.propertyIri,
              constraintKind: rule.kind,
              observedValue: observed,
              message: `${inst.label} conforms (${rule.propertyLabel} = ${observed}).`,
              remediation: 'No action required.',
              ruleSentenceId: rule.sourceSentenceId,
              instanceSentenceId: attr.sourceSentenceId,
            });
          }
        }
        continue;
      }

      if (rule.kind === 'in' && rule.inValues) {
        const attrs = inst.attributes.filter((a) => a.propertyIri === rule.propertyIri);
        if (attrs.length === 0) {
          shaclFindings.push({
            id: `F-${shaclFindings.length + 1}`,
            status: 'violation',
            ruleId: rule.id,
            shapeIri: rule.shapeIri,
            targetClassIri: rule.targetClassIri,
            focusNodeIri: inst.iri,
            focusNodeLabel: inst.label,
            propertyIri: rule.propertyIri,
            constraintKind: 'in',
            observedValue: null,
            message: `${inst.label} has no ${rule.propertyLabel} value; expected one of ${rule.inValues.join(', ')}.`,
            remediation: `Set ${inst.label}'s ${rule.propertyLabel} to one of: ${rule.inValues.join(', ')}.`,
            ruleSentenceId: rule.sourceSentenceId,
            instanceSentenceId: instSentenceId,
          });
          continue;
        }
        const allowedLower = new Set(rule.inValues.map((v) => v.toLowerCase()));
        for (const attr of attrs) {
          const ok = allowedLower.has(attr.value.toLowerCase());
          shaclFindings.push({
            id: `F-${shaclFindings.length + 1}`,
            status: ok ? 'pass' : 'violation',
            ruleId: rule.id,
            shapeIri: rule.shapeIri,
            targetClassIri: rule.targetClassIri,
            focusNodeIri: inst.iri,
            focusNodeLabel: inst.label,
            propertyIri: rule.propertyIri,
            constraintKind: 'in',
            observedValue: attr.value,
            message: ok
              ? `${inst.label} conforms (${rule.propertyLabel} = "${attr.value}").`
              : `${inst.label} has ${rule.propertyLabel} "${attr.value}", which is not in (${rule.inValues.join(', ')}).`,
            remediation: ok
              ? 'No action required.'
              : `Change ${inst.label}'s ${rule.propertyLabel} to one of: ${rule.inValues.join(', ')}.`,
            ruleSentenceId: rule.sourceSentenceId,
            instanceSentenceId: attr.sourceSentenceId,
          });
        }
        continue;
      }

      if (rule.kind === 'pattern' && rule.pattern) {
        const attrs = inst.attributes.filter((a) => a.propertyIri === rule.propertyIri);
        const re = new RegExp(rule.pattern);
        if (attrs.length === 0) {
          shaclFindings.push({
            id: `F-${shaclFindings.length + 1}`,
            status: 'violation',
            ruleId: rule.id,
            shapeIri: rule.shapeIri,
            targetClassIri: rule.targetClassIri,
            focusNodeIri: inst.iri,
            focusNodeLabel: inst.label,
            propertyIri: rule.propertyIri,
            constraintKind: 'pattern',
            observedValue: null,
            message: `${inst.label} is missing a required ${rule.propertyLabel}.`,
            remediation: `Add "${inst.classLabel} ${inst.label} has ${rule.propertyLabel} contact@example.com."`,
            ruleSentenceId: rule.sourceSentenceId,
            instanceSentenceId: instSentenceId,
          });
          continue;
        }
        for (const attr of attrs) {
          const ok = re.test(attr.value);
          shaclFindings.push({
            id: `F-${shaclFindings.length + 1}`,
            status: ok ? 'pass' : 'violation',
            ruleId: rule.id,
            shapeIri: rule.shapeIri,
            targetClassIri: rule.targetClassIri,
            focusNodeIri: inst.iri,
            focusNodeLabel: inst.label,
            propertyIri: rule.propertyIri,
            constraintKind: 'pattern',
            observedValue: attr.value,
            message: ok
              ? `${inst.label} conforms (${rule.propertyLabel} matches required pattern).`
              : `${inst.label} has invalid ${rule.propertyLabel} "${attr.value}".`,
            remediation: ok
              ? 'No action required.'
              : `Replace "${attr.value}" with a valid ${rule.propertyLabel} value.`,
            ruleSentenceId: rule.sourceSentenceId,
            instanceSentenceId: attr.sourceSentenceId,
          });
        }
        continue;
      }

      if (rule.kind === 'minCount' || rule.kind === 'maxCount') {
        // Count matching outgoing links, incoming links from target range class, or matching datatype attributes
        const rangeClassIri = propMeta?.rangeIri ?? null;
        const matchingLinks = relations.filter((r) => {
          if (r.subjectIri === inst.iri && r.predicateIri === rule.propertyIri) return true;
          if (rangeClassIri) {
            if (r.subjectIri === inst.iri) {
              const targetInst = instances.get(r.objectIri);
              if (targetInst && isSubclassOrSame(targetInst.classIri, rangeClassIri)) return true;
            }
            if (r.objectIri === inst.iri) {
              const sourceInst = instances.get(r.subjectIri);
              if (sourceInst && isSubclassOrSame(sourceInst.classIri, rangeClassIri)) return true;
            }
          }
          return false;
        });
        const attrCount = inst.attributes.filter((a) => a.propertyIri === rule.propertyIri).length;
        const totalObserved = matchingLinks.length + attrCount;
        const ok =
          rule.kind === 'minCount'
            ? totalObserved >= (rule.minCount ?? 1)
            : totalObserved <= (rule.maxCount ?? 1);

        shaclFindings.push({
          id: `F-${shaclFindings.length + 1}`,
          status: ok ? 'pass' : 'violation',
          ruleId: rule.id,
          shapeIri: rule.shapeIri,
          targetClassIri: rule.targetClassIri,
          focusNodeIri: inst.iri,
          focusNodeLabel: inst.label,
          propertyIri: rule.propertyIri,
          constraintKind: rule.kind,
          observedValue: `${totalObserved} link${totalObserved === 1 ? '' : 's'}`,
          message: ok
            ? `${inst.label} conforms (${totalObserved} matching link${totalObserved === 1 ? '' : 's'}).`
            : `${inst.label} has ${totalObserved} link(s) for ${rule.propertyLabel}; ${rule.message}`,
          remediation: ok
            ? 'No action required.'
            : `Link ${inst.label} to a ${rangeClassIri ? rangeClassIri.replace(/^sbx:/, '') : 'target entity'} to satisfy ${rule.shapeIri}.`,
          ruleSentenceId: rule.sourceSentenceId,
          instanceSentenceId: instSentenceId,
        });
      }
    }
  }

  /* ── Pass 4: Serialize W3C Turtle (.ttl) ── */
  const { turtle, tripleCount } = serializeOntologyToTurtle(
    classList,
    propertyList,
    instanceList,
    relations,
    shaclRules,
  );

  /* ── Pass 5: Build Cytoscape-compatible graph projection ── */
  const graph = buildSandboxGraph(classList, instanceList, relations);

  const shaclViolationCount = shaclFindings.filter((f) => f.status === 'violation').length;
  const shaclPassCount = shaclFindings.filter((f) => f.status === 'pass').length;

  return {
    status: 'ok',
    error: null,
    sentences,
    classes: classList,
    properties: propertyList,
    instances: instanceList,
    relations,
    shaclRules,
    shaclFindings,
    turtle,
    graph,
    stats: {
      sentenceCount: sentences.length,
      classCount: classList.length,
      propertyCount: propertyList.length,
      instanceCount: instanceList.length,
      relationCount: relations.length,
      shaclRuleCount: shaclRules.length,
      shaclViolationCount,
      shaclPassCount,
      tripleCount,
    },
  };
}

/* ------------------------------------------------------------------ *
 * W3C Turtle serializer
 * ------------------------------------------------------------------ */

function serializeOntologyToTurtle(
  classes: ExtractedClass[],
  properties: ExtractedProperty[],
  instances: ExtractedInstance[],
  relations: ExtractedRelation[],
  shaclRules: ExtractedShaclRule[],
): { turtle: string; tripleCount: number } {
  const lines: string[] = [];
  let tripleCount = 0;

  lines.push(`@prefix rdf:  <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .`);
  lines.push(`@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .`);
  lines.push(`@prefix owl:  <http://www.w3.org/2002/07/owl#> .`);
  lines.push(`@prefix xsd:  <http://www.w3.org/2001/XMLSchema#> .`);
  lines.push(`@prefix sh:   <http://www.w3.org/ns/shacl#> .`);
  lines.push(`@prefix sbx:  <${SANDBOX_NAMESPACE}> .`);
  lines.push('');
  lines.push(`<${SANDBOX_NAMESPACE}ontology> a owl:Ontology ;`);
  lines.push(`    rdfs:label "Client-Side Sandbox Ontology" .`);
  tripleCount += 2;

  if (classes.length > 0) {
    lines.push('');
    lines.push('# ── Classes & Taxonomy (OWL / RDFS) ──────────────────────────');
    for (const c of classes) {
      const clauses = [`a owl:Class`, `rdfs:label "${escapeTurtleString(c.label)}"`];
      tripleCount += 2;
      if (c.parentIri) {
        clauses.push(`rdfs:subClassOf ${c.parentIri}`);
        tripleCount += 1;
      }
      lines.push(`${c.iri} ${clauses.join(' ;\n    ')} .`);
    }
  }

  if (properties.length > 0) {
    lines.push('');
    lines.push('# ── Properties (Object & Datatype) ──────────────────────────');
    for (const p of properties) {
      const owlType = p.kind === 'object' ? 'owl:ObjectProperty' : 'owl:DatatypeProperty';
      const clauses = [`a ${owlType}`, `rdfs:label "${escapeTurtleString(p.label)}"`];
      tripleCount += 2;
      if (p.domainIri) {
        clauses.push(`rdfs:domain ${p.domainIri}`);
        tripleCount += 1;
      }
      if (p.rangeIri) {
        clauses.push(`rdfs:range ${p.rangeIri}`);
        tripleCount += 1;
      } else if (p.datatype) {
        clauses.push(`rdfs:range ${p.datatype}`);
        tripleCount += 1;
      }
      lines.push(`${p.iri} ${clauses.join(' ;\n    ')} .`);
    }
  }

  if (shaclRules.length > 0) {
    lines.push('');
    lines.push('# ── Synthesized SHACL Shapes ────────────────────────────────');
    const byShape = new Map<string, ExtractedShaclRule[]>();
    for (const r of shaclRules) {
      const list = byShape.get(r.shapeIri) ?? [];
      list.push(r);
      byShape.set(r.shapeIri, list);
    }
    for (const [shapeIri, rules] of byShape.entries()) {
      const targetClass = rules[0].targetClassIri;
      lines.push(`${shapeIri} a sh:NodeShape ;`);
      lines.push(`    sh:targetClass ${targetClass} ;`);
      tripleCount += 2;
      rules.forEach((r, idx) => {
        const inner: string[] = [`sh:path ${r.propertyIri}`];
        tripleCount += 1;
        if (r.minCount !== undefined) {
          inner.push(`sh:minCount ${r.minCount}`);
          tripleCount += 1;
        }
        if (r.maxCount !== undefined) {
          inner.push(`sh:maxCount ${r.maxCount}`);
          tripleCount += 1;
        }
        if (r.minInclusive !== undefined) {
          inner.push(`sh:minInclusive ${r.minInclusive}`);
          tripleCount += 1;
        }
        if (r.maxInclusive !== undefined) {
          inner.push(`sh:maxInclusive ${r.maxInclusive}`);
          tripleCount += 1;
        }
        if (r.inValues && r.inValues.length > 0) {
          inner.push(`sh:in ( ${r.inValues.map((v) => `"${escapeTurtleString(v)}"`).join(' ')} )`);
          tripleCount += 1;
        }
        if (r.pattern) {
          inner.push(`sh:pattern "${escapeTurtleString(r.pattern)}"`);
          tripleCount += 1;
        }
        if (r.datatype) {
          inner.push(`sh:datatype ${r.datatype}`);
          tripleCount += 1;
        }
        inner.push(`sh:message "${escapeTurtleString(r.message)}"`);
        tripleCount += 1;
        const terminator = idx === rules.length - 1 ? ' .' : ' ;';
        lines.push(`    sh:property [ ${inner.join(' ; ')} ]${terminator}`);
      });
    }
  }

  if (instances.length > 0) {
    lines.push('');
    lines.push('# ── Named Individuals & Assertions ──────────────────────────');
    for (const inst of instances) {
      const clauses = [
        `a owl:NamedIndividual, ${inst.classIri}`,
        `rdfs:label "${escapeTurtleString(inst.label)}"`,
      ];
      tripleCount += 3;
      for (const attr of inst.attributes) {
        const lit =
          attr.datatype === 'xsd:integer' || attr.datatype === 'xsd:decimal' || attr.datatype === 'xsd:boolean'
            ? attr.value
            : `"${escapeTurtleString(attr.value)}"^^${attr.datatype}`;
        clauses.push(`${attr.propertyIri} ${lit}`);
        tripleCount += 1;
      }
      const outRels = relations.filter((r) => r.subjectIri === inst.iri);
      for (const rel of outRels) {
        clauses.push(`${rel.predicateIri} ${rel.objectIri}`);
        tripleCount += 1;
      }
      lines.push(`${inst.iri} ${clauses.join(' ;\n    ')} .`);
    }
  }

  const classRels = relations.filter((r) => r.subjectKind === 'class');
  if (classRels.length > 0) {
    lines.push('');
    lines.push('# ── Class-Level Relationships ───────────────────────────────');
    for (const rel of classRels) {
      lines.push(`${rel.subjectIri} ${rel.predicateIri} ${rel.objectIri} .`);
      tripleCount += 1;
    }
  }

  return { turtle: `${lines.join('\n')}\n`, tripleCount };
}

/* ------------------------------------------------------------------ *
 * Graph projection for Cytoscape GraphCanvas
 * ------------------------------------------------------------------ */

function buildSandboxGraph(
  classes: ExtractedClass[],
  instances: ExtractedInstance[],
  relations: ExtractedRelation[],
): { nodes: SandboxGraphNode[]; edges: SandboxGraphEdge[] } {
  const nodes: SandboxGraphNode[] = [];
  const edges: SandboxGraphEdge[] = [];
  const nodeIds = new Set<string>();

  for (const c of classes) {
    if (nodeIds.has(c.iri)) continue;
    nodeIds.add(c.iri);
    nodes.push({
      id: c.iri,
      label: c.label,
      kind: 'class',
      module: c.moduleKey,
      glyph: makeGlyph(c.label),
      size: 38,
      iri: c.iri,
      parentOrType: c.parentIri,
      sourceSentenceIds: c.sourceSentenceIds,
    });
  }

  for (const c of classes) {
    if (c.parentIri && nodeIds.has(c.parentIri)) {
      edges.push({
        id: `${c.iri}->subClassOf->${c.parentIri}`,
        source: c.iri,
        target: c.parentIri,
        label: '⊑',
        kind: 'subclass',
      });
    }
  }

  for (const inst of instances) {
    if (nodeIds.has(inst.iri)) continue;
    nodeIds.add(inst.iri);
    nodes.push({
      id: inst.iri,
      label: inst.label,
      kind: 'instance',
      module: inst.moduleKey,
      glyph: makeGlyph(inst.label),
      size: 28,
      iri: inst.iri,
      parentOrType: inst.classIri,
      sourceSentenceIds: inst.sourceSentenceIds,
    });
    if (nodeIds.has(inst.classIri)) {
      edges.push({
        id: `${inst.iri}->rdf:type->${inst.classIri}`,
        source: inst.iri,
        target: inst.classIri,
        label: 'rdf:type',
        kind: 'type',
      });
    }
  }

  for (const rel of relations) {
    if (nodeIds.has(rel.subjectIri) && nodeIds.has(rel.objectIri)) {
      edges.push({
        id: rel.id,
        source: rel.subjectIri,
        target: rel.objectIri,
        label: rel.predicateLabel,
        kind: 'relation',
      });
    }
  }

  return { nodes, edges };
}
