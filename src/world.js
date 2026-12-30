// The stunt playground as data plus exact contact queries. No DOM, no rendering.
// Metres, Y up, yaw 0 faces +Z. Ground is y = 0. Ramps are 2D profiles (u forward, y up) extruded across their width.

import { clamp, hypot } from './math.js';
import { FEET, HOLES, PARK, POSTS, VOID, inside, parkContact, parkHeight, parkWalls, spread, whole } from './park.js';

export const LOT = 160; // half size of the square lot
export const CORE = 80; // and of its middle: a yellow line goes round it, and the lanes of asphalt turn there
const { sin, cos, abs, min, max, atan2, sqrt, PI } = Math;

const seg = (u0, y0, u1, y1) => { const l = hypot(u1 - u0, y1 - y0); return { u0, y0, u1, y1, l, tu: (u1 - u0) / l, ty: (y1 - y0) / l }; };
/** Concave face that starts flat at (0, 0) and curves up to `angle`. */
const arc = (R, angle) => ({ R, angle, u0: 0, y0: 0, u1: R * sin(angle), y1: R * (1 - cos(angle)) });

/** `yaw` is the way up the ramp. */
function feature(type, x, z, width, first, ...points) {
  const prims = [first];
  for (const [u, y] of points) {
    const last = prims.at(-1);
    prims.push(seg(last.u1, last.y1, last.u1 + u, y));
  }
  return { type, x, z, yaw: 0, sin: 0, cos: 1, width, prims, length: prims.at(-1).u1 };
}

const turned = (yaw, f) => ({ ...f, yaw, sin: whole(sin(yaw)), cos: whole(cos(yaw)) });
/** What a jump comes down on: a slope that starts high, with its back to the rider at z and `flat` metres of deck before it falls. */
const landing = (x, z, width, height, flat, slope) => turned(PI, feature('landing', x, z + flat + slope, width, seg(0, 0, slope, height), ...(flat ? [[flat, height]] : [])));

const DEG = PI / 180;
export const FEATURES = [
  feature('kicker', 24, -12, 4, arc(6.5, 36 * DEG)),
  feature('tabletop', -30, -22, 6, arc(12, 30 * DEG), [9, 12 * (1 - cos(30 * DEG))], [6, 0]),
  // shortcut: 70 degrees is the steepest face; a vertical one needs riders to come back down the face, add air steering then
  feature('quarterpipe', 0, 50, 14, arc(4.2, 70 * DEG), [6, 4.2 * (1 - cos(70 * DEG))], [7, 0]),
  feature('pad', -10, -35, 3, seg(0, 0, 0.8, 0.1), [40, 0.1], [0.8, 0]),
  // west, the jump lines: three kickers that grow, two gaps, and a step-up before the big tabletop
  feature('kicker', -98, -108, 5, arc(5, 26 * DEG)),
  feature('kicker', -98, -74, 5, arc(6.5, 34 * DEG)),
  feature('kicker', -98, -30, 5, arc(10, 36 * DEG)), landing(-98, -10, 7, 1.9, 2, 11),
  feature('kicker', -116, -100, 5, arc(7, 28 * DEG)), landing(-116, -88, 6, 0.9, 1.5, 6),
  feature('kicker', -116, -34, 5, arc(9, 34 * DEG)), landing(-116, -16, 7, 1.6, 2, 9),
  feature('kicker', -134, -90, 6, arc(8, 28 * DEG)), landing(-134, -80, 7, 1.5, 16, 7),
  feature('tabletop', -134, -14, 7, arc(13, 32 * DEG), [11, 13 * (1 - cos(32 * DEG))], [8, 0]),
  // north-west, the plaza: a funbox to ride from all four sides, two quarter-pipes and two narrow pads
  ...[0, PI / 2].map((yaw) => turned(yaw, feature('funbox', -104 - 9 * sin(yaw), 100 - 9 * cos(yaw), 8, seg(0, 0, 5, 1.1), [8, 1.1], [5, 0]))),
  feature('quarterpipe', -104, 128, 16, arc(4.2, 70 * DEG), [6, 4.2 * (1 - cos(70 * DEG))], [7, 0]),
  turned(-PI / 2, feature('quarterpipe', -128, 100, 16, arc(4.2, 70 * DEG), [6, 4.2 * (1 - cos(70 * DEG))], [7, 0])),
  // south, over the void: the long way across, and what the two ways across it from there come down on
  turned(-PI / 2, feature('kicker', VOID.x1 + 0.5 + 14 * sin(38 * DEG), -107.5, 7, arc(14, 38 * DEG))),
  ...[[-95, 6, 1.4, 1.5, 9], [-107.5, 9, 2.6, 3, 15]].map(([z, width, height, flat, slope]) => turned(PI / 2, feature('landing', VOID.x0 - 0.5 - flat - slope, z, width, seg(0, 0, slope, height), [flat, height]))),
  feature('pad', -88, 98, 2, seg(0, 0, 0.8, 0.1), [40, 0.1], [0.8, 0]),
  feature('pad', -82, 98, 1.2, seg(0, 0, 0.8, 0.1), [40, 0.1], [0.8, 0]),
  // far south, the big air: over the hill and down its steep side, off the big kicker, across 16 m of nothing, and up the tall quarter-pipe
  turned(-PI / 2, feature('hill', 2, -143, 9, arc(24, 38 * DEG), [5, 24 * (1 - cos(38 * DEG))], [16, 0])),
  turned(PI / 2, feature('kicker', 18, -143, 6, arc(11, 42 * DEG))),
  turned(-PI / 2, feature('landing', 18 + 11 * sin(42 * DEG) + 16 + 2 + 12, -143, 9, seg(0, 0, 12, 3), [2, 3])),
  turned(PI / 2, feature('quarterpipe', 76, -143, 12, arc(6, 70 * DEG), [4, 6 * (1 - cos(70 * DEG))], [9, 0])),
  // and south-west of the start two ramps that face each other, a half-pipe
  ...[1, -1].map((s) => turned(s > 0 ? 0 : PI, feature('quarterpipe', -52, -64 + 6 * s, 20, arc(4.8, 70 * DEG), [3, 4.8 * (1 - cos(70 * DEG))], [7, 0]))),
  // beside the wheelie strip, for the way back, the slope to learn stoppies on: up and over a round top, so that both wheels stay down, then a long way down at 1 in 7.5, where a stoppie holds longer than on the flat
  turned(-PI / 2, feature('slope', 48, -133, 7, seg(0, 0, 14, 3), [5, 3.7], [5, 4], [3, 4], [30, 0])),
];

