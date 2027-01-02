// What the rider wears instead of the race suit, sewn from the cuts in clothes.js, and the arms and legs that show then.
// Axes and bones as in rider-body.js and rider-limbs.js.
import { add, cross, mix, mul, norm, sstep, steps, sub, TAU } from './builder.js';
import { BONE } from './bones.js';
import { BARE, LONG, SHIRTS, TROUSERS } from './clothes.js';
import { mat } from './look.js';
import { BACK, FOREARM, FRONT, SQUARE, THIGH, UPPER_ARM, around, cut, folds, hump, inFold, loft, near, on, panel, plate, profile, seam, skin, waist, zone } from './rider-skin.js';

const { abs, cos, max, PI, sin } = Math;
const COTTON = mat('cotton', 'jacket'), RIBBED = mat('cloth', 'ribs'), HOOD = mat('cotton', 'hood'), SKIN = mat('skin', 'skin'), DENIM = mat('denim', 'trousers'), DRILL = mat('cotton', 'trousers');
/** What the trousers are made of, for the seat of them in rider-body.js. */
export const CLOTH = { shorts: DRILL, jeans: DENIM };
/** Blood under the skin: k(x, y, z) is how much of it shows there, 0 to 1. */
const blush = (g, k) => g.tint((c, x, y, z) => { const t = k(x, y, z); return c & 0xff0000 | (c >> 8 & 255) * (1 - 0.2 * t) << 8 | (c & 255) * (1 - 0.24 * t); });

/** Skin on two bones falls in where a joint bends: so the point of an elbow or a knee is rounder than it would be on a straight limb, r its depth there, and a ball in it shows when it bends all the way. */
const point = (y, a, at, r) => 0.34 * r * hump(y, at, 0.06) * near(a, FRONT, 1.25);
const joint = (g, at, list, look, seg) => { const [, w, h, c] = profile(list)(at), r = g.fine > 1 && look === SKIN ? 0.84 : 0.89; g.casts(false); loft(g, 'y', steps(-PI / 2, PI / 2, 10).map((t) => [at + r * h * sin(t), r * w * max(cos(t), 0), r * h * max(cos(t), 0), c]), seg, look); };

