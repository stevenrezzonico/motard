// What every part of the rider is made with: skins over rings of points, panels and seams.
import { add, sub, mul, dot, cross, norm, len, curve, mix, mm, sstep, steps, Ry, Tr, TAU } from './builder.js';
import { strokes, widths } from './livery.js';
import { SURFACE, mat } from './look.js';

const { sin, cos, PI, min, max, abs, ceil, sign, sqrt, exp, floor, round, hypot } = Math;

export const RUBBER = mat('rubber', 0x101113);
/** What the jacket and the trousers of the suit are sewn from. */
const leathers = (name, main) => ({ LEATHER: mat('leather', main), PANEL: mat('leather', name + 'Panels'), STRETCH: mat('cloth', name + 'Stretch'), PIPING: mat('cloth', name + 'Seams'), THREAD: mat('matt', 0x44474c, name + 'Seams') });
export const JACKET = leathers('jacket', 'jacket'), TROUSERS = leathers('trouser', 'trousers');

/** A closed skin over rings of points, smooth all over and coloured quad by quad: look(i, j) is the material between rings i and i + 1, or null for a hole. A ring may shrink to a point.
 *  share(i, j): how much of the second bone point j of ring i follows. open(i, j): how much of the sky point j of ring i sees.
 *  deep(i, j): how far folds push the skin in there; a quad is then split along the fold that crosses it, or a slanted one would look like a saw. */
export function skin(g, rings, look, share, open, deep) {
  const n = rings[0].length, ps = rings.flat(), ns = new Float64Array(ps.length * 3), faces = new Map(), centre = [0, 0, 0];
  for (const p of ps) for (let c = 0; c < 3; c++) centre[c] += p[c] / ps.length;
  const shut = rings.map((r) => len(sub(r[0], r[n >> 1])) < 1e-6), id = (i, j) => i * n + (shut[i] ? 0 : j % n);
  let volume = 0;
  const corner = (a, b, c, is) => { // one triangle, in plain numbers: this runs for every one of them at the start
    const [px, py, pz] = ps[a], q = ps[b], r = ps[c], ux = q[0] - px, uy = q[1] - py, uz = q[2] - pz, vx = r[0] - px, vy = r[1] - py, vz = r[2] - pz;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    volume += x * (px - centre[0]) + y * (py - centre[1]) + z * (pz - centre[2]);
    for (let k = a, i = 0; i < 3; k = ++i < 2 ? b : c) { ns[k * 3] += x; ns[k * 3 + 1] += y; ns[k * 3 + 2] += z; }
    is.push(a, b, c);
  };
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) {
    const m = look(i, j); if (!m) continue;
    const a = id(i, j), b = id(i, j + 1), c = id(i + 1, j), d = id(i + 1, j + 1);
    if (!faces.has(m)) faces.set(m, []);
    const is = faces.get(m);
    if (deep && a !== b && c !== d && abs(deep(i, j) - deep(i + 1, j + 1)) > abs(deep(i, j + 1) - deep(i + 1, j))) { corner(a, b, c, is); corner(b, d, c, is); continue; }
    if (a !== b) corner(a, b, d, is);
    if (d !== c) corner(a, d, c, is);
  }
  const out = sign(volume);
  for (const [m, is] of faces) { // each colour takes only the points it uses
    const used = [], at = new Int32Array(ps.length).fill(-1); for (const k of is) if (at[k] < 0) at[k] = used.push(k) - 1;
    if (out < 0) for (let i = 0; i < is.length; i += 3) [is[i], is[i + 1]] = [is[i + 1], is[i]];
    let next = 0; if (open) g.shade(() => { const k = used[next++]; return open(k / n | 0, k % n); }); // emit() asks once for each point, in their order
    g.set(m).emit(used.map((k) => ps[k]), used.map((k) => mul(norm([ns[k * 3], ns[k * 3 + 1], ns[k * 3 + 2]]), out)), used.map(() => [0, 0]), is.map((k) => at[k]), share && used.map((k) => share(k / n | 0, k % n)));
  }
  if (open) g.shade(1);
}

