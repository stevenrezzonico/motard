// The stunt park: bowl, banked wall, loop, corkscrew, full pipe and the void, as data plus exact contact queries like those of world.js.
// No DOM, no rendering. Every piece is a side profile (u forward, y up) of straight and curved parts, pulled sideways along a line or round a circle.
// `thin` pieces are shells, ridden on the side the profile curves to; the others stand on the ground or line a hole in it.
import { hypot } from './math.js';

const { sin, cos, abs, min, max, atan2, sqrt, round, PI, sign } = Math;
const DEG = PI / 180, TAU = 2 * PI, clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const SHELL = 0.12; // metres thick

// ---- profiles ----
/** The parts one after the other: a number is a straight of that length, [R, turn] a bend of radius R by `turn`, > 0 upwards. Each part starts the way the last one ended. */
export function profile(u, y, angle, ...parts) {
  let s = 0;
  return parts.map((part) => {
    const tu = cos(angle), ty = sin(angle), s0 = s;
    if (part.length) {
      const [R, turn] = part, k = sign(turn), cu = u - k * R * ty, cy = y + k * R * tu, a0 = angle;
      angle += turn; s += R * abs(turn);
      u = cu + k * R * sin(angle); y = cy - k * R * cos(angle);
      return { R, k, cu, cy, a0, a1: angle, l: s - s0, s0 };
    }
    const p = { u0: u, y0: y, tu, ty, l: part, s0 };
    s += part; u += part * tu; y += part * ty;
    return p;
  });
}
const spot = { u: 0, y: 0, nu: 0, ny: 1 };
/** Where one is after s metres on a part, and the normal there. The result is used again by the next call. */
export function along(p, s) {
  if (p.R) {
    const a = p.a0 + p.k * s / p.R;
    spot.nu = -sin(a); spot.ny = cos(a);
    spot.u = p.cu - p.k * p.R * spot.nu; spot.y = p.cy - p.k * p.R * spot.ny;
  } else { spot.nu = -p.ty; spot.ny = p.tu; spot.u = p.u0 + p.tu * s; spot.y = p.y0 + p.ty * s; }
  return spot;
}
/** Height of a part that is no steeper than upright. */
const rise = (p, u) => (p.R ? p.cy - p.k * sqrt(max(0, p.R * p.R - (u - p.cu) ** 2)) : p.y0 + p.ty / p.tu * (u - p.u0));

// ---- pieces ----
const whole = (v) => (abs(v) < 1e-12 ? 0 : v); // a quarter turn is exact
/**
 * straight: `yaw` is the way along u, from (x, z); round: r and out: u = 0 is a circle of radius r about (x, z), u grows away from the middle (out 1) or towards it (-1), and yaw is the direction of the middle of the piece.
 * width: across, in metres; round pieces measure it on that circle. slope: a strip that drifts sideways, metres per metre of profile.
 */
function piece(name, x, z, yaw, width, prims, more) {
  const last = prims.at(-1), end = { ...along(last, last.l) }, first = { ...along(prims[0], 0) };
  return { name, x, z, yaw, sin: whole(sin(yaw)), cos: whole(cos(yaw)), width, prims, long: last.s0 + last.l, u0: first.u, u1: end.u, y0: first.y, y1: end.y, r: 0, out: 0, slope: 0, thin: 0, base: 0, ...more };
}

// ---- the bowl: a bean of two round ends, a straight side and a bulge between them ----
const BOWL = { x: 77, z: 50, R: 5, steep: 70 * DEG, round: 14, apart: 11, bulge: 12 };
const foot = BOWL.R * sin(BOWL.steep), deep = BOWL.R * (1 - cos(BOWL.steep));
const bulgeX = sqrt((BOWL.round + BOWL.bulge) ** 2 - BOWL.apart ** 2), turnAt = atan2(BOWL.apart, bulgeX); // the bulge touches both ends there
const wall = () => profile(0, -deep, 0, [BOWL.R, BOWL.steep]);
const round_ = (x, z, r, out, yaw, angle, name = 'bowl') => piece(name, x, z, yaw, angle * r, wall(), { r, out, base: -deep });
const bowl = () => {
  const { x, z, round: r, apart, bulge } = BOWL, inner = r - foot, lap = 1e-4; // the parts lap over a hair, so that no wheel finds a slit
  return [
    // each end goes from the straight side, which faces -x, round to where the bulge begins
    ...[1, -1].map((s) => round_(x, z + s * apart, inner, 1, s > 0 ? turnAt / 2 : PI - turnAt / 2, PI + turnAt + lap)),
    piece('bowl', x - inner, z, -PI / 2, 2 * apart + lap, wall(), { base: -deep }),
    round_(x + bulgeX, z, bulge + foot, -1, -PI / 2, 2 * turnAt + lap),
  ];
};

