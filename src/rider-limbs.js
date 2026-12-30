// The rider's arms and legs: sleeves with cups, gloves, knee sliders and motocross boots, on twelve bones.
// Limbs run from their joint at the origin along +Y; +Z is the front (kneecap, point of the elbow). A leg's outer side is -X on the left and +X on the right.
import { curve, rpoly, sstep, steps, mm, Tr, Rx, Ry, Rz, rad } from './builder.js';
import { BONE } from './bones.js';
import { mat } from './look.js';
import { JACKET, TROUSERS, FRONT, BACK, around, dust, folds, inFold, loft, profile, seam, skin, hump, near, turn, zone } from './rider-skin.js';

const { sin, cos, PI, min, max, abs, ceil, round } = Math;
export const THIGH = 0.43, SHIN = 0.43, UPPER_ARM = 0.29, FOREARM = 0.25;
const GLOVE = mat('leather', 'gloves'), GLOVE_PANEL = mat('leather', 'glovePanels'), GLOVE_ARMOUR = mat('paint', 'gloveArmour'), PALM = mat('rubber', 'palms');
const SOLE = mat('matt', 'soles'), WELT = mat('matt', 'welts'), BOOT = mat('leather', 'boots'), GAITER = mat('leather', 'gaiters'), PLASTIC = mat('satin', 'bootPanels'), GUARD = mat('satin', 'bootPlates'), STRAP = mat('rubber', 'straps'), BUCKLE = mat('bright', 'buckles');

// ---- tools ----
/** Sections at chosen positions between the two ends: rings where something happens, none where the leather is flat; with `fine` never more than 13 mm apart. */
const cut = (list, ys, fine) => {
  const close = fine ? ys.flatMap((y, i) => (i ? steps(ys[i - 1], y, ceil((y - ys[i - 1]) / 0.0135)).slice(1) : [y])) : ys;
  return [list[0], ...close.map(profile(list)), list.at(-1)];
};
/** The column of a loft's skin nearest to an angle `k` from its front. */
const column = (seg, k) => { const half = seg % 4 ? 0 : 0.5; return (round(k / 2 / PI * seg - half) + half) / seg * 2 * PI; };
/** The skin of a loft: its point at a position and an angle, `h` above it. */
const on = (list, { e = 1, lift } = {}) => { const section = profile(list); return (y, a, h = 0) => around(section(y), a, e, 0, (lift ? lift(y, a) : 0) + h); };
/** The same skin from the joint at J on. Before the joint (s < 0) it turns about the hinge: what lies on it covers the joint at every bend. */
const hinged = (skinAt, J) => (s, a, h) => {
  const [x, y, z] = skinAt(J + max(s, 0), a, h), t = min(s, 0) / 0.06;
  return s < 0 ? [x, J + z * sin(t), z * cos(t)] : [x, y, z];
};
/** A plate on a skin, `thick` high with a bevelled edge: rows [position, angle, half its width as an angle] from end to end. border: a low rim of that width and of the material `piping` round it, which sets it into the suit. */
function plate(g, skinAt, rows, thick, look, { n = 5, seg = 6, border = 0, piping, bevel = 0.003, crown } = {}) {
  const line = (length, cells) => { // across: [share of the way, height]
    const edge = [[0, -0.004], ...(border ? [[0, 0.0025], [border, 0.003]] : []), [border, thick - bevel * 0.6], [border + bevel, thick]].map(([s, h]) => [s / length, h]), start = edge.at(-1)[0];
    return [...edge, ...steps(start, 1 - start, cells).slice(1, -1).map((t) => [t, thick]), ...edge.map(([t, h]) => [1 - t, h]).reverse()];
  };
  const along = line(abs(rows.at(-1)[0] - rows[0][0]), n), across = line(0.11 * max(...rows.map((r) => r[2])), seg), rim = (i, all) => border && (i < 2 || i > all.length - 4);
  skin(g, along.map(([u, hu]) => {
    const [s, mid, half] = curve(rows, u);
    return across.map(([v, hv]) => { const a = mid + (v * 2 - 1) * half, h = min(hu, hv); return skinAt(s, a, h === thick && crown ? h + crown(s, a) : h); });
  }), (i, j) => (rim(i, along) || rim(j, across) ? piping : look));
}
/** A small bevelled block: 28 triangles. */
const chip = (g, w, h, d, b = 0.0015) => g.ext([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], d, b);
/** Places what follows on a limb's skin: z away from it, x round it, y along it. */
const upon = (point, a) => mm(Tr(...point), Ry(PI / 2 - a));