/** Painted circles for cornering and drifting; the two in the north touch, for figures of eight. */
export const SKIDPADS = [{ x: -50, z: 40, radii: [9, 14] }, { x: -28, z: 118, radii: [15, 27] }, { x: 28, z: 118, radii: [15, 27] }];
/** A long straight along x for wheelies, measured from its start, and a box to end a stoppie in. */
export const STRIP = { x: -95, z: -122, width: 7, length: 150, box: 14 };

/** The supermoto track in the east: points along the middle of a closed lap, about 2 m apart, with the way it goes and how it bends (1/m, > 0 to the left). */
export const TRACK = { width: 8, line: lap([
  [146, -122], [146, -60], [146, 0], [146, 38], [139, 57], [123, 60], [112, 49], [115, 32], [127, 18], [128, 0], [115, -13], [102, -25], [102, -43], [115, -54], [128, -65], [128, -83], [112, -94], [101, -107], [103, -128], [115, -143], [133, -145], [143, -137],
]) };
function lap(points) { // a closed Catmull-Rom curve
  const at = (i) => points[(i + points.length) % points.length], line = [];
  points.forEach((_, i) => {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], n = max(2, Math.round(hypot(c[0] - b[0], c[1] - b[1]) / 2));
    for (let k = 0; k < n; k++) {
      const t = k / n, [x, z] = [0, 1].map((j) => ((-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * t ** 3 + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (c[j] - a[j]) * t) / 2 + b[j]);
      line.push({ x, z });
    }
  });
  const from = (i, k) => line[(i + k + line.length) % line.length];
  line.forEach((p, i) => { const a = from(i, -1), b = from(i, 1), l = hypot(b.x - a.x, b.z - a.z); p.tx = (b.x - a.x) / l; p.tz = (b.z - a.z) / l; });
  line.forEach((p, i) => { const a = from(i, -2), b = from(i, 2); p.bend = (a.tz * b.tx - a.tx * b.tz) / hypot(b.x - a.x, b.z - a.z); }); // yaw grows to the left
  return line;
}