/** How far the ground is cut back round each hole: a bowl has a deck of concrete there, the void a kerb. */
export const DECK = { bowl: 1.2, void: 0.3 };

const LOOP_AT = { x: -80, z: -20 }, LOOP = { R: 5, lead: 13, up: 40 * DEG, width: 4, slope: 0.16 };
const CORK = { x: -52, z: 76, R: 5, lead: 44, width: 6 };
const BANK = { x: -77, z: 68, r: 9.5, run: 14 }; // half a circle with a straight run in and out

/** The void: two pits side by side, x0 to x1, with a plank of ground between them. Ramps hang out over the east edge; the far side lies at x0. */
export const VOID = { x0: 0, x1: 24, depth: 40, pits: [[-99, -84], [-114.5, -100.4]] };
const berm = () => profile(0, 0, 0, [5.5, 80 * DEG]);

export const PARK = [
  ...bowl(),
  piece('loop', LOOP_AT.x, LOOP_AT.z, 0, LOOP.width, profile(0, 0, 0, [LOOP.lead, LOOP.up], [LOOP.R, TAU - 2 * LOOP.up], [LOOP.lead, LOOP.up]), { thin: SHELL, slope: LOOP.slope }),
  piece('corkscrew', CORK.x, CORK.z, PI, CORK.width, profile(0, 0, 0, [CORK.R, TAU]), { thin: SHELL, slope: -CORK.lead / (TAU * CORK.R) }),
  piece('bank', BANK.x, BANK.z, 0, PI * BANK.r + 1e-4, berm(), { r: BANK.r, out: 1 }),
  ...[1, -1].map((s) => piece('bank', BANK.x + s * BANK.r, BANK.z - BANK.run / 2, s * PI / 2, BANK.run, berm())),
  piece('board', VOID.x1, -88, -PI / 2, 3, profile(0, 0, 0, 10, [8, 25 * DEG]), { thin: SHELL }),
  piece('board', VOID.x1, -95, -PI / 2, 5, profile(0, 0, 0, 2, [8, 32 * DEG]), { thin: SHELL }),
  piece('pipe', 80, -82, PI / 2, 28, profile(0, 0, 0, [4.2, TAU]), { thin: SHELL }),
];

/** Upright posts one can run into: [x, z, height]. They carry the loop. */
export const POSTS = [[-80.5, -9.2, 7], [-76.6, -9.2, 7], [-76.9, -20.6, 7], [-73.2, -20.6, 7]];
/** Where one rides in: [x, z, yaw, width of the lane, what is written on it]. */
export const LANES = [
  [LOOP_AT.x, LOOP_AT.z, 0, LOOP.width, 'LOOP'], [CORK.x, CORK.z, PI / 2 + atan2(TAU * CORK.R, CORK.lead), 4, 'TWIST'],
  [VOID.x1, -88, -PI / 2, 3, 'VOID'], [VOID.x1, -95, -PI / 2, 5, 'VOID'], [80, -68, PI, 3, 'PIPE'], [80, -96, 0, 3, ''],
];

/** Calls visit(x, z) for points all over a piece, 1.5 m apart or less, as seen from above. */
export function spread(p, visit) {
  for (const part of p.prims) for (let i = 0, n = Math.ceil(part.l); i <= n; i++) {
    const s = part.l * i / n, { u } = along(part, s), r = p.r + p.out * u, half = p.width / 2 * hypot(1, p.slope), m = Math.ceil(2 * half * (p.out ? max(r / p.r, 1) : 1) / 1.5);
    for (let k = 0; k <= m; k++) {
      const v = (2 * k / m - 1) * half, w = v + p.slope * (part.s0 + s), a = p.out && p.yaw + v / p.r;
      if (p.out) visit(p.x + r * sin(a), p.z + r * cos(a)); else visit(p.x + p.sin * u + p.cos * w, p.z + p.cos * u - p.sin * w);
    }
  }
}

