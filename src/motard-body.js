// Everything of the Motard 450 that stays on the chassis: frame, bodywork, cooling, engine, exhaust, foot controls.
// Shapes from the owner's drawing, in its own space (x forward, y up, z to the rider's right, metres); FIT puts them on the physics.
import { TAU, rad, mix, sstep, add, sub, mul, dot, cross, len, norm, mm, Tr, Rx, Rz, xf, inv, aim, curve, circle, ell, rpoly, hull } from './builder.js';
import { BONE } from './bones.js';
import { DRAWN, FIT, SPEC } from './fit.js';
import { shapeOf, shroudUV, sideUV } from './livery.js';
import { mat } from './look.js';
import { BARE, DUST, around, banjo, block, bolt, bothWays, dusty, hex, hoseClamp, made, refined, ring, speck, tie, weld } from './motard-parts.js';
import { TAIL } from './physics.js';
import { PIPES, PLASTICS } from './styles.js';

const { sin, cos, abs, PI, min, max, hypot, pow, atan2, sign, round } = Math;
const { HEAD, PIVOT, SPROCKET } = DRAWN, CRANK = [0.835, 0.405], CLUTCH = [0.735, 0.424];
const STEER = mm(Tr(...HEAD), Rz(rad(SPEC.rake))), CYLINDER = mm(Tr(...CRANK), Rz(rad(-4))); // the steering axis and the cylinder run up their y
const BORE = SPEC.bore / 2000, WALL = BORE + 0.017, FOOT = 0.074, DECK = SPEC.stroke / 2000 + 0.130, CAMS = DECK + 0.088; // half widths, then heights above the crank

// Named after the parts of livery.js BIKE they belong to; a second colour is a piece's own until the player paints the part.
const FRAME = made('powder', mat('paint', 'frame')), SUBFRAME = mat('bright', 'subframe'), RUB = made('scuffed', mat('plastic', 'frameGuards')), STEEL = mat('bright', 'bolts');
const SHROUD = mat('livery', 0xffffff, 'shroud'), SIDE = mat('livery', 0xffffff, 'side'), BLADE = made('moulded', mat('paint', 'blade')), TAIL_PLASTIC = made('moulded', mat('paint', 'tail')), BELLY = made('carbon', mat('anod', 'belly')), INSIDE = mat('plastic', 'inside');
const TANK = mat('paint', 'tank'), CAPS = mat('anod', 'caps'), BREATHER = mat('plastic', 0x131415, 'caps'), SEAT = made('hide', mat('rubber', 'seat')), SEAMS = mat('plastic', 'seams');
const CAST = mat('cast', 'cases'), STARTER = mat('anod', 0x1d1e21, 'cases'), COVER = mat('cast', 'covers'), GLASS = mat('chrome', 0x6b4416, 'covers'), GUARD = mat('plastic', 'chainGuide'), HOSE = mat('rubber', 'hoses'), TIE = mat('plastic', 0x131415, 'hoses');
const CORE = mat('metal', 'radiators'), RADIATOR = mat('bright', 0x54575b, 'radiators'), GRILLE = mat('plastic', 'louvres'), THROTTLE = mat('bright', 'intake'), SENSOR = mat('plastic', 0x131415, 'intake'), INJECTOR = mat('bright', 0x7d6a45, 'intake');
const SEAM = mat('metal', 0x4a4641, 'header'), SHIELD = made('carbon', mat('anod', 'shield')), CAN = mat('metal', 'can'), CAN_END = mat('anod', 'canEnds'), BAND = mat('bright', 0x54575b, 'canEnds'), OUTLET = mat('anod', 0x1d1e21, 'canEnds');
const PEG = mat('anod', 'pegs'), PEG_MOUNT = mat('cast', 0x6d6f72, 'pegs'), PEG_END = mat('metal', 0x8b8d8f, 'pegs'), PEDAL = mat('bright', 'pedals'), TOE = mat('anod', 0x2a2c30, 'pedals'), STAND = made('powder', mat('paint', 0x1b1c1f, 'pedals')), CYLINDER_REAR = mat('anod', 0x1d1e21, 'pedals');

const rect = (a, b, r, seg = 3) => rpoly([[-a, -b], [a, -b], [a, b], [-a, b]], r, seg);

function frame(g) {
  const top = xf(STEER, [-0.004, 0.030, 0]), low = xf(STEER, [-0.004, -0.030, 0]);
  g.casts(true).set(FRAME).dirt(DUST, dusty(0.5, -0.1));
  g.in(mm(STEER, Rx(-PI / 2)), () => g.lathe([[0, -0.064], [0.034, -0.064], [0.034, -0.052], [0.0295, -0.046], [0.0295, 0.046], [0.034, 0.052], [0.034, 0.064], [0, 0.064]], 18));
  g.both(() => {
    g.sweep([[top[0], top[1], 0.014], [0.955, 0.930, 0.062], [0.800, 0.826, 0.096], [0.678, 0.700, 0.103], [0.612, 0.560, 0.110], [0.592, 0.455, 0.112]], () => ell(0.0135, 0.0185, 12, 0.8), { n: 4, up: [0, 0, 1], caps: false });
    g.tube([[low[0], low[1], 0.014], [0.985, 0.815, 0.066], [0.880, 0.775, 0.090], [0.770, 0.792, 0.097]], 0.0115, { n: 4, seg: 8, caps: false });
    g.tube([[0.770, 0.792, 0.097], [0.862, 0.640, 0.080]], 0.0095, { seg: 8, caps: false });
    g.tube([[0.976, 0.478, 0.008], [0.966, 0.400, 0.030], [0.930, 0.305, 0.062], [0.860, 0.272, 0.072], [0.740, 0.270, 0.078], [0.650, 0.292, 0.092], [0.604, 0.350, 0.108]], 0.0125, { n: 4, seg: 10, caps: false });
    g.in(Tr(0, 0, 0.1135), () => g.ext(rpoly([[0.560, 0.335], [0.590, 0.300], [0.640, 0.300], [0.632, 0.390], [0.640, 0.470], [0.632, 0.585], [0.598, 0.590], [0.566, 0.500], [0.545, 0.425]], 0.014, 2), 0.009, 0.0015));
  });
  g.tube([[low[0], low[1], 0], [1.020, 0.620, 0], [0.980, 0.478, 0]], 0.0165, { n: 5, seg: 12, caps: false });
  g.casts(false);
  g.tube([[0.744, 0.270, -0.078], [0.744, 0.270, 0.078]], 0.010, { seg: 8, caps: false }); g.tube([[0.632, 0.735, -0.100], [0.632, 0.735, 0.100]], 0.012, { seg: 8, caps: false });
  g.tube([[0.905, 0.893, -0.076], [0.905, 0.893, 0.076]], 0.009, { seg: 6, caps: false }); g.both(() => g.tube([[0.880, 0.775, 0.090], [0.905, 0.893, 0.078]], 0.009, { seg: 6, caps: false }));
  g.set(STEEL).tube([[...PIVOT, -0.128], [...PIVOT, 0.128]], 0.0095, { seg: 10 });
  g.both(() => {
    bolt(g, [...PIVOT, 0.120], [0, 0, 1], 0.012, true, 0.008);
    for (const [x, y, z] of [[0.612, 0.575, 0.117], [0.625, 0.312, 0.117], [0.862, 0.640, 0.086]]) bolt(g, [x, y, z], [0, 0, 1], 0.0055, true);
  });
  if (g.fine) { // welds where the tubes meet
    g.set(FRAME); weld(g, ring([0.981, 0.482, 0], [-0.3, -1, 0], 0.0158));
    g.both(() => { weld(g, ring([0.642, 0.296, 0.094], [-1, 0.4, 0.2], 0.0119)); weld(g, ring([0.600, 0.520, 0.1105], [0.1, 1, 0], 0.0150)); });
  }
  // guards where the boots rub
  if (g.fine > 1) g.set(STEEL).both(() => { for (const [x, y, z] of [[0.634, 0.540, 0.1342], [0.611, 0.394, 0.1362]]) bolt(g, [x, y, z], [-0.1, 0, 1], 0.005); });
  g.set(RUB).both(() => g.skin([[[0.676, 0.560, 0.122], [0.640, 0.566, 0.135], [0.602, 0.552, 0.127]], [[0.664, 0.470, 0.124], [0.618, 0.470, 0.139], [0.566, 0.466, 0.127]], [[0.662, 0.372, 0.122], [0.612, 0.368, 0.136], [0.556, 0.372, 0.124]]], { nu: 8, nv: 8, t: 0.002 }));
}

