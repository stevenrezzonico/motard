import test from 'node:test';
import assert from 'node:assert/strict';
import { shroudUV, sideUV, plateUV, tyreUV, strokes, createArt } from '../src/livery.js';

const SIZE = 2048;
// the far corners of the drawing's own panels, plate and tyres, as pixel boxes in the canvas
const box = (a, b) => ({ x0: Math.min(a[0], b[0]) * SIZE, y0: Math.min(a[1], b[1]) * SIZE, x1: Math.max(a[0], b[0]) * SIZE, y1: Math.max(a[1], b[1]) * SIZE });
const BOXES = {
  right: box(shroudUV(0.545, 0.664, true), shroudUV(1.152, 0.946, true)), left: box(shroudUV(0.545, 0.664, false), shroudUV(1.152, 0.946, false)),
  sideRight: box(sideUV(0.044, 0.664, true), sideUV(0.65, 0.946, true)), sideLeft: box(sideUV(0.044, 0.664, false), sideUV(0.65, 0.946, false)),
  plate: box(plateUV(-0.106, -0.12), plateUV(0.106, 0.16)), front: box(tyreUV(0, 0, true), tyreUV(1, 1, true)), rear: box(tyreUV(0, 0, false), tyreUV(1, 1, false)),
};

test('every picture has its own place in the canvas, well clear of the others', () => {
  const all = Object.entries(BOXES);
  for (const [name, b] of all) assert.ok(b.x0 >= 0 && b.y0 >= 16 && b.x1 <= SIZE && b.y1 <= SIZE - 16 + 1e-6, `${name} fits`);
  all.forEach(([one, a], i) => all.slice(i + 1).forEach(([two, b]) => assert.ok(Math.max(a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1) >= 32 - 1e-6, `${one} and ${two}`)));
});

test('the edges of the bodywork are not cut off, and nothing is stretched', () => {
  const step = 0.001, scale = (f, x, y) => { const p = f(x, y), q = f(x + step, y - step); return [(q[0] - p[0]) * SIZE / step, (q[1] - p[1]) * SIZE / step]; };
  for (const [f, x, y] of [[(x, y) => sideUV(x, y, true), 0.043, 0.947], [(x, y) => shroudUV(x, y, false), 1.152, 0.664], [(x, y) => plateUV(-x, y), -0.107, 0.161], [(x, y) => plateUV(-x, y), 0.105, -0.12]]) {
    const [u, v] = scale(f, x, y);
    assert.ok(u > 1000 && Math.abs(u - v) < 1e-6, `${u} by ${v} pixels per metre`);
  }
});

test('tyres close: a turn runs over the whole width', () => assert.deepEqual([tyreUV(0, 0.5, true)[0], tyreUV(1, 0.5, false)[0]], [0, 1]));

test('the race number has its strokes', () => {
  for (const c of '45') for (const line of strokes(c)) for (const [x, y] of line) assert.ok(x >= 0 && x < 0.9 && y >= 0 && y <= 1);
});

test('lettering reads the right way round on both sides', () => {
  // a canvas that only follows the transform and notes how each piece of lettering lies: 1 as written, -1 mirrored
  let m = [1, 0, 0, 1, 0, 0]; const kept = [], seen = [];
  const mul = ([a, b, c, d, e, f], [g, h, i, j, k, l]) => [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f];
  const own = { save: () => kept.push(m), restore: () => { m = kept.pop(); }, transform: (...t) => { m = mul(m, t); }, setTransform: (...t) => { m = t; }, resetTransform: () => { m = [1, 0, 0, 1, 0, 0]; }, stroke: () => seen.push({ y: m[5], turned: Math.sign(m[1] * m[2] - m[0] * m[3]) }) };
  const context = new Proxy(own, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  try { createArt(); } finally { delete globalThis.document; }
  const inside = (b) => seen.filter((s) => s.y > b.y0 && s.y < b.y1);
  assert.deepEqual(new Set(inside(BOXES.right).map((s) => s.turned)), new Set([1])); // the plate lies beside it, also as written
  assert.deepEqual(new Set(inside(BOXES.left).map((s) => s.turned)), new Set([-1]));
  // outward normals turn the tyres' UVs over on both sidewalls
  for (const b of [BOXES.front, BOXES.rear]) { assert.ok(inside(b).length); for (const s of inside(b)) assert.equal(s.turned, -1); }
});
