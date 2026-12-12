/**
 * STATUS sceneview → HandsHover ViewMode mapping.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  activeViewportFromSceneview,
  activeViewportFromStatusResponses,
  sceneviewFromContext,
  viewModeFromActiveViewport,
  viewportKindFromActive,
} from '../../packages/hands-hover/active-viewport.ts';
import {
  buildActivateViewportOps,
  buildStackPanOps,
  buildStackScrollOps,
  buildStackZoomOps,
} from '../../packages/hands-hover/scene-update.ts';

describe('active viewport from STATUS sceneview', () => {
  it('maps IRA threeD / axial cells', () => {
    assert.equal(viewModeFromActiveViewport('threeD', 'volume3d'), '3D');
    assert.equal(viewModeFromActiveViewport('axial', 'stack'), 'Red');
    assert.equal(viewModeFromActiveViewport('coronal', 'stack'), 'Green');
    assert.equal(viewModeFromActiveViewport('sagittal', 'stack'), 'Yellow');
    assert.equal(viewModeFromActiveViewport('oblique', 'stack'), 'Oblique');
  });

  it('maps OHIF volume3d vs stack types', () => {
    assert.equal(viewModeFromActiveViewport('viewport-1', 'volume3d'), '3D');
    assert.equal(viewModeFromActiveViewport('viewport-2', 'stack'), 'Stack');
    assert.equal(
      viewModeFromActiveViewport('viewport-3', 'orthographic'),
      'Stack'
    );
  });

  it('classifies 2D vs 3D kind', () => {
    assert.equal(viewportKindFromActive('threeD', 'volume3d'), '3D');
    assert.equal(viewportKindFromActive('axial', 'stack'), '2D');
    assert.equal(viewportKindFromActive('vp-1', 'orthographic'), '2D');
  });

  it('parses sceneview payload with layout and name', () => {
    const info = activeViewportFromSceneview(
      {
        display: { activeViewId: 'axial', layoutName: 'threeOne' },
        viewports: [
          { viewId: 'threeD', name: 'threeD', viewportType: 'volume3d' },
          { viewId: 'axial', name: 'Axial', viewportType: 'stack' },
        ],
      },
      'SLICERLIVE-IRA',
      'IRA-abc'
    );
    assert.ok(info);
    assert.equal(info!.activeViewId, 'axial');
    assert.equal(info!.viewportType, 'stack');
    assert.equal(info!.viewportName, 'Axial');
    assert.equal(info!.viewportKind, '2D');
    assert.equal(info!.layoutName, 'threeOne');
    assert.equal(info!.mode, 'Red');
    assert.equal(info!.subscriberName, 'IRA-abc');
  });

  it('builds OHIF stack scroll/zoom/pan ops', () => {
    assert.deepEqual(buildStackScrollOps('vp-a', 3), [
      { op: 'scroll', id: 'vp-a', delta: 3 },
    ]);
    assert.deepEqual(buildStackZoomOps('vp-a', 1.2), [
      { op: 'zoom', id: 'vp-a', factor: 1.2 },
    ]);
    assert.deepEqual(buildStackPanOps('vp-a', 0.1, -0.2), [
      { op: 'pan', id: 'vp-a', dx: 0.1, dy: -0.2 },
    ]);
    assert.deepEqual(buildStackZoomOps('vp-a', 1), []);
    assert.deepEqual(buildActivateViewportOps(1), [
      { op: 'activateViewport', delta: 1 },
    ]);
    assert.deepEqual(buildActivateViewportOps(-2), [
      { op: 'activateViewport', delta: -2 },
    ]);
    assert.deepEqual(buildActivateViewportOps(0), []);
  });

  it('extracts sceneview from scene-update context', () => {
    const sceneview = {
      display: { activeViewId: 'vp-stack', layoutName: 'grid' },
      viewports: [
        { viewId: 'vp-stack', name: 'Stack', viewportType: 'stack' },
      ],
    };
    const resource = sceneviewFromContext([
      { key: 'scene', resource: { nodes: {} } },
      { key: 'sceneview', resource: sceneview },
    ]);
    assert.deepEqual(resource, sceneview);
    const info = activeViewportFromSceneview(resource, 'OHIF', 'OHIF-1');
    assert.ok(info);
    assert.equal(info!.activeViewId, 'vp-stack');
    assert.equal(info!.mode, 'Stack');
    assert.equal(info!.viewportKind, '2D');
    assert.equal(info!.layoutName, 'grid');
  });

  it('prefers OHIF over IRA in collated STATUS', () => {
    const info = activeViewportFromStatusResponses([
      {
        productName: 'SLICERLIVE-IRA',
        subscriber: 'IRA-1',
        data: {
          product: 'SLICERLIVE-IRA',
          sceneview: {
            display: { activeViewId: 'axial', layoutName: 'threeOne' },
            viewports: [{ viewId: 'axial', viewportType: 'stack' }],
          },
        },
      },
      {
        productName: 'OHIF',
        subscriber: 'OHIF-xyz',
        data: {
          product: 'OHIF',
          sceneview: {
            display: {
              activeViewId: 'vp-3d',
              layoutName: 'slicerFourUp',
            },
            viewports: [
              { viewId: 'vp-3d', name: 'Volume', viewportType: 'volume3d' },
            ],
          },
        },
      },
    ]);
    assert.ok(info);
    assert.equal(info!.productName, 'OHIF');
    assert.equal(info!.subscriberName, 'OHIF-xyz');
    assert.equal(info!.mode, '3D');
    assert.equal(info!.viewportKind, '3D');
    assert.equal(info!.layoutName, 'slicerFourUp');
    assert.equal(info!.viewportName, 'Volume');
  });
});
