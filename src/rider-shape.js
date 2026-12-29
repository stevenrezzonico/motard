// The rider's shapes: leather suit with armour, motocross boots, gloves, and a helmet with peak and goggles, on fifteen bones.
// Limbs run from their joint at the origin along +Y; +Z is the front (kneecap, point of the elbow). A leg's outer side is -X on the left and +X on the right.
import { add, sub, mul, dot, cross, norm, len, curve, rpoly, sstep, mm, Tr, Rx, Ry, Rz, TAU, rad } from './builder.js';
import { BONE } from './bones.js';
import { LIVERY, strokes } from './livery.js';
import { mat } from './look.js';

const { sin, cos, PI, min, max, abs, asin, sqrt, sign, exp, hypot } = Math;
export const THIGH = 0.43, SHIN = 0.43, UPPER_ARM = 0.29, FOREARM = 0.25;

const LEATHER = mat('leather', LIVERY.suit), STRETCH = mat('cloth', LIVERY.stretch), ARMOUR = mat('paint', LIVERY.armour), SHELL = mat('paint', LIVERY.helmet), SLIDER = mat('rubber', LIVERY.slider), PIPING = mat('cloth', LIVERY.piping);
const RUBBER = mat('rubber', 0x101113), BOOT = mat('leather', LIVERY.boot), NUMBER = mat('cloth', LIVERY.light), LENS = mat('chrome', 0x39424c), BUCKLE = mat('bright', 0x6c7074), HOLLOW = mat('rubber', 0x08090a);

/** A closed skin over rings of points, smooth all over and coloured quad by quad: look(i, j) is the material between rings i and i + 1. A ring may shrink to a point.
 *  share(i): how much of the second bone ring i follows. */
function skin(g, rings, look, share) {
  const n = rings[0].length, ps = rings.flat(), ns = ps.map(() => [0, 0, 0]), faces = new Map(), centre = mul(ps.reduce(add), 1 / ps.length);
  const shut = rings.map((r) => len(sub(r[0], r[n >> 1])) < 1e-6), id = (i, j) => i * n + (shut[i] ? 0 : j % n);
  let volume = 0;
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) {
    const m = look(i, j), a = id(i, j), b = id(i, j + 1), c = id(i + 1, j), d = id(i + 1, j + 1);
    if (!faces.has(m)) faces.set(m, []);
    for (const t of [[a, b, d], [a, d, c]]) {
      if (t[0] === t[1] || t[1] === t[2]) continue;
      const f = cross(sub(ps[t[1]], ps[t[0]]), sub(ps[t[2]], ps[t[0]]));
      volume += dot(f, sub(ps[t[0]], centre));
      for (const k of t) ns[k] = add(ns[k], f);
      faces.get(m).push(...t);
    }
  }
  const out = sign(volume);
  for (const [m, is] of faces) { // each colour takes only the points it uses
    const used = [...new Set(is)], at = new Map(used.map((k, q) => [k, q]));
    if (out < 0) for (let i = 0; i < is.length; i += 3) [is[i], is[i + 1]] = [is[i + 1], is[i]];
    g.set(m).emit(used.map((k) => ps[k]), used.map((k) => mul(norm(ns[k]), out)), used.map(() => [0, 0]), is.map((k) => at.get(k)), share && used.map((k) => share(k / n | 0)));
  }
}

/** A plain block: 12 triangles. */
const block = (g, w, h, d) => g.ext([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], d);
const power = (v, e) => sign(v) * abs(v) ** e;
/** One point of a section [position, half width, half depth, depth centre = 0, width centre = 0] at angle a, where 0 is +X and PI / 2 the front (or the top); lifted: metres further out. */
function around([s, w, h, c = 0, cx = 0], a, e, arch, lifted) {
  const x = w * power(cos(a), e), o = h * power(sin(a), e) - arch * x * x, k = lifted ? 1 + lifted / max(hypot(x, o), 1e-3) : 1;
  return [cx + x * k, s, c + o * k];
}
/** Rings along an axis. look: a material, or (position, angle) => material. e below 1 squares the corners, arch bends the width down at its ends.
 *  n: rings in all, on a smooth curve through the sections; without it the sections are the rings. lift(position, angle): folds, seams and muscles, in metres. */
