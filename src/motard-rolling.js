// Everything of the Motard 450 that moves: swingarm, shock, wheels, fork, bars, front fender, brakes and lines.
// Shapes from the owner's drawing, in its own space (x forward, y up, z to the rider's right, metres); FIT puts them on the physics.
import { TAU, rad, mix, sstep, add, sub, mul, norm, mm, Tr, Rx, Ry, Rz, ID, xf, inv, aim, curve, circle, ell, rpoly, hull } from './builder.js';
import { BONE } from './bones.js';
import { DRAWN, FIT, HUB_REAR, SCALE, SPEC, TEETH } from './fit.js';
import { plateUV, shapeOf, tyreUV } from './livery.js';
import { mat } from './look.js';
import { BRAKE, DUST, LUBE, around, banjo, block, bolt, bothWays, dusty, hex, made, refined, spatter, tie, weld } from './motard-parts.js';
import { CAST } from './motard-wheels.js';
import { CROWN, WHEEL_RADIUS } from './physics.js';
import { PLASTICS } from './styles.js';

const { sin, cos, abs, PI, hypot, atan2, sign, sqrt } = Math;
const { HEAD, PIVOT, AXLE, PITCH, SPRING_TOP, SPRING_LOW } = DRAWN, RIM = 0.2159, CHAIN_Z = -DRAWN.CHAIN, COUNTER = [...DRAWN.SPROCKET, CHAIN_Z], SHOCK_TOP = [...DRAWN.SHOCK, 0], SHOCK_LOW = [...DRAWN.LINK, 0];
const ARM = norm([...DRAWN.ARM, 0]), LENGTH = SPEC.swing / 1000, DISC = SPEC.disc / 2000;
const leaning = (rake) => mm(Tr(...HEAD), Rz(rake)); // the steering's own space: y runs up the steering axis
const STEER = leaning(rad(SPEC.rake)), RESTYLE = mm(STEER, inv(leaning(rad(26.1)))); // the fender was drawn at 26.1 degrees of rake
const REAR = add([...PIVOT, 0], mul(ARM, LENGTH)), FRONT = xf(STEER, [...AXLE, 0]);
/** `d` along the swingarm from its pivot, `up` square to it. */
const along = (d, up, z) => [PIVOT[0] + ARM[0] * d + ARM[1] * up, PIVOT[1] + ARM[1] * d - ARM[0] * up, z];

// Named after the parts of livery.js BIKE they belong to; a second colour is a piece's own until the player paints the part.
const LAMP = mat('plastic', 'lamp'), MIRROR = mat('chrome', 0xc4c6c9, 'lamp'), BULB = mat('paint', 0xf2f1ec, 'lamp');
const FENDER = made('moulded', mat('paint', 'fender')), GUARD = mat('plastic', 'guards'), PLATE = mat('livery', 0xffffff, 'plate'), INSIDE = mat('plastic', 'inside'), STEEL = mat('bright', 'bolts'), WEIGHT = mat('bright', 0x7d8184, 'bolts'), VALVE = mat('plastic', 0x131415, 'bolts');
const ARM_CAST = mat('anod', 'swingarm'), BLOCK = mat('anod', 'blocks'), SLIDER = made('moulded', mat('paint', 'sliders')), GUIDE = mat('plastic', 'chainGuide'), HOSE = mat('rubber', 'hoses'), TIE = mat('plastic', 0x131415, 'hoses');
const SHOCK = mat('anod', 'shock'), SHOCK_FOOT = mat('bright', 0x54575b, 'shock'), SHOCK_CAP = mat('bright', 0x7d6a45, 'shock'), SHOCK_ROD = mat('chrome', 0xc4c6c9, 'shock'), SPRING = made('powder', mat('paint', 'spring'));
const OUTER = mat('anod', 'fork'), WIPER = mat('rubber', 0x111112, 'fork'), CHROME = mat('chrome', 'stanchions'), FORK_CAP = mat('anod', 'forkCaps'), CLAMP = mat('anod', 'clamps'), FOOT = mat('anod', 'forkFeet');
const RIMS = [mat('anod', 'rearRim'), mat('anod', 'frontRim')], SPOKES = [mat('bright', 'rearSpokes'), mat('bright', 'frontSpokes')], NIPPLES = [mat('bright', 0x7d8184, 'rearSpokes'), mat('bright', 0x7d8184, 'frontSpokes')], HUBS = [mat('bright', 'rearHub'), mat('bright', 'frontHub')], CASTINGS = [mat('anod', 'rearSpokes'), mat('anod', 'frontSpokes')], TYRE = mat('tyre', 0xffffff, 'tyres'); // rear, front
const DISCS = made('disc', mat('bright', 'discs')), CARRIERS = [mat('bright', 0x54575b, 'carriers'), mat('anod', 'carriers')], SPROCKET = mat('anod', 'sprocket'), GEAR = mat('bright', 0x7d8184, 'sprocket');
const BAR = mat('anod', 'bar'), BAR_PAD = made('pad', mat('rubber', 'barPad')), GRIP = made('grip', mat('rubber', 'grips')), GRIP_END = mat('metal', 0x8b8d8f, 'grips'), LEVER = mat('bright', 'levers'), SWITCH = mat('plastic', 'switches'), KILL = mat('plastic', 0xa01410, 'switches'), MASTER = mat('anod', 0x1d1e21, 'switches'), BANJO = mat('bright', 0x7d6a45, 'switches');
const CALIPER = mat('anod', 'calipers'), CALIPER_REAR = mat('anod', 0x1d1e21, 'calipers'), BRACKET = mat('anod', 0x26282b, 'calipers'), PISTON = mat('bright', 0x54575b, 'calipers'), PAD = mat('rubber', 0x18191a, 'calipers');

const stud = (g, p, d, r, h) => bolt(g, p, d, r, false, h);
const polar = (r, a) => [r * cos(a), r * sin(a)];