function subframe(g) {
  g.casts(false).set(SUBFRAME).both(() => {
    g.tube([[0.742, 0.795, 0.082], [0.560, 0.830, 0.082], [0.360, 0.852, 0.080], [0.130, 0.892, 0.066]], 0.0095, { n: 3, seg: 8 });
    g.tube([[0.628, 0.600, 0.106], [0.560, 0.652, 0.1065], [0.480, 0.715, 0.1035], [0.330, 0.846, 0.082]], 0.0085, { n: 3, seg: 8, caps: false });
    bolt(g, [0.742, 0.795, 0.094], [0, 0, 1], 0.005, true); bolt(g, [0.628, 0.600, 0.110], [0, 0, 1], 0.005, true);
  });
  g.tube([[0.130, 0.892, -0.066], [0.130, 0.892, 0.066]], 0.008, { seg: 8 }); g.tube([[0.360, 0.852, -0.080], [0.360, 0.852, 0.080]], 0.008, { seg: 6, caps: false });
}

function seat(g) { // x, top height, half width, thickness
  const st = [[0.878, 0.991, 0.042, 0.014], [0.838, 0.978, 0.056, 0.034], [0.765, 0.947, 0.065, 0.054], [0.660, 0.921, 0.077, 0.060], [0.500, 0.911, 0.093, 0.056], [0.340, 0.917, 0.098, 0.050], [0.180, 0.932, 0.088, 0.040], [0.080, 0.946, 0.068, 0.026], [0.040, 0.952, 0.050, 0.012]];
  const at = (u, v) => {
    const [x, y, w, h] = curve(st, u), a = v * TAU, c = cos(a), s = sin(a), sq = sign(c) * pow(abs(c), 0.42), sy = s > 0 ? pow(s, 0.34) : -pow(-s, 0.3), k = u > 0 && u < 1 ? 1 : 0.2;
    return [x, y - h * 0.5 + sy * h * 0.5 * k - 0.007 * sq * sq * (s > 0 ? 1 : 0), sq * w * (s < -1e-9 ? 0.97 : 1) * k]; // sin(TAU) is not quite 0, and the seam must close
  };
  g.casts(true).set(SEAT).surf(34, 24, at, { wrapV: true, solid: true });
  if (!g.fine) return;
  g.casts(false).set(SEAMS); // seams: a cord along both edges, and two across, where the cover changes
  const cord = (n, f) => g.tube(Array.from({ length: n + 1 }, (_, i) => f(i / n)), 0.0014, { n: 1, seg: 4, caps: false });
  for (const v of [0.085, 0.415]) cord(40, (t) => at(mix(0.04, 0.985, t), v));
  for (const u of [0.36, 0.80]) cord(20, (t) => at(u, mix(0.02, 0.48, t)));
}

// x, top height, half width, depth: a saddle over the frame rails, widest where the knees grip it
const SADDLE = [[1.022, 0.950, 0.030, 0.060], [1.012, 0.972, 0.056, 0.120], [0.978, 0.993, 0.080, 0.180], [0.930, 0.999, 0.095, 0.212], [0.870, 0.985, 0.099, 0.208], [0.810, 0.956, 0.092, 0.180], [0.750, 0.928, 0.078, 0.130], [0.705, 0.908, 0.056, 0.080]];
function tank(g) {
  g.casts(true).set(TANK).surf(26, 30, (u, v) => { // both ends are pulled shut
    const [x, y, w, h] = curve(SADDLE, u), c = cos(v * TAU), s = sin(v * TAU), k = u > 0 && u < 1 ? 1 : 0.001;
    return [x, y - h / 2 + sign(s) * pow(abs(s), s > 0 ? 0.62 : 0.45) * h / 2 * k, sign(c) * pow(abs(c), 0.62) * w * k * (s > 0 ? 1 - 0.10 * s * s : 1)];
  }, { wrapV: true, solid: true });
  // moulding seam, filler neck, ribbed cap, breather hose up to the steering stem
  g.casts(false).tube(Array.from({ length: 15 }, (_, i) => { const [x, y] = curve(SADDLE, mix(0.02, 0.80, i / 14)); return [x, y + 0.0006, 0]; }), 0.0022, { n: 1, seg: 6, caps: false });
  g.in(mm(Tr(0.942, 0.998, 0), Rz(rad(3)), Rx(-PI / 2)), () => {
    g.lathe([[0.043, -0.010], [0.043, 0.002], [0.038, 0.006], [0.030, 0.006]], 20);
    const ribs = []; around(18, (a) => { for (const [t, r] of [[-0.30, 0.0351], [-0.13, 0.0379], [0.13, 0.0379], [0.30, 0.0351]]) ribs.push([r * cos(a + t / 18 * TAU), r * sin(a + t / 18 * TAU)]); });
    g.set(CAPS).in(Tr(0, 0, 0.016), () => g.ext(ribs, 0.020)); g.lathe([[0.030, 0.0255], [0.029, 0.0295], [0.012, 0.0305], [0.011, 0.0285], [0, 0.0285]], 16);
    g.set(BREATHER).tube([[0, 0, 0.028], [0, 0, 0.040]], 0.006, { seg: 8 });
  });
  g.set(HOSE).tube([[0.942, 1.034, 0], [0.946, 1.062, 0.006], [0.975, 1.078, 0.012], [1.004, 1.072, 0.010], [1.020, 1.054, 0.002]], 0.0030, { n: 4, seg: 6, caps: false });
  g.set(STEEL).both(() => bolt(g, [1.000, 0.936, 0.066], [0.3, 0.1, 1], 0.005));
}