function loft(g, axis, sections, seg, look, { e = 1, arch = 0, share, n = 0, lift } = {}) {
  const list = n ? Array.from({ length: n + 1 }, (_, i) => curve(sections, i / n)) : sections;
  const rings = list.map((s) => Array.from({ length: seg }, (_, j) => {
    const a = (j + 0.5) / seg * TAU, [x, y, z] = around(s, a, e, arch, lift && s[1] > 0.004 ? lift(s[0], a) : 0);
    return axis === 'y' ? [x, y, z] : [x, z, y];
  }));
  skin(g, rings, typeof look === 'function' ? (i, j) => look((list[i][0] + list[i + 1][0]) / 2, (j + 1) / seg * TAU) : () => look, share && ((i) => share(list[i][0])));
}
/** A piped seam along a loft at one angle, from ring `i0` to `i1` of its smooth curve cut in `n`. */
function seam(g, sections, n, a, i0, i1, { e = 1, share, lift } = {}) {
  const list = Array.from({ length: i1 - i0 + 1 }, (_, i) => curve(sections, (i0 + i) / n));
  g.set(PIPING).tube(list.map((s) => around(s, a, e, 0, (lift ? lift(s[0], a) : 0) + 0.0004)), 0.0021, { n: 1, seg: 4, caps: false, wt: share && ((t) => share(list[Math.round(t * (list.length - 1))][0])) });
}
/** 1 at the middle, fading out over `w`. For angles too: the shorter way round. */
const hump = (x, at, w) => exp(-(((x - at) / w) ** 2));
const near = (a, at, w) => { const d = abs(a - at) % TAU; return exp(-((min(d, TAU - d) / w) ** 2)); };
/** 1 between two edges, with soft shoulders `s` wide. */
const zone = (x, from, to, s) => sstep(from - s, from + s, x) * (1 - sstep(to - s, to + s, x));
const FRONT = PI / 2, BACK = PI * 1.5;

