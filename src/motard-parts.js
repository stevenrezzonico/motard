// Small hardware that both halves of the Motard 450 use: screws, clamps, ties, welds and hose ends; and the dirt of a day's ride.
// g.fine, set in bike.js, says whether it is worth its triangles: 0 builds the plainest form, or nothing; above 1 stands for the photo profile, with round edges and what photo/bike-look.js needs to know.
import { TAU, add, sub, mul, len, norm, mm, Tr, Ry, xf, aim, clamp, curve, circle } from './builder.js';

const { sin, abs, min, max, PI, ceil, round, sqrt, hypot } = Math;

/** How a piece was made, where its surface does not tell: photo/bike-look.js draws it. made('carbon', mat(...)) */
export const FINISH = Object.fromEntries(['carbon', 'powder', 'moulded', 'hide', 'titanium', 'scuffed', 'pad', 'disc', 'grip'].map((name, i) => [name, i + 1]));
export const made = (finish, m) => Object.assign(m, { mark: FINISH[finish] });

const ROUND = 0.00022; // m a flat side may lie inside the circle it stands for
const sides = (r, seg) => (seg < 8 ? seg : max(seg, ceil(PI * sqrt(r / 2 / ROUND))));
/** With `fine` above 1 everything fn() builds has sides enough to be round, and its edges are rounded. */
export function refined(g, fn) {
  if (g.fine <= 1) return fn();
  const { lathe, tube } = g;
  g.soft = true;
  g.lathe = (pf, seg = 32, plain) => (plain || seg < 8 ? lathe(pf, seg) : lathe(eased(pf), sides(max(...pf.map(([r]) => r)), seg))); // plain: just as given
  g.tube = (pts, r, o = {}) => tube(pts, r, { ...o, seg: sides(typeof r === 'function' ? r(0.5) : r.length ? max(...r) : r, o.seg ?? 12) });
  fn();
  Object.assign(g, { lathe, tube, soft: false });
}
/** The profile of a turned shape without the outer corners a file would take off. */
const eased = (pf) => pf.flatMap((p, i) => {
  if (!i || i === pf.length - 1) return [p];
  const a = pf[i - 1], b = pf[i + 1], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = hypot(...u), lv = hypot(...v), c = min(0.0011, lu * 0.35, lv * 0.35);
  return c < 0.0002 || (u[0] * v[1] - u[1] * v[0]) < 0.6 * lu * lv ? [p] : [[p[0] - u[0] / lu * c, p[1] - u[1] / lu * c], [p[0] + v[0] / lv * c, p[1] + v[1] / lv * c]];
});

/** A six-sided head or nut of radius r from z0 to z1, its upper edge taken off: 28 triangles. */
export function hex(g, r, z0, z1) {
  const c = circle(0, 0, r, 6), b = r * 0.14, ps = [], ns = [], is = [];
  c.forEach((p, k) => {
    const q = c[(k + 1) % 6], n = [...mul(add([...p, 0], [...q, 0]), 0.5).slice(0, 2), 0], i = k * 6, lid = (x) => [x[0] * 0.86, x[1] * 0.86, z1];
    ps.push([...p, z0], [...q, z0], [...q, z1 - b], [...p, z1 - b], lid(q), lid(p)); ns.push(n, n, n, n, [0, 0, 1], [0, 0, 1]);
    is.push(i, i + 1, i + 2, i, i + 2, i + 3, i + 3, i + 2, i + 4, i + 3, i + 4, i + 5); if (k > 1) is.push(5, i - 1, i + 5);
  });
  g.emit(ps, ns, ps, is);
}
/** A screw head: 18 triangles, or 30 with a flange; when fine, 82 with a washer and a hex socket, or a six-sided one on a flange above 1. */
export const bolt = (g, p, d, r = 0.005, flange = false, h = r * 1.1) => g.in(aim(p, d), () => {
  if (g.fine > 1 && flange) { g.lathe([[r * 1.5, 0], [r * 1.45, r * 0.22], [r * 0.9, r * 0.34]], 12, true); return hex(g, r, r * 0.2, h * 1.15); }
  if (g.fine > 1) { g.lathe([[r, 0], [r, h * 0.84], [r * 0.86, h], [r * 0.58, h]], 12, true); return g.lathe([[r * 0.58, h], [r * 0.5, h * 0.4], [0, h * 0.4]], 6); }
  if (!g.fine) return g.lathe(flange ? [[r * 1.5, 0], [r, r * 0.4], [r, h], [0, h]] : [[r, 0], [r, h], [0, h]], 6);
  g.lathe([[r * 1.55, r * 0.1], [r, r * 0.26], [r, h * 0.8], [r * 0.82, h], [r * 0.52, h]], 8); g.lathe([[r * 0.52, h], [r * 0.52, h * 0.45], [0, h * 0.45]], 6);
});
/** A plain block: 12 triangles; 28 above `fine` 1, where it has edges to round. */
export const block = (g, w, h, d) => g.ext([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], d, g.fine > 1 && min(w, h, d) > 0.0035 ? min(0.0012, 0.2 * min(w, h, d)) : 0);
export const around = (n, fn) => { for (let i = 0; i < n; i++) fn(i / n * TAU, i); };
/** The outline across something as wide on both sides, from its one half [how far out, ...]. first: the side it begins on. */
export const bothWays = (half, first = 1) => [...half.map(([a, d]) => [first * a, d]), ...half.slice(0, -1).reverse().map(([a, d]) => [-first * a, d])];

