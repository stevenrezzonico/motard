// A motocross helmet and goggles, on the bone of the head: a chin bar that juts out, an opening cut far back at the sides, and a peak that carries on the line of the crown.
// Origin at the centre of the skull, +Z the front, +X the rider's left. The shell's coordinates are [turn, height]: 0 is the front, and turning goes to the rider's left.
import { add, sub, mul, cross, norm, mix, curve, sstep, mm, Tr, Ry, TAU } from './builder.js';
import { BONE } from './bones.js';
import { LIVERY } from './livery.js';
import { mat } from './look.js';
import { STRETCH, PIPING, NUMBER, RUBBER, BUCKLE, profile, panel, skin, letters, power, hump } from './rider-skin.js';

const { sin, cos, PI, min, max, abs, sqrt, exp, atan2 } = Math;
const SHELL = mat('paint', LIVERY.helmet), MATT = mat('matt', LIVERY.armour), GRAPHITE = mat('matt', LIVERY.panel), LENS = mat('chrome', 0x8d99a8), HOLLOW = mat('rubber', 0x08090a);

const section = profile([ // height, half width, depth behind, depth in front, how pointed the front is
  [-0.14, 0.086, 0.085, 0.16, 1.22], [-0.115, 0.102, 0.104, 0.18, 1.26], [-0.087, 0.112, 0.124, 0.191, 1.26], [-0.055, 0.119, 0.143, 0.197, 1.2], [-0.03, 0.123, 0.153, 0.195, 1.12], [0, 0.125, 0.155, 0.18, 1.02],
  [0.035, 0.1245, 0.152, 0.16, 0.95], [0.07, 0.118, 0.141, 0.145, 0.9], [0.1, 0.103, 0.119, 0.124, 0.92], [0.122, 0.082, 0.094, 0.098, 0.95], [0.138, 0.055, 0.063, 0.064, 1], [0.147, 0.028, 0.032, 0.032, 1], [0.15, 0, 0, 0, 1],
]);
function shellAt(d, y) {
  const [, w, back, front, e] = section(y), k = cos(d) > 0 ? e : 0.95;
  return [w * power(sin(d), k), y, (cos(d) > 0 ? front : back) * power(cos(d), k)];
}
const onShell = ([d, y]) => [shellAt(d, y), norm(cross(sub(shellAt(d + 0.02, y), shellAt(d - 0.02, y)), sub(shellAt(d, y + 0.002), shellAt(d, y - 0.002))))];
const rim = (d) => -0.111 - 0.026 * cos(d); // the lower edge: deeper at the chin than at the neck

const EYES = { wide: 0.93, low: -0.055, high: 0.068 };
/** Rounds the corners of the opening, and lifts its lip in the middle of the chin bar. The mesh round it goes along. */
function bend(d, y) {
  const middle = (EYES.low + EYES.high) / 2, half = (EYES.high - EYES.low) / 2, p = d / EYES.wide, q = (y - middle) / half, a = max(-1, min(1, p)), b = max(-1, min(1, q));
  const fade = max(0, 1 - 1.6 * (abs(p) - abs(a))) * max(0, 1 - 1.6 * (abs(q) - abs(b)));
  const lip = q < 0 ? 0.02 * hump(d, 0, 0.42) * max(0, 1 - 0.75 * (abs(q) - abs(b))) * -b : 0.008 * hump(d, 0, 0.5) * b * fade;
  return [d + a * (sqrt(1 - 0.25 * b * b) - 1) * EYES.wide * fade, y + b * (sqrt(1 - 0.25 * a * a) - 1) * half * fade + lip];
}

// The peak, from its tip to its root: middle [depth, height], then its edge [half width, depth, height]. The edge comes down to the temples.
const PEAK = [[0.252, 0.137, 0.08, 0.234, 0.129], [0.21, 0.147, 0.094, 0.195, 0.12], [0.165, 0.1545, 0.103, 0.156, 0.103], [0.12, 0.157, 0.1075, 0.114, 0.078], [0.08, 0.156, 0.1145, 0.076, 0.063], [0.042, 0.1515, 0.1235, 0.014, 0.073]];
/** u: across, -1 to 1; raised: metres above the plain shape. */
const peakAt = (u, [z, y, w, ze, ye], raised = 0) => { const k = abs(u) ** 2.6; return [w * u, mix(y, ye, k) + raised, mix(z, ze, k)]; };
const onPeak = ([u, t]) => { const at = (a, b) => peakAt(a, curve(PEAK, b)), s = cross(sub(at(u + 0.01, t), at(u - 0.01, t)), sub(at(u, t + 0.01), at(u, t - 0.01))); return [at(u, t), norm(s[1] < 0 ? mul(s, -1) : s)]; };

