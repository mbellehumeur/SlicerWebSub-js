/**
 * Render a local IHE IRA DiagnosticReport as a readable HTML report.
 * Extra study and narrative context comes from the matching local Bundle.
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

function bundleResources(bundleText: string | undefined): Rec[] {
  if (!bundleText) return [];
  try {
    const bundle = JSON.parse(bundleText) as Rec;
    return asArr(bundle.entry)
      .map((entry) => asRec(asRec(entry)?.resource))
      .filter((resource): resource is Rec => Boolean(resource));
  } catch {
    return [];
  }
}

function firstResource(resources: Rec[], type: string): Rec | null {
  return resources.find((resource) => text(resource.resourceType) === type) || null;
}

function resourcesOf(resources: Rec[], type: string): Rec[] {
  return resources.filter((resource) => text(resource.resourceType) === type);
}

function sectionNarrative(composition: Rec | null, title: string): string {
  if (!composition) return '';
  for (const section of asArr(composition.section)) {
    const rec = asRec(section);
    if (!rec || text(rec.title) !== title) continue;
    const narrative = stripXhtml(asRec(rec.text)?.div);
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

function accessionFromReport(report: Rec): string {
  for (const item of asArr(report.basedOn)) {
    const value = text(asRec(asRec(item)?.identifier)?.value);
    if (value) return value;
  }
  return '';
}

function indicationFromReport(report: Rec): string {
  for (const item of asArr(report.extension)) {
    const rec = asRec(item);
    if (
      text(rec?.url) !==
      'http://hl7.org/fhir/StructureDefinition/workflow-reasonCode'
    ) {
      continue;
    }
    const value = codingText(rec?.valueCodeableConcept);
    if (value) return value;
  }
  return '';
}

function decodePresentedForm(report: Rec): string {
  const form = asRec(asArr(report.presentedForm)[0]);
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

function renderGroup(title: string, fields: Field[]): string {
  if (!fields.length) return '';
  return `<section class="rp-ehds-group">
    <h3>${escapeHtml(title)}</h3>
    ${renderFields(fields)}
  </section>`;
}

/** Build IHE IRA HTML from a local DiagnosticReport and optional document Bundle. */
export function renderIheIraReportHtml(
  reportText: string,
  bundleText?: string
): string {
  let report: Rec;
  try {
    report = JSON.parse(reportText) as Rec;
  } catch {
    return '<p class="rp-ehds-empty">Unable to read the IHE IRA DiagnosticReport.</p>';
  }
  if (text(report.resourceType) !== 'DiagnosticReport') {
    return '<p class="rp-ehds-empty">IHE IRA preview is not a DiagnosticReport.</p>';
  }

  const resources = bundleResources(bundleText);
  const composition = firstResource(resources, 'Composition');
  const patient = firstResource(resources, 'Patient');
  const study = firstResource(resources, 'ImagingStudy');
  const contained = asArr(report.contained)
    .map((item) => asRec(item))
    .filter((item): item is Rec => Boolean(item));
  const observations = [
    ...resourcesOf(resources, 'Observation'),
    ...resourcesOf(contained, 'Observation'),
  ];
  const conditions = [
    ...resourcesOf(resources, 'Condition'),
    ...resourcesOf(contained, 'Condition'),
  ];

  const patientName =
    text(asRec(asArr(patient?.name)[0])?.text) ||
    identifierValue(patient) ||
    text(asRec(report.subject)?.reference);
  const historyNarrative = sectionNarrative(composition, 'History');
  const procedureNarrative = sectionNarrative(composition, 'Procedure');
  const findingsNarrative = sectionNarrative(composition, 'Findings');
  const impressionNarrative = sectionNarrative(composition, 'Impression');
  const recommendationNarrative = sectionNarrative(composition, 'Recommendation');

  const header: Field[] = [];
  addField(header, 'Status', text(report.status));
  addField(header, 'Identifier', identifierValue(report) || text(report.id));
  addField(
    header,
    'Patient',
    [patientName, identifierValue(patient)].filter(Boolean).join(' · ')
  );
  addField(header, 'Date', text(report.effectiveDateTime));
  addField(header, 'Issued', text(report.issued));
  addField(
    header,
    'Author',
    text(asRec(asArr(report.performer)[0])?.display) ||
      text(asRec(asArr(composition?.author)[0])?.display)
  );
  addField(header, 'Accession', accessionFromReport(report));
  addField(header, 'Type', '18748-4 Diagnostic imaging study');

  const history: Field[] = [];
  addField(history, 'Clinical indication', indicationFromReport(report));
  addField(
    history,
    'Height',
    quantityText(observationByLoinc(observations, '8302-2')) ||
      narrativeLabeled(historyNarrative, 'Height')
  );
  addField(
    history,
    'Weight',
    quantityText(observationByLoinc(observations, '29463-7')) ||
      narrativeLabeled(historyNarrative, 'Weight')
  );
  addField(
    history,
    'Gender',
    text(patient?.gender) || narrativeLabeled(historyNarrative, 'Gender')
  );
  addField(
    history,
    'Pregnancy',
    codingText(observationByLoinc(observations, '82810-3')?.valueCodeableConcept) ||
      narrativeLabeled(historyNarrative, 'Pregnancy')
  );
  addField(
    history,
    'Relevant condition',
    codingText(conditions[0]?.code) ||
      narrativeLabeled(historyNarrative, 'Relevant condition')
  );
  addField(history, 'Clinical summary', narrativeLabeled(findingsNarrative, 'Clinical summary'));

  const exam: Field[] = [];
  addField(
    exam,
    'Modality',
    text(asRec(asArr(study?.modality)[0])?.code) ||
      narrativeLabeled(procedureNarrative, 'Modality')
  );
  addField(exam, 'Body site', narrativeLabeled(procedureNarrative, 'Body site'));
  addField(exam, 'Contrast', narrativeLabeled(procedureNarrative, 'Contrast'));
  addField(
    exam,
    'Study description',
    text(study?.description) || narrativeLabeled(procedureNarrative, 'Study description')
  );
  addField(
    exam,
    'Study Instance UID',
    identifierValue(study, 'urn:dicom:uid').replace(/^urn:oid:/i, '')
  );
  addField(
    exam,
    'Findings',
    decodePresentedForm(report) || findingsOnly(findingsNarrative)
  );
  addField(exam, 'Comparison', narrativeLabeled(findingsNarrative, 'Comparison'));

  const impression: Field[] = [];
  addField(
    impression,
    'Impression',
    text(report.conclusion) ||
      impressionNarrative.replace(/\n?Diagnosis:[\s\S]*$/i, '').trim()
  );
  addField(
    impression,
    'Imaging diagnosis',
    narrativeLabeled(impressionNarrative, 'Diagnosis')
  );

  const recommendation: Field[] = [];
  addField(
    recommendation,
    'Recommendation',
    recommendationNarrative.replace(/\n?Follow-up:[\s\S]*$/i, '').trim()
  );
  addField(
    recommendation,
    'Follow-up',
    narrativeLabeled(recommendationNarrative, 'Follow-up')
  );

  return `<article class="rp-ehds-report">
    ${renderGroup('DiagnosticReport', header)}
    ${renderGroup('History', history)}
    ${renderGroup('Findings', exam)}
    ${renderGroup('Impression', impression)}
    ${renderGroup('Recommendation', recommendation)}
  </article>`;
}