// ---- trunk: one skin over two bones, in the pelvis' space, straight up from the hip joints to the neck ----
const TRUNK = [ // y, half width, half depth, depth centre
  [-0.092, 0, 0, -0.02], [-0.088, 0.075, 0.06, -0.02], [-0.06, 0.132, 0.104, -0.022], [-0.015, 0.158, 0.124, -0.02], [0.04, 0.156, 0.12, -0.014], [0.095, 0.143, 0.108, -0.006], [0.15, 0.135, 0.1, 0],
  [0.205, 0.137, 0.102, 0.003], [0.26, 0.147, 0.108, 0.005], [0.315, 0.162, 0.114, 0.004], [0.37, 0.176, 0.117, 0], [0.42, 0.18, 0.111, -0.004], [0.455, 0.165, 0.098, -0.007], [0.483, 0.121, 0.082, -0.008],
  [0.503, 0.084, 0.071, -0.005], [0.518, 0.0745, 0.068, -0.002], [0.532, 0.069, 0.065, 0], [0.54, 0.064, 0.061, 0.003], [0.565, 0.061, 0.059, 0.007], [0.592, 0.06, 0.058, 0.012], [0.594, 0, 0, 0.012],
];
const PLATE = { from: 0.075, to: 0.44, half: 0.68, step: 0.052 }; // the back protector: a raised spine of plates
function trunkLift(y, a) {
  const behind = near(a, BACK, 0.42), plate = zone(y, PLATE.from, PLATE.to, 0.012) * sstep(PLATE.half + 0.05, PLATE.half - 0.07, abs(a - BACK));
  return plate * (0.0085 - 0.0035 * hump(((y - PLATE.from) / PLATE.step) % 1, 0.5, 0.16) * (y < 0.27 ? 1 : 0))
    + (1 - plate) * -0.007 * near(a, BACK, 0.16) * (1 - sstep(0.06, 0.1, y)) // between the buttocks
    + 0.012 * hump(y, -0.025, 0.05) * (near(a, BACK - 0.55, 0.4) + near(a, BACK + 0.55, 0.4))
    + 0.007 * hump(y, 0.365, 0.05) * (near(a, FRONT - 0.5, 0.38) + near(a, FRONT + 0.5, 0.38)) // chest
    + 0.0042 * sin(y * TAU / 0.043 + 2.2 * cos(a)) * zone(y, 0.0, 0.2, 0.03) * near(a, FRONT, 1) // the leather bunches up in front of a bent waist
    + 0.0034 * sin(y * TAU / 0.066 + 3 * a) * sin(y * TAU / 0.11 - 2 * a + 1) * zone(y, 0.08, 0.38, 0.04) * (1 - behind) * (1 - near(a, FRONT, 0.5));
}
/** The back of the trunk at (x, y), protector and all. */
function backAt(x, y) {
  const i = TRUNK.findIndex((s) => s[0] > y), a = TRUNK[i - 1], b = TRUNK[i], t = (y - a[0]) / (b[0] - a[0]), [, w, h, c] = a.map((v, k) => v + (b[k] - v) * t);
  const angle = BACK + asin(max(-1, min(1, x / w)));
  return c - h * max(1 - (abs(x) / w) ** (2 / 0.86), 0) ** 0.43 - trunkLift(y, angle);
}
const unit = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = sqrt(x * x + y * y); return [x / l, y / l]; };
/** Lettering on the back, as flat strokes just proud of it. */
function onBack(g, text, y0, height, weight) {
  const size = height - weight, gap = weight * 1.7 / size, glyphs = [...text].map(strokes), wide = glyphs.map((lines) => max(...lines.flat().map((p) => p[0])));
  const total = wide.reduce((sum, w) => sum + w + gap, -gap);
  const point = ([x, y]) => { const px = -(x - total / 2 + 0.12 * y) * size, py = y0 + y * size; return [px, py, backAt(px, py) - 0.0035]; }; // read from behind, so its x runs to -X
  let left = 0;
  glyphs.forEach((lines, k) => {
    for (const line of lines) {
      const p = line.map(([x, y]) => [x + left, y]), half = weight / size / 2, edge = [];
      p.forEach((q, i) => { // mitred corners
        const u = i ? unit(p[i - 1], q) : unit(q, p[1]), v = i < p.length - 1 ? unit(q, p[i + 1]) : u, m = [-(u[1] + v[1]), u[0] + v[0]], l = half / max(0.5, (m[0] * -u[1] + m[1] * u[0]) || 1);
        edge.push([[q[0] + m[0] * l, q[1] + m[1] * l], [q[0] - m[0] * l, q[1] - m[1] * l]]);
      });
      for (let i = 1; i < edge.length; i++) for (let s = 0, n = height > 0.08 ? 3 : 1; s < n; s++) { // cut across, to follow the curve of the back
        const on = (t, side) => point(edge[i - 1][side].map((v, c) => v + (edge[i][side][c] - v) * t));
        const q = [on(s / n, 0), on(s / n, 1), on((s + 1) / n, 1), on((s + 1) / n, 0)];
        g.emit(q, q.map(([x]) => norm([x * 3, 0, -1])), q.map(() => [0, 0]), [0, 1, 2, 0, 2, 3]);
      }
    }
    left += wide[k] + gap;
  });
}
function trunk(g) {
  const share = (y) => sstep(0.08, 0.24, y);
  g.casts(true).bone(BONE.pelvis, BONE.torso);
  loft(g, 'y', TRUNK, 30, (y, a) => {
    if (y > 0.535) return RUBBER;
    if (y > 0.503) return STRETCH; // collar
    if (abs(a - BACK) < 0.36 && y > 0.085 && y < 0.235) return ((y - 0.085) / 0.0395) % 1 < 0.67 ? ARMOUR : RUBBER; // the lower plates show
    if (abs(a - BACK) < PLATE.half && y > PLATE.from && y < PLATE.to) return LEATHER;
    return (y > 0.06 && y < 0.4 && abs(cos(a)) > 0.84) || (y > 0.02 && y < PLATE.from && sin(a) < 0) ? STRETCH : LEATHER;
  }, { e: 0.86, share, n: 52, lift: trunkLift });
  g.casts(false);
  for (const a of [0.62, PI - 0.62, BACK - 0.9, BACK + 0.9]) seam(g, TRUNK, 38, a, 4, sin(a) > 0 ? 23 : 25, { e: 0.86, share, lift: trunkLift });
  const at = (y) => { const s = curve(TRUNK, (TRUNK.findIndex((q) => q[0] > y) - 0.5) / (TRUNK.length - 1)); return s[3] + s[2]; };
  g.set(BUCKLE).tube(Array.from({ length: 15 }, (_, i) => { const y = 0.09 + i / 14 * 0.415; return [0, y, at(y) + 0.0035]; }), 0.0028, { n: 1, seg: 5, wt: (t) => share(0.09 + t * 0.415) }); // zip
  g.bone(BONE.torso).set(NUMBER);
  onBack(g, '45', 0.292, 0.12, 0.021); onBack(g, 'MOTARD', 0.247, 0.027, 0.0052);
}

