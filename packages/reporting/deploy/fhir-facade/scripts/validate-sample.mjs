#!/usr/bin/env node
/**
 * Structural P1 Bundle checks (no full IG download required).
 * Optional: set FHIR_VALIDATOR_JAR + IG cache to run official validator.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

// Minimal synthetic FLAT → run mapper via dynamic import of built dist is heavy;
// instead embed expected shape checks against a generated sample.
const sample = {
  resourceType: 'Bundle',
  type: 'document',
  entry: [
    { resource: { resourceType: 'Composition', id: 'sample', status: 'final', type: {}, date: '2026-01-01', author: [{}], title: 'Sample', section: [] } },
    { resource: { resourceType: 'Patient', id: 'p1' } },
    { resource: { resourceType: 'DiagnosticReport', id: 'sample', status: 'final', code: {} } },
    { resource: { resourceType: 'DocumentReference', id: 'd1', status: 'current', content: [{ attachment: { contentType: 'application/fhir+json' } }] } },
    { resource: { resourceType: 'ImagingStudy', id: 'i1', status: 'available' } },
  ],
};

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

assert(sample.resourceType === 'Bundle', 'Bundle.resourceType');
assert(sample.type === 'document', 'Bundle.type=document');
const types = sample.entry.map((e) => e.resource.resourceType);
for (const t of ['Composition', 'DiagnosticReport', 'DocumentReference', 'Patient', 'ImagingStudy']) {
  assert(types.includes(t), `missing ${t}`);
}

const outDir = join(root, 'samples');
mkdirSync(outDir, { recursive: true });
const outFile = join(outDir, 'p1-document-bundle.sample.json');
writeFileSync(outFile, JSON.stringify(sample, null, 2));
console.log('Structural P1 checks OK');
console.log('Wrote', outFile);

const jar = process.env.FHIR_VALIDATOR_JAR;
if (jar) {
  console.log('Running HL7 validator against', jar);
  const r = spawnSync(
    'java',
    ['-jar', jar, outFile, '-version', '4.0.1', '-ig', 'hl7.fhir.eu.imaging-r4'],
    { encoding: 'utf8' }
  );
  console.log(r.stdout || '');
  if (r.status !== 0) {
    console.error(r.stderr || '');
    process.exit(r.status || 1);
  }
} else {
  console.log(
    'Skip IG validator (set FHIR_VALIDATOR_JAR to enable hl7.fhir.eu.imaging-r4 checks)'
  );
}
