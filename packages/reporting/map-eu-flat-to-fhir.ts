/**
 * Browser mapper: Imaging report EU / EU 2 FLAT → local EEHRx Bundle
 * and IHE IDR DiagnosticReport. Used for Preview; imaging-fhir stays later.
 */

export type FlatMap = Record<string, unknown>;

const ROOT = 'imaging_report';
const HIST = `${ROOT}/history:0`;
const EXAM = `${ROOT}/examination:0`;
const IER = `${EXAM}/imaging_examination_result:0`;
const EV = `${IER}/any_event:0`;
const IMP = `${ROOT}/impression:0`;
const REC = `${ROOT}/recommendation:0`;

const PATIENT_HISTORY_EXT =
  'http://hl7.eu/fhir/imaging/StructureDefinition/patient-history';

export type LocalFhirResources = {
  objectUid: string;
  diagnosticReport: Record<string, unknown>;
  bundle: Record<string, unknown>;
};

export type LocalFhirOpts = {
  fhirBase?: string;
  patientId?: string;
  patientName?: string;
};

function objectUid(compositionUid: string): string {
  const id = String(compositionUid || '')
    .split('::')[0]
    .replace(/[^A-Za-z0-9.-]/g, '');
  return id || 'draft';
}

function flatStr(data: FlatMap, path: string): string {
  const v = data[path];
  if (typeof v === 'string' || typeof v === 'number') return String(v).trim();
  return '';
}

