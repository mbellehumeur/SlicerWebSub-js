import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyCam1ToVolume3D,
  buildCam1SceneDoc,
  cameraPoseFromOps,
  cameraPoseRasToLps,
  distanceFromParallelScale,
  opsFromSceneUpdateContext,
  parallelScaleFromPoseDistance,
  poseWithDistance,
  rasToLps,
  readCam1PoseFromVolume3D,
  withSceneContext,
  type SceneOp,
} from '../../packages/ohif-extension/src/hub/apply-scene-camera.ts';

function volume3dServicesManager(cameraLps: Record<string, unknown> | null) {
  return {
    services: {
      viewportGridService: {
        getActiveViewportId: () => 'vp3d',
        getState: () => ({
          viewports: new Map([
            [
              'vp3d',
              {
                viewportId: 'vp3d',
                viewportOptions: { viewportType: 'volume3d' },
              },
            ],
          ]),
        }),
      },
      cornerstoneViewportService: {
        getCornerstoneViewport: () =>
          cameraLps
            ? {
                getCamera: () => cameraLps,
                setCamera: () => {},
                render: () => {},
              }
            : null,
      },
      displaySetService: {
        activeDisplaySets: [],
        getDisplaySetsForSeries: () => [],
      },
    },
  };
}

describe('rasToLps', () => {
  it('negates X and Y (self-inverse)', () => {
    const ras: [number, number, number] = [10, 20, 30];
    const lps = rasToLps(ras);
    assert.deepEqual(lps, [-10, -20, 30]);
    assert.deepEqual(rasToLps(lps), ras);
  });

  it('maps anatomical A look-from offset RAS +Y to LPS -Y', () => {
    const rasOffset: [number, number, number] = [0, 1, 0];
    assert.deepEqual(rasToLps(rasOffset), [0, -1, 0]);
  });
});

describe('opsFromSceneUpdateContext + cameraPoseFromOps', () => {
  it('extracts HandsHover-style cam1 put', () => {
    const context = [
      {
        key: 'scene',
        resource: {
          ops: [
            {
              op: 'put',
              id: 'cam1',
              node: {
                type: 'camera',
                id: 'cam1',
                position: [0, 400, 0],
                focalPoint: [0, 0, 0],
                viewUp: [0, 0, 1],
                viewAngle: 30,
              },
            },
          ],
        },
      },
    ];
    const ops = opsFromSceneUpdateContext(context);
    assert.equal(ops.length, 1);
    const pose = cameraPoseFromOps(ops);
    assert.ok(pose);
    assert.deepEqual(pose.position, [0, 400, 0]);
    assert.deepEqual(pose.focalPoint, [0, 0, 0]);
    assert.deepEqual(pose.viewUp, [0, 0, 1]);
    assert.equal(pose.viewAngle, 30);

    const lps = cameraPoseRasToLps(pose);
    assert.deepEqual(lps.position, [0, -400, 0]);
    assert.deepEqual(lps.focalPoint, [0, 0, 0]);
    assert.deepEqual(lps.viewUp, [0, 0, 1]);
  });

  it('applies patches after put', () => {
    const ops: SceneOp[] = [
      {
        op: 'put',
        id: 'cam1',
        node: {
          type: 'camera',
          position: [1, 2, 3],
          focalPoint: [0, 0, 0],
          viewUp: [0, 0, 1],
          viewAngle: 30,
        },
      },
      { op: 'patch', id: 'cam1', path: '#/position', value: [9, 8, 7] },
      { op: 'patch', id: 'cam1', path: '#/viewAngle', value: 25 },
    ];
    const pose = cameraPoseFromOps(ops);
    assert.ok(pose);
    assert.deepEqual(pose.position, [9, 8, 7]);
    assert.equal(pose.viewAngle, 25);
  });

  it('ignores non-scene context keys', () => {
    const ops = opsFromSceneUpdateContext([
      { key: 'livesync', resource: { ops: [{ op: 'put', id: 'cam1' }] } },
      { key: 'segmentation', resource: {} },
    ]);
    assert.equal(ops.length, 0);
    assert.equal(cameraPoseFromOps(ops), null);
  });
});

