// The other helmets: a road helmet, an enduro helmet with a peak and a visor, and an open one with goggles and a scarf. Origin, axes and coordinates as in rider-helmet.js.
import { Ry, TAU, Tr, add, cross, mix, mm, mul, norm, sstep, sub } from './builder.js';
import { BONE } from './bones.js';
import { LIVERY, fit } from './livery.js';
import { mat } from './look.js';
import { CROSS, DARK, DECAL, FIELD, HOLLOW, LENS, PADDING, PEAK, SCREW, SHELL, form, goggles, hole, neck, ring, sheet, straight, tools } from './rider-helmet.js';
import { RUBBER, letters, panel, power, skin } from './rider-skin.js';

const { abs, atan2, cos, exp, max, min, PI, sin } = Math;
const FLESH = mat('skin', 'skin'), SCARF = mat('cotton', 'scarf');

// Tables as in CROSS: how far front and back reach, half the width, and how pointed the front is, at each height.
const TOP = [[0.1, 0.11], [0.12, 0.0875], [0.1345, 0.061], [0.143, 0.036], [0.148, 0.004]], REAR = [[0.1, -0.1165], [0.12, -0.0925], [0.1345, -0.0635], [0.143, -0.035], [0.148, 0.004]], WIDE = [[0.055, 0.1245], [0.085, 0.1125], [0.11, 0.0935], [0.13, 0.0665], [0.142, 0.0385], [0.148, 0]];
const ROAD = form({
  front: [[-0.137, 0.118], [-0.128, 0.134], [-0.105, 0.1475], [-0.07, 0.1545], [-0.035, 0.1525], [0.01, 0.146], [0.05, 0.1355], [0.08, 0.1225], ...TOP], back: [[-0.115, -0.097], [-0.095, -0.114], [-0.06, -0.129], [-0.02, -0.1395], [0.03, -0.1425], [0.07, -0.1335], ...REAR],
  width: [[-0.137, 0.088], [-0.115, 0.1015], [-0.08, 0.1155], [-0.04, 0.1245], [0.01, 0.1285], ...WIDE], point: [[-0.137, 1.02], [-0.07, 0.96], [0, 0.94], [0.148, 1]], middle: [[0.09, 0], [0.148, 0.004]], rim: [[-0.115, -0.103], [-0.06, -0.12], [0.02, -0.122], [0.07, -0.1285], [0.118, -0.1355]],
});
const ENDURO = form({
  front: [[-0.139, 0.148], [-0.128, 0.166], [-0.1, 0.1805], [-0.07, 0.183], [-0.048, 0.172], [-0.03, 0.156], [0.01, 0.146], [0.05, 0.135], [0.08, 0.1215], ...TOP], back: [[-0.108, -0.103], [-0.09, -0.117], [-0.06, -0.1295], [-0.02, -0.1405], [0.03, -0.1425], [0.07, -0.133], ...REAR],
  width: [[-0.139, 0.086], [-0.115, 0.1], [-0.08, 0.114], [-0.04, 0.1235], [0.01, 0.1275], ...WIDE], point: [[-0.139, 1.25], [-0.07, 1.16], [-0.03, 1], [0, 0.95], [0.148, 1]], middle: [[0.09, 0], [0.148, 0.004]], rim: [[-0.108, -0.097], [-0.05, -0.115], [0.02, -0.117], [0.08, -0.127], [0.148, -0.1375]],
});
const OPEN = form({
  front: [[-0.12, 0.108], [-0.05, 0.13], [0.02, 0.1335], [0.05, 0.1295], [0.08, 0.1175], ...TOP], back: [[-0.115, -0.096], [-0.09, -0.115], [-0.05, -0.1325], [0, -0.1425], [0.04, -0.141], [0.07, -0.133], ...REAR],
  width: [[-0.12, 0.1035], [-0.09, 0.114], [-0.05, 0.1235], [0, 0.128], ...WIDE], point: [[-0.12, 1], [0.148, 1]], middle: [[0.09, 0], [0.148, 0.004]], rim: [[-0.115, -0.098], [-0.06, -0.108], [0, -0.1125], [0.06, -0.112]],
});