// ---- holes in the ground ----
const edge = (x0, z0, x1, z1) => { const l = hypot(x1 - x0, z1 - z0), tx = (x1 - x0) / l, tz = (z1 - z0) / l; return { x: x0, z: z0, tx, tz, l, nx: tz, nz: -tx }; }; // the hole lies to the left of the way from the first point to the second
const bend = (x, z, r, out, yaw, half) => ({ x, z, r, out, yaw, half }); // out 1: the hole lies round the middle; -1: outside the circle
/** outline: straight and round edges; floor: how deep it is; cliff: its sides are upright walls. */
export const HOLES = [
  { name: 'bowl', floor: -deep, cliff: false, outline: (() => {
    const { x, z, round: r, apart, bulge } = BOWL, half = (PI + turnAt) / 2;
    return [bend(x, z + apart, r, 1, turnAt / 2, half), bend(x, z - apart, r, 1, PI - turnAt / 2, half), edge(x - r, z - apart, x - r, z + apart), bend(x + bulgeX, z, bulge, -1, -PI / 2, turnAt)];
  })() },
  ...VOID.pits.map(([z0, z1]) => ({ name: 'void', floor: -VOID.depth, cliff: true, outline: [[VOID.x0, z0], [VOID.x0, z1], [VOID.x1, z1], [VOID.x1, z0]].map(([x, z], i, all) => edge(x, z, ...all[(i + 1) % 4])) })),
];
for (const h of HOLES) { // the box round it
  const xs = h.outline.flatMap((e) => (e.r ? [e.x - e.r, e.x + e.r] : [e.x, e.x + e.tx * e.l])), zs = h.outline.flatMap((e) => (e.r ? [e.z - e.r, e.z + e.r] : [e.z, e.z + e.tz * e.l]));
  const bulging = h.outline.filter((e) => e.r && e.out < 0), some = h.outline.filter((e) => !(e.r && e.out < 0)); // a bulge lies between other edges
  const all = bulging.length ? [some.flatMap((e) => (e.r ? [e.x - e.r, e.x + e.r] : [e.x, e.x + e.tx * e.l])), some.flatMap((e) => (e.r ? [e.z - e.r, e.z + e.r] : [e.z, e.z + e.tz * e.l]))] : [xs, zs];
  Object.assign(h, { x0: min(...all[0]), x1: max(...all[0]), z0: min(...all[1]), z1: max(...all[1]) });
}
/**
 * The edge of a hole as a closed ring of points [x, z, and the way out of it], `grow` metres outside of it: always the same number of them, so that rings next to each other fit together.
 * Points on a round part lie `step` metres apart or less, and those on a straight one if it is a cliff.
 */
