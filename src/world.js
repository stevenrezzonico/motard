// The stunt playground as data plus exact contact queries. No DOM, no rendering.
// Metres, Y up, yaw 0 faces +Z. Ground is y = 0. Ramps are 2D profiles (u forward, y up) extruded across their width.

import { hypot } from './math.js';

export const LOT = 80; // half size of the square lot
const { sin, cos, abs, min, max, atan2, sqrt, PI } = Math;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

const seg = (u0, y0, u1, y1) => { const l = hypot(u1 - u0, y1 - y0); return { u0, y0, u1, y1, l, tu: (u1 - u0) / l, ty: (y1 - y0) / l }; };
/** Concave face that starts flat at (0, 0) and curves up to `angle`. */
const arc = (R, angle) => ({ R, angle, u0: 0, y0: 0, u1: R * sin(angle), y1: R * (1 - cos(angle)) });

function feature(type, x, z, width, first, ...points) {
  const prims = [first];
  for (const [u, y] of points) {
    const last = prims.at(-1);
    prims.push(seg(last.u1, last.y1, last.u1 + u, y));
  }
  return { type, x, z, yaw: 0, sin: 0, cos: 1, width, prims, length: prims.at(-1).u1 };
}

const DEG = PI / 180;
export const FEATURES = [
  feature('kicker', 24, -12, 4, arc(6.5, 36 * DEG)),
  feature('tabletop', -30, -22, 6, arc(12, 30 * DEG), [9, 12 * (1 - cos(30 * DEG))], [6, 0]),
  // shortcut: 70 degrees is the steepest face; a vertical one needs riders to come back down the face, add air steering then
  feature('quarterpipe', 0, 50, 14, arc(4.2, 70 * DEG), [6, 4.2 * (1 - cos(70 * DEG))], [7, 0]),
  feature('pad', -10, -35, 3, seg(0, 0, 0.8, 0.1), [40, 0.1], [0.8, 0]),
];

/** Painted circle for cornering tests. */
export const SKIDPAD = { x: -50, z: 40, radii: [9, 14] };

export const BARRIER = { length: 3, width: 0.6, height: 0.82 };
const barrier = (x, z, yaw = 0) => ({ x, z, yaw, sin: sin(yaw), cos: cos(yaw) });
const row = (n, x, z, dx, dz, yaw) => Array.from({ length: n }, (_, i) => barrier(x + i * dx, z + i * dz, yaw));
// yaw 0 lies along Z
export const BARRIERS = [
  ...row(5, 34, 30, 0, 3.05, 0), ...row(5, 42, 36, 0, 3.05, 0), // chicane
  ...row(3, 36, 56, 3.05, 0, PI / 2),
  ...row(4, -45, -22, 0, 3.05, 0), // beside the tabletop
  barrier(16, -52, 0.5), barrier(-18, -58, -0.4),
];
const LOOSE = [...BARRIERS], EDGE = LOT - 0.4;
const N_EDGE = Math.floor((2 * LOT) / 3.05);
for (let i = 0; i < N_EDGE; i++) {
  const s = -LOT + 1.9 + i * 3.05;
  BARRIERS.push(...[barrier(-EDGE, s), barrier(EDGE, s), barrier(s, -EDGE, PI / 2), barrier(s, EDGE, PI / 2)].map((b) => ({ ...b, edge: true })));
}

export const TIRE = { radius: 0.31, width: 0.19 };
/** Stacks of tires: solid cylinders. */
export const STACKS = [[62, -44], [54, -32], [62, -20], [54, -8], [62, 4], [54, 16]].map(([x, z]) => ({ x, z, n: 3 }));

export const CONE_HEIGHT = 0.5;
const CONES = [
  ...Array.from({ length: 9 }, (_, i) => [42, -50 + i * 7]), // slalom
  ...Array.from({ length: 12 }, (_, i) => [SKIDPAD.x + 11.5 * sin(i * PI / 6), SKIDPAD.z + 11.5 * cos(i * PI / 6)]).filter((_, i) => i % 3 === 0),
  [21, -14], [27, -14], [-12.5, -36], [-7.5, -36],
];
/** Loose cones as rigid bodies for physics.js; they stay asleep until something hits them. */
export const createCones = () => CONES.map(([x, z]) => ({
  pos: { x, y: 0.13, z }, vel: { x: 0, y: 0, z: 0 }, quat: { x: 0, y: 0, z: 0, w: 1 }, w: { x: 0, y: 0, z: 0 }, awake: false,
}));

export const SPAWN = { x: 0, z: -66, yaw: 0 };

