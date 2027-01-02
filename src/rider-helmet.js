// What every helmet is made with, and the motocross helmet with its goggles, on the bone of the head: a chin bar that runs far out to a wedge, an opening cut back to the middle of the shell, and a long flat peak on two arms.
// Origin at the centre of the skull, +Z the front, +X the rider's left. The shell is drawn as its side view, in [depth, height], and given its width by a table.
// Its own coordinates are [turn, height]: 0 is the front, and turning goes to the rider's left.
import { add, sub, mul, cross, dot, norm, mix, curve, sstep, mm, Tr, Ry, TAU } from './builder.js';
import { LIVERY, fit, paintOf, shapeOf } from './livery.js';
import { BONE } from './bones.js';
import { mat } from './look.js';
import { BACK, RUBBER, dense, letters, loft, near, panel, power, skin } from './rider-skin.js';

const { sin, cos, acos, atan2, PI, min, max, abs, exp, floor, hypot } = Math;
export const SHELL = mat('paint', 'shell'), PEAK = mat('paint', 'peak'), FIELD = mat('matt', 'fields'), DARK = mat('matt', 'helmetTrim'), DECAL = mat('satin', 'helmetLines'), PADDING = mat('cloth', 'padding'), SCREW = mat('bright', 'screws'), HOLLOW = mat('rubber', 0x08090a);
/** The lens: a thin mirror on smoked glass, with no more than a tint of the colour chosen. */
export const LENS = { ...mat('lens', 0, 'glass'), get color() { return [16, 8, 0].reduce((sum, at) => sum | 44 + (paintOf('glass') >> at & 255) * 0.26 << at, 0); } };