// ---- arms ----
/** Shoulder to wrist in the upper arm's space; the elbow bends because its points follow both bones. */
function arm(g, side) {
  const E = UPPER_ARM;
  const shape = [[-0.07, 0, 0, 0], [-0.062, 0.034, 0.034, 0], [-0.04, 0.056, 0.057, 0], [0, 0.068, 0.07, 0], [0.05, 0.066, 0.068, 0.002], [0.11, 0.0605, 0.062, 0], [0.17, 0.055, 0.057, -0.002], [0.23, 0.0505, 0.054, 0], [E, 0.049, 0.0565, 0.003],
    [E + 0.05, 0.0505, 0.0545, 0], [E + 0.1, 0.048, 0.05, -0.002], [E + 0.16, 0.0405, 0.0415, 0], [E + 0.21, 0.035, 0.035, 0], [E + 0.25, 0.0335, 0.0335, 0], [E + 0.252, 0, 0, 0]];
  const how = { n: 40, share: (y) => sstep(E - 0.05, E + 0.05, y), lift: (y, a) =>
    0.0046 * sin(y * TAU / 0.038 + 1.5 * cos(a)) * hump(y, E, 0.075) * near(a, BACK, 1.15) // inside of the elbow
    + 0.005 * sin(y * TAU / 0.075 + 2 * a) * sin(y * TAU / 0.12 - a) * zone(y, 0.05, 0.22, 0.03) + 0.0042 * sin(y * TAU / 0.055 - 2 * a) * sin(y * TAU / 0.09 + a) * zone(y, E + 0.07, E + 0.2, 0.02) };
  g.casts(true).bone(BONE['upperArm' + side], BONE['foreArm' + side]);
  loft(g, 'y', shape, 14, (y, a) => ((y > 0.02 && y < E + 0.14 && sin(a) < -0.6) || (y > E - 0.075 && y < E - 0.03) ? STRETCH : LEATHER), how);
  g.casts(false); for (const a of [0.35, PI - 0.35]) seam(g, shape, 40, a, 9, 36, how);
  g.casts(true);
  // cups on shoulder and elbow
  g.bone(BONE['upperArm' + side]);
  loft(g, 'y', [[-0.046, 0, 0, 0.052], [-0.044, 0.028, 0.007, 0.053], [-0.028, 0.044, 0.0125, 0.06], [0.01, 0.05, 0.0135, 0.0645], [0.055, 0.045, 0.012, 0.0625], [0.088, 0.03, 0.009, 0.057], [0.098, 0.014, 0.005, 0.054], [0.099, 0, 0, 0.054]], 14, ARMOUR, { e: 0.75, n: 14, arch: 7, lift: (y, a) => 0.0035 * near(a, FRONT, 0.35) * zone(y, -0.03, 0.075, 0.01) - 0.003 * hump(y, 0.038, 0.006) * near(a, FRONT, 1.2) });
  g.bone(BONE['foreArm' + side]).in(Tr(0, E), () => loft(g, 'y', [[-0.045, 0, 0, 0.036], [-0.043, 0.02, 0.008, 0.039], [-0.02, 0.034, 0.015, 0.046], [0.02, 0.037, 0.016, 0.0465], [0.065, 0.031, 0.012, 0.046], [0.09, 0.018, 0.006, 0.045], [0.092, 0, 0, 0.045]], 14, ARMOUR, { e: 0.9, n: 10, arch: 7, lift: (y, a) => 0.003 * near(a, FRONT, 0.3) * zone(y, -0.02, 0.06, 0.012) }));
}
/** Origin in the grip, +Y continues the arm, +Z is the back of the hand, +X towards the rider's right. */
function hand(g, side, out) {
  g.casts(true).bone(BONE['hand' + side]);
  loft(g, 'y', [[-0.135, 0, 0, 0.017], [-0.134, 0.047, 0.044, 0.017], [-0.105, 0.0435, 0.04, 0.017], [-0.07, 0.038, 0.032, 0.018], [-0.035, 0.0425, 0.022, 0.028], [0, 0.0475, 0.018, 0.036], [0.02, 0.0465, 0.0135, 0.034], [0.034, 0.041, 0.006, 0.026], [0.035, 0, 0, 0.026]], 14,
    (y) => (y > -0.088 && y < -0.06 ? RUBBER : LEATHER), { e: 0.85, n: 18, lift: (y) => 0.0022 * zone(y, -0.09, -0.058, 0.003) });
  g.casts(false);
  loft(g, 'y', [[-0.012, 0, 0, 0.05], [-0.01, 0.034, 0.005, 0.0515], [0.006, 0.04, 0.0095, 0.05], [0.022, 0.036, 0.006, 0.046], [0.023, 0, 0, 0.045]], 14, ARMOUR, { e: 0.8 }); // knuckles
  g.set(RUBBER).in(Tr(out * 0.012, -0.074, 0.0525), () => block(g, 0.024, 0.02, 0.005)); // wrist strap
  for (let f = 0; f < 4; f++) {
    const x = (f - 1.5) * 0.0212;
    g.set(LEATHER).tube([[x, 0.01, 0.032], [x, 0.036, 0.013], [x, 0.031, -0.018], [x, 0.002, -0.0315], [x, -0.018, -0.0245]], 0.0112, { n: 1, seg: 7 });
    g.set(ARMOUR).in(mm(Tr(x, 0.0372, 0.0225), Rx(rad(-47))), () => block(g, 0.015, 0.02, 0.006));
  }
  g.set(LEATHER).tube([[-out * 0.034, -0.045, 0.016], [-out * 0.041, -0.012, -0.018], [-out * 0.036, 0.022, -0.033]], [0.0145, 0.0125, 0.0105], { n: 3, seg: 8 });
}