function flatNum(data: FlatMap, path: string): number | null {
  const raw = flatStr(data, path);
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function utf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function narrative(text: string): { status: string; div: string } {
  return {
    status: 'generated',
    div: `<div xmlns="http://www.w3.org/1999/xhtml">${escapeHtml(text || '—')}</div>`,
  };
}

function fhirGender(raw: string): string | undefined {
  const v = raw.trim().toLowerCase();
  if (v === 'm' || v === 'male') return 'male';
  if (v === 'f' || v === 'female') return 'female';
  if (v === 'o' || v === 'other') return 'other';
  if (v) return 'unknown';
  return undefined;
}

function vitalObservation(
  id: string,
  patientRef: string,
  loinc: string,
  display: string,
  value: number,
  unit: string,
  effective: string
): Record<string, unknown> {
  return {
    resourceType: 'Observation',
    id,
    status: 'final',
    category: [
      {
        coding: [
          {
            system: 'http://terminology.hl7.org/CodeSystem/observation-category',
            code: 'vital-signs',
            display: 'Vital Signs',
          },
        ],
      },
    ],
    code: {
      coding: [{ system: 'http://loinc.org', code: loinc, display }],
      text: display,
    },
    subject: { reference: patientRef },
    effectiveDateTime: effective,
    valueQuantity: {
      value,
      unit,
      system: 'http://unitsofmeasure.org',
      code: unit,
    },
  };
}

/** Map current EU FLAT to EEHRx Bundle and IHE IDR DiagnosticReport. */
export function mapEuFlatToFhir(
  flat: FlatMap,
  compositionUid: string,
  opts?: LocalFhirOpts
): LocalFhirResources {
  const id = objectUid(compositionUid);
  const fhirBase = (opts?.fhirBase || '').replace(/\/$/, '');
  const studyUid = flatStr(
    flat,
    `${IER}/study_instance_identifier/identifier_value|id`
  );
  const studyName = flatStr(flat, `${EV}/study_name`) || 'Imaging report';
  const findings = flatStr(flat, `${EV}/imaging_findings`);
  const impression = flatStr(flat, `${EV}/overall_impression`);
  const modality = flatStr(flat, `${EV}/modality:0`) || 'CT';
  const indication = flatStr(flat, `${EV}/clinical_indication`);
  const studyDate = flatStr(flat, `${EV}/study_date`);
  const bodySite = flatStr(flat, `${EV}/target_body_site`);
  const comparison = flatStr(flat, `${EV}/comparison_findings`);
  const clinicalSummary = flatStr(flat, `${EV}/clinical_summary`);
  const studyDescription = flatStr(flat, `${IER}/study_description`);
  const accession = flatStr(
    flat,
    `${IER}/examination_request_details:0/receiver_order_identifier/identifier_value|id`
  );
  const studyEndPoint = flatStr(flat, `${IER}/study_end_point/text_value`);
  const composer = flatStr(flat, `${ROOT}/composer|name`) || 'Reporter';
  const heightCm = flatNum(
    flat,
    `${HIST}/height_length:0/any_event:0/height_length|magnitude`
  );
  const weightKg = flatNum(
    flat,
    `${HIST}/body_weight:0/any_event:0/weight|magnitude`
  );
  const pregnancy = flatStr(
    flat,
    `${HIST}/pregnancy_assertion:0/pregnancy_assertion|value`
  );
  const relevantCondition = flatStr(
    flat,
    `${HIST}/relevant_condition:0/problem_diagnosis_name`
  );
  const gender = flatStr(flat, `${HIST}/gender:0/administrative_gender`);
  const diagnosis = flatStr(
    flat,
    `${IMP}/imaging_diagnosis:0/problem_diagnosis_name`
  );
  const recommendation = flatStr(flat, `${REC}/recommendation:0/recommendation:0`);
  const followUp = flatStr(flat, `${REC}/follow-up_request:0/narrative`);
  const contrast = flatStr(
    flat,
    `${EXAM}/contrast_administration:0/medication_item`
  );
  const now = new Date().toISOString();
  const effective = studyDate || now;

  const patientKey = String(opts?.patientId || '').trim() || id.slice(0, 8);
  const patientId = `patient-${patientKey}`.replace(/[^A-Za-z0-9.-]/g, '');
  const patientRef = `Patient/${patientId}`;
  const patient: Record<string, unknown> = {
    resourceType: 'Patient',
    id: patientId,
    identifier: [
      {
        system: 'https://imaging-fhir.fly.dev/fhir/sid/patient',
        value: String(opts?.patientId || '').trim() || id,
      },
    ],
  };
  if (opts?.patientName) {
    patient.name = [{ text: opts.patientName }];
  }
  const genderCode = fhirGender(gender);
  if (genderCode) patient.gender = genderCode;

  const imagingStudyId = `imagingstudy-${id.slice(0, 8)}`;
  const imagingStudy: Record<string, unknown> = {
    resourceType: 'ImagingStudy',
    id: imagingStudyId,
    status: 'available',
    subject: { reference: patientRef },
    description: studyDescription || studyName,
  };
  if (studyUid) {
    imagingStudy.identifier = [
      { system: 'urn:dicom:uid', value: `urn:oid:${studyUid}` },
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
    imagingStudy.endpoint = [{ display: studyEndPoint }];
  }

  const historyResources: Record<string, unknown>[] = [];
  const historyEntries: Array<{ reference: string; display?: string }> = [];
  const contained: Record<string, unknown>[] = [];
  const patientHistory: Array<Record<string, unknown>> = [];

  const addHistory = (
    resource: Record<string, unknown>,
    containedId: string,
    display: string
  ) => {
    historyResources.push(resource);
    historyEntries.push({
      reference: `${resource.resourceType}/${resource.id}`,
      display,
    });
    contained.push({ ...resource, id: containedId });
    patientHistory.push({
      url: PATIENT_HISTORY_EXT,
      valueReference: { reference: `#${containedId}`, display },
    });
  };

  if (heightCm != null) {
    addHistory(
      vitalObservation(
        `height-${id}`,
        patientRef,
        '8302-2',
        'Body height',
        heightCm,
        'cm',
        effective
      ),
      'height',
      `Body height ${heightCm} cm`
    );
  }
  if (weightKg != null) {
    addHistory(
      vitalObservation(
        `weight-${id}`,
        patientRef,
        '29463-7',
        'Body weight',
        weightKg,
        'kg',
        effective
      ),
      'weight',
      `Body weight ${weightKg} kg`
    );
  }
  if (pregnancy) {
    addHistory(
      {
        resourceType: 'Observation',
        id: `pregnancy-${id}`,
        status: 'final',
        code: {
          coding: [
            {
              system: 'http://loinc.org',
              code: '82810-3',
              display: 'Pregnancy status',
            },
          ],
          text: 'Pregnancy status',
        },
        subject: { reference: patientRef },
        effectiveDateTime: effective,
        valueCodeableConcept: { text: pregnancy },
      },
      'pregnancy',
      pregnancy
    );
  }
  if (relevantCondition) {
    addHistory(
      {
        resourceType: 'Condition',
        id: `condition-${id}`,
        clinicalStatus: {
          coding: [
            {
              system:
                'http://terminology.hl7.org/CodeSystem/condition-clinical',
              code: 'active',
            },
          ],
        },
        code: { text: relevantCondition },
        subject: { reference: patientRef },
      },
      'relevant-condition',
      relevantCondition
    );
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
        value: compositionUid || id,
      },
    ],
    status: compositionUid && compositionUid !== 'draft' ? 'final' : 'preliminary',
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
    subject: { reference: patientRef },
    effectiveDateTime: effective,
    issued: now,
    performer: [{ display: composer }],
    conclusion: impression || findings || undefined,
    conclusionCode: impression ? [{ text: impression }] : undefined,
  };
  if (contained.length) {
    diagnosticReport.contained = contained;
  }
  const extensions: Array<Record<string, unknown>> = [...patientHistory];
  if (indication) {
    extensions.push({
      url: 'http://hl7.org/fhir/StructureDefinition/workflow-reasonCode',
      valueCodeableConcept: { text: indication },
    });
  }
  if (extensions.length) diagnosticReport.extension = extensions;
  if (accession) {
    diagnosticReport.basedOn = [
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
  if (findings) {
    diagnosticReport.presentedForm = [
      {
        contentType: 'text/plain; charset=utf-8',
        data: utf8Base64(findings),
        title: 'Imaging findings',
      },
    ];
  }

  const docRefId = `docref-${id.slice(0, 8)}`;
  const documentReference: Record<string, unknown> = {
    resourceType: 'DocumentReference',
    id: docRefId,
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
    subject: { reference: patientRef },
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

  const historyNarrative = [
    heightCm != null ? `Height: ${heightCm} cm` : '',
    weightKg != null ? `Weight: ${weightKg} kg` : '',
    gender ? `Gender: ${gender}` : '',
    pregnancy ? `Pregnancy: ${pregnancy}` : '',
    relevantCondition ? `Relevant condition: ${relevantCondition}` : '',
  ]
    .filter(Boolean)
    .join('\n');
  const procedureNarrative = [
    studyName,
    modality ? `Modality: ${modality}` : '',
    bodySite ? `Body site: ${bodySite}` : '',
    studyDescription ? `Study description: ${studyDescription}` : '',
    contrast ? `Contrast: ${contrast}` : '',
    indication ? `Indication: ${indication}` : '',
  ]
    .filter(Boolean)
    .join('\n');
  const findingsNarrative = [
    findings,
    comparison ? `Comparison: ${comparison}` : '',
    clinicalSummary ? `Clinical summary: ${clinicalSummary}` : '',
  ]
    .filter(Boolean)
    .join('\n');
  const impressionNarrative = [impression, diagnosis ? `Diagnosis: ${diagnosis}` : '']
    .filter(Boolean)
    .join('\n');
  const recommendationNarrative = [
    recommendation,
    followUp ? `Follow-up: ${followUp}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const sections: Array<Record<string, unknown>> = [
    {
      title: 'History',
      code: {
        coding: [{ system: 'http://loinc.org', code: '11329-0' }],
      },
      text: narrative(historyNarrative),
      entry: historyEntries,
    },
    {
      title: 'Procedure',
      code: {
        coding: [{ system: 'http://loinc.org', code: '55111-9' }],
      },
      text: narrative(procedureNarrative),
    },
    {
      title: 'Findings',
      code: {
        coding: [{ system: 'http://loinc.org', code: '59776-5' }],
      },
      text: narrative(findingsNarrative),
      entry: [{ reference: `DiagnosticReport/${drId}` }],
    },
    {
      title: 'Impression',
      code: {
        coding: [{ system: 'http://loinc.org', code: '19005-8' }],
      },
      text: narrative(impressionNarrative),
    },
  ];
  if (recommendationNarrative) {
    sections.push({
      title: 'Recommendation',
      code: {
        coding: [{ system: 'http://loinc.org', code: '18783-1' }],
      },
      text: narrative(recommendationNarrative),
    });
  }

  const composition: Record<string, unknown> = {
    resourceType: 'Composition',
    id,
    meta: {
      profile: [
        'http://hl7.eu/fhir/imaging-r4/StructureDefinition/ImComposition',
      ],
    },
    status: compositionUid && compositionUid !== 'draft' ? 'final' : 'preliminary',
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
    subject: { reference: patientRef },
    date: effective,
    author: [{ display: composer }],
    title: studyName,
    section: sections,
  };

  const bundleEntries: Array<Record<string, unknown>> = [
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
    ...historyResources.map((resource) => ({
      fullUrl: `urn:uuid:${String(resource.resourceType).toLowerCase()}-${resource.id}`,
      resource,
    })),
  ];

  const bundle: Record<string, unknown> = {
    resourceType: 'Bundle',
    id: `bundle-${id}`,
    type: 'document',
    timestamp: now,
    identifier: {
      system: 'https://imaging-fhir.fly.dev/fhir/sid/document-bundle',
      value: id,
    },
    entry: bundleEntries,
  };

  return { objectUid: id, diagnosticReport, bundle };
}
