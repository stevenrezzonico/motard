// The rider: leathers, boots, gloves and helmet on fifteen bones, posed every frame from what the bike is doing.
// All posing happens in bike space (origin at the centre of mass, +Z forward, the rider's right is -X).
import { Vector3, Quaternion, Matrix4, clamp, smoothstep } from './math.js';
import { add, sub, mul, dot, cross, norm, len, TAU, rad } from './builder.js';
import { TUNING, COM_HEIGHT, RAKE, WHEEL_RADIUS } from './physics.js';
import { HEAD, GRIP, PEG } from './fit.js';
import { BONE, setBone } from './bones.js';
import { mat } from './look.js';
import { LIVERY, strokes } from './livery.js';

const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const { sin, cos, PI, min, max, abs, exp, sqrt, sign } = Math;

// ---- the body, in metres ----
const THIGH = 0.43, SHIN = 0.43, UPPER_ARM = 0.29, FOREARM = 0.25, TORSO = 0.5, SHOULDER_X = 0.18, HIP_X = 0.1;
const WAIST = 0.183; // from the hip joints up to where the back bends
const WRIST = { back: 0.07, up: 0.016 }; // from the middle of the grip
const SOLE = 0.1; // under the ankle

// ---- where it goes on the bike ----
const ANKLE = V(PEG.x, PEG.y + SOLE, PEG.z - 0.05); // left, with the boot on the peg
const SWEEP = V(-0.942, -0.035, 0.33); // the left grip's direction, inwards, steering frame
// hips: middle of the hip joints, chest: base of the neck
const HIPS = { sit: V(0, 0.38, -0.23), sitForward: V(0, 0.435, -0.05), stand: V(0, 0.62, -0.36), standForward: V(0, 0.66, -0.12), back: V(0, 0.415, -0.46), standBack: V(0, 0.48, -0.64) };
const CHEST = { sit: V(0, 0.84, -0.05), sitForward: V(0, 0.87, 0.16), stand: V(0, 0.95, 0.0), standForward: V(0, 0.98, 0.24), back: V(0, 0.8, -0.23), standBack: V(0, 0.76, -0.23) };
// Hanging off: added at full sway, x to the side the body goes. Low and close to the bars, or the far arm and leg would not reach.
const HIPS_OUT = { sit: V(0.137, 0.07, -0.01), stand: V(0.15, -0.045, 0.045) }, CHEST_OUT = { sit: V(0.29, -0.03, 0.04), stand: V(0.3, -0.12, 0.02) };
const LEG_OUT = V(0.42, -0.2, 0.34), FOOT_DOWN = V(0.27, SOLE + 0.088 - COM_HEIGHT, -0.23); // left ankle; the second on tiptoe, behind the peg

// ---- shapes ----
const SUIT = mat('cloth', 0x282c33), PANEL = mat('cloth', LIVERY.accent), BAND = mat('cloth', 0xf0a818), PALM = mat('cloth', 0x16181b);
const SHELL = mat('paint', LIVERY.accent), TRIM = mat('paint', 0xf0a818), VISOR = mat('paint', 0x0c1016), BOOT = mat('rubber', 0x16181b), PLASTIC = mat('paint', 0x34383d);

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

const power = (v, e) => sign(v) * abs(v) ** e;
/** Rings along an axis. Section: [position, half width, half depth, depth centre = 0, width centre = 0]. look: a material, or (position, angle) => material, where angle 0 is +X and PI / 2 the front (or the top).
 *  e below 1 squares the corners, arch bends the width down at its ends. */
