import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { FlightWorld, horizonGeometry, landscapes, sceneryBudget } from '../engine/flightWorld';
import { TriBatch } from '../engine/triBatch';
import { REGION_PALETTES } from '../data/catalogs';

test('each catalog region has a repeatable horizon outside the central flight path', () => {
  assert.deepEqual(Object.keys(landscapes).sort(), REGION_PALETTES.map((m) => m.id).sort());
  for (const id of Object.keys(landscapes) as (keyof typeof landscapes)[]) {
    const a = horizonGeometry(id, 22);
    const b = horizonGeometry(id, 22);
    const pos = a.getAttribute('position');
    assert.deepEqual(pos.array, b.getAttribute('position').array);
    assert.equal(pos.count, a.getAttribute('color').count);
    assert.equal(pos.count, a.getAttribute('uv').count);
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Math.abs(pos.getX(i)) > 32);
      assert.ok(Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
    }
    a.dispose();
    b.dispose();
  }
});

test('low detail disables weather and old horizon buffers are released on sector changes', () => {
  assert.equal(sceneryBudget('LOW').particles, 0);
  assert.ok(sceneryBudget('MOBILE_HIGH').rows < sceneryBudget('HIGH').rows);
  const world = new FlightWorld();
  const scene = new THREE.Scene();
  scene.add(world.root);
  world.step('SOLAR_VALLEY', 'ULTRA', 0, 1, 0.033, true);
  const mesh = world.root.children[0] as THREE.Mesh;
  const geo = mesh.geometry;
  let released = 0;
  geo.addEventListener('dispose', () => released++);
  for (let i = 0; i < 100; i++) world.step('SOLAR_VALLEY', 'ULTRA', i, 10, 0.033, true);
  assert.equal(released, 0);
  assert.equal(mesh.geometry, geo);
  world.step('CRYO_HORIZON', 'LOW', 0, 1, 0.033, false);
  assert.equal(released, 1);
  assert.ok(world.root.children.filter((o) => o.visible).every((o) => o instanceof THREE.Mesh));
  world.reset();
  assert.equal(world.root.visible, false);
  world.dispose();
  assert.equal(scene.children.length, 0);
});

test('Tri batches follow pickup coordinates and clear on returning to hangar', () => {
  const batch = new TriBatch();
  const group = new THREE.Group();
  const spinNode = new THREE.Object3D();
  spinNode.position.y = 1.6;
  group.position.set(3, 0, -20);
  batch.update([{ group, spinNode }, { group }]);
  for (const layer of batch.root.children as THREE.InstancedMesh[]) {
    assert.equal(layer.count, 1);
    const mat = new THREE.Matrix4();
    layer.getMatrixAt(0, mat);
    const position = new THREE.Vector3().setFromMatrixPosition(mat);
    assert.equal(position.x, 3);
    assert.ok(Math.abs(position.y - 1.6) < 0.001);
    assert.ok(Math.abs(position.z + 20) < 0.1);
  }
  batch.update([]);
  assert.equal(batch.root.visible, false);
  batch.dispose();
});
