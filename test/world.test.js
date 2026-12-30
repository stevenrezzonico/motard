import test from 'node:test';
import assert from 'node:assert/strict';
import { contact, heightAt, hidden, walls, BARRIER, BARRIERS, CONTAINERS, CONTAINER, FEATURES, LOT, STACKS, STRIPS, TRACKS, createCones } from '../src/world.js';

const [STRIP] = STRIPS, [TRACK] = TRACKS;

const at = (x, y, z) => ({ ...contact(x, y, z, {}) });
const byType = (type) => FEATURES.find((f) => f.type === type);

test('flat ground', () => assert.deepEqual(at(0, 0.5, -60), { d: 0.5, x: 0, y: 1, z: 0, on: null }));

test('contact distance and normal agree with every ramp surface', () => {
  for (const f of FEATURES) for (let i = 1; i < 60; i++) {
    const u = (f.length * i) / 60, [x, z] = [f.x + f.sin * u, f.z + f.cos * u], y = heightAt(x, z), c = at(x, y, z);
    assert.ok(Math.abs(c.d) < 1e-6, `${f.type} at ${u}: ${c.d}`);
    const p = at(x + c.x * 0.05, y + c.y * 0.05, z + c.z * 0.05);
    assert.ok(Math.abs(p.d - 0.05) < 1e-3, `${f.type} off the surface at ${u}: ${p.d}`);
  }
});

test('the quarter-pipe is steep at the lip and the kicker drops off behind it', () => {
  const q = byType('quarterpipe'), lip = q.prims[0].u1, k = byType('kicker');
  assert.ok(at(q.x, heightAt(q.x, q.z + lip - 0.01), q.z + lip - 0.01).y < 0.36);
  assert.ok(heightAt(k.x, k.z + k.length - 0.01) > 1.2);
  assert.equal(heightAt(k.x, k.z + k.length + 0.01), 0);
});

test('walls push out of barriers and ramp sides, not off ramp surfaces', () => {
  const hits = (...p) => { const all = []; walls(...p, (x, y, z, d) => all.push({ x, y, z, d })); return all; };
  const b = BARRIERS[0], k = byType('kicker');
  assert.ok(hits(b.x - 0.4, 0.4, b.z, 0.3)[0].x < -0.9);
  assert.equal(hits(b.x, 1.5, b.z, 0.3).length, 0);
  assert.ok(hits(k.x + 2.1, 0.3, k.z + 3.5, 0.3)[0].x > 0.9);
  assert.equal(hits(k.x, heightAt(k.x, k.z + 3) + 0.31, k.z + 3, 0.3).length, 0);
});

const hits = (...p) => { const all = []; walls(...p, (x, y, z, d) => all.push({ x, y, z, d })); return all; };

test('a turned ramp is the same ramp: height, slope and back wall go round with it', () => {
  const [a, b] = FEATURES.filter((f) => f.type === 'quarterpipe' && f.width === 16);
  for (let u = 0.2; u < a.length; u += 0.35) for (const v of [-7.9, 0, 3]) {
    const [p, q] = [a, b].map((f) => [f.x + f.sin * u + f.cos * v, f.z + f.cos * u - f.sin * v]);
    assert.ok(Math.abs(heightAt(...p) - heightAt(...q)) < 1e-9);
    const [m, n] = [[a, p], [b, q]].map(([f, [x, z]]) => { const c = at(x, 1, z); return [c.d, c.y, c.x * f.sin + c.z * f.cos]; });
    m.forEach((value, i) => assert.ok(Math.abs(value - n[i]) < 1e-9));
  }
  const slope = byType('landing'), back = hits(slope.x, 1, slope.z - slope.length - 0.2, 0.3)[0]; // it lies the other way round, its tall end towards the start
  assert.ok(back.z < -0.99);
});

