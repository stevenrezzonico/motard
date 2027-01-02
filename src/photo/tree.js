// The trees, bushes and tall grass of the finest profile. Each is grown on its own: a trunk, limbs that leave it all round, and along the limbs twigs of leaves, each a card.
import { add, blend, cross, dim, dot, len, mix, mul, sub } from '../builder.js';
import { SURFACE } from '../look.js';
import { SHEET } from './recipes/leaves.js';

const { sin, cos, PI, abs, min, max, round, sqrt } = Math, UP = [0, 1, 0];

// foot: where the crown begins, wide: its radius, both as shares of the height; limbs: how many for each metre of crown; twigs: on each limb; rise: how steeply the limbs climb, at the foot and at the top of the crown; droop: how much of that they lose towards their ends.
// along, hang: how far the twigs follow the limb, and how far they point up; back: how much of the limb, from its end, bears them.
// full: where the crown is widest, below 1 lower than its middle, and how full it is there. card: width and length of a twig in metres. turned: the colour they turn, and how far at most. wood: bark, and its colour at the foot, 1.5 m up and at the top.
const KINDS = {
  birch: { foot: 0.17, wide: 0.17, limbs: 4.2, twigs: 13, rise: [0.9, 2], droop: 0.45, full: [0.62, 0.6], along: 0.5, hang: [-1.5, 0], back: 0.85, leaf: 'birch', card: [0.7, 1.15], greens: [0x93a552, 0x83994d, 0x9aa54c], turned: [0xc4a638, 0.48], bark: 'birchBark', wood: [0x4a443e, 0xe6e1d8, 0xd8d0c4] },
  alder: { foot: 0.17, wide: 0.27, limbs: 3.4, twigs: 17, rise: [0.35, 1.7], droop: 0.25, full: [0.75, 0.5], along: 1, hang: [-0.4, 0.5], back: 0.8, leaf: 'broad', card: [1.1, 1.1], greens: [0x6e8348, 0x647a45, 0x7a8e4c], turned: [0xb59a38, 0.35], bark: 'bark', wood: [0x857c70, 0x958b7e, 0x857c70] },
  rowan: { foot: 0.22, wide: 0.3, limbs: 4, twigs: 10, rise: [0.5, 1.6], droop: 0.2, full: [0.8, 0.5], along: 1, hang: [-0.4, 0.5], back: 0.8, leaf: 'small', card: [0.7, 1.05], greens: [0x85974a, 0x8f994c], turned: [0xb5702e, 0.6], bark: 'bark', wood: [0x9b9488, 0xaaa499, 0x9b9488] },
  pine: { foot: 0.48, wide: 0.2, limbs: 4, twigs: 18, rise: [0, 0.55], droop: -0.4, full: [0.85, 0.5], along: 0.6, hang: [-0.1, 0.9], back: 0.6, leaf: 'pine', card: [0.8, 0.8], greens: [0x6c8654, 0x637e55], turned: [0x8d8a4a, 0.15], bark: 'pineBark', wood: [0x9a8a7e, 0xa48c7c, 0xe89a62] },
  spruce: { wide: 0.19, greens: [0x617a4b, 0x587149, 0x69804c], bark: 'bark', wood: [0x857a6e, 0x857a6e, 0x857a6e] },
  willow: { foot: 0, wide: 0.6, limbs: 7, twigs: 8, rise: [0.5, 2], droop: 0.35, full: [0.7, 0.5], along: 1, hang: [-0.4, 0.5], back: 0.8, leaf: 'small', card: [0.55, 0.85], greens: [0x8f9e5e, 0x7e9452, 0x9ba45c], turned: [0xb7a040, 0.5], bark: 'bark', wood: [0x8d8577, 0x8d8577, 0x8d8577] },
};
/** A place in one of the pieces of the sheet, 0 to 1 across it, short of its rim. */
const onSheet = ([x, y, w, h], a, b) => [(x + 8 + a * (w - 16)) / 2048, (y + 8 + b * (h - 16)) / 2048];
const corners = (piece) => [onSheet(piece, 0, 0), onSheet(piece, 1, 0), onSheet(piece, 1, 1), onSheet(piece, 0, 1)], CORNERS = Object.fromEntries(Object.entries(SHEET).map(([name, piece]) => [name, corners(piece)]));
const norm = (a) => mul(a, 1 / sqrt(dot(a, a))); // this runs a hundred thousand times: hypot, which the builder's own takes, is slow