function swingarm(g) {
  g.bone(BONE.swing).casts(true).set(ARM_CAST).dirt(DUST, dusty(0.7, 0.1));
  const lane = 0.1005; // the left arm and its pivot leave the chain room up to here
  g.both((s) => {
    if (s < 0) g.dirt(LUBE, spatter(0.8, 1)); // the chain throws its oil at the left arm
    const at = [0, 0.10, 0.22, 0.36, 0.50, LENGTH + 0.040], z = [0.095, 0.108, 0.1185, 0.121, 0.1205, 0.119], tall = [0.026, 0.036, 0.043, 0.037, 0.028, 0.021], wide = [0.0105, 0.013, 0.0145, 0.0135, 0.0125, 0.0115], up = [0, 0.008, 0.010, 0.003, 0, 0];
    const box = (t) => { const a = curve(wide, t), b = curve(tall, t), i = s > 0 ? -a : Math.max(-a, lane - curve(z, t)); return [[i, -b], [a, -b], [a, b], [i, b]]; };
    g.sweep(at.map((d, i) => along(d, up[i], z[i])), (t) => rpoly(box(t), 0.008, 2), { n: 4, up: [0, 1, 0] });
    g.casts(false); if (g.fine) for (const t of [0.24, 0.86]) { const d = curve(at, t), k = g.fine > 1 ? 0.0024 : 0, c = rpoly(box(t).map(([x, y]) => [x - k * sign(x), y - k * sign(y)]), 0.008, 2); weld(g, [...c, c[0]].map(([x, y]) => along(d, curve(up, t) + y, curve(z, t) + x)), k ? 0.0042 : 0.0024); } // the tube is welded to cast ends
    g.casts(true);
    const neck = s > 0 ? 0.029 : 0.0165; g.in(Tr(...PIVOT), () => g.lathe([[0, 0.074], [neck, 0.074], [neck, lane], [0.029, lane], [0.029, 0.107], [0, 0.107]], 18));
  });
  g.sweep([along(0.135, 0.012, -0.108), along(0.135, 0.014, 0), along(0.135, 0.012, 0.108)], (t) => { const top = mix(0.008, 0.026, sstep(0.2, 0.5, t)); return rpoly([[-0.040, -0.022], [0.040, -0.030], [0.040, top], [-0.034, top]], 0.010, 2); }, { n: 2, up: [0, 1, 0], caps: false }); // lower on the left, under the chain
  g.casts(false);
  for (const z of [-0.024, 0.024]) g.in(Tr(SHOCK_LOW[0], SHOCK_LOW[1], z), () => g.ext(hull([[0, 0, 0.016], [-0.02, -0.035, 0.024], [0.03, -0.04, 0.020]], 14), 0.009, 0.0015));
  g.set(STEEL).rod([SHOCK_LOW[0], SHOCK_LOW[1], -0.034], [SHOCK_LOW[0], SHOCK_LOW[1], 0.034], 0.006, 8, 0);
  // axle blocks with their adjusters
  g.both(() => {
    g.set(BLOCK).in(mm(Tr(...REAR), Rz(atan2(-ARM[1], -ARM[0])), Tr(0, 0, 0.1325)), () => g.ext(rpoly([[-0.030, -0.017], [0.030, -0.017], [0.030, 0.017], [-0.030, 0.017]], 0.005, 2), 0.006, 0.001));
    g.set(STEEL); stud(g, along(LENGTH + 0.040, 0, 0.119), ARM, 0.0055, 0.016);
    if (g.fine) { // lock nut, and the marks to set the wheel straight by
      g.in(aim(along(LENGTH + 0.041, 0, 0.119), ARM), () => g.lathe([[0.0085, 0], [0.0085, 0.005], [0.005, 0.005]], 6));
      for (let i = 0; i < 9; i++) g.in(mm(Tr(...along(LENGTH - 0.024 + i * 0.006, 0.0215 - (i % 4 ? 0.002 : 0), 0.1322 - 0.0004 * i)), Rz(atan2(ARM[1], ARM[0]))), () => block(g, 0.0011, i % 4 ? 0.006 : 0.010, 0.0008));
    }
  });
  // chain slider: a strip on the arm, and beside it a shelf the top run lies on
  const strip = (points, half, thick) => g.sweep(points, (t) => { const w = half(t); return [[-w, -thick], [w, -thick], [w, thick], [-w, thick]]; }, { n: 4, up: [0, 1, 0] });
  g.dirt(LUBE, () => 0.35).set(GUIDE); strip([along(0.02, 0.035, -lane - 0.0045), along(0.12, 0.052, -lane - 0.0080), along(0.24, 0.053, -lane - 0.0115)], (t) => mix(0.0045, 0.0115, t), 0.004);
  strip([along(0.02, 0.0155, CHAIN_Z), along(0.12, 0.0235, CHAIN_Z - 0.001), along(0.24, 0.0360, CHAIN_Z - 0.003)], () => 0.012, 0.0035);
  // chain guide: two plates astride the bottom run, the inner one clear of the tyre, with a pad below it
  g.in(mm(Tr(...along(LENGTH - 0.175, -0.074, CHAIN_Z)), Rz(rad(20))), () => {
    for (const z of [-0.014, 0.0115]) g.in(Tr(0, 0, z), () => g.ext(rpoly([[-0.050, -0.0415], [0.048, -0.0540], [0.040, 0.020], [0.012, 0.046], [-0.018, 0.046], [-0.040, 0.020]], 0.008, 2), 0.004));
    g.in(mm(Tr(0, -0.043, -0.001), Rz(rad(-7.4))), () => block(g, 0.09, 0.008, 0.0255));
    if (g.fine) { g.set(STEEL); for (const [x, y] of [[-0.034, -0.028], [0.030, -0.036], [-0.002, 0.030]]) bolt(g, [x, y, -0.016], [0, 0, -1], 0.0042); }
  });
  g.dirt(DUST, dusty(0.5, 0));
  // rear axle, sliders
  g.in(Tr(...REAR), () => {
    g.set(STEEL).rod([0, 0, -0.142], [0, 0, 0.142], 0.0125, 14);
    g.bolt([0, 0, -0.1355], [0, 0, -1], 0.0165, 0.013); g.bolt([0, 0, 0.1355], [0, 0, 1], 0.0175, 0.006);
    g.set(SLIDER).both(() => g.in(Tr(0, 0, 0.143), () => g.lathe([[0.020, 0], [0.022, 0.004], [0.022, 0.020], [0.015, 0.029], [0.006, 0.030], [0.006, 0.022], [0, 0.022]], 14)));
  });
  // rear caliper on its bracket
  g.in(Tr(...REAR), () => {
    g.set(BRACKET).in(Tr(0, 0, 0.1035), () => g.ext(hull([[0, 0, 0.023], [0.074, 0.060, 0.016], [0.095, 0.022, 0.012]], 16), 0.007, 0.001, [circle(0.045, 0.020, 0.010, 8)]));
    g.in(mm(Tr(0.0705, 0.0690, 0.092), Rz(rad(44))), () => {
      g.set(CALIPER_REAR).in(Tr(0, 0, 0.020), () => g.ext(rpoly([[-0.022, -0.030], [0.020, -0.034], [0.024, 0.034], [-0.020, 0.030]], 0.010, 2), 0.022, 0.004));
      g.in(Tr(0.018, 0, 0), () => block(g, 0.016, 0.060, 0.040));
      g.in(Tr(-0.002, 0, -0.012), () => g.ext(rpoly([[-0.018, -0.026], [0.022, -0.030], [0.022, 0.030], [-0.018, 0.026]], 0.008, 2), 0.010, 0.002));
      g.set(STEEL); for (const y of [-0.028, 0.028]) stud(g, [0.002, y, 0.031], [0, 0, 1]);
      g.set(PISTON).rod([0, 0, 0.031], [0, 0, 0.035], 0.013, 12);
      if (g.fine > 1) { g.set(STEEL); g.in(aim([-0.012, 0.030, 0.022], [-0.2, 1, 0]), () => { hex(g, 0.0045, 0, 0.005); g.set(WIPER).lathe([[0.0036, 0.005], [0.0042, 0.007], [0.0036, 0.014], [0, 0.015]], 10); }); g.set(STEEL); }
      if (g.fine) { banjo(g, [0.0285, 0.0072, 0.024], [0, 0, 1], [0.8, -0.6, 0.3]); g.set(PAD); for (const z of [-0.0045, 0.0045]) g.in(Tr(-0.004, 0, z), () => block(g, 0.032, 0.050, 0.004)); }
    });
  });
  if (g.fine) { g.set(TIE); for (const d of [0.16, 0.30, 0.42]) tie(g, along(d, curve([0.036, 0.047, 0.044], (d - 0.16) / 0.26), 0.134), ARM, 0.0036); } // the brake hose along the arm
  g.dirt();
}