/** A table of rows, straight from one to the next, as a function of its first column. */
export const straight = (rows) => (x) => {
  let i = 0; while (i < rows.length - 2 && rows[i + 1][0] < x) i++;
  const a = rows[i], b = rows[i + 1], t = min(max((x - a[0]) / (b[0] - a[0]), 0), 1);
  return mix(a[1], b[1], t);
};
const BELT_LINE = [[-0.15, 0.0055], [-0.08, -0.012], [0, -0.04], [0.06, -0.064], [0.11, -0.079], [0.15, -0.076], [0.212, -0.053]], CROWN_LINE = [[-0.1245, 0.1], [-0.06, 0.094], [0, 0.092], [0.06, 0.094], [0.1245, 0.1]];
/** The body of a helmet from tables over the height: how far its side view reaches in front and behind, half its width, how pointed the front is (above 1 it is a wedge, below 1 square) and the depth of its middle; rim: its lower edge, over the depth. relief(line) gives (d, y) => how far the shell stands out there. */
export function form(tables, relief = () => null) {
  const { front, back, width, point, middle } = Object.fromEntries(Object.entries(tables).map(([name, rows]) => [name, straight(rows)]));
  function plain(d, y) {
    const w = width(y), m = middle(y), e = cos(d) > 0 ? point(y) : 0.86;
    return [w * power(sin(d), e), y, m + ((cos(d) > 0 ? front(y) - m : m - back(y)) * power(cos(d), e))];
  }
  /** The turn at which the shell passes a point of the side view. */
  function turn(z, y) {
    const m = middle(y), f = z > m, q = min(1, (z - m) / (f ? front(y) - m : m - back(y)) * (f ? 1 : -1)), d = acos(q ** (1 / (f ? point(y) : 0.86)));
    return f ? d : PI - d;
  }
  /** A line of the side view, back to front, as the height at each turn. */
  function line(rows) {
    const at = straight(rows), n = 90, ys = Array.from({ length: n + 1 }, (_, i) => { let y = 0; for (let k = 0; k < 40; k++) y = mix(y, at(plain(i / n * PI, y)[2]), 0.5); return y; });
    return (d) => { const a = abs(d > PI ? d - TAU : d) / PI * n, i = min(floor(a), n - 1); return mix(ys[i], ys[i + 1], a - i); };
  }
  const out = relief(line);
  function shellAt(d, y) {
    const p = plain(d, y); if (!out) return p;
    const k = 1 + out(d, y) / (hypot(p[0], p[2] + 0.012) || 1);
    return [p[0] * k, y, p[2] * k];
  }
  const onShell = ([d, y]) => [shellAt(d, y), norm(cross(sub(shellAt(d + 0.02, y), shellAt(d - 0.02, y)), sub(shellAt(d, y + 0.002), shellAt(d, y - 0.002))))];
  /** The shell from above, by [width, depth]. */
  const onTop = ([x, z]) => {
    const at = (a, b) => { let lo = 0.09, hi = 0.148; for (let k = 0; k < 24; k++) { const y = (lo + hi) / 2; if (z > back(y) && z < front(y) && shellAt(turn(b, y), y)[0] > abs(a)) lo = y; else hi = y; } return [a, lo, b]; }, e = 0.002;
    return [at(x, z), norm(cross(sub(at(x, z + e), at(x, z - e)), sub(at(x + e, z), at(x - e, z))))];
  };
  /** The shell's coordinates of a point of the side view, on the side s. */
  const seen = (s, z, y) => [s * turn(z, y), y];
  return { turn, line, shellAt, onShell, onTop, seen, rim: line(tables.rim) };
}
/** The motocross helmet, with its relief: tucked in below the belt line, a step up at the crown. */
export const CROSS = form({
  front: [[-0.139, 0.191], [-0.128, 0.206], [-0.0875, 0.197], [-0.053, 0.212], [-0.026, 0.172], [0.0625, 0.137], [0.0745, 0.143], [0.1, 0.1245], [0.12, 0.104], [0.1345, 0.079], [0.143, 0.053], [0.148, 0.014]],
  back: [[-0.104, -0.115], [-0.076, -0.133], [-0.057, -0.1215], [-0.025, -0.1355], [0.0055, -0.15], [0.04, -0.14], [0.075, -0.13], [0.1, -0.1245], [0.1145, -0.1], [0.1285, -0.067], [0.139, -0.04], [0.1455, -0.012], [0.148, 0.014]],
  width: [[-0.14, 0.088], [-0.104, 0.103], [-0.065, 0.114], [-0.03, 0.1215], [0.0055, 0.125], [0.04, 0.1255], [0.075, 0.1185], [0.1, 0.105], [0.12, 0.084], [0.1345, 0.059], [0.143, 0.035], [0.148, 0]],
  point: [[-0.14, 1.45], [-0.0875, 1.3], [-0.053, 1.2], [-0.026, 1.12], [0.0625, 0.92], [0.148, 1]],
  middle: [[0.1, -0.012], [0.148, 0.014]],
  rim: [[-0.133, -0.076], [-0.1, -0.1], [-0.05, -0.109], [-0.01, -0.11], [0.032, -0.1055], [0.059, -0.1175], [0.191, -0.1385]],
}, (line) => {
  const belt = line(BELT_LINE), crown = line(CROWN_LINE);
  return (d, y) => { const under = belt(d) - y, over = y - crown(d); return 0.003 * exp(-((under / 0.012) ** 2)) - 0.008 * sstep(0, 0.02, under) * (1 - sstep(0.02, 0.05, under)) + 0.003 * sstep(-0.004, 0.004, over) * (1 - sstep(0.02, 0.045, over)); };
});
const { turn, line, onShell, onTop, seen, rim: RIM } = CROSS;
const LOW = line([[-0.1215, -0.057], [-0.09, -0.062], [-0.03, -0.074], [0.05, -0.088], [0.12, -0.098], [0.197, -0.0875]]);
const BELT = line(BELT_LINE);
const LIP = line([[-0.1465, 0.022], [-0.09, 0.01], [-0.03, -0.01], [0.05, -0.037], [0.078, -0.049], [0.1, -0.0575], [0.128, -0.0625], [0.15, -0.049], [0.172, -0.026]]);
const BROW = line([[-0.136, 0.056], [-0.05, 0.046], [0.03, 0.03], [0.058, 0.028], [0.066, 0.0325], [0.1, 0.0465], [0.137, 0.0625]]);
const EDGE = line([[-0.129, 0.082], [-0.06, 0.07], [0, 0.056], [0.05, 0.05], [0.075, 0.054], [0.11, 0.0645], [0.143, 0.0745]]);
const CROWN = line(CROWN_LINE);
const REAR = straight([[-0.049, 0.078], [-0.038, 0.066], [-0.025, 0.056], [-0.008, 0.05], [0.012, 0.048], [0.022, 0.051], [0.028, 0.058]]); // the rear edge of the opening: its depth at each height

// the roll at the neck
const NECK = (d) => -0.092 - 0.012 * cos(d);