export const power = (v, e) => sign(v) * abs(v) ** e;
/** One point of a section [position, half width, half depth, depth centre = 0, width centre = 0] at angle a, where 0 is +X and PI / 2 the front (or the top); lifted: metres further out. */
export const around = (section, a, e, arch, lifted) => at(section, power(cos(a), e), power(sin(a), e), arch, lifted);
function at([s, w, h, c = 0, cx = 0], across, out, arch, lifted) {
  const x = w * across, o = h * out - arch * x * x, k = lifted ? 1 + lifted / max(hypot(x, o), 1e-3) : 1;
  return [cx + x * k, s, c + o * k];
}
/** Rings along an axis. look: a material, or (position, angle) => material. e below 1 squares the corners, arch bends the width down at its ends.
 *  lift(position, angle): folds, seams and muscles, in metres. open(position, angle): how much of the sky is seen there. */
export function loft(g, axis, list, seg, look, { e = 1, arch = 0, share, lift, open } = {}) {
  const way = Array.from({ length: seg }, (_, j) => { const a = (j + 0.5) / seg * TAU; return [a, power(cos(a), e), power(sin(a), e)]; }), rings = list.map((s) => way.map(([a, c, d]) => {
    const [x, y, z] = at(s, c, d, arch, lift && s[1] > 0.004 ? lift(s[0], a) : 0);
    return axis === 'y' ? [x, y, z] : [x, z, y];
  }));
  skin(g, rings, typeof look === 'function' ? (i, j) => look((list[i][0] + list[i + 1][0]) / 2, (j + 1) / seg * TAU) : () => look, share && ((i) => share(list[i][0])), open && ((i, j) => open(list[i][0], (j + 0.5) / seg * TAU)));
}
/** A piped seam along the rings of a loft at one angle, with a row of stitches on either side where there is a `thread`. */
export function seam(g, rings, a, piping, thread, { e = 1, share, lift = () => 0 } = {}) {
  const at = (s, a, h) => around(s, a, e, 0, lift(s[0], a) + h), piece = (t) => rings[round(t * (rings.length - 1))][0];
  g.set(piping).tube(rings.map((s) => at(s, a, 0.0004)), 0.0021, { n: 1, seg: g.fine > 1 ? 7 : 4, caps: false, wt: share && ((t) => share(piece(t))) });
  if (!thread) return;
  const ps = [], ns = [], ws = [], is = [];
  for (let i = 1; i < rings.length; i++) for (const side of [-1, 1]) {
    const [p, q] = [rings[i - 1], rings[i]].map((s) => at(s, a + side * 0.0055 / s[1], 0.0006)), n = round((rings[i][0] - rings[i - 1][0]) / 0.0055), out = norm([p[0], 0, p[2]]), wide = mul([-out[2], 0, out[0]], 0.0005);
    for (let k = 0; k < n; k++) for (const [t, w] of [[0.15, -1], [0.15, 1], [0.8, 1], [0.8, -1]]) {
      if (t === 0.15 && w < 0) is.push(...[0, 1, 2, 0, 2, 3].map((v) => v + ps.length));
      const u = (k + t) / n; ps.push(add(p.map((v, c) => mix(v, q[c], u)), mul(wide, w))); ns.push(out); ws.push(share ? share(mix(rings[i - 1][0], rings[i][0], u)) : 0);
    }
  }
  g.set(thread).emit(ps, ns, ps.map(() => [0, 0]), is, ws);
}
/** 1 at the middle, fading out over `w`. For angles too: the shorter way round. */
export const hump = (x, at, w) => exp(-(((x - at) / w) ** 2));
export const near = (a, at, w) => { const d = abs(a - at) % TAU; return exp(-((min(d, TAU - d) / w) ** 2)); };
/** 1 between two edges, with soft shoulders `s` wide. */
export const zone = (x, from, to, s) => sstep(from - s, from + s, x) * (1 - sstep(to - s, to + s, x));
export const FRONT = PI / 2, BACK = PI * 1.5;
/** The trunk is a square with round corners, and bends between hips and chest: how much a height above the hips goes with the chest. */
export const SQUARE = 0.84, waist = (y) => sstep(0.08, 0.24, y);
/** Angle a seen from b, -PI..PI. */
export const turn = (a, b) => a - b - round((a - b) / TAU) * TAU;
/** Folds in the leather, each [position, angle, depth, half its width, how far round it reaches, slant]: a sharp valley between two low rolls. `broad`: how many times as wide, to lie softly. */
export const folds = (list, broad = 1) => {
  const all = list.map(([at, mid, depth, w, reach, slant]) => { const wide = w * broad; return { at, mid, depth, wide, reach, slant, far: 2.5 * wide + 2 * reach * abs(slant) }; });
  return (y, a) => {
    let sum = 0;
    for (const f of all) {
      const x = y - f.at; if (x > f.far || x < -f.far) continue;
      const d = turn(a, f.mid); if (abs(d) > 2 * f.reach) continue;
      const u = (x - f.slant * d) / f.wide, w = d / f.reach, q = u * u;
      if (q < 6) sum -= f.depth * (1 - 0.8 * q) * exp(-0.8 * q - w * w);
    }
    return sum;
  };
};
/** What a deep fold sees of the sky, from how far the leather is pushed in. */
export const inFold = (depth) => 1 - 0.65 * sstep(0, 0.007, -depth);
/** Road dust on what is built: k(x, y, z) is how much of it lies there, 0 to 1. */
export const dust = (g, k) => g.tint((c, x, y, z) => {
  const t = k(x, y, z) * (0.7 + 0.3 * sin(x * 150 + y * 90) * sin(z * 130 - y * 70)), part = (v, to) => v + (to - v) * t | 0;
  return part(c & 255, 132) | part(c >> 8 & 255, 120) << 8 | part(c >> 16, 103) << 16;
});

