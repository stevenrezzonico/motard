// Hands without the race gloves, and feet without the cross boots, from the cuts in clothes.js.
// Axes and bones as in rider-limbs.js: a hand has its origin in the grip, a foot in the ankle.
import { Rx, Tr, add, mix, mm, rad, rpoly, sstep, steps } from './builder.js';
import { BONE } from './bones.js';
import { BARE, SHOES } from './clothes.js';
import { mat } from './look.js';
import { BACK, FOREARM, FRONT, SHIN, THIGH, UPPER_ARM, cut, dense, hump, loft, near, on, plate, profile } from './rider-skin.js';

const { PI, cos, max, sin } = Math;
const SKIN = mat('skin', 'skin'), CLOTH = mat('cloth', 'gloves'), PALM = mat('rubber', 'palms'), STRAP = mat('matt', 'glovePanels'), PAD = mat('rubber', 'gloveArmour');
const WRIST = [0, -0.07, 0.016], WIDE = 0.0212; // where the forearm ends, in the hand's space; from finger to finger

/** A bare hand, or one in a light glove, closed round the grip. over: how far a glove goes over what covers the forearm; 0 for none. */
export function addHand(g, side, out, fine, kind, long) {
  const bare = kind === 'bare', E = UPPER_ARM + FOREARM, r = bare ? 0 : 0.0016, to = (k) => FRONT + out * k, seg = fine > 1 ? 44 : fine ? 24 : 16, ridge = (x) => max(0, cos(x / WIDE * 2 * PI + PI));
  // the wrist: on the forearm, up to a ball in the joint
  g.casts(true).bone(BONE['foreArm' + side]);
  if (bare) { if (long) loft(g, 'y', cut(BARE.arm, [-0.085, -0.06, -0.035, -0.01].map((y) => E + y), false).slice(1), seg, SKIN); }
  else {
    const o = long === 'suit' ? 0.0085 : 0, cuff = [[E - 0.036, 0.021 + o, 0.028 + o, 0.001], [E - 0.046, 0.0245 + o, 0.031 + o, 0.001], [E - 0.045, 0.0268 + o, 0.0335 + o, 0.001], [E - 0.024, 0.0265 + o, 0.033 + o, 0.001], [E - 0.004, 0.0255 + o * 0.6, 0.0315 + o * 0.5, 0.002], [E + 0.012, 0.021, 0.026, 0.002], [E + 0.02, 0, 0, 0.002]];
    loft(g, 'y', cuff, seg, CLOTH);
    g.casts(false);
    plate(g, on(cuff.slice(1)), [[E - 0.036, to(0.9), 1.5], [E - 0.017, to(0.9), 1.5]], 0.0028, STRAP, { n: 1, seg: 12, bevel: 0.001 }); // closed with a strap, and its tab
    plate(g, on(cuff.slice(1)), [[E - 0.034, to(1.9), 0.36], [E - 0.019, to(1.9), 0.36]], 0.0052, PAD, { n: 1, seg: 3, bevel: 0.001 });
  }
  g.casts(true).bone(BONE['hand' + side]);
  const ball = (m, k) => loft(g, 'y', steps(-PI / 2, PI / 2, 8).map((t) => [WRIST[1] + 0.0245 * k * sin(t), 0.0265 * k * max(cos(t), 0), 0.0222 * k * max(cos(t), 0), WRIST[2]]), seg, m);
  ball(bare ? SKIN : CLOTH, bare ? 1 : 1.09);
  if (bare) g.tint((c, x, y, z) => { const t = 0.8 * hump(y, 0.008, 0.013) * sstep(0.03, 0.042, z) + 0.35 * sstep(0.02, 0.035, y); return c & 0xff0000 | (c >> 8 & 255) * (1 - 0.18 * t) << 8 | (c & 255) * (1 - 0.22 * t); }); // redder at the knuckles and the fingertips
  const palm = [[-0.0805, 0, 0, 0.016], [-0.08, 0.016, 0.013, 0.016], [-0.066, 0.0268, 0.0212, 0.0172], [-0.052, 0.0308, 0.0205, 0.0208], [-0.035, 0.0366, 0.0193, 0.0268], [-0.015, 0.0405, 0.0172, 0.032], [0.004, 0.0415, 0.0148, 0.0342], [0.018, 0.0405, 0.0116, 0.0315], [0.0255, 0.0372, 0.0062, 0.028], [0.0262, 0, 0, 0.028]].map(([y, w, h, c]) => [y, w && w + r, h && h + r, c]);
  const lift = (y, a) => { const top = sstep(0.35, 0.8, sin(a)), x = 0.041 * cos(a); return top * ridge(x) * ((bare ? 0.0032 : 0.002) * hump(y, 0.009, 0.0095) + 0.0011 * hump(y, -0.018, 0.018)) - 0.0012 * top * hump(y, -0.03, 0.02); }; // knuckles and tendons
  loft(g, 'y', cut(palm, [-0.08, -0.066, -0.052, -0.035, -0.02, -0.008, 0.002, 0.009, 0.016, 0.0255], fine > 1 && 2), seg, bare ? SKIN : (y, a) => (y > -0.06 && sin(a) < -0.45 ? PALM : CLOTH), { e: 0.85, lift });
  g.casts(false);
  if (!bare) {
    const back = on(palm, { e: 0.85, lift });
    plate(g, back, [[-0.05, FRONT, 0.4], [-0.03, FRONT, 0.52], [-0.012, FRONT, 0.6]], 0.0018, STRAP, { n: 3, seg: 8, bevel: 0.0008 });
    plate(g, back, [[-0.003, FRONT, 0.98], [0.012, FRONT, 0.98]], 0.0026, PAD, { n: 3, seg: 16, bevel: 0.001, crown: (y, a) => 0.0012 * ridge(0.041 * cos(a)) }); // a soft guard over the knuckles
  }
  for (let f = 0; f < 4; f++) { // joint by joint
    const x = (f - 1.5) * WIDE, small = f === (out > 0 ? 3 : 0), q = (small ? 0.0079 : f === (out > 0 ? 0 : 3) ? 0.0089 : 0.0092) + r * 0.6, at = (deg, d) => [x, cos(rad(deg)) * d, sin(rad(deg)) * d];
    const list = [[72, 0.0335, 1], [52, 0.0345, 1.07], [34, 0.0315, 0.98], [12, 0.0285, 0.93], [-8, 0.0274, 1.05], [-34, 0.0268, 0.95], [-62, 0.0266, 0.9], [-84, 0.0268, 0.97], [-112, 0.0268, 0.9], [-138, 0.0272, 0.84], [-154, 0.0277, 0.62]], pick = fine ? list : list.filter((_, i) => i % 2 === 0);
    g.set(bare ? SKIN : CLOTH).tube(pick.map(([deg, d]) => at(deg, d + r * 0.6)), pick.map(([, , k]) => q * k), { n: fine > 1 ? 3 : 1, seg: fine > 1 ? 18 : fine ? 9 : 6 });
    if (!bare) g.set(PAD).in(mm(Tr(...at(14, 0.0385 + r)), Rx(rad(-72))), () => g.ext(rpoly([[-0.0058, -0.0095], [0.0058, -0.0095], [0.0058, 0.0085], [-0.0058, 0.0085]], 0.002, 1), 0.0032, 0.001)); // printed rubber on the fingers
  }
  g.set(bare ? SKIN : CLOTH).tube([[-out * 0.021, -0.06, 0.014], [-out * 0.0335, -0.044, 0.002], [-out * 0.0385, -0.0215, -0.0205], [-out * 0.037, -0.003, -0.0295], [-out * 0.035, 0.008, -0.0305], [-out * 0.0325, 0.0205, -0.0265]], [0.0135, 0.0142, 0.0112, 0.0106, 0.0101, 0.0068].map((v) => v + r * 0.6), { n: fine > 1 ? 5 : 2, seg: fine > 1 ? 20 : fine ? 9 : 7 }); // the thumb
  g.tint();
}