export const BARRIER = { length: 3, width: 0.6, height: 0.82 };
const barrier = (x, z, yaw = 0) => ({ x, z, yaw, sin: sin(yaw), cos: cos(yaw) });
const row = (n, x, z, dx, dz, yaw) => Array.from({ length: n }, (_, i) => barrier(x + i * dx, z + i * dz, yaw));
// yaw 0 lies along Z
export const BARRIERS = [
  ...row(5, 34, 30, 0, 3.05, 0), ...row(5, 42, 36, 0, 3.05, 0), // chicane
  ...row(3, 36, 56, 3.05, 0, PI / 2),
  ...row(4, -45, -22, 0, 3.05, 0), // beside the tabletop
  barrier(16, -52, 0.5), barrier(-18, -58, -0.4),
  ...row(10, 138, -46, 0, 3.05, 0), ...row(4, 152.5, -128, 0, 3.05, 0), // between the straights of the track, and at its last corner
];
const LOOSE = [...BARRIERS], EDGE = LOT - 0.4;
const N_EDGE = Math.floor((2 * LOT) / 3.05);
for (let i = 0; i < N_EDGE; i++) {
  const s = (i - (N_EDGE - 1) / 2) * 3.07; // from corner to corner
  BARRIERS.push(...[barrier(-EDGE, s), barrier(EDGE, s), barrier(s, -EDGE, PI / 2), barrier(s, EDGE, PI / 2)].map((b) => ({ ...b, edge: true })));
}

export const TIRE = { radius: 0.31, width: 0.19 };
/** Stacks of tires: solid cylinders. */
export const STACKS = [[62, -44], [54, -32], [62, -20], [54, -8], [62, 4], [54, 16]].map(([x, z]) => ({ x, z, n: 3 }));
TRACK.line.forEach((p, i) => { // and walls of them outside the tight corners of the track, one touching the next
  if (abs(p.bend) < 0.06) return;
  const q = TRACK.line[(i + 1) % TRACK.line.length], out = Math.sign(p.bend) * (TRACK.width / 2 + 3);
  for (let t = 0; t < 1; t += 0.02) {
    const last = STACKS.at(-1), [px, pz, tx, tz] = ['x', 'z', 'tx', 'tz'].map((k) => p[k] + (q[k] - p[k]) * t), s = { x: px - tz * out, z: pz + tx * out, n: 3, wall: true };
    if (hypot(s.x - last.x, s.z - last.z) > 2 * TIRE.radius + 0.01 && TRACK.line.every((o) => hypot(o.x - s.x, o.z - s.z) > TRACK.width / 2 + 2)) STACKS.push(s);
  }
});

/** Low things to ride over, all lower than half a wheel: h high, halfU deep along their yaw and halfV wide. A row of them leads to the tabletop. */
export const LOW = [
  ['kerb', -70, 0.12, 0.3], ['sleepers', -65.5, 0.16, 0.52], ['log', -61, 0.2, 0.06], ['tyres', -56.5, TIRE.width, 0.5], ['log', -52, 0.28, 0.06], ['kerb', -47.5, 0.24, 0.4], ['log', -43, 0.3, 0.06],
].map(([kind, z, h, deep]) => ({ kind, x: -26, z, yaw: 0, sin: 0, cos: 1, h, halfU: deep / 2, halfV: 2.4 }));
const WRAP = 0.36, BITE = 0.3; // a tyre wraps round an edge: it starts to climb this many metres before it, and the edge holds it back with this share of what a hard wheel would feel

