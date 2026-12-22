import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  mergeIdReportMetaOntoContext,
  reportMetaFromContext,
} from '../../packages/reporting/report-meta.ts';
import { copyEuEditorFields } from '../../packages/reporting/openehr-eu.ts';
import { withEuDefaults } from '../../packages/reporting/openehr-eu.ts';

describe('reporting ID STATUS reportMeta', () => {
  it('merges ID DICOM fields onto worklist open identity', () => {
    const worklist = [
      {
        key: 'study',
        resource: {
          resourceType: 'ImagingStudy',
          uid: '1.2.3',
          identifier: [
            { system: 'urn:cast:open-mode', value: 'idc' },
            { system: 'urn:dicom:uid', value: '1.2.3' },
          ],
        },
      },
    ];
    const id = [
      {
        key: 'study',
        resource: {
          resourceType: 'ImagingStudy',
          uid: '1.2.3',
          description: 'CT abdomen',
          started: '20240115',
          series: [{ uid: '1.2.4', description: 'Portal venous', modality: { coding: [{ code: 'CT' }] } }],
        },
      },
      {
        key: 'reportMeta',
        resource: {
          accessionNumber: 'ACC-9',
          patientSex: 'F',
          patientWeightKg: 68,
          patientSizeM: 1.65,
          bodyPartExamined: 'ABDOMEN',
          reasonForStudy: 'follow-up',
        },
      },
    ];
    const merged = mergeIdReportMetaOntoContext(worklist, id);
    const study = merged.find(
      item => (item as { key?: string }).key === 'study'
    ) as { resource: Record<string, unknown> };
    assert.equal(study.resource.description, 'CT abdomen');
    assert.equal(
      (study.resource.identifier as Array<{ value: string }>)[0].value,
      'idc'
    );
    const meta = reportMetaFromContext(merged);
    assert.equal(meta?.accessionNumber, 'ACC-9');
    assert.equal(meta?.patientSex, 'F');
  });

  it('keeps non-empty editor fields and fills empty ones from the new draft', () => {
    const existing = withEuDefaults({
      compositionUid: '',
      ehrId: '',
      templateId: 'Imaging report EU',
      accession: 'TYPED',
      gender: '',
      bodyWeightKg: '',
    });
    const draft = withEuDefaults({
      compositionUid: '',
      ehrId: '',
      templateId: 'Imaging report EU',
      accession: 'ACC-9',
      gender: 'Female',
      bodyWeightKg: '68',
      heightCm: '165',
      clinicalIndication: 'follow-up',
    });
    copyEuEditorFields(existing, draft);
    assert.equal(draft.accession, 'TYPED');
    assert.equal(draft.gender, 'Female');
    assert.equal(draft.bodyWeightKg, '68');
    assert.equal(draft.heightCm, '165');
    assert.equal(draft.clinicalIndication, 'follow-up');
  });
});