const COLUMNS = [8, 15]; // over half the opening, and from there to the back
/** One ring round the shell; the opening's rear edge stays on one column. */
export function ring(height, split, { shellAt } = CROSS, [door, behind] = COLUMNS) {
  const half = Array.from({ length: door + behind + 1 }, (_, i) => (i <= door ? split * i / door : mix(split, PI, (i - door) / behind)));
  return [...half, ...half.slice(1, -1).reverse().map((d) => TAU - d)].map((d) => shellAt(d, height(d)));
}
const corner = (z, l) => { let d = 1; for (let k = 0; k < 30; k++) d = turn(z, l(d)); return d; }; // where a line passes a depth
const LOWER = corner(0.078, LIP), UPPER = corner(0.058, BROW), side = (t) => { const y = mix(LIP(LOWER), BROW(UPPER), t); return turn(REAR(y), y); };

function shell(g) {
  const [DOOR, BEHIND, TALL] = g.fine > 1 ? [14, 24, 10] : [...COLUMNS, 7], round = (height, split) => ring(height, split, CROSS, [DOOR, BEHIND]);
  // bands from line to line: a fold stays sharp where two of them meet
  const band = (a, b, n, sa, sb, look) => { const m = g.fine > 1 ? n * 2 : n; skin(g, Array.from({ length: m + 1 }, (_, i) => round((d) => mix(a(d), b(d), i / m), mix(sa, sb, i / m))), look); }, all = (m) => () => m;
  band(RIM, LOW, 3, LOWER, LOWER, all(DARK));
  band(LOW, BELT, 4, LOWER, LOWER, all(SHELL));
  band(BELT, LIP, 2, LOWER, LOWER, all(SHELL));
  const rows = Array.from({ length: TALL + 1 }, (_, i) => i / TALL), n = 2 * (DOOR + BEHIND);
  skin(g, rows.map((t) => round((d) => mix(LIP(d), BROW(d), t), side(t))), (i, j) => (j < DOOR || j >= n - DOOR ? null : SHELL));
  band(BROW, EDGE, 2, UPPER, UPPER, all(DARK));
  band(EDGE, CROWN, 4, UPPER, UPPER, all(SHELL));
  band(CROWN, () => 0.148, 8, UPPER, UPPER, all(SHELL));
  // inside: the lower opening
  const rim = round(RIM, LOWER);
  hole(g, [rim, rim.map(([x, y, z]) => [x * 0.93, y + 0.003, z * 0.94]), rim.map(([x, , z]) => { const d = atan2(x, z); return [0.086 * sin(d), NECK(d), 0.088 * cos(d) - 0.004]; })], [0, -1, 0]);
  g.casts(false).set(PADDING).tube(Array.from({ length: 25 }, (_, i) => { const d = i / 24 * TAU; return [0.088 * sin(d), NECK(d), 0.09 * cos(d) - 0.004]; }), 0.012, { n: 1, seg: g.fine > 1 ? 14 : 6, caps: false });
  // and the way in to the face
  const loop = [];
  for (let i = -DOOR; i < DOOR; i++) { const d = LOWER * i / DOOR; loop.push([d, LIP(d)]); }
  for (let i = 0; i < TALL; i++) loop.push([side(i / TALL), mix(LIP(side(i / TALL)), BROW(side(i / TALL)), i / TALL)]);
  for (let i = DOOR; i > -DOOR; i--) { const d = UPPER * i / DOOR; loop.push([d, BROW(d)]); }
  for (let i = TALL; i > 0; i--) loop.push([-side(i / TALL), mix(LIP(side(i / TALL)), BROW(side(i / TALL)), i / TALL)]);
  const edge = loop.map(onShell), low = (y) => sstep(-0.01, -0.045, y);
  const lip = edge.map(([p, q]) => add(p, mul(q, 0.003))), wall = edge.map(([p, q]) => add(p, add(mul(q, -0.012 - 0.012 * low(p[1])), [0, 0.001 * low(p[1]), -0.003])));
  hole(g, [lip, wall, wall.map(([x, y, z]) => [x * 0.93, y - 0.035 * low(y), z * 0.9 - 0.004]), wall.map(([x, y, z]) => [x * 0.6, y * 0.7 - 0.02 * low(y), z * 0.4]), wall.map(() => [0, 0, 0])], [0, 0, 1]);
  g.set(RUBBER).tube([...lip, lip[0]], 0.0035, { n: 1, seg: g.fine > 1 ? 10 : 5, caps: false });
}

