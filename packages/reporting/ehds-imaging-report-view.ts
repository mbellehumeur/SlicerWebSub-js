/**
 * Render a local EEHRx Bundle as an EHDS Imaging Report document view.
 * Layout follows Xt-EHR EHDSImagingReport (logical model).
 */

type Rec = Record<string, unknown>;

type Field = { label: string; value: string };

function asRec(value: unknown): Rec | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Rec)
    : null;
}

function asArr(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stripXhtml(value: unknown): string {
  return text(value)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function narrativeLabeled(narrative: string, label: string): string {
  const re = new RegExp(
    `${label}:\\s*([\\s\\S]*?)(?=\\n[A-Za-z][^:\\n]{0,40}:|$)`,
    'i'
  );
  const match = narrative.match(re);
  return text(match?.[1]);
}

function findingsOnly(narrative: string): string {
  return narrative
    .replace(/\n?Comparison:[\s\S]*$/i, '')
    .replace(/\n?Clinical summary:[\s\S]*$/i, '')
    .trim();
}

function bundleResources(bundle: Rec): Rec[] {
  return asArr(bundle.entry)
    .map((entry) => asRec(asRec(entry)?.resource))
    .filter((resource): resource is Rec => Boolean(resource));
}

function firstResource(resources: Rec[], type: string): Rec | null {
  return resources.find((resource) => text(resource.resourceType) === type) || null;
}

function resourcesOf(resources: Rec[], type: string): Rec[] {
  return resources.filter((resource) => text(resource.resourceType) === type);
}

function codingText(value: unknown): string {
  const rec = asRec(value);
  if (!rec) return text(value);
  const coding = asArr(rec.coding)
    .map((item) => asRec(item))
    .filter((item): item is Rec => Boolean(item));
  const first = coding[0];
  return (
    text(rec.text) ||
    text(first?.display) ||
    [text(first?.code), text(first?.system)].filter(Boolean).join(' ')
  );
}

function identifierValue(resource: Rec | null, system?: string): string {
  if (!resource) return '';
  for (const item of asArr(resource.identifier)) {
    const rec = asRec(item);
    if (!rec) continue;
    if (system && text(rec.system) !== system) continue;
    const value = text(rec.value);
    if (value) return value;
  }
  return '';
}

function sectionNarrative(composition: Rec | null, title: string): string {
  if (!composition) return '';
  for (const section of asArr(composition.section)) {
    const rec = asRec(section);
    if (!rec || text(rec.title) !== title) continue;
    const div = asRec(rec.text)?.div;
    const narrative = stripXhtml(div);
    if (narrative && narrative !== '—') return narrative;
  }
  return '';
}

function observationByLoinc(observations: Rec[], code: string): Rec | null {
  return (
    observations.find((obs) =>
      asArr(asRec(obs.code)?.coding).some(
        (item) => text(asRec(item)?.code) === code
      )
    ) || null
  );
}

function quantityText(obs: Rec | null): string {
  const qty = asRec(obs?.valueQuantity);
  if (!qty) return '';
  const value = text(qty.value);
  const unit = text(qty.unit) || text(qty.code);
  return [value, unit].filter(Boolean).join(' ');
}

function accessionFromReport(report: Rec | null): string {
  if (!report) return '';
  for (const item of asArr(report.basedOn)) {
    const rec = asRec(item);
    const ident = asRec(rec?.identifier);
    const value = text(ident?.value);
    if (value) return value;
  }
  return '';
}

function indicationFromReport(report: Rec | null): string {
  if (!report) return '';
  for (const item of asArr(report.extension)) {
    const rec = asRec(item);
    if (text(rec?.url) !== 'http://hl7.org/fhir/StructureDefinition/workflow-reasonCode') {
      continue;
    }
    const value = codingText(rec?.valueCodeableConcept);
    if (value) return value;
  }
  return '';
}

function decodePresentedForm(report: Rec | null): string {
  const form = asRec(asArr(report?.presentedForm)[0]);
  const data = text(form?.data);
  if (!data) return '';
  try {
    const bin = atob(data);
    const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
    return text(new TextDecoder().decode(bytes));
  } catch {
    return '';
  }
}

function addField(fields: Field[], label: string, value: string): void {
  if (value) fields.push({ label, value });
}

function renderFields(fields: Field[]): string {
  if (!fields.length) return '';
  return `<dl class="rp-ehds-fields">${fields
    .map(
      (field) =>
        `<div class="rp-ehds-field"><dt>${escapeHtml(field.label)}</dt><dd>${escapeHtml(
          field.value
        )}</dd></div>`
    )
    .join('')}</dl>`;
}

function renderGroup(path: string, fields: Field[], children = ''): string {
  if (!fields.length && !children) return '';
  return `<section class="rp-ehds-group">
    <h3>${escapeHtml(path)}</h3>
    ${renderFields(fields)}
    ${children}
  </section>`;
}

/** Build EHDS Imaging Report HTML from a local EEHRx document Bundle. */
export function renderEhdsImagingReportHtml(bundleText: string): string {
  let bundle: Rec;
  try {
    bundle = JSON.parse(bundleText) as Rec;
  } catch {
    return '<p class="rp-ehds-empty">Unable to read the imaging report Bundle.</p>';
  }
  if (text(bundle.resourceType) !== 'Bundle') {
    return '<p class="rp-ehds-empty">EEHRx preview is not a FHIR Bundle.</p>';
  }

  const resources = bundleResources(bundle);
  const composition = firstResource(resources, 'Composition');
  const patient = firstResource(resources, 'Patient');
  const report = firstResource(resources, 'DiagnosticReport');
  const study = firstResource(resources, 'ImagingStudy');
  const observations = resourcesOf(resources, 'Observation');
  const conditions = resourcesOf(resources, 'Condition');

  const patientName =
    text(asRec(asArr(patient?.name)[0])?.text) ||
    identifierValue(patient) ||
    text(composition?.subject && asRec(composition.subject)?.reference);
  const patientId = identifierValue(patient);
  const author = text(asRec(asArr(composition?.author)[0])?.display);
  const documentTitle = text(composition?.title) || 'Imaging report';
  const status = text(composition?.status) || text(report?.status);
  const date = text(composition?.date) || text(report?.effectiveDateTime);
  const accession = accessionFromReport(report);
  const identifier =
    identifierValue(report) || text(composition?.id) || text(bundle.id);

  const header: Field[] = [];
  addField(header, 'subject', [patientName, patientId].filter(Boolean).join(' · '));
  addField(header, 'identifier', identifier);
  addField(header, 'author', author);
  addField(header, 'date', date);
  addField(header, 'status', status);
  addField(header, 'documentType', '18748-4 Diagnostic imaging study');
  addField(header, 'documentTitle', documentTitle);
  addField(header, 'accessionNumber', accession);

  const indication = indicationFromReport(report);
  const orderFields: Field[] = [];
  addField(orderFields, 'orderReason', indication);
  addField(orderFields, 'clinicalQuestion', indication);

  const height = quantityText(observationByLoinc(observations, '8302-2'));
  const weight = quantityText(observationByLoinc(observations, '29463-7'));
  const pregnancyObs = observationByLoinc(observations, '82810-3');
  const pregnancy =
    codingText(pregnancyObs?.valueCodeableConcept) ||
    text(pregnancyObs?.valueString);
  const condition =
    codingText(conditions[0]?.code) ||
    text(asRec(conditions[0]?.code)?.text);
  const historyNarrative = sectionNarrative(composition, 'History');
  const procedureNarrative = sectionNarrative(composition, 'Procedure');
  const findingsNarrative = sectionNarrative(composition, 'Findings');
  const gender =
    text(patient?.gender) || narrativeLabeled(historyNarrative, 'Gender');
  const supportingObs: Field[] = [];
  addField(
    supportingObs,
    'observation',
    height
      ? `Body height ${height}`
      : narrativeLabeled(historyNarrative, 'Height')
        ? `Body height ${narrativeLabeled(historyNarrative, 'Height')}`
        : ''
  );
  addField(
    supportingObs,
    'observation',
    weight
      ? `Body weight ${weight}`
      : narrativeLabeled(historyNarrative, 'Weight')
        ? `Body weight ${narrativeLabeled(historyNarrative, 'Weight')}`
        : ''
  );
  const supportingFields: Field[] = [];
  addField(
    supportingFields,
    'condition',
    condition || narrativeLabeled(historyNarrative, 'Relevant condition')
  );
  addField(
    supportingFields,
    'pregnancyStatus',
    pregnancy || narrativeLabeled(historyNarrative, 'Pregnancy')
  );
  addField(supportingFields, 'sexForClinicalUse', gender);

  const modality =
    text(asRec(asArr(study?.modality)[0])?.code) ||
    text(asRec(asArr(study?.modality)[0])?.display) ||
    narrativeLabeled(procedureNarrative, 'Modality');
  const bodySite = narrativeLabeled(procedureNarrative, 'Body site');
  const contrast = narrativeLabeled(procedureNarrative, 'Contrast');
  const findings =
    decodePresentedForm(report) || findingsOnly(findingsNarrative);
  const examFields: Field[] = [];
  addField(examFields, 'modality', modality);
  addField(examFields, 'bodySite', bodySite);
  addField(examFields, 'medicationAdministration', contrast);
  addField(examFields, 'results', findings);

  const impressionNarrative = sectionNarrative(composition, 'Impression');
  const diagnosis = narrativeLabeled(impressionNarrative, 'Diagnosis');
  const impression =
    text(report?.conclusion) ||
    findingsOnly(impressionNarrative.replace(/\n?Diagnosis:[\s\S]*$/i, ''));
  const conclusionFields: Field[] = [];
  addField(conclusionFields, 'impression', impression);
  addField(conclusionFields, 'conditionOrFinding', diagnosis);

  const recommendationNarrative = sectionNarrative(composition, 'Recommendation');
  const recommendation = recommendationNarrative
    .replace(/\n?Follow-up:[\s\S]*$/i, '')
    .trim();
  const followUp = narrativeLabeled(recommendationNarrative, 'Follow-up');
  const recommendationFields: Field[] = [];
  addField(
    recommendationFields,
    'description',
    [recommendation, followUp ? `Follow-up: ${followUp}` : '']
      .filter(Boolean)
      .join('\n')
  );

  const comparison = narrativeLabeled(findingsNarrative, 'Comparison');
  const comparisonFields: Field[] = [];
  addField(comparisonFields, 'comparisonStudy', comparison);

  const studyUid = identifierValue(study, 'urn:dicom:uid').replace(/^urn:oid:/i, '');
  const studyFields: Field[] = [];
  addField(studyFields, 'identifier', studyUid);
  addField(studyFields, 'modality', modality);
  addField(studyFields, 'description', text(study?.description));

  const supportingChildren = renderFields(supportingObs);
  const body = [
    renderGroup('orderInformation', orderFields),
    renderGroup('supportingInformation', supportingFields, supportingChildren),
    renderGroup('examinationReport', examFields),
    renderGroup('conclusion', conclusionFields),
    renderGroup('recommendation', recommendationFields),
    renderGroup('comparisonStudy', comparisonFields),
    renderGroup('dicomStudyMetadata', studyFields),
  ]
    .filter(Boolean)
    .join('');

  return `<article class="rp-ehds-report">
    ${renderGroup('header', header)}
    ${renderGroup('body', [], body)}
  </article>`;
}