// Most of the lot is bare asphalt: `busy` marks the 4 m squares where a ramp, a loose barrier or a stack is within REACH, and everywhere else `contact` and `walls` are done at once.
const CELL = 4, SIDE = 2 * LOT / CELL, REACH = 0.6, busy = new Uint8Array(SIDE * SIDE);
const cell = (v) => Math.floor((v + LOT) / CELL), bare = (x, z) => abs(x) < EDGE && abs(z) < EDGE && !busy[cell(x) * SIDE + cell(z)];
function mark(x, z, halfX, halfZ) {
  for (let i = cell(x - halfX); i <= cell(x + halfX); i++) busy.fill(1, i * SIDE + cell(z - halfZ), i * SIDE + cell(z + halfZ) + 1);
}
for (const b of LOOSE) mark(b.x, b.z, 2.6, 2.6);
for (const t of STACKS) mark(t.x, t.z, 1, 1);
for (const { x, z, sin: s, cos: c, width, length } of FEATURES) {
  const u = length / 2 + 1.6, v = width / 2 + REACH + 0.1;
  mark(x + s * length / 2, z + c * length / 2, abs(s) * u + abs(c) * v, abs(c) * u + abs(s) * v);
}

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
  out.d = y; out.x = 0; out.y = 1; out.z = 0;
  if (bare(x, z)) return out;
  let best = abs(y);
  for (const f of FEATURES) {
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
      if (gap >= best) continue;
      if (gap > abs(d) + 1e-6) { // past an end: push away from the edge itself
        if (d < 0) continue;
        d = gap; nu = (u - cu) / gap; ny = (y - cy) / gap;
        if (ny < 0.05) continue; // below a lip, beside the back wall
      }
      best = gap;
      out.d = d; out.x = nu * s; out.y = ny; out.z = nu * c;
    }
  }
  return out;
}

/** Top of whatever stands at (x, z); for the camera. */
export function heightAt(x, z) {
  let h = 0;
  if (bare(x, z)) return h;
  for (const f of FEATURES) {
    const dx = x - f.x, dz = z - f.z, s = f.sin, c = f.cos;
    if (abs(dx * c - dz * s) <= f.width / 2) h = max(h, profileHeight(f, dx * s + dz * c));
  }
  return h;
}

/** The edge of the lot, across one axis. */
function edge(p, r, sx, sz, hit) {
  const over = abs(p) + r - (EDGE - BARRIER.width / 2);
  if (over > 0) hit(-Math.sign(p) * sx, 0, -Math.sign(p) * sz, over);
}

/** Upright obstacles against a sphere: calls hit(nx, ny, nz, depth) for each overlap. */
export function walls(x, y, z, r, hit) {
  edge(x, r, 1, 0, hit); edge(z, r, 0, 1, hit);
  if (r <= REACH && bare(x, z)) return;
  for (const b of LOOSE) {
    if (abs(x - b.x) > 2.5 || abs(z - b.z) > 2.5) continue;
    const s = b.sin, c = b.cos, dx = x - b.x, dz = z - b.z;
    const u = dx * s + dz * c, v = dx * c - dz * s, hu = BARRIER.length / 2, hv = BARRIER.width / 2 - 0.05;
    const cu = clamp(u, -hu, hu), cv = clamp(v, -hv, hv), cy = min(y, BARRIER.height);
    let nu = u - cu, nv = v - cv, ny = y - cy;
    const l = Math.hypot(nu, nv, ny);
    if (l >= r) continue;
    let depth = r - l;
    if (l > 1e-6) { nu /= l; nv /= l; ny /= l; } else { nu = 0; ny = 0; nv = v < 0 ? -1 : 1; depth = r + hv - abs(v); }
    hit(nu * s + nv * c, ny, nu * c - nv * s, depth);
  }
  for (const t of STACKS) {
    const dx = x - t.x, dz = z - t.z, l = hypot(dx, dz) || 1e-6;
    if (l < r + TIRE.radius && y < t.n * TIRE.width) hit(dx / l, 0, dz / l, r + TIRE.radius - l);
  }
  for (const f of FEATURES) { // sides and back of the ramps
    const dx = x - f.x, dz = z - f.z, s = f.sin, c = f.cos;
    const u = dx * s + dz * c, v = dx * c - dz * s, half = f.width / 2;
    if (u < 0 || u > f.length + r || abs(v) > half + r) continue;
    if (profileHeight(f, min(u, f.length)) < y + 0.1) continue;
    const side = half + r - abs(v), back = f.length + r - u;
    if (side < back) hit(Math.sign(v) * c, 0, -Math.sign(v) * s, side);
    else hit(s, 0, c, back);
  }
}