// ---- legs ----
/** Hip to boot in the thigh's space. */
function leg(g, side, out) {
  const K = THIGH, inner = out > 0 ? PI : 0, under = out > 0 ? PI * 1.25 : PI * 1.75;
  const shape = [[-0.09, 0, 0, 0], [-0.08, 0.045, 0.045, 0], [-0.05, 0.075, 0.077, 0], [0, 0.091, 0.094, 0], [0.06, 0.087, 0.097, 0.002], [0.13, 0.081, 0.093, 0.003], [0.2, 0.0745, 0.0855, 0.003], [0.27, 0.0685, 0.077, 0.002], [0.34, 0.063, 0.07, 0.001], [K - 0.03, 0.06, 0.069, 0.004], [K, 0.059, 0.071, 0.006],
    [K + 0.03, 0.0585, 0.067, 0.002], [K + 0.08, 0.0585, 0.0645, -0.007], [K + 0.14, 0.0565, 0.062, -0.01], [K + 0.2, 0.053, 0.057, -0.008], [K + 0.202, 0, 0, -0.008]];
  const how = { n: 58, share: (y) => sstep(K - 0.05, K + 0.05, y), lift: (y, a) =>
    -0.007 * near(a, inner, 0.8) * zone(y, -0.02, 0.32, 0.05) - 0.03 * near(a, under, 0.75) * zone(y, -0.05, 0.2, 0.05) // pressed flat against the seat
    + 0.0032 * sin(y * TAU / 0.036) * zone(y, 0.31, K - 0.06, 0.012) * near(a, FRONT, 1) // stretch panel above the knee
    + 0.0055 * sin(y * TAU / 0.044 + 1.4 * cos(a)) * hump(y, K, 0.085) * near(a, BACK, 1.1) // hollow of the knee
    + 0.005 * sin(y * TAU / 0.052 + 1.8 * cos(a - 1)) * hump(y, 0.02, 0.08) * near(a, FRONT, 1.1) // and of the hip
    + 0.005 * sin(y * TAU / 0.1 + 2 * a) * sin(y * TAU / 0.16 - 2 * a) * zone(y, 0.08, 0.31, 0.04) };
  g.casts(true).bone(BONE['thigh' + side], BONE['shin' + side]);
  loft(g, 'y', shape, 18, (y, a) => (y > 0.3 && y < K - 0.055 && sin(a) > 0.3 ? STRETCH : y > 0.02 && y < K - 0.03 && near(a, inner, 0.75) > 0.5 ? STRETCH : LEATHER), how);
  g.casts(false); for (const a of [out > 0 ? 0.5 : PI - 0.5, out > 0 ? -0.75 : PI + 0.75]) seam(g, shape, 58, a, 13, 50, how);
  g.casts(true);
  g.bone(BONE['shin' + side]).in(Tr(0, K), () => {
    // knee cup, and the slider that touches the road beside it
    loft(g, 'y', [[-0.068, 0, 0, 0.034, out * 0.006], [-0.065, 0.027, 0.011, 0.04, out * 0.006], [-0.035, 0.043, 0.0185, 0.051, out * 0.007], [0.015, 0.047, 0.02, 0.0545, out * 0.008], [0.06, 0.041, 0.016, 0.0535, out * 0.008], [0.1, 0.03, 0.012, 0.05, out * 0.006], [0.112, 0.014, 0.005, 0.047, out * 0.005], [0.113, 0, 0, 0.047, out * 0.005]], 16, ARMOUR,
      { e: 0.74, n: 18, arch: 6, lift: (y, a) => 0.004 * near(a, FRONT, 0.3) * zone(y, -0.04, 0.08, 0.02) - 0.0035 * (hump(y, -0.022, 0.006) + hump(y, 0.05, 0.006)) * near(a, FRONT, 0.9) });
    g.in(mm(Tr(out * 0.061, 0.004, 0.026), Ry(out * rad(68))), () => {
      g.set(RUBBER).box(0.062, 0.082, 0.012, 0.003, 0.016);
      g.set(SLIDER).in(Tr(0, 0, 0.012), () => g.ext(rpoly([[-0.024, -0.034], [0.018, -0.036], [0.028, 0], [0.018, 0.036], [-0.024, 0.034]], 0.014, 4), 0.02, 0.006));
    });
  });
}
/** The shaft of the boot follows the shin, the rest the foot. */
function boot(g, side, out) {
  const outer = out > 0 ? 0 : PI;
  g.casts(true).bone(BONE['shin' + side]).in(Tr(0, THIGH), () => {
    loft(g, 'y', [[0.158, 0.05, 0.058, -0.009], [0.16, 0.0655, 0.0735, -0.009], [0.172, 0.0675, 0.0755, -0.009], [0.22, 0.0635, 0.072, -0.009], [0.28, 0.058, 0.066, -0.006], [0.34, 0.054, 0.062, -0.003], [0.39, 0.0525, 0.06, 0], [0.425, 0.051, 0.058, 0.002], [0.455, 0.044, 0.05, 0.003], [0.456, 0, 0, 0.003]], 18,
      (y, a) => (y < 0.175 ? RUBBER : y < 0.385 && near(a, FRONT, 1) > 0.5 ? ARMOUR : y < 0.37 && near(a, BACK, 1) > 0.62 ? ARMOUR : BOOT), { n: 28, e: 0.88, lift: (y, a) =>
        0.0055 * zone(y, 0.182, 0.38, 0.008) * sstep(1.0, 0.78, abs(a - FRONT)) * (1 - 0.6 * hump(y, 0.245, 0.007) - 0.6 * hump(y, 0.32, 0.007)) // shin plate in three steps
        + 0.0035 * zone(y, 0.19, 0.365, 0.008) * sstep(0.8, 0.6, abs(a - BACK)) });
    g.casts(false);
    for (const [y, r] of [[0.212, 0.0655], [0.272, 0.061], [0.334, 0.057]]) { // straps with their buckles
      g.set(RUBBER).tube(Array.from({ length: 9 }, (_, i) => { const a = outer + (i / 8 - 0.5) * 3.3; return [cos(a) * r, y + 0.006 * sin(a) * 1, sin(a) * r * 1.13 - 0.006]; }), 0.0052, { n: 1, seg: 5 });
      g.set(BUCKLE).in(mm(Tr(out * (r + 0.0035), y, 0.004), Ry(out * PI / 2)), () => { block(g, 0.03, 0.02, 0.007); g.in(Tr(-0.018, 0, 0.003), () => block(g, 0.012, 0.012, 0.006)); });
    }
  });
  g.casts(true).bone(BONE['foot' + side]); // origin at the ankle, +Z the toe
  loft(g, 'z', [[-0.088, 0, 0, -0.045], [-0.084, 0.03, 0.034, -0.045], [-0.062, 0.0455, 0.06, -0.03], [-0.015, 0.0495, 0.066, -0.026], [0.035, 0.0485, 0.057, -0.034], [0.08, 0.0485, 0.043, -0.045], [0.125, 0.0505, 0.035, -0.0525], [0.17, 0.0485, 0.0305, -0.057], [0.2, 0.04, 0.025, -0.0615], [0.218, 0.024, 0.016, -0.066], [0.222, 0, 0, -0.068]], 16,
    (z, a) => (z > 0.128 ? ARMOUR : z < -0.035 && sin(a) < 0.55 ? ARMOUR : BOOT), { n: 28, e: 0.82, lift: (z, a) =>
      0.003 * zone(z, 0.13, 0.26, 0.006) + 0.003 * sstep(-0.028, -0.042, z) * sstep(0.75, 0.45, sin(a)) + 0.0034 * sin(z * TAU / 0.024) * zone(z, 0.045, 0.112, 0.012) * near(a, FRONT, 0.9) }); // toe cap, heel cup, and the bellows over the instep
  g.casts(false);
  const sole = [[-0.092, 0, 0.012], [-0.08, 0.036, 0.013], [-0.03, 0.0465, 0.013], [0.03, 0.045, 0.0115], [0.11, 0.0555, 0.0115], [0.18, 0.0485, 0.0115], [0.215, 0.028, 0.011], [0.224, 0, 0.01]].map(([z, w, h]) => [z, w, h, -0.088]);
  loft(g, 'z', sole, 14, RUBBER, { e: 0.4 });
  g.set(ARMOUR); for (const s of [-1, 1]) g.in(mm(Tr(s * 0.049, 0.004, 0.0), Ry(s * PI / 2)), () => g.lathe([[0.024, -0.004], [0.024, 0.0055], [0.02, 0.0085], [0.008, 0.0085], [0.007, 0.006], [0, 0.006]], 16)); // ankle hinge
  g.set(RUBBER).tube([[-0.05, -0.058, 0.055], [-0.03, -0.012, 0.078], [0.03, -0.012, 0.078], [0.05, -0.058, 0.055]], 0.005, { n: 4, seg: 5 });
  g.set(BUCKLE).in(mm(Tr(out * 0.05, -0.043, 0.062), Ry(out * PI / 2)), () => block(g, 0.024, 0.018, 0.006));
}