function shell(g) {
  const half = [0.12, 0.26, 0.42, 0.6, 0.76, 0.87, EYES.wide, 1, 1.12, 1.3, 1.5, 1.7, 1.9, 2.1, 2.3, 2.5, 2.7, 2.92], turns = [0, ...half, PI, ...half.map((d) => TAU - d).reverse()];
  const { low, high, wide } = EYES, levels = [low, low + 0.005, -0.03, -0.01, 0.01, 0.03, 0.05, high - 0.005, high, 0.079, 0.091, 0.102, 0.113, 0.123, 0.132, 0.14, 0.146, 0.15], CHIN = 7, INSIDE = 2; // rows below the opening, and inside the neck
  const near = (d) => (d > PI ? d - TAU : d);
  const rings = [...[[0.8, 0.03], [0.95, 0.004]].map(([k, up]) => turns.map((d) => { const [x, y, z] = shellAt(d, rim(d)); return [x * k, y + up, z * k]; })),
    ...Array.from({ length: CHIN }, (_, i) => turns.map((d) => shellAt(...bend(near(d), mix(rim(d), low, [0, 0.07, 0.22, 0.4, 0.58, 0.76, 0.9][i]))))),
    ...levels.map((y, i) => turns.map((d) => { const [x, h, z] = shellAt(...bend(near(d), y)), k = i > 1 && i < 7 && abs(near(d)) < 0.8 ? 0.74 : 1; return [x * k, h, z * k]; }))];
  skin(g, rings, (i, j) => {
    const d = abs(near((turns[j] + (turns[j + 1] ?? TAU)) / 2)), row = i - INSIDE - CHIN;
    return i < INSIDE || (row >= 0 && row < 8 && d < wide) ? HOLLOW : i === INSIDE ? RUBBER : SHELL;
  });
}

export function addHelmet(g) {
  const lay = (m, rows, nu, nv, up, o) => { g.set(m); panel(g, onShell, rows, nu, nv, up, o); };
  g.casts(true).bone(BONE.head);
  shell(g);
  const across = [[1, 0], [0.94, 0.001], [0.72, -0.005], [0.44, -0.004], [0.29, 0.009], [0, 0.011]];
  g.set(SHELL).skin([...across, ...across.slice(0, -1).reverse().map(([u, up]) => [-u, up])].map(([u, up]) => PEAK.map((s, i) => peakAt(u, s, up * [0.2, 0.75, 1, 1, 0.9, 0.35][i]))), { nu: 14, t: 0.0035, hard: 0.1, div: 1, inner: RUBBER });
  g.casts(false);

  // chin bar: a shield with the mouth vent, and the lower half of the shell, stepped out along a line that rises to the back
  lay(GRAPHITE, [[[-0.2, -0.05], [0.2, -0.05]], [[-0.31, -0.075], [0.31, -0.075]], [[-0.25, -0.104], [0.25, -0.104]], [[-0.17, -0.129], [0.17, -0.129]]], 6, 6, 0.008);
  lay(HOLLOW, [[[-0.1, -0.061], [0.1, -0.061]], [[-0.2, -0.079], [0.2, -0.079]], [[-0.12, -0.104], [0.12, -0.104]]], 4, 4, 0.0084, { rim: false });
  for (const [y, w] of [[-0.071, 0.15], [-0.082, 0.19], [-0.093, 0.155]]) lay(MATT, [[[-w, y - 0.0016], [w, y - 0.0016]], [[-w, y + 0.0016], [w, y + 0.0016]]], 4, 1, 0.0105, { bevel: 0.0008 });
  const line = [[0.36, -0.066], [0.6, -0.073], [0.95, -0.058], [1.4, -0.04], [1.95, -0.027], [2.5, -0.022], [PI, -0.026]];
  lay(MATT, [...line, ...line.slice(0, -1).reverse().map(([d, y]) => [TAU - d, y])].map(([d, y]) => [[d, rim(d) + 0.008], [d, y]]), 4, 42, 0.005);
  for (const s of [-1, 1]) {
    lay(HOLLOW, [[[s * 0.46, -0.083], [s * 0.46, -0.093]], [[s * 0.62, -0.084], [s * 0.6, -0.106]], [[s * 0.78, -0.08], [s * 0.7, -0.108]]], 1, 4, 0.0058, { rim: false }); // cheek vent
    // the air leaves behind: a dark mouth in a raised frame
    lay(MATT, [[[s * 1.62, 0.099], [s * 1.62, 0.104]], [[s * 2.1, 0.078], [s * 2.1, 0.114]], [[s * 2.62, 0.066], [s * 2.62, 0.115]], [[s * 2.78, 0.07], [s * 2.78, 0.108]]], 2, 10, 0.006);
    lay(HOLLOW, [[[s * 1.78, 0.096], [s * 1.78, 0.102]], [[s * 2.15, 0.084], [s * 2.15, 0.108]], [[s * 2.6, 0.073], [s * 2.6, 0.108]], [[s * 2.7, 0.076], [s * 2.7, 0.104]]], 2, 8, 0.0064, { rim: false });
    g.set(HOLLOW); panel(g, onPeak, [[[s * 0.4, 2 / 5], [s * 0.6, 2.1 / 5]], [[s * 0.42, 3 / 5], [s * 0.68, 3.1 / 5]], [[s * 0.46, 3.7 / 5], [s * 0.6, 3.7 / 5]]], 2, 4, 0.0006, { rim: false }); // scoops in the peak
    const [p, n] = onPeak([s * 0.95, 3.95 / 5]);
    g.set(BUCKLE).in(mm(Tr(...p), Ry(atan2(n[0], n[2]))), () => g.lathe([[0.011, -0.004], [0.011, 0.003], [0.008, 0.005], [0.003, 0.005], [0.002, 0.003], [0, 0.003]], 14)); // its screws
  }
  lay(GRAPHITE, [[[PI - 1.1, 0.146], [PI + 1.1, 0.146]], [[PI - 0.42, 0.125], [PI + 0.42, 0.125]], [[PI - 0.24, 0.09], [PI + 0.24, 0.09]], [[PI - 0.15, 0.036], [PI + 0.15, 0.036]]], 4, 10, 0.007); // ridge down the back

  // seal round the opening, and the roll at the neck
  const loop = (n, f) => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * TAU, c = cos(a), s = sin(a), k = 1 / max(abs(c), abs(s)); return f(c * k, s * k); });
  g.set(RUBBER).tube(loop(48, (p, q) => shellAt(...bend(p * EYES.wide, mix(EYES.low, EYES.high, (q + 1) / 2)))), 0.0048, { n: 1, seg: 6, caps: false });
  g.set(STRETCH).tube(Array.from({ length: 25 }, (_, i) => { const d = i / 24 * TAU, [x, y, z] = shellAt(d, rim(d)); return [x * 0.88, y + 0.002, z * 0.88]; }), 0.011, { n: 1, seg: 6, caps: false });
  goggles(g, lay);
}

