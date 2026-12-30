import test from 'node:test';
import assert from 'node:assert/strict';
import { Builder, Tr, Rx, mm, circle, rpoly, triangulate, area2, inset } from '../src/builder.js';
import { mat, SURFACE } from '../src/look.js';
import { VERTEX_SIZE } from '../src/gl.js';

/** Builds, then checks what holds for every mesh: sound numbers, no vertex twice, no empty triangle, front faces on the side of the normals. */
function build(fill) {
  const g = Builder().set(mat('paint', 0x123456)); fill(g);
  const { vertices, indices, casters } = g.mesh(), f = new Float32Array(vertices), i8 = new Int8Array(vertices), u8 = new Uint8Array(vertices);
  const list = Array.from({ length: vertices.byteLength / VERTEX_SIZE }, (_, i) => ({ p: [...f.subarray(i * 7, i * 7 + 3)], n: [...i8.subarray(i * 28 + 12, i * 28 + 15)], color: [...u8.subarray(i * 28 + 20, i * 28 + 24)], ids: [...u8.subarray(i * 28 + 24, i * 28 + 28)], raw: u8.subarray(i * 28, i * 28 + 28).join() }));
  assert.equal(new Set(list.map((v) => v.raw)).size, list.length, 'a vertex is there twice');
  const triangles = [];
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [...indices.subarray(i, i + 3)].map((v) => list[v]), u = b.p.map((x, k) => x - a.p[k]), v = c.p.map((x, k) => x - a.p[k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    assert.ok(Math.hypot(...n) > 0, 'an empty triangle');
    assert.ok(n.reduce((s, x, k) => s + x * (a.n[k] + b.n[k] + c.n[k]), 0) > 0, 'a triangle faces against its normals');
    triangles.push({ corners: [a, b, c], six: n.reduce((s, x, k) => s + x * a.p[k], 0) });
  }
  return { list, triangles, casters, volume: triangles.reduce((s, t) => s + t.six, 0) / 6 };
}
/** Every edge must be used once in each direction, and the inside must be inside. */
function closed(fill, volume, name) {
  const mesh = build(fill), edges = new Map();
  for (const { corners } of mesh.triangles) corners.forEach((a, k) => { const b = corners[(k + 1) % 3], [p, q] = [a.p.join(), b.p.join()], way = p < q ? 1 : -1, key = way > 0 ? `${p} ${q}` : `${q} ${p}`; edges.set(key, (edges.get(key) ?? 0) + way); });
  assert.equal([...edges.values()].filter((n) => n).length, 0, `${name} has open edges`);
  assert.ok(Math.abs(mesh.volume / volume - 1) < 0.03, `${name}: volume ${mesh.volume}, not ${volume}`);
  return mesh;
}
const TAU = Math.PI * 2, turn = mm(Tr(0.3, -0.2, 0.7), Rx(0.6));
const plate = [[-0.2, -0.1], [0.2, -0.1], [0.2, 0.1], [0, 0.03], [-0.2, 0.1]], plateArea = 0.066, holes = [circle(-0.12, -0.02, 0.03, 24), circle(0.12, -0.02, 0.04, 24), circle(0, -0.05, 0.02, 24)];
const holesArea = holes.reduce((s, h) => s + area2(h), 0);
const SHAPES = {
  'box': [(g) => g.box(0.4, 0.2, 0.3, 0.002, 0.01), 0.024],
  'box, bevel as wide as its corners are round': [(g) => g.box(0.4, 0.2, 0.3, 0.01, 0.01), 0.024],
  'box, bevel wider than that': [(g) => g.box(0.4, 0.2, 0.3, 0.012, 0.005), 0.024],
  'a plate, sharp edges': [(g) => g.ext(plate, 0.05), plateArea * 0.05],
  'a plate with holes': [(g) => g.ext(plate, 0.05, 0, holes), (plateArea - holesArea) * 0.05],
  'a plate with holes and a bevel': [(g) => g.ext(rpoly(plate, 0.01), 0.05, 0.001, holes), (plateArea - holesArea) * 0.05],
  'upwards': [(g) => g.vext(plate, 0.1, 0.4, 0.002), plateArea * 0.3],
  'a ring': [(g) => g.lathe([[0.1, -0.05], [0.2, -0.05], [0.2, 0.05], [0.1, 0.05], [0.1, -0.05]], 48), Math.PI * 0.03 * 0.1],
  'a rod': [(g) => g.rod([0, 0, 0], [0.3, 0.4, 0], 0.05, 40), Math.PI * 0.0025 * 0.5],
  'a tube': [(g) => g.tube([[0, 0, 0], [0.2, 0.1, 0], [0.4, 0, 0.1]], 0.02, { n: 12, seg: 24 }), Math.PI * 0.0004 * 0.47],
  'a ball': [(g) => g.surf(32, 48, (u, v) => { const a = u * Math.PI, b = v * TAU; return [0.1 * Math.sin(a) * Math.cos(b), 0.1 * Math.cos(a), 0.1 * Math.sin(a) * Math.sin(b)]; }, { wrapV: true, solid: true }), 4 / 3 * Math.PI * 0.001],
  'a panel': [(g) => g.skin([[[0, 0, 0], [0.2, 0, 0.02], [0.4, 0, 0]], [[0, 0.1, 0.03], [0.2, 0.1, 0.05], [0.4, 0.1, 0.03]], [[0, 0.2, 0], [0.2, 0.2, 0.02], [0.4, 0.2, 0]]], { t: 0.004, k: 0 }), null],
};

test('closed shapes are watertight and face outwards, turned and mirrored too', () => {
  for (const [name, [make, volume]] of Object.entries(SHAPES)) {
    const size = volume ?? build(make).volume;
    assert.ok(size > 0);
    closed(make, size, name);
    closed((g) => g.in(turn, () => make(g)), size, `${name}, turned`);
    closed((g) => g.in(turn, () => g.both(() => g.in(Tr(0, 0, 2), () => make(g)))), size * 2, `${name}, both sides`);
  }
});

test('a hole stays a hole, and shapes with awkward outlines keep their whole end caps', () => {
  for (const [bev, hs] of [[0, holes], [0.001, holes], [0, []]]) {
    const o = rpoly(plate, 0.01), { v, t } = triangulate(bev ? inset(o, bev) : o, hs.map((h) => [...h].reverse()));
    let sum = 0; for (let i = 0; i < t.length; i += 3) { const a = area2([v[t[i]], v[t[i + 1]], v[t[i + 2]]]); assert.ok(a > 0); sum += a; }
    const want = area2(bev ? inset(o, bev) : o) - (hs.length ? holesArea : 0); assert.ok(Math.abs(sum / want - 1) < 1e-6, `${sum}, not ${want}`);
  }
  for (const b of [0.001, 0.003, 0.01, 0.02]) for (const r of [0.001, 0.003, 0.01]) { // the caps of a box are full whatever its bevel
    const { triangles } = build((g) => g.box(0.1, 0.06, 0.08, b, r)), top = triangles.filter((t) => t.corners.every((c) => c.n[2] === 127)).reduce((s, t) => s + area2(t.corners.map((c) => c.p)), 0);
    assert.ok(Math.abs(top / ((0.1 - 2 * b) * (0.06 - 2 * b)) - 1) < 0.05, `bevel ${b}, corners ${r}: ${top}`);
  }
});

test('vertices carry surface, colour and bones; shadow casters come first and are counted', () => {
  const ball = (g) => g.rod([0, 0, 0], [0, 0.2, 0], 0.05, 12), count = build(ball).triangles.length;
  const { list, triangles, casters } = build((g) => {
    g.casts(false).set(mat('rubber', 0x0000ff)).bone(3); ball(g);
    g.casts(true).set(mat('metal', 0xff8000)).bone(1, 2); g.tube([[0, 0, 0], [0, 0, 0.5], [0, 0, 1]], 0.1, { n: 2, wt: (t) => t });
    g.casts(false).set(mat('rubber', 0x0000ff)).bone(3); g.in(Tr(1, 0, 0), () => ball(g));
  });
  assert.equal(triangles.length - casters / 3, count * 2);
  triangles.forEach((t, i) => { for (const c of t.corners) assert.deepEqual([c.color, c.ids.slice(0, 3)], i * 3 < casters ? [[255, 128, 0, 255], [SURFACE.metal, 1, 2]] : [[0, 0, 255, 255], [SURFACE.rubber, 3, 3]]); });
  for (const v of list) if (v.ids[1] === 1) assert.ok(Math.abs(v.ids[3] / 255 - v.p[2]) < 0.003);
});

test('only surfaces painted from the art atlas carry a uv, so that all others merge along their seams', () => {
  const sheet = (g) => g.surf(8, 16, (u, v) => [Math.cos(v * TAU), Math.sin(v * TAU), u], { wrapV: true, uv: (u, v) => [v, u / 2] });
  const uvs = (name) => { const g = Builder().set(mat(name)); sheet(g); const { vertices } = g.mesh(), u16 = new Uint16Array(vertices); return Array.from({ length: vertices.byteLength / 28 }, (_, i) => [u16[i * 14 + 8], u16[i * 14 + 9]]); };
  const art = uvs('livery'), plain = uvs('paint');
  assert.equal(art.length, 9 * 17); assert.equal(plain.length, 9 * 16);
  assert.deepEqual([Math.max(...art.map((t) => t[0])), Math.max(...art.map((t) => t[1])), Math.min(...art.flat())], [65535, 32768, 0]);
  assert.ok(plain.flat().every((x) => x === 0));
});

test('mesh() can be asked again, and after adding more', () => {
  const g = Builder().set(mat('paint')); g.box(1, 1, 1); const a = g.mesh(); assert.deepEqual(g.mesh(), a);
  g.in(Tr(3, 0, 0), () => g.box(1, 1, 1)); assert.equal(g.mesh().indices.length, a.indices.length * 2);
});

test('dirt blends into the colour, by place and by how far the surface faces the sky; without it, clean', () => {
  const { list } = build((g) => { g.set(mat('paint', 0x204060)).dirt(0xa08060, (x, y, z, up) => (x > 5 ? 0 : up)); g.box(1, 1, 1); g.in(Tr(10, 0, 0), () => g.box(1, 1, 1)); g.dirt(); g.in(Tr(3, 0, 0), () => g.box(1, 1, 1)); });
  for (const { p, n, color } of list) if (p[0] > 2 || n[1] <= 0 || n[1] === 127) assert.deepEqual(color.slice(0, 3), p[0] < 2 && n[1] === 127 ? [0xa0, 0x80, 0x60] : [0x20, 0x40, 0x60]);
});

test('emit takes triangles later: indices may count back from the next vertex', () => {
  const { triangles } = build((g) => { for (const p of [[0, 0, 0], [0, 0, 1], [1, 0, 0]]) g.emit([p], [[0, 1, 0]], [[0, 0]], []); g.emit([], [], [], [-3, -2, -1]); });
  assert.deepEqual(triangles.map((t) => t.corners.map((c) => c.p)), [[[0, 0, 0], [0, 0, 1], [1, 0, 0]]]);
});