// ---- the trunk ----
/** The shirt from its hem to the neck. Returns what a print on it needs: its sections, and its surface as [angle, height] to a point and a normal. */
export function addShirt(g, fine, kind) {
  const { body, hem: [level, tip], drape, creases, band = 0 } = SHIRTS[kind], section = profile(body), far = 0.2, hooded = kind === 'hoodie';
  const pull = folds(creases.flatMap(([y, d, depth, wide, reach, slant]) => [1, -1].map((s) => [y + 0.007 * s, BACK + s * d, depth * (1 + 0.2 * s), wide, reach, s * slant])), fine > 1 ? 1.4 : 1);
  const lift = (y, a) => pull(y, a) + drape * (1 - sstep(-0.02, 0.26, y)) * (0.6 * sin(a * 6 + 1.7) + 0.4 * sin(a * 11 + y * 30)) + 0.0014 * sin(y * 62 + 2.6 * sin(a * 2 + 0.7)) * sin(a * 3 + y * 13)
    + 0.006 * hump(y, 0.365, 0.05) * (near(a, FRONT - 0.55, 0.36) + near(a, FRONT + 0.55, 0.36)) + 0.007 * hump(y, 0.375, 0.065) * (near(a, BACK - 0.72, 0.36) + near(a, BACK + 0.72, 0.36)) // chest and shoulder blades
    - 0.018 * hump(y, 0.512, 0.024) * near(a, BACK, 0.8); // room for the helmet at the nape
  const at = (y, a, h = 0) => around(section(y), a, SQUARE, 0, lift(y, a) + h), foot = (a) => level + tip * sin(a) + 0.004 * sin(a * 3 + 1);
  const top = (a) => 0.533 - (hooded ? 0 : 0.03) * max(sin(a), 0) ** 2; // the neckline, lower in front
  const height = (v, a) => (v > 0.46 ? mix(0.46, top(a), (v - 0.46) / 0.08) : v + foot(a) * (1 - sstep(0, far, v))); // v: from the hem up; higher than `far` it is nearly the height itself
  const surface = ([a, y]) => { const p = at(y, a); return [p, norm(cross(sub(at(y + 0.004, a), p), sub(at(y, a + 0.02), p)))]; };
  // from the inside round the hem and up; [v, how far off the skin of the shirt]
  const rows = [[0.07, -0.02], [0.004, -0.005], [0, -0.002], [0.003, 0], [0.013, 0], [0.0165, band ? 0 : -0.0012], [0.02, 0], ...steps(0.032, far, fine > 1 ? 20 : fine ? 14 : 9).slice(0, -1).map((v) => [v, 0]), ...steps(far, 0.46, fine > 1 ? 30 : fine ? 24 : 14).slice(0, -1).map((v) => [v, 0]), ...steps(0.46, 0.54, 8).map((v) => [v, 0])];
  const seg = fine > 1 ? 112 : fine ? 48 : 36, turn = (j) => (j + 0.5) / seg * TAU;
  g.casts(true).bone(BONE.pelvis, BONE.torso);
  const deep = rows.map(([v]) => Array.from({ length: seg }, (_, j) => pull(height(v, turn(j)), turn(j))));
  skin(g, rows.map(([v, h]) => Array.from({ length: seg }, (_, j) => at(height(v, turn(j)), turn(j), h))), (i) => (rows[i + 1][0] <= band ? RIBBED : COTTON), (i, j) => waist(height(rows[i][0], turn(j))),
    (i, j) => { const y = height(rows[i][0], turn(j)), a = turn(j); return i < 2 ? 0.25 : inFold(deep[i][j]) * (1 - 0.4 * hump(y, 0.36, 0.08) * abs(cos(a)) ** 3) * (1 - 0.35 * sstep(0.48, 0.55, y)); }, (i, j) => deep[i][j % seg]);
  // the neck, from the collarbones up, and the collar: a ribbed band along the neckline
  loft(g, 'y', [[0.46, 0.15, 0.08, -0.02], [0.485, 0.125, 0.077, -0.016], [0.502, 0.092, 0.071, -0.009], [0.52, 0.069, 0.065, -0.002], [0.555, 0.0585, 0.0565, 0.004], [0.577, 0.056, 0.055, 0.006], [0.578, 0, 0, 0.006]], fine > 1 ? 56 : fine ? 28 : 20, SKIN, { share: () => 1, open: (y) => 1 - 0.55 * sstep(0.505, 0.57, y) });
  if (!hooded) skin(g, [[-0.02, 0.0004], [-0.0185, 0.003], [-0.01, 0.0038], [0.001, 0.003], [0.003, 0], [0, -0.003], [-0.02, -0.004]].map(([y, h]) => Array.from({ length: seg }, (_, j) => at(top(turn(j)) + y, turn(j), h))), () => RIBBED, () => 1, (i) => (i > 4 ? 0.5 : 1));
  else hood(g, section, at, fine);
  g.casts(false);
  if (hooded) {
    const lie = { share: (p) => waist(p[1]) }, up = (d, y) => [FRONT - d, y];
    g.set(mat('cotton', 'pocket')); // for both hands, on the belly
    panel(g, surface, [[up(-0.66, 0.105), up(0.66, 0.105)], [up(-0.67, 0.15), up(0.67, 0.15)], [up(-0.6, 0.195), up(0.6, 0.195)], [up(-0.4, 0.245), up(0.4, 0.245)]], fine ? 14 : 8, fine ? 10 : 6, 0.0065, { ...lie, edge: RIBBED });
    for (const s of [-1, 1]) { // the cords, each with a knot
      const line = [[0.22, 0.5], [0.25, 0.488], [0.255, 0.465], [0.235, 0.435], [0.24 + 0.02 * s, 0.4 - 0.01 * s]].map(([d, y]) => { const [p, n] = surface([FRONT - s * d, y]); return add(p, mul(n, y > 0.48 ? 0.0135 : 0.0035)); }), end = line.at(-1);
      g.set(mat('cloth', 'cords')).tube(line, 0.0026, { n: 3, seg: 6, wt: () => 1 });
      g.tube([add(end, [0, 0.004, 0]), add(end, [0, -0.002, 0.0005]), add(end, [0, -0.012, 0.001])], [0.003, 0.0048, 0.0032], { n: 2, seg: 7, wt: () => 1 });
    }
  }
  return { section, surface };
}
/** The hood, thrown back: open towards the helmet, it goes round the neck and hangs down between the shoulder blades in two folds. */
function hood(g, section, at, fine) {
  const n = fine > 1 ? 96 : fine ? 48 : 32;
  // on the shirt: [half its width, and how much more behind; its height at the sides, behind and in front; how far off the shirt, and how much more behind]
  const LIE = [[0.108, 0.012, 0.521, 0.503, 0.507, 0.015, 0.018], [0.114, 0.022, 0.517, 0.482, 0.503, 0.0155, 0.024], [0.117, 0.024, 0.514, 0.46, 0.5, 0.0145, 0.019], [0.119, 0.029, 0.512, 0.441, 0.497, 0.0135, 0.023], [0.12, 0.028, 0.51, 0.42, 0.494, 0.012, 0.023], [0.12, 0.024, 0.508, 0.402, 0.491, 0.0095, 0.016], [0.119, 0.02, 0.506, 0.389, 0.489, 0.007, 0.009], [0.114, 0.014, 0.509, 0.402, 0.493, -0.004, 0]];
  const ring = (j) => {
    const a = (j + 0.5) / n * TAU, b = max(-sin(a), 0) ** 0.8, f = max(sin(a), 0) ** 1.5, dent = near(a, BACK, 0.22), away = (r, y) => [r * cos(a), y - 0.03 * f ** 2, 0.92 * r * sin(a)], soft = 0.0025 * sin(a * 5 + 1) * b;
    return [away(0.066, 0.49), away(0.073 + 0.02 * b, 0.507), away(0.08 + 0.028 * b, 0.527), away(0.0865 + 0.032 * b + soft, 0.5365 + 0.004 * b), away(0.0955 + 0.036 * b + soft, 0.5345 + 0.002 * b), // inside, and over the edge
      ...LIE.map(([w, wider, side, back, front, off, more], i) => {
        const y = mix(mix(side, back, b), front, f), across = (w + wider * b) * abs(cos(a)), turned = Math.acos(Math.min(1, across / section(y)[1]) ** (1 / SQUARE)), up = cos(a) < 0 ? PI - turned : turned;
        const far = off + more * b * (1 - 0.3 * dent) + soft * (i % 2 ? 1 : -1), p = at(y, sin(a) < 0 ? -up : up, far);
        p[1] += 0.8 * far * abs(cos(a)); // at() goes sideways only, and a shoulder is flat on top
        return p;
      })];
  };
  const rings = Array.from({ length: n }, (_, j) => ring(j));
  skin(g, rings[0].map((_, i) => rings.map((r) => r[i])), () => HOOD, () => 1, (i) => [0.25, 0.35, 0.6, 1, 1, 1, 1, 0.8, 1, 1, 0.9, 0.7, 0.45][i]);
}