describe('parallelScale ↔ distance lock', () => {
  it('round-trips distance and parallelScale for viewAngle 30', () => {
    const scale = 200;
    const dist = distanceFromParallelScale(scale, 30);
    assert.ok(Math.abs(parallelScaleFromPoseDistance(dist, 30) - scale) < 1e-9);
    const pose = poseWithDistance(
      {
        position: [0, 999, 0],
        focalPoint: [0, 0, 0],
        viewUp: [0, 0, 1],
        viewAngle: 30,
      },
      dist
    );
    assert.ok(Math.abs(pose.position[1] - dist) < 1e-9);
  });
});

describe('applyCam1ToVolume3D parallelScale', () => {
  it('derives parallelScale from Hub dolly distance (not CS physical dist)', () => {
    let applied: Record<string, unknown> | null = null;
    const servicesManager = {
      services: {
        viewportGridService: {
          getActiveViewportId: () => 'vp3d',
          getState: () => ({
            viewports: new Map([
              [
                'vp3d',
                {
                  viewportId: 'vp3d',
                  viewportOptions: { viewportType: 'volume3d' },
                },
              ],
            ]),
          }),
        },
        cornerstoneViewportService: {
          getCornerstoneViewport: () => ({
            getCamera: () => ({
              // Physical CS distance differs from HandsHover virtual distance.
              position: [0, -4000, 0],
              focalPoint: [0, 0, 0],
              viewUp: [0, 0, 1],
              parallelScale: 200,
              viewAngle: 30,
            }),
            setCamera: (patch: Record<string, unknown>) => {
              applied = patch;
            },
            render: () => {},
          }),
        },
      },
    };

    // Hub distance 200 @ 30° → parallelScale = 200 * tan(15°).
    const ok = applyCam1ToVolume3D(servicesManager, {
      position: [0, 200, 0],
      focalPoint: [0, 0, 0],
      viewUp: [0, 0, 1],
      viewAngle: 30,
    });
    assert.equal(ok, true);
    assert.ok(applied);
    assert.ok(
      Math.abs(
        Number(applied.parallelScale) - parallelScaleFromPoseDistance(200, 30)
      ) < 1e-9
    );
    assert.deepEqual(applied.position, [0, -200, 0]);
  });
});

describe('readCam1PoseFromVolume3D + buildCam1SceneDoc', () => {
  it('normalizes RAS distance from parallelScale for STATUS seed', () => {
    const parallelScale = 200;
    const viewAngle = 28;
    const servicesManager = volume3dServicesManager({
      // Physical distance 400 LPS; STATUS should rewrite to parallelScale lock.
      position: [0, -400, 0],
      focalPoint: [0, 0, 0],
      viewUp: [0, 0, 1],
      viewAngle,
      parallelScale,
    });

    const expectedDist = distanceFromParallelScale(parallelScale, viewAngle);
    const pose = readCam1PoseFromVolume3D(servicesManager);
    assert.ok(pose);
    assert.ok(Math.abs(pose.position[1] - expectedDist) < 1e-6);
    assert.deepEqual(pose.focalPoint, [0, 0, 0]);
    assert.deepEqual(pose.viewUp, [0, 0, 1]);
    assert.equal(pose.viewAngle, viewAngle);

    const doc = buildCam1SceneDoc(servicesManager);
    assert.ok(doc);
    assert.equal(doc.nodes.cam1.type, 'camera');
    assert.equal(doc.nodes.cam1.id, 'cam1');
    assert.ok(Math.abs(doc.nodes.cam1.position[1] - expectedDist) < 1e-6);
    assert.equal(doc.nodes.cam1.viewAngle, viewAngle);
  });

  it('defaults viewAngle to 30 when missing', () => {
    const pose = readCam1PoseFromVolume3D(
      volume3dServicesManager({
        position: [10, 20, 30],
        focalPoint: [1, 2, 3],
        viewUp: [0, 0, 1],
      })
    );
    assert.ok(pose);
    assert.equal(pose.viewAngle, 30);
  });

  it('returns null when no volume3d viewport', () => {
    const servicesManager = {
      services: {
        viewportGridService: {
          getActiveViewportId: () => 'vpStack',
          getState: () => ({
            viewports: new Map([
              [
                'vpStack',
                {
                  viewportId: 'vpStack',
                  viewportOptions: { viewportType: 'stack' },
                },
              ],
            ]),
          }),
        },
        cornerstoneViewportService: {
          getCornerstoneViewport: () => ({
            getCamera: () => ({
              position: [0, -400, 0],
              focalPoint: [0, 0, 0],
              viewUp: [0, 0, 1],
            }),
          }),
        },
      },
    };
    assert.equal(readCam1PoseFromVolume3D(servicesManager), null);
    assert.equal(buildCam1SceneDoc(servicesManager), null);
  });

  it('returns null when camera vectors are incomplete', () => {
    assert.equal(
      readCam1PoseFromVolume3D(
        volume3dServicesManager({
          position: [0, -400, 0],
          focalPoint: [0, 0, 0],
          // missing viewUp
        })
      ),
      null
    );
    assert.equal(buildCam1SceneDoc(volume3dServicesManager(null)), null);
  });

  it('falls back to first volume3d when active is not 3D', () => {
    const servicesManager = {
      services: {
        viewportGridService: {
          getActiveViewportId: () => 'vpAxial',
          getState: () => ({
            viewports: new Map([
              [
                'vpAxial',
                {
                  viewportId: 'vpAxial',
                  viewportOptions: { viewportType: 'orthographic' },
                },
              ],
              [
                'vp3d',
                {
                  viewportId: 'vp3d',
                  viewportOptions: { viewportType: 'volume3d' },
                },
              ],
            ]),
          }),
        },
        cornerstoneViewportService: {
          getCornerstoneViewport: (id: string) =>
            id === 'vp3d'
              ? {
                  getCamera: () => ({
                    position: [100, 0, 0],
                    focalPoint: [0, 0, 0],
                    viewUp: [0, 0, 1],
                    viewAngle: 30,
                  }),
                }
              : null,
        },
      },
    };
    const pose = readCam1PoseFromVolume3D(servicesManager);
    assert.ok(pose);
    assert.deepEqual(pose.position, [-100, 0, 0]);
  });
});