const unit = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = sqrt(x * x + y * y); return [x / l, y / l]; };
/** Text as flat strokes, in the material that is set, cut into pieces no longer than `piece` to follow what they lie on. at(u, v): the point and the normal for u metres right of the text's middle and v above its baseline, as it is read. */
export function letters(g, text, height, weight, at, piece = 0.04) {
  const size = height - weight, gap = weight * 1.7 / size, glyphs = [...text].map(strokes), wide = widths(text);
  const total = wide.reduce((sum, w) => sum + w + gap, -gap);
  let left = 0;
  glyphs.forEach((lines, k) => {
    for (const line of lines) if (line.length > 1) {
      const p = line.map(([x, y]) => [x + left, y]), half = weight / size / 2, edge = [];
      p.forEach((q, i) => { // mitred corners
        const u = i ? unit(p[i - 1], q) : unit(q, p[1]), v = i < p.length - 1 ? unit(q, p[i + 1]) : u, m = [-(u[1] + v[1]), u[0] + v[0]], l = half / max(0.5, (m[0] * -u[1] + m[1] * u[0]) || 1);
        edge.push([[q[0] + m[0] * l, q[1] + m[1] * l], [q[0] - m[0] * l, q[1] - m[1] * l]]);
      });
      for (let i = 1; i < edge.length; i++) for (let s = 0, n = Math.ceil(hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) * size / piece); s < n; s++) {
        const on = (t, side) => { const [a, b] = [i - 1, i].map((k) => edge[k][0].map((v, c) => mix(v, edge[k][1][c], side))), [x, y] = a.map((v, c) => mix(v, b[c], t)); return at((x - total / 2 + 0.12 * y) * size, y * size); };
        const q = (weight > piece ? (piece < 0.01 ? steps(0, 1, ceil(weight / piece)) : [0, 0.5, 1]) : [0, 1]).flatMap((side) => [on(s / n, side), on((s + 1) / n, side)]);
        g.emit(q.map((o) => o[0]), q.map((o) => norm(o[1])), q.map(() => [0, 0]), q.slice(3).flatMap((_, i) => (i % 2 ? [] : [0, 2, 3, 0, 3, 1].map((c) => c + i))));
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
    const a = list[lo], b = list[hi], t = min(max((y - a[0]) / (b[0] - a[0]), 0), 1), o = [];
    for (let i = 0; i < a.length; i++) o.push(mix(a[i], b[i], t));
    return o;
  };
}
/** A piece laid on a surface, with a crisp edge that goes down into it. rows: its outline in the surface's own coordinates, straight between the points of a row and smooth from row to row.
 *  on(p): the point and the normal there. up: how far it stands out; more(u, v): and further. edge: another material for the rim. share(p): how much of the second bone it follows. open(p): how much of the sky it sees. */
export function panel(g, on, rows, nu, nv, up, { more = () => 0, bevel = 0.003, share, open, rim = true, edge, sewn } = {}) {
  if (g.fine > 1 && rim) return patch(g, on, rows, up, { more, share, open, edge, ...sewn });
  const row = (r, u) => { const x = u * (r.length - 1), i = min(floor(x), r.length - 2); return r[i].map((v, k) => mix(v, r[i + 1][k], x - i)); };
  const spot = (u, v) => curve(rows.map((r) => row(r, u)), v), at = (u, v, h) => { const [p, n] = on(spot(u, v)); return add(p, mul(n, h)); };
  const wide = sub(at(1, 0.5, 0), at(0, 0.5, 0)), long = sub(at(0.5, 1, 0), at(0.5, 0, 0)), du = rim ? min(bevel / len(wide), 0.3) : 0, dv = rim ? min(bevel / len(long), 0.3) : 0;
  const top = (u, v) => [mix(du, 1 - du, u), mix(dv, 1 - dv, v)], flip = dot(cross(sub(at(0.55, 0.5, 0), at(0.45, 0.5, 0)), sub(at(0.5, 0.55, 0), at(0.5, 0.45, 0))), on(spot(0.5, 0.5))[1]) < 0;
  const spots = [], points = []; let next = 0, dim = 0; // surf() asks for every point first, then once for the share and the shade of each, in the same order
  if (open) g.shade(() => open(spots[dim++]));
  g.surf(nu, nv, (u, v) => { const s = spot(...top(u, v)), [p, n] = on(s); spots.push(s); points.push(add(p, mul(n, up + more(u, v)))); return points.at(-1); }, { flip, wt: share && (() => share(spots[next++])) });
  if (open) g.shade(1);
  if (!rim) return;
  if (edge) g.set(edge);
  const loop = []; // the cells' corners along the edge, all the way round
  for (let i = 0; i < nu; i++) loop.push([i, 0]); for (let j = 0; j < nv; j++) loop.push([nu, j]);
  for (let i = nu; i > 0; i--) loop.push([i, nv]); for (let j = nv; j > 0; j--) loop.push([0, j]);
  const n = loop.length, round = (s) => loop[Math.round(s * n) % n];
  g.surf(n, 1, (s, q) => { const [i, j] = round(s); return q ? at(i / nu, j / nv, -0.0015) : points[i * (nv + 1) + j]; }, { wrapU: true, flip: !flip, wt: share && ((s) => { const [i, j] = round(s); return share(spot(i / nu, j / nv)); }) });
}

const SOFT = ['leather', 'worn', 'cloth', 'cotton', 'denim'].map((name) => SURFACE[name]);
const CELL = 0.009, ROUND = 0.01, TALL = 64; // m from one point to the next; m of its border, which is also how round its corners are; steps of its outline
// A border from the inside out: [share of ROUND from the edge, share of the height]. What is sewn swells behind its stitches and rolls under; what is moulded has an edge.
const SEWN = [[1, 1], [0.55, 1], [0.34, 1.04], [0.16, 0.92], [0.05, 0.5], [0, -0.4]], MOULDED = [[1, 1], [0.34, 1], [0.18, 0.96], [0.07, 0.84], [0, 0.6], [0, -0.4]];
/** What `panel` is with `fine` above 1: a close net that follows every fold, with round corners and a border of even width. Its UVs tell riderLook() of photo/rider-look.js where it is sewn: see there.
 *  point: of a quick `on`, the point alone. hard: moulded, without a seam. ribs: so many from its first row to its last, or `across`, from side to side. holes: perforated. */
export function patch(g, on, rows, up, { more = () => 0, share, open, edge, hard, ribs = 0, across, holes, cell = CELL } = {}) {
  const point = on.point ?? ((p) => on(p)[0]), K = rows[0].length - 1, lines = steps(0, 1, TALL).map((v) => rows[0].map((_, k) => curve(rows.map((r) => r[k]), v)));
  const spot = (u, v) => {
    const y = min(max(v, 0), 1) * TALL, j = min(floor(y), TALL - 1), x = min(max(u, 0), 1) * K, i = min(floor(x), K - 1), t = x - i, w = y - j, [p, q] = [lines[j][i], lines[j][i + 1]], [r, s] = [lines[j + 1][i], lines[j + 1][i + 1]];
    return [mix(mix(p[0], q[0], t), mix(r[0], s[0], t), w), mix(mix(p[1], q[1], t), mix(r[1], s[1], t), w)];
  };
  const net = steps(0, 1, 4).map((u) => steps(0, 1, 4).map((v) => point(spot(u, v)))), far = (a, b) => len(sub(a, b)), W = [0, 1, 2, 3, 4].map((j) => net.slice(1).reduce((sum, c, i) => sum + far(c[j], net[i][j]), 0)), L = net.map((c) => c.slice(1).reduce((sum, p, j) => sum + far(p, c[j]), 0));
  const size = (list, t) => { const x = min(max(t, 0), 1) * 4, i = min(floor(x), 3); return mix(list[i], list[i + 1], x - i); }, D = min(ROUND, 0.3 * min(...W), 0.3 * min(...L)), nu = max(1, round((max(...W) - 2 * D) / cell)), nv = max(1, round((max(...L) - 2 * D) / cell));
  const spots = [], tall = [], is = [], uvs = [], id = (i, j) => i * (nv + 1) + j;
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const e = D / size(L, i / nu), v = mix(e, 1 - e, j / nv), d = D / size(W, v), u = mix(d, 1 - d, i / nu);
    spots.push(spot(u, v)); tall.push(up + more(u, v, spots.at(-1))); uvs.push(ribs ? [0.13, (across ? u : v) * ribs / 128] : holes ? [0.251 + u * size(W, v) / 8.5, v * size(L, u) / 2.56] : [0, 0]);
    spots.at(-1).push(u, v);
  }
  const loop = [], side = (n, at, x, y) => { for (let k = 0; k <= n; k++) loop.push([at(k), x, y]); for (const t of [0.3, 0.8, 1.27]) loop.push([at(n), x * cos(t) - y * sin(t), x * sin(t) + y * cos(t)]); };
  side(nu, (k) => id(k, 0), 0, -1); side(nv, (k) => id(nu, k), 1, 0); side(nu, (k) => id(nu - k, nv), 0, 1); side(nv, (k) => id(0, nv - k), -1, 0);
  const inner = spots.length, N = loop.length, profile = hard ? MOULDED : SEWN, at = (r, n) => (r ? inner + (r - 1) * N + n % N : loop[n % N][0]);
  for (const [d, h] of profile.slice(1)) for (const [from, x, y] of loop) {
    const [, , u, v] = spots[from], e = D * (1 - d), p = spot(u + x * e / size(W, v), v + y * e / size(L, u));
    spots.push(p); tall.push(h < 0 ? -0.002 : h * tall[from]);
  }
  const base = spots.map(point), total = base.length, face = (a, b, c) => is.push(a, b, c);
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = id(i, j), b = id(i + 1, j); face(a, b, b + 1); face(a, b + 1, a + 1); }
  for (let r = 1; r < profile.length; r++) { for (let n = 0; n < N; n++) { const a = at(r - 1, n), b = at(r - 1, n + 1), c = at(r, n), d = at(r, n + 1); face(a, c, d); face(a, d, b); } }
  const normals = (ps) => {
    const ns = new Float64Array(total * 3);
    for (let k = 0; k < is.length; k += 3) {
      const [px, py, pz] = ps[is[k]], q = ps[is[k + 1]], r = ps[is[k + 2]], ux = q[0] - px, uy = q[1] - py, uz = q[2] - pz, vx = r[0] - px, vy = r[1] - py, vz = r[2] - pz, x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      for (let m = k; m < k + 3; m++) { const o = is[m] * 3; ns[o] += x; ns[o + 1] += y; ns[o + 2] += z; }
    }
    return ps.map((_, i) => norm([ns[i * 3], ns[i * 3 + 1], ns[i * 3 + 2]]));
  };
  const under = normals(base), mid = id(nu >> 1, nv >> 1), out = dot(under[mid], on(spots[mid])[1]) < 0 ? -1 : 1, ps = base.map((p, i) => add(p, mul(under[i], out * tall[i]))), ns = normals(ps);
  const send = (ids, uv, faces) => {
    let k = 0; if (open) g.shade(() => open(spots[ids[k++]]));
    g.emit(ids.map((i) => ps[i]), ids.map((i) => mul(ns[i], out)), uv, faces, share && ids.map((i) => share(spots[i])));
  };
  g.uvs(!hard || ribs > 0); send(Array.from({ length: inner }, (_, i) => i), uvs, is.slice(0, nu * nv * 6));
  const along = [0]; for (let n = 1; n <= N; n++) along.push(along[n - 1] + far(ps[at(3, n)], ps[at(3, n - 1)]));
  for (let r = 1; r < profile.length; r++) { // ring by ring: each has its own colour, and its own UVs where it meets the inside
    if (edge && profile[r - 1][0] <= 0.16) g.set(edge).uvs(!hard);
    const ring = along.map((_, n) => n), of = (q) => ring.map((n) => { const d = profile[q][0] * D; return hard ? [0, 0] : [(d + 0.0002) / 0.4, along[n] / 2.56]; }), strip = [];
    for (const n of ring.slice(1)) strip.push(n - 1, N + n, N + 1 + n, n - 1, N + 1 + n, n);
    send([r - 1, r].flatMap((q) => ring.map((n) => at(q, n))), [...of(r - 1), ...of(r)], strip);
  }
  g.uvs(false);
  if (open) g.shade(1);
}