// ---- the arms ----
export function addSleeve(g, side, out, fine, kind) {
  const { arm, cuts, armCreases, cuff, short } = SHIRTS[kind], E = UPPER_ARM, to = (k) => FRONT + out * k, bones = [BONE['upperArm' + side], BONE['foreArm' + side]], seg = fine > 1 ? 52 : fine ? 26 : 16;
  const creases = folds(armCreases.map(([y, k, ...more]) => [y, to(k), ...more]), fine > 1 ? 1.4 : 1), how = {
    share: (y) => (short ? 0 : sstep(E - 0.05, E + 0.05, y)), open: (y, a) => mix(1, inFold(creases(y, a)), 0.55) * (1 - 0.35 * near(a, to(PI), 0.9) * sstep(0.2, 0.05, y)),
    lift: (y, a) => creases(y, a) + (short ? 0 : point(y, a, E, 0.048)) + 0.0016 * sin(y * 70 + 2 * sin(a + 1)) * sin(a * 2 + y * 21) + 0.003 * hump(y, 0.085, 0.05) * near(a, to(0), 0.8) + 0.005 * near(a, to(-PI / 2), 1) * zone(y, 0.07, E + 0.08, 0.04), // hangs a little
  };
  g.casts(true).bone(...bones);
  if (short) {
    bareArm(g, side, out, fine);
    g.casts(true).bone(bones[0]);
    const end = arm.at(-1), inside = [...(fine > 1 ? [[end[0] + 0.0012, end[1] - 0.0008, end[2] - 0.0008, 0], [end[0] + 0.0008, 0.0735, 0.0745, 0]] : []), [end[0] - 0.003, 0.0735, 0.0745, 0], [0.12, 0.06, 0.063, 0], [0.105, 0.04, 0.045, 0]];
    loft(g, 'y', [...cut(arm, cuts, fine > 1 && 2).slice(0, -1), ...inside], seg, COTTON, { ...how, share: undefined, lift: (y, a) => how.lift(y, a) - 0.0012 * hump(y, 0.1605, 0.002), open: undefined });
    return;
  }
  loft(g, 'y', cut(arm, cuts, fine > 1 && 2), seg, (y) => (y > cuff ? RIBBED : COTTON), how);
  joint(g.bone(bones[1]), E, arm, COTTON, seg);
}
function bareArm(g, side, out, fine) {
  const E = UPPER_ARM, to = (k) => FRONT + out * k, bones = [BONE['upperArm' + side], BONE['foreArm' + side]];
  const lines = folds([[E - 0.002, to(PI), 0.004, 0.006, 0.9, 0], [E + 0.014, to(PI + 0.2), 0.0025, 0.006, 0.8, 0.01], [E + 0.2, to(PI), 0.0015, 0.004, 1, 0]]), how = {
    share: (y) => sstep(E - 0.05, E + 0.05, y), open: (y, a) => 1 - 0.55 * sstep(0.17, 0.1, y),
    lift: (y, a) => lines(y, a) + point(y, a, E, 0.0385) + 0.005 * hump(y, 0.13, 0.055) * near(a, to(PI), 0.6) + 0.004 * hump(y, 0.1, 0.05) * near(a, to(0.35), 0.5) - 0.0022 * hump(y, 0.15, 0.07) * (near(a, to(1.75), 0.3) + near(a, to(-1.75), 0.3)) // both muscles, and the lines between them
      + 0.004 * hump(y, E + 0.052, 0.04) * near(a, to(1.9), 0.6) + 0.003 * hump(y, E + 0.06, 0.05) * near(a, to(-1.7), 0.6) - 0.0015 * hump(y, E + 0.1, 0.06) * near(a, to(0.75), 0.25) // the forearm
      + 0.004 * hump(y, E - 0.006, 0.014) * near(a, FRONT, 0.45) - 0.002 * hump(y, E - 0.002, 0.02) * (near(a, to(1), 0.25) + near(a, to(-1), 0.25)) // the point of the elbow
      + 0.0025 * hump(y, E + 0.204, 0.011) * near(a, to(-0.9), 0.35), // and the bone at the wrist
  };
  blush(g, (x, y) => 0.7 * hump(y, E, 0.035) + 0.25 * sstep(E + 0.08, E + 0.24, y));
  g.casts(true).bone(...bones);
  loft(g, 'y', cut(BARE.arm, BARE.armCuts, fine > 1 && 2), fine > 1 ? 52 : fine ? 26 : 18, SKIN, how);
  joint(g.bone(bones[1]), E, BARE.arm, SKIN, fine ? 26 : 18);
  g.tint();
}

