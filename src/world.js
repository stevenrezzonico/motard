// The stunt playground, as the map has it, plus exact contact queries. No DOM, no rendering.
// Metres, Y up, yaw 0 faces +Z. Ground is y = 0, but for the hills of terrain.js: all but tyres and cones stands where it is level. Ramps are 2D profiles (u forward, y up) extruded across their width.

import { AIRFIELD } from './airfield.js';
import { LOT, MAP } from './map.js';
import { clamp, hypot } from './math.js';
import { frame } from './pieces.js';
import { FEET, HOLES, PARK, POSTS, inside, parkContact, parkHeight, parkWalls, spread } from './park.js';
import { KERB, kerbed } from './relief.js';
import { HILLY, land, rise } from './terrain.js';

export { LOT };
export const CORE = 80; // half size of its middle: the lanes of asphalt turn there
const { sin, cos, abs, min, max, atan2, sqrt, PI } = Math, all = (...types) => MAP.objects.filter((o) => types.includes(o.type));

/** Solid, ridden from their foot at (x, z) up along yaw: { type, x, z, yaw, sin, cos, width, prims, length, marks, look }. */
export const FEATURES = MAP.ramps;

/** Painted circles for cornering and drifting: { x, z, radii: [inner, outer] }. */
export const CIRCLES = all('circles');
/** Long straights for wheelies along their yaw, measured from their start, and a box to end a stoppie in: { x, z, yaw, width, length, box }. */
export const STRIPS = all('strip');
/** Supermoto tracks: `line` is the middle of a closed lap, about 2 m from place to place, with the way it goes and how it bends (1/m, > 0 to the left). */
export const TRACKS = all('track');
/** The kerbs of a track, on both sides of its corners where they are paved: painted strips 0.85 m wide. ends: where the middle of a piece begins and ends; every other one is red. */
export const kerbs = ({ line, width }) => line.flatMap((p, i) => {
  const q = line[(i + 1) % line.length], out = width / 2 + KERB - 0.425;
  return kerbed(p, q) ? [-out, out].map((aside) => ({ red: i % 2 > 0, ends: [p, q].map((o) => [o.x - o.tz * aside, o.z + o.tx * aside]) })) : [];
});

export const BARRIER = { length: 3, width: 0.6, height: 0.82 };
const barrier = ({ x, z, yaw, paint }) => ({ x, z, yaw, sin: sin(yaw), cos: cos(yaw), paint });
/** yaw 0 lies along z. paint: plain, red, white or orange; of those at the edge, whether they are red and white there. */
export const BARRIERS = all('barrier').map(barrier);
const LOOSE = [...BARRIERS], EDGE = LOT - 0.4;
const N_EDGE = Math.floor((2 * LOT) / 3.05);
for (let i = 0; i < N_EDGE; i++) {
  const s = (i - (N_EDGE - 1) / 2) * 3.07; // from corner to corner
  for (const [side, x, z, yaw] of [['west', -EDGE, s, 0], ['east', EDGE, s, 0], ['south', s, -EDGE, PI / 2], ['north', s, EDGE, PI / 2]]) BARRIERS.push({ ...barrier({ x, z, yaw, paint: MAP.fence.some((f) => f.side === side && s > f.from && s < f.to) }), edge: true });
}

export const TIRE = { radius: 0.31, width: 0.19 };
/** Stacks of tires: solid cylinders. */
export const STACKS = all('stack').map(({ x, z }) => ({ x, y: rise(x, z), z, n: 3 }));
for (const { line, width, banks } of TRACKS) line.forEach((p, i) => { // and walls of them outside the tight corners of a track, one touching the next
  if (abs(p.bend) < 0.06 || (p.dirt && banks)) return; // a banked corner holds the bike by itself
  const q = line[(i + 1) % line.length], out = Math.sign(p.bend) * (width / 2 + 3);
  for (let t = 0; t < 1; t += 0.02) {
    const last = STACKS.at(-1) ?? { x: LOT, z: LOT }, [px, pz, tx, tz] = ['x', 'z', 'tx', 'tz'].map((k) => p[k] + (q[k] - p[k]) * t), s = { x: px - tz * out, y: 0, z: pz + tx * out, n: 3, wall: true };
    if (max(abs(s.x), abs(s.z)) < LOT - 1.2 && hypot(s.x - last.x, s.z - last.z) > 2 * TIRE.radius + 0.01 && line.every((o) => hypot(o.x - s.x, o.z - s.z) > width / 2 + 2) && !HOLES.some((h) => inside(h, s.x, s.z).d > -0.4)) { s.y = rise(s.x, s.z); STACKS.push(s); }
  }
});

/** Low things to ride over, all lower than half a wheel: h high, halfU deep along their yaw and halfV wide. */
export const LOW = all('log', 'kerb', 'sleepers', 'tyres').map(({ type, x, z, yaw, height, depth, width }) => ({ kind: type, x, z, yaw, sin: sin(yaw), cos: cos(yaw), h: height ?? TIRE.width, halfU: (type === 'log' ? 0.06 : depth ?? 0.5) / 2, halfV: width / 2 })); // on a log one stands on its very top
const WRAP = 0.36, BITE = 0.3; // a tyre wraps round an edge: it starts to climb this many metres before it, and the edge holds it back with this share of what a hard wheel would feel

/** Shipping containers: solid boxes `y` above the ground. `yaw` 0 lies along z. */
export const CONTAINER = { width: 2.44, height: 2.6 };
export const CONTAINERS = all('container').map(({ x, z, yaw, size, color, floor, text }) => { const length = size === 'long' ? 12.2 : 6.1; return { x, z, yaw, sin: sin(yaw), cos: cos(yaw), length, color, y: floor * CONTAINER.height, halfU: length / 2, halfV: CONTAINER.width / 2, top: (floor + 1) * CONTAINER.height, reach: length / 2 + CONTAINER.width, text }; });