function shock(g) {
  const d = sub(SHOCK_LOW, SHOCK_TOP), l = hypot(...d);
  g.in(aim(SHOCK_TOP, d), () => {
    g.bone(BONE.shockA).casts(true).set(SHOCK);
    g.lathe([[0, -0.004], [0.014, -0.004], [0.026, 0.014], [0.026, 0.034], [0.0455, 0.036], [0.0480, 0.040], [0.0480, 0.048], [0.0455, 0.052], [0.030, SPRING_TOP], [0.030, 0.120], [0.0275, 0.120], [0.0275, l * 0.60], [0.013, l * 0.60]], 20);
    g.rod([0.052, 0, -0.052], [0.052, 0, 0.030], 0.0225, 16, 0.004); // reservoir
    g.casts(false).rod([0, 0, 0.016], [0.052, 0, 0.016], 0.013, 10, 0);
    if (g.fine > 1) { g.set(STEEL); for (const z of [-0.030, 0.006]) g.in(Tr(0.052, 0, z), () => g.lathe([[0.0225, -0.004], [0.0236, -0.0035], [0.0236, 0.0035], [0.0225, 0.004]], 20)); around(12, (a) => g.in(mm(Rz(a), Tr(0.0478, 0, 0.044)), () => block(g, 0.0024, 0.004, 0.009))); } // bands, and the notches of the preload ring
    g.set(SHOCK_CAP).rod([0.052, 0, -0.056], [0.052, 0, -0.052], 0.015, 12, 0);
    g.set(STEEL).rod([0, -0.022, 0], [0, 0.022, 0], 0.012, 10, 0);
    g.bone(BONE.shockB).set(SHOCK_ROD).lathe([[0.0095, l * 0.50], [0.0095, l - 0.04]], 12);
    g.set(SHOCK_FOOT).lathe([[0.013, l - 0.044], [0.0455, l - SPRING_LOW], [0.0480, l - 0.036], [0.0455, l - 0.030], [0.020, l - 0.024], [0.016, l + 0.010], [0, l + 0.012]], 20);
    const turns = 5.4, wire = 0.0076, from = SPRING_TOP + wire * 0.8, to = l - SPRING_LOW - wire * 0.8, n = 80;
    g.bone(BONE.spring).casts(true).set(SPRING);
    g.tube(Array.from({ length: n + 1 }, (_, i) => { const t = i / n, ends = (sstep(0, 0.5, t) + sstep(0.5, 1, t)) / 2; return [...polar(0.0392, t * turns * TAU), mix(from, to, mix(t, ends, 0.35))]; }), wire, { n: 1, seg: 6 });
  });
}

/** One tooth of a sprocket and half the gap on either side, with the gullet at angle `a`. */
function tooth(r, a, step) {
  const tip = r + 0.0046, [x, y] = polar(r, a), o = [polar(tip, a - step * 0.42)];
  for (let i = 0; i < 4; i++) { const [u, v] = polar(0.0053, a - rad(98) - rad(164) * i / 3); o.push([x + u, y + v]); }
  return [...o, polar(tip, a + step * 0.42)];
}
const pitchRadius = (teeth) => PITCH / 2 / sin(PI / teeth);

