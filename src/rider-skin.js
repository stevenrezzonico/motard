// What every part of the rider is made with: skins over rings of points, seams, and the materials more than one part uses.
import { add, sub, mul, dot, cross, norm, len, curve, mix, sstep, TAU } from './builder.js';
import { LIVERY, strokes } from './livery.js';
import { mat } from './look.js';

const { sin, cos, PI, min, max, abs, sign, sqrt, exp, floor, hypot } = Math;

export const LEATHER = mat('leather', LIVERY.suit), PANEL = mat('leather', LIVERY.panel), STRETCH = mat('cloth', LIVERY.stretch), ARMOUR = mat('paint', LIVERY.armour), PIPING = mat('cloth', LIVERY.piping);
export const NUMBER = mat('cloth', LIVERY.light), RUBBER = mat('rubber', 0x101113), BUCKLE = mat('bright', 0x6c7074);

/** A closed skin over rings of points, smooth all over and coloured quad by quad: look(i, j) is the material between rings i and i + 1, or null for a hole. A ring may shrink to a point.
 *  share(i): how much of the second bone ring i follows. */
export function skin(g, rings, look, share) {
  const n = rings[0].length, ps = rings.flat(), ns = ps.map(() => [0, 0, 0]), faces = new Map(), centre = mul(ps.reduce(add), 1 / ps.length);
  const shut = rings.map((r) => len(sub(r[0], r[n >> 1])) < 1e-6), id = (i, j) => i * n + (shut[i] ? 0 : j % n);
  let volume = 0;
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) {
    const m = look(i, j); if (!m) continue;
    const a = id(i, j), b = id(i, j + 1), c = id(i + 1, j), d = id(i + 1, j + 1);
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

/** A plain block: 12 triangles. */
export const block = (g, w, h, d) => g.ext([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], d);
export const power = (v, e) => sign(v) * abs(v) ** e;
/** One point of a section [position, half width, half depth, depth centre = 0, width centre = 0] at angle a, where 0 is +X and PI / 2 the front (or the top); lifted: metres further out. */
export function around([s, w, h, c = 0, cx = 0], a, e, arch, lifted) {
  const x = w * power(cos(a), e), o = h * power(sin(a), e) - arch * x * x, k = lifted ? 1 + lifted / max(hypot(x, o), 1e-3) : 1;
  return [cx + x * k, s, c + o * k];
}
/** Rings along an axis. look: a material, or (position, angle) => material. e below 1 squares the corners, arch bends the width down at its ends.
 *  n: rings in all, on a smooth curve through the sections; without it the sections are the rings. lift(position, angle): folds, seams and muscles, in metres. */
export function loft(g, axis, sections, seg, look, { e = 1, arch = 0, share, n = 0, lift } = {}) {
  const list = n ? Array.from({ length: n + 1 }, (_, i) => curve(sections, i / n)) : sections;
  const rings = list.map((s) => Array.from({ length: seg }, (_, j) => {
    const a = (j + 0.5) / seg * TAU, [x, y, z] = around(s, a, e, arch, lift && s[1] > 0.004 ? lift(s[0], a) : 0);
    return axis === 'y' ? [x, y, z] : [x, z, y];
  }));
  skin(g, rings, typeof look === 'function' ? (i, j) => look((list[i][0] + list[i + 1][0]) / 2, (j + 1) / seg * TAU) : () => look, share && ((i) => share(list[i][0])));
}
/** A piped seam along a loft at one angle, from ring `i0` to `i1` of its smooth curve cut in `n`. */
export function seam(g, sections, n, a, i0, i1, { e = 1, share, lift } = {}) {
  const list = Array.from({ length: i1 - i0 + 1 }, (_, i) => curve(sections, (i0 + i) / n));
  g.set(PIPING).tube(list.map((s) => around(s, a, e, 0, (lift ? lift(s[0], a) : 0) + 0.0004)), 0.0021, { n: 1, seg: 4, caps: false, wt: share && ((t) => share(list[Math.round(t * (list.length - 1))][0])) });
}
/** 1 at the middle, fading out over `w`. For angles too: the shorter way round. */
export const hump = (x, at, w) => exp(-(((x - at) / w) ** 2));
export const near = (a, at, w) => { const d = abs(a - at) % TAU; return exp(-((min(d, TAU - d) / w) ** 2)); };
/** 1 between two edges, with soft shoulders `s` wide. */
export const zone = (x, from, to, s) => sstep(from - s, from + s, x) * (1 - sstep(to - s, to + s, x));
export const FRONT = PI / 2, BACK = PI * 1.5;

const unit = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = sqrt(x * x + y * y); return [x / l, y / l]; };
/** Text as flat strokes, in the material that is set. at(u, v): the point and the normal for u metres right of the text's middle and v above its baseline, as it is read. */
export function letters(g, text, height, weight, at) {
  const size = height - weight, gap = weight * 1.7 / size, glyphs = [...text].map(strokes), wide = glyphs.map((lines) => max(...lines.flat().map((p) => p[0])));
  const total = wide.reduce((sum, w) => sum + w + gap, -gap);
  let left = 0;
  glyphs.forEach((lines, k) => {
    for (const line of lines) {
      const p = line.map(([x, y]) => [x + left, y]), half = weight / size / 2, edge = [];
      p.forEach((q, i) => { // mitred corners
        const u = i ? unit(p[i - 1], q) : unit(q, p[1]), v = i < p.length - 1 ? unit(q, p[i + 1]) : u, m = [-(u[1] + v[1]), u[0] + v[0]], l = half / max(0.5, (m[0] * -u[1] + m[1] * u[0]) || 1);
        edge.push([[q[0] + m[0] * l, q[1] + m[1] * l], [q[0] - m[0] * l, q[1] - m[1] * l]]);
      });
      for (let i = 1; i < edge.length; i++) for (let s = 0, n = height > 0.08 ? 3 : 1; s < n; s++) { // cut across, to follow a curve
        const on = (t, side) => { const [x, y] = edge[i - 1][side].map((v, c) => v + (edge[i][side][c] - v) * t); return at((x - total / 2 + 0.12 * y) * size, y * size); };
        const q = [on(s / n, 0), on(s / n, 1), on((s + 1) / n, 1), on((s + 1) / n, 0)];
        g.emit(q.map((o) => o[0]), q.map((o) => norm(o[1])), q.map(() => [0, 0]), [0, 1, 2, 0, 2, 3]);
      }
    }
    left += wide[k] + gap;
  });
}

