import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_IMAGE_ORIENTATION_PATIENT,
  ensureSegPlaneOrientation,
  isValidImageOrientationPatient,
  referencedSeriesInstanceUIDFromSeg,
  resolveReferencedImageOrientationPatient,
} from '../../packages/ohif-extension/src/hub/ensure-seg-plane-orientation.ts';

describe('ensureSegPlaneOrientation', () => {
  it('no-ops for non-SEG', () => {
    const ds: Record<string, unknown> = { Modality: 'CR' };
    assert.equal(ensureSegPlaneOrientation(ds), false);
    assert.equal(ds.SharedFunctionalGroupsSequence, undefined);
  });

  it('injects default IOP when SEG has no plane orientation', () => {
    const ds: Record<string, unknown> = { Modality: 'SEG' };
    assert.equal(ensureSegPlaneOrientation(ds), true);
    const shared = ds.SharedFunctionalGroupsSequence as {
      PlaneOrientationSequence: { ImageOrientationPatient: number[] };
    };
    assert.deepEqual(
      shared.PlaneOrientationSequence.ImageOrientationPatient,
      [...DEFAULT_IMAGE_ORIENTATION_PATIENT]
    );
  });

  it('no-ops when shared PlaneOrientationSequence already has IOP', () => {
    const existing = [0, 1, 0, 0, 0, -1];
    const ds: Record<string, unknown> = {
      Modality: 'SEG',
      SharedFunctionalGroupsSequence: {
        PlaneOrientationSequence: { ImageOrientationPatient: existing },
      },
    };
    assert.equal(ensureSegPlaneOrientation(ds), false);
    const shared = ds.SharedFunctionalGroupsSequence as {
      PlaneOrientationSequence: { ImageOrientationPatient: number[] };
    };
    assert.deepEqual(
      shared.PlaneOrientationSequence.ImageOrientationPatient,
      existing
    );
  });

  it('no-ops when a per-frame group already has IOP', () => {
    const existing = [0, 1, 0, 0, 0, -1];
    const ds: Record<string, unknown> = {
      Modality: 'SEG',
      SharedFunctionalGroupsSequence: {},
      PerFrameFunctionalGroupsSequence: [
        {
          PlaneOrientationSequence: { ImageOrientationPatient: existing },
        },
      ],
    };
    assert.equal(ensureSegPlaneOrientation(ds), false);
  });

  it('normalizes array SharedFunctionalGroupsSequence and prefers getStudy IOP', () => {
    const fromRef = [0.866, 0.5, 0, -0.5, 0.866, 0];
    const ds: Record<string, unknown> = {
      Modality: 'SEG',
      StudyInstanceUID: '1.2.3',
      ReferencedSeriesSequence: [{ SeriesInstanceUID: '1.2.3.4' }],
      SharedFunctionalGroupsSequence: [{}],
    };
    assert.equal(
      ensureSegPlaneOrientation(ds, {
        getStudy: () => ({
          series: [
            {
              SeriesInstanceUID: '1.2.3.4',
              instances: [{ ImageOrientationPatient: fromRef }],
            },
          ],
        }),
      }),
      true
    );
    assert.ok(!Array.isArray(ds.SharedFunctionalGroupsSequence));
    const shared = ds.SharedFunctionalGroupsSequence as {
      PlaneOrientationSequence: { ImageOrientationPatient: number[] };
    };
    assert.deepEqual(
      shared.PlaneOrientationSequence.ImageOrientationPatient,
      fromRef
    );
  });
});

describe('isValidImageOrientationPatient', () => {
  it('accepts length-6 numeric arrays only', () => {
    assert.equal(isValidImageOrientationPatient([1, 0, 0, 0, 1, 0]), true);
    assert.equal(isValidImageOrientationPatient([1, 0, 0, 0, 1]), false);
    assert.equal(isValidImageOrientationPatient(undefined), false);
  });
});

describe('referencedSeriesInstanceUIDFromSeg', () => {
  it('reads SeriesInstanceUID from ReferencedSeriesSequence', () => {
    assert.equal(
      referencedSeriesInstanceUIDFromSeg({
        ReferencedSeriesSequence: [{ SeriesInstanceUID: '1.2.840' }],
      }),
      '1.2.840'
    );
    assert.equal(referencedSeriesInstanceUIDFromSeg({}), null);
  });
});

describe('resolveReferencedImageOrientationPatient', () => {
  it('returns null when study/series missing', () => {
    assert.equal(
      resolveReferencedImageOrientationPatient(
        { StudyInstanceUID: '1.2', Modality: 'SEG' },
        () => null
      ),
      null
    );
  });
});