function loft(g, axis, sections, seg, look, { e = 1, arch = 0, share } = {}) {
  const rings = sections.map(([s, w, h, c = 0, cx = 0]) => Array.from({ length: seg }, (_, j) => {
    const a = (j + 0.5) / seg * TAU, x = w * power(cos(a), e), o = c + h * power(sin(a), e) - arch * x * x;
    return axis === 'y' ? [cx + x, s, o] : [cx + x, o, s];
  }));
  skin(g, rings, typeof look === 'function' ? (i, j) => look((sections[i][0] + sections[i + 1][0]) / 2, (j + 1) / seg * TAU) : () => look, share && ((i) => share(sections[i][0])));
}
/** Sections of a round end, so that two limbs meet in one ball however far the joint bends (the upper one a little smaller, inside). to: 1 closes upwards, -1 opens from below. */
const ball = (y, r, to) => (to > 0 ? [0, 35, 65, 90] : [90, 65, 35, 0]).map((d) => [y + to * r * sin(rad(d)), r * cos(rad(d)), r * cos(rad(d))]);

/** The trunk is one skin over two bones, in the pelvis' space: straight up from the hip joints to the neck. [y, half width, half depth, depth centre] */
const TRUNK = [
  [-0.088, 0, 0, -0.02], [-0.084, 0.07, 0.05, -0.02], [-0.062, 0.122, 0.09, -0.02], [-0.02, 0.15, 0.116, -0.018], [0.04, 0.152, 0.114, -0.012], [0.1, 0.14, 0.102, -0.005],
  [0.15, 0.133, 0.095, 0], [0.2, 0.134, 0.095, 0.003], [0.25, 0.141, 0.1, 0.006], [0.275, 0.146, 0.104, 0.007], [0.3, 0.152, 0.108, 0.007], [0.35, 0.165, 0.114, 0.005], [0.4, 0.174, 0.115, 0.001],
  [0.44, 0.172, 0.106, -0.003], [0.47, 0.145, 0.09, -0.006], [0.492, 0.1, 0.072, -0.006], [0.508, 0.068, 0.06, -0.003], [0.55, 0.058, 0.056, 0.004], [0.575, 0.056, 0.054, 0.008], [0.575, 0, 0, 0.008],
];
/** The back of the trunk at (x, y). */
function backAt(x, y) {
  const i = TRUNK.findIndex((s) => s[0] > y), a = TRUNK[i - 1], b = TRUNK[i], t = (y - a[0]) / (b[0] - a[0]), [, w, h, c] = a.map((v, k) => v + (b[k] - v) * t);
  return c - h * max(1 - (abs(x) / w) ** (2 / 0.86), 0) ** 0.43;
}

/** The race number, as flat strokes just proud of the back. */
function backNumber(g, text, y0, height, weight) {
  const size = height - weight, wide = 0.66, gap = weight * 1.7 / size, total = text.length * wide + (text.length - 1) * gap;
  const point = ([x, y]) => { const px = -(x - total / 2 + 0.12 * y) * size, py = y0 + y * size; return [px, py, backAt(px, py) - 0.004]; }; // read from behind, so its x runs to -X
  [...text].forEach((char, k) => {
    for (const line of strokes(char)) {
      const p = line.map(([x, y]) => [x + k * (wide + gap), y]), half = weight / size / 2, edge = [];
      p.forEach((q, i) => { // mitred corners
        const u = i ? unit(p[i - 1], q) : unit(q, p[1]), v = i < p.length - 1 ? unit(q, p[i + 1]) : u, m = [-(u[1] + v[1]), u[0] + v[0]], k = half / max(0.5, (m[0] * -u[1] + m[1] * u[0]) || 1);
        edge.push([[q[0] + m[0] * k, q[1] + m[1] * k], [q[0] - m[0] * k, q[1] - m[1] * k]]);
      });
      for (let i = 1; i < edge.length; i++) for (let s = 0, n = 3; s < n; s++) { // cut across, to follow the curve of the back
        const on = (t, side) => point(edge[i - 1][side].map((v, c) => v + (edge[i][side][c] - v) * t));
        const q = [on(s / n, 0), on(s / n, 1), on((s + 1) / n, 1), on((s + 1) / n, 0)];
        g.emit(q, q.map(([x]) => norm([x * 3, 0, -1])), q.map(() => [0, 0]), [0, 1, 2, 0, 2, 3]);
      }
    }
  });
}
const unit = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = sqrt(x * x + y * y); return [x / l, y / l]; };

