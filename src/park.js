// The stunt park: bowl, pool, banked wall, high wall, loop, corkscrew, full pipe and the void, as data plus exact contact queries like those of world.js.
// No DOM, no rendering. Every piece is a side profile (u forward, y up) of straight and curved parts, pulled sideways along a line or round a circle.
// `thin` pieces are shells, ridden on the side the profile curves to; the others stand on the ground or line a hole in it.
import { clamp, hypot } from './math.js';

const { sin, cos, abs, min, max, atan2, sqrt, round, PI, sign } = Math;
const DEG = PI / 180, TAU = 2 * PI;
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
export const whole = (v) => (abs(v) < 1e-12 ? 0 : v); // a quarter turn is exact
/**
 * straight: `yaw` is the way along u, from (x, z); round: r and out: u = 0 is a circle of radius r about (x, z), u grows away from the middle (out 1) or towards it (-1), and yaw is the direction of the middle of the piece.
 * width: across, in metres; round pieces measure it on that circle. slope: a strip that drifts sideways, metres per metre of profile.
 */
function piece(name, x, z, yaw, width, prims, more) {
  const last = prims.at(-1), end = { ...along(last, last.l) }, first = { ...along(prims[0], 0) };
  return { name, x, z, yaw, sin: whole(sin(yaw)), cos: whole(cos(yaw)), width, prims, long: last.s0 + last.l, u0: first.u, u1: end.u, y0: first.y, y1: end.y, r: 0, out: 0, slope: 0, thin: 0, ...more };
}

// ---- the bowl: a bean of two round ends, a straight side and a bulge between them ----
const BOWL = { x: 77, z: 50, R: 5, steep: 70 * DEG, round: 14, apart: 11, bulge: 12 };
const foot = BOWL.R * sin(BOWL.steep), deep = BOWL.R * (1 - cos(BOWL.steep));
const bulgeX = sqrt((BOWL.round + BOWL.bulge) ** 2 - BOWL.apart ** 2), turnAt = atan2(BOWL.apart, bulgeX); // the bulge touches both ends there
const wall = () => profile(0, -deep, 0, [BOWL.R, BOWL.steep]);
const round_ = (x, z, r, out, yaw, angle, name = 'bowl') => piece(name, x, z, yaw, angle * r, wall(), { r, out });
const bowl = () => {
  const { x, z, round: r, apart, bulge } = BOWL, inner = r - foot, lap = 1e-4; // the parts lap over a hair, so that no wheel finds a slit
  return [
    // each end goes from the straight side, which faces -x, round to where the bulge begins
    ...[1, -1].map((s) => round_(x, z + s * apart, inner, 1, s > 0 ? turnAt / 2 : PI - turnAt / 2, PI + turnAt + lap)),
    piece('bowl', x - inner, z, -PI / 2, 2 * apart + lap, wall()),
    round_(x + bulgeX, z, bulge + foot, -1, -PI / 2, 2 * turnAt + lap),
  ];
};

/** How far the ground is cut back round each hole: a bowl has a deck of concrete there, the void a kerb. */
export const DECK = { bowl: 1.2, pool: 1.2, void: 0.3 };

/**
 * The skate pool, shaped like a keyhole: a deep round end, and a shallow one with two corners that the floor slopes up to.
 * Its wall is one bend all round, of radius R from the floor up to the edge; so the deeper the floor, the steeper the edge.
 */
export const POOL = { R: 6, x0: -136, x1: -118, deep: 5, shallow: 2.4, on: { name: 'pool' } };
const floor = { depth: 0, slope: 0 };
/** How deep the floor of the pool lies at x, and how fast that grows with x. The result is used again by the next call. */
export function poolFloor(x) {
  const { x0, x1, deep, shallow } = POOL, t = clamp((x - x0) / (x1 - x0), 0, 1);
  floor.depth = deep + (shallow - deep) * t * t * (3 - 2 * t); floor.slope = (shallow - deep) * 6 * t * (1 - t) / (x1 - x0);
  return floor;
}
/** How far from the edge the wall reaches the floor. */
export const poolFoot = (depth) => sqrt(POOL.R ** 2 - (POOL.R - depth) ** 2);

const LOOP_AT = { x: -80, z: -20 }, LOOP = { R: 5, lead: 13, up: 40 * DEG, width: 4, slope: 0.16 };
const CORK = { x: -52, z: 76, R: 5, lead: 44, width: 6 };
const BANK = { x: -77, z: 68, r: 9.5, run: 14 }; // half a circle with a straight run in and out