// ---- arms ----
/** Shoulder to wrist in the upper arm's space; the elbow bends because its points follow both bones. In the riding pose the elbow points out, and `out` turns towards the top. */
function arm(g, side, out, fine) {
  const E = UPPER_ARM, to = (k) => FRONT + out * k, { LEATHER, PANEL, STRETCH, PIPING, THREAD } = JACKET, ARMOUR = mat('paint', 'jacketArmour'), piping = PIPING;
  const shape = [[-0.07, 0, 0, 0], [-0.062, 0.036, 0.036, 0], [-0.04, 0.059, 0.06, 0], [0, 0.072, 0.074, 0], [0.05, 0.0715, 0.0755, 0.002], [0.1, 0.066, 0.0715, 0.001], [0.16, 0.06, 0.0665, -0.003], [0.215, 0.0545, 0.0595, -0.002], [E - 0.03, 0.051, 0.0555, 0.001], [E, 0.051, 0.056, 0.002],
    [E + 0.045, 0.056, 0.0585, -0.001], [E + 0.09, 0.0545, 0.055, -0.003], [E + 0.14, 0.047, 0.046, -0.002], [E + 0.19, 0.0385, 0.0375, 0], [E + 0.24, 0.033, 0.033, 0], [E + 0.242, 0, 0, 0]];
  const creases = folds([[E - 0.034, to(PI - 0.3), 0.007, 0.009, 0.9, 0.012], [E - 0.004, to(PI), 0.012, 0.01, 1.05, 0], [E + 0.026, to(PI + 0.35), 0.0065, 0.008, 0.85, -0.014], [E - 0.066, to(PI + 0.4), 0.003, 0.012, 0.7, 0.02],
    [0.03, to(PI - 0.7), 0.005, 0.011, 0.9, 0.02], [0.066, to(PI - 0.2), 0.0035, 0.012, 0.8, -0.02], [E + 0.125, to(-1.5), 0.0025, 0.013, 0.8, 0.02],
    [0.115, to(0.9), 0.0048, 0.011, 0.8, 0.022], [0.15, to(0.2), 0.0042, 0.01, 0.9, -0.02], [0.19, to(1.4), 0.0048, 0.011, 0.8, 0.018], [0.225, to(0.3), 0.0044, 0.01, 0.9, 0.012], // round the outside
    [E + 0.098, to(0.9), 0.0042, 0.009, 0.9, -0.014], [E + 0.118, to(0.1), 0.005, 0.009, 1.1, 0.01], [E + 0.139, to(0.7), 0.0055, 0.008, 1.2, -0.006]]); // pushed up by the glove
  const how = { share: (y) => sstep(E - 0.05, E + 0.05, y), open: (y, a) => inFold(creases(y, a)) * (1 - 0.35 * near(a, to(PI), 0.9) * sstep(0.2, 0.05, y)), lift: (y, a) => creases(y, a) + 0.0011 * sin(y * 95 + 2 * sin(a + 1)) * sin(a * 2 + y * 21)
    + 0.004 * hump(y, 0.085, 0.05) * near(a, to(0), 0.8) // shoulder muscle
    + 0.004 * hump(y, 0.17, 0.05) * near(a, BACK, 0.7) }; // biceps
  const rings = cut(shape, [-0.062, -0.04, -0.012, 0.018, 0.03, 0.045, 0.066, 0.09, 0.13, 0.18, ...steps(E - 0.075, E + 0.045, 12), E + 0.07, E + 0.1, E + 0.14, E + 0.19, E + 0.238], fine), seg = fine ? 24 : 16, edge = column(seg, 0.589);
  g.casts(true).bone(BONE['upperArm' + side], BONE['foreArm' + side]);
  loft(g, 'y', rings, seg, (y, a) => (abs(turn(a, FRONT)) < 0.7 && y > 0.03 ? PANEL : (abs(turn(a, BACK)) < 1 && y > E - 0.06 && y < E + 0.05) || (abs(turn(a, to(PI - 0.8))) < 0.8 && y > 0 && y < 0.14) ? STRETCH : LEATHER), how);
  g.casts(false); for (const k of [-edge, edge]) seam(g, rings.filter(([y]) => y > 0.129 && y < E + 0.101), to(k), PIPING, fine && THREAD, how); // along the panel's edges
  const sleeve = on(shape, how), elbow = hinged(sleeve, E);
  g.bone(BONE['upperArm' + side]);
  plate(g, sleeve, [[-0.05, to(0.25), 0.75], [-0.02, to(0.3), 0.98], [0.03, to(0.25), 0.98], [0.075, to(0.12), 0.82], [0.115, to(0), 0.45]], 0.009, ARMOUR, { n: 7, seg: 8, border: 0.005, piping, crown: (y, a) => 0.0035 * near(a, to(0.2), 0.3) });
  plate(g, sleeve, [[-0.026, to(0.24), 0.2], [0, to(0.24), 0.36], [0.05, to(0.2), 0.34], [0.088, to(0.1), 0.16]], 0.0155, mat('satin', 'jacketPanels'), { n: 3, seg: 3, bevel: 0.002 });
  g.bone(BONE['foreArm' + side]);
  plate(g, elbow, [[-0.11, FRONT, 1.35], [-0.06, FRONT, 1.45], [0, FRONT, 1.45], [0.06, FRONT, 1.35]], -0.002, STRETCH, { n: 6, seg: 6 }); // fills the point of a bent elbow, where the skin falls in
  plate(g, elbow, [[-0.075, FRONT, 0.5], [-0.05, FRONT, 0.8], [-0.01, FRONT, 0.92], [0.035, FRONT, 0.8], [0.08, FRONT, 0.62], [0.108, FRONT, 0.4]], 0.0085, ARMOUR, { n: 7, seg: 6, border: 0.004, piping, crown: (s, a) => 0.003 * near(a, FRONT, 0.3) - 0.0025 * hump(s, 0.038, 0.004) });
  plate(g, elbow, [[-0.014, FRONT, 0.13], [0.002, FRONT, 0.24], [0.026, FRONT, 0.2], [0.05, FRONT, 0.09]], 0.0155, mat('matt', 'elbows'), { n: 2, seg: 2, bevel: 0.004 });
  // the glove's gauntlet goes over the sleeve and stays on the forearm: the wrist bends below it
  g.casts(true);
  const gauntlet = [[E + 0.152, 0.038, 0.037, 0], [E + 0.15, 0.0505, 0.05, 0], [E + 0.156, 0.052, 0.0515, 0], [E + 0.185, 0.046, 0.045, 0], [E + 0.207, 0.0415, 0.04, 0], [E + 0.208, 0.0435, 0.042, 0], [E + 0.228, 0.0405, 0.039, 0], [E + 0.229, 0.0385, 0.037, 0], [E + 0.252, 0.034, 0.033, 0], [E + 0.262, 0.024, 0.024, 0], [E + 0.263, 0, 0, 0]];
  loft(g, 'y', gauntlet, 14, (y) => (y > E + 0.2075 && y < E + 0.2285 ? PALM : GLOVE));
  g.casts(false);
  const cuff = on(gauntlet);
  plate(g, cuff, [[E + 0.158, FRONT, 0.55], [E + 0.2, FRONT, 0.5]], 0.004, GLOVE_PANEL, { n: 1, seg: 4 });
  g.set(GLOVE_ARMOUR).in(upon(cuff(E + 0.218, to(0.7), 0.001), to(0.7)), () => chip(g, 0.018, 0.015, 0.004));
}
const FINGER = [[-0.0075, 0.0055], [-0.0075, -0.004], [-0.0045, -0.0095], [0.0045, -0.0095], [0.0075, -0.004], [0.0075, 0.0055], [0.005, 0.01], [-0.005, 0.01]]; // armour on its first joint
/** Origin in the grip, +Y continues the arm, +Z is the back of the hand, +X towards the rider's right. */
function hand(g, side, out, fine) {
  g.casts(true).bone(BONE['hand' + side]);
  loft(g, 'y', [[-0.107, 0, 0, 0.016], [-0.102, 0.018, 0.018, 0.016], [-0.09, 0.03, 0.029, 0.016], [-0.07, 0.0355, 0.031, 0.017], [-0.045, 0.039, 0.0245, 0.0255], [-0.02, 0.043, 0.0195, 0.0335], [0.004, 0.044, 0.0165, 0.0355], [0.02, 0.043, 0.012, 0.032], [0.027, 0.04, 0.006, 0.028], [0.028, 0, 0, 0.028]], 14,
    (y, a) => (y > -0.06 && sin(a) < -0.5 ? PALM : GLOVE), { e: 0.8 });
  g.casts(false);
  // one hard guard over the four knuckles, and a pad behind it
  const back = (y, a, h) => { const x = a * 0.055; return [x, y, 0.0525 + (y < -0.005 ? (y + 0.005) * 0.12 : -(((y + 0.005) / 0.03) ** 2) * 0.012) - 5 * x * x + h]; };
  plate(g, back, [[-0.022, 0, 0.45], [-0.01, 0, 0.7], [0.01, 0, 0.75], [0.026, 0, 0.68]], 0.007, GLOVE_ARMOUR, { n: 3, seg: 16, crown: (y, a) => 0.0016 * cos(a * 0.055 / 0.0212 * 2 * PI + PI) * sstep(-0.016, 0.002, y) });
  plate(g, back, [[-0.058, 0, 0.32], [-0.028, 0, 0.44]], 0.003, GLOVE_PANEL, { n: 1, seg: 2 });
  for (let f = 0; f < 4; f++) { // closed round the grip, joint by joint
    const x = (f - 1.5) * 0.0212, r = f === (out > 0 ? 3 : 0) ? 0.0096 : 0.0106, at = (deg, d) => [x, cos(rad(deg)) * d, sin(rad(deg)) * d];
    g.set(GLOVE).tube([at(68, 0.036), at(38, 0.0335), at(-8, 0.0288), at(-62, 0.0282), at(-112, 0.0284), at(-150, 0.029)], [r, r * 1.04, r, r, r * 0.95, r * 0.75], fine ? { n: 2, seg: 9 } : { n: 1, seg: 7 });
    g.set(GLOVE_ARMOUR).in(mm(Tr(...at(16, 0.0415)), Rx(rad(-72))), () => g.ext(FINGER, 0.006, 0.0025));
  }
  g.set(GLOVE).tube([[-out * 0.026, -0.058, 0.016], [-out * 0.0385, -0.04, -0.001], [-out * 0.041, -0.0195, -0.0225], [-out * 0.038, 0.006, -0.031], [-out * 0.034, 0.021, -0.0265]], [0.0155, 0.0145, 0.0125, 0.0115, 0.009], { n: 2, seg: 8 });
}