/** A closed helmet. visor: its outline from below, [height, how far round it goes]. */
const CLOSED = {
  road: { at: ROAD, visor: [[-0.0425, 0.98], [-0.028, 1.15], [0, 1.24], [0.032, 1.22], [0.053, 1.05]], hinge: [0.031, 0.01] },
  enduro: { at: ENDURO, visor: [[-0.038, 1.0], [-0.024, 1.17], [0.004, 1.25], [0.038, 1.22], [0.062, 1.02]], hinge: [0.026, 0.018] },
};
export function addClosed(g, fine, kind) {
  const { at, visor, hinge } = CLOSED[kind], { onShell, onTop, seen, rim, turn } = at, { lay, vent } = tools(g, fine, at), high = kind === 'enduro';
  g.bone(BONE.head).casts(true);
  // from the rim to the crown; the lowest strip is its edge
  const top = 0.148, rows = [0, 0.05, 0.1, ...Array.from({ length: fine ? 20 : 13 }, (_, i) => mix(0.17, 1, (i + 1) / (fine ? 20 : 13)))], split = PI * 0.36, columns = fine > 1 ? [14, 24] : undefined;
  skin(g, rows.map((t) => ring((d) => mix(rim(d), top, 1 - (1 - t) ** 1.25), split, at, columns)), (i) => (i < 1 ? DARK : SHELL));
  const edge = ring(rim, split, at, columns), low = (d) => -0.1 - 0.01 * cos(d);
  hole(g, [edge, edge.map(([x, y, z]) => [x * 0.93, y + 0.003, z * 0.94]), edge.map(([x, , z]) => { const d = atan2(x, z); return [0.084 * sin(d), low(d), 0.086 * cos(d) - 0.004]; })], [0, -1, 0]);
  g.casts(false).set(PADDING).tube(Array.from({ length: 25 }, (_, i) => { const d = i / 24 * TAU; return [0.086 * sin(d), low(d), 0.088 * cos(d) - 0.004]; }), 0.0125, { n: 1, seg: fine > 1 ? 14 : 6, caps: false });
  // the visor in its rubber, turning on a disc at each side
  const pane = (grow, k = 1) => visor.map(([y, d], i) => { const h = y + grow * (i ? i > visor.length - 2 ? 1 : 0 : -1); return [[-d * k - grow * 8, h], [-d * 0.5, h], [0, h], [d * 0.5, h], [d * k + grow * 8, h]]; });
  lay(RUBBER, pane(0.0045), fine ? 32 : 18, 6, 0.0022, { bevel: 0.0015 });
  lay(LENS, pane(0), fine ? 40 : 22, fine ? 10 : 7, 0.0046, { bevel: 0.0015, edge: DARK });
  for (const s of [-1, 1]) {
    const [p, n] = onShell(seen(s, ...hinge)), cut = (list, nu = 2, nv = 4, up = 0.0019) => vent(list.map((r) => r.map(([z, y]) => seen(s, z, y))), nu, nv, up);
    g.set(FIELD).in(mm(Tr(...add(p, mul(n, 0.001))), Ry(atan2(n[0], n[2]))), () => { g.lathe([[0.0235, -0.006], [0.0235, 0.0045], [0.0205, 0.0072], [0.009, 0.0072]], fine ? 26 : 16); g.set(SCREW).lathe([[0.009, 0.0072], [0.0075, 0.0084], [0.003, 0.0084], [0.002, 0.0066], [0, 0.0066]], 12); });
    // air: beside the chin, over the visor and out at the back
    if (high) { cut([[[0.128, -0.094], [0.146, -0.0935]], [[0.142, -0.112], [0.152, -0.112]]]); cut([[[0.118, -0.0695], [0.136, -0.069]], [[0.128, -0.0825], [0.15, -0.082]]]); }
    else cut([[[0.098, -0.082], [0.122, -0.081]], [[0.1, -0.0885], [0.118, -0.0905]]], 2, 2);
    vent([[[s * 0.2, 0.0765], [s * 0.42, 0.0745]], [[s * 0.215, 0.0835], [s * 0.4, 0.0815]]], 3, 2, 0.0019);
    cut([[[-0.118, 0.03], [-0.1135, 0.031]], [[-0.1, 0.066], [-0.096, 0.0675]]], 1, 5);
    cut([[[-0.112, -0.052], [-0.106, -0.0505]], [[-0.082, -0.0785], [-0.078, -0.0765]]], 1, 5);
    // graphics: a field that sweeps back from the chin and climbs, with a light line over it
    const sweep = high ? [[[0.12, -0.0585], [0.12, -0.0525]], [[0.06, -0.068], [0.06, -0.0475]], [[0, -0.07], [0, -0.0365]], [[-0.055, -0.0585], [-0.055, -0.0135]], [[-0.1, -0.028], [-0.1, 0.0125]], [[-0.13, 0.0065], [-0.13, 0.026]]]
      : [[[0.112, -0.0605], [0.112, -0.0545]], [[0.06, -0.079], [0.06, -0.0505]], [[0, -0.08], [0, -0.0385]], [[-0.055, -0.066], [-0.055, -0.013]], [[-0.1, -0.03], [-0.1, 0.0165]], [[-0.13, 0.008], [-0.13, 0.031]]];
    lay(FIELD, sweep.map((q) => q.map(([z, y]) => seen(s, z, y))), 4, 14, 0.0012);
    lay(DECAL, sweep.map(([, [z, y]]) => [seen(s, z, y + 0.0015), seen(s, z, y + 0.0042)]), 1, 16, 0.0016, { rim: false });
    const small = fit(LIVERY.name, 'MOTARD'), base = straight(sweep.map(([low]) => low).reverse()); // the name stands on the field's lower edge
    g.set(mat('satin', 'strapName')); letters(g, LIVERY.name, 0.0165 * small, 0.0036 * small, (u, v) => { const z = -0.012 - s * u, [q, m] = onShell(seen(s, z, base(z) + 0.0045 + v)); return [add(q, mul(m, 0.0022)), m]; });
  }
  if (high) {
    vent([[[-0.2, -0.0785], [0, -0.0775], [0.2, -0.0785]], [[-0.15, -0.102], [0, -0.103], [0.15, -0.102]]], 6, 3, 0.0024);
    // a long flat peak, screwed on at the visor's hinges
    const stand = (z, y, up) => { const [p, n] = onShell(seen(1, z, y)); return add(p, mul(n, up)); };
    const lines = [
      [[0, 0.1425, 0.052], [0, 0.1475, 0.1], [0, 0.1465, 0.15], [0, 0.141, 0.195], [0, 0.1325, 0.236]],
      [[0.03, 0.139, 0.05], [0.033, 0.1445, 0.1], [0.036, 0.1445, 0.15], [0.038, 0.139, 0.195], [0.037, 0.131, 0.234]],
      [[0.05, 0.128, 0.047], [0.056, 0.134, 0.1], [0.059, 0.1355, 0.15], [0.058, 0.1325, 0.195], [0.053, 0.1275, 0.23]],
      [stand(0.018, 0.092, 0.005), [0.0965, 0.102, 0.075], [0.0925, 0.1135, 0.125], [0.0835, 0.1195, 0.175], [0.068, 0.1235, 0.222]],
      [stand(0.0125, 0.042, 0.006), stand(0.055, 0.061, 0.007), [0.0995, 0.09, 0.115], [0.0895, 0.107, 0.168], [0.0705, 0.1195, 0.2185]],
    ], other = (line) => line.map(([x, y, z]) => [-x, y, z]), [middle, ridge, valley, upper, lower] = lines, n = fine > 1 ? 24 : fine ? 12 : 8;
    sheet(g, other(upper), upper, 0, 1, n, PEAK, DARK, [other(valley), other(ridge), middle, ridge, valley]);
    for (const side of [(line) => line, other]) sheet(g, side(upper), side(lower), 0, 1, n, FIELD, DARK);
  } else {
    vent([[[-0.24, -0.0845], [0, -0.0835], [0.24, -0.0845]], [[-0.2, -0.0945], [0, -0.096], [0.2, -0.0945]]], 6, 2, 0.0022);
    vent([[[-0.13, 0.071], [0, 0.0715], [0.13, 0.071]], [[-0.115, 0.078], [0, 0.0785], [0.115, 0.078]]], 4, 2, 0.0019);
    g.set(FIELD); panel(g, onTop, [[0.03, -0.02], [0.05, -0.055], [0.062, -0.09], [0.058, -0.112]].map(([x, z]) => [[-x, z], [0, z], [x, z]]), 8, 10, 0.0026, { more: (u, v) => 0.013 * v ** 2 }); // a spoiler where the air leaves
  }
  for (const s of high ? [0] : [-1, 1]) lay(DECAL, [[0.95, 0.012], [0.4, 0.0125], [-0.4, 0.0125]].map(([c, w], i) => { const y = [0.1, 0.13, 0.1445][i]; return [[s * 0.3 - 0.02 / max(c, 0.5), y], [s * 0.3 + 0.02 / max(c, 0.5), y]]; }), 2, 6, 0.0012, { rim: false });
  neck(g, fine);
}

