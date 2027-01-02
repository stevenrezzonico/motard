import test from 'node:test';
import assert from 'node:assert/strict';
import { createBikeModel } from '../src/bike.js';
import { Builder } from '../src/builder.js';
import { BONE } from '../src/bones.js';
import { HEAD, HUB_FRONT, HUB_REAR, SCALE, SHOCK_LOW, SHOCK_TOP } from '../src/fit.js';
import { LIVERY, PARTS, SHAPES, paintOf } from '../src/livery.js';
import { SURFACE } from '../src/look.js';
import { CROWN, RAKE, TUNING, WHEEL_RADIUS } from '../src/physics.js';
import { addBody } from '../src/motard-body.js';
import { addRolling } from '../src/motard-rolling.js';
import { PROFILES } from '../src/quality.js';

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

test("the bike's small stuff costs at most 35000 triangles, and throws hardly any shadow", () => {
  const [plain, fine] = [0, 1].map((level) => { const g = Builder(); g.fine = level; addBody(g); addRolling(g); const { indices, casters } = g.mesh(); return [indices.length / 3, casters / 3]; });
  assert.ok(fine[0] > plain[0] && fine[0] <= plain[0] + 35000 && fine[1] <= plain[1] + 5000, `${plain} plain, ${fine} fine`);
});

test('bike and rider cost Ultra at most 350000 triangles', () => {
  const g = Builder(); createBikeModel().add(g, PROFILES.ultra);
  assert.ok(g.mesh().indices.length / 3 < 350000, `${g.mesh().indices.length / 3} triangles`);
});

test('both wheels sit on their hubs and touch the ground', () => {
  for (const [bone, hub] of [['front', HUB_FRONT], ['rear', HUB_REAR]]) {
    const tyre = on(bone, 'tyre');
    ['x', 'y', 'z'].forEach((k, axis) => { const [a, b] = range(tyre, (p) => p[axis]); near((a + b) / 2, hub[k], 0.002, `${bone} ${k}`); });
    near(range(tyre, (p) => p[1])[0], -0.65, 0.01, `${bone} tyre's lowest point`);
  }
});

test('a leaned tyre neither sinks into the ground nor floats above it', () => {
  for (const [bone, hub] of [['front', HUB_FRONT], ['rear', HUB_REAR]]) for (let lean = 0; lean < 0.95; lean += 0.05) {
    const low = Math.max(...on(bone, 'tyre').map(({ p: [x, y, z] }) => Math.hypot(y - hub.y, z - hub.z) * Math.cos(lean) + x * Math.sin(lean)));
    near(low, (WHEEL_RADIUS - CROWN) * Math.cos(lean) + CROWN, 0.002, `${bone} tyre at ${lean.toFixed(2)} rad`);
  }
});

test('the fork legs turn from lock to lock without touching the bodywork', () => {
  const body = Builder(); addBody(body);
  const data = new Float32Array(body.mesh().vertices), up = [Math.cos(RAKE), -Math.sin(RAKE)];
  let gap = Infinity;
  for (const turn of [-TUNING.steerLock, TUNING.steerLock]) for (const side of [-1, 1]) for (let i = 0; i < data.length; i += 7) {
    const y = data[i + 1] - HEAD.y, z = data[i + 2] - HEAD.z, along = (y * up[0] + z * up[1]) / SCALE, ahead = z * up[0] - y * up[1];
    if (along > 0.12 || along < -0.76) continue;
    const x = data[i] * Math.cos(turn) - ahead * Math.sin(turn), forward = data[i] * Math.sin(turn) + ahead * Math.cos(turn);
    gap = Math.min(gap, Math.hypot(x - side * 0.098 * SCALE, forward - 0.018 * SCALE) - (along < -0.26 ? 0.04 : 0.0295) * SCALE); // the guard on the lower leg is wider and slides up
  }
  assert.ok(gap > 0.004, `${(gap * 1000).toFixed(1)} mm`);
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

test('every wheel one can choose turns clear of the brakes, joins hub and rim, and stays in the budget', () => {
  const [, , designs] = SHAPES.Wheels.frontWheel;
  try {
    for (const shape of Object.keys(designs)) for (const fine of [0, 1]) {
      LIVERY.shape = { frontWheel: shape, rearWheel: shape };
      const g = Builder(); g.fine = fine; addRolling(g);
      const { vertices, indices, casters, owners } = g.mesh(), f = new Float32Array(vertices), ids = new Uint8Array(vertices);
      assert.ok(indices.length / 3 < 60000 && casters / 3 < 25000 + fine * 5000, `${shape}: ${indices.length / 3} triangles, ${casters / 3} cast a shadow`);
      for (const [bone, held, hub] of [['front', 'lower', HUB_FRONT], ['rear', 'swing', HUB_REAR]]) {
        const of = (part, bone) => { const out = []; owners.forEach((o, t) => { if (PARTS[o - 1] === part) for (let k = 0; k < 3; k++) { const v = indices[t * 3 + k]; if (ids[v * 28 + 25] === BONE[bone]) out.push([Math.abs(f[v * 7]), Math.hypot(f[v * 7 + 1] - hub.y, f[v * 7 + 2] - hub.z)]); } }); return out; };
        const spokes = of(`${bone}Spokes`, bone), brake = of('calipers', held), r = spokes.map((p) => p[1]), near = Math.min(...brake.map((p) => p[1]));
        assert.ok(Math.min(...r) < 0.067 * SCALE && Math.max(...r) > 0.184 * SCALE && Math.max(...r) < 0.2159 * SCALE, `${shape} ${bone}: from ${Math.min(...r)} to ${Math.max(...r)}`);
        const wide = Math.max(...spokes.filter((p) => p[1] > near - 0.005).map((p) => p[0])), gap = Math.min(...brake.map((p) => p[0])) - wide;
        assert.ok(gap > 0.004, `${shape} ${bone}: ${(gap * 1000).toFixed(1)} mm to the caliper`);
      }
    }
  } finally { LIVERY.shape = {}; }
});

test('a cast wheel has one colour until its spokes get their own', () => {
  try {
    LIVERY.paint = { rearRim: 0x123456 };
    const wire = [paintOf('rearSpokes'), paintOf('rearHub')];
    LIVERY.shape = { rearWheel: 'five' };
    assert.deepEqual([paintOf('rearSpokes'), paintOf('rearHub'), paintOf('frontSpokes')], [0x123456, 0x123456, wire[0]]);
    LIVERY.paint.rearSpokes = 0xffffff;
    assert.equal(paintOf('rearSpokes'), 0xffffff);
    LIVERY.shape = {}; delete LIVERY.paint.rearSpokes;
    assert.deepEqual([paintOf('rearSpokes'), paintOf('rearHub')], wire);
  } finally { LIVERY.shape = {}; LIVERY.paint = {}; }
});