/** Shipping containers in the north-east: solid boxes `y` above the ground. `yaw` 0 lies along z. */
export const CONTAINER = { width: 2.44, height: 2.6 };
const container = (x, z, yaw, length, color, floor = 0) => ({ x, z, yaw, sin: sin(yaw), cos: cos(yaw), length, color, y: floor * CONTAINER.height, halfU: length / 2, halfV: CONTAINER.width / 2, top: (floor + 1) * CONTAINER.height, reach: length / 2 + CONTAINER.width });
const LONG = 12.2, SHORT = 6.1, RED = 0x9c3a2a, BLUE = 0x2c4f78, GREEN = 0x3f6350, GREY = 0x8d9194, SAND = 0xb5813a;
export const CONTAINERS = [
  container(96, 98, 0, LONG, BLUE), container(96, 111, 0, LONG, GREY), container(96, 111, 0, LONG, RED, 1), container(96, 131, 0, SHORT, GREEN), container(96, 145, 0, LONG, SAND),
  container(107, 92, 0, SHORT, SAND), container(107, 106, 0, LONG, GREEN), container(107, 126, 0, LONG, RED), container(107, 126, 0, LONG, GREY, 1), container(107, 144, 0, SHORT, BLUE),
  container(118, 100, 0, LONG, RED), container(127, 100, 0, LONG, BLUE), container(122.5, 100, PI / 2, LONG, GREY, 1), // a gate
  container(119, 122, 0.35, LONG, GREY), container(130, 119, 0, SHORT, GREEN), container(120, 142, PI / 2, LONG, BLUE), container(120, 142, PI / 2, SHORT, SAND, 1),
  container(139, 98, 0, LONG, GREY), container(139, 114, 0, LONG, SAND), container(139, 114, 0, LONG, BLUE, 1), container(136, 137, PI / 2, LONG, RED), container(151, 106, 0, LONG, GREEN), container(151, 128, 0, LONG, BLUE), container(151, 128, 0, LONG, GREEN, 1),
];

export const CONE_HEIGHT = 0.5;
const CONES = [
  ...Array.from({ length: 9 }, (_, i) => [42, -50 + i * 7]), // slalom
  ...Array.from({ length: 4 }, (_, i) => [SKIDPADS[0].x + 11.5 * sin(i * PI / 2), SKIDPADS[0].z + 11.5 * cos(i * PI / 2)]),
  [21, -14], [27, -14], [-12.5, -36], [-7.5, -36],
  ...SKIDPADS.slice(1).flatMap(({ x, z, radii }) => [0, 1, 2, 3, 4, 5].flatMap((i) => radii.map((r, k) => [x + (r + (k ? -2.5 : 2.5)) * sin(i * PI / 3), z + (r + (k ? -2.5 : 2.5)) * cos(i * PI / 3)]))), // gates to drift through
];
/** Loose cones as rigid bodies for physics.js; they stay asleep until something hits them. */
export const createCones = () => CONES.map(([x, z]) => ({
  pos: { x, y: 0.13, z }, vel: { x: 0, y: 0, z: 0 }, quat: { x: 0, y: 0, z: 0, w: 1 }, w: { x: 0, y: 0, z: 0 }, awake: false,
}));

export const SPAWN = { x: 0, z: -66, yaw: 0 };

// Most of the lot is bare asphalt: a 4 m square lists only what stands within REACH of it, and an empty one ends `contact` and `walls` at once.
const CELL = 4, SIDE = 2 * LOT / CELL, REACH = 0.6, cells = new Array(SIDE * SIDE).fill(null);
const BLOCKS = [...LOOSE.map((b) => ({ ...b, y: -Infinity, halfU: BARRIER.length / 2, halfV: BARRIER.width / 2 - 0.05, top: BARRIER.height, reach: 2.5 })), ...CONTAINERS.map((c) => (c.y ? c : { ...c, y: -Infinity })),
  ...FEET.map(([x, z, halfV, halfU, top]) => ({ x, z, sin: 0, cos: 1, y: -Infinity, halfU, halfV, top, reach: 1 }))];