const SHEETS = { shroud: [SHROUD, shroudUV], side: [SIDE, sideUV], blade: [BLADE], inside: [INSIDE] };
function panels(g) {
  g.both((right) => {
    const screws = [];
    for (const piece of ['shroud', 'side']) {
      const { skins, bolts } = PLASTICS[shapeOf(piece)][piece], made = [];
      for (const { part, rows, ...how } of skins) {
        const [material, at] = SHEETS[part];
        made.push(g.casts(true).set(material).skin(rows, { ...how, uv: at && ((u, v, p) => at(p[0], p[1], right > 0)), inner: INSIDE }));
      }
      for (const [x, y, z] of bolts) screws.push(z && g.fine <= 1 ? [[x, y, z], [0, 0.12, 1]] : upon(made, x, y));
    }
    g.casts(false).set(STEEL);
    for (const [p, d, flat] of screws) bolt(g, p, g.fine > 1 ? mul(flat, sign(dot(flat, d))) : d, 0.0052, true);
  });
}
/** Where these sheets are at a point of the side view, and which way they face. */
function upon(sheets, x, y) {
  for (const { ps, ns, w } of sheets) for (let i = 0; i + w + 1 < ps.length; i++) if ((i + 1) % w) for (const [a, b, c] of [[i, i + 1, i + w], [i + w + 1, i + w, i + 1]]) {
    const p = ps[a], q = sub(ps[b], p), r = sub(ps[c], p), d = q[0] * r[1] - r[0] * q[1], s = ((x - p[0]) * r[1] - r[0] * (y - p[1])) / d, t = (q[0] * (y - p[1]) - (x - p[0]) * q[1]) / d;
    if (s >= 0 && t >= 0 && s + t <= 1) return [add(p, add(mul(q, s), mul(r, t))), ns[a], norm(cross(q, r))];
  }
}

function tail(g) { // tip first. The drawing stops at x -0.176, 9 cm short of where the physics scrapes the tail: the first stations carry it there
  const { tip: [rise, wide], spine, across, cut = [], high = [0.1, 0.1], skin, bolts } = PLASTICS[shapeOf('tail')].tail, [x, y] = xf(inv(FIT), [0, TAIL.y, TAIL.z]), st = [[x, y + rise, wide], ...spine];
  // across the tail: side, shoulder crease, centre spine
  const rows = bothWays(across).map(([a, dy]) => st.map(([x, y, w], i) => [x + (cut[i] || 0) * a * a, y + dy * min(1, max(high[min(i, 1)], i * 0.22 - 0.09)), a * w]));
  const worn = (x, y, z, up) => sstep(TAIL.z + 0.11, TAIL.z, z) * (0.25 + 0.6 * speck(x, y, z)) * (up < -0.3 ? 1 : 0.75);
  g.casts(true).set(TAIL_PLASTIC).dirt(BARE, worn).skin(rows, { ...skin, nu: g.fine || skin.nu < st.length ? skin.nu : round(skin.nu * 0.68), inner: INSIDE }); g.dirt(); // the ground has rubbed its tip raw
  if (g.fine) { g.casts(false).set(STEEL); for (const z of [-bolts[2], bolts[2]]) bolt(g, [bolts[0], bolts[1], z], [0, 1, 0.15 * sign(z)], 0.0052); }
}

function belly(g) {
  const st = [[1.000, 0.424, 0.040], [0.990, 0.362, 0.070], [0.960, 0.292, 0.094], [0.890, 0.248, 0.106], [0.780, 0.238, 0.110], [0.680, 0.246, 0.106], [0.640, 0.258, 0.098]];
  const rows = [1, 0.97, 0.78, 0.4, 0, -0.4, -0.78, -0.97, -1].map((a) => st.map(([x, y, w], j) => { const e = abs(a) > 0.9 ? (abs(a) > 0.98 ? 0.046 : 0.016) : 0, f = j < 2 ? 0 : 1; return [x - e * (1 - f) * 0.9, y + e * f, a * w]; }));
  g.casts(false).set(BELLY).dirt(DUST, dusty(0.6)).skin(rows, { nu: 18, nv: 20, t: 0.0026, k: 0.08 }); g.dirt();
}

function airbox(g) {
  const st = [[0.585, 0.800, 0.060, 0.090], [0.560, 0.800, 0.078, 0.150], [0.440, 0.800, 0.086, 0.150], [0.320, 0.825, 0.080, 0.090], [0.280, 0.840, 0.064, 0.050]];
  g.casts(false).set(INSIDE).surf(8, 16, (u, v) => { const [x, y, w, h] = curve(st, u), a = v * TAU, c = cos(a), s = sin(a), k = u > 0 && u < 1 ? 1 : 0.001; return [x, y + sign(s) * pow(abs(s), 0.4) * h / 2 * k, sign(c) * pow(abs(c), 0.4) * w * k]; }, { wrapV: true, solid: true });
  // inner mudguard behind the shock
  g.skin([[[0.520, 0.745, -0.042], [0.496, 0.660, -0.040], [0.470, 0.580, -0.038]], [[0.512, 0.745, 0], [0.486, 0.660, 0], [0.460, 0.574, 0]], [[0.520, 0.745, 0.042], [0.496, 0.660, 0.040], [0.470, 0.580, 0.038]]], { nu: 4, nv: 4 });
}

function cooling(g) {
  g.both((side) => g.in(mm(Tr(1.030, 0.724, 0.099), Rz(rad(14))), () => {
    g.casts(true).set(CORE); block(g, g.fine ? 0.018 : 0.024, 0.204, 0.088);
    if (g.fine) { g.casts(false); for (let i = 0; i < 24; i++) g.in(Tr(0, -0.098 + i * 0.00852, 0), () => block(g, 0.024, 0.0022, 0.088)); for (let i = 0; i < 22; i++) g.in(Tr(0, 0, -0.042 + i * 0.004), () => block(g, 0.022, 0.204, 0.0006)); } // flat tubes, and fins between them
    g.casts(false).set(RADIATOR);
    for (const y of [-0.112, 0.112]) g.in(Tr(0, y, 0), () => g.ext(rect(0.018, 0.013, 0.009, 2), 0.094, 0.003));
    for (const z of [-0.046, 0.046]) g.in(Tr(0, 0, z), () => block(g, 0.028, 0.212, 0.006));
    g.set(GRILLE);
    for (let i = 0; i < 8; i++) g.in(mm(Tr(0.026, -0.086 + i * 0.0245, 0.001), Rz(rad(-34))), () => block(g, 0.024, 0.0028, 0.098));
    for (const z of [-0.047, 0.049]) g.in(Tr(0.026, 0, z), () => block(g, 0.012, 0.208, 0.004));
    if (side > 0) { // filler cap
      g.set(RADIATOR).tube([[0, 0.122, -0.024], [0, 0.134, -0.024]], 0.015, { seg: 12, caps: false });
      g.set(CAPS).in(mm(Tr(0, 0.138, -0.024), Rx(-PI / 2)), () => g.lathe([[0.015, -0.004], [0.018, -0.004], [0.018, 0.003], [0.011, 0.006], [0, 0.006]], 10));
    }
  }));
  for (const [r, ...way] of [
    [0.0115, [0.905, 0.362, 0.112], [0.940, 0.385, 0.125], [0.990, 0.470, 0.108], [1.028, 0.560, 0.094], [1.050, 0.606, 0.092]], [0.0100, [1.046, 0.612, 0.064], [1.030, 0.586, 0.030], [1.030, 0.586, -0.030], [1.046, 0.612, -0.064]],
    [0.0110, [1.004, 0.826, 0.068], [0.986, 0.800, 0.050], [0.960, 0.762, 0.038], [0.912, 0.705, 0.040], [0.884, 0.650, 0.046]], [0.0100, [1.004, 0.826, -0.068], [0.986, 0.800, -0.050], [0.958, 0.765, -0.034], [0.918, 0.725, 0], [0.895, 0.690, 0.030]],
  ]) {
    g.set(HOSE).tube(way, r, { n: 5, seg: 8, caps: false });
    if (g.fine) { g.set(STEEL); for (const t of [0.06, 0.93]) hoseClamp(g, curve(way, t), sub(curve(way, t + 0.02), curve(way, t - 0.02)), r); }
  }
  if (g.fine) return;
  g.set(STEEL); // clips
  for (const [p, d] of [[[0.918, 0.369, 0.117], [0.8, 0.5, 0.3]], [[1.040, 0.586, 0.093], [0.35, 0.9, 0]], [[0.890, 0.664, 0.045], [-0.4, -0.9, 0.1]]]) g.in(aim(p, d), () => g.lathe([[0.0118, 0], [0.0132, 0], [0.0132, 0.008], [0.0118, 0.008]], 10));
}