function sprocket(g) { // six sectors of seven teeth, a gullet pointing straight back
  const T = TEETH.rear, step = TAU / T, sector = 7 * step, first = PI - step / 2, middle = PI + 3 * step, r = pitchRadius(T), outline = [], hole = [];
  for (let k = 0; k < 7; k++) outline.push(...tooth(r, PI + k * step, step));
  const edge = r + 0.0046; outline.unshift(polar(edge, first)); outline.push(polar(edge, first + sector));
  for (let k = 5; k >= 0; k--) outline.push(polar(0.0465, first + k / 5 * sector));
  for (const [t, q] of [[-0.34, 0.090], [-0.17, 0.0935], [0, 0.0945], [0.17, 0.0935], [0.34, 0.090], [0.24, 0.066], [0, 0.062], [-0.24, 0.066]]) hole.push(polar(q, middle + t * sector));
  const on = (p, a) => abs(sin(atan2(p[1], p[0]) - a)) < 1e-4, cut = (p, q) => [first, first + sector].some((a) => on(p, a) && on(q, a));
  g.dirt(LUBE, (x, y, z) => 0.5 * sstep(0.085, 0.13, hypot(y - HUB_REAR.y, z - HUB_REAR.z))).set(SPROCKET); around(6, (a) => g.in(mm(Tr(0, 0, CHAIN_Z), Rz(a)), () => g.ext(outline, 0.0062, 0, [rpoly(hole, 0.006, g.fine ? 3 : 1)], cut)));
  g.set(HUBS[0]).lathe([[0.030, CHAIN_Z - 0.004], [0.055, CHAIN_Z + 0.0032], [0.055, CHAIN_Z + 0.030], [0.030, CHAIN_Z + 0.040]], 20);
  g.lathe([[0.0135, CHAIN_Z - 0.012], [0.024, CHAIN_Z - 0.012], [0.028, CHAIN_Z + 0.010]], 14); g.lathe([[0.030, 0.060], [0.030, 0.086], [0.022, 0.102], [0.0135, 0.102]], 14);
  g.dirt().set(STEEL); around(6, (a) => stud(g, [...polar(0.0535, a + first), CHAIN_Z - 0.003], [0, 0, -1]));
}

function wheel(g, front) {
  const wide = (front ? SPEC.fw : SPEC.rw) / 2000, z = front ? 0.0445 : 0.0635, round = CROWN / SCALE, belly = WHEEL_RADIUS / SCALE - round;
  g.bone(front ? BONE.front : BONE.rear).casts(true);
  // tyre: bead, sidewall, and a tread as round as the one the physics leans on, or a leaned tyre would sink into the ground
  const half = [[RIM + 0.002, z - 0.003], [RIM + 0.0135, mix(z, wide, 0.72)]], N = 9;
  for (let i = 0; i <= N; i++) { const a = i / N * PI / 2; half.push([belly + round * sin(a), i < N ? round * cos(a) + (wide - round) * (1 - sstep(0, 0.6, a)) : 0]); }
  const section = [...half.map(([r, w]) => [r, -w]), ...half.slice(0, -1).reverse()], m = section.length - 1, run = [0];
  for (let i = 1; i <= m; i++) run.push(run[i - 1] + hypot(section[i][0] - section[i - 1][0], section[i][1] - section[i - 1][1]));
  const turns = g.fine ? 80 : 64;
  g.set(TYRE).surf(turns, m, (u, v) => { const [r, w] = section[Math.round(v * m)]; return [...polar(r, u * TAU), w]; }, { wrapU: true, solid: true, uv: (u, v) => tyreUV(u, run[Math.round(v * m)] / run[m], front) });
  // rim: the flanges and the side that faces the hub
  const h = RIM, side = [[h + 0.013, z + 0.004], [h + 0.012, z + 0.009], [h - 0.004, z + 0.006], [h - 0.010, z - 0.004], [h - 0.013, z - 0.022], [h - 0.029, z * 0.34]];
  g.dirt(...(front ? [BRAKE, spatter(0.5, 1)] : [LUBE, spatter(0.9, 1)])).casts(false).set(RIMS[+front]).lathe([...side, [h - 0.031, 0], ...side.map(([r, w]) => [r, -w]).reverse()], turns);
  if (g.fine) { g.dirt().set(WEIGHT); for (let i = 0; i < 4; i++) { const a = 2.2 + i * 0.062; g.in(mm(Rz(a), Tr(h - 0.0265, 0, -z * 0.52), Ry(0.25)), () => block(g, 0.004, 0.0105, 0.017)); } } // balance weights
  g.dirt(DUST, () => 0.12);
  // hub
  const hr = front ? 0.040 : 0.062, hz = front ? 0.036 : 0.046, b = front ? 0.020 : 0.034, end = [[0.013, hz + 0.022], [b + 0.006, hz + 0.022], [b + 0.008, hz + 0.008]], shape = shapeOf(front ? 'frontWheel' : 'rearWheel');
  if (shape === 'wire') {
    const flange = [...end, [hr - 0.004, hz + 0.004], [hr + 0.006, hz + 0.002], [hr + 0.006, hz - 0.004], [hr - 0.004, hz - 0.007], [b + 0.004, hz - 0.020]];
    g.casts(true).set(HUBS[+front]).lathe([...flange.map(([r, w]) => [r, -w]), [b, 0], ...flange.reverse()], 20);
    g.casts(false);
    // spokes, laced three-cross, with nipples
    around(SPEC.spokes, (a, i) => {
      const s = i % 2 ? 1 : -1, k = (i >> 1) % 2 ? 1 : -1, p = [...polar(hr, a + k * rad(front ? 66 : 58)), s * (hz - 0.001 + k * 0.0035)], q = [...polar(h - 0.030, a), s * z * 0.13], d = norm(sub(p, q));
      g.set(SPOKES[+front]).tube([p, q], 0.0021, { seg: 4, caps: false });
      g.set(NIPPLES[+front]).in(aim(add(q, mul(d, -0.004)), d), () => g.lathe([[0.0040, 0], [0.0036, 0.013], [0.0026, 0.0145]], 5));
    });
  } else {
    g.casts(true).set(CASTINGS[+front]).lathe([...end.map(([r, w]) => [r, -w]), [hr - 0.002, -hz], [hr - 0.002, hz], ...end.reverse()], 24);
    CAST[shape](g, { from: hr - 0.006, to: h - 0.0265, hub: hz - 0.006, rim: z * 0.36 });
    g.casts(false);
  }
  if (shape !== 'disc') { g.set(STEEL).rod([0.030 - h, 0, 0.006], [0.056 - h, 0, 0.006], 0.0032, 6, 0); g.set(VALVE).rod([0.054 - h, 0, 0.006], [0.066 - h, 0, 0.006], 0.0046, 6, 0); } // valve
  g.dirt().in(Tr(0, 0, front ? -0.0700 : 0.0900), () => brakeDisc(g, front));
  if (front) { g.set(HUBS[1]); for (const s of [-1, 1]) g.in(s < 0 ? Ry(PI) : ID, () => g.lathe([[0.026, 0.052], [0.022, 0.075], [0.013, 0.075]], 14)); } else sprocket(g);
}