/** The void: two pits side by side, x0 to x1, with a plank of ground between them. Ramps hang out over the east edge; the far side lies at x0. */
export const VOID = { x0: 0, x1: 24, depth: 40, pits: [[-99, -84], [-114.5, -100.4]] };
/** The high wall: a ramp that bends up into it. A hair less than upright, so that a bike without gas rolls back down on both wheels; its top is flat. Its back is to the containers, so that whoever rides off one of its ends has open ground. */
const WALL = { x: 78, z: 120, yaw: PI / 2, width: 22 };
const berm = () => profile(0, 0, 0, [5.5, 80 * DEG]);

export const PARK = [
  ...bowl(),
  piece('loop', LOOP_AT.x, LOOP_AT.z, 0, LOOP.width, profile(0, 0, 0, [LOOP.lead, LOOP.up], [LOOP.R, TAU - 2 * LOOP.up], [LOOP.lead, LOOP.up]), { thin: SHELL, slope: LOOP.slope }),
  piece('corkscrew', CORK.x, CORK.z, PI, CORK.width, profile(0, 0, 0, [CORK.R, TAU]), { thin: SHELL, slope: -CORK.lead / (TAU * CORK.R) }),
  piece('bank', BANK.x, BANK.z, 0, PI * BANK.r + 1e-4, berm(), { r: BANK.r, out: 1 }),
  ...[1, -1].map((s) => piece('bank', BANK.x + s * BANK.r, BANK.z - BANK.run / 2, s * PI / 2, BANK.run, berm())),
  piece('board', VOID.x1, -88, -PI / 2, 3, profile(0, 0, 0, 10, [8, 25 * DEG]), { thin: SHELL }),
  piece('board', VOID.x1, -95, -PI / 2, 5, profile(0, 0, 0, 2, [8, 32 * DEG]), { thin: SHELL }),
  piece('wall', WALL.x, WALL.z, WALL.yaw, WALL.width, profile(0, 0, 0, [6, 84 * DEG], 5.6, [0.05, -84 * DEG], 0.5)),
  piece('pipe', 80, -82, PI / 2, 28, profile(0, 0, 0, [4.2, TAU]), { thin: SHELL }),
];

