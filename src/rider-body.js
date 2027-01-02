// The rider's trunk: a leather suit with a back protector, on two bones. +Z is the front, +X the rider's left.
import { add, sub, mul, cross, norm, mix, sstep, TAU } from './builder.js';
import { BONE } from './bones.js';
import { mat } from './look.js';
import { LIVERY, fit, shapeOf } from './livery.js';
import { CLOTH, addShirt } from './rider-clothes.js';
import { JACKET, TROUSERS, RUBBER, FRONT, BACK, SQUARE, profile, panel, skin, letters, loft, dense, chip, upon, around, power, hump, near, zone, folds, inFold, waist } from './rider-skin.js';

const { sin, cos, PI, abs, acos, round } = Math;
const { LEATHER, PANEL, STRETCH, PIPING } = JACKET, ARMOUR = mat('paint', 'jacketArmour'), PLATE = mat('matt', 'plates'), WORN = mat('worn', 'trousers'), BELT = 0.1; // m above the hips, where the trousers end
const CHEST = 0.007; // m the chest panel lies above the suit, whose folds stay under it

// ---- trunk: one skin over two bones, in the pelvis' space, straight up from the hip joints to the neck ----
const TRUNK = [ // y, half width, half depth, depth centre
  [-0.092, 0, 0, -0.03], [-0.088, 0.09, 0.07, -0.03], [-0.06, 0.15, 0.115, -0.03], [-0.015, 0.178, 0.137, -0.028], [0.04, 0.181, 0.137, -0.02], [0.095, 0.168, 0.126, -0.007], [0.15, 0.158, 0.119, 0.002],
  [0.205, 0.16, 0.12, 0.002], [0.26, 0.171, 0.127, -0.003], [0.315, 0.187, 0.134, -0.009], [0.37, 0.199, 0.134, -0.016], [0.42, 0.203, 0.125, -0.022], [0.455, 0.197, 0.113, -0.026], [0.483, 0.18, 0.102, -0.027],
  [0.503, 0.144, 0.093, -0.022], [0.52, 0.108, 0.083, -0.013], [0.535, 0.08, 0.072, -0.004], [0.55, 0.066, 0.063, 0.002], [0.575, 0.06, 0.058, 0.006], [0.577, 0, 0, 0.006],
];
const steps = (from, to, n) => Array.from({ length: n }, (_, i) => mix(from, to, i / n)), LEVELS = [-0.092, -0.088, -0.076, ...steps(-0.06, 0.03, 5), ...steps(0.03, 0.2, 15), ...steps(0.2, 0.46, 12), ...steps(0.46, 0.55, 8), 0.55, 0.575]; // its rings, closest where the waist folds and round the neck
const trunk = profile(TRUNK), share = waist;
const PULLS = [ // where the leather is pulled and pushed about: [height, angle from the middle of the back, ...] on both sides alike
  [0.372, 0.98, 0.006, 0.011, 0.5, 0.13], [0.322, 0.92, 0.005, 0.012, 0.55, 0.15], [0.268, 1.0, 0.0045, 0.011, 0.5, 0.12], // from the armpits down across the back
  [0.128, 0.95, 0.005, 0.011, 0.5, -0.05], [0.083, 0.85, 0.006, 0.011, 0.55, -0.07], [0.165, 1.2, 0.004, 0.012, 0.45, -0.03], // the waist
  [0.02, 1.2, 0.007, 0.01, 0.42, 0.07], [-0.024, 0.95, 0.006, 0.01, 0.4, 0.1], // the hip
  [0.385, 2.15, 0.006, 0.011, 0.45, 0.16], [0.335, 2.05, 0.005, 0.012, 0.45, 0.13], [0.2, 2.4, 0.004, 0.013, 0.5, 0.05], // from the armpits across the chest
].flatMap(([y, d, depth, wide, reach, slant]) => [1, -1].map((s) => [y + 0.006 * s, BACK + s * d, depth * (1.35 + 0.2 * s), wide, reach, s * slant])).concat([
  [0.426, BACK + 0.15, 0.0045, 0.01, 0.55, 0.012], [0.336, BACK + 0.42, 0.0036, 0.012, 0.42, 0.13], [0.292, BACK - 0.36, 0.004, 0.012, 0.42, -0.1], [0.258, BACK + 0.2, 0.0034, 0.011, 0.5, 0.05], // under the number
]), COARSE = folds(PULLS), SOFT = folds(PULLS, 1.9);
let pull = COARSE;
/** What the trunk sees of the sky: less in the folds, under the arms and under the helmet. */
const open = (y, a) => inFold(pull(y, a)) * (1 - 0.4 * hump(y, 0.36, 0.08) * abs(cos(a)) ** 3) * (1 - 0.35 * sstep(0.48, 0.55, y));
function trunkLift(y, a) {
  const side = (w, v) => near(a, w - v, 0.36) + near(a, w + v, 0.36);
  return 0.013 * hump(y, -0.025, 0.05) * side(BACK, 0.55) - 0.007 * near(a, BACK, 0.16) * (1 - sstep(0.02, 0.06, y)) // the seat
    + 0.009 * hump(y, 0.365, 0.05) * side(FRONT, 0.55) - 0.004 * near(a, FRONT, 0.14) * zone(y, 0.28, 0.43, 0.03) // chest
    + 0.011 * hump(y, 0.375, 0.065) * side(BACK, 0.72) - 0.02 * hump(y, 0.512, 0.024) * near(a, BACK, 0.8) // shoulder blades, and room for the helmet at the nape
    - 0.008 * (hump(y, 0.052 + 0.02 * cos(a), 0.012) + 0.8 * hump(y, 0.108 - 0.03 * cos(a), 0.013) + 0.6 * hump(y, 0.165 + 0.022 * cos(a), 0.014)) * near(a, FRONT, 0.75) // the leather folds in front of a bent waist
    + pull(y, a) + 0.0016 * sin(y * 78 + 2.6 * sin(a * 2 + 0.7)) * sin(a * 3 + y * 13); // and is nowhere quite smooth
}
const trunkAt = (y, a) => around(trunk(y), a, SQUARE, 0, trunkLift(y, a));
/** The trunk as a surface for panels: [angle, height]. */
function onTrunk([a, y]) {
  const p = trunkAt(y, a), n = norm(cross(sub(trunkAt(y + 0.004, a), p), sub(trunkAt(y, a + 0.02), p)));
  return [p, n];
}
onTrunk.point = ([a, y]) => trunkAt(y, a);
/** Name and number on the chest and the back: write(text, x, foot, height, weight, how far off, behind). section, surface: of what they are on. */
const writer = (g, fine, section, surface) => (text, x, y0, height, weight, up, behind) => {
  const angle = (x, y) => { const a = acos(power(x / section(y)[1], 1 / SQUARE)); return behind ? TAU - a : a; }; // where it is x wide
  letters(g, text, height, weight, (u, v) => { const [p, n] = surface([angle(behind ? x - u : x + u, y0 + v), y0 + v]); return [add(p, mul(n, up)), n]; }, fine > 1 ? 0.0075 : fine ? 0.012 : 0.04);
};