describe('withSceneContext + STATUS payload', () => {
  it('replaces stale scene and keeps segmentation', () => {
    const parallelScale = 200;
    const viewAngle = 30;
    const sceneDoc = buildCam1SceneDoc(
      volume3dServicesManager({
        position: [0, -400, 0],
        focalPoint: [0, 0, 0],
        viewUp: [0, 0, 1],
        viewAngle,
        parallelScale,
      })
    );
    assert.ok(sceneDoc);
    const next = withSceneContext(
      [
        { key: 'study', resource: { id: 's1' } },
        { key: 'scene', resource: { nodes: { cam1: { type: 'camera' } } } },
        { key: 'segmentation', resource: { segmentations: [] } },
      ],
      sceneDoc
    );
    const keys = next.map(row => (row as { key: string }).key);
    assert.deepEqual(keys, ['study', 'segmentation', 'scene']);
    const scene = next.find(
      row => (row as { key?: string }).key === 'scene'
    ) as { resource: { nodes: { cam1: { position: number[] } } } };
    const expectedDist = distanceFromParallelScale(parallelScale, viewAngle);
    assert.ok(Math.abs(scene.resource.nodes.cam1.position[1] - expectedDist) < 1e-6);
  });

  it('omits scene when cam1 is unavailable', () => {
    const next = withSceneContext(
      [{ key: 'segmentation', resource: { segmentations: [] } }],
      null
    );
    assert.equal(next.length, 1);
    assert.equal((next[0] as { key: string }).key, 'segmentation');
  });

  it('STATUS-style context composition attaches RAS cam1', () => {
    const parallelScale = 200;
    const viewAngle = 30;
    const servicesManager = volume3dServicesManager({
      position: [0, -400, 0],
      focalPoint: [0, 0, 0],
      viewUp: [0, 0, 1],
      viewAngle,
      parallelScale,
    });
    // Same composition as buildStatusResponsePayload (seg then scene).
    const context = withSceneContext(
      [
        { key: 'study', resource: { id: 'study-1' } },
        { key: 'segmentation', resource: { segmentations: [] } },
      ],
      buildCam1SceneDoc(servicesManager)
    );
    const scene = context.find(
      row => (row as { key?: string }).key === 'scene'
    ) as { resource: { nodes: { cam1: Record<string, unknown> } } } | undefined;
    assert.ok(scene);
    assert.equal(scene.resource.nodes.cam1.type, 'camera');
    const expectedDist = distanceFromParallelScale(parallelScale, viewAngle);
    assert.ok(
      Math.abs(Number((scene.resource.nodes.cam1.position as number[])[1]) - expectedDist) <
        1e-6
    );
    assert.ok(
      context.some(row => (row as { key?: string }).key === 'segmentation')
    );
  });
});