function brakeDisc(g, front) {
  const r = front ? DISC : 0.110, band = front ? 0.034 : 0.032, sectors = front ? 12 : 9, step = TAU / sectors, K = 8, outer = [], inner = [], holes = [];
  for (let i = 0; i <= K; i++) { const a = i / K * step, w = i / K * TAU; outer.push(polar(r - 0.0045 * (0.5 + 0.5 * cos(w)) ** 2, a)); inner.unshift(polar(r - band + 0.003 * cos(w), a)); }
  for (const [t, q] of [[0.18, 0.24], [0.36, 0.50], [0.54, 0.24], [0.54, 0.76], [0.72, 0.50], [0.90, 0.24], [0.90, 0.76], [0.14, 0.74]]) holes.push(circle(...polar(r - 0.006 - q * (band - 0.010), (t * 0.96 + 0.02) * step), 0.0033, g.fine ? 9 : 6));
  const cut = (p, q) => abs(atan2(p[1], p[0]) - atan2(q[1], q[0])) < 1e-6 || hypot(p[0] - q[0], p[1] - q[1]) < 0.005; // no walls where sectors meet, nor inside the little holes
  g.casts(false).set(DISCS); around(sectors, (a) => g.in(Rz(a), () => g.ext([...outer, ...inner], 0.0045, 0, holes, cut)));
  // the carrier, floating on bobbins
  const arms = front ? 8 : 6, t = TAU / arms, edge = r - band, root = front ? 0.046 : 0.050, star = [], light = [];
  around(arms, (a) => {
    for (const [da, q] of [[-0.115, edge - 0.001], [0, edge + 0.003], [0.115, edge - 0.001], [0.20, edge - 0.016], [0.36, mix(root, edge, 0.42)], [0.5, mix(root, edge, 0.32)], [0.64, mix(root, edge, 0.42)], [0.80, edge - 0.016]]) star.push(polar(q, a + da * t));
    light.push(circle(...polar(mix(root, edge, 0.42), a), (edge - root) * 0.15, g.fine ? 14 : 8));
  });
  g.casts(front).set(CARRIERS[+front]).ext(rpoly(star, 0.006, 1), 0.0060, g.fine ? 0.0007 : 0, light);
  g.casts(false).set(STEEL); around(arms, (a) => g.in(Tr(...polar(edge + 0.0015, a)), () => g.lathe([[0, -0.0050], [0.0062, -0.0050], [0.0062, 0.0050], [0, 0.0050]], 8)));
  const s = front ? -1 : 1; around(6, (a) => stud(g, [...polar(front ? 0.034 : 0.043, a + TAU / 12), s * 0.003], [0, 0, s], 0.0048, 0.004));
}

function counterSprocket(g) { // on the gearbox, a gullet pointing straight ahead
  const T = TEETH.front, step = TAU / T;
  g.bone(BONE.counter).casts(false).set(GEAR).in(Tr(...COUNTER), () => {
    g.ext(Array.from({ length: T }, (_, k) => tooth(pitchRadius(T), k * step, step)).flat(), 0.0062);
    g.set(STEEL).rod([0, 0, 0.030], [0, 0, -0.007], 0.0105, 10, 0); g.bolt([0, 0, -0.005], [0, 0, -1], 0.008, 0.006);
  });
}

const LEG = [0.018, 0.098]; // the fork legs in the steering's space: ahead of its axis, out to the side
const leg = mm(Tr(LEG[0], 0, LEG[1]), Rx(-PI / 2)); // z runs up the leg