/** The inside of an opening, from its edge inwards; the edge itself is rubber. way: where one looks in from. */
export function hole(g, rings, way) {
  const n = rings[0].length, turned = rings[0].reduce((sum, p, i) => add(sum, cross(p, rings[0][(i + 1) % n])), [0, 0, 0]);
  g.casts(false);
  for (let i = 1; i < rings.length; i++) g.shade(i > 1 ? 0.15 : 0.7).set(i > 1 ? HOLLOW : RUBBER).surf(n, 1, (u, v) => rings[i - 1 + v][Math.round(u * n) % n], { wrapU: true, flip: dot(turned, way) < 0 });
  g.shade(1);
}

const mix3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
/** A sheet between two lines of points, from v0 to v1 along them, with a thickness downwards. between: more lines, which it runs over in one smooth curve. */
export function sheet(g, a, b, v0, v1, n, top, under, between = []) {
  const m = between.length ? 3 * between.length + 3 : 1, at = (u, v, h) => { const t = mix(v0, v1, v), p = m > 1 ? curve([a, ...between, b].map((line) => curve(line, t)), u) : mix3(curve(a, t), curve(b, t), u); return [p[0] * (1 - h * 8), p[1] - h, p[2]]; }, T = 0.003;
  const face = (m, nu, nv, f, out) => { const e = 0.02, q = cross(sub(f(0.5 + e, 0.5), f(0.5 - e, 0.5)), sub(f(0.5, 0.5 + e), f(0.5, 0.5 - e))); g.set(m).surf(nu, nv, f, { flip: dot(q, out) < 0 }); };
  const mid = at(0.5, 0.5, T / 2), away = (p) => sub(p, mid);
  g.casts(true); face(top, m, n, (u, v) => at(u, v, 0), [mid[0] * 4, 1, 0]);
  g.casts(false); face(under, m, n, (u, v) => at(u, v, T), [-mid[0] * 4, -1, 0]);
  for (const u of [0, 1]) face(top, n, 1, (v, h) => at(u, v, h * T), away(at(u, 0.5, T / 2)));
  for (const v of [0, 1]) face(top, m, 1, (u, h) => at(u, v, h * T), away(at(0.5, v, T / 2)));
}

function peak(g) {
  const stand = (z, y, up) => { const [p, n] = onShell(seen(1, z, y)); return add(p, mul(n, up)); };
  for (const s of [-1, 1]) {
    // lines from the root to the tip: middle, ridge, valley, then the arm's upper edge, its fold and its lower edge
    const [middle, ridge, valley, upper, fold, lower] = [
      [[0, 0.1525, 0.035], [0, 0.1565, 0.09], [0, 0.159, 0.14], [0, 0.159, 0.19], [0, 0.157, 0.241]],
      [[0.027, 0.151, 0.035], [0.028, 0.1555, 0.09], [0.03, 0.158, 0.14], [0.033, 0.158, 0.19], [0.036, 0.1565, 0.24]],
      [[0.037, 0.144, 0.035], [0.04, 0.147, 0.09], [0.044, 0.15, 0.14], [0.048, 0.1525, 0.19], [0.051, 0.154, 0.238]],
      [stand(0.008, 0.1165, 0.005), [0.079, 0.127, 0.06], [0.084, 0.135, 0.11], [0.079, 0.1445, 0.17], [0.067, 0.1525, 0.233]],
      [stand(-0.012, 0.0955, 0.005), [0.109, 0.096, 0.05], [0.104, 0.113, 0.105], [0.092, 0.1295, 0.165], [0.074, 0.1495, 0.23]],
      [stand(0.011, 0.0625, 0.005), stand(0.05, 0.0555, 0.006), [0.11, 0.084, 0.095], [0.096, 0.112, 0.155], [0.077, 0.146, 0.226]],
    ].map((l) => l.map(([x, y, z]) => [s * x, y, z]));
    const far = g.fine > 1 ? 28 : 10;
    if (g.fine > 1) sheet(g, middle, valley, 0, 1, far, PEAK, DARK, [ridge]); // its edges are round
    else { sheet(g, middle, ridge, 0, 1, 10, PEAK, DARK); sheet(g, ridge, valley, 0, 1, 10, PEAK, DARK); }
    sheet(g, valley, upper, 0, 0.3, far * 0.3 | 0, PEAK, DARK); // between these two the air goes through
    sheet(g, valley, upper, 0.66, 1, far * 0.4 | 0, PEAK, DARK);
    sheet(g, upper, fold, 0, 1, far, PEAK, DARK);
    sheet(g, fold, lower, 0, 1, far, FIELD, DARK);
    const [p, n] = onShell(seen(s, 0.0435, 0.071));
    g.set(SCREW).in(mm(Tr(...add(p, mul(n, 0.009))), Ry(atan2(n[0], n[2]))), () => g.lathe([[0.0115, -0.006], [0.0115, 0.003], [0.009, 0.005], [0.004, 0.005], [0.003, 0.003], [0, 0.003]], g.fine > 1 ? 36 : 14)); // its screw
  }
}