/** Origin at the centre of the skull. Its side view is drawn as an outline [z, y] and swept from ear to ear. */
function helmet(g) {
  const outline = [ // up the back, over the top, down the face, round the chin bar
    [-0.09, -0.112], [-0.122, -0.085], [-0.14, -0.045], [-0.148, 0], [-0.145, 0.045], [-0.128, 0.085], [-0.098, 0.116], [-0.055, 0.137], [-0.005, 0.145], [0.045, 0.137], [0.085, 0.116], [0.112, 0.088],
    [0.127, 0.06], [0.124, 0.055], [0.134, 0.028], [0.138, 0], [0.138, -0.024], [0.152, -0.03], // the opening for the eyes: 13 to 16
    [0.17, -0.046], [0.178, -0.07], [0.168, -0.098], [0.135, -0.116], [0.08, -0.12], [0.0, -0.118],
  ];
  const across = 16, ear = [-0.005, -0.022], wide = 0.121;
  const rings = Array.from({ length: across + 1 }, (_, i) => {
    const a = (i / across - 0.5) * PI, k = cos(a) ** 0.72, x = -wide * power(sin(a), 0.86); // squarer than an egg
    return outline.map(([z, y]) => [x, ear[1] + (y - ear[1]) * k, ear[0] + (z - ear[0]) * k]);
  });
  rings[0] = rings[0].map(() => [wide, ear[1], ear[0]]); rings[across] = rings[across].map(() => [-wide, ear[1], ear[0]]);
  skin(g, rings, (i, j) => {
    const mid = abs(i + 0.5 - across / 2);
    if (j >= 12 && j <= 16 && mid < 5.6) return VISOR;
    if (j >= 21 && mid < 5) return PLASTIC;
    return mid < 1 && j < 12 && j > 0 ? TRIM : SHELL;
  });
  loft(g, 'z', [[0.02, 0, 0, 0.139], [0.022, 0.05, 0.003, 0.139], [0.065, 0.082, 0.006, 0.141], [0.11, 0.098, 0.006, 0.142], [0.17, 0.1, 0.005, 0.132], [0.225, 0.088, 0.004, 0.114], [0.245, 0.066, 0.003, 0.106], [0.246, 0, 0, 0.106]], 14, TRIM, { e: 0.6, arch: 3.2 });
}

