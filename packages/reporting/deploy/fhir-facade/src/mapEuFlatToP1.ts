import type { FlatMap } from './ehrbaseClient.js';
import { objectUid } from './ehrbaseClient.js';

const EV =
  'imaging_report/examination:0/imaging_examination_result:0/any_event:0';
const IER = 'imaging_report/examination:0/imaging_examination_result:0';

function flatStr(data: FlatMap, path: string): string {
  const v = data[path];
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  return '';
}

export type P1Resources = {
  compositionUid: string;
  objectUid: string;
  diagnosticReport: Record<string, unknown>;
  documentReference: Record<string, unknown>;
  composition: Record<string, unknown>;
  patient: Record<string, unknown>;
  imagingStudy: Record<string, unknown>;
  bundle: Record<string, unknown>;
};

/** Map Imaging report EU / EU 2 FLAT → P1 FHIR R4 resources (EU Imaging Report shaped). */
export function mapEuFlatToP1(
  flat: FlatMap,
  compositionUid: string,
  opts?: { fhirBase?: string }
): P1Resources {
  const id = objectUid(compositionUid);
  const fhirBase = (opts?.fhirBase || '').replace(/\/$/, '');
  const studyUid =
    flatStr(
      flat,
      `${IER}/study_instance_identifier/identifier_value|id`
    ) || '';
  const studyName = flatStr(flat, `${EV}/study_name`) || 'Imaging report';
  const findings = flatStr(flat, `${EV}/imaging_findings`);
  const impression = flatStr(flat, `${EV}/overall_impression`);
  const modality = flatStr(flat, `${EV}/modality:0`) || 'CT';
  const indication = flatStr(flat, `${EV}/clinical_indication`);
  const studyDate = flatStr(flat, `${EV}/study_date`);
  const accession = flatStr(
    flat,
    `${IER}/examination_request_details:0/receiver_order_identifier/identifier_value|id`
  );
  const studyEndPoint = flatStr(flat, `${IER}/study_end_point/text_value`);
  const composer = flatStr(flat, 'imaging_report/composer|name') || 'Reporter';
  const now = new Date().toISOString();

  const patientId = `patient-${id.slice(0, 8)}`;
  const patient = {
    resourceType: 'Patient',
    id: patientId,
    meta: {
      profile: ['http://hl7.org/fhir/StructureDefinition/Patient'],
    },
    identifier: [
      {
        system: 'https://imaging-fhir.fly.dev/fhir/sid/openehr-subject',
        value: id,
      },
    ],
  };

  const imagingStudyId = `imagingstudy-${id.slice(0, 8)}`;
  const imagingStudy: Record<string, unknown> = {
    resourceType: 'ImagingStudy',
    id: imagingStudyId,
    status: 'available',
    subject: { reference: `Patient/${patientId}` },
    description: studyName,
  };
  if (studyUid) {
    imagingStudy.identifier = [
      {
        system: 'urn:dicom:uid',
        value: `urn:oid:${studyUid}`,
      },
    ];
  }
  if (modality) {
    imagingStudy.modality = [
      {
        system: 'http://dicom.nema.org/resources/ontology/DCM',
        code: modality,
      },
    ];
  }
  if (studyEndPoint) {
    imagingStudy.endpoint = [
      {
        display: studyEndPoint,
      },
    ];
  }

  const drId = id;
  const diagnosticReport: Record<string, unknown> = {
    resourceType: 'DiagnosticReport',
    id: drId,
    meta: {
      profile: [
        'http://hl7.eu/fhir/imaging-r4/StructureDefinition/ImDiagnosticReport',
      ],
    },
    identifier: [
      {
        system: 'https://imaging-fhir.fly.dev/fhir/sid/openehr-composition',
        value: compositionUid,
      },
    ],
    status: 'final',
    code: {
      coding: [
        {
          system: 'http://loinc.org',
          code: '18748-4',
          display: 'Diagnostic imaging study',
        },
      ],
      text: studyName,
    },
    subject: { reference: `Patient/${patientId}` },
    effectiveDateTime: studyDate || now,
    issued: now,
    performer: [{ display: composer }],
    conclusion: impression || findings || undefined,
    conclusionCode: impression
      ? [{ text: impression }]
      : undefined,
  };
  if (accession) {
    (diagnosticReport.basedOn as unknown) = [
      {
        type: 'ServiceRequest',
        identifier: {
          type: {
            coding: [
              {
                system: 'http://terminology.hl7.org/CodeSystem/v2-0203',
                code: 'ACSN',
              },
            ],
          },
          value: accession,
        },
      },
    ];
  }
  if (studyUid) {
    diagnosticReport.imagingStudy = [
      { reference: `ImagingStudy/${imagingStudyId}` },
    ];
  }
  if (indication) {
    diagnosticReport.extension = [
      {
        url: 'http://hl7.org/fhir/StructureDefinition/workflow-reasonCode',
        valueCodeableConcept: { text: indication },
      },
    ];
  }
  if (findings) {
    diagnosticReport.presentedForm = [
      {
        contentType: 'text/plain; charset=utf-8',
        data: Buffer.from(findings, 'utf8').toString('base64'),
        title: 'Imaging findings',
      },
    ];
  }

  const docRefId = `docref-${id.slice(0, 8)}`;
  const documentReference: Record<string, unknown> = {
    resourceType: 'DocumentReference',
    id: docRefId,
    meta: {
      profile: [
        'http://hl7.eu/fhir/imaging-r4/StructureDefinition/ImDocumentReference',
      ],
    },
    status: 'current',
    type: {
      coding: [
        {
          system: 'http://loinc.org',
          code: '18748-4',
          display: 'Diagnostic imaging study',
        },
      ],
    },
    category: [
      {
        coding: [
          {
            system: 'http://loinc.org',
            code: 'LP29684-5',
            display: 'Radiology',
          },
        ],
      },
    ],
    subject: { reference: `Patient/${patientId}` },
    date: now,
    author: [{ display: composer }],
    description: studyName,
    content: [
      {
        attachment: {
          contentType: 'application/fhir+json',
          url: fhirBase
            ? `${fhirBase}/Composition/${id}/$document`
            : `Composition/${id}/$document`,
          title: 'Imaging report document Bundle',
        },
      },
    ],
  };

  const composition: Record<string, unknown> = {
    resourceType: 'Composition',
    id,
    meta: {
      profile: [
        'http://hl7.eu/fhir/imaging-r4/StructureDefinition/ImComposition',
      ],
    },
    status: 'final',
    type: {
      coding: [
        {
          system: 'http://loinc.org',
          code: '18748-4',
          display: 'Diagnostic imaging study',
        },
      ],
    },
    category: [
      {
        coding: [
          {
            system: 'http://loinc.org',
            code: 'LP29684-5',
            display: 'Radiology',
          },
        ],
      },
    ],
    subject: { reference: `Patient/${patientId}` },
    date: studyDate || now,
    author: [{ display: composer }],
    title: studyName,
    section: [
      {
        title: 'Findings',
        text: {
          status: 'generated',
          div: `<div xmlns="http://www.w3.org/1999/xhtml">${escapeHtml(findings || '—')}</div>`,
        },
        entry: [{ reference: `DiagnosticReport/${drId}` }],
      },
      {
        title: 'Impression',
        text: {
          status: 'generated',
          div: `<div xmlns="http://www.w3.org/1999/xhtml">${escapeHtml(impression || '—')}</div>`,
        },
      },
    ],
  };

  const bundle: Record<string, unknown> = {
    resourceType: 'Bundle',
    id: `bundle-${id}`,
    meta: {
      profile: [
        'http://hl7.eu/fhir/imaging-r4/StructureDefinition/ImImagingStudyManifest',
      ],
    },
    type: 'document',
    timestamp: now,
    identifier: {
      system: 'https://imaging-fhir.fly.dev/fhir/sid/document-bundle',
      value: id,
    },
    entry: [
      { fullUrl: `urn:uuid:composition-${id}`, resource: composition },
      { fullUrl: `urn:uuid:patient-${patientId}`, resource: patient },
      {
        fullUrl: `urn:uuid:diagnosticreport-${drId}`,
        resource: diagnosticReport,
      },
      {
        fullUrl: `urn:uuid:documentreference-${docRefId}`,
        resource: documentReference,
      },
      {
        fullUrl: `urn:uuid:imagingstudy-${imagingStudyId}`,
        resource: imagingStudy,
      },
    ],
  };

  return {
    compositionUid,
    objectUid: id,
    diagnosticReport,
    documentReference,
    composition,
    patient,
    imagingStudy,
    bundle,
  };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