export function addTrunk(g, fine) {
  pull = fine > 1 ? SOFT : COARSE;
  const top = shapeOf('top'), legs = shapeOf('legs'), long = legs === 'suit', below = long ? TROUSERS.LEATHER : CLOTH[legs], low = (y) => (long || y > 0.105 ? y : 0.105 + (y - 0.105) * 0.1); // where the jacket's panels end: over leather trousers they go on, else at its waistband
  const { name, number } = LIVERY, wide = fit(number, '45', 1.25), small = fit(name, 'MOTARD', 1.4), tiny = fit(name, 'MOTARD');
  const on = { share: (p) => share(p[1]), open: ([a, y]) => open(y, a) }, more = fine ? 2 : 1, lay = (m, rows, nu, nv, up, o) => { g.set(m); panel(g, onTrunk, rows, nu, nv, up, { ...on, ...o }); };
  g.casts(true).bone(BONE.pelvis, BONE.torso);
  const SEG = fine > 1 ? 112 : fine ? 48 : 36, levels = fine > 1 ? [-0.092, ...steps(-0.09, 0.575, 74), 0.575] : fine ? LEVELS.flatMap((y, i) => (i && y - LEVELS[i - 1] > 0.0099 ? [(y + LEVELS[i - 1]) / 2, y] : [y])) : LEVELS, body = (list, end) => loft(g, 'y', list.map(trunk).concat([end]), SEG, (y) => (y > 0.53 ? RUBBER : y > BELT && top === 'suit' ? LEATHER : below), { e: SQUARE, share, lift: trunkLift, open });
  const saddle = () => { if (long) for (const s of [-1, 1]) { const b = (d, y) => [(s > 0 ? BACK - TAU : BACK) + s * d, y]; lay(WORN, [[b(0.02, 0.022), b(1.05, 0.008)], [b(0.02, -0.018), b(1.02, -0.022)], [b(0.02, -0.055), b(0.8, -0.055)]], 5 * more, 4 * more, 0.0045); } }; // seat, polished
  if (top !== 'suit') { // only what the shirt leaves of it, and a little more
    body(levels.filter((y) => y < 0.15), [0.151, 0, 0, 0]);
    g.casts(false); saddle();
    const { section, surface } = addShirt(g, fine, top), write = writer(g, fine, section, surface), down = top === 'hoodie' ? 0.05 : 0; // clear of the hood
    g.bone(BONE.torso).set(mat('ink', 'backNumber')); write(number, 0, 0.292 - down, 0.134 * wide, 0.0235 * wide, 0.0025, true);
    g.set(mat('ink', 'backName')); write(name, 0, 0.25 - down, 0.028 * small, 0.0054 * small, 0.0025 + down / 20, true); write(name, 0, 0.34, 0.03 * tiny, 0.0058 * tiny, 0.0022);
    return;
  }
  body(levels, TRUNK.at(-1));
  if (!long) loft(g, 'y', [[0.08, -0.004], [0.081, 0.0055], [0.086, 0.0075], [0.112, 0.0075], [0.117, 0.0055], [0.118, -0.004]].map(([y, h]) => { const [at, w, d, c] = trunk(y); return [at, w + h, d + h, c]; }), SEG, STRETCH, { e: SQUARE, share, lift: trunkLift, open }); // waistband
  // standing collar, open at the top and lower in front
  const COLLAR = [[0.512, 0.098, 0.09], [0.53, 0.087, 0.081], [0.552, 0.081, 0.077], [0.566, 0.079, 0.0755], [0.57, 0.076, 0.073], [0.566, 0.073, 0.07], [0.54, 0.071, 0.068]], N = fine > 1 ? 64 : 26;
  skin(g, dense(COLLAR, fine).map(([y, w, d]) => Array.from({ length: N }, (_, j) => {
    const a = (j + 0.5) / N * TAU; return [w * cos(a), y - 0.012 * sin(a), 0.001 + d * sin(a)];
  })), (i) => (i > (fine > 1 ? 3 : 1) ? STRETCH : LEATHER), () => 1);
  g.casts(false);

  const ribbed = (rows, nu, n) => lay(STRETCH, rows, nu * more, 3 * n, 0.0022, fine > 1 ? { sewn: { ribs: round(n * 2.4) } } : { more: (u, v) => 0.0034 * abs(sin(v * n * PI)) }); // three rows a rib: two would shade flat
  for (const s of [-1, 1]) {
    const f = (d, y) => [FRONT - s * d, low(y)], b = (d, y) => [(s > 0 ? BACK - TAU : BACK) + s * d, low(y)]; // d: the angle away from the middle, to the rider's left for s = 1
    lay(PANEL, [[f(1.2, -0.01), f(1.95, -0.02)], [f(1.24, 0.06), f(1.9, 0.06)], [f(1.32, 0.14), f(1.84, 0.14)], [f(1.32, 0.22), f(1.86, 0.22)], [f(1.22, 0.3), f(1.96, 0.3)], [f(1.28, 0.37), f(1.93, 0.37)], [f(1.45, 0.43), f(1.72, 0.43)]], ...(fine ? [8, 36] : [5, 12]), 0.0036, { edge: PIPING }); // flank
    ribbed([[f(0.46, 0.05), f(1.16, 0.04)], [f(0.5, 0.14), f(1.24, 0.14)], [f(0.62, 0.225), f(1.24, 0.25)]], 4, 9); // belly
    lay(PANEL, [[f(0.2, 0.292), f(0.62, 0.268), f(1.04, 0.29)], [f(0.17, 0.36), f(0.6, 0.35), f(1.02, 0.36)], [f(0.17, 0.43), f(0.62, 0.436), f(0.92, 0.42)]], 6, 5, CHEST, { edge: PIPING, sewn: { holes: true } }); // chest
    lay(PANEL, [[f(1.4, 0.462), b(0.72, 0.462)], [f(1.4, 0.485), b(0.64, 0.485)], [f(1.4, 0.508), b(0.54, 0.508)]], 6 * more, 5, 0.004); // yoke over the shoulder
    ribbed([[b(0.7, 0.26), b(1.12, 0.26)], [b(0.76, 0.35), b(1.1, 0.35)], [b(0.7, 0.45), b(1.0, 0.45)]], 3, 8); // behind the shoulder blade
    ribbed([[b(0.32, 0.04), b(1.2, 0.03)], [b(0.44, 0.13), b(1.285, 0.13)], [b(0.57, 0.205), b(1.265, 0.225)]], 4, 8); // lumbar, up to the flank: a strip of the suit between them would break into dots a few metres away
  }
  saddle();
  // back protector: a leather field for the number, and hard plates that overlap like shingles down to the tail bone
  const B = (d, y) => [BACK + d, low(y)];
  lay(LEATHER, [[B(-0.24, 0.05), B(0.24, 0.05)], [B(-0.36, 0.14), B(0.36, 0.14)], [B(-0.52, 0.235), B(0.52, 0.235)], [B(-0.68, 0.31), B(0.68, 0.31)], [B(-0.68, 0.39), B(0.68, 0.39)], [B(-0.54, 0.45), B(0.54, 0.45)]], 8 * more, fine ? 34 : 12, 0.005, { edge: PIPING });
  for (let i = 0; i < (long ? 5 : 3); i++) {
    const y = 0.236 - i * 0.036, w = 0.33 - i * 0.028;
    lay(PLATE, [[B(-w, y), B(0, y - 0.01), B(w, y)], [B(-w * 0.8, y - 0.033), B(0, y - 0.046), B(w * 0.8, y - 0.033)]], 4 * more, 2 * more, 0.0085, { more: (u, v) => 0.006 * v });
  }
  lay(ARMOUR, [[B(-0.36, 0.447), B(0, 0.436), B(0.36, 0.447)], [B(-0.42, 0.474), B(0, 0.47), B(0.42, 0.474)], [B(-0.34, 0.494), B(0, 0.498), B(0.34, 0.494)]], 6, 5, 0.006, { more: (u, v) => 0.012 * sin(v * PI) * sin(u * PI) }); // hump at the nape

  // zip with its flap
  const ZIP = mat('bright', 'zip');
  if (fine > 1) { // its teeth, and the slider with its tab
    lay(ZIP, [low(0.075), 0.3, 0.515].map((y) => [[FRONT + 0.02, y], [FRONT + 0.085, y]]), 0, 0, 0.003, { sewn: { ribs: 120, hard: true } });
    const a = FRONT + 0.062, hang = (y, h, ...size) => g.set(ZIP).in(upon(add(trunkAt(y, a), mul(onTrunk([a, y])[1], h)), a), () => chip(g, ...size));
    g.bone(BONE.torso); hang(0.5, 0.006, 0.01, 0.014, 0.006); hang(0.482, 0.008, 0.006, 0.026, 0.0025); g.bone(BONE.pelvis, BONE.torso);
  } else g.set(ZIP).tube(Array.from({ length: 16 }, (_, i) => { const [p, n] = onTrunk([FRONT + 0.05, low(0.075) + i / 15 * (0.515 - low(0.075))]); return add(p, mul(n, 0.002)); }), 0.0028, { n: 1, seg: 5, wt: (t) => share(0.075 + t * 0.44) });
  lay(LEATHER, [[B(PI - 0.13, 0.07), B(PI + 0.03, 0.07)], [B(PI - 0.13, 0.3), B(PI + 0.03, 0.3)], [B(PI - 0.17, 0.515), B(PI + 0.05, 0.515)]], 2, 16, 0.0042, { edge: PIPING });

  g.bone(BONE.torso).set(PANEL);
  panel(g, ([a, y]) => [[0.084 * cos(a), y - 0.012 * sin(a), 0.001 + 0.08 * sin(a)], [cos(a), 0, sin(a)]], [[[FRONT - 0.3, 0.533], [FRONT + 0.3, 0.533]], [[FRONT - 0.3, 0.553], [FRONT + 0.3, 0.553]]], 4, 1, 0.003); // collar tab
  const write = writer(g, fine, trunk, onTrunk);
  g.set(mat('print', 'backNumber')); write(number, 0, 0.296, 0.128 * wide, 0.0225 * wide, fine ? 0.0064 : 0.0078, true);
  g.set(mat('print', 'backName')); write(name, 0, 0.255, 0.027 * small, 0.0052 * small, fine ? 0.0064 : 0.0072, true); write(name, 0.085, 0.395, 0.013 * tiny, 0.0027 * tiny, CHEST + 0.0014);
}