/** `n` points evenly spaced round the hull of some circles, `off` outside it. */
function alongHull(circles, n, off) {
  const h = hull(circles.map(([x, y, r]) => [x, y, r + off]), 40), run = [0], at = (i) => h[i % h.length];
  h.forEach((p, i) => run.push(run[i] + hypot(at(i + 1)[0] - p[0], at(i + 1)[1] - p[1])));
  return Array.from({ length: n }, (_, k) => { const s = (k + 0.35) / n * run[h.length], i = run.findIndex((x) => x > s) - 1, f = (s - run[i]) / (run[i + 1] - run[i]); return [0, 1].map((c) => mix(at(i)[c], at(i + 1)[c], f)); });
}

function crankcase(g) {
  const [cx, cy] = CRANK, cases = [[cx, cy, 0.086], [0.735, 0.422, 0.080], [0.672, 0.412, 0.056], [0.690, 0.345, 0.046], [0.862, 0.332, 0.034], [0.780, 0.318, 0.030]], screws = alongHull(cases, 11, -0.003);
  g.dirt(DUST, dusty(0.8, 0.08));
  g.casts(true).set(CAST).ext(hull(cases, 40), 0.144, 0.007);
  g.casts(false).ext(hull(cases.map(([x, y, r]) => [x, y, r + 0.004]), 40), 0.010, 0.002);
  for (const p of screws) g.tube([[...p, -0.066], [...p, 0.066]], 0.0085, { seg: 8 });
  g.in(Tr(0.668, 0.478, 0), () => g.ext(hull([[0, 0, 0.016], [0.05, -0.02, 0.02]], 14), 0.110, 0.003));
  g.set(STEEL); for (const p of screws) bolt(g, [...p, -0.066], [0, 0, -1], 0.0045);

  // ignition side: sprocket guard, cover, clutch slave cylinder
  const arc = (r) => Array.from({ length: 10 }, (_, i) => { const a = rad(62 - i / 9 * 150); return [SPROCKET[0] + r * cos(a), SPROCKET[1] + r * sin(a)]; }), left = [[cx, cy, 0.066], [0.790, 0.452, 0.026], [0.792, 0.356, 0.026]];
  g.set(GUARD).in(Tr(0, 0, -0.092), () => g.ext([...arc(0.055), ...arc(0.046).reverse()], 0.030)); g.in(Tr(0, 0, -0.1075), () => g.ext([...arc(0.055), ...arc(0.0193).reverse()], 0.003));
  g.set(COVER).in(Tr(0, 0, -0.0815), () => g.ext(hull(left, 32), 0.022, 0.004));
  g.in(mm(Tr(cx, cy, -0.092), Rx(PI)), () => g.lathe([[0.060, -0.002], [0.060, 0.004], [0.055, 0.012], [0.046, 0.016], [0.044, 0.013], [0.022, 0.013], [0.020, 0.016], [0.012, 0.017], [0, 0.017]], 28));
  g.set(STEEL); for (const p of alongHull(left, 8, -0.006)) bolt(g, [...p, -0.0915], [0, 0, -1], 0.0042);
  g.set(CAST).in(mm(Tr(0.722, 0.470, -0.082), Rx(PI)), () => g.lathe([[0.021, -0.012], [0.021, 0.010], [0.017, 0.014], [0, 0.014]], 16));

  // clutch side: cover, water pump, oil filter
  const right = [[...CLUTCH, 0.076], [cx + 0.004, cy, 0.058], [0.800, 0.336, 0.030], [0.880, 0.356, 0.026]];
  g.set(COVER).in(Tr(0, 0, 0.0815), () => g.ext(hull(right, 36), 0.024, 0.004));
  g.in(Tr(...CLUTCH, 0.092), () => g.lathe([[0.071, 0], [0.071, 0.007], [0.067, 0.014], [0.058, 0.019], [0.055, 0.016], [0.032, 0.016], [0.029, 0.020], [0, 0.021]], 32));
  g.in(Tr(cx + 0.006, cy + 0.002, 0.092), () => g.lathe([[0.036, 0], [0.036, 0.004], [0.031, 0.009], [0.014, 0.010], [0.012, 0.007], [0, 0.007]], 20));
  g.set(STEEL); around(7, (a) => bolt(g, [CLUTCH[0] + 0.0645 * cos(a + 0.3), CLUTCH[1] + 0.0645 * sin(a + 0.3), 0.105], [0, 0, 1], 0.0042));
  for (const p of alongHull(right, 11, -0.006)) if (hypot(p[0] - CLUTCH[0], p[1] - CLUTCH[1]) > 0.078) bolt(g, [...p, 0.0925], [0, 0, 1], 0.0042);
  g.set(CAST).in(Tr(0.884, 0.356, 0.092), () => g.lathe([[0.031, 0], [0.031, 0.010], [0.026, 0.016], [0.012, 0.019], [0.010, 0.024], [0, 0.024]], 18));
  g.tube([[0.884, 0.356, 0.108], [0.898, 0.358, 0.113], [0.918, 0.368, 0.118]], 0.0100, { n: 3, seg: 10 });
  g.in(Tr(0.806, 0.334, 0.092), () => g.ext(hull([[-0.018, 0, 0.011], [0.018, 0, 0.011], [0, 0, 0.021]], 18), 0.010, 0.002));
  g.set(STEEL); for (const x of [0.788, 0.824]) bolt(g, [x, 0.334, 0.097], [0, 0, 1], 0.004); around(3, (a) => bolt(g, [0.884 + 0.026 * cos(a + 0.5), 0.356 + 0.026 * sin(a + 0.5), 0.100], [0, 0, 1], 0.0038));
  if (g.fine) { // ribs on the case, oil filler, and the loom from the ignition up to the frame
    g.set(CAST); for (let i = 0; i < 5; i++) g.in(mm(Tr(0.905 - i * 0.004, 0.470 - i * 0.034, 0), Rz(rad(38 - i * 17))), () => block(g, 0.016, 0.004, 0.118));
    g.set(CAPS).in(Tr(0.777, 0.452, 0.094), () => { g.lathe([[0.0135, 0], [0.0135, 0.006], [0.0115, 0.008], [0, 0.008]], 12); g.in(Tr(0, 0, 0.0095), () => block(g, 0.022, 0.0045, 0.006)); });
    const loom = [[0.792, 0.452, -0.090], [0.782, 0.486, -0.098], [0.752, 0.524, -0.106], [0.728, 0.590, -0.112], [0.716, 0.680, -0.104], [0.700, 0.760, -0.086]]; // clear of a second pipe on this side
    g.dirt().set(HOSE).tube(loom, 0.0042, { n: 4, seg: 6, caps: false }); g.set(TIE); for (const t of [0.35, 0.6, 0.85]) tie(g, curve(loom, t), sub(curve(loom, t + 0.02), curve(loom, t)), 0.0042);
  }
  if (g.fine > 1) engineTrim(g);
  g.dirt();
}

