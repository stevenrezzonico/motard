import test from 'node:test';
import assert from 'node:assert/strict';
import { Builder, Tr } from '../src/builder.js';
import { createCamera } from '../src/camera.js';
import { CASTING, ROUGH, createCells } from '../src/cells.js';
import { mat } from '../src/look.js';
import { Vector3 } from '../src/math.js';
import { rng } from '../src/noise.js';

// boxes and leaves all over the place, some far outside the lot, over a flat ground
const rand = rng(3), some = (r) => (rand() * 2 - 1) * r, g = Builder(), sheet = [[0, 1, 2, 3].map((i) => [i & 1, 0, i >> 1]), Array(4).fill([0, 1, 0]), [[0, 0], [1, 0], [0, 1], [1, 1]], [0, 2, 1, 1, 2, 3]];
for (let i = 0; i < 1500; i++) {
  const r = i % 5 ? 170 : 800;
  g.casts(i % 3 === 0).set(mat(i % 7 ? 'concrete' : 'leaves')).in(Tr(some(r), i % 7 ? some(20) : 5, some(r)), () => (i % 7 ? g.box(1 + rand() * 9, rand() * 30, 1 + rand() * 9) : g.emit(...sheet)));
  g.casts(false).set(mat('concrete')).in(Tr(some(160), 1, some(160)), () => g.box(0.1, 0.1, 0.1));
  g.casts(false).set(mat('asphalt')).in(Tr(some(160), 0, some(160)), () => g.emit(...sheet));
}
const mesh = g.mesh(), at = new Float32Array(mesh.vertices), cells = createCells(mesh), list = cells.list(), from = cells.indices;
const picked = ({ offsets, counts, n }) => Array.from({ length: n }, (_, i) => Array.from({ length: counts[i] / 3 }, (_, k) => offsets[i] / 4 + k * 3)).flat();
const triangles = (indices, starts) => starts.map((i) => indices.subarray(i, i + 3).join()).sort(), every = (a, b) => Array.from({ length: (b - a) / 3 }, (_, i) => a + i * 3);

test('the pieces hold every triangle once, each under what it was: solid or with holes, throwing a shadow or not', () => {
  const { indices, casters, solids, cutCasters } = mesh;
  cells.pick(list);
  assert.deepEqual(triangles(from, picked(list.solid)), triangles(indices, every(0, solids)));
  assert.deepEqual(triangles(from, picked(list.cut)), triangles(indices, every(solids, indices.length)));
  cells.pick(list, null, CASTING);
  assert.deepEqual(triangles(from, picked(list.solid)), triangles(indices, every(0, casters)));
  assert.deepEqual(triangles(from, picked(list.cut)), triangles(indices, every(solids, solids + cutCasters)));
});

test('for a rough picture only small solid things that throw no shadow and stand far away are left out', () => {
  cells.sort({ x: 0, z: 0 });
  cells.pick(list, null, ROUGH);
  const got = new Set([...picked(list.solid), ...picked(list.cut)]), left = every(0, from.length).filter((i) => !got.has(i)), size = (i) => Math.max(...[0, 1, 2].map((k) => { const v = [0, 1, 2].map((c) => at[from[i + c] * 7 + k]); return Math.max(...v) - Math.min(...v); }));
  assert.ok(left.length > 100, `${left.length}`);
  for (const i of left) assert.ok(size(i) <= 0.2 && Math.hypot(at[from[i] * 7], at[from[i] * 7 + 2]) > 39.8, `${size(i)} m`);
});

test('nothing that shows is left out, much that does not show is, and the nearest comes first', () => {
  const { camera } = createCamera(), m = camera.viewProj.elements, inside = (i) => {
    const [x, y, z] = at.subarray(i * 7, i * 7 + 3), [a, b, c, w] = [0, 1, 2, 3].map((row) => m[row] * x + m[row + 4] * y + m[row + 8] * z + m[row + 12]);
    return w > 0 && Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) < w;
  };
  let drawn = 0;
  for (let k = 0; k < 12; k++) {
    camera.position.set(some(170), k % 4 ? 1 + rand() : 50, some(170));
    camera.lookAt(new Vector3(some(200), k % 4 ? 1 : 0, some(200)));
    camera.fov = 40 + 50 * rand(); camera.aspect = 0.6 + 2 * rand();
    camera.update();
    cells.sort(camera.position); cells.pick(list, m);
    const got = new Set([...picked(list.solid), ...picked(list.cut)]);
    drawn += got.size;
    for (const i of every(0, from.length)) if (!got.has(i)) assert.ok(![0, 1, 2].some((c) => inside(from[i + c])), `picture ${k}, triangle ${i / 3}`);
    const [first] = picked(list.solid).slice(0, 1), away = (i) => Math.hypot(at[from[i] * 7] - camera.position.x, at[from[i] * 7 + 2] - camera.position.z);
    if (list.solid.n > 60) assert.ok(away(first) < 60, `${away(first)} m`);
  }
  assert.ok(drawn / 12 < from.length / 3 * 0.55, `${drawn / 12} of ${from.length / 3}`);
});