// ---- the legs ----
export function addTrouserLeg(g, side, out, fine, kind, long) {
  const { leg, cuts, creases: list, short } = TROUSERS[kind], K = THIGH, to = (k) => FRONT - out * k, inner = to(-PI / 2), outer = to(PI / 2), under = to(-0.75 * PI), look = CLOTH[kind], seg = fine > 1 ? 60 : fine ? 32 : 20;
  const over = !short && long && LONG[kind], cutOut = (over ? [...leg.filter(([y]) => y < over.from), ...over.leg] : leg).map(([y, w, h, c, x = 0]) => [y, w, h, c, out * x]), creases = folds(list.map(([y, k, ...more]) => [y, to(k), ...more]), fine > 1 ? 1.4 : 1), how = {
    share: (y) => (short ? 0 : sstep(K - 0.05, K + 0.05, y)), open: (y, a) => inFold(creases(y, a)) * (1 - 0.45 * near(a, inner, 0.9)),
    lift: (y, a) => creases(y, a) + (short ? 0 : point(y, a, K, 0.05)) + 0.0016 * sin(y * 60 + 2 * sin(a + 2)) * sin(a * 2 + y * 17)
      - 0.007 * near(a, inner, 0.8) * zone(y, -0.02, 0.36, 0.05) - 0.03 * near(a, under, 0.75) * zone(y, -0.05, 0.2, 0.05) // pressed flat against the seat
      - 0.006 * near(a, to(-0.95), 0.45) * zone(y, 0.09, 0.34, 0.04) + (short ? 0.006 * near(a, to(2.4), 0.7) * sstep(0.2, 0.3, y) + 0.004 * sstep(0.18, 0.33, y) * sin(a * 5 + 1) : 0), // beside the tank; and where it hangs free
  }, cloth = on(cutOut, how);
  if (short) {
    bareLeg(g, side, out, fine);
    g.casts(true).bone(BONE['thigh' + side]);
    const [y, w, h, c, x] = cutOut.at(-1), inside = [...(fine > 1 ? [[y + 0.0014, w - 0.0014, h - 0.0014, c, x], [y + 0.001, w - 0.004, h - 0.004, c, x]] : []), [y - 0.003, w - 0.005, h - 0.005, c, x], [0.27, w - 0.017, h - 0.017, c, x / 2], [0.25, 0.055, 0.06, 0.002, 0]];
    loft(g, 'y', [...cut(cutOut, cuts, fine > 1 && 2).slice(0, -1), ...inside], seg, look, { ...how, share: undefined, open: undefined, lift: (at, a) => how.lift(at, a) - 0.0013 * hump(at, 0.3185, 0.002) });
    g.casts(false);
    for (const [from, to_, thick, grow] of [[0.165, 0.285, 0.007, 0], [0.155, 0.196, 0.0105, 0.03]]) plate(g, cloth, [[from, to(PI / 2 + 0.12), 0.5 + grow], [to_, to(PI / 2 + 0.12), 0.5 + grow]], thick, look, { n: 6, seg: 6, bevel: 0.002 }); // a pocket on the side, with its flap
    return;
  }
  const rings = over ? [...cut(cutOut.slice(0, -3), [...cuts.filter((y) => y < over.from), ...steps(over.from, over.leg.at(-4)[0], 11)], fine).slice(0, -1), ...cutOut.slice(-3)] : cut(cutOut, cuts, fine);
  g.tint((c, x, y, z) => { const t = 0.14 * sstep(0.02, 0.07, z) * zone(y, 0.1, K + 0.06, 0.06) * (0.75 + 0.25 * sin(y * 90 + x * 40)), lift = (v) => v + (235 - v) * t | 0; return lift(c >> 16 & 255) << 16 | lift(c >> 8 & 255) << 8 | lift(c & 255); }); // washed out over thigh and knee
  g.casts(true).bone(BONE['thigh' + side], BONE['shin' + side]);
  loft(g, 'y', rings, seg, look, how);
  joint(g.bone(BONE['shin' + side]), K, cutOut, look, seg);
  g.tint().bone(BONE['thigh' + side], BONE['shin' + side]);
  seam(g, rings.filter(([y]) => y > 0.004 && y < K + 0.12), outer, look, fine && mat('matt', 'trouserSeams'), how);
}
function bareLeg(g, side, out, fine) {
  const K = THIGH, to = (k) => FRONT - out * k, bones = [BONE['thigh' + side], BONE['shin' + side]];
  const lines = folds([[K - 0.004, to(PI), 0.005, 0.008, 0.9, 0], [K + 0.016, to(PI + 0.2), 0.003, 0.007, 0.8, 0.01]]), how = {
    share: (y) => sstep(K - 0.05, K + 0.05, y), open: (y, a) => 1 - 0.55 * sstep(0.36, 0.29, y),
    lift: (y, a) => lines(y, a) + point(y, a, K, 0.06) - 0.007 * near(a, to(-PI / 2), 0.8) * sstep(0.36, 0.3, y)
      + 0.0045 * hump(y, K - 0.006, 0.021) * near(a, FRONT, 0.36) - 0.003 * hump(y, K - 0.004, 0.026) * (near(a, to(0.85), 0.24) + near(a, to(-0.85), 0.24)) + 0.0025 * hump(y, K + 0.045, 0.012) * near(a, FRONT, 0.22) // the kneecap between its hollows, and where its sinew ends
      + 0.0055 * hump(y, 0.345, 0.032) * near(a, to(-0.8), 0.35) + 0.004 * hump(y, 0.325, 0.032) * near(a, to(0.8), 0.35) // the muscles over the knee
      + 0.005 * hump(y, K + 0.105, 0.05) * near(a, to(PI - 0.5), 0.45) + 0.006 * hump(y, K + 0.115, 0.055) * near(a, to(PI + 0.5), 0.45) - 0.002 * hump(y, K + 0.13, 0.07) * near(a, BACK, 0.16) // both halves of the calf
      + 0.0025 * near(a, to(-0.25), 0.2) * zone(y, K + 0.07, K + 0.32, 0.03), // and the edge of the shin
  };
  blush(g, (x, y) => 0.75 * hump(y, K, 0.045));
  g.casts(true).bone(...bones);
  loft(g, 'y', cut(BARE.leg, BARE.legCuts, fine > 1 && 2), fine > 1 ? 56 : fine ? 30 : 20, SKIN, how);
  joint(g.bone(bones[1]), K, BARE.leg, SKIN, fine ? 30 : 20);
  g.tint();
}
