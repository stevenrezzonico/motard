import test from 'node:test';
import assert from 'node:assert/strict';
import { createBikeModel } from '../src/bike.js';
import { FIRST_CONE } from '../src/bones.js';
import { Builder } from '../src/builder.js';
import { addCones } from '../src/cones.js';
import { prepared } from '../src/movers.js';
import { PROFILES } from '../src/quality.js';

const g = Builder();
createBikeModel().add(g, PROFILES.fast);
addCones(g, [0, 1, 2]);
const mesh = g.mesh(), got = prepared(mesh), at = new Float32Array(mesh.vertices), ids = new Uint8Array(mesh.vertices), { indices, solids, casters } = mesh, { ahead, plain } = got;
const triangles = (from, count, all = got.indices) => Array.from({ length: count / 3 }, (_, i) => all.subarray(from + i * 3, from + i * 3 + 3).join());

test('both orders hold every solid triangle once, those with holes stay where they were, and the near side comes first', () => {
  const want = triangles(0, solids, indices).sort(), z = (from) => { let sum = 0; for (let i = from; i < from + 30000; i++) sum += at[got.indices[i] * 7 + 2]; return sum / 30000; };
  assert.deepEqual(triangles(0, solids).sort(), want);
  assert.deepEqual(triangles(ahead, solids).sort(), want);
  assert.deepEqual(got.indices.subarray(solids, ahead), indices.subarray(solids));
  assert.equal(got.cuts, indices.length - solids);
  assert.ok(z(0) < -0.2 && z(ahead) > 0.2, `${z(0)} ${z(ahead)}`);
});

test('the cones stand together among the plain ones, so that they can be drawn without the bike', () => {
  const cone = (i) => ids[got.indices[plain.from + i] * 28 + 25] >= FIRST_CONE && ids[got.indices[plain.from + i] * 28 + 25] < FIRST_CONE + 3;
  assert.ok(plain.cones > 0 && plain.cones < plain.casters);
  for (let i = 0; i < plain.solids; i++) assert.equal(cone(i), i >= plain.cones && i < plain.casters);
});

test('the plain triangles are far fewer, none is empty, and no corner has gone far or to another bone', () => {
  assert.equal(plain.from + plain.solids, got.indices.length);
  assert.ok(plain.solids < solids * 0.7 && plain.casters < casters * 0.8 && plain.casters > 0, `${plain.solids} of ${solids}, ${plain.casters} of ${casters}`);
  const key = (i) => [0, 1, 2].map((k) => Math.floor(at[i * 7 + k] / 0.015)).join() + [0, 1, 2].map((k) => ids[i * 28 + 24 + k]).join(), left = new Map();
  for (const [from, to] of [[0, casters], [casters, solids]]) for (let i = from; i < to; i += 3) { const k = [0, 1, 2].map((c) => key(indices[i + c])).join(' '); left.set(k, (left.get(k) ?? 0) + 1); }
  for (const t of triangles(plain.from, plain.solids)) {
    const [a, b, c] = t.split(',').map(Number), k = [a, b, c].map(key).join(' ');
    assert.ok(a !== b && b !== c && c !== a);
    assert.ok(left.get(k) > 0, 'it comes from a triangle whose corners lay in the same cells');
    left.set(k, left.get(k) - 1);
  }
});
