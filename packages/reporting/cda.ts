/**
 * Fetch/map CDA ClinicalDocuments and Sync AppState → XDS (Provide & Register).
 */
import seedCda from './deploy/xdstools/seed-cda.example.json';
import type { AppState, ReportSnapshot } from './hub';
import type { ReportMeasurement } from './seg-catalog';

export const DEFAULT_XDS_URL = 'https://imaging-xds.fly.dev/xdstools6';

export type CdaSeries = {
  seriesInstanceUid: string;
  seriesDescription?: string;
  modality?: string;
};

export type CdaRef = {
  kind: string;
  id: string;
  label?: string;
  value?: string;
  units?: string;
  segmentLabel?: string;
};

export type CdaReport = {
  documentUniqueId: string;
  repositoryUniqueId: string;
  patientId: string;
  title: string;
  studyName: string;
  studyDate: string;
  modality: string;
  targetBodySite: string;
  clinicalIndication: string;
  findings: string;
  impression: string;
  clinicalSummary: string;
  studyUid: string;
  series: CdaSeries[];
  measurements: CdaRef[];
  keyImages: CdaRef[];
  /** Raw ClinicalDocument XML (for re-sync / display). */
  xml: string;
};

export type CdaSeedDemo = {
  xdsBaseUrl: string;
  registrySimId?: string;
  repositorySimId?: string;
  systemConfigName?: string;
  patientId?: string;
  patientIdShort?: string;
  documentUniqueId?: string;
  repositoryUniqueId?: string;
  provideAndRegisterPath?: string;
  studyUid?: string;
  ctSeriesUid?: string;
  segSeriesUid?: string;
  dicomwebRoot?: string;
  ctS3Prefix?: string;
  segS3Prefix?: string;
};

function seedDefaults(): CdaSeedDemo {
  return seedCda as CdaSeedDemo;
}

export function resolveXdsUrl(location: Location = window.location): string {
  try {
    const q = new URL(location.href).searchParams.get('xdsUrl');
    if (q) return q.replace(/\/$/, '');
  } catch {
    /* ignore */
  }
  const fromSeed = String(seedDefaults().xdsBaseUrl || '').trim();
  return (fromSeed || DEFAULT_XDS_URL).replace(/\/$/, '');
}

function resolveDocumentTarget(location: Location = window.location): {
  documentUniqueId: string;
  patientId: string;
  repositorySimId: string;
  registrySimId: string;
} {
  const demo = seedDefaults();
  let documentUniqueId = '';
  let patientId = demo.patientId || '';
  try {
    const params = new URL(location.href).searchParams;
    documentUniqueId =
      params.get('documentUniqueId')?.trim() || demo.documentUniqueId || '';
    patientId = params.get('patientId')?.trim() || patientId;
  } catch {
    documentUniqueId = demo.documentUniqueId || '';
  }
  return {
    documentUniqueId,
    patientId,
    repositorySimId: demo.repositorySimId || 'default__testrepo',
    registrySimId: demo.registrySimId || 'default__testreg',
  };
}