const ROUND = [...STACKS, ...POSTS.map(([x, z, high]) => ({ x, z, n: high / TIRE.width }))]; // a post is as thick as a tire
const ALL = { features: FEATURES, low: LOW, blocks: BLOCKS, stacks: ROUND, park: { holes: HOLES, pieces: PARK } };
const cell = (v) => Math.floor((v + LOT) / CELL), around = (x, z) => (abs(x) < EDGE && abs(z) < EDGE ? cells[cell(x) * SIDE + cell(z)] : ALL);
function list(kind, item, x, z, halfX, halfZ) {
  for (let i = max(0, cell(x - halfX)); i <= min(SIDE - 1, cell(x + halfX)); i++) for (let j = max(0, cell(z - halfZ)); j <= min(SIDE - 1, cell(z + halfZ)); j++) (cells[i * SIDE + j] ??= { features: [], low: [], blocks: [], stacks: [], park: null })[kind].push(item);
}
for (const f of FEATURES) {
  const { x, z, sin: s, cos: c, width, length } = f, u = length / 2 + 1.6, v = width / 2 + REACH + 0.1;
  list('features', f, x + s * length / 2, z + c * length / 2, abs(s) * u + abs(c) * v, abs(c) * u + abs(s) * v);
}
for (const b of LOW) list('low', b, b.x, b.z, b.halfV + 1, b.halfV + 1);
for (const b of BLOCKS) list('blocks', b, b.x, b.z, b.reach + 0.1, b.reach + 0.1);
for (const t of ROUND) list('stacks', t, t.x, t.z, 1, 1);
/** Every square the park reaches into. */
function mark(kind, item, x, z) {
  for (const dx of [-1.6, 1.6]) for (const dz of [-1.6, 1.6]) {
    const here = cells[cell(x + dx) * SIDE + cell(z + dz)] ??= { features: [], low: [], blocks: [], stacks: [], park: null }, { [kind]: items } = here.park ??= { holes: [], pieces: [] };
    if (!items.includes(item)) items.push(item);
  }
}
for (const p of PARK) spread(p, (x, z) => mark('pieces', p, x, z));
for (const h of HOLES) for (let x = h.x0; x < h.x1 + 1; x++) for (let z = h.z0; z < h.z1 + 1; z++) if (inside(h, x, z).d > -1) mark('holes', h, x, z);

const surfaceY = (p, u) => (p.R ? p.R - sqrt(max(0, p.R * p.R - u * u)) : p.y0 + (p.y1 - p.y0) * (u - p.u0) / (p.u1 - p.u0));
function profileHeight(f, u) {
  if (u < 0 || u > f.length) return 0;
  for (const p of f.prims) if (u <= p.u1) return surfaceY(p, u);
  return surfaceY(f.prims.at(-1), u);
}

/**
 * Nearest rideable surface to a point: writes signed distance `d` and the unit normal to `out`.
 * Exact for arcs and corners, so steep faces and lips behave.
 */
export function contact(x, y, z, out) {
  out.d = y; out.x = 0; out.y = 1; out.z = 0; out.on = null;
  const near = around(x, z);
  if (!near) return out;
  let best = abs(y);
  for (const b of near.low) {
    const dx = x - b.x, dz = z - b.z, s = b.sin, c = b.cos, u = dx * s + dz * c, v = dx * c - dz * s;
    const eu = u - clamp(u, -b.halfU, b.halfU), ev = v - clamp(v, -b.halfV, b.halfV), far = hypot(eu, ev);
    if (far >= WRAP) continue;
    const t = 1 - far / WRAP, k = far && BITE * 6 * b.h * t * (1 - t) / (WRAP * far), n = 1 / hypot(1, k * far);
    out.d = y - b.h * t * t * (3 - 2 * t); best = abs(out.d);
    out.x = k * (eu * s + ev * c) * n; out.y = n; out.z = k * (eu * c - ev * s) * n;
  }
  for (const f of near.features) {
    const dx = x - f.x, dz = z - f.z, s = f.sin, c = f.cos;
    const u = dx * s + dz * c, v = dx * c - dz * s;
    if (abs(v) > f.width / 2 || u < -1.5 || u > f.length + 1.5) continue;
    const covered = profileHeight(f, u) > 0;
    if (covered) best = Infinity; // the flat ground is buried here
    for (const p of f.prims) {
      let cu, cy, nu, ny, d;
      if (p.R) {
        const a = clamp(atan2(u, p.R - y), 0, p.angle);
        cu = p.R * sin(a); cy = p.R * (1 - cos(a)); nu = -sin(a); ny = cos(a);
      } else {
        const { l, tu, ty } = p;
        const t = clamp((u - p.u0) * tu + (y - p.y0) * ty, 0, l);
        cu = p.u0 + tu * t; cy = p.y0 + ty * t; nu = -ty; ny = tu;
      }
      d = (u - cu) * nu + (y - cy) * ny;
      const gap = hypot(u - cu, y - cy);
      if (gap >= best || (d < 0 && u > f.length)) continue; // behind the back wall there is air
      if (gap > abs(d) + 1e-6) { // past an end: push away from the edge itself
        if (d < 0) continue;
        d = gap; nu = (u - cu) / gap; ny = (y - cy) / gap;
        if (ny < 0.05) continue; // below a lip, beside the back wall
      }
      best = gap;
      out.d = d; out.x = nu * s; out.y = ny; out.z = nu * c;
    }
  }
  return near.park ? parkContact(near.park, x, y, z, out, best) : out;
}