/** What is laid on a shell: lay(material, outline, ...) and vent(outline, ...). */
export function tools(g, fine, { onShell }) {
  const lay = (m, rows, nu, nv, up, o) => { g.set(m); panel(g, onShell, rows, nu, nv, up, o); };
  /** A way in for the air: black, in a raised lip. rows: its outline on the shell. */
  const vent = (rows, nu, nv, up, on = onShell) => {
    g.shade(0.12).set(HOLLOW); panel(g, on, rows, nu, nv, up, { rim: false }); g.shade(1);
    if (!fine) return;
    const side = (k) => Array.from({ length: nv + 1 }, (_, i) => curve(rows.map((r) => r.at(k)), i / nv)), rim = [...side(0), ...side(-1).reverse()].map(on).map(([p, n]) => add(p, mul(n, up))); // through the corners of the black
    g.set(DARK).tube([...rim, rim[0]], 0.0016, { n: 1, seg: fine > 1 ? 9 : 5, caps: false });
  };
  return { lay, vent };
}
/** The neck: on the head's own bone, so that it stays in the helmet, and round at the lower end, so that it stays in the collar however the head nods. */
export const neck = (g, fine) => {
  const bare = shapeOf('top') !== 'suit';
  if (fine > 1 && bare) { // two cords at the back with a hollow between them, and short hair that ends in a soft line
    g.tint((c, x, y, z) => { const t = sstep(-0.085, -0.05, y + 0.006 * sin(x * 260) + 0.004 * sin(x * 610 + 1)) * sstep(0.02, -0.01, z) * 0.85; return (c >> 16) * (1 - t) + 20 * t << 16 | (c >> 8 & 255) * (1 - t) + 26 * t << 8 | (c & 255) * (1 - t) + 34 * t; });
    loft(g, 'y', dense([[-0.18, 0.02, 0.02, -0.05], [-0.165, 0.05, 0.045, -0.047], [-0.12, 0.061, 0.06, -0.038], [-0.07, 0.0585, 0.0585, -0.024], [-0.03, 0.058, 0.058, -0.012]], 2), 48, mat('skin', 'skin'), { lift: (y, a) => 0.005 * (near(a, BACK - 0.42, 0.26) + near(a, BACK + 0.42, 0.26)) - 0.002 * near(a, BACK, 0.2) });
    return g.tint();
  }
  return g.set(bare ? mat('skin', 'skin') : RUBBER).tube([[0, -0.18, -0.05], [0, -0.165, -0.047], [0, -0.12, -0.038], [0, -0.03, -0.012]], [0.02, 0.045, 0.061, 0.058], fine ? { n: 3, seg: fine > 1 ? 40 : 16 } : { n: 1, seg: 10 });
};