// ---- helmet: origin at the centre of the skull ----
const EAR = [-0.005, -0.022], WIDE = 0.123, OUTLINE = [ // its side view as [z, y], swept from ear to ear: up the back, over the top, down the face, round the chin bar
  [-0.088, -0.118], [-0.124, -0.09], [-0.144, -0.05], [-0.153, 0], [-0.15, 0.045], [-0.133, 0.087], [-0.102, 0.119], [-0.057, 0.14], [-0.005, 0.148], [0.045, 0.141], [0.086, 0.12], [0.113, 0.093],
  [0.128, 0.068], [0.109, 0.058], [0.1, 0.03], [0.1, 0], [0.108, -0.03], [0.142, -0.036], // the opening for the eyes: 13 to 16, sunk behind its rim
  [0.176, -0.049], [0.197, -0.07], [0.193, -0.094], [0.16, -0.113], [0.1, -0.124], [0.0, -0.124],
];
/** A point of the shell: t along the outline, a from the left ear (-PI / 2) to the right. */
function shellAt(t, a, off = 0) {
  const [z, y] = curve(OUTLINE, t), k = cos(a) ** 0.7, chin = sstep(0.12, 0.2, z) * (1 - sstep(-0.03, 0.0, y)); // the chin bar narrows towards its tip
  const p = [-WIDE * power(sin(a), 0.84) * (1 - 0.16 * chin * k), EAR[1] + (y - EAR[1]) * k, EAR[0] + (z - EAR[0]) * k];
  return off ? add(p, mul(norm([p[0], p[1] - 0.01, p[2]]), off)) : p;
}
function helmet(g) {
  const across = 22, n = OUTLINE.length, rings = Array.from({ length: across + 1 }, (_, i) => OUTLINE.map((_, j) => {
    const a = (i / across - 0.5) * PI, p = shellAt(j / (n - 1), i % across ? a : sign(a) * PI / 2), mid = abs(i / across - 0.5) * 2;
    const ridge = j > 2 && j < 12 ? 0.005 * hump(mid, 0, 0.12) - 0.004 * hump(mid, 0.3, 0.07) * zone(j, 4, 11, 1) : 0; // a keel along the top, a channel on each side
    return ridge ? add(p, mul(norm(p), ridge)) : p;
  }));
  g.casts(true).bone(BONE.head);
  skin(g, rings, (i, j) => {
    const mid = abs(i + 0.5 - across / 2) / across * 2;
    if (j >= 12 && j <= 16 && mid < 0.72) return HOLLOW;
    if (((j >= 22 || j === 0) && mid < 0.5) || (j >= 19 && j <= 20 && mid < 0.2)) return RUBBER; // the edge at the neck, and the mouth vent
    return SHELL;
  });
  // peak: moulded with creases like a fender, screwed to the temples
  const spine = [[0.262, 0.119, 0.062], [0.215, 0.138, 0.081], [0.15, 0.154, 0.093], [0.085, 0.158, 0.1], [0.03, 0.154, 0.103], [-0.012, 0.147, 0.09]];
  g.set(SHELL).skin([[1, -0.036], [0.86, -0.013], [0.4, 0.004], [0, 0.009], [-0.4, 0.004], [-0.86, -0.013], [-1, -0.036]].map(([a, dy]) => spine.map(([z, y, w], i) => [a * w, y + dy * [0.45, 0.75, 1, 1.15, 1.3, 1.2][i], z - [0.03, 0.01, 0, 0, 0, 0][i] * a * a])), { nu: 14, t: 0.0035, hard: 0.12, div: 1, inner: RUBBER });
  g.casts(false);
  for (const s of [-1, 1]) {
    g.set(BUCKLE).in(mm(Tr(s * 0.1015, 0.112, 0.045), Ry(s * PI / 2)), () => g.lathe([[0.009, -0.004], [0.009, 0.003], [0.006, 0.005], [0, 0.005]], 10));
    g.set(HOLLOW).in(mm(Tr(s * 0.0795, -0.07, 0.1395), Ry(s * rad(63)), Rz(s * rad(12))), () => { for (const y of [-0.011, 0.011]) g.in(Tr(0, y, 0), () => block(g, 0.045, 0.009, 0.008)); }); // cheek vents
  }
  g.set(HOLLOW); for (const y of [-0.066, -0.08]) g.in(Tr(0, y, 0.1845), () => block(g, 0.05, 0.0045, 0.02)); // bars across the mouth vent

  // goggles: a lens bent round the face, its frame, and the strap round the back of the shell
  const lens = (u, v) => { const x = 0.083 * sin(u * 1.18) / sin(1.18), dip = v < 0 ? 0.017 * exp(-((u / 0.2) ** 2)) : 0; return [x, 0.0135 + v * (0.036 - 0.011 * u * u) + dip, 0.134 - 0.052 * (1 - cos(u * 1.18)) / (1 - cos(1.18)) - 0.006 * v * v]; };
  const edge = Array.from({ length: 33 }, (_, i) => { const a = i / 32 * TAU; return lens(power(cos(a), 0.62), power(sin(a), 0.62)); });
  g.set(LENS).surf(14, 6, (u, v) => { const a = u * 2 - 1, b = v * 2 - 1; return lens(a * sqrt(1 - 0.35 * b * b / 2), b * sqrt(1 - 0.35 * a * a / 2)); }, { flip: false });
  g.casts(true).set(RUBBER).tube(edge, 0.0072, { n: 1, seg: 6, caps: false });
  const strap = [], level = (a) => { // where the shell is 1 cm above the ears' line, on its way round the back
    const k = cos(a) ** 0.7, want = EAR[1] + (0.012 - EAR[1]) / k; let lo = 2 / 23, hi = 7.5 / 23;
    for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (curve(OUTLINE, m)[1] < want) lo = m; else hi = m; }
    return shellAt(lo, a, 0.0025);
  };
  for (let i = 0; i <= 12; i++) strap.push(level((i / 12 - 0.5) * 2 * 1.2));
  const end = (s) => [[s * -0.0875, 0.0125, 0.086], [s * -0.113, 0.0125, 0.052], [s * -0.1265, 0.0125, 0.012]];
  g.casts(false).set(STRETCH).sweep([...end(-1), ...strap, ...end(1).reverse()], () => [[-0.0015, -0.014], [0.0015, -0.014], [0.0015, 0.014], [-0.0015, 0.014]], { n: 1, up: [0, 1, 0] });
}

export function addRider(g) {
  trunk(g);
  helmet(g);
  for (const side of ['L', 'R']) {
    const out = side === 'L' ? -1 : 1;
    arm(g, side); hand(g, side, out); leg(g, side, out); boot(g, side, out);
  }
}