/** A hose clamp with its worm screw, round a hose of radius r that runs along d: 114 triangles. */
export const hoseClamp = (g, p, d, r) => g.in(aim(p, d), () => {
  g.lathe([[r - 0.001, -0.0045], [r + 0.0012, -0.0045], [r + 0.0012, 0.0045], [r - 0.001, 0.0045]], 14);
  g.in(Tr(0, r + 0.003, 0), () => { block(g, 0.013, 0.006, 0.0085); g.in(mm(Tr(0.0065, 0, 0), Ry(PI / 2)), () => g.lathe([[0.0035, 0], [0.0035, 0.004], [0, 0.004]], 6)); });
});
/** A cable tie round something of radius r that runs along d: 60 triangles. */
export const tie = (g, p, d, r) => g.in(aim(p, d), () => {
  g.lathe([[r - 0.001, -0.0017], [r + 0.0009, -0.0017], [r + 0.0009, 0.0017], [r - 0.001, 0.0017]], 8);
  g.in(Tr(0, r + 0.0015, 0), () => block(g, 0.005, 0.0045, 0.0045));
});
/** Points round a joint of radius r in a pipe along d, for weld(). */
export const ring = (p, d, r) => { const m = aim(p, d), c = circle(0, 0, r, 12); return [...c, c[0]].map(([x, y]) => xf(m, [x, y, 0])); };
/** A weld along points: drops that overlap like fallen coins, 16 triangles each. */
export function weld(g, points, wire = 0.0026) {
  let run = 0; for (let i = 1; i < points.length; i++) run += len(sub(points[i], points[i - 1]));
  const n = 2 * round(run / 0.0065);
  g.tube(Array.from({ length: n + 1 }, (_, i) => curve(points, i / n)), (t) => wire * (0.72 + 0.28 * abs(sin(t * n * PI / 2))), { n: 1, seg: 4, caps: false });
}
/** The end of a brake hose: an eye on a hollow bolt along `axis`, and the crimped sleeve the hose leaves by, along `way`: 224 triangles. */
export function banjo(g, p, axis, way) {
  const a = norm(axis), w = norm(way);
  g.in(aim(p, a), () => g.lathe([[0.003, -0.0034], [0.0074, -0.0034], [0.0074, 0.0034], [0.003, 0.0034]], 10)); bolt(g, add(p, mul(a, 0.0034)), a, 0.0052);
  g.tube([add(p, mul(w, 0.005)), add(p, mul(w, 0.024))], 0.0046, { seg: 8 });
}

// ---- dirt ---- for g.dirt(colour, share). Places are in bike space, where the ground lies at y -0.65.
export const DUST = 0x857d70, LUBE = 0x5a4e40, BRAKE = 0x5b4e45, BARE = 0x9b9c9d; // road dust, what the chain throws off and the dust that sticks in it, brake dust, metal or plastic rubbed raw
const patches = (x, y, z) => 0.5 + 0.25 * (sin(x * 47 + y * 31) + sin(z * 43 - y * 59 + 2));
/** A random share for every place, always the same one. */
export const speck = (x, y, z) => { const s = sin(x * 1271 + y * 3117 + z * 747) * 43758.5; return s - Math.floor(s); };
/** Dust, thicker the lower a place is and the flatter it lies; `top` is where it ends. */
export const dusty = (most, top = -0.05) => (x, y, z, up) => most * clamp((top - y) / 0.4, 0, 1) * (0.65 + 0.35 * max(up, 0)) * (0.4 + 0.6 * patches(x, y, z));
/** Drops and smears on the side of a wheel or an arm: side 1 for the rider's left, -1 for the right. */
export const spatter = (most, side) => (x, y, z) => most * clamp(x * side * 30 + 0.4, 0, 1) * speck(x, y, z) ** 2;