/** Goggles worn over the helmet: a big mirrored lens in a thick frame, arms that reach out of the opening, and a wide strap round the shell. */
function goggles(g, lay) {
  const lens = (u, v) => { const a = u * 1.2, nose = v < 0 ? 0.024 * exp(-((u / 0.24) ** 2)) * v * v : 0; return [0.088 * sin(a) / sin(1.2), 0.013 + v * (0.044 - 0.007 * u * u) + nose, 0.152 - 0.064 * (1 - cos(a)) / (1 - cos(1.2)) - 0.007 * v * v - 0.01 * v]; };
  const edge = (n, back = 0, grow = 1) => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * TAU, [x, y, z] = lens(power(cos(a), 0.62), power(sin(a), 0.62)); return [x * grow, 0.012 + (y - 0.012) * grow, z - back]; });
  g.set(LENS).surf(16, 6, (u, v) => { const a = u * 2 - 1, b = v * 2 - 1; return lens(a * sqrt(1 - 0.35 * b * b), b * sqrt(1 - 0.35 * a * a)); }, { flip: false });
  g.set(GRAPHITE).tube(edge(48), 0.0062, { n: 1, seg: 6, caps: false });
  g.set(MATT).tube(edge(48, 0.009, 1.075), 0.0095, { n: 1, seg: 6, caps: false });
  g.set(STRETCH).tube(edge(24, 0.024, 1.03), 0.011, { n: 1, seg: 5, caps: false }); // foam
  const strap = (from, to, start = 0.96) => Array.from({ length: 15 }, (_, i) => { const d = mix(start, TAU - start, i / 14), y = 0.012 + 0.006 * sstep(0.2, -1, cos(d)); return [[d, y + from], [d, y + to]]; });
  for (const s of [-1, 1]) {
    const [out] = onShell([s * 1.02, 0.012]);
    g.set(MATT).sweep([[s * 0.088, 0.012, 0.083], [s * 0.1, 0.012, 0.09], add(out, [s * 0.004, 0, 0.006]), add(onShell([s * 1.16, 0.012])[0], [s * 0.004, 0, 0])], () => [[-0.004, -0.017], [0.004, -0.017], [0.004, 0.017], [-0.004, 0.017]], { n: 3, up: [0, 1, 0] });
    g.set(NUMBER); letters(g, 'MOTARD', 0.02, 0.0042, (u, v) => { const [p, n] = onShell([s * 1.72 + u / 0.142, 0.005 + v]); return [add(p, mul(n, 0.0052)), n]; });
  }
  lay(STRETCH, strap(-0.021, 0.021), 2, 34, 0.0042, { bevel: 0.0012 });
  for (const h of [-0.0165, 0.0165]) lay(PIPING, strap(h - 0.0012, h + 0.0012), 1, 30, 0.0047, { rim: false }); // rubber lines that keep it from slipping
}