export function outline({ outline: edges, cliff }, grow = 0, step = 0.85) {
  const ring = [], straight = (e, before) => { // without its last point
    for (let k = 0, n = Math.ceil(e.l / step); k < n; k++) {
      const turn = before && !k ? before : { nx: 0, nz: 0 }, nx = -e.nx - turn.nx, nz = -e.nz - turn.nz; // a corner moves both ways
      ring.push([e.x + e.tx * e.l * k / n + nx * grow, e.z + e.tz * e.l * k / n + nz * grow, nx, nz]);
    }
  };
  if (cliff) edges.forEach((e, i) => straight(e, edges.at(i - 1)));
  else { // the bowl: round one end, back along the bulge, round the other, and along its straight side
    for (const e of [edges[0], edges[3], edges[1]]) for (let k = +(e !== edges[0]), n = Math.ceil(2 * e.half * e.r / step); k <= n; k++) { // where two parts meet there is one point
      const a = e.yaw + e.half * (2 * k / n - 1) * e.out, nx = e.out * sin(a), nz = e.out * cos(a), r = e.r + e.out * grow;
      ring.push([e.x + sin(a) * r, e.z + cos(a) * r, nx, nz]);
    }
    ring.pop(); straight(edges[2]);
  }
  return ring;
}
const rim = { d: -Infinity, x: 0, z: 0 };
/** Metres from (x, z) to the edge of a hole, > 0 inside, and the way inwards. -Infinity: well outside. The result is used again by the next call. */
export function inside(h, x, z) {
  rim.d = -Infinity;
  let best = Infinity;
  for (const e of h.outline) {
    const dx = x - e.x, dz = z - e.z;
    let d, ix, iz;
    if (e.r) {
      const far = hypot(dx, dz) || 1e-9;
      if (e.half < PI && abs(round((atan2(dx, dz) - e.yaw) / TAU) * TAU - (atan2(dx, dz) - e.yaw)) > e.half + 1e-6) continue;
      d = e.out * (e.r - far); ix = -e.out * dx / far; iz = -e.out * dz / far;
    } else {
      const t = dx * e.tx + dz * e.tz;
      if (t < -1e-6 || t > e.l + 1e-6) continue;
      d = dx * e.nx + dz * e.nz; ix = e.nx; iz = e.nz;
    }
    if (abs(d) < best) { best = abs(d); rim.d = d; rim.x = ix; rim.z = iz; }
  }
  return rim;
}

// ---- queries ----
let U = 0, V = 0, SX = 0, SZ = 1; // of `place`: where a point is in the space of a piece, and the world's x and z of the way along its u. Across, v grows along (SZ, -SX).
function place(p, x, z) {
  const dx = x - p.x, dz = z - p.z;
  if (!p.out) { SX = p.sin; SZ = p.cos; U = dx * SX + dz * SZ; V = dx * SZ - dz * SX; return; }
  const far = hypot(dx, dz);
  if (far < 1e-6) { SX = p.sin; SZ = p.cos; } else { SX = p.out * dx / far; SZ = p.out * dz / far; }
  U = p.out * (far - p.r);
  const turn = atan2(dx, dz) - p.yaw;
  V = p.out * (turn - TAU * round(turn / TAU)) * p.r;
}

const near = { d: 0, s: 0, nu: 0, ny: 1, past: 0 };
/** The nearest point of one part to (U, y): signed distance, where on the profile, the normal, and by how much the point lies past an end (< 0: before the start). */
function nearest(q, y) {
  if (q.R) {
    const du = U - q.cu, dy = y - q.cy, far = hypot(du, dy) || 1e-9, mid = (q.a0 + q.a1) / 2, half = abs(q.a1 - q.a0) / 2;
    let a = atan2(q.k * du, -q.k * dy);
    a += TAU * round((mid - a) / TAU);
    const over = abs(a - mid) - half;
    if (over > 0) {
      near.past = (a - mid) * q.k > 0 ? over * q.R : -over * q.R;
      a = mid + sign(a - mid) * half;
    } else near.past = 0;
    near.nu = -sin(a); near.ny = cos(a);
    near.d = near.past ? (du + q.k * q.R * near.nu) * near.nu + (dy + q.k * q.R * near.ny) * near.ny : q.k * (q.R - far);
    near.s = q.s0 + (a - q.a0) * q.k * q.R;
  } else {
    const du = U - q.u0, dy = y - q.y0, t = du * q.tu + dy * q.ty;
    near.past = t < 0 ? t : t > q.l ? t - q.l : 0;
    near.nu = -q.ty; near.ny = q.tu;
    near.d = du * near.nu + dy * near.ny;
    near.s = q.s0 + clamp(t, 0, q.l);
  }
}
/** Height of a solid piece above the ground at U, -Infinity beside it. */
function top(p) {
  if (abs(V) > p.width / 2 || U < p.u0 || U > p.u1) return -Infinity;
  for (const q of p.prims) if (U <= (q.R ? q.cu + q.k * q.R * sin(q.a1) : q.u0 + q.tu * q.l)) return rise(q, U);
  return p.y1;
}