/** What turns with the bars, in the steering's space. */
function steering(g) {
  g.bone(BONE.steer);
  g.both(() => g.in(leg, () => {
    g.casts(true).set(OUTER).lathe([[0.0230, -0.452], [0.0285, -0.452], [0.0290, -0.446], [0.0290, -0.428], [0.0265, -0.420], [0.0265, -0.250], [0.0285, -0.215], [0.0295, -0.110], [0.0295, 0.108]], 22);
    if (g.fine) g.casts(false).set(WIPER).lathe([[0.0236, -0.461], [0.0262, -0.460], [0.0276, -0.452]], 22); // wiper of the seal
    g.casts(false).set(FORK_CAP).lathe([[0.0295, 0.108], [0.0295, 0.112], [0.0265, 0.114], [0.0265, 0.122], [0.0220, 0.124], [0.0220, 0.119], [0.0100, 0.119], [0.0100, 0.127], [0, 0.127]], 18);
  }));
  // clamps
  const clamp = (y0, y1, f) => {
    const half = [[0.052 * f, 0.136], [0.060 * f, 0.100], [0.050 * f, 0.062], [0.032, 0.036]], back = [[-0.040, 0.026], [-0.026, 0.056], [-0.020, 0.100], [-0.010, 0.136]], flip = (o) => o.map(([x, z]) => [x, -z]).reverse(), slot = [[0.022, 0.046], [0.030, 0.058], [0.006, 0.060], [-0.010, 0.044]];
    g.vext(rpoly([...half, ...flip(half), ...flip(back), ...back], 0.012, 2), y0, y1, 0.0025, [slot, flip(slot)]);
  };
  g.casts(true).set(CLAMP); clamp(-0.112, -0.072, 1); clamp(0.074, 0.098, 0.96);
  g.casts(false).set(STEEL).in(mm(Tr(0, 0.098, 0), Rx(-PI / 2)), () => g.lathe([[0.017, 0], [0.017, 0.008], [0.013, 0.010], [0.008, 0.010], [0.008, 0.002], [0, 0.002]], 12));
  if (g.fine > 1) g.both(() => { for (const y of [-0.103, -0.081, 0.086]) bolt(g, [y > 0 ? 0.0545 : 0.0572, y, 0.116], [1, 0, 0.16], 0.0048); }); // they pinch the fork tubes
  // bar mounts and bar
  g.both(() => {
    g.set(CLAMP).in(Tr(-0.004, 0.128, 0.042), () => g.ext(rpoly([[-0.018, -0.032], [0.018, -0.032], [0.021, 0.012], [0.021, 0.036], [-0.021, 0.036], [-0.021, 0.012]], 0.007, 2), 0.026, 0.002));
  });
  const bar = [[-0.004, 0.150, 0], [-0.004, 0.150, 0.060], [-0.004, 0.152, 0.115], [-0.007, 0.172, 0.160], [-0.018, 0.218, 0.215], [-0.030, 0.238, 0.262], [-0.048, 0.243, 0.320], [-0.076, 0.246, 0.400]], end = bar[7], way = norm(sub(end, bar[6]));
  g.casts(true).set(BAR).tube([...bar.slice(1).reverse().map(([x, y, z]) => [x, y, -z]), ...bar], (t) => mix(0.0142, 0.0111, sstep(0.20, 0.50, abs(t - 0.5) * 2)), { n: 4, seg: 10 });
  const pad = (k) => rpoly([[-0.024, -0.017], [0.024, -0.017], [0.020, 0.024], [-0.020, 0.024]].map(([x, y]) => [x * k, y * k]), 0.010 * k, g.fine > 1 ? 5 : 3);
  g.set(BAR_PAD).sweep([[-0.002, 0.165, -0.088], [-0.002, 0.172, 0], [-0.002, 0.165, 0.088]], (t) => pad(g.fine > 1 ? sqrt(1 - 0.5 * abs(2 * t - 1) ** 14) : 1), { n: g.fine > 1 ? 14 : 3, up: [0, 1, 0] });
  g.casts(false).both((s) => {
    const on = (k) => aim(add(end, mul(way, k)), way);
    g.set(GRIP).in(on(-0.122), () => g.lathe([[0.012, 0], [0.0235, 0], [0.0235, 0.004], [0.0172, 0.006], [0.0166, 0.060], [0.0168, 0.118], [0.0196, 0.121], [0.0196, 0.125], [0.008, 0.127], [0, 0.127]], 14));
    g.set(SWITCH); // throttle housing on the right, switches on the left
    if (s > 0) g.in(on(-0.160), () => g.lathe([[0.012, 0], [0.020, 0], [0.022, 0.004], [0.022, 0.032], [0.018, 0.036], [0.012, 0.036]], 14)); else g.in(on(-0.150), () => g.box(0.034, 0.034, 0.022, 0.003, 0.004));
    controls(g);
    if (g.fine > 1) { // buttons: kill switch, starter; horn and lights
      const at = on(s > 0 ? -0.142 : -0.150), button = (x, y, z, r, m) => g.set(m).in(mm(at, Tr(x, y, z), Ry(-PI / 2)), () => g.lathe([[r, -0.003], [r, 0.0022], [r * 0.7, 0.0032], [0, 0.0032]], 14));
      if (s > 0) { button(-0.0215, 0.002, 0, 0.0048, KILL); button(-0.0205, -0.010, 0.001, 0.0038, LEVER); } else { button(-0.0172, 0.007, 0, 0.0048, LEVER); button(-0.0172, -0.006, 0, 0.0045, GRIP_END); }
      g.set(SWITCH);
    }
    if (!g.fine) return;
    g.set(GRIP_END).in(on(0), () => g.lathe([[0.0165, 0.004], [0.0165, 0.0095], [0.0140, 0.0125], [0.0062, 0.0125], [0.0062, 0.008], [0, 0.008]], 14)); // bar ends, scraped in falls
    g.set(TIE); for (const t of [0.30, 0.62]) { const p = curve(bar.slice(1, 5), t); tie(g, p, sub(curve(bar.slice(1, 5), t + 0.02), p), 0.0142); }
  });
  // number plate
  const { rows, across, sag, skin, lamp } = PLASTICS[shapeOf('plate')].plate;
  const face = g.casts(true).set(PLATE).skin(bothWays(across).map(([a, dx]) => rows.map(([y, w, x], i) => [x + dx, y - (i ? 0 : sag) * abs(a), a * w])), { ...skin, uv: (u, v, p) => plateUV(p[2], p[1]), inner: INSIDE });
  if (g.fine > 1 && !lamp) { g.casts(false).set(STEEL); for (const [u, v] of [[0.2, 0.14], [0.8, 0.14], [0.5, 0.9]]) { const i = Math.round(u * face.nu) * face.w + Math.round(v * face.nv); bolt(g, face.ps[i], face.ns[i], 0.0045); } }
  g.casts(false).set(INSIDE).both(() => g.tube([[0.018, 0.158, 0.030], [0.099, 0.118, 0.030]], 0.005, { seg: 6, caps: false }));
  if (lamp) headlight(g, lamp);
}

/** A headlight in the mask, looking straight ahead where the mask leans back. */
function headlight(g, { y, x, out, deep, bulb: [high, wide], outline }) {
  const n = outline.length, ring = (rows) => g.surf(n, rows.length - 1, (u, v) => { const [z, up] = outline[Math.round(u * n) % n], [k, at] = rows[Math.round(v * (rows.length - 1))]; return [at, up * k, z * k]; }, { wrapU: true, flip: true });
  g.in(mm(Tr(x, y, 0), Rz(-rad(10))), () => {
    g.casts(true).set(LAMP); ring([[1.06, -out], [1.04, -0.002], [1.0, 0], [0.93, 0], [0.92, -0.004]]);
    g.casts(false).set(MIRROR); ring([[0.92, -0.004], [0.80, -deep * 0.5], [0.52, -deep * 0.85], [0, -deep]]);
    g.set(BULB).in(Tr(-deep, 0, 0), () => g.box(deep * 1.1, high * 2, wide * 2, 0.004, 0.004));
  });
}