function escapeXml(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function textContent(el: Element | null): string {
  return (el?.textContent || '').replace(/\s+/g, ' ').trim();
}

function paragraphById(doc: Document, id: string): string {
  const el =
    doc.querySelector(`paragraph[ID="${id}"]`) ||
    doc.querySelector(`*[ID="${id}"]`);
  const raw = textContent(el);
  const stripped = raw.replace(/^[^:]+:\s*/, '');
  return stripped || raw;
}

/** Parse ClinicalDocument XML into CdaReport fields. */
export function mapCdaXml(
  xml: string,
  meta?: Partial<CdaReport>
): CdaReport {
  const demo = seedDefaults();
  let doc: Document | null = null;
  try {
    doc = new DOMParser().parseFromString(xml, 'application/xml');
  } catch {
    doc = null;
  }
  const parseErr = doc?.querySelector('parsererror');
  const title =
    (!parseErr && textContent(doc?.querySelector('title') || null)) ||
    'Imaging examination result (CDA)';
  const studyName =
    (!parseErr && paragraphById(doc!, 'studyName')) ||
    meta?.studyName ||
    'Imaging examination';
  const findings = (!parseErr && paragraphById(doc!, 'findings')) || '';
  const impression = (!parseErr && paragraphById(doc!, 'impression')) || '';
  const clinicalSummary =
    (!parseErr && paragraphById(doc!, 'summary')) || '';
  const clinicalIndication =
    (!parseErr && paragraphById(doc!, 'indication')) || '';
  const modality = (!parseErr && paragraphById(doc!, 'modality')) || 'CT';
  const targetBodySite =
    (!parseErr && paragraphById(doc!, 'bodySite')) || 'Liver';
  const studyUid =
    (!parseErr && paragraphById(doc!, 'studyUid')) ||
    meta?.studyUid ||
    demo.studyUid ||
    '';

  return {
    documentUniqueId: meta?.documentUniqueId || '',
    repositoryUniqueId: meta?.repositoryUniqueId || demo.repositoryUniqueId || '',
    patientId: meta?.patientId || demo.patientId || '',
    title,
    studyName,
    studyDate: meta?.studyDate || '',
    modality,
    targetBodySite,
    clinicalIndication,
    findings,
    impression,
    clinicalSummary,
    studyUid,
    series: meta?.series || [
      {
        seriesInstanceUid: demo.ctSeriesUid || '',
        modality: 'CT',
        seriesDescription: 'CT series',
      },
      {
        seriesInstanceUid: demo.segSeriesUid || '',
        modality: 'SEG',
        seriesDescription: 'SEG series',
      },
    ],
    measurements: meta?.measurements || [],
    keyImages: meta?.keyImages || [],
    xml,
  };
}

function decodeDocumentPayload(data: unknown): string {
  if (typeof data === 'string') {
    const trimmed = data.trim();
    if (trimmed.startsWith('<')) return trimmed;
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      return decodeDocumentPayload(parsed);
    } catch {
      try {
        return atob(trimmed);
      } catch {
        return trimmed;
      }
    }
  }
  if (!data || typeof data !== 'object') {
    throw new Error('XDS retrieve: empty document payload');
  }
  const obj = data as Record<string, unknown>;
  const b64 =
    (typeof obj.content === 'string' && obj.content) ||
    (typeof obj.DocumentContents === 'string' && obj.DocumentContents) ||
    (typeof obj.documentContents === 'string' && obj.documentContents) ||
    '';
  if (b64) {
    const bin = atob(b64.replace(/\s/g, ''));
    try {
      return new TextDecoder('utf-8').decode(
        Uint8Array.from(bin, (c) => c.charCodeAt(0))
      );
    } catch {
      return bin;
    }
  }
  if (typeof obj.xml === 'string') return obj.xml;
  throw new Error('XDS retrieve: no document content field');
}

/** ITI-43 via toolkit REST: GET …/rest/simulators/{repo}/document/{uniqueId} */
export async function retrieveDocument(
  documentUniqueId: string,
  opts?: { xdsBaseUrl?: string; repositorySimId?: string }
): Promise<string> {
  const base = (opts?.xdsBaseUrl || resolveXdsUrl()).replace(/\/$/, '');
  const repo = opts?.repositorySimId || seedDefaults().repositorySimId || 'default__testrepo';
  const url = `${base}/rest/simulators/${encodeURIComponent(repo)}/document/${encodeURIComponent(documentUniqueId)}`;
  const res = await fetch(url, { method: 'GET', headers: { Accept: 'application/json,*/*' } });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(
      `XDS retrieve ${res.status}: ${body.slice(0, 240) || res.statusText}`
    );
  }
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('json')) {
    return decodeDocumentPayload(await res.json());
  }
  return decodeDocumentPayload(await res.text());
}

/**
 * ITI-18-ish via toolkit helper: GetAllDocs for a patient.
 * Returns first document unique id when present.
 */