/** Goes on where `contact` of world.js ends: out holds the nearest surface so far, `best` metres away. Adds out.on, the piece. */
export function parkContact({ holes, pieces }, x, y, z, out, best) {
  for (const h of holes) {
    if (x < h.x0 || x > h.x1 || z < h.z0 || z > h.z1) continue;
    const { d, x: ix, z: iz } = inside(h, x, z);
    if (d <= 0) continue;
    out.d = y - h.floor; out.x = 0; out.y = 1; out.z = 0; best = abs(out.d); // the ground is gone; what is left of it is its edge
    const gap = hypot(d, y);
    if (y > 0.05 * gap && gap < best) { best = out.d = gap; out.x = ix * d / gap; out.y = y / gap; out.z = iz * d / gap; }
  }
  for (const p of pieces) {
    place(p, x, z);
    if (!p.thin && top(p) > 0) best = Infinity; // the flat ground is buried here
    for (const q of p.prims) {
      nearest(q, y);
      let { d, nu, ny } = near, gap = abs(d);
      if (abs(V - p.slope * near.s) > p.width / 2 * (p.slope ? sqrt(1 + p.slope * p.slope) : 1)) continue;
      if (p.thin && d < -p.thin) continue;
      if (near.past) { // past an end: push away from the edge itself
        if (d < 0) continue;
        gap = hypot(d, near.past);
        const e = along(q, near.past > 0 ? q.l : 0), eu = (U - e.u) / gap, ey = (y - e.y) / gap;
        if (eu * nu + ey * ny < 0.05) continue;
        d = gap; nu = eu; ny = ey;
      }
      if (d < 0 && p.thin) gap = -1; // within the shell nothing else counts
      if (gap >= best) continue;
      best = gap;
      out.d = d; out.x = nu * SX; out.y = ny; out.z = nu * SZ; out.on = p;
    }
  }
  return out;
}

/** Top of what stands at (x, z), or the floor of the hole there; h: what world.js found. Shells overhead do not count. */
export function parkHeight({ holes, pieces }, x, z, h) {
  for (const hole of holes) if (inside(hole, x, z).d > 0) h = hole.floor;
  for (const p of pieces) if (!p.thin) { place(p, x, z); h = max(h, top(p)); }
  return h;
}

/** The outsides of shells, the sides of solid pieces and the cliffs against a sphere: calls hit(nx, ny, nz, depth) for each overlap. */
export function parkWalls({ holes, pieces }, x, y, z, r, hit) {
  if (y < 0) for (const h of holes) if (h.cliff) { const { d, x: ix, z: iz } = inside(h, x, z); if (d > 0 && d < r) hit(ix, 0, iz, r - d); }
  for (const p of pieces) {
    place(p, x, z);
    if (p.thin) {
      const wide = p.slope ? sqrt(1 + p.slope * p.slope) : 1;
      for (const q of p.prims) {
        nearest(q, y);
        if (abs(near.past) > r || near.d > r || near.d < -p.thin - r) continue;
        const beside = (V - p.slope * near.s) / wide, over = max(0, abs(beside) - p.width / 2);
        if (near.d > (over ? r - 0.1 : 0)) continue; // on the side one rides on, the tyres deal with it; they roll over a low step
        const out = near.d - clamp(near.d, -p.thin, 0), l = Math.hypot(out, over);
        if (l >= r) continue;
        const nu = near.nu, ny = near.ny;
        if (l < 1e-6) { hit(-nu * SX, -ny, -nu * SZ, r); continue; }
        const kn = out / l, kv = sign(beside) * over / l;
        hit((kn * nu * SX + kv * SZ), kn * ny, (kn * nu * SZ - kv * SX), r - l);
      }
      continue;
    }
    if (p.base < 0 && !p.front) continue; // the wall of a bowl has nothing behind it
    const half = p.width / 2, sx = SX, sz = SZ, v = V, u = U;
    if (u < p.u0 - (p.front ? r : 0) || u > p.u1 + r || abs(v) > half + r) continue;
    U = clamp(u, p.u0, p.u1); V = 0;
    if (top(p) < y + 0.1 || y < p.base) continue;
    const side = half + r - abs(v), back = p.u1 + r - u, front = p.front ? u - p.u0 + r : Infinity;
    if (side <= back && side <= front) hit(sign(v) * sz, 0, -sign(v) * sx, side);
    else if (back < front) hit(sx, 0, sz, back); else hit(-sx, 0, -sz, front);
  }
}