/** Open at the face and below: goggles over the eyes and a scarf over mouth and nose. */
export function addOpen(g, fine) {
  const { onShell, shellAt, seen, rim, turn, line } = OPEN, { lay } = tools(g, fine, OPEN);
  const brow = line([[-0.1425, 0.062], [-0.05, 0.057], [0.03, 0.049], [0.08, 0.0485], [0.13, 0.0525]]), rear = straight([[-0.115, 0.043], [-0.08, 0.041], [-0.03, 0.0365], [0.01, 0.0385], [0.035, 0.0475], [0.056, 0.066]]), [SIDE, BACK, TALL] = fine > 1 ? [14, 24, 14] : [8, 15, fine ? 9 : 6], n = 2 * (SIDE + BACK);
  const y = (d, t) => mix(rim(d), brow(d), t), cut = Array.from({ length: TALL + 1 }, (_, i) => { let d = 1.2; for (let k = 0; k < 30; k++) { const h = y(d, i / TALL); d = turn(rear(h), h); } return d; });
  g.bone(BONE.head).casts(true);
  skin(g, cut.map((d, i) => ring((a) => y(a, i / TALL), d, OPEN, [SIDE, BACK])), (i, j) => (j < SIDE || j >= n - SIDE ? null : SHELL));
  const crown = fine > 1 ? 24 : fine ? 14 : 10; skin(g, Array.from({ length: crown + 1 }, (_, i) => ring((d) => mix(brow(d), 0.148, 1 - (1 - i / crown) ** 1.3), cut[TALL], OPEN, [SIDE, BACK])), () => SHELL);
  // one edge runs round the whole opening: the brow, down behind the cheeks and along the neck
  const loop = [];
  for (let i = -SIDE; i < SIDE; i++) { const d = cut[TALL] * i / SIDE; loop.push([d, brow(d)]); }
  for (let i = TALL; i > 0; i--) loop.push([cut[i], y(cut[i], i / TALL)]);
  for (let i = 0; i < 2 * BACK; i++) { const d = mix(cut[0], TAU - cut[0], i / 2 / BACK); loop.push([d, rim(d > PI ? TAU - d : d)]); }
  for (let i = 0; i < TALL; i++) loop.push([-cut[i], y(cut[i], i / TALL)]);
  const lip = loop.map(onShell).map(([p, q]) => add(p, mul(q, 0.0012))), into = (k, h) => lip.map(([x, v, z]) => [x * k, v * k + h, z * k]);
  g.casts(false).set(DARK).tube([...lip, lip[0]], 0.0048, { n: 1, seg: fine > 1 ? 12 : fine ? 7 : 5, caps: false });
  const inside = (rings, look, shade) => { const list = rings.flat(), m = lip.length; g.shade(shade).set(look).surf(m, rings.length - 1, (u, v) => list[Math.round(v * (rings.length - 1)) * m + Math.round(u * m) % m], { wrapU: true, flip: true }); g.shade(1); };
  inside([lip, into(0.9, 0.002), into(0.8, 0.004)], PADDING, 0.6); inside([into(0.8, 0.004), into(0.4, 0), into(0, 0)], HOLLOW, 0.2);
  // the face: what goggles and scarf leave of it
  const shape = [[-0.115, 0.035, 0.03], [-0.1, 0.053, 0.055], [-0.07, 0.0675, 0.072], [-0.03, 0.0755, 0.0815], [0.02, 0.0795, 0.084], [0.055, 0.074, 0.076], [0.075, 0.062, 0.062]];
  skin(g, shape.map(([h, w, d]) => Array.from({ length: 24 }, (_, i) => { const a = i / 24 * TAU; return [w * sin(a), h, 0.03 + d * cos(a) + 0.018 * exp(-(((h + 0.03) / 0.02) ** 2)) * max(0, cos(a)) ** 14]; })), () => FLESH);
  // the scarf: over the nose, round the chin and down into the collar; [height in front, how much higher behind, half width, front, back]
  const seg = fine > 1 ? 72 : fine ? 44 : 26, folds = (a, i) => 0.0022 * sin(i * 1.9 + 2.4 * sin(a) + 1.1 * cos(2 * a)) + 0.0016 * sin(a * 7 + i * 1.3) * sstep(3, 7, i);
  const wrap = [[-0.03, 0.012, 0.0735, 0.108, -0.045], [-0.0265, 0.012, 0.077, 0.1165, -0.0485], [-0.031, 0.011, 0.079, 0.1205, -0.05], [-0.042, 0.009, 0.0795, 0.1185, -0.051], [-0.054, 0.007, 0.0785, 0.1145, -0.052], [-0.066, 0.005, 0.0765, 0.1115, -0.053], [-0.079, 0.003, 0.0735, 0.1085, -0.0545], [-0.092, 0.002, 0.071, 0.103, -0.057], [-0.105, 0, 0.0695, 0.0905, -0.062], [-0.118, 0, 0.0715, 0.0755, -0.069], [-0.132, 0, 0.0755, 0.0655, -0.0775], [-0.146, 0, 0.0785, 0.0575, -0.0845], [-0.158, 0, 0.0775, 0.049, -0.0865], [-0.166, 0, 0.069, 0.034, -0.08], [-0.166, 0, 0.055, 0.012, -0.066]];
  g.casts(true); skin(g, wrap.map(([h, up, w, front, back], i) => Array.from({ length: seg }, (_, j) => {
    const a = (j + 0.5) / seg * TAU, c = cos(a), side = (1 - c) / 2, nose = 0.0105 * exp(-(((h + 0.036) / 0.02) ** 2)) * max(0, c) ** 12, f = i > 1 ? folds(a, i) : 0;
    return [(w + f) * sin(a), h + up * side - 0.013 * (i < 5 ? sin(a) ** 2 * (1 - i / 5) : 0) + 0.004 * nose / 0.0105, mix(back, front, 0.5) + (front - back) / 2 * power(c, 0.95) + nose + f * c];
  })), () => SCARF, undefined, (i, j) => (i < 1 || i > 12 ? 0.35 : 0.75 + 0.25 * sstep(-0.002, 0.002, folds((j + 0.5) / seg * TAU, i))));
  g.casts(false);
  // the strap under the chin, on its rivets
  for (const s of [-1, 1]) {
    const [p, n] = onShell(seen(s, 0.027, -0.082));
    g.set(DARK).sweep([add(p, mul(n, 0.002)), [s * 0.0935, -0.107, 0.042], [s * 0.052, -0.1265, 0.058], [0, -0.1315, 0.062]], () => [[-0.0011, -0.0085], [0.0011, -0.0085], [0.0011, 0.0085], [-0.0011, 0.0085]], { n: 4, up: [0, 0, 1] });
    g.set(SCREW).in(mm(Tr(...add(p, mul(n, 0.002))), Ry(atan2(n[0], n[2]))), () => g.lathe([[0.0075, -0.002], [0.0075, 0.0015], [0.0055, 0.003], [0, 0.003]], 12));
    // a pair of lines over the crown, and a field at the ear
    const turned = (x, h) => { let d = 0; for (let k = 0; k < 20; k++) d += (x - shellAt(d, h)[0]) * 5; return d; };
    lay(DECAL, fine > 1 ? Array.from({ length: 12 }, (_, i) => mix(0.0625, 0.1365, i / 11)).map((h) => [-1, 1].map((edge) => [turned(s * 0.034 + edge * 0.0075, h), h])) : [0.0625, 0.1, 0.1325].map((h) => { const w = 0.0075 / max(0.35, cos((h / 0.148) ** 2 * PI / 2)) / 0.13; return [[s * 0.3 - w, h], [s * 0.3 + w, h]]; }), 1, fine > 1 ? 22 : 8, 0.0012, { rim: false });
    lay(FIELD, [[[0.024, -0.062], [0.024, -0.034]], [[-0.03, -0.0705], [-0.03, -0.033]], [[-0.085, -0.066], [-0.085, -0.0335]], [[-0.118, -0.049], [-0.118, -0.0355]]].map((q) => q.map(([z, h]) => seen(s, z, h))), 3, 10, 0.0012);
  }
  goggles(g, lay, fine, OPEN);
  neck(g, fine);
}