test('behind a ramp and behind the banked wall there is air', () => {
  let seen = 0;
  const free = (x, y, z, name) => { const c = contact(x, y, z, {}); assert.ok(c.d === y && c.y === 1, `${name}, ${y} m up: ${c.d}`); };
  for (const f of FEATURES) for (const past of [0.1, 0.4, 1, 2]) for (const y of [0.5, 0.9]) {
    const u = f.length + past, x = f.x + f.sin * u, z = f.z + f.cos * u;
    if (y < f.prims.at(-1).y1 - 0.1 && heightAt(x, z) === 0) { free(x, y, z, f.type); seen++; }
  }
  assert.ok(seen > 60, `${seen}`);
  for (const past of [0.2, 1, 2, 3]) for (const y of [1, 2.5, 3.7]) free(-77, y, 68 + 9.5 + 5.5 * Math.sin(80 * Math.PI / 180) + past, 'bank');
});

test('containers are solid from every side, and the ones on top leave the way under them free', () => {
  for (const c of CONTAINERS) for (const side of [-1, 1]) {
    const y = c.y + 1, x = c.x + side * c.cos * (c.halfV + 0.2), z = c.z - side * c.sin * (c.halfV + 0.2), own = hits(x, y, z, 0.3).find((h) => h.x * side * c.cos - h.z * side * c.sin > 0.99);
    assert.ok(own && Math.abs(own.d - 0.1) < 1e-9, `${c.x}, ${c.z}`);
    assert.ok(hidden(c.x, y, c.z));
  }
  const gate = CONTAINERS.find((c) => c.y > 0 && !CONTAINERS.some((o) => !o.y && Math.hypot(o.x - c.x, o.z - c.z) < 2));
  assert.deepEqual([hits(gate.x, 1.9, gate.z, 0.5).length, hidden(gate.x, 1.8, gate.z), hits(gate.x, CONTAINER.height - 0.1, gate.z, 0.3).length], [0, false, 1]);
});

test('the track, the strip, the run-ups and the start are free', () => {
  const free = (x, z, r, what) => { assert.equal(heightAt(x, z), 0, `${what} at ${x}, ${z}`); assert.equal(hits(x, 0.5, z, r).length, 0, `${what} at ${x}, ${z}`); };
  for (const p of TRACK.line) free(p.x, p.z, TRACK.width / 2 + 0.5, 'track');
  for (let u = -10; u < STRIP.length + 30; u++) free(STRIP.x + u, STRIP.z, STRIP.width / 2, 'strip');
  for (const f of FEATURES) if (f.type !== 'landing' && f.type !== 'pad') for (let u = 1; u < 12; u++) free(f.x - f.sin * u, f.z - f.cos * u, 1, f.type);
  for (const c of createCones()) free(c.pos.x, c.pos.z, 0.15, 'cone');
  for (const s of STACKS) assert.ok(Math.abs(s.x) < LOT - 1 && Math.abs(s.z) < LOT - 1);
});

test('a wreck pressed into the face of a ramp is not pushed out at its side', () => {
  const k = byType('kicker'), y = heightAt(k.x, k.z + 3.2);
  for (const deep of [0.1, 0.4, 0.8]) assert.deepEqual(hits(k.x + 0.3, y - deep, k.z + 3.2, 0.3), [], `${deep} m under it`);
});

test('the blocks round the lot leave no gap, not even at its corners', () => {
  const edge = BARRIERS.filter((b) => b.edge), end = LOT - 0.4;
  for (const [along, across] of ['xz', 'zx']) for (const side of [-end, end]) {
    const at = edge.filter((b) => b[across] === side && (b.yaw ? 'x' : 'z') === along).map((b) => b[along]).sort((a, b) => a - b);
    for (let i = 0; i <= at.length; i++) {
      const from = i ? at[i - 1] + BARRIER.length / 2 : -end, to = i < at.length ? at[i] - BARRIER.length / 2 : end;
      assert.ok(to - from < 0.3, `${along} at ${across} = ${side}: open from ${from} to ${to}`);
    }
  }
});

test('what is just inside the end of a container comes out at that end, not through its length or its side', () => {
  for (const c of CONTAINERS.filter((c) => !c.y)) for (const end of [-1, 1]) {
    const far = c.halfU - 0.1, out = hits(c.x + end * c.sin * far, 0.6, c.z + end * c.cos * far, 0.3);
    assert.ok(out.some(({ x, z, d }) => Math.abs((x * c.sin + z * c.cos) * end - 1) < 1e-6 && Math.abs(d - 0.4) < 1e-6), JSON.stringify(out));
  }
});