/** What else is screwed to the engine where one looks at it from close by. */
function engineTrim(g) {
  // right: sight glass, oil line up to the head, and the plates that hold the engine in front
  g.set(STEEL).in(Tr(0.716, 0.344, 0.0915), () => { g.lathe([[0.0125, 0], [0.0125, 0.005], [0.0095, 0.006], [0.0085, 0.003]], 18); g.set(GLASS).lathe([[0.0088, 0.0028], [0, 0.0042]], 14); });
  g.set(STEEL); banjo(g, [0.838, 0.508, 0.0665], [0, 0, 1], [0, 1, 0.1]); banjo(g, [0.838, 0.636, 0.0705], [0, 0, 1], [0, -1, 0]); // between the cylinder and the header
  g.set(HOSE).tube([[0.838, 0.514, 0.0685], [0.838, 0.535, 0.0712], [0.838, 0.585, 0.0712], [0.838, 0.628, 0.0710]], 0.0040, { n: 4, seg: 8, caps: false });
  g.both(() => {
    g.set(FRAME).in(Tr(0, 0, 0.0780), () => g.ext(hull([[0.896, 0.395, 0.013], [0.948, 0.352, 0.014], [0.958, 0.400, 0.010]], 16), 0.005, 0.0012)); g.set(STEEL);
    for (const [x, y] of [[0.896, 0.395], [0.948, 0.352], [0.958, 0.400]]) bolt(g, [x, y, 0.0805], [0, 0, 1], 0.0055, true);
  });
  // left: plugs in the ignition cover, the slave cylinder's hose and screws, the gear that starts it
  g.in(mm(Tr(...CRANK, -0.1085), Rx(PI)), () => { g.set(CAPS).lathe([[0.0130, 0], [0.0130, 0.003], [0.0105, 0.0045], [0, 0.0045]], 20); g.in(Tr(0, 0, 0.0035), () => hex(g, 0.0062, 0, 0.006)); });
  g.set(STEEL); bolt(g, [0.860, 0.443, -0.1068], [0, 0, -1], 0.006); around(3, (a) => bolt(g, [0.722 + 0.0165 * cos(a + 0.4), 0.470 + 0.0165 * sin(a + 0.4), -0.0950], [0, 0, -1], 0.0032));
  banjo(g, [0.722, 0.470, -0.0975], [0, 0, -1], [0, 1, 0]);
  g.set(COVER).in(Tr(0, 0, -0.0790), () => g.ext(hull([[0.800, 0.492, 0.022], [0.768, 0.512, 0.016]], 24), 0.016, 0.004)); g.set(STEEL); for (const [x, y] of [[0.812, 0.506], [0.760, 0.520], [0.790, 0.476]]) bolt(g, [x, y, -0.0868], [0, 0, -1], 0.0038);
}

function cylinder(g) {
  g.in(CYLINDER, () => {
    // barrel, head, timing chain tunnel
    g.casts(true).set(CAST); g.vext(rect(WALL - 0.005, WALL - 0.004, 0.026), FOOT, DECK, 0); g.vext(rect(WALL - 0.004, WALL, 0.024), DECK, CAMS, 0);
    g.casts(false); g.vext(rect(WALL, WALL - 0.001, 0.024), FOOT, FOOT + 0.012, 0.002); g.vext(rect(WALL, WALL, 0.020), DECK - 0.012, DECK, 0.0015);
    for (let i = 0; i < 3; i++) g.vext(rect(WALL - 0.003, WALL - 0.002, 0.025), FOOT + 0.022 + i * 0.014, FOOT + 0.0255 + i * 0.014, 0);
    g.vext(rpoly([[-0.030, -WALL - 0.012], [0.030, -WALL - 0.012], [0.034, -WALL + 0.010], [-0.034, -WALL + 0.010]], 0.008, 2), 0.030, DECK, 0.002); g.vext(rpoly([[-0.034, -WALL - 0.013], [0.034, -WALL - 0.013], [0.038, -WALL + 0.010], [-0.038, -WALL + 0.010]], 0.008, 2), DECK, CAMS, 0.002);
    g.vext(rect(WALL + 0.002, WALL + 0.003, 0.022), DECK + 0.001, DECK + 0.014, 0.0015); g.vext(rect(WALL + 0.001, WALL + 0.005, 0.018), CAMS - 0.012, CAMS, 0.0015);
    if (g.fine > 1) { // the bores of its long screws, more ribs, the chain's tensioner
      g.set(CAST).both(() => { for (const x of [-1, 1]) g.tube([[x * (WALL - 0.011), FOOT + 0.006, WALL - 0.011], [x * (WALL - 0.011), CAMS - 0.010, WALL - 0.011]], 0.0100, { seg: 12, caps: false }); });
      for (let i = 0; i < 4; i++) g.vext(rect(WALL - 0.002, WALL - 0.001, 0.024), DECK + 0.024 + i * 0.013, DECK + 0.0272 + i * 0.013, 0.0008);
      g.in(aim([-WALL - 0.001, DECK + 0.018, -WALL + 0.018], [-1, 0, 0]), () => { g.ext(hull([[0, 0.016, 0.006], [0, -0.016, 0.006], [0, 0, 0.012]], 14), 0.008, 0.001); g.set(STEEL); hex(g, 0.0085, 0.004, 0.014); for (const y of [-0.016, 0.016]) bolt(g, [0, y, 0.004], [0, 0, 1], 0.0035); }); g.set(CAST);
    }
    // ports
    g.in(aim([WALL - 0.012, DECK + 0.040, 0], [1, -0.06, 0]), () => g.lathe([[0.034, 0], [0.030, 0.012], [0.027, 0.020], [0.027, 0.026], [0.020, 0.026]], 16));
    g.in(aim([-WALL + 0.012, DECK + 0.050, 0], [-1, 0.55, 0]), () => g.lathe([[0.036, 0], [0.031, 0.014], [0.029, 0.026], [0.0225, 0.026]], 16));
    g.tube([[0.030, DECK + 0.052, WALL - 0.004], [0.034, DECK + 0.058, WALL + 0.010]], 0.014, { seg: 12 });
    g.set(STEEL).both(() => { for (const x of [-1, 1]) { bolt(g, [x * (WALL + 0.001), FOOT + 0.012, 0.036], [0, 1, 0], 0.005, true); bolt(g, [x * 0.034, DECK + 0.022, WALL + 0.001], [0, 0, 1], 0.005, true); bolt(g, [x * 0.050, CAMS + 0.010, WALL - 0.004], [0, 1, 0], 0.0045); } bolt(g, [0, CAMS + 0.024, WALL * 0.62], [0, 1, 0], 0.0045); });
    // cam cover with the two cam bulges
    g.casts(true).set(COVER); g.vext(rect(WALL - 0.001, WALL + 0.004, 0.018), CAMS + 0.001, CAMS + 0.010, 0.002);
    const bulge = (x, from) => Array.from({ length: 10 }, (_, i) => { const a = rad(from + i / 9 * 128); return [x + 0.0235 * 1.05 * cos(a), 0.0235 * 1.02 * sin(a)]; });
    g.sweep([[0, CAMS + 0.012, -WALL + 0.002], [0, CAMS + 0.012, WALL - 0.002]], () => [...bulge(0.031, 0), ...bulge(-0.031, 52), [-0.0545, -0.008], [0.0545, -0.008]], { up: [0, 1, 0] });
    g.casts(false).set(TIE).in(mm(Tr(0, CAMS + 0.018, 0), Rx(-PI / 2)), () => g.lathe([[0.014, 0], [0.014, 0.016], [0.019, 0.018], [0.019, 0.030], [0.015, 0.034], [0, 0.034]], 14)); g.in(Tr(-0.022, CAMS + 0.044, 0), () => block(g, 0.030, 0.014, 0.020));
  });
}

