import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createDefaultProfile, decodeProfile } from '../utils/storage';
import { FrameBudget, graphicsBudget, effectsDefaults } from './graphics';
import { TriBatch } from '../engine/triBatch';
import { makeDetail } from '../engine/surfaceDetail';

test('mobile tiers avoid captures, relief, smoke and post; shadows follow the master switch', () => {
  const p = createDefaultProfile();
  for (const tier of ['LOW', 'MOBILE_HIGH'] as const) {
    const b = graphicsBudget(tier, p);
    assert.equal(b.cascades, tier === 'LOW' ? 0 : 1);
    assert.equal(b.relief + b.rays, 0);
    assert.ok(!b.reflections && !b.iceMirror && !b.speedBlur && !b.smoke && !b.bloom);
  }
  assert.equal(graphicsBudget('HIGH', p).cascades, 2);
  assert.equal(graphicsBudget('ULTRA', p).cascades, 3);
  assert.equal(graphicsBudget('ULTRA', { ...p, shadowsEnabled: false }).cascades, 0);
  assert.ok(
    graphicsBudget('HIGH', p, true).captureInterval > graphicsBudget('HIGH', p).captureInterval,
  );
});
test('legacy saves migrate and manual effect switches survive reload', () => {
  const legacy = decodeProfile('{"credits":1200}');
  assert.deepEqual(legacy.effects, effectsDefaults);
  const p = decodeProfile(
    JSON.stringify({
      ...legacy,
      effects: {
        smoke: false,
        cascades: false,
        relief: false,
        iceMirror: false,
        reflections: false,
        speedBlur: false,
      },
      bloomEnabled: false,
    }),
  );
  const b = graphicsBudget('ULTRA', p);
  assert.equal(b.cascades, 1);
  assert.equal(b.relief, 0);
  assert.ok(!b.reflections && !b.iceMirror && !b.speedBlur && !b.smoke && !b.bloom);
  assert.deepEqual(
    decodeProfile('{"credits":1200,"effects":{"relief":"false"}}').effects,
    effectsDefaults,
  );
});
test('dynamic resolution respects 30 fps pacing, ignores background gaps and recovers', () => {
  const budget = new FrameBudget();
  for (let i = 0; i < 180; i++) budget.step(33, 30);
  assert.equal(budget.scale, 1);
  for (let i = 0; i < 900; i++) budget.step(33, 60);
  assert.equal(budget.scale, 0.6);
  for (let i = 0; i < 90; i++) budget.step(900, 60);
  assert.equal(budget.scale, 0.6);
  for (let i = 0; i < 900; i++) budget.step(16.67, 60);
  assert.equal(budget.scale, 1);
});
test('Tri LOD reduces rim instances without dropping distant collectible cores', () => {
  const batch = new TriBatch();
  const items = [-250, -10].map((z) => {
    const group = new THREE.Group();
    group.position.z = z;
    return { group, spinNode: new THREE.Object3D() };
  });
  batch.update(items, 120);
  const layers = batch.root.children as THREE.InstancedMesh[];
  assert.deepEqual(
    layers.map((m) => m.count),
    [2, 1, 2],
  );
  assert.ok(layers.every((m) => m.layers.isEnabled(1)));
  const matrix = new THREE.Matrix4();
  layers[1].getMatrixAt(0, matrix);
  assert.equal(matrix.elements[14], -10);
  batch.dispose();
});
test('surface maps are repeatable and have distinct material profiles', () => {
  const a = makeDetail('stone'),
    b = makeDetail('stone'),
    c = makeDetail('paint');
  assert.deepEqual(a.packed.image.data, b.packed.image.data);
  assert.notDeepEqual(a.normal.image.data, c.normal.image.data);
  for (const d of [a, b, c]) d.dispose();
});