export async function queryFirstDocumentUniqueId(
  patientId: string,
  opts?: { xdsBaseUrl?: string; registrySimId?: string }
): Promise<string> {
  const base = (opts?.xdsBaseUrl || resolveXdsUrl()).replace(/\/$/, '');
  const reg = opts?.registrySimId || seedDefaults().registrySimId || 'default__testreg';
  const url = `${base}/rest/simulators/${encodeURIComponent(reg)}/xds/GetAllDocs/${encodeURIComponent(patientId)}`;
  const res = await fetch(url, { method: 'GET', headers: { Accept: 'application/json,*/*' } });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(
      `XDS query ${res.status}: ${body.slice(0, 240) || res.statusText}`
    );
  }
  const text = await res.text();
  let data: unknown = text;
  try {
    data = JSON.parse(text);
  } catch {
    /* keep text */
  }
  const pickUid = (v: unknown): string => {
    if (!v) return '';
    if (typeof v === 'string') {
      const m = v.match(/\b1\.\d+(?:\.\d+)+\b/);
      return m?.[0] || '';
    }
    if (Array.isArray(v)) {
      for (const item of v) {
        const u = pickUid(item);
        if (u) return u;
      }
      return '';
    }
    if (typeof v === 'object') {
      const o = v as Record<string, unknown>;
      for (const key of [
        'uniqueId',
        'documentUniqueId',
        'XDSDocumentEntry.uniqueId',
        'id',
      ]) {
        if (typeof o[key] === 'string' && o[key]) return String(o[key]);
      }
      for (const val of Object.values(o)) {
        const u = pickUid(val);
        if (u) return u;
      }
    }
    return '';
  };
  return pickUid(data);
}

/** Built-in demo ClinicalDocument when XDS has no seeded uniqueId yet. */
export function buildDemoCdaXml(state?: AppState | null): string {
  const demo = seedDefaults();
  const studyUid =
    state?.openStudy?.studyUid || demo.studyUid || '1.2.3.4.5';
  const findings =
    state?.measurements
      ?.map(
        (m) =>
          `${m.segmentLabel || 'segment'}: ${m.quantity}=${m.value} ${m.units}`
      )
      .join('; ') || '(sync from DICOM and AI results)';
  const now = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const patientExt =
    demo.patientIdShort ||
    (demo.patientId || '').split('^^^')[0] ||
    'EAY131-8931826';
  return `<?xml version="1.0" encoding="UTF-8"?>
<ClinicalDocument xmlns="urn:hl7-org:v3">
  <typeId root="2.16.840.1.113883.1.3" extension="POCD_HD000040"/>
  <id root="1.2.840.114350.1.13.0.1.7.1.1" extension="imaging-cda-demo"/>
  <code code="18748-4" codeSystem="2.16.840.1.113883.6.1" displayName="Diagnostic imaging study"/>
  <title>Imaging examination result (CDA)</title>
  <effectiveTime value="${now}"/>
  <confidentialityCode code="N" codeSystem="2.16.840.1.113883.5.25"/>
  <languageCode code="en-US"/>
  <recordTarget>
    <patientRole>
      <id root="1.3.6.1.4.1.21367.13.20.1000" extension="${escapeXml(patientExt)}"/>
      <patient><name><family>Demo</family><given>IDC</given></name></patient>
    </patientRole>
  </recordTarget>
  <author>
    <time value="${now}"/>
    <assignedAuthor>
      <id root="2.16.840.1.113883.19.5"/>
      <assignedPerson><name><family>Reporting</family><given>Sync</given></name></assignedPerson>
    </assignedAuthor>
  </author>
  <custodian>
    <assignedCustodian>
      <representedCustodianOrganization>
        <id root="2.16.840.1.113883.19.5"/>
        <name>openEHR reporting demo</name>
      </representedCustodianOrganization>
    </assignedCustodian>
  </custodian>
  <component>
    <structuredBody>
      <component>
        <section>
          <title>Narrative</title>
          <text>
            <paragraph ID="studyName">Study name: IDC CT + SEG demo</paragraph>
            <paragraph ID="modality">Modality: CT</paragraph>
            <paragraph ID="bodySite">Body site: Liver</paragraph>
            <paragraph ID="indication">Indication: Demo seed</paragraph>
            <paragraph ID="findings">Findings: ${escapeXml(findings)}</paragraph>
            <paragraph ID="impression">Impression: </paragraph>
            <paragraph ID="summary">Summary: CDA demo for XDS Provide &amp; Register.</paragraph>
          </text>
        </section>
      </component>
      <component>
        <section>
          <title>DICOM references</title>
          <text>
            <paragraph ID="studyUid">${escapeXml(studyUid)}</paragraph>
            <paragraph ID="ctSeries">CT: ${escapeXml(demo.ctSeriesUid || '')}</paragraph>
            <paragraph ID="segSeries">SEG: ${escapeXml(demo.segSeriesUid || '')}</paragraph>
          </text>
        </section>
      </component>
    </structuredBody>
  </component>
</ClinicalDocument>`;
}

