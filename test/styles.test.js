// Every style of the plastics on the bike: what lies behind a panel stays behind it, and nothing that moves runs into it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BONE } from '../src/bones.js';
import { Builder, xf } from '../src/builder.js';
import { DRAWN, FIT, HEAD, HUB_FRONT, HUB_REAR } from '../src/fit.js';
import { LIVERY, PARTS } from '../src/livery.js';
import { addBody } from '../src/motard-body.js';
import { addRolling } from '../src/motard-rolling.js';
import { RAKE, SUSPENSION_TRAVEL, TAIL, TUNING, WHEEL_RADIUS } from '../src/physics.js';
import { hit } from '../src/studio.js';
import { EXHAUSTS, MASKS, PIPES, PLASTICS, STYLES } from '../src/styles.js';

const { abs, cos, hypot, max, min, sin } = Math, PIECES = ['fender', 'plate', 'shroud', 'side', 'tail'], ALL = [...Object.keys(STYLES), ...Object.keys(MASKS)], made = {};
let fine = 1; // as Normal and High draw it; 2: Ultra, with more parts that could be in the way
/** One half of the bike in one style: { mesh, at }, as studio.js has it. */
function built(style, add) {
  const wear = Object.fromEntries(PIECES.filter((piece) => PLASTICS[style]?.[piece]).map((piece) => [piece, style])); if (PIPES[style]) wear.exhaust = style;
  return made[style + add.name + fine] ??= (() => {
    LIVERY.shape = wear;
    const g = Builder(); g.fine = fine; add(g); LIVERY.shape = {};
    const mesh = g.mesh(), f = new Float32Array(mesh.vertices), at = new Float32Array(f.length / 7 * 3);
    for (let i = 0; i < f.length / 7; i++) for (let k = 0; k < 3; k++) at[i * 3 + k] = f[i * 7 + k];
    return { mesh, at, ids: new Uint8Array(mesh.vertices) };
  })();
}
/** Only the triangles of some parts, and of one bone. */
function only({ mesh: { indices, owners }, at, ids }, parts, bone) {
  const keep = [...owners.keys()].filter((t) => parts.includes(PARTS[owners[t] - 1]) && (bone === undefined || ids[indices[t * 3] * 28 + 25] === bone));
  return { mesh: { indices: Uint32Array.from(keep.flatMap((t) => [...indices.subarray(t * 3, t * 3 + 3)])), owners: Uint8Array.from(keep, (t) => owners[t]) }, at };
}
const corners = ({ mesh: { indices }, at }) => Array.from(new Set(indices), (i) => [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]]);
const each = (name, check, styles = Object.keys(STYLES)) => { for (const style of styles) for (const level of [1, 2]) test(`${style}: ${name}${level > 1 ? ', on Ultra' : ''}`, () => { fine = level; check(style); }); };

each('nothing pokes through the shrouds and the side panels', (style) => {
  const body = built(style, addBody), poking = {};
  for (const parts of [['shroud'], ['blade'], ['side']]) {
    const panel = only(body, parts), points = corners(panel), [y0, y1, z0, z1] = [min(...points.map((p) => p[1])), max(...points.map((p) => p[1])), min(...points.map((p) => p[2])), max(...points.map((p) => p[2]))];
    for (const side of [-1, 1]) for (let y = y0; y < y1; y += 0.016) for (let z = z0; z < z1; z += 0.016) {
      const ray = [[side, y, z], [-side, 0, 0]];
      if (hit(panel, ...ray) === undefined) continue;
      const first = hit(body, ...ray);
      if (!['shroud', 'blade', 'side', 'inside', 'bolts', 'tail'].includes(first)) (poking[`${first} through ${parts}`] ??= []).push([y, z].map((v) => +v.toFixed(3)));
    }
  }
  assert.deepEqual(poking, {}, style);
});

