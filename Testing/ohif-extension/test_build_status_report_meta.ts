import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  enrichStatusContextFromDicom,
  reportMetaFromDicomStudy,
} from '../../packages/ohif-extension/src/hub/build-report-meta.ts';

const STUDY_UID = '1.2.840.1';

function fakeStudy() {
  return {
    StudyInstanceUID: STUDY_UID,
    StudyDescription: 'CT abdomen',
    StudyDate: '20240115',
    AccessionNumber: 'ACC-9',
    PatientID: 'P001',
    PatientName: { Alphabetic: 'DOE^JANE' },
    PatientSex: 'F',
    PatientWeight: 68,
    PatientSize: 1.65,
    series: [
      {
        SeriesInstanceUID: '1.2.840.2',
        SeriesNumber: 2,
        SeriesDescription: 'Portal venous',
        Modality: 'CT',
        instances: [
          {
            BodyPartExamined: 'ABDOMEN',
            ContrastBolusAgent: 'iodinated',
            ReasonForStudy: 'follow-up',
            Modality: 'CT',
          },
        ],
      },
    ],
  };
}

describe('OHIF STATUS reportMeta', () => {
  it('reads draft fields from a fake metadata store study', () => {
    const meta = reportMetaFromDicomStudy(fakeStudy());
    assert.equal(meta?.accessionNumber, 'ACC-9');
    assert.equal(meta?.patientSex, 'F');
    assert.equal(meta?.patientWeightKg, 68);
    assert.equal(meta?.patientSizeM, 1.65);
    assert.equal(meta?.bodyPartExamined, 'ABDOMEN');
    assert.equal(meta?.contrastBolusAgent, 'iodinated');
    assert.equal(meta?.series?.[0]?.uid, '1.2.840.2');
  });

  it('enriches ImagingStudy context and attaches reportMeta', () => {
    const context = [
      {
        key: 'study',
        resource: {
          resourceType: 'ImagingStudy',
          uid: STUDY_UID,
          identifier: [{ system: 'urn:dicom:uid', value: STUDY_UID }],
        },
      },
    ];
    const next = enrichStatusContextFromDicom(context, uid =>
      uid === STUDY_UID ? fakeStudy() : null
    );
    const study = next.find(
      item => (item as { key?: string }).key === 'study'
    ) as { resource: Record<string, unknown> };
    assert.equal(study.resource.description, 'CT abdomen');
    assert.equal(study.resource.started, '20240115');
    const report = next.find(
      item => (item as { key?: string }).key === 'reportMeta'
    ) as { resource: { accessionNumber?: string } };
    assert.equal(report.resource.accessionNumber, 'ACC-9');
  });
});