/** Upright posts one can run into: [x, z, height]. They carry the loop. */
export const POSTS = [[-80.5, -9.2, 7], [-76.6, -9.2, 7], [-76.9, -20.6, 7], [-73.2, -20.6, 7]];
/** The concrete that carries the corkscrew and the pipe: [x, z, half its size along x and along z, height]. Of the pipe's only what stands beside it, so that nothing reaches inside. */
export const FEET = [
  ...[7, 14.5, 22, 29.5, 37].flatMap((k) => [1, -1].map((s) => [CORK.x + k, CORK.z + s * 2.07, 0.35, 0.45, 0.25])),
  ...[3.7, 10.6, 17.5, 24.4].flatMap((k) => [1, -1].map((s) => [80 + s * 3.2, -68 - k, 0.3, 0.45, 0.98])),
];
/** Where one rides in: [x, z, yaw, width of the lane, what is written on it]. */
export const LANES = [
  [LOOP_AT.x, LOOP_AT.z, 0, LOOP.width, 'LOOP'], [CORK.x, CORK.z, PI / 2 + atan2(TAU * CORK.R, CORK.lead), 4, 'TWIST'],
  [VOID.x1, -88, -PI / 2, 3, 'VOID'], [VOID.x1, -95, -PI / 2, 5, 'VOID'], [80, -68, PI, 3, 'PIPE'], [80, -96, 0, 3, ''], [-26, -72.5, 0, 4.4, 'LOGS'], [-110.5, 54, -PI / 2, 5, 'POOL'], [-34, -143, PI / 2, 6, 'BIG AIR'], [-62, -64, PI / 2, 8, 'VERT'], [WALL.x, WALL.z, WALL.yaw, 10, 'WALL'],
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
const bend = (x, z, r, out, yaw, half, wide = r) => ({ x, z, r, out, yaw, half, wide }); // out 1: the hole lies round the middle; -1: outside the circle. wide: as many points as on a circle of this radius, for a wall that spreads out below
/** outline: straight and round edges, one after the other; floor: how deep it is; cliff: its sides are upright walls. */
export const HOLES = [
  { name: 'bowl', floor: -deep, cliff: false, outline: (() => {
    const { x, z, round: r, apart, bulge } = BOWL, half = (PI + turnAt) / 2;
    return [bend(x, z + apart, r, 1, turnAt / 2, half), bend(x + bulgeX, z, bulge, -1, -PI / 2, turnAt), bend(x, z - apart, r, 1, PI - turnAt / 2, half), edge(x - r, z - apart, x - r, z + apart)];
  })() },
  { name: 'pool', floor: -POOL.deep, cliff: false, outline: (() => { // a circle of 12 m, a neck 15 m wide with a hip of 5 m on either side where the two meet, and corners of 6 m
    const x = -137, z = 54, r = 12, half = 7.5, hip = 5, end = -112, corner = 6, hx = x + sqrt((r + hip) ** 2 - (half + hip) ** 2), turn = atan2(hx - x, half + hip);
    return [
      bend(x, z, r, 1, -PI / 2, PI / 2 + turn), bend(hx, z + half + hip, hip, -1, PI + turn / 2, turn / 2, 9), edge(hx, z + half, end - corner, z + half),
      bend(end - corner, z + half - corner, corner, 1, PI / 4, PI / 4), edge(end, z + half - corner, end, z - half + corner), bend(end - corner, z - half + corner, corner, 1, PI * 3 / 4, PI / 4),
      edge(end - corner, z - half, hx, z - half), bend(hx, z - half - hip, hip, -1, -turn / 2, turn / 2, 9),
    ];
  })() },
  ...VOID.pits.map(([z0, z1]) => ({ name: 'void', floor: -VOID.depth, cliff: true, outline: [[VOID.x0, z0], [VOID.x0, z1], [VOID.x1, z1], [VOID.x1, z0]].map(([x, z], i, all) => edge(x, z, ...all[(i + 1) % 4])) })),
];
for (const h of HOLES) { // the box round it
  const edges = h.outline.filter((e) => !(e.out < 0)); // a bulge lies between the others
  const xs = edges.flatMap((e) => (e.r ? [e.x - e.r, e.x + e.r] : [e.x, e.x + e.tx * e.l])), zs = edges.flatMap((e) => (e.r ? [e.z - e.r, e.z + e.r] : [e.z, e.z + e.tz * e.l]));
  Object.assign(h, { x0: min(...xs), x1: max(...xs), z0: min(...zs), z1: max(...zs) });
}
/**
 * The edge of a hole as a closed ring of points [x, z, and the way out of it], `grow` metres outside of it: always the same number of them, so that rings next to each other fit together.
 * Points on a round part lie `step` metres apart or less, and those on a straight one if it is a cliff.
 */
export function outline({ outline: edges, cliff }, grow = 0, step = 0.85) {
  const ring = []; // of each part all points but the last, which is the first of the next
  edges.forEach((e, i) => {
    if (e.r) for (let k = 0, n = Math.ceil(2 * e.half * e.wide / step); k < n; k++) {
      const a = e.yaw + e.half * (2 * k / n - 1) * e.out, nx = e.out * sin(a), nz = e.out * cos(a), r = e.r + e.out * grow;
      ring.push([e.x + sin(a) * r, e.z + cos(a) * r, nx, nz]);
    }
    else for (let k = 0, n = Math.ceil(e.l / step); k < n; k++) {
      const turn = cliff && !k ? edges.at(i - 1) : { nx: 0, nz: 0 }, nx = -e.nx - turn.nx, nz = -e.nz - turn.nz; // a corner moves both ways
      ring.push([e.x + e.tx * e.l * k / n + nx * grow, e.z + e.tz * e.l * k / n + nz * grow, nx, nz]);
    }
  });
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
      if (abs(round((atan2(dx, dz) - e.yaw) / TAU) * TAU - (atan2(dx, dz) - e.yaw)) > e.half + 1e-6) continue;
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

/** The nearest place on the wall or the floor of the pool to a point d metres inside its edge; (ix, iz): the way inwards. */
function basin(x, y, d, ix, iz, out) {
  const { R } = POOL, { depth, slope } = poolFloor(x), rise = R - depth, foot = poolFoot(depth), a = foot - d, b = rise - y;
  if (a > 0) {
    if (a * rise > b * foot) { // beyond the end of the bend: the edge itself, which is no piece of the park, as at the bowl: a wheel that rolls over it must not take the bike round with it
      const gap = hypot(d, y) || 1e-9;
      out.d = gap; out.x = ix * d / gap; out.y = y / gap; out.z = iz * d / gap;
      return;
    }
    const far = hypot(a, b) || 1e-9, across = a / far, up = b / far, tilt = slope * (up - across * rise / foot); // the bend moves with the floor
    out.x = across * ix + tilt; out.y = up; out.z = across * iz;
    const long = hypot(hypot(out.x, up), out.z);
    out.d = (R - far) / long; out.x /= long; out.y /= long; out.z /= long;
  } else { const l = hypot(1, slope); out.d = (y + depth) / l; out.x = slope / l; out.y = 1 / l; out.z = 0; }
  out.on = POOL.on; out.fx = out.x; out.fy = out.y; out.fz = out.z;
}

/** Goes on where `contact` of world.js ends: out holds the nearest surface so far, `best` metres away. Adds out.on, the piece, and with it fx, fy, fz: which way its face looks there, on its edge too, where the normal turns round the edge. */
export function parkContact({ holes, pieces }, x, y, z, out, best) {
  for (const h of holes) {
    if (x < h.x0 || x > h.x1 || z < h.z0 || z > h.z1) continue;
    const { d, x: ix, z: iz } = inside(h, x, z);
    if (d <= 0) continue;
    if (h.name === 'pool') { basin(x, y, d, ix, iz, out); return out; }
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
      if (d < 0 && (p.thin ? d < -p.thin : y > 0 && U > p.u1)) continue; // on the far side of a shell, or behind the back wall, there is air
      if (near.past) { // past an end: push away from the edge itself
        if (d < 0) continue;
        const e = along(q, near.past > 0 ? q.l : 0);
        gap = hypot(U - e.u, y - e.y);
        const eu = (U - e.u) / gap, ey = (y - e.y) / gap;
        if (eu * nu + ey * ny < 0.05) continue;
        d = gap; nu = eu; ny = ey;
      }
      if (d < 0 && p.thin) gap = -1; // within the shell nothing else counts
      if (gap >= best) continue;
      best = gap;
      out.d = d; out.x = nu * SX; out.y = ny; out.z = nu * SZ; out.on = p; out.fx = near.nu * SX; out.fy = near.ny; out.fz = near.nu * SZ;
    }
  }
  return out;
}

/** Top of what stands at (x, z), or the floor of the hole there; h: what world.js found. Shells overhead do not count. */
export function parkHeight({ holes, pieces }, x, z, h) {
  for (const hole of holes) {
    const { d } = inside(hole, x, z);
    if (d <= 0) continue;
    h = hole.floor;
    if (hole.name === 'pool') { const { depth } = poolFloor(x); h = POOL.R - depth - sqrt(POOL.R ** 2 - max(0, poolFoot(depth) - d) ** 2); }
  }
  for (const p of pieces) if (!p.thin) { place(p, x, z); h = max(h, top(p)); }
  return h;
}

/** No body gets further than this into the ground from above, m; what lies deeper came through an upright face, and `parkWalls` pushes it back out. */
export const DEEPEST = 0.4;

/** The outsides of shells, the sides of solid pieces and the cliffs against a sphere: calls hit(nx, ny, nz, depth) for each overlap. */
export function parkWalls({ holes, pieces }, x, y, z, r, hit) {
  if (y < 0) for (const h of holes) if (h.cliff) { const { d, x: ix, z: iz } = inside(h, x, z); if (d > (y < -DEEPEST ? -1 : 0) && d < r) hit(ix, 0, iz, r - d); } // what is deep behind the cliff came through it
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
    const half = p.width / 2, sx = SX, sz = SZ, v = V, u = U;
    if (u < p.u0 || u > p.u1 + r || abs(v) > half + r) continue;
    U = clamp(u, p.u0, p.u1); V = 0;
    if (top(p) < y + 0.1 || y < 0) continue; // the wall of the bowl has only earth behind it
    const side = half + r - abs(v), back = p.u1 + r - u;
    if (min(side, back) > r + 0.3) continue; // so deep inside it came through the surface
    if (side <= back) hit(sign(v) * sz, 0, -sign(v) * sx, side); else hit(sx, 0, sz, back);
  }
}
