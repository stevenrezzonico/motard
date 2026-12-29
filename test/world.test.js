import test from 'node:test';
import assert from 'node:assert/strict';
import { contact, heightAt, walls, FEATURES, BARRIERS } from '../src/world.js';

const at = (x, y, z) => ({ ...contact(x, y, z, {}) });
const byType = (type) => FEATURES.find((f) => f.type === type);

test('flat ground', () => assert.deepEqual(at(0, 0.5, -60), { d: 0.5, x: 0, y: 1, z: 0 }));

test('contact distance and normal agree with every ramp surface', () => {
  for (const f of FEATURES) for (let i = 1; i < 60; i++) {
    const u = (f.length * i) / 60, y = heightAt(f.x, f.z + u), c = at(f.x, y, f.z + u);
    assert.ok(Math.abs(c.d) < 1e-6, `${f.type} at ${u}: ${c.d}`);
    const p = at(f.x, y + c.y * 0.05, f.z + u + c.z * 0.05);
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