each('fender and number plate turn from lock to lock without cutting into the bodywork', (style) => {
  const plastics = only(built(style, addRolling), ['fender', 'plate', 'lamp', 'inside'], BONE.steer), body = only(built(style, addBody), ['shroud', 'blade', 'side', 'radiators', 'louvres', 'tank', 'caps', 'frame']), { mesh: { indices }, at } = plastics;
  const c = cos(RAKE), s = sin(RAKE), cut = new Set(), { mesh: around, at: place } = body, boxes = [];
  for (let t = 0; t < around.owners.length; t++) { // only what comes near the steering
    const p = [0, 1, 2].map((k) => { const i = around.indices[t * 3 + k] * 3; return [place[i], place[i + 1], place[i + 2]]; });
    if (max(...p.map((q) => q[2])) > HEAD.z - 0.12) boxes.push([p, [0, 1, 2].map((k) => min(...p.map((q) => q[k]))), [0, 1, 2].map((k) => max(...p.map((q) => q[k]))), PARTS[around.owners[t] - 1]]);
  }
  const wide = max(...corners(plastics).map((p) => abs(p[0]))) + 0.12, near = boxes.filter(([, l, h]) => l[0] < wide && h[0] > -wide);
  for (const turn of [-1, -0.6, 0.6, 1].map((k) => k * TUNING.steerLock)) {
    const turned = new Float32Array(at.length), a = cos(turn), b = sin(turn);
    for (const i of new Set(indices)) { // round the steering axis: up it, ahead of it, and out to the side
      const x = at[i * 3], y = at[i * 3 + 1] - HEAD.y, z = at[i * 3 + 2] - HEAD.z, along = y * c - z * s, ahead = z * c + y * s, x1 = x * a + ahead * b, ahead1 = ahead * a - x * b;
      turned[i * 3] = x1; turned[i * 3 + 1] = HEAD.y + along * c + ahead1 * s; turned[i * 3 + 2] = HEAD.z - along * s + ahead1 * c;
    }
    for (let t = 0; t < indices.length; t += 3) for (let k = 0; k < 3; k++) {
      const p = indices[t + k] * 3, q = indices[t + (k + 1) % 3] * 3; if (p > q) continue;
      const from = [turned[p], turned[p + 1], turned[p + 2]], to = [turned[q], turned[q + 1], turned[q + 2]], lo = from.map((v, i) => min(v, to[i])), hi = from.map((v, i) => max(v, to[i]));
      if (hi[2] < HEAD.z - 0.12) continue;
      for (const [tri, l, h, part] of near) if (l[0] < hi[0] && h[0] > lo[0] && l[1] < hi[1] && h[1] > lo[1] && l[2] < hi[2] && h[2] > lo[2] && crosses(from, to, tri)) cut.add(part);
    }
  }
  assert.deepEqual([...cut], [], style);
}, ALL);

each('the brake hoses pass behind the plate, and the headlight stands clear of the fender', (style) => {
  const bike = built(style, addRolling), cut = [];
  for (const [one, other] of [['hoses', 'plate'], ['lamp', 'fender'], ['plate', 'fender']]) for (const [edges, faces] of [[one, other], [other, one]]) {
    const { mesh: { indices }, at } = only(bike, [edges], BONE.steer), { mesh: { indices: tris } } = only(bike, [faces], BONE.steer), p = (i) => [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]], sheet = [];
    for (let t = 0; t < tris.length; t += 3) { const q = [p(tris[t]), p(tris[t + 1]), p(tris[t + 2])]; sheet.push([q, [0, 1, 2].map((k) => min(...q.map((v) => v[k]))), [0, 1, 2].map((k) => max(...q.map((v) => v[k])))]); }
    for (let t = 0; t < indices.length; t += 3) for (let k = 0; k < 3; k++) {
      const a = p(indices[t + k]), b = p(indices[t + (k + 1) % 3]);
      if (sheet.some(([q, lo, hi]) => [0, 1, 2].every((i) => max(a[i], b[i]) > lo[i] && min(a[i], b[i]) < hi[i]) && crosses(a, b, q))) cut.push(`${one} ${other} ${a.map((v) => v.toFixed(3))}`);
    }
  }
  assert.deepEqual(cut.slice(0, 6), [], style);
}, ALL);

each('a mask shows its headlight to whoever stands ahead', (style) => {
  const bike = built(style, addRolling), points = corners(only(bike, ['lamp'])), middle = [0, 1, 2].map((k) => (min(...points.map((p) => p[k])) + max(...points.map((p) => p[k]))) / 2);
  for (const [x, y] of [[0, 0], [0.03, 0], [-0.03, 0], [0.02, 0.02], [0, -0.03]]) assert.equal(hit(bike, [middle[0] + x, middle[1] + y, 3], [0, 0, -1]), 'lamp', `${style} ${x} ${y}`);
}, Object.keys(MASKS));
function crosses(from, to, [a, b, c]) {
  const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]], cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const way = sub(to, from), u = sub(b, a), v = sub(c, a), p = cross(way, v), det = dot(u, p); if (abs(det) < 1e-14) return false;
  const s = sub(from, a), x = dot(s, p) / det, q = cross(s, u), y = dot(way, q) / det, t = dot(v, q) / det;
  return x > 0 && y > 0 && x + y < 1 && t > 0 && t < 1;
}

each('the wheels reach the end of their travel under the fenders', (style) => {
  const up = [cos(RAKE), -sin(RAKE)], full = SUSPENSION_TRAVEL - TUNING.suspensionSag, hub = [HUB_FRONT.y + up[0] * full, HUB_FRONT.z + up[1] * full];
  const gap = (points, [y, z]) => min(...points.map((p) => hypot(p[1] - y, p[2] - z))) - WHEEL_RADIUS;
  const front = gap(corners(only(built(style, addRolling), ['fender'])), hub), rear = gap(corners(only(built(style, addBody), ['tail'])), [HUB_REAR.y + full, HUB_REAR.z]);
  assert.ok(front > 0.01 && rear > 0.01, `${style}: ${front} m in front, ${rear} m behind`);
});