/** A sneaker with its sock. covered: long trousers hide the top of a high one. This bone's +X is the rider's left; `out` is the outer side, as in foot(). */
export function addShoe(g, side, out, fine, kind, covered) {
  const { upper, cuts, shaft, collar, laces, thick, soft } = SHOES[kind], to = (k) => FRONT - out * k, seg = fine > 1 ? 44 : fine ? 24 : 16;
  const MAIN = mat(soft ? 'cotton' : 'leather', 'boots'), PANEL = mat('leather', 'bootPanels'), CAP = mat(soft ? 'rubber' : 'leather', 'bootPlates'), SOCK = mat('cloth', 'socks'), LACE = mat('cloth', 'laces');
  /** Laces across, over and under: at(t, angle, height) on the shoe, t from 0 to 1. */
  const lacing = (at, n, half) => {
    g.set(LACE);
    for (let i = 0; i < n; i++) for (const s of i < n - 1 ? [-1, 1] : [1]) {
      const a = i / (n - 1), b = i < n - 1 ? (i + 1) / (n - 1) : a, h = 0.0052 + 0.0014 * (s > 0);
      g.tube([at(a, FRONT - s * half, 0.0028), at(mix(a, b, 0.25), FRONT - s * half * 0.55, h), at(mix(a, b, 0.75), FRONT + s * half * 0.55, h), at(b, FRONT + s * half, 0.0028)], 0.0019, { n: 1, seg: 4 });
    }
  };
  // on the shin: the sock, which ends in a ball in the ankle, and the shaft of a high shoe
  g.casts(true).bone(BONE['shin' + side]).in(Tr(0, THIGH), () => {
    loft(g, 'y', [[0.303, 0.0315, 0.036, -0.005], [0.297, 0.0355, 0.041, -0.005], [0.2985, 0.0372, 0.0427, -0.005], [0.312, 0.0368, 0.0423, -0.0045], [0.3135, 0.0357, 0.0412, -0.0045], [0.345, 0.0338, 0.0405, -0.0025], [0.375, 0.0328, 0.0402, -0.0008], [0.41, 0.0322, 0.0415, 0.0015], [SHIN, 0.031, 0.039, 0.002], [SHIN + 0.02, 0.023, 0.03, 0.002], [SHIN + 0.029, 0, 0, 0.002]], seg, SOCK, { lift: (y, a) => (fine && y > 0.312 ? 0.0004 * cos(a * 13) : 0) });
    if (!shaft) return;
    const how = { lift: (y, a) => 0.0022 * hump(y, shaft[2][0] + 0.007, 0.007) - 0.003 * hump(y, 0.402, 0.006) * near(a, FRONT, 1) - 0.0022 * hump(y, 0.388, 0.005) * near(a, FRONT, 0.9) - 0.0015 * hump(y, 0.405, 0.006) * near(a, BACK, 0.8) }, skin = on(shaft.slice(2), how); // padded edge, creases where it bends
    loft(g, 'y', [...shaft.slice(0, 2), ...cut(shaft.slice(2), [0.35, 0.357, 0.37, 0.38, 0.388, 0.395, 0.402, 0.409, 0.43, 0.455, 0.472], fine > 1 && 2)], seg, (y, a) => (y < shaft[2][0] + 0.015 && sin(a) < 0.75 ? PANEL : MAIN), how);
    if (covered) return;
    g.casts(false);
    for (const s of [-1, 1]) plate(g, skin, [[0.343, to(s * 0.66), 0.17], [0.41, to(s * 0.62), 0.17]], 0.0026, PANEL, { n: 4, seg: 2, bevel: 0.0008 });
    lacing((t, a, h) => skin(mix(0.405, 0.352, t), a, h), 4, 0.56);
  });
  // on the foot
  g.casts(true).bone(BONE['foot' + side]);
  const how = { e: 0.82, lift: (z, a) => 0.0016 * sstep(0.1395, 0.1425, z) * (soft ? 1 : 0) - 0.0016 * (hump(z, 0.118, 0.004) + hump(z, 0.129, 0.004)) * near(a, FRONT, 0.9) }, over = (skinAt) => (z, a, h) => { const [x, y, up] = skinAt(z, a, h); return [x, up, y]; }, instep = over(on(upper, how));
  loft(g, 'z', cut(upper, cuts, fine > 1 && 2), seg, (z, a) => (z > 0.141 ? CAP : z < -0.05 && sin(a) < 0.5 ? PANEL : MAIN), how);
  // the sole: its side all round, a line on it, and the tread
  const print = [[-0.0915, 0], [-0.0895, 0.0175], [-0.079, 0.0345], [-0.056, 0.0428], [-0.02, 0.0432], [0.02, 0.0428], [0.06, 0.0455], [0.11, 0.05], [0.15, 0.0495], [0.181, 0.043], [0.2, 0.031], [0.2105, 0.0155], [0.213, 0]], layer = (k, h, y, look, e) => loft(g, 'z', dense(print, fine).map(([z, w]) => [z * k, w * k, h, y, out * w * 0.03]), fine > 1 ? 24 : fine ? 14 : 10, look, { e });
  layer(1, thick / 2, -0.0975 + thick / 2, mat('matt', 'soleSides'), 0.3);
  g.casts(false);
  layer(0.985, 0.003, -0.097, mat('rubber', 'soles'), 0.35);
  layer(1.006, 0.0011, -0.0975 + thick * 0.72, mat('matt', 'welts'), 0.4);
  for (const s of [-1, 1]) {
    plate(g, instep, [[laces[0] - 0.006, to(s * 0.74), 0.2], [laces[1] + 0.006, to(s * 0.8), 0.24]], 0.0026, PANEL, { n: 5, seg: 2, bevel: 0.0008 }); // what the laces go through
    plate(g, instep, [[-0.03, to(s * 1.5), 0.2], [0.02, to(s * 1.62), 0.24], [0.075, to(s * 1.75), 0.2]], 0.0018, PANEL, { n: 5, seg: 2, bevel: 0.0008 }); // and a panel along the side
  }
  lacing((t, a, h) => instep(mix(laces[1], laces[0], t), a, h), fine ? 6 : 5, 0.6);
  const knot = instep(laces[0] - 0.002, FRONT, 0.0065);
  if (!shaft) for (const s of [-1, 1]) { // the bow
    g.tube([knot, add(knot, [s * 0.012, 0.004, 0.004]), add(knot, [s * 0.026, -0.001, 0.009]), add(knot, [s * 0.021, -0.003, 0.014]), add(knot, [s * 0.006, 0, 0.006])], 0.0017, { n: 2, seg: 4 });
    g.tube([knot, add(knot, [s * 0.01, 0.001, 0.014]), add(knot, [s * 0.019, -0.008, 0.029])], 0.0017, { n: 2, seg: 4 });
  }
  if (!collar) return;
  // a low shoe is open at the ankle: a padded edge round it, and a thick tongue that leans on the shin
  const ring = Array.from({ length: 21 }, (_, i) => { const a = i / 20 * 2 * PI, back = max(-sin(a), 0); return [collar[0] * cos(a), collar[2] + 0.013 * back ** 2 - 0.003 * max(sin(a), 0), collar[3] + collar[1] * sin(a)]; });
  g.set(PANEL).tube(ring, 0.0062, { n: 1, seg: fine ? 8 : 6, caps: false });
  g.set(MAIN).in(mm(Tr(0, -0.0035, 0.0465), Rx(rad(34))), () => g.ext(rpoly([[-0.026, -0.022], [0.026, -0.022], [0.0275, 0.02], [0.021, 0.0285], [-0.021, 0.0285], [-0.0275, 0.02]], 0.009, 3), 0.0095, 0.0035));
}