export async function loadDemoCdaReport(
  location: Location = window.location,
  state?: AppState | null
): Promise<CdaReport> {
  const xdsBaseUrl = resolveXdsUrl(location);
  const target = resolveDocumentTarget(location);
  let documentUniqueId = target.documentUniqueId;

  if (!documentUniqueId && target.patientId) {
    try {
      documentUniqueId = await queryFirstDocumentUniqueId(target.patientId, {
        xdsBaseUrl,
        registrySimId: target.registrySimId,
      });
    } catch (err) {
      console.warn('[@slicer-hub/reporting] XDS GetAllDocs failed', err);
    }
  }

  if (documentUniqueId) {
    const xml = await retrieveDocument(documentUniqueId, {
      xdsBaseUrl,
      repositorySimId: target.repositorySimId,
    });
    return mapCdaXml(xml, {
      documentUniqueId,
      patientId: target.patientId,
      repositoryUniqueId: seedDefaults().repositoryUniqueId || '',
    });
  }

  // No seeded document yet — show local demo CDA (Sync can Provide & Register).
  const xml = buildDemoCdaXml(state);
  return mapCdaXml(xml, {
    documentUniqueId: '',
    patientId: target.patientId,
  });
}

function setParagraph(doc: Document, id: string, label: string, value: string): void {
  const el =
    doc.querySelector(`paragraph[ID="${id}"]`) ||
    doc.querySelector(`*[ID="${id}"]`);
  if (el) {
    el.textContent = `${label}: ${value}`;
  }
}

/** Rebuild ClinicalDocument XML from reporting AppState (+ existing narrative). */
export function buildCdaXmlFromAppState(state: AppState): string {
  const demo = seedDefaults();
  const baseXml = state.cdaReport?.xml || buildDemoCdaXml(state);
  let doc: Document;
  try {
    doc = new DOMParser().parseFromString(baseXml, 'application/xml');
    if (doc.querySelector('parsererror')) {
      doc = new DOMParser().parseFromString(
        buildDemoCdaXml(state),
        'application/xml'
      );
    }
  } catch {
    doc = new DOMParser().parseFromString(
      buildDemoCdaXml(state),
      'application/xml'
    );
  }

  const studyUid = state.openStudy?.studyUid || state.cdaReport?.studyUid || demo.studyUid || '';
  const studyName =
    state.cdaReport?.studyName ||
    (studyUid ? `Study ${studyUid}` : 'Imaging examination');
  const findings =
    state.measurements
      .map(
        (m: ReportMeasurement) =>
          `${m.segmentLabel || 'segment'}: ${m.quantity}=${m.value} ${m.units}`
      )
      .join('; ') ||
    state.cdaReport?.findings ||
    '';
  const snapLabels = state.snapshots
    .map((s: ReportSnapshot) => s.filename)
    .join(', ');

  setParagraph(doc, 'studyName', 'Study name', studyName);
  setParagraph(doc, 'modality', 'Modality', state.cdaReport?.modality || 'CT');
  setParagraph(
    doc,
    'bodySite',
    'Body site',
    state.cdaReport?.targetBodySite || 'Liver'
  );
  setParagraph(
    doc,
    'indication',
    'Indication',
    state.cdaReport?.clinicalIndication || ''
  );
  setParagraph(doc, 'findings', 'Findings', findings);
  setParagraph(
    doc,
    'impression',
    'Impression',
    state.cdaReport?.impression || ''
  );
  setParagraph(
    doc,
    'summary',
    'Summary',
    state.cdaReport?.clinicalSummary ||
      `Synced from reporting UI (${state.measurements.length} measurements, ${state.snapshots.length} snapshots)${snapLabels ? `: ${snapLabels}` : ''}`
  );
  setParagraph(doc, 'studyUid', 'Study UID', studyUid);
  if (demo.ctSeriesUid) {
    setParagraph(doc, 'ctSeries', 'CT', demo.ctSeriesUid);
  }
  if (demo.segSeriesUid) {
    setParagraph(doc, 'segSeries', 'SEG', demo.segSeriesUid);
  }

  return new XMLSerializer().serializeToString(doc);
}