/** A lever with its clamp and master cylinder, on the right; the left is its mirror image. */
function controls(g) {
  g.set(MASTER).in(aim([-0.0220, 0.2277, 0.232], [-0.22, 0.43, 0.88]), () => g.lathe([[0.0115, -0.012], [0.0185, -0.012], [0.0185, 0.012], [0.0115, 0.012]], 12)); // round the bar, which bends there
  g.in(mm(Tr(-0.004, 0.238, 0.236), Rx(rad(-6))), () => g.ext(rpoly([[-0.014, -0.011], [0.022, -0.012], [0.026, 0.006], [-0.014, 0.012]], 0.005, 1), 0.036, 0.002));
  g.rod([0.004, 0.242, 0.215], [0.004, 0.236, 0.140], 0.0095, 10); g.set(BANJO).rod([0.004, 0.236, 0.141], [0.004, 0.2355, 0.132], 0.0068, 6, 0);
  g.in(mm(Tr(0.004, 0.262, 0.185), Rx(rad(-4))), () => {
    const lid = (w, l) => rpoly([[-w, -l], [w, -l], [w, l], [-w, l]], 0.008, 2);
    g.set(SWITCH).vext(lid(0.016, 0.026), -0.014, 0.010); g.set(MASTER).vext(lid(0.017, 0.027), 0.010, 0.0145, 0.001);
  });
  g.set(LEVER).sweep([[0.012, 0.234, 0.245], [0.036, 0.232, 0.258], [0.044, 0.229, 0.290], [0.032, 0.227, 0.340], [0.020, 0.228, 0.392]], (t) => ell(mix(0.0062, 0.0052, t), mix(0.0075, 0.0058, t), 8, 0.8), { n: 3, up: [0, 1, 0] });
  g.in(Tr(0.0195, 0.228, 0.396), () => g.lathe([[0, -0.0085], [0.006, -0.006], [0.0085, 0], [0.006, 0.006], [0, 0.0085]], 8));
  g.set(STEEL); stud(g, [0.016, 0.243, 0.246], [0, 1, 0]);
  if (!g.fine) return;
  banjo(g, [0.004, 0.2355, 0.1355], [0, -0.05, -1], [0.90, -0.41, -0.31]); // the hose leaves the master cylinder here
  for (const z of [0.167, 0.203]) stud(g, [0.004, 0.2775, z], [0, 1, 0.07], 0.0026); // lid of the reservoir
  for (const y of [0.0105, -0.0105]) stud(g, [0.012, 0.238 + y, 0.232], [1, 0, 0], 0.0034); // clamp round the bar
}

/** What slides with the front wheel, in the steering's space. */
function lowerFork(g) {
  g.bone(BONE.lower);
  g.both(() => {
    g.casts(true).in(leg, () => {
      g.set(CHROME).lathe([[0.0235, -0.700], [0.0235, -0.340]], 20); // reaches 11 cm into the outer tube, for the full stroke
      g.set(FOOT).lathe([[0.018, -0.742], [0.0265, -0.735], [0.0290, -0.700], [0.0290, -0.672], [0.0235, -0.668]], 20);
    });
    g.in(Tr(0, 0, LEG[1]), () => g.ext(hull([[...AXLE, 0.023], [LEG[0] + 0.002, -0.722, 0.025]], 20), 0.046, 0.004));
    // fork guard
    const y = [-0.452, -0.52, -0.60, -0.68, -0.735], r = [0.034, 0.035, 0.035, 0.037, 0.040], wrap = [0.72, 0.95, 1, 1, 0.85];
    g.set(GUARD).skin([1, 0.5, 0, -0.5, -1].map((a) => y.map((v, i) => { const t = a * rad(a < 0 ? 37 : 74) * wrap[i]; /* less on the inside, where the disc runs */ return [LEG[0] + r[i] * cos(t) + 0.002, v, LEG[1] + r[i] * sin(t) * 0.98]; })), { nu: 10, nv: 8, t: 0.0022, k: 0.2, inner: INSIDE });
    g.casts(false).set(STEEL); for (const v of [-0.012, 0.012]) stud(g, [AXLE[0] + 0.020, AXLE[1] - 0.012, LEG[1] + v], [0.6, -0.8, 0], 0.0042);
    stud(g, [LEG[0] + 0.0400, -0.694, LEG[1]], [1, 0, 0], 0.0045); stud(g, [LEG[0] + 0.033, -0.700, LEG[1] + 0.021], [0.6, 0, 0.7], 0.004);
    g.set(SLIDER).in(Tr(...AXLE, 0.1215), () => g.lathe([[0.019, 0], [0.021, 0.004], [0.021, 0.022], [0.015, 0.032], [0.006, 0.033], [0.006, 0.024], [0, 0.024]], 14)); // slider
  });
  g.set(STEEL).in(Tr(...AXLE), () => { g.rod([0, 0, -0.1235], [0, 0, 0.1235], 0.013, 14); g.bolt([0, 0, -0.121], [0, 0, -1], 0.015, 0.008); });
  // radial caliper, behind the left leg
  const r = DISC - 0.020;
  g.in(mm(Tr(...AXLE, -0.070), Rz(rad(131))), () => {
    g.set(BRACKET).in(Tr(r - 0.030, -0.012, -0.022), () => block(g, 0.020, 0.110, 0.012));
    for (const s of [-1, 1]) g.in(Tr(r, 0, s * 0.0195), () => {
      g.casts(true).set(CALIPER).ext(rpoly([[-0.030, -0.056], [0.014, -0.060], [0.030, -0.040], [0.032, 0.040], [0.014, 0.060], [-0.030, 0.056], [-0.024, 0.018], [-0.024, -0.018]], 0.010, 2), 0.024, 0.004);
      g.casts(false).set(PISTON); if (s < 0) for (const y of [-0.026, 0.026]) g.in(mm(Tr(-0.001, y, -0.012), Rx(PI)), () => g.lathe([[0.016, 0], [0.016, 0.003], [0.013, 0.004], [0.009, 0.002], [0, 0.002]], 14)); // piston caps, on the side that shows
    });
    g.set(CALIPER); for (const y of [-0.052, 0.052]) g.in(Tr(r + 0.010, y, 0), () => block(g, 0.030, 0.014, 0.022)); g.in(Tr(r + 0.024, 0, 0), () => block(g, 0.012, 0.030, 0.022));
    g.set(STEEL); for (const y of [-0.050, -0.016, 0.016, 0.050]) stud(g, [r + 0.020, y, -0.031], [0, 0, -1], 0.0045); for (const y of [-0.050, 0.050]) stud(g, [r - 0.022, y, -0.018], [1, 0, 0], 0.005, 0.012);
    if (g.fine > 1) { // pad pins, a bleed nipple under its cap, and the plates of the pads
      g.set(STEEL); for (const y of [-0.019, 0.019]) g.rod([r + 0.0245, y, -0.031], [r + 0.0245, y, 0.014], 0.0026, 8, 0); // just outside the disc
      g.in(aim([r - 0.014, 0.057, -0.020], [-0.3, 1, 0]), () => { hex(g, 0.0048, 0, 0.006); g.lathe([[0.003, 0.006], [0.003, 0.010]], 8); g.set(WIPER).lathe([[0.0038, 0.009], [0.0044, 0.011], [0.0038, 0.018], [0, 0.019]], 10); });
      g.set(PISTON); for (const s of [-1, 1]) g.in(Tr(r - 0.006, 0, s * 0.0092), () => block(g, 0.036, 0.086, 0.0022));
    }
    g.set(PAD); for (const s of [-1, 1]) g.in(Tr(r - 0.004, 0, s * 0.0058), () => block(g, 0.030, 0.080, 0.005));
  });
  if (g.fine) { // hose into the caliper, and the clip that holds it to the guard
    const r = DISC + 0.006, a = rad(131), p = [AXLE[0] + r * cos(a) - 0.03 * sin(a), AXLE[1] + r * sin(a) + 0.03 * cos(a), -0.070];
    g.set(STEEL); banjo(g, p, [-0.75, -0.65, 0], [0.05, 0.85, -0.15]);
    g.set(TIE); tie(g, [-0.0585, -0.470, -0.0905], [0, 1, 0], 0.0036);
  }
  g.set(FOOT).in(Tr(0, 0, -0.094), () => g.ext(hull([[0.012, -0.690, 0.014], [-0.052, -0.640, 0.010], [-0.030, -0.720, 0.010]], 14), 0.012, 0.002));
}