/** Limbs run from their joint at the origin along +Y; +Z is the front (kneecap, point of the elbow). A leg's outer side is -X on the left and +X on the right, a hand's thumb the other way. */
export function addRider(g) {
  g.casts(true).bone(BONE.pelvis, BONE.torso);
  loft(g, 'y', TRUNK, 24, (y, a) => (y > 0.27 && y < 0.3 ? BAND : y > 0.04 && y < 0.44 && abs(cos(a)) > 0.92 ? PANEL : SUIT), { e: 0.86, share: (y) => smoothstep(y, 0.08, 0.24) });
  g.bone(BONE.torso).casts(false).set(PANEL);
  backNumber(g, '45', 0.318, 0.135, 0.024);
  g.bone(BONE.head).casts(true);
  helmet(g);
  for (const side of ['L', 'R']) {
    const out = side === 'L' ? -1 : 1, bone = (name) => g.bone(BONE[name + side]).casts(true);
    bone('upperArm');
    loft(g, 'y', [...ball(0, 0.066, -1), [0.05, 0.065, 0.066], [0.12, 0.059, 0.061], [0.2, 0.052, 0.053], ...ball(UPPER_ARM, 0.042, 1)], 12, (y, a) => (y > 0 && y < 0.24 && sin(a) > 0.8 ? PANEL : SUIT));
    bone('foreArm');
    loft(g, 'y', [...ball(0, 0.046, -1), [0.05, 0.048, 0.049], [0.12, 0.044, 0.045], [0.19, 0.036, 0.036], [0.25, 0.031, 0.031], [0.252, 0, 0]], 12, (y, a) => (y < 0.13 && sin(a) > 0.8 ? BAND : SUIT));
    bone('hand'); // origin in the grip, +Y continues the arm, +Z is the back of the hand, +X towards the rider's right
    loft(g, 'y', [[-0.112, 0, 0, 0.018], [-0.111, 0.04, 0.036, 0.018], [-0.07, 0.036, 0.031, 0.018], [-0.035, 0.041, 0.021, 0.028], [0, 0.046, 0.016, 0.036], [0.02, 0.045, 0.012, 0.034], [0.034, 0.04, 0.005, 0.026], [0.035, 0, 0, 0.026]], 12, (y, a) => (y < -0.09 ? BAND : sin(a) < -0.6 ? PALM : PANEL), { e: 0.8 });
    g.casts(false).set(PALM);
    for (let f = 0; f < 4; f++) { const x = (f - 1.5) * 0.0205; g.tube([[x, 0.012, 0.03], [x, 0.035, 0.012], [x, 0.03, -0.018], [x, 0.002, -0.031], [x, -0.018, -0.024]], 0.0108, { n: 1, seg: 6 }); }
    g.tube([[-out * 0.034, -0.045, 0.016], [-out * 0.04, -0.012, -0.018], [-out * 0.036, 0.022, -0.033]], 0.0115, { n: 2, seg: 6 });
    bone('thigh');
    loft(g, 'y', [...ball(0, 0.088, -1), [0.07, 0.082, 0.09], [0.15, 0.074, 0.085], [0.24, 0.066, 0.076], [0.33, 0.061, 0.067], ...ball(THIGH, 0.055, 1)], 14, (y, a) => (y > 0.05 && y < 0.36 && cos(a) * out > 0.4 && sin(a) > 0.2 ? PANEL : SUIT));
    bone('shin');
    loft(g, 'y', [...ball(0, 0.06, -1), [0.06, 0.058, 0.061, -0.004], [0.12, 0.056, 0.061, -0.008], [0.17, 0.05, 0.055, -0.008], [0.171, 0, 0]], 14, SUIT);
    g.casts(false);
    loft(g, 'y', [[-0.066, 0.008, 0.006, 0.036, out * 0.01], [-0.055, 0.036, 0.018, 0.044, out * 0.01], [-0.01, 0.047, 0.024, 0.05, out * 0.012], [0.05, 0.044, 0.021, 0.051, out * 0.01], [0.092, 0.03, 0.012, 0.048, out * 0.006], [0.096, 0.01, 0.004, 0.044, out * 0.006]], 10, TRIM, { e: 0.8 }); // knee slider
    g.casts(true);
    loft(g, 'y', [[0.118, 0.05, 0.058, -0.008], [0.12, 0.061, 0.069, -0.008], [0.135, 0.063, 0.071, -0.008], [0.19, 0.059, 0.067, -0.006], [0.215, 0.057, 0.065, -0.005], [0.27, 0.053, 0.06, -0.002], [0.295, 0.052, 0.058, 0], [0.36, 0.047, 0.053, 0.002], ...ball(SHIN, 0.05, 1)], 14,
      (y, a) => ((y > 0.19 && y < 0.215) || (y > 0.27 && y < 0.295) ? PANEL : y > 0.13 && y < 0.36 && sin(a) > 0.8 ? SHELL : BOOT), { e: 0.85 });
    bone('foot'); // origin at the ankle, +Z the toe
    loft(g, 'z', [[-0.082, 0, 0, -0.045], [-0.078, 0.03, 0.03, -0.045], [-0.055, 0.043, 0.054, -0.03], [-0.01, 0.047, 0.06, -0.028], [0.035, 0.046, 0.05, -0.036], [0.08, 0.047, 0.036, -0.05], [0.13, 0.049, 0.029, -0.058], [0.175, 0.043, 0.025, -0.061], [0.2, 0.028, 0.017, -0.066], [0.208, 0, 0, -0.068]], 14, (z, a) => (z > 0.02 && z < 0.09 && sin(a) > 0.3 ? PANEL : BOOT), { e: 0.75 });
    g.casts(false);
    loft(g, 'z', [[-0.09, 0, 0, -0.088], [-0.087, 0.032, 0.012, -0.088], [-0.03, 0.043, 0.012, -0.088], [0.03, 0.042, 0.011, -0.089], [0.11, 0.053, 0.011, -0.089], [0.18, 0.046, 0.011, -0.087], [0.213, 0.026, 0.01, -0.083], [0.215, 0, 0, -0.083]], 12, BOOT, { e: 0.55 });
  }
}

