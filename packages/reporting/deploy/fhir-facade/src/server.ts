import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { EhrbaseClient, objectUid } from './ehrbaseClient.js';
import { mapEuFlatToP1 } from './mapEuFlatToP1.js';

const PORT = Number(process.env.PORT || 8080);
const EHRBASE_URL = (
  process.env.EHRBASE_URL || 'https://imaging-openehr.fly.dev/ehrbase'
).replace(/\/$/, '');
const PUBLIC_FHIR_BASE = (
  process.env.PUBLIC_FHIR_BASE || 'https://imaging-fhir.fly.dev/fhir'
).replace(/\/$/, '');

const ehr = new EhrbaseClient(EHRBASE_URL);
const app = new Hono().basePath('/fhir');

app.use(
  '*',
  cors({
    origin: '*',
    allowMethods: ['GET', 'OPTIONS', 'HEAD'],
    allowHeaders: ['Accept', 'Content-Type'],
  })
);

app.get('/health', (c) =>
  c.json({ ok: true, ehrbaseUrl: EHRBASE_URL, fhirBase: PUBLIC_FHIR_BASE })
);

app.get('/metadata', (c) =>
  c.json({
    resourceType: 'CapabilityStatement',
    status: 'active',
    date: new Date().toISOString(),
    kind: 'instance',
    fhirVersion: '4.0.1',
    format: ['json', 'application/fhir+json'],
    rest: [
      {
        mode: 'server',
        documentation:
          'Read-only P1 HL7 EU Imaging Report facade over openEHR (Imaging report EU 2).',
        resource: [
          {
            type: 'DiagnosticReport',
            interaction: [{ code: 'read' }, { code: 'search-type' }],
          },
          {
            type: 'DocumentReference',
            interaction: [{ code: 'read' }, { code: 'search-type' }],
          },
          {
            type: 'Composition',
            interaction: [{ code: 'read' }],
            operation: [
              {
                name: 'document',
                definition:
                  'http://hl7.org/fhir/OperationDefinition/Composition-document',
              },
            ],
          },
        ],
      },
    ],
  })
);

async function loadP1(idParam: string) {
  const id = objectUid(decodeURIComponent(idParam));
  const found = await ehr.findComposition(id);
  if (!found) return null;
  const flat = await ehr.getCompositionFlat(found.ehrId, found.compositionUid);
  return mapEuFlatToP1(flat, found.compositionUid, {
    fhirBase: PUBLIC_FHIR_BASE,
  });
}

app.get('/DiagnosticReport/:id', async (c) => {
  try {
    const p1 = await loadP1(c.req.param('id'));
    if (!p1) return c.json({ resourceType: 'OperationOutcome', issue: [{ severity: 'error', code: 'not-found', diagnostics: 'Composition not found' }] }, 404);
    return c.json(p1.diagnosticReport, 200, {
      'Content-Type': 'application/fhir+json',
    });
  } catch (err) {
    return c.json(
      {
        resourceType: 'OperationOutcome',
        issue: [
          {
            severity: 'error',
            code: 'exception',
            diagnostics: err instanceof Error ? err.message : String(err),
          },
        ],
      },
      500
    );
  }
});

app.get('/DiagnosticReport', async (c) => {
  const identifier = c.req.query('identifier') || '';
  const id = objectUid(identifier.includes('|') ? identifier.split('|').pop()! : identifier);
  if (!id) {
    return c.json(
      {
        resourceType: 'Bundle',
        type: 'searchset',
        total: 0,
        entry: [],
      },
      200,
      { 'Content-Type': 'application/fhir+json' }
    );
  }
  try {
    const p1 = await loadP1(id);
    if (!p1) {
      return c.json(
        { resourceType: 'Bundle', type: 'searchset', total: 0, entry: [] },
        200,
        { 'Content-Type': 'application/fhir+json' }
      );
    }
    return c.json(
      {
        resourceType: 'Bundle',
        type: 'searchset',
        total: 1,
        entry: [
          {
            fullUrl: `${PUBLIC_FHIR_BASE}/DiagnosticReport/${p1.objectUid}`,
            resource: p1.diagnosticReport,
          },
        ],
      },
      200,
      { 'Content-Type': 'application/fhir+json' }
    );
  } catch (err) {
    return c.json(
      {
        resourceType: 'OperationOutcome',
        issue: [
          {
            severity: 'error',
            code: 'exception',
            diagnostics: err instanceof Error ? err.message : String(err),
          },
        ],
      },
      500
    );
  }
});

app.get('/DocumentReference/:id', async (c) => {
  try {
    const raw = c.req.param('id');
    const id = objectUid(raw.replace(/^docref-/, ''));
    const p1 = await loadP1(id);
    if (!p1) return c.json({ resourceType: 'OperationOutcome', issue: [{ severity: 'error', code: 'not-found' }] }, 404);
    return c.json(p1.documentReference, 200, {
      'Content-Type': 'application/fhir+json',
    });
  } catch (err) {
    return c.json(
      {
        resourceType: 'OperationOutcome',
        issue: [
          {
            severity: 'error',
            code: 'exception',
            diagnostics: err instanceof Error ? err.message : String(err),
          },
        ],
      },
      500
    );
  }
});

app.get('/DocumentReference', async (c) => {
  const identifier = c.req.query('identifier') || '';
  const id = objectUid(identifier.includes('|') ? identifier.split('|').pop()! : identifier);
  if (!id) {
    return c.json({ resourceType: 'Bundle', type: 'searchset', total: 0, entry: [] });
  }
  const p1 = await loadP1(id);
  if (!p1) {
    return c.json({ resourceType: 'Bundle', type: 'searchset', total: 0, entry: [] });
  }
  return c.json(
    {
      resourceType: 'Bundle',
      type: 'searchset',
      total: 1,
      entry: [{ resource: p1.documentReference }],
    },
    200,
    { 'Content-Type': 'application/fhir+json' }
  );
});

app.get('/Composition/:id/$document', async (c) => {
  try {
    const p1 = await loadP1(c.req.param('id'));
    if (!p1) {
      return c.json(
        {
          resourceType: 'OperationOutcome',
          issue: [
            {
              severity: 'error',
              code: 'not-found',
              diagnostics: 'Composition not found in EHRbase',
            },
          ],
        },
        404
      );
    }
    return c.json(p1.bundle, 200, {
      'Content-Type': 'application/fhir+json',
      'Content-Disposition': `attachment; filename="imaging-report-${p1.objectUid}.json"`,
    });
  } catch (err) {
    return c.json(
      {
        resourceType: 'OperationOutcome',
        issue: [
          {
            severity: 'error',
            code: 'exception',
            diagnostics: err instanceof Error ? err.message : String(err),
          },
        ],
      },
      500
    );
  }
});

app.get('/Composition/:id', async (c) => {
  try {
    const p1 = await loadP1(c.req.param('id'));
    if (!p1) return c.json({ resourceType: 'OperationOutcome', issue: [{ severity: 'error', code: 'not-found' }] }, 404);
    return c.json(p1.composition, 200, {
      'Content-Type': 'application/fhir+json',
    });
  } catch (err) {
    return c.json(
      {
        resourceType: 'OperationOutcome',
        issue: [
          {
            severity: 'error',
            code: 'exception',
            diagnostics: err instanceof Error ? err.message : String(err),
          },
        ],
      },
      500
    );
  }
});

import { serve } from '@hono/node-server';

console.info(
  `[@slicer-hub/imaging-fhir] listening :${PORT} ehrbase=${EHRBASE_URL}`
);

serve({ fetch: app.fetch, port: PORT });
