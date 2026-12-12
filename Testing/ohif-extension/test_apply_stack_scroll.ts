/**
 * Stack gesture ops coalesce / apply helpers (no Cornerstone runtime).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { opsFromSceneUpdateContext } from '../../packages/ohif-extension/src/hub/apply-scene-camera.ts';

describe('stack scroll scene-update ops', () => {
  it('extracts scroll/zoom/pan/activateViewport ops from scene context', () => {
    const ops = opsFromSceneUpdateContext([
      {
        key: 'scene',
        resource: {
          ops: [
            { op: 'scroll', id: 'vp-1', delta: 2 },
            { op: 'zoom', id: 'vp-1', factor: 1.1 },
            { op: 'pan', id: 'vp-1', dx: 0.01, dy: -0.02 },
            { op: 'activateViewport', delta: 1 },
            { op: 'put', id: 'cam1', node: { type: 'camera' } },
          ],
        },
      },
    ]);
    assert.equal(ops.length, 5);
    assert.equal(ops[0].op, 'scroll');
    assert.equal(ops[1].op, 'zoom');
    assert.equal(ops[2].op, 'pan');
    assert.equal(ops[3].op, 'activateViewport');
    assert.equal(ops[3].delta, 1);
  });
});
