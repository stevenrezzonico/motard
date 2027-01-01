// The shapes a map is built of, as pure geometry: side profiles, the ramps and the pieces of the stunt park pulled from them, and the holes in the ground. Nothing here knows a map: map.js puts them in their places.
// A profile (u forward, y up) is pulled sideways along a line or round a circle. `thin` pieces are shells, ridden on the side the profile curves to; the others stand on the ground or line a hole in it.
import { clamp, hypot } from './math.js';

const { sin, cos, abs, min, max, atan2, ceil, sqrt, round, PI, sign } = Math;
const DEG = PI / 180, TAU = 2 * PI;
const SHELL = 0.12; // metres thick
export const whole = (v) => (abs(v) < 1e-12 ? 0 : v); // a quarter turn is exact
/** Places in the space of something at (x, z) that looks along yaw: `ahead` metres before it and `left` metres to its left, which is +x at yaw 0. */
export const frame = ({ x, z, yaw }) => { const s = whole(sin(yaw)), c = whole(cos(yaw)); return (ahead, left) => [x + s * ahead + c * left, z + c * ahead - s * left]; };

// ---- profiles ----
/** Where a straight part of a shape goes, from height y on: { straight: metres on the way the last part ended }, { flat: metres level }, { down: metres in which it comes down to the ground } or { to: [metres forward, height] }. */
const goal = ({ straight, flat, down, to }, y, tu, ty) => to ?? (flat ? [flat, y] : down ? [down, 0] : [straight * tu, y + straight * ty]);
/** The parts of a shape one after the other: straight ones as above, and { bend: radius, angle: degrees, > 0 upwards }, which starts the way the last one ended. */
export function profile(shape, y = 0) {
  let s = 0, u = 0, angle = 0;
  return shape.map((part) => {
    const tu = cos(angle), ty = sin(angle), s0 = s;
    if (part.bend) {
      const R = part.bend, turn = part.angle * DEG, k = sign(turn), cu = u - k * R * ty, cy = y + k * R * tu, a0 = angle;
      angle += turn; s += R * abs(turn);
      u = cu + k * R * sin(angle); y = cy - k * R * cos(angle);
      return { R, k, cu, cy, a0, a1: angle, l: s - s0, s0 };
    }
    const p = { u0: u, y0: y, tu, ty, l: part.straight, s0 };
    if (!p.l) { const [du, end] = goal(part, y); p.l = hypot(du, end - y); p.tu = du / p.l; p.ty = (end - y) / p.l; angle = atan2(p.ty, p.tu); }
    s += p.l; u += p.l * p.tu; y += p.l * p.ty;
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

// ---- ramps: solid, ridden from their foot, and bent there only ----
const seg = (u0, y0, u1, y1) => { const l = hypot(u1 - u0, y1 - y0); return { u0, y0, u1, y1, l, tu: (u1 - u0) / l, ty: (y1 - y0) / l }; };
/** Concave face that starts flat at (0, 0) and curves up to `angle`. */
const arc = (R, angle) => ({ R, angle, u0: 0, y0: 0, u1: R * sin(angle), y1: R * (1 - cos(angle)) });
/** `yaw` is the way up the ramp. */
export function ramp({ shape, ...rest }) {
  const prims = [];
  for (const part of shape) {
    if (part.bend) { prims.push(arc(part.bend, part.angle * DEG)); continue; }
    const { u1 = 0, y1 = 0, R, angle, tu = 1, ty = 0 } = prims.at(-1) ?? {}, [u, y] = goal(part, y1, R ? cos(angle) : tu, R ? sin(angle) : ty);
    prims.push(seg(u1, y1, u1 + u, y));
  }
  return { ...rest, sin: whole(sin(rest.yaw)), cos: whole(cos(rest.yaw)), prims, length: prims.at(-1).u1 };
}

// ---- pieces ----
/**
 * straight: `yaw` is the way along u, from (x, z); round: r and out: u = 0 is a circle of radius r about (x, z), u grows away from the middle (out 1) or towards it (-1), and yaw is the direction of the middle of the piece.
 * width: across, in metres; round pieces measure it on that circle. slope: a strip that drifts sideways, metres per metre of profile.
 */
function piece(name, x, z, yaw, width, prims, more) {
  const last = prims.at(-1), end = { ...along(last, last.l) }, first = { ...along(prims[0], 0) };
  return { name, x, z, yaw, sin: whole(sin(yaw)), cos: whole(cos(yaw)), width, prims, long: last.s0 + last.l, u0: first.u, u1: end.u, y0: first.y, y1: end.y, r: 0, out: 0, slope: 0, thin: 0, ...more };
}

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
/** outline: straight and round edges, one after the other; floor: how deep it is; cliff: its sides are upright walls. more: how the deck and the floor of a bowl or a pool lie; spine: from where to where along its yaw the middle of its floor runs; on: what a wheel on the wall of a pool is on. */
function hole(name, { x, z, yaw }, floor, outline, more) {
  const edges = outline.filter((e) => !(e.out < 0)); // a bulge lies between the others
  const xs = edges.flatMap((e) => (e.r ? [e.x - e.r, e.x + e.r] : [e.x, e.x + e.tx * e.l])), zs = edges.flatMap((e) => (e.r ? [e.z - e.r, e.z + e.r] : [e.z, e.z + e.tz * e.l]));
  return { name, x, z, sin: whole(sin(yaw)), cos: whole(cos(yaw)), floor, cliff: name === 'void', outline, x0: min(...xs), x1: max(...xs), z0: min(...zs), z1: max(...zs), ...more }; // and the box round it
}
/** How far the ground is cut back round each hole: a bowl has a deck of concrete there, the void a kerb. */
export const DECK = { bowl: 1.2, pool: 1.2, void: 0.3 };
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

// ---- what a map may ask for: each gives its pieces, its hole, the posts [x, z, height] and the blocks of concrete [x, z, half its size along x and along z, height, how far it is turned] that carry it ----
const BOWL = { R: 5, steep: 70, bulge: 12 }, foot = BOWL.R * sin(BOWL.steep * DEG), deep = BOWL.R * (1 - cos(BOWL.steep * DEG));
/** How far the middle of the bulge of a bowl lies from that of the bowl: it touches both round ends. NaN: it cannot. */
const bulgeAt = (r, apart) => sqrt((r + BOWL.bulge) ** 2 - apart ** 2);
/** Metres of level floor between the bulge of a bowl and the line through the middles of its ends. */
export const waist = ({ radius, length }) => bulgeAt(radius, length / 2) - BOWL.bulge - foot;
/** A bean of two round ends, a straight side, which lies to the right (-x at yaw 0), and a bulge between them. */
function bowl(o) {
  const { yaw, radius: r, length } = o, at = frame(o), apart = length / 2, aside = bulgeAt(r, apart), turn = atan2(apart, aside), half = (PI + turn) / 2, inner = r - foot, lap = 1e-4; // the parts lap over a hair, so that no wheel finds a slit
  const wall = profile([{ bend: BOWL.R, angle: BOWL.steep }], -deep), round_ = ([x, z], r, out, yaw, angle) => piece('bowl', x, z, yaw, angle * r, wall, { r, out });
  const pieces = [ // each end goes from the straight side round to where the bulge begins
    round_(at(apart, 0), inner, 1, yaw + turn / 2, PI + turn + lap), round_(at(-apart, 0), inner, 1, yaw + PI - turn / 2, PI + turn + lap),
    piece('bowl', ...at(0, -inner), yaw - PI / 2, 2 * apart + lap, wall),
    round_(at(0, aside), BOWL.bulge + foot, -1, yaw - PI / 2, 2 * turn + lap),
  ];
  return { pieces, hole: hole('bowl', o, -deep, [bend(...at(apart, 0), r, 1, yaw + turn / 2, half), bend(...at(0, aside), BOWL.bulge, -1, yaw - PI / 2, turn), bend(...at(-apart, 0), r, 1, yaw + PI - turn / 2, half), edge(...at(-apart, -r), ...at(apart, -r))], { wall: pieces[0], spine: [-apart, apart] }) };
}

/**
 * The skate pool, shaped like a keyhole: a deep round end, and ahead of it a shallow one with two corners that the floor slopes up to.
 * Its wall is one bend all round, of this radius from the floor up to the edge; so the deeper the floor, the steeper the edge.
 */
export const POOL_R = 6;
const KEY = { r: 12, half: 7.5, hip: 5, end: 25, corner: 6, from: 1, to: 19 }; // a circle, a neck 15 m wide with a hip on either side where the two meet, and corners; the floor rises between `from` and `to`
function pool(o) {
  const { x, z, yaw } = o, { r, half, hip, end, corner, from, to } = KEY, at = frame(o), hx = sqrt((r + hip) ** 2 - (half + hip) ** 2), turn = atan2(hx, half + hip), [fx, fz] = at(from, 0);
  return { hole: hole('pool', o, -o.deep, [
    bend(x, z, r, 1, yaw - PI, PI / 2 + turn), bend(...at(hx, -half - hip), hip, -1, yaw + PI / 2 + turn / 2, turn / 2, 9), edge(...at(hx, -half), ...at(end - corner, -half)),
    bend(...at(end - corner, corner - half), corner, 1, yaw - PI / 4, PI / 4), edge(...at(end, corner - half), ...at(end, half - corner)), bend(...at(end - corner, half - corner), corner, 1, yaw + PI / 4, PI / 4),
    edge(...at(end - corner, half), ...at(hx, half)), bend(...at(hx, half + hip), hip, -1, yaw - PI / 2 - turn / 2, turn / 2, 9),
  ], { deep: o.deep, shallow: o.shallow, fx, fz, spine: [0, to], on: { name: 'pool' } }) };
}
const floor = { depth: 0, slope: 0 };
/** How deep the floor of a pool lies at (x, z), and how fast that grows along its yaw. The result is used again by the next call. */
export function poolFloor({ fx, fz, sin: s, cos: c, deep, shallow }, x, z) {
  const long = KEY.to - KEY.from, t = clamp(((x - fx) * s + (z - fz) * c) / long, 0, 1);
  floor.depth = deep + (shallow - deep) * t * t * (3 - 2 * t); floor.slope = (shallow - deep) * 6 * t * (1 - t) / long;
  return floor;
}
/** How far from the edge the wall reaches the floor. */
export const poolFoot = (depth) => sqrt(POOL_R ** 2 - (POOL_R - depth) ** 2);

/** A pit with upright sides, `size` metres across its yaw and along it. */
function pit(o) {
  const at = frame(o), [w, l] = o.size.map((v) => v / 2);
  return { hole: hole('void', o, -o.depth, [at(-l, -w), at(l, -w), at(l, w), at(-l, w)].map((p, i, all) => edge(...p, ...all[(i + 1) % 4]))) };
}

const LEAD = 2.6, UP = 40, about = (v, n) => round(v * n) / n;
/** A loop that drifts to the left, so that one leaves it beside the way in. Four posts carry it, clear of both: [ahead, to the left, height]. */
function loop(o) {
  const { x, z, yaw, width, radius: R, color } = o, lead = { bend: LEAD * R, angle: UP }, prims = profile([lead, { bend: R, angle: 360 - 2 * UP }, lead]), [first, ring, last] = prims, long = last.s0 + last.l;
  const slope = about(1.7 * width / long, 100), half = width / 2 * hypot(1, slope), at = frame(o), near = about(ring.cu + R + 0.7, 10), far = about(ring.cu - R - 0.7, 10), side = (turn) => slope * (first.l + R * (turn - UP) * DEG);
  const posts = [[near, side(90) - half - 0.6], [near, slope * long - half - 1.4], [far, half + 1.1], [far, side(270) + half + 0.1]].map(([u, v]) => [u, about(v, 10), ceil(ring.cy)]);
  return { pieces: [piece('loop', x, z, yaw, width, prims, { thin: SHELL, slope, color, posts })], posts: posts.map(([u, v, high]) => Object.assign([...at(u, v), high], { color })) };
}

const TWIST = { R: 5, long: 44, width: 6 };
/** A corkscrew along yaw: one rides in at an angle to it, once round, and on the same way. */
function corkscrew(o) {
  const { x, z, yaw, color } = o, { R, long, width } = TWIST, at = frame(o), hoop = R + SHELL + 0.2, aside = about(sqrt(hoop ** 2 - R ** 2) + 0.25, 100), hoops = [7, 14.5, 22, 29.5, 37];
  return { pieces: [piece('corkscrew', x, z, yaw + PI / 2, width, profile([{ bend: R, angle: 360 }]), { thin: SHELL, slope: -long / (TAU * R), color, hoop, hoops, aside })],
    feet: hoops.flatMap((k) => [1, -1].map((s) => [...at(k, -s * aside), 0.35, 0.45, 0.25, whole(yaw - PI / 2)])) };
}

const PIPE_R = 4.2;
/** A full pipe along yaw, its middle at (x, z). Of the concrete that carries it only what stands beside it counts, so that nothing reaches inside. */
function pipe(o) {
  const { x, z, yaw, length } = o, at = frame(o), cradles = Array.from({ length: ceil((length - 3.7) / 6.9) }, (_, i) => length / 2 - 3.7 - 6.9 * i);
  return { pieces: [piece('pipe', x, z, yaw + PI / 2, length, profile([{ bend: PIPE_R, angle: 360 }]), { thin: SHELL, cradles })], feet: cradles.flatMap((k) => [1, -1].map((s) => [...at(k, s * 3.2), 0.3, 0.45, 0.98, yaw])) };
}

export const BUILD = {
  bowl, pool, pit, loop, corkscrew, pipe,
  /** Solid, straight or round a circle: there its inside is ridden, and yaw is the way from the middle of the circle to that of the bank. */
  bank: ({ x, z, yaw, shape, width, radius, angle }) => ({ pieces: [radius ? piece('bank', x, z, yaw, angle * DEG * radius + 1e-4, profile(shape), { r: radius, out: 1 }) : piece('bank', x, z, yaw, width, profile(shape))] }),
  /** A shell of any shape, on ribs. */
  board: ({ x, z, yaw, shape, width, color, stripes }) => ({ pieces: [piece('board', x, z, yaw, width, profile(shape), { thin: SHELL, color, stripes })] }),
  /** A ramp that bends up into a wall that leans back a little from upright, so that the tyres still press on it; its top is flat, and the higher, the thicker. */
  wall: ({ x, z, yaw, width, upright }) => ({ pieces: [piece('wall', x, z, yaw, width, profile([{ bend: 6, angle: 84 }, { straight: upright }, { bend: 0.05, angle: -84 }, { straight: max(0.5, upright / 20) }]))] }),
  post: ({ x, z, height, color }) => ({ posts: [Object.assign([x, z, height], { color })] }),
  block: ({ x, z, yaw, size: [w, l], height }) => ({ feet: [[x, z, w / 2, l / 2, height, yaw]] }),
};