// ---- posing ----
const X_AXIS = V(1), Y_AXIS = V(0, 1), GRIP_AT = V(GRIP.x, GRIP.y, GRIP.z);
const ARM_REACH = UPPER_ARM + FOREARM - 0.004, LEG_REACH = THIGH + SHIN - 0.004;
const PAIRS = ['upperArm', 'foreArm', 'hand', 'thigh', 'shin', 'foot'], LIMB = Object.fromEntries(PAIRS.map((name) => [name, [BONE[name + 'L'], BONE[name + 'R']]]));

// Scratch objects: update() allocates nothing.
const m4 = new Matrix4(), bx = V(), by = V(), bz = V(), t1 = V(), t2 = V(), t3 = V(), dir = V(), bend = V(), rootAt = V();

/** Two-bone reach: writes the middle joint and `bend`, the way it points, and, when the target is out of reach, pulls `end` to the reachable point. */
function solveLimb(root, end, l1, l2, pole, mid) {
  dir.subVectors(end, root);
  const dist = dir.length();
  if (dist < 1e-6) dir.set(0, -1, 0); else dir.divideScalar(dist);
  const d = min(max(dist, abs(l1 - l2) + 0.02), l1 + l2 - 0.002);
  end.copy(root).addScaledVector(dir, d);
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  bend.copy(pole).addScaledVector(dir, -pole.dot(dir));
  if (bend.lengthSq() < 1e-8) bend.crossVectors(dir, abs(dir.x) < 0.9 ? X_AXIS : Y_AXIS);
  bend.normalize();
  mid.copy(root).addScaledVector(dir, along).addScaledVector(bend, sqrt(max(l1 * l1 - along * along, 0)));
}
/** Moves `body` so that the joint `offset` away from it is within `reach` of `target`. */
function pullWithin(body, offset, target, reach) {
  t1.copy(body).add(offset);
  t2.subVectors(target, t1);
  const d = t2.length();
  if (d > reach) body.addScaledVector(t2, 1 - reach / d);
}
/** Turns bx, by, bz so that +Y follows yDir and +Z leans towards zRef. */
function orient(yDir, zRef) {
  by.copy(yDir).normalize();
  bx.crossVectors(by, zRef);
  if (bx.lengthSq() < 1e-8) bx.crossVectors(by, abs(by.x) < 0.9 ? X_AXIS : Y_AXIS);
  bx.normalize();
  bz.crossVectors(bx, by);
}