// ---- arms and legs ----
export const THIGH = 0.43, SHIN = 0.43, UPPER_ARM = 0.29, FOREARM = 0.25;
/** Sections at chosen positions between the two ends: rings where something happens, none where the leather is flat; with `fine` never more than 13 mm apart. */
export const cut = (list, ys, fine) => {
  const close = fine ? ys.flatMap((y, i) => (i ? steps(ys[i - 1], y, ceil((y - ys[i - 1]) / (fine > 1 ? 0.0092 : 0.0135))).slice(1) : [y])) : ys;
  return [list[0], ...close.map(profile(list)), list.at(-1)];
};
/** The same sections with more between them, in one smooth line, when `fine` is above 1. */
export const dense = (list, fine) => (fine > 1 ? list.flatMap((r, i) => { const p = list[i - 1]; return i ? steps(i - 1, i, ceil(hypot(r[0] - p[0], r[1] - p[1]) / 0.0095)).slice(1).map((t) => curve(list, t / (list.length - 1))) : [r]; }) : list);
/** The column of a loft's skin nearest to an angle `k` from its front. */
export const column = (seg, k) => { const half = seg % 4 ? 0 : 0.5; return (round(k / 2 / PI * seg - half) + half) / seg * 2 * PI; };
/** The skin of a loft: its point at a position and an angle, `h` above it. */
export const on = (list, { e = 1, lift } = {}) => { const section = profile(list); return (y, a, h = 0) => around(section(y), a, e, 0, (lift ? lift(y, a) : 0) + h); };
/** The same skin from the joint at J on. Before the joint (s < 0) it turns about the hinge: what lies on it covers the joint at every bend. */
export const hinged = (skinAt, J) => (s, a, h) => {
  const [x, y, z] = skinAt(J + max(s, 0), a, h), t = min(s, 0) / 0.06;
  return s < 0 ? [x, J + z * sin(t), z * cos(t)] : [x, y, z];
};
/** A plate on a skin, `thick` high with a bevelled edge: rows [position, angle, half its width as an angle] from end to end. border: a low rim of that width and of the material `piping` round it, which sets it into the suit. */
export function plate(g, skinAt, rows, thick, look, { n = 5, seg = 6, border = 0, piping, bevel = 0.003, crown, sewn } = {}) {
  if (g.fine > 1) {
    const on = Object.assign(([s, a]) => { const p = skinAt(s, a, 0); return [p, sub(skinAt(s, a, 0.01), p)]; }, { point: ([s, a]) => skinAt(s, a, 0) }), wide = (more) => rows.map(([s, mid, half], i) => { const a = more / 0.055; return [-1, 1].map((k) => [s + more * sign(rows.at(-1)[0] - rows[0][0]) * (i ? +(i === rows.length - 1) : -1), mid + k * (half + a)]); });
    if (border) { g.set(piping); patch(g, on, wide(border), 0.0032, { edge: piping }); }
    g.set(look); patch(g, on, wide(0), thick, { more: crown && ((u, v, [s, a]) => crown(s, a)), hard: !SOFT.includes(look.surface), ...sewn });
    return;
  }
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
export const chip = (g, w, h, d, b = 0.0015) => g.ext([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], d, b);
/** Places what follows on a limb's skin: z away from it, x round it, y along it. */
export const upon = (point, a) => mm(Tr(...point), Ry(PI / 2 - a));
