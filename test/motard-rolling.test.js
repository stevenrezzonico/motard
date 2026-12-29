import test from 'node:test';
import assert from 'node:assert/strict';
import { Builder } from '../src/builder.js';
import { BONE } from '../src/bones.js';
import { HUB_FRONT, HUB_REAR, SHOCK_LOW, SHOCK_TOP } from '../src/fit.js';
import { SURFACE } from '../src/look.js';
import { RAKE } from '../src/physics.js';
import { addRolling } from '../src/motard-rolling.js';

const g = Builder(); addRolling(g);
const { vertices, indices, casters } = g.mesh(), f = new Float32Array(vertices), ids = new Uint8Array(vertices), verts = [];
for (let i = 0; i < f.length / 7; i++) { const o = i * 28 + 24; verts.push({ p: [f[i * 7], f[i * 7 + 1], f[i * 7 + 2]], surface: ids[o], bone: ids[o + 1], second: ids[o + 2], share: ids[o + 3] }); }
const range = (list, of) => list.reduce(([lo, hi], v) => [Math.min(lo, of(v.p)), Math.max(hi, of(v.p))], [Infinity, -Infinity]);
const near = (a, b, off, what) => assert.ok(Math.abs(a - b) <= off, `${what}: ${a}, not ${b}`);
const on = (bone, surface) => verts.filter((v) => v.bone === BONE[bone] && v.surface === SURFACE[surface]);

test('the moving half of the bike keeps to its budget and its place', () => {
  assert.ok(indices.length / 3 < 55000, `${indices.length / 3} triangles`);
  assert.ok(casters / 3 < 20000, `${casters / 3} cast a shadow`);
  assert.ok(verts.every((v) => v.p.every(Number.isFinite)));
  for (const [axis, lo, hi] of [[0, -0.46, 0.46], [1, -0.66, 0.65], [2, -1.06, 1.06]]) { const [a, b] = range(verts, (p) => p[axis]); assert.ok(a > lo && b < hi, `axis ${axis}: ${a} to ${b}`); }
});

test('both wheels sit on their hubs and touch the ground', () => {
  for (const [bone, hub] of [['front', HUB_FRONT], ['rear', HUB_REAR]]) {
    const tyre = on(bone, 'tyre');
    ['x', 'y', 'z'].forEach((k, axis) => { const [a, b] = range(tyre, (p) => p[axis]); near((a + b) / 2, hub[k], 0.002, `${bone} ${k}`); });
    near(range(tyre, (p) => p[1])[0], -0.65, 0.01, `${bone} tyre's lowest point`);
  }
});

test('fork and shock stay joined over the whole stroke', () => {
  const up = ([, y, z]) => y * Math.cos(RAKE) - z * Math.sin(RAKE), tube = range(on('lower', 'chrome'), up)[1], outer = range(on('steer', 'anod'), up)[0];
  assert.ok(tube - outer > 0.07 + 0.02, `${tube - outer} m of fork tube inside the outer one at rest, 0.07 of it comes out`);
  const d = [SHOCK_LOW.y - SHOCK_TOP.y, SHOCK_LOW.z - SHOCK_TOP.z], l = Math.hypot(...d), down = ([x, y, z]) => (Math.abs(x) < 0.035 ? (y * d[0] + z * d[1]) / l : -9);
  assert.ok(range(on('shockA', 'anod'), down)[1] - range(on('shockB', 'chrome'), down)[0] > 0.02);
});

test('lines bend between the right bones', () => {
  const pairs = new Set(verts.filter((v) => v.share > 0 && v.share < 255).map((v) => `${v.bone} ${v.second}`));
  assert.deepEqual(pairs, new Set([['steer', 'lower'], ['steer', 'chassis'], ['chassis', 'swing']].map(([a, b]) => `${BONE[a]} ${BONE[b]}`)));
});