export const CONE_HEIGHT = 0.5;
/** Loose cones as rigid bodies for physics.js; they stay asleep until something hits them. */
export const createCones = () => MAP.cones.map(([x, z]) => ({
  pos: { x, y: rise(x, z) + 0.13, z }, vel: { x: 0, y: 0, z: 0 }, quat: { x: 0, y: 0, z: 0, w: 1 }, w: { x: 0, y: 0, z: 0 }, wet: 0, deep: 0, plunge: 0, awake: false,
}));

export const SPAWN = MAP.start;

// Most of the lot is bare asphalt: a 4 m square lists only what stands within REACH of it, and an empty one ends `contact` and `walls` at once.
const CELL = 4, SIDE = 2 * LOT / CELL, REACH = 0.6, cells = new Array(SIDE * SIDE).fill(null);
const BLOCKS = [...LOOSE.map((b) => ({ ...b, y: -Infinity, halfU: BARRIER.length / 2, halfV: BARRIER.width / 2 - 0.05, top: BARRIER.height, reach: 2.5 })), ...CONTAINERS.map((c) => (c.y ? c : { ...c, y: -Infinity })),
  ...FEET.map(([x, z, halfV, halfU, top, yaw]) => ({ x, z, sin: sin(yaw), cos: cos(yaw), y: -Infinity, halfU, halfV, top, reach: hypot(halfU, halfV) + REACH })),
  ...all(...Object.keys(AIRFIELD)).flatMap((o) => AIRFIELD[o.type](o).map(([u, v, halfU, halfV, y, top]) => { const [x, z] = frame(o)(u, v); return { x, z, sin: sin(o.yaw), cos: cos(o.yaw), color: o.color ?? null, y: y || -Infinity, halfU, halfV, top, reach: hypot(halfU, halfV) + REACH }; }))];
const ROUND = [...STACKS, ...POSTS.map(([x, z, high]) => ({ x, y: 0, z, n: high / TIRE.width }))]; // a post is as thick as a tire
const ALL = { features: FEATURES, low: LOW, blocks: BLOCKS, stacks: ROUND, park: { holes: HOLES, pieces: PARK } };
const cell = (v) => Math.floor((v + LOT) / CELL), around = (x, z) => (abs(x) < EDGE && abs(z) < EDGE ? cells[cell(x) * SIDE + cell(z)] : ALL);
function list(kind, item, x, z, halfX, halfZ) {
  for (let i = max(0, cell(x - halfX)); i <= min(SIDE - 1, cell(x + halfX)); i++) for (let j = max(0, cell(z - halfZ)); j <= min(SIDE - 1, cell(z + halfZ)); j++) (cells[i * SIDE + j] ??= { features: [], low: [], blocks: [], stacks: [], park: null })[kind].push(item);
}
for (const f of FEATURES) {
  const { x, z, sin: s, cos: c, width, length } = f, u = length / 2 + 1.6, v = width / 2 + REACH + 0.1;
  list('features', f, x + s * length / 2, z + c * length / 2, abs(s) * u + abs(c) * v, abs(c) * u + abs(s) * v);
}
for (const b of LOW) { const r = max(b.halfU, b.halfV) + 1; list('low', b, b.x, b.z, r, r); }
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
  if (HILLY && (rise(x, z) || land.x || land.z)) { const k = 1 / hypot(1, hypot(land.x, land.z)); out.d = (y - land.y) * k; out.x = -land.x * k; out.y = k; out.z = -land.z * k; } // so gentle that the sheet right below is near enough
  const near = around(x, z);
  if (!near) return out;
  let best = abs(out.d);
  for (const b of near.low) {
    const dx = x - b.x, dz = z - b.z, s = b.sin, c = b.cos, u = dx * s + dz * c, v = dx * c - dz * s;
    const eu = u - clamp(u, -b.halfU, b.halfU), ev = v - clamp(v, -b.halfV, b.halfV), far = hypot(eu, ev);
    if (far >= WRAP) continue;
    const t = 1 - far / WRAP, d = y - b.h * t * t * (3 - 2 * t);
    if (d > out.d) continue; // a higher one covers it
    const k = far && BITE * 6 * b.h * t * (1 - t) / (WRAP * far), n = 1 / hypot(1, k * far);
    out.d = d; best = abs(d);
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

/** Height of the ground at (x, z), or of the ramp or whatever one rides on there. */
export function heightAt(x, z) {
  const near = around(x, z);
  let h = rise(x, z);
  if (near) for (const b of near.low) { const dx = x - b.x, dz = z - b.z; if (abs(dx * b.sin + dz * b.cos) <= b.halfU && abs(dx * b.cos - dz * b.sin) <= b.halfV) h = max(h, b.h); }
  if (near) for (const f of near.features) {
    const dx = x - f.x, dz = z - f.z, s = f.sin, c = f.cos;
    if (abs(dx * c - dz * s) <= f.width / 2) h = max(h, profileHeight(f, dx * s + dz * c));
  }
  return near?.park ? parkHeight(near.park, x, z, h) : h;
}

/** Whether nothing one rides on stands at (x, z): there is the bare ground. */
export const bare = (x, z) => heightAt(x, z) === rise(x, z);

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
    if (l < r + TIRE.radius && y < t.y + t.n * TIRE.width) hit(dx / l, 0, dz / l, r + TIRE.radius - l);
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

/** Whether a container, a building or plane of the airfield, or a wall of the stunt park stands in the way of a camera at this point. */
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
