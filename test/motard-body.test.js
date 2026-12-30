import test from 'node:test';
import assert from 'node:assert/strict';
import { Builder } from '../src/builder.js';
import { BONE } from '../src/bones.js';
import { PEG, SEAT } from '../src/fit.js';
import { shroudUV } from '../src/livery.js';
import { SURFACE } from '../src/look.js';
import { addBody } from '../src/motard-body.js';
import { TAIL } from '../src/physics.js';

const g = Builder(); addBody(g);
const { vertices, indices, casters } = g.mesh(), f = new Float32Array(vertices), u16 = new Uint16Array(vertices), ids = new Uint8Array(vertices), verts = [];
for (let i = 0; i < f.length / 7; i++) verts.push({ x: f[i * 7], y: f[i * 7 + 1], z: f[i * 7 + 2], v: u16[i * 14 + 9] / 65535, surface: ids[i * 28 + 24], bone: ids[i * 28 + 25] });
const most = (list, of) => list.reduce((a, b) => (of(b) > of(a) ? b : a));

test('the body keeps to its budget, its bone and its place', () => {
  assert.ok(indices.length / 3 < 55000, `${indices.length / 3} triangles`);
  assert.ok(casters / 3 < 20000, `${casters / 3} cast a shadow`);
  assert.ok(verts.every((v) => v.bone === BONE.chassis));
  for (const [axis, lo, hi] of [['x', -0.27, 0.27], ['y', -0.45, 0.48], ['z', -1.08, 0.50]]) for (const v of verts) assert.ok(v[axis] > lo && v[axis] < hi, `${axis} ${v[axis]}`);
});

test('the fender ends where the physics scrapes it', () => {
  const tip = verts.reduce((a, b) => (b.z < a.z ? b : a));
  assert.ok(Math.hypot(tip.x, tip.y - TAIL.y, tip.z - TAIL.z) < 0.01, JSON.stringify(tip));
});

test('seat and footpegs are where the rider reaches for them', () => {
  for (const p of SEAT) { const top = most(verts.filter((v) => Math.abs(v.x) < 0.05 && Math.abs(v.z - p.z) < 0.02 && Math.abs(v.y - p.y) < 0.04), (v) => v.y); assert.ok(Math.abs(top.y - p.y) < 0.012, `seat at z ${p.z}: ${top.y}, not ${p.y}`); }
  const peg = most(verts.filter((v) => Math.hypot(v.x - PEG.x, v.z - PEG.z) < 0.03), (v) => -Math.abs(v.y - PEG.y));
  assert.ok(Math.abs(peg.y - PEG.y) < 0.006, `peg ${peg.y}, not ${PEG.y}`);
});

test('each side wears its own graphics', () => { // the lettering would read backwards otherwise
  const middle = (shroudUV(0, 0, true)[1] + shroudUV(0, 9, false)[1]) / 2, painted = verts.filter((v) => v.surface === SURFACE.livery);
  assert.ok(painted.length > 500);
  for (const v of painted) assert.equal(v.v < middle, v.x < 0);
});
