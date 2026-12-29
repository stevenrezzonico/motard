import test from 'node:test';
import assert from 'node:assert/strict';
import { Builder } from '../src/builder.js';
import { VERTEX_SIZE } from '../src/gl.js';
import { SURFACE } from '../src/look.js';
import { addPlayground } from '../src/playground.js';
import { contact, heightAt, LOT } from '../src/world.js';

const g = Builder();
addPlayground(g);
const { vertices, indices, casters } = g.mesh(), floats = new Float32Array(vertices), bytes = new Uint8Array(vertices);
const at = (i) => floats.subarray(i * VERTEX_SIZE / 4, i * VERTEX_SIZE / 4 + 3), info = (i, k) => bytes[i * VERTEX_SIZE + k];
const triangles = Array.from({ length: indices.length / 3 }, (_, t) => {
  const ids = [...indices.subarray(t * 3, t * 3 + 3)], [a, b, c] = ids.map(at), u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k]);
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], twice = Math.hypot(...n);
  return { ids, points: [a, b, c], n: n.map((x) => x / (twice || 1)), area: twice / 2, middle: a.map((x, k) => (x + b[k] + c[k]) / 3), surface: info(ids[0], 24), casts: t * 3 < casters };
}).filter((t) => t.area > 1e-9);
const of = (surface) => triangles.filter((t) => t.surface === SURFACE[surface]), ramps = of('concrete').filter((t) => t.casts);

test('the ramps are where the physics feels them, and closed', () => {
  assert.ok(ramps.length > 300);
  for (const { points, n, middle: [x, y, z] } of ramps) {
    if (n[1] > 0.1) for (const p of points.map((p) => p.map((v, k) => v + ([x, y, z][k] - v) * 1e-4))) assert.ok(Math.abs(contact(...p, {}).d) < 1e-4, `${p} is off the surface`);
    if (n[1] > 0.1) assert.ok(Math.abs(contact(x, y, z, {}).d) < 2e-3, `the face at ${x}, ${z} is too coarse`);
    if (contact(x + 0.02 * n[0], y + 0.02 * n[1], z + 0.02 * n[2], {}).d < 0 && n[1] < 0.1) continue; // a side of the funbox, inside its other half
    const above = (s) => y + s * n[1] - heightAt(x + s * n[0], z + s * n[2]); // 2 cm behind and in front of the triangle
    assert.ok(above(-0.02) < 1e-3 && above(0.02) > 0, `inside out at ${[x, y, z]}`);
  }
});

test('the ground is whole, level and faces up; its stains tell the lot from the land around it', () => {
  const ground = of('asphalt');
  assert.ok(ground.every((t) => t.n[1] > 0.9999 && t.points.every((p) => p[1] === 0)));
  assert.ok(Math.abs(ground.reduce((sum, t) => sum + t.area, 0) - 1560 ** 2) < 1); // no holes, no overlaps
  const mean = (ids) => ids.reduce((sum, i) => sum + info(i, 20), 0) / ids.length, corners = [...new Set(ground.flatMap((t) => t.ids))];
  const outside = (i) => Math.max(Math.abs(at(i)[0]), Math.abs(at(i)[2])) > LOT + 1;
  assert.ok(mean(corners.filter(outside)) - mean(corners.filter((i) => !outside(i))) > 15);
  assert.ok(new Set(corners.map((i) => info(i, 20))).size > 40);
});

test('paint lies on the ground or a ramp, face up', () => {
  for (const { n, points } of of('line')) {
    assert.ok(n[1] > 0.3);
    for (const p of points) assert.ok(contact(...p, {}).d > 0.0035 || heightAt(p[0], p[2]) > 0, `${p} is under the surface`);
  }
});

test('only the ramps throw shadows, within the budget', () => {
  assert.ok(triangles.length < 45000 && casters / 3 < 2500, `${triangles.length} triangles, ${casters / 3} casting`);
  for (const t of triangles) if (t.casts) assert.ok([SURFACE.concrete, SURFACE.steel].includes(t.surface) && t.points.every((p) => Math.abs(p[0]) < LOT && Math.abs(p[2]) < LOT));
});