export function createRider() {
  const head = { position: V(), quaternion: new Quaternion(), visible: true };
  let stand = 0, planted = 1, squat = 0, legOut = 0, footDown = 0, rightDown = 0, loose = 0, chassis;
  const pair = () => [V(), V()];
  const hips = V(), chest = V(), front = V(), waist = V(), up = V(), lat = V(), headUp = V(), headFwd = V(), mid = V(), bodyAt = V(), ground = V();
  const hands = pair(), bars = pair(), wrists = pair(), palms = pair(), feet = pair(), toes = pair(), soles = pair(), shoulders = pair(), hipJoints = pair(), poles = pair(), legPoles = pair();
  const bodyQuat = new Quaternion(), toBike = new Quaternion();

  /** Hands bone i the frame in bx, by, bz at a point in bike space. */
  const place = (i, at) => setBone(i, m4.makeBasis(bx, by, bz, at).premultiply(chassis));
  function placeLimb(i, a, b, zRef) { orient(dir.subVectors(b, a), zRef); place(i, a); }

  function frame() { // shoulder and hip offsets from the current body line
    up.subVectors(chest, hips).normalize();
    lat.crossVectors(up, front);
    if (lat.lengthSq() < 1e-6) lat.copy(X_AXIS); else lat.normalize();
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1;
      shoulders[i].copy(lat).multiplyScalar(s * SHOULDER_X).addScaledVector(up, -0.05);
      hipJoints[i].copy(lat).multiplyScalar(s * HIP_X);
    }
  }

  /** The fist closes round its bar whatever the arm does; it only turns about the bar to point away from the shoulder. */
  function grasp(i) {
    bx.copy(bars[i]).normalize();
    by.subVectors(hands[i], t1.copy(chest).add(shoulders[i]));
    by.addScaledVector(bx, -by.dot(bx)).normalize();
    bz.crossVectors(bx, by);
    palms[i].copy(by);
    wrists[i].copy(hands[i]).addScaledVector(by, -WRIST.back).addScaledVector(bz, WRIST.up);
  }

  function lean(out, pose, off, side, hang, f, b) {
    out.copy(pose.sit).lerp(pose.stand, stand);
    out.lerp(t1.copy(pose.sitForward).lerp(pose.standForward, stand), f);
    out.lerp(t1.copy(pose.back).lerp(pose.standBack, stand), b);
    t1.copy(off.sit).lerp(off.stand, stand);
    out.x += t1.x * side; out.y += t1.y * hang; out.z += t1.z * hang;
  }

  function ridingPose(bike, dt, steer) {
    const ease = 1 - exp(-dt / 0.12), { wheels: { front: wf, rear: wr }, lean: tilt, rider: weight, sway } = bike;
    stand += ((bike.grounded && !bike.stoppie ? 0 : 1) - stand) * ease;
    planted += ((bike.grounded ? 1 : 0) - planted) * ease;
    squat += (clamp(((wf.compression + wr.compression) / 2 - TUNING.suspensionSag) / 0.15, 0, 1) - squat) * ease;
    const level = bike.grounded && abs(bike.pitch) < 0.3;
    legOut += ((level && abs(bike.speed) > 4 ? clamp((abs(tilt) - 0.45) / 0.25, 0, 1) * sign(tilt) : 0) - legOut) * ease; // motard style: inside leg out, > 0 the right one
    footDown += ((level && abs(bike.speed) < 0.6 ? 1 : 0) - footDown) * ease;
    rightDown += ((sway > 0.3 ? 1 : 0) - rightDown) * ease; // the left foot, unless the body is on the right

    const side = -sway, hang = sway * sway, f = max(weight, 0), b = max(-weight, 0) * (1 - 0.4 * hang) * (1 - 0.6 * footDown); // as far back as the far arm and a foot on the ground allow
    const seated = 1 - 0.7 * max(footDown, -sway * legOut); // with a foot on the ground, or out on the other side, only the upper body hangs off
    lean(hips, HIPS, HIPS_OUT, side * seated, hang * seated, f, b);
    lean(chest, CHEST, CHEST_OUT, side, hang, f, b);
    hips.y -= squat * 0.1 * stand; chest.y -= squat * 0.12 * (0.3 + stand);
    chest.z -= clamp(bike.accel, -8, 8) * 0.006; // thrown back by throttle, forward by the brakes
    // The rider stays more upright than the bike, which is pushed down into the turn, unless the player places the body.
    const counter = planted * sin(tilt) * (1 - hang), off = footDown * (1 - 2 * rightDown);
    hips.x += counter * 0.03 + off * 0.05; chest.x += counter * 0.13 + off * 0.12;
    hips.y += abs(legOut) * 0.015; hips.z += abs(legOut) * 0.07; chest.z += abs(legOut) * 0.04; // up to the tank, to reach out with the leg
    const crowded = abs(steer) * f * 0.15; // bars at full lock come back at a rider leaning over them
    hips.z -= crowded; chest.z -= crowded;
    front.set(side * 0.35, 0, 1); // the far shoulder and hip turn towards the bike

    toBike.copy(bike.quat).invert();
    ground.copy(wr.n).applyQuaternion(toBike);
    const height = t1.copy(bike.pos).sub(wr.pos).dot(wr.n) + WHEEL_RADIUS - 0.24 * (1 - cos(tilt)); // of the centre of mass; a leaned tyre stands on its shoulder
    frame();
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, inside = max(-s * legOut, 0), down = footDown * (i ? rightDown : 1 - rightDown);
      hands[i].copy(GRIP_AT); hands[i].x *= s;
      hands[i].applyAxisAngle(Y_AXIS, steer).applyAxisAngle(X_AXIS, -RAKE).add(HEAD);
      bars[i].set(SWEEP.x, SWEEP.y * s, SWEEP.z * s).applyAxisAngle(Y_AXIS, steer).applyAxisAngle(X_AXIS, -RAKE);
      feet[i].set(s * ANKLE.x, ANKLE.y, ANKLE.z).lerp(t1.set(s * LEG_OUT.x, LEG_OUT.y, LEG_OUT.z), inside).lerp(t1.set(s * FOOT_DOWN.x, FOOT_DOWN.y, FOOT_DOWN.z), down);
      t2.copy(hips).add(hipJoints[i]).sub(feet[i]); // a foot off its peg comes to the body, not the body to it
      feet[i].addScaledVector(t2, max(1 - LEG_REACH / t2.length(), 0) * max(inside, down));
      const under = height + feet[i].dot(ground) - SOLE;
      if (under < 0) feet[i].addScaledVector(ground, -under * max(inside, down)); // and stays above the ground
      soles[i].set(0, 1, 0).lerp(ground, inside);
      toes[i].set(s * 0.12, -0.6 * down, 1); toes[i].addScaledVector(ground, -toes[i].dot(ground) * inside);
      const over = max(s * side, 0); // the elbow on the side the body hangs to comes up, off the end of the bar
      poles[i].set(s * (1 - 0.6 * over), 0.1 + 0.4 * stand + 0.4 * over, -0.35);
      const open = max(inside, s * side), far = max(-s * side, footDown - down, abs(legOut) - inside, 0); // the knee on the side the body hangs to opens, the other comes up to lay its thigh across the seat
      legPoles[i].set(s * (0.5 + 0.3 * open + 1.4 * far * stand), 0.25 + 0.4 * open + 2.3 * far, 1 - 0.9 * b * stand);
      grasp(i);
    }
    for (let n = 0; n < 6; n++) { // keep the body where the arms and legs reach their targets
      up.subVectors(chest, hips);
      const err = (up.length() - TORSO) / 2;
      up.normalize();
      hips.addScaledVector(up, err); chest.addScaledVector(up, -err);
      frame();
      for (let i = 0; i < 2; i++) pullWithin(hips, hipJoints[i], feet[i], LEG_REACH);
      for (let i = 0; i < 2; i++) pullWithin(chest, shoulders[i], wrists[i], ARM_REACH);
    }
    frame();
    headFwd.set(steer * 0.5 - tilt * 0.25, -0.12 - planted * bike.pitch * 0.8, 1); // eyes on the road
    headUp.set(counter * 0.45, 1, 0).lerp(up, 0.3);
  }

  const throwAt = (out, x, y, z) => out.lerp(t1.set(x, y, z).applyQuaternion(bodyQuat).add(bodyAt), loose);
  const throwTo = (out, x, y, z) => out.lerp(t1.set(x, y, z).applyQuaternion(bodyQuat), loose);
  /** Follows the thrown rider's rigid body, with loose limbs. */
  function crashPose(bike) {
    const body = bike.ragdoll, wild = min(body.w.length() / 5, 1), k = bike.crashTime * 10;
    toBike.copy(bike.quat).invert();
    bodyQuat.copy(toBike).multiply(body.quat);
    bodyAt.copy(body.pos).sub(bike.pos).applyQuaternion(toBike);
    throwAt(hips, 0, 0, 0); throwAt(chest, 0, TORSO, 0.02);
    throwTo(front, 0, 0, 1); throwTo(headFwd, 0.1, 0.1, 1); throwTo(headUp, 0, 1, 0.1);
    frame();
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1;
      throwAt(hands[i], s * (0.48 + 0.1 * wild * sin(k + i)), (i ? 0.3 : 0.45) + 0.25 * wild * sin(k * 0.8 + i * 2), 0.08 + 0.3 * wild * cos(k + i * 2));
      throwTo(bars[i], 0, -s, 0.2);
      grasp(i);
      throwAt(feet[i], i ? -0.25 : 0.2, (i ? -0.6 : -0.75) + 0.1 * wild, 0.03 + 0.3 * wild * sin(k * 0.9 + i * 3));
      throwTo(poles[i], s, -0.3, -0.2); throwTo(legPoles[i], s * 0.6, 0.2, 0.6);
    }
  }

  function placeRider(bike) {
    waist.copy(hips).lerp(chest, 0.36).addScaledVector(t3.crossVectors(lat, up), -0.035); // rounded back
    placeLimb(BONE.pelvis, hips, waist, front);
    orient(dir.subVectors(chest, waist), front);
    by.multiplyScalar(waist.distanceTo(chest) / (TORSO - WAIST)); // the skin starts at the hips: its bone lies below the waist
    place(BONE.torso, t3.copy(waist).addScaledVector(by, -WAIST));

    orient(headUp, headFwd);
    head.position.copy(chest).addScaledVector(up, 0.05).addScaledVector(by, 0.125).addScaledVector(bz, 0.035);
    head.quaternion.setFromRotationMatrix(m4.makeBasis(bx, by, bz)).premultiply(bike.quat);
    if (!head.visible) { bx.set(0, 0, 0); by.set(0, 0, 0); bz.set(0, 0, 0); }
    place(BONE.head, head.position);
    head.position.applyMatrix4(chassis);

    for (let i = 0; i < 2; i++) {
      rootAt.copy(chest).add(shoulders[i]);
      t3.copy(wrists[i]);
      solveLimb(rootAt, wrists[i], UPPER_ARM, FOREARM, poles[i], mid);
      hands[i].add(wrists[i]).sub(t3); // follows a wrist that could not reach
      placeLimb(LIMB.upperArm[i], rootAt, mid, bend);
      placeLimb(LIMB.foreArm[i], mid, wrists[i], bend);
      bx.copy(bars[i]).normalize(); by.copy(palms[i]); bz.crossVectors(bx, by);
      place(LIMB.hand[i], hands[i]);

      rootAt.copy(hips).add(hipJoints[i]);
      solveLimb(rootAt, feet[i], THIGH, SHIN, legPoles[i], mid);
      placeLimb(LIMB.thigh[i], rootAt, mid, bend);
      placeLimb(LIMB.shin[i], mid, feet[i], bend);
      // flat on the peg, square to the shin when loose
      soles[i].lerp(t2.subVectors(mid, feet[i]).normalize(), loose);
      toes[i].lerp(legPoles[i], loose);
      orient(bx.copy(toes[i]), soles[i]); // the toe leads, so that the sole stays level
      t1.copy(by); by.copy(bz); bz.copy(t1); bx.multiplyScalar(-1);
      place(LIMB.foot[i], feet[i]);
    }
  }

  /** steerAngle: the turn about the steering axis, to the left; chassis: the bike's own matrix. */
  function update(bike, dt, steerAngle, matrix) {
    chassis = matrix;
    ridingPose(bike, dt, steerAngle);
    loose = bike.crashed ? smoothstep(bike.crashTime, 0, 0.15) : 0;
    if (loose) crashPose(bike);
    placeRider(bike);
  }
  return { head, update };
}