function intake(g) {
  const from = xf(CYLINDER, [-WALL - 0.012, DECK + 0.064, 0]), d = norm([-1, 0.42, 0]), at = (k) => add(from, mul(d, k));
  g.casts(false).set(STARTER).in(Tr(0.748, 0.530, 0), () => g.lathe([[0, -0.066], [0.018, -0.066], [0.021, -0.062], [0.021, 0.040], [0.024, 0.042], [0.024, 0.054], [0.016, 0.058], [0, 0.058]], 14)); // starter motor
  g.set(STEEL); bolt(g, [0.748, 0.551, 0.010], [0, 1, 0], 0.004, true); g.both(() => bolt(g, [0.732, 0.544, 0.054], [0, 0, 1], 0.003));
  g.set(HOSE).in(aim(at(-0.004), d), () => g.lathe([[0.026, 0], [0.030, 0.002], [0.030, 0.026], [0.026, 0.028]], 16));
  g.set(THROTTLE).in(aim(at(0.022), d), () => g.lathe([[0.026, 0], [0.026, 0.052], [0.030, 0.054], [0.030, 0.060], [0.024, 0.060]], 16));
  g.in(Tr(...at(0.050)), () => {
    g.tube([[0, 0, -0.044], [0, 0, 0.040]], 0.009, { seg: 10, caps: false }); g.in(Tr(0, 0, 0.044), () => g.lathe([[0.006, -0.004], [0.022, -0.004], [0.022, -0.001], [0.019, 0.001], [0.022, 0.003], [0.022, 0.006], [0.006, 0.006]], 14));
    g.set(SENSOR).in(Tr(0, 0, -0.046), () => block(g, 0.040, 0.034, 0.018));
  });
  if (g.fine > 1) { g.set(STEEL); for (const k of [0.002, 0.018, 0.084]) hoseClamp(g, at(k), d, k > 0.05 ? 0.0312 : 0.0302); }
  const j = at(0.030); g.set(INJECTOR).tube([[j[0], j[1] - 0.020, 0], [j[0] - 0.012, j[1] - 0.060, 0]], 0.008, { seg: 8 });
  g.set(HOSE).tube([at(0.080), add(at(0.105), [0, 0.006, -0.012]), [0.640, 0.760, -0.034], [0.580, 0.790, -0.036]], [0.030, 0.031, 0.034, 0.038], { n: 3, seg: 14, caps: false });
}

/** The colour of dark titanium that has been hot: blue, purple, straw and then bare, `run` metres from the engine. */
function heat(run) {
  const s = run / 0.72, bare = [0.584, 0.521, 0.434];
  return made('titanium', mat('bright', bare.reduce((color, base, i) => {
    let c = mix([0.30, 0.46, 0.86][i], [0.62, 0.36, 0.62][i], sstep(0.02, 0.16, s)); c = mix(c, [1.05, 0.78, 0.42][i], sstep(0.12, 0.34, s)); c = mix(c, base, sstep(0.34, 0.85, s)) * (0.6 + 0.4 * base) * mix(0.32, 0.085, sstep(0.2, 0.8, s));
    return color * 256 + round((1.055 * pow(c, 1 / 2.4) - 0.055) * 255);
  }, 0), 'header'));
}
/** A titanium pipe along `path`, one colour per ring of faces; section(t) gives its outline; run: how far from the engine it begins. */
function titanium(g, path, section, run = 0) {
  const n = path.length - 1, rings = path.map((p, i) => { const m = aim(p, sub(path[min(i + 1, n)], path[max(i - 1, 0)])); return section(i / n).map(([x, y]) => xf(m, [x, y, 0])); }), k = rings[0].length, faces = [];
  const normals = rings.map((ring, i) => ring.map((_, j) => norm(cross(sub(ring[(j + 1) % k], ring[(j + k - 1) % k]), sub(rings[min(i + 1, n)][j], rings[max(i - 1, 0)][j])))));
  for (let j = 0; j < k; j++) { const next = (j + 1) % k; faces.push(j, next, next + k, j, next + k, j + k); }
  if (g.fine > 1) { // in one piece, each ring with the colour of its place
    const colors = rings.map((_, i) => heat(run += i && len(sub(path[i], path[i - 1]))).color), all = rings.flat(), list = [];
    for (let i = 0; i < n; i++) for (const f of faces) list.push(f + i * k);
    return void g.set(heat(run)).emit(all, normals.flat(), all, list, undefined, all.map((_, i) => colors[i / k | 0]));
  }
  for (let i = 0; i < n; i++) {
    const step = len(sub(path[i + 1], path[i])), ps = [...rings[i], ...rings[i + 1]];
    g.set(heat(run + step / 2)).emit(ps, [...normals[i], ...normals[i + 1]], ps, faces); run += step;
  }
}

const along = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));