/** Bark round the points, from radius r0 to r1; colors: one for each point. */
function stick(g, points, r0, r1, sides, piece, colors, open) {
  let up = 0; // along the bark
  const n = points.length - 1, axis = norm(sub(points[n], points[0])), a = norm(cross(axis, abs(axis[1]) > 0.9 ? [1, 0, 0] : UP)), b = cross(a, axis), ps = [], ns = [], ts = [], is = [], cs = [], w = sides + 1;
  points.forEach((p, i) => {
    const r = mix(r0, r1, i / n), far = i ? min(len(sub(p, points[i - 1])) / (29 * r0), 1) : 0;
    up = up + far <= 1 ? up + far : up - far;
    for (let k = 0; k < w; k++) {
      const t = k / sides * PI * 2, out = add(mul(a, cos(t)), mul(b, sin(t))), at = ps.length;
      ps.push(add(p, mul(out, r))); ns.push(out); ts.push(onSheet(SHEET[piece], max(up, 0), k / sides)); cs.push(colors[i]);
      if (i && k) is.push(at, at - 1, at - w - 1, at, at - w - 1, at - w);
    }
  });
  g.shade(open).set({ surface: SURFACE.bark, color: colors[0] }).emit(ps, ns, ts, is, undefined, cs);
}
const QUAD = [0, 1, 2, 0, 2, 3];
/** A card from `at` along `way`, `side` being half its width. uvs: of its corners; bend(p): the normal there, as of the whole crown. */
function card(g, uvs, [x, y, z], [wx, wy, wz], [sx, sy, sz], bend) {
  const ps = [[x - sx, y - sy, z - sz], [x + sx, y + sy, z + sz], [x + wx + sx, y + wy + sy, z + wz + sz], [x + wx - sx, y + wy - sy, z + wz - sz]];
  g.emit(ps, [bend(ps[0]), bend(ps[1]), bend(ps[2]), bend(ps[3])], uvs, QUAD);
}

