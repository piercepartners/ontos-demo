import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { describe, expect, it } from 'vitest';
import {
  extractOntologyFromText,
  MAX_INPUT_CHARS,
  MAX_SENTENCES,
  SANDBOX_PRESETS,
  toCamelCase,
  toInstanceSlug,
  toPascalCase,
} from '../textToOntology';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Client-Side Text-to-Ontology Sandbox (AT-7)', () => {
  describe('Refusal & safety boundaries', () => {
    it('refuses empty and whitespace-only input with zero triples', () => {
      for (const raw of ['', '   ', '\n\t  \n']) {
        const res = extractOntologyFromText(raw);
        expect(res.status).toBe('empty');
        expect(res.error).toBeTruthy();
        expect(res.stats.tripleCount).toBe(0);
        expect(res.turtle).toBe('');
        expect(res.graph.nodes).toHaveLength(0);
      }
    });

    it('refuses input exceeding MAX_INPUT_CHARS without hanging', () => {
      const huge = 'Every Asset is a type of Entity.\n'.repeat(Math.ceil(MAX_INPUT_CHARS / 20) + 10);
      expect(huge.length).toBeGreaterThan(MAX_INPUT_CHARS);
      const res = extractOntologyFromText(huge);
      expect(res.status).toBe('too_large');
      expect(res.error).toContain('12,000');
      expect(res.stats.tripleCount).toBe(0);
    });

    it('refuses input exceeding MAX_SENTENCES', () => {
      const lines = Array.from({ length: MAX_SENTENCES + 5 }, (_, i) => `Asset Item-${i + 1} has status Active.`);
      const res = extractOntologyFromText(lines.join('\n'));
      expect(res.status).toBe('too_many_sentences');
      expect(res.stats.tripleCount).toBe(0);
    });

    it('safely escapes quotes, backslashes, and angle brackets in Turtle literals and IRIs', () => {
      const adversarial = 'Vendor Bad"Co\\<script> has status "Weird\\Value" <tag>.';
      const res = extractOntologyFromText(adversarial);
      expect(res.status).toBe('ok');
      expect(res.turtle).toContain('@prefix sbx:');
      // IRIs must never contain raw spaces, quotes, or angle brackets
      for (const inst of res.instances) {
        expect(inst.iri).not.toMatch(/[\s"<>\\]/);
      }
      for (const cls of res.classes) {
        expect(cls.iri).not.toMatch(/[\s"<>\\]/);
      }
      // Escaped quotes/backslashes inside Turtle string literals
      expect(res.turtle).toContain('\\"');
      expect(res.turtle).toContain('\\\\');
    });

    it('stays 100% browser-local with zero fetch calls, zero process.env reads, and zero api/ imports', () => {
      const src = fs.readFileSync(path.resolve(__dirname, '../textToOntology.ts'), 'utf8');
      expect(src).not.toMatch(/\bfetch\s*\(/);
      expect(src).not.toMatch(/process\.env/);
      expect(src).not.toMatch(/from\s+['"][^'"]*api\//);
    });
  });

  describe('Deterministic extraction, SHACL synthesis, and RDFS subclass inheritance', () => {
    it('normalizes class, property, and instance slugs deterministically', () => {
      expect(toPascalCase('Cold Chain Zones')).toBe('ColdChainZone');
      expect(toPascalCase('Facilities')).toBe('Facility');
      expect(toCamelCase('start date')).toBe('startDate');
      expect(toInstanceSlug('WH-Dublin / North')).toBe('WH-Dublin-North');
    });

    it('produces byte-identical output on repeated runs', () => {
      const input = SANDBOX_PRESETS[0].text;
      const first = extractOntologyFromText(input);
      const second = extractOntologyFromText(input);
      expect(first).toEqual(second);
    });

    it('constructs OWL taxonomy, properties, SHACL shapes, and detects live violations on all 4 presets', () => {
      expect(SANDBOX_PRESETS.length).toBe(4);

      for (const preset of SANDBOX_PRESETS) {
        const res = extractOntologyFromText(preset.text);
        expect(res.status, preset.id).toBe('ok');
        expect(res.stats.classCount, preset.id).toBeGreaterThanOrEqual(3);
        expect(res.stats.propertyCount, preset.id).toBeGreaterThanOrEqual(2);
        expect(res.stats.instanceCount, preset.id).toBeGreaterThanOrEqual(3);
        expect(res.stats.shaclRuleCount, preset.id).toBeGreaterThanOrEqual(2);
        expect(res.stats.tripleCount, preset.id).toBeGreaterThan(20);
        expect(res.turtle, preset.id).toContain('a owl:Ontology');
        expect(res.turtle, preset.id).toContain('a owl:Class');
        expect(res.turtle, preset.id).toContain('a sh:NodeShape');
        expect(res.turtle, preset.id).toContain('a owl:NamedIndividual');
        expect(res.graph.nodes.length, preset.id).toBeGreaterThanOrEqual(6);
        expect(res.graph.edges.length, preset.id).toBeGreaterThanOrEqual(4);
      }

      // Preset 1: Cold-Chain — Zone-B4 (7.8 C) violates [2, 6] C, Zone-R2 (4.1 C) passes
      const cold = extractOntologyFromText(SANDBOX_PRESETS[0].text);
      expect(cold.classes.find((c) => c.iri === 'sbx:ColdChainZone')?.parentIri).toBe('sbx:StorageZone');
      expect(cold.classes.find((c) => c.iri === 'sbx:StorageZone')?.parentIri).toBe('sbx:FacilityAsset');
      const b4Violation = cold.shaclFindings.find(
        (f) => f.focusNodeLabel === 'Zone-B4' && f.status === 'violation',
      );
      expect(b4Violation).toBeDefined();
      expect(b4Violation?.observedValue).toContain('7.8');
      const r2Pass = cold.shaclFindings.find(
        (f) => f.focusNodeLabel === 'Zone-R2' && f.constraintKind === 'range' && f.status === 'pass',
      );
      expect(r2Pass).toBeDefined();

      // Preset 2: Procurement — INV-819 missing Contract, Solis Freight invalid status + missing email
      const proc = extractOntologyFromText(SANDBOX_PRESETS[1].text);
      expect(
        proc.shaclFindings.some((f) => f.focusNodeLabel === 'INV-819' && f.status === 'violation'),
      ).toBe(true);
      expect(
        proc.shaclFindings.some(
          (f) => f.focusNodeLabel === 'Solis Freight' && f.constraintKind === 'in' && f.status === 'violation',
        ),
      ).toBe(true);
      expect(
        proc.shaclFindings.some(
          (f) => f.focusNodeLabel === 'Northwind Supply' && f.constraintKind === 'pattern' && f.status === 'pass',
        ),
      ).toBe(true);

      // Preset 3: Biorepository — SMP-309 missing Custodian, FRZ-02 conforms at -79.4 C
      const bio = extractOntologyFromText(SANDBOX_PRESETS[2].text);
      expect(
        bio.shaclFindings.some((f) => f.focusNodeLabel === 'SMP-309' && f.status === 'violation'),
      ).toBe(true);
      expect(
        bio.shaclFindings.some((f) => f.focusNodeLabel === 'FRZ-02' && f.status === 'pass'),
      ).toBe(true);

      // Preset 4: Cloud Governance — PaymentService inherits ProductionService SHACL rules via rdfs:subClassOf
      const cloud = extractOntologyFromText(SANDBOX_PRESETS[3].text);
      expect(
        cloud.shaclFindings.some(
          (f) =>
            f.focusNodeLabel === 'LedgerAPI' &&
            f.targetClassIri === 'sbx:ProductionService' &&
            f.status === 'pass',
        ),
      ).toBe(true);
      expect(
        cloud.shaclFindings.some((f) => f.focusNodeLabel === 'AnalyticsDB' && f.status === 'violation'),
      ).toBe(true);
    });
  });
});