/** The header, from the cylinder to the silencer. */
function pipe(g, way, side) {
  const radius = [0.0205, 0.0205, 0.0205, 0.0205, 0.0207, 0.0210, 0.0212, 0.0212, 0.0212, 0.0215, 0.0230, 0.0245], last = way.length - 1, on = (k) => curve(way, k / last), end = last - 1.265; // on: at a point of the way, by its number
  const facets = g.fine > 1 ? 24 : 14;
  g.casts(true); titanium(g, along(last * (g.fine > 1 ? 7 : 5), (t) => curve(way, t)), (t) => circle(0, 0, curve(radius, t), facets));
  g.casts(false).set(STEEL); const joint = on(end); g.in(aim(joint, sub(on(end + 0.11), joint)), () => { g.lathe([[0.0240, -0.007], [0.0262, -0.007], [0.0262, 0.007], [0.0240, 0.007]], 16); block(g, 0.010, 0.062, 0.010); });
  if (g.fine) { // two springs hold the joint, and beads close the bends
    const along = norm(sub(on(end + 0.165), on(end - 0.165))), side = norm(cross(along, [0, 1, 0]));
    for (const s of [-1, 1]) {
      const m = aim(add(joint, add(mul(side, s * 0.0315), mul(along, -0.026))), along);
      g.in(m, () => { for (const z of [-0.001, 0.053]) g.in(Tr(0.004 * s, 0, z), () => block(g, 0.013, 0.006, 0.0018)); }); // hooked into an ear at either end
      const n = g.fine > 1 ? 88 : 60, turn = TAU / 8;
      g.tube(Array.from({ length: n + 1 }, (_, i) => xf(m, [0.0038 * cos(i * turn), 0.0038 * sin(i * turn), i / n * 0.052])), g.fine > 1 ? 0.00115 : 0.0009, { n: 1, seg: 3, caps: false });
    }
    g.set(SEAM); for (const k of [2.2, 6.82, 8.8]) weld(g, ring(on(k), sub(on(k + 0.11), on(k - 0.11)), curve(radius, k / last) - 0.0010), 0.0021);
  }
  if (g.fine > 1) { // a clamp where the silencer begins, and the lambda probe with its lead
    g.set(BAND).in(aim(way.at(-1), sub(way.at(-1), on(last - 0.1))), () => g.lathe([[0.0245, -0.011], [0.0268, -0.010], [0.0268, 0.005], [0.0245, 0.006]], 24));
    const p = on(1.7), d = norm([0.25, 1, side * 0.5]), q = (k) => add(p, mul(d, k));
    g.set(SEAM).in(aim(q(0.019), d), () => { g.lathe([[0.0105, 0], [0.0095, 0.006]], 14); hex(g, 0.0098, 0.006, 0.014); g.lathe([[0.0062, 0.014], [0.0062, 0.032], [0.0035, 0.036]], 12); });
    g.set(HOSE).tube([q(0.054), q(0.085), add(q(0.11), [-0.03, 0.01, 0]), add(q(0.13), [-0.08, 0.03, 0])], 0.0024, { n: 5, seg: 5, caps: false });
  }
  // heat shield where the header passes the rider's shin; its lower edge stands 3 mm further out than drawn, clear of the pipe
  g.set(SHIELD).skin([[[0.905, 0.582, 0.114], [0.840, 0.586, 0.1155], [0.768, 0.600, 0.1045]], [[0.905, 0.562, 0.1255], [0.840, 0.570, 0.1265], [0.766, 0.586, 0.1150]], [[0.905, 0.534, 0.1160], [0.838, 0.540, 0.1180], [0.762, 0.558, 0.1075]]], { nu: 8, nv: 8, t: 0.0015 });
  if (g.fine > 1) { g.set(STEEL); for (const [x, y, z] of [[0.888, 0.561, 0.1262], [0.784, 0.582, 0.1172]]) bolt(g, [x, y, z], [0, 0.1, 1], 0.0045, true); }
}

/** A silencer from the end of the pipe on; see PIPES. */
function silencer(g, from, { to, long, six: size, round: [r0, r1] = [], open }) {
  const d = norm(to), at = (k) => add(from, mul(d, k)), up = [0, 1, 0];
  g.casts(true); titanium(g, [from, at(0.015)], () => circle(0, 0, 0.0245, 14), 0.9);
  if (!size) {
    const lip = open ? r1 - 0.004 : r1 * 0.55, deep = open ? [lip * 0.5, long - 0.150] : [lip, long - 0.050], wide = (k) => mix(r0, r1, (k - 0.050) / (long - 0.095)), band = (k) => g.lathe([[wide(k), k - 0.006], [wide(k) + 0.0016, k - 0.005], [wide(k) + 0.0016, k + 0.005], [wide(k), k + 0.006]], 24);
    titanium(g, along(6, (t) => at(t * 0.050)), (t) => circle(0, 0, mix(0.0250, r0, sstep(0.1, 1, t)), 24));
    return void g.in(aim(from, d), () => {
      g.set(CAN).lathe([[r0, 0.050], [r1, long - 0.045]], 24);
      g.set(CAN_END).lathe(open ? [[r1, long - 0.045], [r1 + 0.001, long], [lip, long], deep] : [[r1, long - 0.045], [r1, long - 0.034], [lip + 0.006, long - 0.012], [lip, long - 0.012]], 24);
      if (!open) g.set(CAN).lathe([[lip + 0.003, long - 0.020], [lip + 0.003, long], [lip, long], deep], 18);
      g.casts(false).set(OUTLET).lathe([deep, [0, deep[1]]], 18);
      g.set(BAND); for (const k of [0.056, long * 0.5, long - 0.050]) band(k);
    });
  }
  // a six-sided can
  const EDGE = [[-0.044, -0.056], [0.026, -0.060], [0.054, -0.016], [0.054, 0.020], [0.030, 0.058], [-0.044, 0.054]], end = long - 0.346, six = (s) => rpoly(EDGE.map(([x, y]) => [x * s * size, y * s * size]), 0.014 * s * size, 3);
  titanium(g, along(6, (t) => at(t * 0.062)), (t) => six(1).map(([x, y]) => { const a = atan2(y, x), k = sstep(0.1, 1, t); return [mix(0.0250 * cos(a), x, k), mix(0.0250 * sin(a), y, k)]; }));
  g.set(CAN).sweep([at(0.058), at(0.268 + end)], (t) => six(mix(0.96, 1.03, t)), { up, caps: false });
  g.set(CAN_END).sweep([0.268, 0.288, 0.312, 0.332].map((k) => at(k + end)), (t) => six(mix(1.03, 0.62, pow(t, 1.5))), { n: 3, up });
  g.casts(false).sweep([at(0.090), at(0.150 + end / 2)], () => six(1.03).map(([x, y]) => [max(x, 0.012 * size), y * 0.86]), { up });
  g.set(BAND).sweep([at(0.056), at(0.066)], () => six(1), { up }); g.sweep([at(0.262 + end), at(0.270 + end)], () => six(1.06), { up }); g.sweep([at(0.160 + end / 2), at(0.180 + end / 2)], () => six(1.035), { up });
  if (g.fine) { // rivets round both ends of the can
    const a = norm(cross(up, d)), b = cross(d, a);
    g.set(STEEL); for (const [k, s] of [[0.061, size], [0.266 + end, 1.06 * size]]) EDGE.forEach((p, i) => { const q = EDGE[(i + 1) % 6], l = hypot(q[0] - p[0], q[1] - p[1]), n = add(mul(a, (q[1] - p[1]) / l), mul(b, (p[0] - q[0]) / l)); for (const t of l > 0.05 ? [0.3, 0.7] : [0.5]) g.in(aim(add(at(k), add(mul(a, mix(p[0], q[0], t) * s), mul(b, mix(p[1], q[1], t) * s))), n), () => g.lathe([[0.0032, 0], [0.0026, 0.0012], [0, 0.0016]], 6)); });
  }
  g.set(CAN).in(aim(at(0.326 + end), d), () => { g.lathe([[0.018, 0.004], [0.0215, 0.004], [0.0215, 0.020], [0.0185, 0.020], [0.0185, -0.020]], 18); g.set(OUTLET).lathe([[0.0185, -0.020], [0, -0.020]], 18); });
}

