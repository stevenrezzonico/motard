import test from 'node:test';
import assert from 'node:assert/strict';
import { Builder } from '../src/builder.js';
import { PIECES } from '../src/detail/leaves.js';
import { DETAIL } from '../src/look.js';
import { SHEET } from '../src/photo/recipes/leaves.js';
import { PROFILES } from '../src/quality.js';
import { createDetail } from '../src/textures.js';
import { addTrees } from '../src/trees.js';
import { LOT } from '../src/world.js';

test('twigs are as dense in the small pictures of the sheet as in the large one, so that far trees do not dissolve', () => {
  const { size, data } = createDetail(), from = DETAIL.leaves * size * size * 4, covered = {};
  let level = Float32Array.from({ length: size * size }, (_, i) => data[from + i * 4 + 3] / 255);
  for (let n = size; n >= size / 16; n /= 2) {
    for (const name of ['birch', 'broad', 'spruce', 'pine']) {
      const [x, y, w, h] = PIECES[name].map((v) => v * n / size); let there = 0;
      for (let q = y; q < y + h; q++) for (let p = x; p < x + w; p++) there += level[q * n + p] >= 0.5;
      (covered[name] ??= []).push(there / (w * h));
    }
    const half = n / 2, at = level;
    level = Float32Array.from({ length: half * half }, (_, i) => { const o = (i / half | 0) * 2 * n + (i % half) * 2; return (at[o] + at[o + 1] + at[o + n] + at[o + n + 1]) / 4; });
  }
  for (const [name, [first, ...rest]] of Object.entries(covered)) for (const c of rest) assert.ok(first > 0.2 && c > first * 0.95 && c < first * 1.45, `${name}: ${first} becomes ${c}`);
});

test('trees keep to their budget and off the lot, and every corner of a card is lit from its front', () => {
  for (const [profile, most] of [['fast', 12000], ['high', 70000]]) {
    const g = Builder(); addTrees(g, PROFILES[profile]);
    const { vertices, indices } = g.mesh(), f = new Float32Array(vertices), n = new Int8Array(vertices);
    assert.ok(indices.length / 3 < most, `${profile}: ${indices.length / 3} triangles`);
    for (let i = 0; i < f.length; i += 7) assert.ok(Math.max(Math.abs(f[i]), Math.abs(f[i + 2])) > LOT + 3, `${profile}: a leaf over the lot at ${f[i]}, ${f[i + 2]}`);
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = indices.subarray(i, i + 3), [u, v] = [b, c].map((p) => [0, 1, 2].map((k) => f[p * 7 + k] - f[a * 7 + k])), face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      for (const p of [a, b, c]) assert.ok(face[0] * n[p * 28 + 12] + face[1] * n[p * 28 + 13] + face[2] * n[p * 28 + 14] > -Math.hypot(...face), `${profile}: a card is lit from both sides`);
    }
  }
});

test('the trees of ultra keep off the lot, and each card shows one piece of the sheet', () => {
  const pieces = Object.values(SHEET), g = Builder();
  pieces.forEach(([x, y, w, h], i) => {
    assert.ok(x >= 0 && y >= 0 && x + w <= 2048 && y + h <= 2048);
    for (const [a, b, c, d] of pieces.slice(0, i)) assert.ok(x >= a + c || a >= x + w || y >= b + d || b >= y + h, `two pieces overlap at ${x}, ${y}`);
  });
  addTrees(g, PROFILES.ultra);
  const { vertices, indices } = g.mesh(), f = new Float32Array(vertices), uv = new Uint16Array(vertices);
  assert.ok(indices.length / 3 < 210000, `${indices.length / 3} triangles`);
  for (let i = 0; i < f.length; i += 7) assert.ok(Math.max(Math.abs(f[i]), Math.abs(f[i + 2])) > LOT + 1, `a leaf over the lot at ${f[i]}, ${f[i + 2]}`);
  for (let i = 0; i < indices.length; i += 3) {
    const on = [...indices.subarray(i, i + 3)].map((p) => [uv[p * 14 + 8], uv[p * 14 + 9]].map((v) => v / 65535 * 2048));
    assert.ok(pieces.some(([x, y, w, h]) => on.every(([p, q]) => p >= x && p <= x + w && q >= y && q <= y + h)), `a card across pieces: ${on}`);
  }
});