/** A table of sections as a function of its first column. */
export function profile(table) {
  const list = Array.from({ length: 401 }, (_, i) => curve(table, i / 400));
  return (y) => {
    let lo = 0, hi = 400;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (list[m][0] <= y) lo = m; else hi = m; }
    const a = list[lo], b = list[hi], t = min(max((y - a[0]) / (b[0] - a[0]), 0), 1);
    return a.map((v, i) => mix(v, b[i], t));
  };
}
/** A piece laid on a surface, with a crisp edge that goes down into it. rows: its outline in the surface's own coordinates, straight between the points of a row and smooth from row to row.
 *  on(p): the point and the normal there. up: how far it stands out; more(u, v): and further. edge: another material for the rim. share(p): how much of the second bone it follows. */
export function panel(g, on, rows, nu, nv, up, { more = () => 0, bevel = 0.003, share, rim = true, edge } = {}) {
  const row = (r, u) => { const x = u * (r.length - 1), i = min(floor(x), r.length - 2); return r[i].map((v, k) => mix(v, r[i + 1][k], x - i)); };
  const spot = (u, v) => curve(rows.map((r) => row(r, u)), v), at = (u, v, h) => { const [p, n] = on(spot(u, v)); return add(p, mul(n, h)); };
  const wide = sub(at(1, 0.5, 0), at(0, 0.5, 0)), long = sub(at(0.5, 1, 0), at(0.5, 0, 0)), du = rim ? min(bevel / len(wide), 0.3) : 0, dv = rim ? min(bevel / len(long), 0.3) : 0;
  const top = (u, v) => [mix(du, 1 - du, u), mix(dv, 1 - dv, v)], flip = dot(cross(sub(at(0.55, 0.5, 0), at(0.45, 0.5, 0)), sub(at(0.5, 0.55, 0), at(0.5, 0.45, 0))), on(spot(0.5, 0.5))[1]) < 0;
  g.surf(nu, nv, (u, v) => at(...top(u, v), up + more(u, v)), { flip, wt: share && ((u, v) => share(spot(...top(u, v)))) });
  if (!rim) return;
  if (edge) g.set(edge);
  const loop = [];
  for (let i = 0; i < nu; i++) loop.push([i / nu, 0]); for (let j = 0; j < nv; j++) loop.push([1, j / nv]);
  for (let i = nu; i > 0; i--) loop.push([i / nu, 1]); for (let j = nv; j > 0; j--) loop.push([0, j / nv]);
  const n = loop.length, round = (s) => loop[Math.round(s * n) % n];
  g.surf(n, 1, (s, q) => { const [u, v] = round(s); return q ? at(u, v, -0.0015) : at(...top(u, v), up + more(u, v)); }, { wrapU: true, flip: !flip, wt: share && ((s) => share(spot(...round(s)))) });
}