function buildProvideAndRegisterSoap(
  cdaXml: string,
  opts: {
    patientId: string;
    documentUniqueId: string;
    repositoryUniqueId?: string;
  }
): { body: string; contentType: string } {
  const boundary = `MIMEBoundary_${Date.now().toString(36)}`;
  const docUid =
    opts.documentUniqueId ||
    `1.2.826.0.1.3680043.8.498.${Date.now()}${Math.floor(Math.random() * 1e6)}`;
  const patientId = opts.patientId || seedDefaults().patientId || '';
  const repoUid = opts.repositoryUniqueId || '1.19.6.24.109.42.1.5';
  const entryUuid = `urn:uuid:${crypto.randomUUID?.() || `${Date.now()}-doc`}`;

  const submitObjects = `<?xml version="1.0" encoding="UTF-8"?>
<xdsb:ProvideAndRegisterDocumentSetRequest
  xmlns:xdsb="urn:ihe:iti:xds-b:2007"
  xmlns:lcm="urn:oasis:names:tc:ebxml-regrep:xsd:lcm:3.0"
  xmlns:rim="urn:oasis:names:tc:ebxml-regrep:xsd:rim:3.0"
  xmlns:rs="urn:oasis:names:tc:ebxml-regrep:xsd:rs:3.0">
  <lcm:SubmitObjectsRequest>
    <rim:RegistryObjectList>
      <rim:ExtrinsicObject id="${entryUuid}" objectType="urn:uuid:7edca82f-054d-47f2-a032-9b2a5b5186c1" mimeType="text/xml">
        <rim:Slot name="creationTime"><rim:ValueList><rim:Value>${new Date()
          .toISOString()
          .replace(/[-:TZ.]/g, '')
          .slice(0, 14)}</rim:Value></rim:ValueList></rim:Slot>
        <rim:Slot name="languageCode"><rim:ValueList><rim:Value>en-US</rim:Value></rim:ValueList></rim:Slot>
        <rim:Slot name="sourcePatientId"><rim:ValueList><rim:Value>${escapeXml(patientId)}</rim:Value></rim:ValueList></rim:Slot>
        <rim:Slot name="repositoryUniqueId"><rim:ValueList><rim:Value>${escapeXml(repoUid)}</rim:Value></rim:ValueList></rim:Slot>
        <rim:Name><rim:LocalizedString value="Imaging examination result (CDA)"/></rim:Name>
        <rim:Classification classificationScheme="urn:uuid:93606bcf-9494-43ec-9b4e-a7748d1a838d"
          classifiedObject="${entryUuid}" nodeRepresentation="" id="urn:uuid:author">
          <rim:Slot name="authorPerson"><rim:ValueList><rim:Value>^Reporting^Sync^^^^^^&amp;1.2.3&amp;ISO</rim:Value></rim:ValueList></rim:Slot>
        </rim:Classification>
        <rim:Classification classificationScheme="urn:uuid:41a5887f-8865-4c09-adf7-e362475b143a"
          classifiedObject="${entryUuid}" nodeRepresentation="REPORTS" id="urn:uuid:classCode">
          <rim:Slot name="codingScheme"><rim:ValueList><rim:Value>1.3.6.1.4.1.19376.1.2.6.1</rim:Value></rim:ValueList></rim:Slot>
          <rim:Name><rim:LocalizedString value="Reports"/></rim:Name>
        </rim:Classification>
        <rim:Classification classificationScheme="urn:uuid:f0306f51-975f-434e-a61c-c59651d33983"
          classifiedObject="${entryUuid}" nodeRepresentation="18748-4" id="urn:uuid:typeCode">
          <rim:Slot name="codingScheme"><rim:ValueList><rim:Value>2.16.840.1.113883.6.1</rim:Value></rim:ValueList></rim:Slot>
          <rim:Name><rim:LocalizedString value="Diagnostic imaging study"/></rim:Name>
        </rim:Classification>
        <rim:Classification classificationScheme="urn:uuid:a09d5840-386c-46f2-b5ad-9c3699a4309d"
          classifiedObject="${entryUuid}" nodeRepresentation="IHE/PCC^TIF" id="urn:uuid:fmt">
          <rim:Slot name="codingScheme"><rim:ValueList><rim:Value>1.3.6.1.4.1.19376.1.2.3</rim:Value></rim:ValueList></rim:Slot>
          <rim:Name><rim:LocalizedString value="CDA"/></rim:Name>
        </rim:Classification>
        <rim:ExternalIdentifier identificationScheme="urn:uuid:58a6f841-87b3-4a3e-92fd-a8ffeff98427"
          value="${escapeXml(patientId)}" id="urn:uuid:pati" registryObject="${entryUuid}">
          <rim:Name><rim:LocalizedString value="XDSDocumentEntry.patientId"/></rim:Name>
        </rim:ExternalIdentifier>
        <rim:ExternalIdentifier identificationScheme="urn:uuid:2e82c1f6-a085-4c72-9da3-8640a32e42ab"
          value="${escapeXml(docUid)}" id="urn:uuid:uid" registryObject="${entryUuid}">
          <rim:Name><rim:LocalizedString value="XDSDocumentEntry.uniqueId"/></rim:Name>
        </rim:ExternalIdentifier>
      </rim:ExtrinsicObject>
      <rim:RegistryPackage id="urn:uuid:submission">
        <rim:Slot name="submissionTime"><rim:ValueList><rim:Value>${new Date()
          .toISOString()
          .replace(/[-:TZ.]/g, '')
          .slice(0, 14)}</rim:Value></rim:ValueList></rim:Slot>
        <rim:Name><rim:LocalizedString value="Reporting sync"/></rim:Name>
        <rim:ExternalIdentifier identificationScheme="urn:uuid:96fdd0f4-2c7e-4e8c-9a7a-9f8e4b1c2d3e"
          value="${escapeXml(patientId)}" id="urn:uuid:spati" registryObject="urn:uuid:submission">
          <rim:Name><rim:LocalizedString value="XDSSubmissionSet.patientId"/></rim:Name>
        </rim:ExternalIdentifier>
        <rim:ExternalIdentifier identificationScheme="urn:uuid:96fdd0f4-2c7e-4e8c-ae32-8ec4b5c6d7e8"
          value="${escapeXml(docUid)}.1" id="urn:uuid:suid" registryObject="urn:uuid:submission">
          <rim:Name><rim:LocalizedString value="XDSSubmissionSet.uniqueId"/></rim:Name>
        </rim:ExternalIdentifier>
        <rim:ExternalIdentifier identificationScheme="urn:uuid:554ac39e-e3fe-47fe-b233-965e752f3e8d"
          value="1.2.3.4.5" id="urn:uuid:ssource" registryObject="urn:uuid:submission">
          <rim:Name><rim:LocalizedString value="XDSSubmissionSet.sourceId"/></rim:Name>
        </rim:ExternalIdentifier>
      </rim:RegistryPackage>
      <rim:Association associationType="HasMember" sourceObject="urn:uuid:submission"
        targetObject="${entryUuid}" id="urn:uuid:assoc">
        <rim:Slot name="SubmissionSetStatus"><rim:ValueList><rim:Value>Original</rim:Value></rim:ValueList></rim:Slot>
      </rim:Association>
    </rim:RegistryObjectList>
  </lcm:SubmitObjectsRequest>
  <xdsb:Document id="${entryUuid}">${btoa(
    unescape(encodeURIComponent(cdaXml))
  )}</xdsb:Document>
</xdsb:ProvideAndRegisterDocumentSetRequest>`;

  // Simple SOAP (non-MTOM) — many toolkit builds accept Document as base64 in the XML body.
  const envelope = `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://www.w3.org/2003/05/soap-envelope"
  xmlns:xdsb="urn:ihe:iti:xds-b:2007">
  <soapenv:Header/>
  <soapenv:Body>
${submitObjects}
  </soapenv:Body>
</soapenv:Envelope>`;

  void boundary;
  return {
    body: envelope,
    contentType: 'application/soap+xml; charset=utf-8; action="urn:ihe:iti:2007:ProvideAndRegisterDocumentSet-b"',
  };
}