function exhaust(g) {
  const port = xf(CYLINDER, [0.066, 0.204, 0]), { way: rest, mirrored, fork, hang, ...can } = PIPES[shapeOf('exhaust')], way = [port, ...rest];
  const sides = (twice, draw) => (twice ? g.both(draw) : draw());
  sides(mirrored, (side = 1) => pipe(g, way, side));
  sides(mirrored || fork, () => {
    if (fork) titanium(g.casts(true), along(12, (t) => curve(fork, t)), (t) => circle(0, 0, mix(0.0180, 0.0245, t), 14), 0.9);
    silencer(g, (fork ?? way).at(-1), can);
  });
  g.casts(false).set(STEEL); sides(mirrored || way.at(-1)[2] === 0, () => g.tube(hang, 0.006, { n: 4, seg: 6 })); // a silencer in the middle hangs on both sides
  g.in(aim(add(port, [0.004, 0, 0]), [1, -0.12, 0]), () => { g.ext(hull([[0, 0.030, 0.010], [0, -0.030, 0.010], [0, 0, 0.028]], 16), 0.008, 0.001); for (const y of [-0.031, 0.031]) bolt(g, [0, y, 0.004], [0, 0, 1], 0.005, true); });
}

function footControls(g) {
  g.casts(false).dirt(DUST, dusty(0.6, 0)).both(() => {
    g.set(PEG_MOUNT).in(Tr(0.634, 0.352, 0.128), () => g.box(0.046, 0.032, 0.026, 0.003, 0.004)); g.set(STEEL).tube([[0.634, 0.330, 0.142], [0.634, 0.374, 0.142]], 0.0055, { seg: 8 });
    const slot = (x) => [[x - 0.0065, -0.040], [x + 0.0065, -0.040], [x + 0.0065, 0.020], [x - 0.0065, 0.020]];
    g.casts(true).set(PEG).in(mm(Tr(0.634, 0.357, 0.190), Rx(-PI / 2)), () => g.ext(rpoly([[-0.026, 0.050], [0.026, 0.050], [0.026, -0.034], [0.012, -0.050], [-0.012, -0.050], [-0.026, -0.034]], 0.007, 2), 0.012, 0.001, [slot(-0.0105), slot(0.0105)]));
    if (g.fine) g.set(PEG_END).casts(false).in(Tr(0.634, 0.3535, 0.2385), () => g.box(0.034, 0.0095, 0.006, 0.0012, 0.004)); // its end, scraped bright in the bends
    g.casts(false).set(STEEL); for (let i = 0; i < 9; i++) for (const x of [-0.0225, 0, 0.0225]) g.in(mm(Tr(0.634 + x, 0.363, 0.150 + i * 0.0098), Rx(-PI / 2)), () => g.lathe([[0.0032, 0], [0, 0.008]], 4)); // teeth
  });
  // brake pedal with its pushrod, then the gear lever
  g.set(PEDAL).sweep([[0.640, 0.318, 0.136], [0.700, 0.300, 0.140], [0.770, 0.306, 0.146], [0.830, 0.338, 0.152]], () => ell(0.0065, 0.0095, 8, 0.7), { n: 4, up: [0, 1, 0] }); g.tube([[0.640, 0.318, 0.116], [0.640, 0.318, 0.146]], 0.014, { seg: 12 });
  g.set(TOE).in(mm(Tr(0.838, 0.348, 0.158), Rz(rad(20))), () => g.box(0.034, 0.012, 0.036, 0.002, 0.002)); g.set(CYLINDER_REAR).tube([[0.612, 0.330, 0.112], [0.588, 0.392, 0.120]], 0.009, { seg: 10 });
  g.set(PEDAL).sweep([[0.716, 0.352, -0.112], [0.760, 0.334, -0.124], [0.810, 0.338, -0.134], [0.842, 0.356, -0.138]], () => ell(0.0055, 0.0085, 8, 0.7), { n: 4, up: [0, 1, 0] }); g.tube([[0.716, 0.352, -0.070], [0.716, 0.352, -0.118]], 0.0085, { seg: 10 });
  if (g.fine > 1) { // a ribbed rubber on the lever, bolts that hold both, teeth on the pedal, and the side stand, folded
    g.set(TOE).in(mm(Tr(0.842, 0.356, -0.131), Rx(PI)), () => g.lathe([[0.0070, 0], ...Array.from({ length: 7 }, (_, i) => [[0.0074, 0.002 + i * 0.0058], [0.0092, 0.0032 + i * 0.0058], [0.0092, 0.0060 + i * 0.0058]]).flat(), [0.0070, 0.0425], [0, 0.0425]], 14));
    g.in(mm(Tr(0.838, 0.348, 0.158), Rz(rad(20))), () => { for (const x of [-0.011, -0.0035, 0.004, 0.0115]) g.in(Tr(x, 0.0068, 0), () => block(g, 0.0032, 0.0036, 0.033)); });
    g.set(STEEL); bolt(g, [0.716, 0.352, -0.118], [0, 0, -1], 0.006); bolt(g, [0.640, 0.318, 0.146], [0, 0, 1], 0.0075, true);
    const stand = [[0.606, 0.306, -0.140], [0.560, 0.296, -0.149], [0.480, 0.290, -0.152], [0.385, 0.300, -0.152]];
    g.casts(true).set(STAND).sweep(stand, (t) => ell(mix(0.0085, 0.0070, t), mix(0.0115, 0.0085, t), 12, 0.8), { n: 3, up: [0, 1, 0] });
    g.in(mm(Tr(0.372, 0.302, -0.154), Rz(rad(-8))), () => g.ext(rpoly([[-0.016, -0.016], [0.016, -0.012], [0.016, 0.010], [-0.012, 0.018]], 0.006, 3), 0.036, 0.0015));
    g.casts(false).in(Tr(0.612, 0.312, -0.1315), () => g.ext(hull([[0, 0, 0.015], [0.020, 0.030, 0.011]], 16), 0.014, 0.0015)); g.set(STEEL); bolt(g, [0.608, 0.307, -0.1495], [0, 0, -1], 0.0075, true);
    const from = [0.632, 0.338, -0.146], way = sub([0.530, 0.300, -0.161], from), m = aim(from, way), l = len(way);
    g.tube(Array.from({ length: 121 }, (_, i) => xf(m, [0.0042 * cos(i * TAU / 7), 0.0042 * sin(i * TAU / 7), i / 120 * l])), 0.0011, { n: 1, seg: 3, caps: false });
  } else g.set(TOE).tube([[0.842, 0.356, -0.132], [0.842, 0.356, -0.172]], 0.0085, { seg: 10 });
  g.dirt();
}

/** Less sky between the panels, under the tank and the seat, and behind the engine. In bike space: x across, z forward. deep: less where the ambient occlusion does its share. */
const hollow = (deep) => (x, y, z) => 1 - deep * sstep(0.13, 0.06, abs(x)) * sstep(0.30, 0.16, y) * sstep(-0.42, -0.24, y) * sstep(0.46, 0.30, abs(z + 0.02));

/** All of it, on the chassis' bone. */
export function addBody(g) {
  g.bone(BONE.chassis).shade(hollow(g.fine ? 0.2 : 0.45)).in(FIT, () => refined(g, () => {
    for (const part of [frame, subframe, seat, tank, panels, tail, belly, airbox, cooling, crankcase, cylinder, intake, exhaust, footControls]) part(g);
  }));
  g.shade(1);
}