each('in a scrape the ground touches the tail where the physics says, and nothing looks through it from above', (style) => {
  const body = built(style, addBody), dy = TAIL.y - HUB_REAR.y, dz = HUB_REAR.z - TAIL.z, up = Math.atan2(dy, dz) + Math.asin(WHEEL_RADIUS / hypot(dy, dz)); // the ground: from the tail along the back of the wheel
  const above = corners(only(body, ['tail', 'inside'])).filter((p) => p[2] < HUB_REAR.z).map((p) => (p[1] - TAIL.y) * -cos(up) + (p[2] - TAIL.z) * sin(up)), low = min(...above);
  assert.ok(low > -0.006 && low < 0.006, `${style}: ${low} m`);
  const tail = only(body, ['tail']);
  for (let z = TAIL.z + 0.01; z < HUB_REAR.z; z += 0.012) for (let x = -0.08; x < 0.081; x += 0.01) {
    const ray = [[x, 3, z], [0, -1, 0]];
    if (hit(tail, ...ray)) assert.ok(['tail', 'bolts', 'seat', 'seams'].includes(hit(body, ...ray)), `${style}: ${hit(body, ...ray)} at ${x.toFixed(2)}, ${z.toFixed(2)}`);
  }
});

each('a style draws every piece and is painted within its own picture', (style) => {
  for (const piece of PIECES) assert.ok(PLASTICS[style][piece], piece);
  for (const [piece, x0, x1] of [['shroud', 0.54, 1.18], ['side', 0.03, 0.66]]) for (const { part, rows } of PLASTICS[style][piece].skins) if (part === piece) for (const [x, y] of rows.flat()) assert.ok(x >= x0 && x <= x1 && y >= 0.655 && y <= 0.955, `${style} ${piece}: ${x}, ${y}`);
});

for (const kind of Object.keys(EXHAUSTS)) for (const level of [1, 2]) test(`${kind} exhaust: clear of all it passes, whatever the plastics, and of the rear wheel and the swingarm over their whole travel${level > 1 ? ', on Ultra' : ''}`, () => {
  fine = level;
  const MINE = ['header', 'shield', 'can', 'canEnds'], CELL = 0.03, full = SUSPENSION_TRAVEL - TUNING.suspensionSag, pivot = xf(FIT, [...DRAWN.PIVOT, 0]), cut = new Set();
  const faces = ({ mesh: { indices, owners }, at }, turn = (p) => p) => Array.from(owners, (o, t) => { const p = [0, 1, 2].map((k) => { const i = indices[t * 3 + k] * 3; return turn([at[i], at[i + 1], at[i + 2]]); }); return { part: PARTS[o - 1], p, lo: [0, 1, 2].map((k) => min(...p.map((q) => q[k]))), hi: [0, 1, 2].map((k) => max(...p.map((q) => q[k]))) }; });
  const cells = ({ lo, hi }, each) => { for (let y = Math.floor(lo[1] / CELL); y <= hi[1] / CELL; y++) for (let z = Math.floor(lo[2] / CELL); z <= hi[2] / CELL; z++) each(y * 1000 + z); };
  const body = built(kind, addBody), pipes = only(body, MINE), mine = faces(pipes), near = new Map();
  for (const t of mine) cells(t, (key) => near.get(key)?.push(t) ?? near.set(key, [t]));
  const against = (others, when) => { for (const t of others) cells(t, (key) => { for (const m of near.get(key) ?? []) if (![0, 1, 2].some((i) => t.lo[i] > m.hi[i] || t.hi[i] < m.lo[i]) && [0, 1, 2].some((k) => crosses(m.p[k], m.p[(k + 1) % 3], t.p) || crosses(t.p[k], t.p[(k + 1) % 3], m.p))) cut.add(`${m.part} through ${t.part}, ${when}`); }); };
  const others = PARTS.filter((part) => ![...MINE, 'bolts', 'cases'].includes(part)); // it is bolted to the cylinder and to the subframe
  for (const style of Object.keys(STYLES)) against(faces(only(built(style, addBody), style === 'motard' ? others : ['tail', 'side', 'inside'])), style);
  const long = hypot(pivot[1] - HUB_REAR.y, pivot[2] - HUB_REAR.z), swing = only(built('motard', addRolling), PARTS, BONE.swing), angle = (up) => Math.asin((HUB_REAR.y + up - pivot[1]) / long);
  for (const up of [0, full / 2, full]) { const a = angle(up) - angle(0), c = cos(a), s = sin(a); against(faces(swing, ([x, y, z]) => [x, pivot[1] + (y - pivot[1]) * c - (z - pivot[2]) * s, pivot[2] + (z - pivot[2]) * c + (y - pivot[1]) * s]), `the swingarm ${up} m up`); }
  assert.deepEqual([...cut], []);
  const tyre = min(...corners(pipes).filter((p) => abs(p[0]) < 0.082).map((p) => hypot(p[1] - HUB_REAR.y - full, p[2] - HUB_REAR.z))) - WHEEL_RADIUS;
  assert.ok(tyre > 0.02, `${tyre} m from the tyre`);
});