export function addCross(g, fine) {
  const { lay, vent } = tools(g, fine, CROSS);
  g.bone(BONE.head).casts(true);
  shell(g);
  peak(g);
  g.casts(false);
  // the wedge of the chin: a shield with a fold down its middle, and mesh behind three-cornered holes
  lay(mat('matt', 'chin'), [[[-0.3, -0.056], [0, -0.054], [0.3, -0.056]], [[-0.62, -0.0875], [0, -0.0875], [0.62, -0.0875]], [[-0.36, -0.13], [0, -0.132], [0.36, -0.13]]], 6, 6, 0.004);
  for (const s of [-1, 1]) {
    const cut = (rows, nu = 2, nv = 4) => vent(rows.map((r) => r.map(([z, y]) => seen(s, z, y))), nu, nv, 0.0019);
    vent([[[s * 0.14, -0.062], [s * 0.2, -0.063]], [[s * 0.16, -0.083], [s * 0.42, -0.083]]], 2, 3, 0.0046);
    vent([[[s * 0.16, -0.093], [s * 0.44, -0.093]], [[s * 0.18, -0.122], [s * 0.24, -0.121]]], 2, 3, 0.0046);
    cut([[[0.186, -0.056], [0.183, -0.0615]], [[0.158, -0.0665], [0.162, -0.0735]]]); // beside it
    cut([[[0.142, -0.09], [0.158, -0.09]], [[0.17, -0.113], [0.178, -0.113]]]);
    cut([[[0.128, 0.0715], [0.128, 0.0795]], [[0.1, 0.0635], [0.1, 0.0775]], [[0.074, 0.058], [0.078, 0.066]]], 2, 5); // over the eyes
    cut([[[-0.109, -0.008], [-0.104, -0.006]], [[-0.064, -0.079], [-0.06, -0.077]]], 1, 6); // and behind
    cut([[[-0.112, 0.064], [-0.108, 0.07]], [[-0.09, 0.08], [-0.09, 0.088]]], 1, 3);
    const [p, n] = onShell(seen(s, 0.013, -0.031));
    g.set(SCREW).in(mm(Tr(...p), Ry(atan2(n[0], n[2]))), () => g.lathe([[0.0065, -0.002], [0.0065, 0.001], [0.005, 0.0022], [0, 0.0022]], 12)); // rivet of the chin strap
  }
  // graphics: a grey field with a light edge down each side, and a spine over the top with vents beside it
  for (const s of [-1, 1]) {
    const field = [[[0.118, -0.0905], [0.13, -0.083]], [[0.05, -0.08], [0.05, -0.0665]], [[-0.02, -0.066], [-0.02, -0.0385]], [[-0.07, -0.056], [-0.07, -0.021]], [[-0.094, -0.036], [-0.1, -0.0135]], [[-0.128, -0.0085], [-0.13, -0.0055]]], thin = (rows, nv) => lay(DECAL, rows.map((q) => q.map(([z, y]) => seen(s, z, y))), 1, nv, 0.0022, { rim: false });
    lay(FIELD, field.map((q) => q.map(([z, y]) => seen(s, z, y))), 4, 14, 0.0014);
    thin(field.map(([, [z, y]]) => [[z, y + 0.0005], [z, y + 0.0022]]), 16);
    thin([[[-0.105, 0.052], [-0.105, 0.0537]], [[-0.05, 0.045], [-0.05, 0.0467]]], 4);
    thin([[[-0.05, 0.045], [-0.05, 0.0467]], [[-0.02, 0.079], [-0.0183, 0.079]]], 4);
    vent([[[s * 0.036, 0.012], [s * 0.05, 0.008]], [[s * 0.034, -0.012], [s * 0.054, -0.02]], [[s * 0.036, -0.045], [s * 0.042, -0.045]]], 2, 5, 0.0012, onTop);
  }
  g.set(FIELD); panel(g, onTop, [[0.027, 0.04], [0.026, 0], [0.022, -0.045], [0.016, -0.085], [0.012, -0.108]].map(([x, z]) => [[-x, z], [0, z], [x, z]]), 4, 12, 0.0036);
  // the face, under a black hood
  const face = [[-0.115, 0.03, 0.03], [-0.1, 0.05, 0.05], [-0.07, 0.066, 0.07], [-0.03, 0.074, 0.08], [0.02, 0.078, 0.082], [0.06, 0.07, 0.07]];
  skin(g, face.map(([y, w, d]) => Array.from({ length: 16 }, (_, i) => { const a = i / 16 * TAU; return [w * sin(a), y, 0.032 + d * cos(a) + 0.014 * exp(-(((y + 0.035) / 0.02) ** 2)) * max(0, cos(a)) ** 14]; })), () => PADDING);
  goggles(g, lay, fine);
  neck(g, fine);
}