/** A short beak, mounted high under the lower clamp as on a motocross bike. */
function frontFender(g) {
  const { spine, across, cut, skin } = PLASTICS[shapeOf('fender')].fender;
  const rows = bothWays(across, -1).map(([a, dy]) => spine.map(([x, y, w], i) => [x - (cut[i] || 0) * abs(a) ** 1.5, y + dy * Math.min(1, 0.06 + i * 0.36), a * w]));
  g.bone(BONE.steer).casts(true).set(FENDER).skin(rows, skin);
  g.casts(false).set(STEEL); for (const x of [1.120, 1.160]) for (const z of [-0.028, 0.028]) stud(g, [x, 0.8875, z], [0, 1, 0]);
}

/** Brake lines and cables: they bend because their vertices follow two bones. */
function lines(g) {
  const S = (...p) => xf(STEER, p), line = (points, r, from, to) => g.tube(points, r, { n: 6, seg: 5, wt: (t) => sstep(from, to, t) });
  const r = DISC + 0.006, a = rad(131), caliper = S(AXLE[0] + r * cos(a) - 0.03 * sin(a), AXLE[1] + r * sin(a) + 0.03 * cos(a), -0.070);
  g.casts(false).set(HOSE).bone(BONE.steer, BONE.lower);
  line([S(0.004, 0.235, 0.134), S(0.050, 0.214, 0.118), S(0.078, 0.140, 0.070), S(0.068, 0.020, -0.020), S(0.028, -0.100, -0.056), S(-0.030, -0.240, -0.080), S(-0.056, -0.400, -0.092), S(-0.060, -0.540, -0.088), caliper], 0.0034, 0.45, 0.95);
  g.bone(BONE.steer, BONE.chassis);
  line([S(0.004, 0.235, -0.134), S(0.046, 0.216, -0.112), S(0.062, 0.110, -0.052), [1.042, 0.880, -0.050], [0.950, 0.776, -0.092], [0.800, 0.690, -0.092], [0.722, 0.470, -0.092]], 0.0032, 0.18, 0.60);
  line([S(-0.024, 0.238, 0.246), S(0.030, 0.244, 0.200), S(0.058, 0.200, 0.110), S(0.054, 0.080, 0.050), [1.040, 0.872, 0.046], [0.968, 0.768, 0.058], ...(g.fine > 1 ? [[0.820, 0.716, 0.052], [0.734, 0.6765, 0.0445]] : [[0.770, 0.690, 0.058]])], 0.0042, 0.30, 0.66);
  line([S(-0.030, 0.245, 0.238), S(0.020, 0.254, 0.190), S(0.062, 0.210, 0.102), S(0.060, 0.080, 0.040), [1.040, 0.860, 0.036], [0.965, 0.756, 0.050], ...(g.fine > 1 ? [[0.815, 0.700, 0.050], [0.746, 0.666, 0.0445]] : [[0.764, 0.678, 0.050]])], 0.0038, 0.30, 0.66);
  g.bone(BONE.chassis, BONE.swing);
  line([[0.588, 0.392, 0.122], [0.560, 0.440, 0.134], [0.480, 0.452, 0.138], [0.300, 0.420, 0.139], add(REAR, [0.120, 0.098, 0.130]), add(REAR, [0.086, 0.094, 0.116])], 0.0033, 0.1, 0.5);
}

export function addRolling(g) {
  g.in(FIT, () => refined(g, () => {
    swingarm(g); shock(g); counterSprocket(g); lines(g);
    g.in(Tr(...REAR), () => wheel(g, false)); g.in(Tr(...FRONT), () => wheel(g, true));
    g.in(STEER, () => { steering(g); lowerFork(g); });
    g.in(RESTYLE, () => frontFender(g));
  }));
}