/**
 * ITI-41 Provide & Register to the repository simulator SOAP endpoint.
 * On failure, still returns the local CDA so the panel stays usable.
 */
export async function provideAndRegisterCda(
  cdaXml: string,
  opts?: {
    xdsBaseUrl?: string;
    patientId?: string;
    documentUniqueId?: string;
    repositoryUniqueId?: string;
    provideAndRegisterPath?: string;
  }
): Promise<{ documentUniqueId: string; responseText: string }> {
  const demo = seedDefaults();
  const base = (opts?.xdsBaseUrl || resolveXdsUrl()).replace(/\/$/, '');
  const path =
    opts?.provideAndRegisterPath ||
    demo.provideAndRegisterPath ||
    '/sim/default__testrepo/rep/prb';
  const documentUniqueId =
    opts?.documentUniqueId ||
    `1.2.826.0.1.3680043.8.498.${Date.now()}${Math.floor(Math.random() * 1e6)}`;
  const { body, contentType } = buildProvideAndRegisterSoap(cdaXml, {
    patientId: opts?.patientId || demo.patientId || '',
    documentUniqueId,
    repositoryUniqueId: opts?.repositoryUniqueId || demo.repositoryUniqueId,
  });
  const url = `${base}${path.startsWith('/') ? path : `/${path}`}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': contentType,
      Accept: 'application/soap+xml, application/xml, text/xml, */*',
    },
    body,
  });
  const responseText = await res.text().catch(() => '');
  if (!res.ok) {
    throw new Error(
      `XDS Provide&Register ${res.status}: ${responseText.slice(0, 300) || res.statusText}`
    );
  }
  if (/status="Failure"|RegistryError/i.test(responseText)) {
    throw new Error(
      `XDS Provide&Register registry failure: ${responseText.slice(0, 300)}`
    );
  }
  return { documentUniqueId, responseText };
}

/** Explicit Sync: build CDA from AppState and Provide & Register to XDS. */
export async function syncAppStateToCda(
  state: AppState,
  location: Location = window.location
): Promise<CdaReport> {
  const xdsBaseUrl = resolveXdsUrl(location);
  const target = resolveDocumentTarget(location);
  const xml = buildCdaXmlFromAppState(state);
  const patientId =
    state.cdaReport?.patientId || target.patientId || seedDefaults().patientId || '';
  const { documentUniqueId } = await provideAndRegisterCda(xml, {
    xdsBaseUrl,
    patientId,
    documentUniqueId: state.cdaReport?.documentUniqueId || undefined,
    repositoryUniqueId: state.cdaReport?.repositoryUniqueId,
  });

  // Prefer re-retrieve when the toolkit accepted the document.
  try {
    const retrieved = await retrieveDocument(documentUniqueId, {
      xdsBaseUrl,
      repositorySimId: target.repositorySimId,
    });
    return mapCdaXml(retrieved, {
      documentUniqueId,
      patientId,
      repositoryUniqueId: state.cdaReport?.repositoryUniqueId || '',
      measurements: state.measurements.map((m) => ({
        kind: 'measurement',
        id: m.id,
        label: m.quantity,
        value: String(m.value ?? ''),
        units: m.units,
        segmentLabel: m.segmentLabel,
      })),
      keyImages: state.snapshots.map((s) => ({
        kind: 'key_image',
        id: s.id,
        label: s.filename,
      })),
    });
  } catch {
    return mapCdaXml(xml, {
      documentUniqueId,
      patientId,
      measurements: state.measurements.map((m) => ({
        kind: 'measurement',
        id: m.id,
        label: m.quantity,
        value: String(m.value ?? ''),
        units: m.units,
        segmentLabel: m.segmentLabel,
      })),
      keyImages: state.snapshots.map((s) => ({
        kind: 'key_image',
        id: s.id,
        label: s.filename,
      })),
    });
  }
}