/** Goggles worn over the helmet: a big smoked lens in a thick frame that fills the opening, arms that reach out of it, and a wide strap round the shell. */
export function goggles(g, lay, fine, { onShell, seen, turn } = CROSS) {
  const FRAME = mat('paint', 'goggles'), Y = 0.004, R = 0.0945, bow = (a, y, r) => [r * sin(a), y, 0.1435 - R + r * cos(a) - (y - Y) * 0.2];
  // outline of the lens as [angle, height], and the same grown by k
  const corners = [[0, 0.041], [0.45, 0.0405], [0.85, 0.036], [1.07, 0.024], [1.12, 0.004], [1.06, -0.02], [0.85, -0.037], [0.55, -0.044], [0.34, -0.04], [0.2, -0.026], [0.09, -0.0165], [0, -0.0145]], F = fine > 1 ? 7 : fine ? 3 : 1, half = Array.from({ length: 11 * F + 1 }, (_, i) => curve(corners, i / 11 / F));
  const out = [...half, ...half.slice(1, -1).reverse().map(([a, y]) => [-a, y])], n = out.length, grown = (k, r) => out.map(([a, y], i) => { const [b, c] = out[(i + n - 1) % n], [d, e] = out[(i + 1) % n], t = norm([(d - b) * R, e - c, 0]); return bow(a - t[1] * k / R, Y + y + t[0] * k, r); });
  const rings = (m, list) => skin(g, list.slice(1).flatMap((r, i) => [list[i], r]), (i) => (i % 2 ? null : m[i / 2])); // each ring twice: crisp edges, and all of it decides which side is out
  const top = half.slice(0, 4 * F + 1), low = half.slice(4 * F), at = (l, a) => { let i = 0; while (i < l.length - 2 && (l[i + 1][0] - a) * (l[l.length - 1][0] - l[0][0]) < 0) i++; const t = (a - l[i][0]) / (l[i + 1][0] - l[i][0] || 1); return mix(l[i][1], l[i + 1][1], min(max(t, 0), 1)); };
  g.set(LENS).surf(...(fine > 1 ? [80, 30] : fine ? [36, 14] : [20, 8]), (u, v) => { // bulges both ways, so that sky, horizon and ground all lie in it
    const a = mix(-1.115, 1.115, u), y0 = at(low, abs(a)), y1 = at(top, abs(a));
    return bow(a, Y + mix(y0, y1, v), R + 0.36 * (y1 - y0) * v * (1 - v) * (1 - (a / 1.115) ** 4));
  });
  // the frame, from the lens outwards and back to the face
  rings([DARK, DARK, FRAME, FRAME, PADDING, PADDING], [grown(-0.001, R - 0.001), grown(0, R + 0.003), grown(0.006, R + 0.004), grown(0.0105, R - 0.002), grown(0.0115, R - 0.013), grown(0.0145, R - 0.02), grown(0.01, R - 0.036)]); // last the foam
  const small = fit(LIVERY.name, 'MOTARD');
  for (const s of [-1, 1]) {
    const arm = [bow(s * 1.12, Y, R - 0.004), add(onShell(seen(s, 0.062, 0))[0], [s * 0.004, 0, 0]), add(onShell(seen(s, 0.045, 0))[0], [s * 0.005, 0, 0]), add(onShell(seen(s, 0.026, 0.001))[0], [s * 0.004, 0, 0])];
    g.set(DARK).sweep(arm, (t) => { const h = mix(0.03, 0.0235, t); return [[-0.004, -h], [0.003, -h], [0.0045, -h * 0.7], [0.0045, h * 0.7], [0.003, h], [-0.004, h]]; }, { n: fine > 1 ? 10 : 3, up: [0, 1, 0] });
    g.set(mat('satin', 'strapName')); letters(g, LIVERY.name, 0.022 * small, 0.0045 * small, (u, v) => { const [p, q] = onShell([seen(s, -0.058, 0.012)[0] + u / 0.135, 0.004 + v + s * u * 0.13]); return [add(p, mul(q, 0.0052)), q]; });
  }
  const from = turn(0.032, 0), web = (a, b) => Array.from({ length: 17 }, (_, i) => { const d = mix(from, TAU - from, i / 16), y = mix(0, 0.034, sstep(0.4, -1, cos(d))); return [[d, y + a], [d, y + b]]; });
  lay(mat('cloth', 'strap'), web(-0.0225, 0.0225), 2, 40, 0.004, { bevel: 0.0012 });
  for (const h of [-0.018, 0.018]) lay(RUBBER, web(h - 0.0012, h + 0.0012), 1, 36, 0.0056, { rim: false }); // rubber lines that keep it from slipping
}