/** Top of the ramp at (x, z), 0 beside them. */
export function heightAt(x, z) {
  const near = around(x, z);
  let h = 0;
  if (near) for (const b of near.low) { const dx = x - b.x, dz = z - b.z; if (abs(dx * b.sin + dz * b.cos) <= b.halfU && abs(dx * b.cos - dz * b.sin) <= b.halfV) h = b.h; }
  if (near) for (const f of near.features) {
    const dx = x - f.x, dz = z - f.z, s = f.sin, c = f.cos;
    if (abs(dx * c - dz * s) <= f.width / 2) h = max(h, profileHeight(f, dx * s + dz * c));
  }
  return near?.park ? parkHeight(near.park, x, z, h) : h;
}

/** The edge of the lot, across one axis. */
function edge(p, r, sx, sz, hit) {
  const over = abs(p) + r - (EDGE - BARRIER.width / 2);
  if (over > 0) hit(-Math.sign(p) * sx, 0, -Math.sign(p) * sz, over);
}

/** Upright obstacles against a sphere: calls hit(nx, ny, nz, depth) for each overlap. */
export function walls(x, y, z, r, hit) {
  edge(x, r, 1, 0, hit); edge(z, r, 0, 1, hit);
  const near = r > REACH ? ALL : around(x, z);
  if (!near) return;
  for (const b of near.blocks) {
    if (abs(x - b.x) > b.reach || abs(z - b.z) > b.reach) continue;
    const s = b.sin, c = b.cos, dx = x - b.x, dz = z - b.z;
    const u = dx * s + dz * c, v = dx * c - dz * s, hu = b.halfU, hv = b.halfV;
    const cu = clamp(u, -hu, hu), cv = clamp(v, -hv, hv), cy = clamp(y, b.y, b.top);
    let nu = u - cu, nv = v - cv, ny = y - cy;
    const l = Math.hypot(nu, nv, ny);
    if (l >= r) continue;
    let depth = r - l;
    if (l > 1e-6) { nu /= l; nv /= l; ny /= l; } else if (hv - abs(v) < hu - abs(u)) { nu = 0; nv = v < 0 ? -1 : 1; ny = 0; depth = r + hv - abs(v); } else { nu = u < 0 ? -1 : 1; nv = 0; ny = 0; depth = r + hu - abs(u); } // its middle inside: out by the nearer face
    hit(nu * s + nv * c, ny, nu * c - nv * s, depth);
  }
  for (const t of near.stacks) {
    const dx = x - t.x, dz = z - t.z, l = hypot(dx, dz) || 1e-6;
    if (l < r + TIRE.radius && y < t.n * TIRE.width) hit(dx / l, 0, dz / l, r + TIRE.radius - l);
  }
  for (const f of near.features) { // sides and back of the ramps
    const dx = x - f.x, dz = z - f.z, s = f.sin, c = f.cos;
    const u = dx * s + dz * c, v = dx * c - dz * s, half = f.width / 2;
    if (u < 0 || u > f.length + r || abs(v) > half + r) continue;
    if (profileHeight(f, min(u, f.length)) < y + 0.1) continue;
    const side = half + r - abs(v), back = f.length + r - u;
    if (min(side, back) > r + 0.3) continue; // so deep inside it came through the surface, and `contact` deals with it
    if (side < back) hit(Math.sign(v) * c, 0, -Math.sign(v) * s, side);
    else hit(s, 0, c, back);
  }
  if (near.park) parkWalls(near.park, x, y, z, r, hit);
}

/** Whether a container, or a wall of the stunt park, stands in the way of a camera at this point. */
export function hidden(x, y, z) {
  const near = around(x, z);
  let behind = false;
  if (near?.park) parkWalls(near.park, x, y, z, 0.2, () => { behind = true; });
  if (behind) return true;
  if (near) for (const b of near.blocks) {
    const dx = x - b.x, dz = z - b.z;
    if (b.color !== undefined && y > b.y - 0.3 && y < b.top + 0.3 && abs(dx * b.sin + dz * b.cos) < b.halfU + 0.3 && abs(dx * b.cos - dz * b.sin) < b.halfV + 0.3) return true;
  }
  return false;
}