// ---- legs ----
/** Hip to boot in the thigh's space. `out` is the outer side; to(k) turns from the front towards it. */
function leg(g, side, out, fine) {
  const K = THIGH, to = (k) => FRONT - out * k, inner = to(-PI / 2), outer = to(PI / 2), under = to(-0.75 * PI), RIB = 0.0085, RIBS = K - 0.128, { LEATHER, PANEL, STRETCH, PIPING, THREAD } = TROUSERS;
  const wide = (y, w, h, c, more, front) => [y, w + more, h + front, c + front, out * more]; // stronger outwards and to the front only: the other two sides lie on the bike
  const shape = [[-0.09, 0, 0, 0, 0], [-0.08, 0.045, 0.045, 0, 0], [-0.05, 0.075, 0.077, 0, 0], [0, 0.091, 0.094, 0, 0], wide(0.06, 0.087, 0.097, 0.002, 0.004, 0.003), wide(0.13, 0.081, 0.093, 0.003, 0.007, 0.006), wide(0.2, 0.0745, 0.0855, 0.003, 0.0075, 0.006), wide(0.27, 0.0685, 0.077, 0.002, 0.005, 0.004), wide(0.34, 0.063, 0.07, 0.001, 0.0015, 0.001),
    [K - 0.03, 0.0595, 0.067, 0.003, 0], [K, 0.059, 0.069, 0.004, 0], [K + 0.03, 0.0585, 0.066, 0.001, 0], [K + 0.08, 0.058, 0.063, -0.007, 0], [K + 0.14, 0.055, 0.06, -0.01, 0], [K + 0.16, 0.05, 0.055, -0.01, 0], [K + 0.162, 0, 0, -0.01, 0]];
  const creases = folds([[K - 0.04, to(PI + 0.35), 0.007, 0.011, 0.85, 0.014], [K - 0.004, to(PI), 0.013, 0.012, 1.0, 0], [K + 0.034, to(PI - 0.4), 0.0075, 0.01, 0.8, -0.016], [K - 0.082, to(PI - 0.5), 0.0035, 0.014, 0.6, 0.02], // hollow of the knee
    [0.018, to(-0.45), 0.009, 0.012, 0.8, 0.034], [0.05, to(-0.2), 0.0075, 0.011, 0.75, 0.05], [0.088, to(-0.6), 0.0055, 0.013, 0.65, 0.06], [0.035, to(1.1), 0.003, 0.014, 0.5, -0.03], // groin
    [0.075, to(1.5), 0.0045, 0.012, 0.6, -0.05], [0.125, to(1.2), 0.0035, 0.012, 0.6, -0.06], [0.18, to(1.9), 0.0035, 0.013, 0.6, 0.05], [0.245, to(1.7), 0.003, 0.012, 0.7, 0.03], [0.3, to(1.4), 0.0035, 0.011, 0.7, -0.025], [K - 0.075, to(1.8), 0.004, 0.01, 0.8, 0.02], // across the outside
    [K + 0.075, to(2.2), 0.004, 0.01, 0.9, 0.012], [K + 0.1, to(1.4), 0.004, 0.009, 1.1, -0.01]]); // pushed up by the boot
  const how = { share: (y) => sstep(K - 0.05, K + 0.05, y), open: (y, a) => inFold(creases(y, a)) * (1 - 0.45 * near(a, inner, 0.9)), lift: (y, a) => 0.0013 * sin(y * 82 + 2 * sin(a + 2)) * sin(a * 2 + y * 17)
    - 0.007 * near(a, inner, 0.8) * zone(y, -0.02, 0.32, 0.05) - 0.03 * near(a, under, 0.75) * zone(y, -0.05, 0.2, 0.05) // pressed flat against the seat
    - 0.006 * near(a, to(-0.95), 0.45) * zone(y, 0.09, 0.3, 0.04) // and beside the tank
    + creases(y, a) + 0.004 * hump(y, 0.17, 0.08) * near(a, to(0.35), 0.5) - 0.003 * hump(y, 0.2, 0.09) * near(a, to(1.15), 0.25) // front muscle, and the line that parts it from the outer one
    + 0.003 * cos((y - RIBS) / RIB * PI) * zone(y, RIBS + 0.004, K - 0.058, 0.004) * near(a, FRONT, 0.95) };
  const rings = cut(shape, [-0.08, -0.05, -0.02, 0.005, 0.02, 0.035, 0.05, 0.068, 0.09, 0.12, 0.16, 0.2, 0.245, 0.285, ...steps(RIBS, RIBS + RIB * 8, 8), ...steps(K - 0.048, K + 0.048, 8), K + 0.075, K + 0.12, K + 0.15], fine), seg = fine ? 30 : 18;
  g.casts(true).bone(BONE['thigh' + side], BONE['shin' + side]);
  loft(g, 'y', rings, seg, (y, a) => (abs(turn(a, outer)) < 0.6 && y > 0.01 && y < K + 0.02 ? PANEL : (y > RIBS && y < K - 0.05 && sin(a) > 0.3) || (y > 0.02 && y < K + 0.04 && abs(turn(a, inner)) < 0.6) || (abs(y - K) < 0.045 && abs(turn(a, BACK)) < 0.9) ? STRETCH : LEATHER), how);
  g.casts(false); for (const k of [PI / 3, PI * 2 / 3]) seam(g, rings.filter(([y]) => y > 0.019 && y < K + 0.001), to(column(seg, k)), PIPING, fine && THREAD, how); // along the panel's edges
  const trouser = on(shape, how), knee = hinged(trouser, K);
  g.bone(BONE['shin' + side]);
  plate(g, knee, [[-0.11, FRONT, 1.4], [-0.06, FRONT, 1.45], [0, FRONT, 1.45], [0.06, FRONT, 1.35]], -0.002, STRETCH, { n: 6, seg: 8 }); // and of a bent knee
  plate(g, knee, [[-0.085, FRONT, 0.5], [-0.062, to(0.06), 0.76], [-0.02, to(0.1), 0.84], [0.025, to(0.1), 0.82], [0.066, to(0.06), 0.64], [0.1, FRONT, 0.42]], 0.0095, mat('paint', 'kneeArmour'), { n: 9, seg: 8, border: 0.005, piping: PIPING, crown: (s, a) => 0.0035 * near(a, FRONT, 0.32) - 0.003 * near(a, to(-0.6), 0.3) - 0.0035 * (hump(s, -0.034, 0.0045) + hump(s, 0.034, 0.0045)) });
  g.in(mm(upon(knee(0.006, to(1.2), 0), to(1.2)), Rz(out * rad(6))), () => { // the puck that touches the road, on its Velcro
    g.set(mat('rubber', 0x101113, 'kneeSliders')); g.ext(rpoly([[-0.038, -0.049], [0.038, -0.049], [0.034, 0.046], [-0.034, 0.046]], 0.016, 2), 0.008, 0.002);
    g.set(mat('matt', 'kneeSliders')).in(mm(Tr(0, 0.001, 0.014), Rx(rad(5)), Ry(-out * rad(8))), () => g.ext(rpoly([[-0.034, -0.044], [0.034, -0.044], [0.033, 0.004], [0.012, 0.045], [-0.012, 0.045], [-0.033, 0.004]], 0.016, 3), 0.028, 0.0095));
  });
}
/** A ratchet buckle: base, lever, and the end of the toothed strap to one side. */
function buckle(g, way) {
  g.set(mat('paint', 0x111214, 'buckles')); chip(g, 0.038, 0.027, 0.007, 0.002);
  g.set(BUCKLE).in(mm(Tr(-way * 0.002, 0, 0.0062), Ry(-way * rad(7))), () => chip(g, 0.029, 0.017, 0.006, 0.0018));
  g.in(Tr(way * 0.029, 0, -0.002), () => chip(g, 0.022, 0.013, 0.004, 0.001));
}
/** The shaft of the boot, on the shin. */
function boot(g, side, out) {
  const to = (k) => FRONT - out * k, outer = to(PI / 2);
  g.casts(true).bone(BONE['shin' + side]).in(Tr(0, THIGH), () => {
    const shaft = [[0.122, 0.053, 0.057, -0.007], [0.118, 0.0635, 0.07, -0.008], [0.124, 0.0665, 0.073, -0.0085], [0.15, 0.0655, 0.0725, -0.0095], [0.19, 0.064, 0.0725, -0.0105], [0.235, 0.0605, 0.0705, -0.0105], [0.28, 0.056, 0.064, -0.008], [0.33, 0.052, 0.0585, -0.0045], [0.38, 0.05, 0.0565, -0.001], [0.42, 0.049, 0.056, 0.002], [0.455, 0.043, 0.048, 0.003], [0.456, 0, 0, 0.003]];
    const how = { e: 0.9, lift: (y) => 0.0025 * hump(y, 0.127, 0.006) - 0.0025 * hump(y, 0.14, 0.005) + 0.002 * hump(y, 0.153, 0.006) - 0.002 * hump(y, 0.166, 0.004) };
    loft(g, 'y', [shaft[0], ...[0.119, 0.127, 0.1335, 0.14, 0.1465, 0.153, 0.1595, 0.166, 0.19, 0.235, 0.28, 0.33, 0.38, 0.42, 0.455].map(profile(shaft.slice(1))), shaft.at(-1)], 18, (y) => (y < 0.163 ? GAITER : BOOT), how); // gaiter, shell
    g.casts(false);
    const shell = on(shaft.slice(1), how);
    plate(g, shell, [[0.156, FRONT, 0.6], [0.18, to(0.04), 0.95], [0.26, to(0.06), 0.98], [0.33, to(0.04), 0.86], [0.385, FRONT, 0.7], [0.402, FRONT, 0.5]], 0.0065, GUARD, { n: 9, seg: 8, crown: (y, a) => 0.004 * near(a, FRONT, 0.22) - 0.0035 * (hump(y, 0.235, 0.004) + hump(y, 0.325, 0.004)) });
    plate(g, shell, [[0.18, BACK, 0.45], [0.2, BACK, 0.72], [0.3, BACK, 0.7], [0.375, BACK, 0.5]], 0.005, PLASTIC, { n: 4, seg: 5 });
    plate(g, shell, [[0.352, outer, 0.2], [0.44, outer, 0.3]], 0.006, PLASTIC, { n: 2, seg: 2 }); // the hinge's upper arm
    for (const y of [0.197, 0.252, 0.307]) { // straps with their ratchet buckles
      plate(g, shell, [[y - 0.011, to(PI / 2 + 0.05), 0.92], [y + 0.011, to(PI / 2 + 0.05), 0.92]], 0.0085, STRAP, { n: 1, seg: 8, bevel: 0.002 });
      const a = to(PI / 2 - 0.12);
      g.in(upon(shell(y, a, 0.0115), a), () => buckle(g, out));
    }
  });
}
/** Origin at the ankle, +Z the toe. This bone's +X is the rider's left, so `out` is the other way round. */
function foot(g, side, out) {
  const to = (k) => FRONT - out * k;
  g.casts(true).bone(BONE['foot' + side]);
  const upper = [[-0.09, 0, 0, -0.042], [-0.0865, 0.03, 0.036, -0.044], [-0.066, 0.045, 0.057, -0.028], [-0.02, 0.0495, 0.065, -0.021], [0.03, 0.0485, 0.0565, -0.0295], [0.075, 0.0485, 0.0435, -0.0425], [0.12, 0.0495, 0.0345, -0.0515], [0.165, 0.0492, 0.0315, -0.0545], [0.195, 0.045, 0.0285, -0.0575], [0.213, 0.036, 0.0235, -0.0615], [0.2215, 0.023, 0.0155, -0.067], [0.2235, 0, 0, -0.069]];
  const how = { e: 0.78, lift: (z, a) => 0.0035 * sstep(0.1275, 0.1285, z) + 0.0035 * sstep(-0.0315, -0.0325, z) * sstep(0.8, 0.6, sin(a)) // toe cap and heel counter stand proud
    + 0.0042 * cos((z - 0.046) / 0.0085 * PI) * zone(z, 0.045, 0.108, 0.004) * near(a, FRONT, 1.1) }; // bellows over the instep
  loft(g, 'z', cut(upper, [-0.0865, -0.077, -0.055, -0.0325, -0.0315, -0.01, 0.015, 0.0375, ...steps(0.046, 0.1055, 7), 0.12, 0.1275, 0.1285, 0.16, 0.19, 0.207, 0.217, 0.2215]), 16, (z, a) => (z > 0.128 || (z < -0.032 && sin(a) < 0.72) ? GUARD : BOOT), how);
  const over = (skinAt) => (z, a, h) => { const [x, y, up] = skinAt(z, a, h); return [x, up, y]; }, instep = over(on(upper, how));
  // a flat sole with a step in front of the heel and a raised tip, and the welt it is sewn to
  const print = [[-0.095, 0], [-0.093, 0.022], [-0.08, 0.04], [-0.055, 0.0475], [-0.028, 0.049], [-0.024, 0.0485], [0.008, 0.048], [0.013, 0.048], [0.06, 0.0505], [0.11, 0.0535], [0.165, 0.0525], [0.197, 0.048], [0.2145, 0.037], [0.2235, 0.018], [0.225, 0]], arch = (z) => ((z > -0.026 && z < 0.01) || z > 0.2 ? 0.003 : 0);
  loft(g, 'z', print.map(([z, w]) => [z, w, 0.0095 - arch(z), -0.0905 + arch(z), out * w * 0.03]), 12, SOLE, { e: 0.35 });
  g.casts(false);
  loft(g, 'z', print.filter((_, i) => i < 5 || i > 7).map(([z, w]) => [z * 1.005, w * 1.05, 0.0028, -0.0795, out * w * 0.03]), 8, WELT, { e: 0.4 });
  g.set(BUCKLE).tube([0.075, 0.11, 0.15, 0.18, 0.2, 0.215].map((z) => [out * (profile(print)(z)[1] * 1.03 + 0.0005), -0.0905, z]), 0.0055, { n: 1, seg: 4 }); // steel edge, for the foot that slides
  plate(g, over(on(upper, { e: 0.9 })), [[0.103, FRONT, 0.42], [0.111, FRONT, 0.55], [0.142, FRONT, 0.55], [0.151, FRONT, 0.42]], 0.0065, STRAP, { n: 6, seg: 4, bevel: 0.002, crown: (z) => 0.0008 * cos((z - 0.108) / 0.0065 * PI) }); // shift pad
  plate(g, instep, [[0.044, to(0.4), 1.25], [0.066, to(0.4), 1.25]], 0.0075, STRAP, { n: 1, seg: 9, bevel: 0.002 }); // the fourth strap, over the instep
  const a = to(1.3), [x, y, z] = instep(0.055, a, 0.0105);
  g.in(mm(Tr(x, y, z), Rz(a), Ry(PI / 2), Rz(PI / 2)), () => buckle(g, 1));
  g.in(mm(Tr(out * 0.0525, 0.002, -0.006), Ry(out * PI / 2)), () => { // ankle hinge
    g.set(mat('paint', 'bootPlates')).lathe([[0.027, -0.006], [0.027, 0.006], [0.0235, 0.009], [0.0125, 0.009]], 16);
    g.set(BUCKLE).lathe([[0.0125, 0.0105], [0.004, 0.0105], [0.0035, 0.008], [0, 0.008]], 10);
  });
}

export function addLimbs(g, fine) {
  for (const side of ['L', 'R']) {
    const out = side === 'L' ? -1 : 1;
    arm(g, side, out, fine); hand(g, side, out, fine); leg(g, side, out, fine);
    dust(g, (x, y) => 0.4 * sstep(THIGH + 0.18, THIGH + 0.44, y)); boot(g, side, out);
    dust(g, (x, y, z) => 0.3 + 0.22 * sstep(-0.03, -0.1, y) + 0.14 * sstep(0.12, 0.21, z)); foot(g, side, -out);
    g.tint();
  }
}