/** One tree, its foot at the origin. */
export function addTree(g, name, tall, rand) {
  const kind = KINDS[name], { wide, greens, bark, wood } = kind, bush = name === 'willow', some = (a, b) => a + (b - a) * rand(), R = wide * tall * some(0.85, 1.2), foot = (kind.foot ?? 0.03) * tall * some(0.8, 1.2);
  const leanX = some(-0.07, 0.07) * tall, leanZ = some(-0.07, 0.07) * tall, curl = some(0, 6), spine = (y) => { const s = y / tall; return [leanX * s * s + sin(s * 5 + curl) * 0.012 * tall * s, y, leanZ * s * s + cos(s * 4 + curl) * 0.012 * tall * s]; };
  const green = dim(greens[rand() * greens.length | 0], some(0.85, 1.12)), thick = bush ? 0.03 : 0.0105 * tall + 0.03, high = tall - foot, middle = spine(foot + high * 0.5), within = (p) => [(p[0] - middle[0]) / R, (p[1] - middle[1]) / (high * 0.55), (p[2] - middle[2]) / R], needles = name === 'pine' || name === 'spruce';
  let heart = middle, part = R; // of the limb at hand
  const bend = (p) => { const c = within(p), l = 1 / sqrt(dot(c, c)), k = 0.6 / part; return [c[0] * l + (p[0] - heart[0]) * k, c[1] * l + (p[1] - heart[1]) * k + 0.3, c[2] * l + (p[2] - heart[2]) * k]; };
  const openAt = (p) => { const q = within(p); return min(1, (needles ? 0.5 : 0.3) + 0.6 * dot(q, q) + 0.25 * max(0, q[1])); };
  const leaves = (piece, at, way, side, color, casts) => { g.casts(casts).shade(openAt(add(at, mul(way, 0.6)))).set({ surface: needles ? SURFACE.bark : SURFACE.leaves, color }); card(g, CORNERS[piece], at, way, side, bend); };

  g.casts(true);
  if (!bush) stick(g, [-0.1, 0.3, 1.5, 0.3 * tall, 0.55 * tall, 0.92 * tall].map(spine), thick * 1.25, thick * 0.12, 7, bark, [wood[0], wood[0], wood[1], blend(wood[1], wood[2], 0.4), wood[2], wood[2]], 0.7);
  if (name === 'spruce') {
    for (let i = 0, n = 70 + tall * 14 | 0; i < n; i++) { // branches all round, longer and closer together towards the ground, and lower at their ends
      const s = 1 - (1 - (i + rand()) / n) ** 0.66, turn = i * 2.4 + some(-0.4, 0.4), out = [cos(turn), 0, sin(turn)], far = (R * (1 - s) ** 0.85 + 0.15) * (i % 4 ? some(0.7, 1.2) : 0.5), long = min(far, 1.6), drop = mix(0.45, -1.3, s ** 3) + some(-0.15, 0.15), way = mul(norm([out[0], -drop, out[2]]), long), root = spine(mix(foot, tall * 0.985, s)), at = add(root, [out[0] * (far - long), -drop * (far - long), out[2] * (far - long)]);
      const across = [-out[2], 0, out[0]], over = cross(across, norm(way)), color = dim(green, some(0.8, 1.15));
      heart = add(root, mul(way, 0.3)); part = far;
      for (const t of [-0.55, 0.55]) leaves('spruce', at, way, mul(add(mul(across, cos(t)), mul(over, sin(t))), long * 0.3), color, t > 0);
    }
    return;
  }
  const n = round(high * kind.limbs * min(1, 7 / high) ** 0.4) + 4, lobes = some(0, 6), turning = kind.turned[1] * rand() ** 2;
  for (let i = 0; i < n; i++) {
    const s = (i + rand()) / n, turn = i * 2.4 + some(-0.5, 0.5), out = [cos(turn), 0, sin(turn)], aside = [-out[2], 0, out[0]], belly = sin(PI * (0.06 + 0.9 * s) ** kind.full[0]) ** kind.full[1], far = R * belly * some(0.55, 1.1) * (1 + 0.28 * sin(turn * 2 + lobes) * sin(s * 7 + lobes));
    const rise = mix(...kind.rise, s) * some(0.8, 1.2), from = bush ? [out[0] * 0.12, 0, out[2] * 0.12] : spine(max(foot * 0.85, foot + high * s * 0.93 - far * rise * (1 - kind.droop) * 0.6)), droop = kind.droop, up = bush ? max(tall * s * some(0.5, 1), 0.3) / max(far, 0.1) / (1 - droop) : rise, wave = some(-0.2, 0.2) * (bush ? 2 : 1);
    const on = (t) => add(add(from, mul(out, far * t)), add(mul(UP, far * up * (t - droop * t * t)), mul(aside, far * wave * sin(t * 4)))), limb = dim(wood[bush ? 0 : 2], name === 'birch' ? 0.5 : 0.75);
    g.casts(false);
    stick(g, [0, 0.35, 0.7, 1].map(on), thick * mix(0.34, 0.16, s), 0.008, 3, bark, [limb, limb, limb, limb], 0.45);
    heart = on(0.7); part = max(far * 0.7, 0.6);
    const yellow = turning * some(0.4, 1.6);
    for (let j = 0, m = max(3, round(kind.twigs * (0.4 + 0.6 * far / R))); j < m; j++) {
      const t = 1 - kind.back * ((j + rand() * 0.8) / m) ** 1.3, at = add(on(t), mul([some(-1, 1), some(-0.6, 1), some(-1, 1)], far * (needles ? 0.07 : 0.2))), ahead = norm(sub(on(t + 0.02), on(t - 0.02))), side = (j % 2 ? 1 : -1) * some(0.1, 1.3) * min(1, j * 0.5);
      const way = norm(add(mul(ahead, kind.along), add(mul(aside, side), mul(UP, some(...kind.hang))))), long = kind.card[1] * some(0.6, 1.2), half = kind.card[0] / 2 * some(0.8, 1.2);
      const a = norm(cross(way, [some(-1, 1), some(-1, 1), some(-1, 1)])), color = dim(blend(green, kind.turned[0], yellow + some(-0.1, 0.1)), some(0.86, 1.14));
      leaves(kind.leaf, at, mul(way, long), mul(a, half), color, j % 2);
    }
  }
}

/** Tall grass, its foot at the origin: some crossed cards. Low and wide, it takes another stretch of the sheet each time. */
export function addGrass(g, color, wide, tall, rand) {
  const turn = rand() * 3, bend = (p) => [p[0] * 0.5 / wide, 1.2, p[2] * 0.5 / wide], [x, y, w, h] = SHEET.turf, part = wide * 560;
  for (let k = 0; k < 2; k++) {
    const a = turn + k * 1.5 + rand() * 0.5, lean = [(rand() - 0.5) * 0.3 * tall, tall, (rand() - 0.5) * 0.3 * tall];
    card(g.casts(false).shade((_, high) => 0.45 + high).set({ surface: SURFACE.leaves, color }), wide > tall ? corners([x + rand() * (w - part), y, part, h]) : CORNERS.grass, [0, -0.04, 0], lean, [cos(a) * wide / 2, 0, sin(a) * wide / 2], bend);
  }
}
