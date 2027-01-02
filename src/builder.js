// Shapes for everything in the game, made of triangles in plain arrays: extruded, turned, swept and skinned.
// From the owner's Motard 450 drawing, whose helpers the bike's own code still uses.
import { HAS_HOLES, USES_UV } from './look.js';

const { sin, cos, abs, sqrt, PI, min, max, hypot, pow, round, floor, sign, imul } = Math;
export const TAU = PI * 2, rad = d => d * PI / 180;
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const mix = (a, b, t) => a + (b - a) * t;
/** From a to b in n equal steps, both ends included. */
export const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n));
/** A colour, 0xrrggbb, darker or lighter, each of its parts by its own share. */
export const dim = (hex, r, g = r, b = r) => min(255, (hex >> 16) * r) << 16 | min(255, (hex >> 8 & 255) * g) << 8 | min(255, (hex & 255) * b);
/** From one colour, 0xrrggbb, to another. */
export const blend = (a, b, t) => { t = clamp(t, 0, 1); const part = (k) => mix(a >> k & 255, b >> k & 255, t) + 0.5 << k; return part(16) | part(8) | part(0); };
export const sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => hypot(a[0], a[1], a[2]);
export const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/* 4x4 matrices, column-major */
export const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
export function mm(a, b, ...more) {
  if (!b) return a;
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    o[c * 4 + r] = a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3];
  return more.length ? mm(o, ...more) : o;
}
export const Tr = (x, y, z = 0) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
export const Sc = (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
export const Rx = a => { const c = cos(a), s = sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; };
export const Ry = a => { const c = cos(a), s = sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; };
export const Rz = a => { const c = cos(a), s = sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; };
export const xf = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
export function inv(m) {
  const [a, b, c, d, e, f, g, h, i, j, k, l, n, o, p, q] = m;
  const A = a * f - b * e, B = a * g - c * e, C = a * h - d * e, D = b * g - c * f, E = b * h - d * f, F = c * h - d * g;
  const G = i * o - j * n, H = i * p - k * n, I = i * q - l * n, J = j * p - k * o, K = j * q - l * o, L = k * q - l * p;
  const t = 1 / (A * L - B * K + C * J + D * I - E * H + F * G);
  return [(f * L - g * K + h * J) * t, (c * K - b * L - d * J) * t, (o * F - p * E + q * D) * t, (k * E - j * F - l * D) * t,
    (g * I - e * L - h * H) * t, (a * L - c * I + d * H) * t, (p * C - n * F - q * B) * t, (i * F - k * C + l * B) * t,
    (e * K - f * I + h * G) * t, (b * I - a * K - d * G) * t, (n * E - o * C + q * A) * t, (j * C - i * E - l * A) * t,
    (f * H - e * J - g * G) * t, (a * J - b * H + c * G) * t, (o * B - n * D - p * A) * t, (i * D - j * B + k * A) * t];
}
/* frame whose local z axis points along d */
export function aim(p, d, up = [0, 1, 0]) {
  const z = norm(d); if (abs(dot(z, up)) > .98) up = [1, 0, 0];
  const x = norm(cross(up, z)), y = cross(z, x);
  return [...x, 0, ...y, 0, ...z, 0, ...p, 1];
}

/* Catmull-Rom through numbers or vectors, t in 0..1 */
export function curve(a, t) {
  const n = a.length, k = n - 1;
  if (k < 1) return a[0];
  const x = clamp(t, 0, 1) * k, i = min(floor(x), k - 1), f = x - i, f2 = f * f, f3 = f2 * f;
  let w0 = (2 * f2 - f3 - f) / 2, w1 = (3 * f3 - 5 * f2) / 2 + 1, w2 = (4 * f2 - 3 * f3 + f) / 2, w3 = (f3 - f2) / 2, i0 = i - 1, i3 = i + 2;
  // it runs on straight past its ends
  if (i0 < 0) { i0 = 0; w1 += 2 * w0; w2 -= w0; w0 = 0; }
  if (i3 >= n) { i3 = i; w2 += 2 * w3; w1 -= w3; w3 = 0; }
  const p0 = a[i0], p1 = a[i], p2 = a[i + 1], p3 = a[i3];
  if (p1.length === undefined) return w0 * p0 + w1 * p1 + w2 * p2 + w3 * p3;
  const o = []; for (let q = 0; q < p1.length; q++) o.push(w0 * p0[q] + w1 * p1[q] + w2 * p2[q] + w3 * p3[q]);
  return o;
}

/* 2D outlines */
export const circle = (x, y, r, n = 24, a0 = 0) => Array.from({ length: n }, (_, i) => [x + r * cos(a0 + i / n * TAU), y + r * sin(a0 + i / n * TAU)]);
export const ell = (a, b, n = 16, e = 1) => Array.from({ length: n }, (_, i) => { const t = i / n * TAU, c = cos(t), s = sin(t); return [a * sign(c) * pow(abs(c), e), b * sign(s) * pow(abs(s), e)]; });
export function area2(p) { let a = 0; for (let i = 0, n = p.length; i < n; i++) { const q = p[(i + 1) % n]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; }
/* polygon with filleted corners */
export function rpoly(pts, r, seg = 4) {
  const o = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], rr = p[2] ?? r;
    const u = [a[0] - p[0], a[1] - p[1]], v = [b[0] - p[0], b[1] - p[1]], lu = hypot(...u), lv = hypot(...v);
    const d = min(rr, lu * .48, lv * .48);
    if (d < 1e-5) { o.push([p[0], p[1]]); continue; }
    const s = [p[0] + u[0] / lu * d, p[1] + u[1] / lu * d], e = [p[0] + v[0] / lv * d, p[1] + v[1] / lv * d];
    for (let k = 0; k <= seg; k++) { const t = k / seg, w = 1 - t; o.push([w * w * s[0] + 2 * w * t * p[0] + t * t * e[0], w * w * s[1] + 2 * w * t * p[1] + t * t * e[1]]); }
  }
  return o;
}
/* convex hull around circles [x, y, r] */
export function hull(cs, seg = 40) {
  const p = cs.flatMap(c => circle(c[0], c[1], c[2], seg)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const c = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = q => { const h = []; for (const x of q) { while (h.length > 1 && c(h[h.length - 2], h[h.length - 1], x) <= 1e-10) h.pop(); h.push(x); } h.pop(); return h; };
  return [...half(p), ...half([...p].reverse())];
}
/* the outline moved inwards by b; edges a tight corner has no room for shrink to a point */
export function inset(p, b) {
  const n = p.length, dir = p.map((c, i) => { const d = p[(i + 1) % n], x = d[0] - c[0], y = d[1] - c[1], l = hypot(x, y) || 1; return [x / l, y / l]; });
  const o = p.map((c, i) => {
    const u = dir[(i + n - 1) % n], v = dir[i];
    let nx = -(u[1] + v[1]), ny = u[0] + v[0]; const l = hypot(nx, ny) || 1; nx /= l; ny /= l;
    const k = b / max(.45, -u[1] * nx + u[0] * ny);
    return [c[0] + nx * k, c[1] + ny * k];
  });
  // where edges i and j meet once those between them are gone
  const meet = (i, j) => {
    const a = o[(i + 1) % n], c = o[j], u = dir[i], v = dir[j], d = u[0] * v[1] - u[1] * v[0]; if (j === (i + 1) % n) return a;
    if (abs(d) < 1e-3) return [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
    const t = ((c[0] - a[0]) * v[1] - (c[1] - a[1]) * v[0]) / d; return [a[0] + u[0] * t, a[1] + u[1] * t];
  };
  let live = p.map((_, i) => i), before;
  do {
    before = live.length;
    live = live.filter((i, k, l) => { const a = meet(l.at(k - 1), i), c = meet(i, l[(k + 1) % l.length]); return (c[0] - a[0]) * dir[i][0] + (c[1] - a[1]) * dir[i][1] > 1e-9; });
  } while (live.length > 2 && live.length < before);
  if (live.length < 3) { const m = mul(o.reduce((a, c) => [a[0] + c[0], a[1] + c[1], 0], [0, 0, 0]), 1 / n); return o.map(() => [m[0], m[1]]); }
  if (live.length < n) live.forEach((i, k) => { const j = live[(k + 1) % live.length], m = meet(i, j); for (let q = i; q !== j;) o[q = (q + 1) % n] = m; });
  return o;
}
/* ear clipping with holes bridged into the outline */
export function triangulate(outer, holes = []) {
  const v = [...outer, ...holes.flat()], X = Float64Array.from(v, p => p[0]), Y = Float64Array.from(v, p => p[1]);
  let from = 0; const ids = r => r.map(() => from++), right = h => h.reduce((a, b) => X[b] > X[a] ? b : a);
  let ring = ids(outer); const hs = holes.map(ids).sort((a, b) => X[right(b)] - X[right(a)]);
  const cr = (a, b, c) => (X[b] - X[a]) * (Y[c] - Y[a]) - (Y[b] - Y[a]) * (X[c] - X[a]);
  const crosses = (p, q, r) => { // does the line from p to q cut an edge of ring r?
    const ux = X[q] - X[p], uy = Y[q] - Y[p], side = i => ux * (Y[i] - Y[p]) - uy * (X[i] - X[p]);
    for (let k = 0, a = r[r.length - 1], sa = side(a); k < r.length; k++) { const b = r[k], sb = side(b); if (sa * sb < 0 && a !== p && b !== p && a !== q && b !== q && cr(a, b, p) * cr(a, b, q) < 0) return true; a = b; sa = sb; }
    return false;
  };
  hs.forEach((h, n) => {
    const p = right(h), hi = h.indexOf(p), far = ring.map(i => (X[i] - X[p]) ** 2 + (Y[i] - Y[p]) ** 2), rest = hs.slice(n);
    const nearest = () => { let b = 0; for (let k = 1; k < far.length; k++) if (far[k] < far[b]) b = k; return b; };
    const first = nearest(); let best = first;
    while (crosses(p, ring[best], ring) || rest.some(e => crosses(p, ring[best], e))) { far[best] = Infinity; best = nearest(); if (far[best] === Infinity) { best = first; break; } }
    ring = [...ring.slice(0, best + 1), ...h.slice(hi), ...h.slice(0, hi + 1), ...ring.slice(best)];
  });
  const t = [], n = ring.length, next = ring.map((_, i) => (i + 1) % n), prev = ring.map((_, i) => (i + n - 1) % n);
  const bend = i => cr(ring[prev[i]], ring[i], ring[next[i]]);
  const dent = new Uint8Array(n), dents = []; // only points where the outline does not turn left can lie inside an ear
  const look = i => { const d = bend(i) < 1e-12 ? 1 : 0; if (d && !dent[i] && !dents.includes(i)) dents.push(i); dent[i] = d; };
  for (let i = 0; i < n; i++) look(i);
  const empty = (a, b, c) => {
    const ax = X[a], ay = Y[a], bx = X[b], by = Y[b], cx = X[c], cy = Y[c];
    for (let k = 0; k < dents.length; k++) {
      if (!dent[dents[k]]) continue;
      const p = ring[dents[k]], x = X[p], y = Y[p];
      if ((bx - ax) * (y - ay) - (by - ay) * (x - ax) >= 0 && (cx - bx) * (y - by) - (cy - by) * (x - bx) >= 0 && (ax - cx) * (y - cy) - (ay - cy) * (x - cx) >= 0
        && (x !== ax || y !== ay) && (x !== bx || y !== by) && (x !== cx || y !== cy)) return false;
    }
    return true;
  };
  for (let i = 0, left = n, tries = 0; left > 2 && tries <= left;) {
    const a = prev[i], c = next[i], turn = bend(i), ear = turn > 1e-12 && empty(ring[a], ring[i], ring[c]);
    if (ear) t.push(ring[a], ring[i], ring[c]);
    if (ear || abs(turn) < 1e-12) {
      next[a] = c; prev[c] = a; left--; tries = 0;
      dent[i] = 0; look(a); look(c);
    } else tries++;
    i = ear ? next[c] : c; // every other corner first: compact triangles, not a fan of slivers
  }
  return { v, t };
}

const swap = c => c >> 16 | c & 0xff00 | (c & 255) << 16; // 0xrrggbb as the vertices hold it, red first
const between = (a, b, t) => { let o = 0; for (let s = 0; s < 24; s += 8) o |= mix(a >> s & 255, b >> s & 255, t) << s; return o; };
const SNAP = 1.5 * 2 ** 32; // added and taken off again it rounds a double to 2^-20 (a thousandth of a millimetre), so that points meant to be the same are

/** The mesh builder. Every call bakes the current transform, surface, colour and bone into the vertices.
 *  Shapes are authored in whatever space the caller likes; in(matrix, fn) places them. */
export function Builder() {
  let cap = 1 << 17, ct = 1 << 17, nv = 0, nt = 0; // vertices are written as gl.js wants them, seven words each
  let F = new Float32Array(cap * 7), W = new Uint32Array(F.buffer), I = new Uint32Array(ct * 3), S = new Uint16Array(ct); // S: does this triangle throw a shadow, has it holes, and whose is it?
  const grow = (a, n) => { const b = new a.constructor(n); b.set(a); return b; };
  const room = (v, t) => { // for so many vertices and triangles more
    if (nv + v > cap) { while (nv + v > cap) cap *= 2; W = grow(W, cap * 7); F = new Float32Array(W.buffer); }
    if (nt + t > ct) { while (nt + t > ct) ct *= 2; I = grow(I, ct * 3); S = grow(S, ct); }
  };
  let M = ID, flip = false, mat = { surface: 0, color: 0xffffff }, color = 0xffffff, art = false, bones = 0, ids = 0, casting = 1, shade = 255, tint, holes = 0, owner = 0, owned = false, mark = 0; // ids: surface and bones packed
  const T = new Float64Array(ID); // M again, quicker to read
  const place = m => { M = m; T.set(m); };
  /* one vertex and one triangle; room() for them first */
  const put = (px, py, pz, nx, ny, nz, u, v, share) => {
    const o = nv++ * 7, x = T[0] * nx + T[4] * ny + T[8] * nz, y = T[1] * nx + T[5] * ny + T[9] * nz, z = T[2] * nx + T[6] * ny + T[10] * nz, l = 127 / (sqrt(x * x + y * y + z * z) || 1);
    F[o] = T[0] * px + T[4] * py + T[8] * pz + T[12] + SNAP - SNAP; F[o + 1] = T[1] * px + T[5] * py + T[9] * pz + T[13] + SNAP - SNAP; F[o + 2] = T[2] * px + T[6] * py + T[10] * pz + T[14] + SNAP - SNAP;
    W[o + 3] = (x * l + 128.5 & 255 | (y * l + 128.5 & 255) << 8 | (z * l + 128.5 & 255) << 16) ^ 0x808080; // rounded to signed bytes
    W[o + 4] = art ? clamp(u, 0, 1) * 65535 + .5 | (clamp(v, 0, 1) * 65535 + .5) << 16 : mark;
    W[o + 5] = (tint ? tint(color, F[o], F[o + 1], F[o + 2], y * l / 127) : color) | (typeof shade === 'number' ? shade : clamp(shade(F[o], F[o + 1], F[o + 2]), 0, 1) * 255 + .5) << 24; W[o + 6] = ids | (share ? clamp(share, 0, 1) * 255 + .5 : 0) << 24;
  };
  const tri = (a, b, c) => { const o = nt * 3; S[nt++] = casting | holes << 1 | owner << 2; I[o] = a; I[o + 1] = flip ? c : b; I[o + 2] = flip ? b : c; };
  const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  /* a grid of na by nb cells over ps, (na + 1) * (nb + 1) points in one flat array; returns the smooth normals it gave them */
  const grid = (na, nb, ps, o) => {
    const w = nb + 1, n = (na + 1) * w, ns = new Float64Array(n * 3), is = new Uint32Array(na * nb * 6);
    let k = 0, cx = 0, cy = 0, cz = 0, vol = 0;
    if (o.solid) for (let i = 0; i < n * 3; i += 3) { cx += ps[i] / n; cy += ps[i + 1] / n; cz += ps[i + 2] / n; }
    for (let u = 0; u < na; u++) for (let v = 0; v < nb * 2; v++) { // two triangles a cell
      const a = u * w + (v >> 1), b = v & 1 ? a + w + 1 : a + w, c = v & 1 ? a + 1 : a + w + 1, i = a * 3, j = b * 3, m = c * 3;
      const x = ps[i], y = ps[i + 1], z = ps[i + 2], ux = ps[j] - x, uy = ps[j + 1] - y, uz = ps[j + 2] - z, vx = ps[m] - x, vy = ps[m + 1] - y, vz = ps[m + 2] - z;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (nx * nx + ny * ny + nz * nz < 1e-20) continue;
      ns[i] += nx; ns[i + 1] += ny; ns[i + 2] += nz; ns[j] += nx; ns[j + 1] += ny; ns[j + 2] += nz; ns[m] += nx; ns[m + 1] += ny; ns[m + 2] += nz;
      is[k++] = a; is[k++] = b; is[k++] = c;
      if (o.solid) vol += nx * (x - cx) + ny * (y - cy) + nz * (z - cz);
    }
    const weld = (a, b) => { for (let q = 0; q < 3; q++) ns[a * 3 + q] = ns[b * 3 + q] = ns[a * 3 + q] + ns[b * 3 + q]; };
    if (o.wrapV) for (let i = 0; i <= na; i++) weld(i * w, i * w + nb);
    if (o.wrapU) for (let j = 0; j <= nb; j++) weld(j, na * w + j);
    const fl = o.solid ? vol < 0 : o.flip, base = nv; room(n, k / 3);
    for (let i = 0, q = 0; i <= na; i++) for (let j = 0; j <= nb; j++, q += 3) {
      const l = (hypot(ns[q], ns[q + 1], ns[q + 2]) || 1) * (fl ? -1 : 1), u = i / na, v = j / nb; ns[q] /= l; ns[q + 1] /= l; ns[q + 2] /= l;
      let a = u, b = v; if (art && o.uv) { const t = o.uv(u, v, [ps[q], ps[q + 1], ps[q + 2]]); a = t[0]; b = t[1]; }
      put(ps[q], ps[q + 1], ps[q + 2], ns[q], ns[q + 1], ns[q + 2], a, b, o.wt ? o.wt(u, v) : 0);
    }
    for (let i = 0; i < k; i += 3) tri(base + is[i], base + is[i + (fl ? 2 : 1)], base + is[i + (fl ? 1 : 2)]);
    return ns;
  };
  const flat = ps => { const o = new Float64Array(ps.length * 3); for (let i = 0; i < ps.length; i++) { const p = ps[i]; o[i * 3] = p[0]; o[i * 3 + 1] = p[1]; o[i * 3 + 2] = p[2]; } return o; };
  const g = {
    /* how much small stuff is worth building, 0 to 2: `fine` of quality.js, for who draws movers */
    fine: 0,
    /* whether bevels are shaded as if they were round, and turned shapes tell their axle */
    soft: false,
    /* the surface and colour of what follows: a value made by look.js mat(). uv: keep the uvs for its shader even if the surface does not read them. With `fine` above 1 its `mark`, 1 to 65535, goes where a surface without UVs has room: for the looks in photo/ */
    set(m) { mat = m; color = swap(m.color); art = m.uv || USES_UV[m.surface]; holes = +HAS_HOLES[m.surface]; ids = m.surface | bones; owner = m.part ?? 0; owned ||= owner > 0; mark = g.fine > 1 && m.mark || 0; return g; },
    /* whether what follows keeps its UVs though its surface needs none: for the looks in photo/. Until the next set() */
    uvs(on) { art = on || USES_UV[mat.surface]; return g; },
    /* the bone that carries what follows; with a second one, o.wt blends between the two */
    bone(a = 0, b = a) { bones = a << 8 | b << 16; ids = mat.surface | bones; return g; },
    /* whether what follows throws a shadow: turn it off for small and hidden pieces */
    casts(on) { casting = on ? 1 : 0; return g; },
    /* how much of the sky what follows can see, 0 to 1: it dims the light from the sky, in every profile. A number, or a function of the placed point: (x, y, z) => ... */
    shade(open) { shade = typeof open === 'number' ? clamp(open, 0, 1) * 255 + .5 | 0 : open; return g; },
    /* dust and wear: from the packed colour (0xbbggrr), the placed point and how far the surface faces the sky, 1 being up, to the packed colour there; without an argument colours are plain again */
    tint(fn) { tint = fn; return g; },
    /* the same for one colour of dirt, and how much of it covers the placed point, 0 to 1: (x, y, z, up) => ...; without arguments, clean */
    dirt(c, share) { const packed = swap(c); return g.tint(share && ((own, x, y, z, up) => between(own, packed, clamp(share(x, y, z, up), 0, 1)))); },
    /* for photo/bike-look.js: what follows was turned round an axle across the bike that runs through this placed point; until the next set() */
    turned(y, z) { mark = (z + 2) * 16384 | (y + 2) * 16384 << 16; return g; },
    /* run fn inside an extra transform */
    in(m, fn) {
      const o = M, f = flip; place(mm(M, m));
      flip = M[0] * (M[5] * M[10] - M[6] * M[9]) - M[4] * (M[1] * M[10] - M[2] * M[9]) + M[8] * (M[1] * M[6] - M[2] * M[5]) < 0;
      fn(); place(o); flip = f; return g;
    },
    /* run fn(side) once per side, mirrored through z */
    both(fn) { g.in(ID, () => fn(1)); g.in(Sc(1, 1, -1), () => fn(-1)); return g; },
    /* plain points, normals, uvs and triangles; an index may also count back from the first point given, for vertices sent earlier. cs: a colour for each point; told: keep the uvs whatever the surface, for photo/stone-look.js */
    emit(ps, ns, ts, is, ws, cs, told = art) {
      const base = nv, own = color, before = art; art = told; room(ps.length, is.length / 3);
      for (let i = 0; i < ps.length; i++) { const p = ps[i], n = ns[i], t = ts[i]; if (cs) color = cs[i] >> 16 | cs[i] & 0xff00 | (cs[i] & 255) << 16; put(p[0], p[1], p[2], n[0], n[1], n[2], t[0], t[1], ws ? ws[i] : 0); }
      color = own; art = before;
      for (let i = 0; i < is.length; i += 3) tri(base + is[i], base + is[i + 1], base + is[i + 2]);
    },
    /* the same from flat lists, the first `size` points and `count` indices of them: three numbers per point and normal; cs: a colour per point, 0xRRGGBB, with its shade of 0 to 255 in the byte above; ts: two numbers per point, if there are uvs, kept as by `told` */
    pour(ps, ns, cs, size, is, count, ts) {
      const base = nv, before = [color, shade, art]; art = !!ts; room(size, count / 3);
      for (let i = 0, j = 0; i < size; i++, j += 3) { const c = cs[i]; color = c >> 16 & 255 | c & 0xff00 | (c & 255) << 16; shade = c >>> 24; put(ps[j], ps[j + 1], ps[j + 2], ns[j], ns[j + 1], ns[j + 2], ts ? ts[i * 2] : 0, ts ? ts[i * 2 + 1] : 0, 0); }
      for (let i = 0; i < count; i += 3) tri(base + is[i], base + is[i + 1], base + is[i + 2]);
      [color, shade, art] = before;
    },
    /* parametric surface; o.solid orients a closed one outwards */
    surf(nu, nv, f, o = {}) {
      const ps = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) ps.push(f(i / nu, j / nv));
      const n = grid(nu, nv, flat(ps), o);
      return { ps, get ns() { return ps.map((_, i) => [n[i * 3], n[i * 3 + 1], n[i * 3 + 2]]); }, w: nv + 1, nu, nv };
    },
    /* sweep a cross-section along control points */
    sweep(pts, sec, { n = 6, up, caps = true, wt } = {}) {
      const segs = pts.length > 2 ? (pts.length - 1) * n : 1, path = [], fr = [];
      for (let i = 0; i <= segs; i++) path.push(pts.length > 2 ? curve(pts, i / segs) : add(mul(pts[0], 1 - i / segs), mul(pts[1], i / segs)));
      let A0 = null, L = 0;
      for (let i = 0; i <= segs; i++) {
        const t = norm(sub(path[min(i + 1, segs)], path[max(i - 1, 0)])); let a;
        if (up) a = norm(cross(up, t));
        else { if (!A0) A0 = norm(cross(abs(t[1]) > .9 ? [1, 0, 0] : [0, 1, 0], t)); a = norm(sub(A0, mul(t, dot(A0, t)))); A0 = a; }
        if (i) L += len(sub(path[i], path[i - 1]));
        fr.push([a, cross(t, a), t, L]);
      }
      const first = sec(0), m = first.length, ps = new Float64Array((segs + 1) * (m + 1) * 3);
      for (let i = 0, o = 0; i <= segs; i++) {
        const s = i ? sec(i / segs) : first, p = path[i], [a, b] = fr[i];
        for (let k = 0; k <= m; k++) { const x = s[k % m][0], y = s[k % m][1]; ps[o++] = p[0] + a[0] * x + b[0] * y; ps[o++] = p[1] + a[1] * x + b[1] * y; ps[o++] = p[2] + a[2] * x + b[2] * y; }
      }
      grid(segs, m, ps, { wrapV: true, flip: true, uv: (u, v) => [fr[round(u * segs)][3], v], wt: wt && (u => wt(u)) });
      if (caps) for (const [i, s] of [[0, -1], [segs, 1]]) {
        const [x, y, z] = mul(fr[i][2], s), L = fr[i][3], share = wt ? wt(i / segs) : 0, base = nv, p = path[i]; room(m + 1, m);
        put(p[0], p[1], p[2], x, y, z, L, 0, share);
        for (let k = 0, o = i * (m + 1) * 3; k < m; k++, o += 3) { put(ps[o], ps[o + 1], ps[o + 2], x, y, z, L, 0, share); const a = base + 1 + k, b = base + 1 + (k + 1) % m; tri(base, s > 0 ? a : b, s > 0 ? b : a); }
      }
      return g;
    },
    tube(pts, r, o = {}) {
      const s = o.seg || 12, f = typeof r === 'function' ? r : r.length ? t => curve(r, t) : () => r;
      const unit = circle(0, 0, 1, s);
      return g.sweep(pts, t => { const k = f(t); return unit.map(p => [p[0] * k, p[1] * k]); }, o);
    },
    /* revolve [r, h] around local z. Go up the outside: outward normals follow. */
    lathe(pf, seg = 32) {
      const runs = [[pf[0]]];
      for (let i = 1; i < pf.length; i++) {
        runs[runs.length - 1].push(pf[i]);
        if (i < pf.length - 1) {
          const u = [pf[i][0] - pf[i - 1][0], pf[i][1] - pf[i - 1][1]], v = [pf[i + 1][0] - pf[i][0], pf[i + 1][1] - pf[i][1]];
          if ((u[0] * v[0] + u[1] * v[1]) / ((hypot(...u) * hypot(...v)) || 1) < (g.soft ? .6 : .8)) runs.push([pf[i]]);
        }
      }
      const cs = [], sn = []; for (let k = 0; k <= seg; k++) { const a = k / seg * TAU; cs.push(cos(a)); sn.push(sin(a)); }
      let L = 0; const own = mark;
      if (g.soft && !mark && abs(T[8]) > .999 * hypot(T[8], T[9], T[10])) g.turned(T[13], T[14]);
      for (const r of runs) {
        const n = r.length, base = nv; room(n * (seg + 1), n * seg * 2);
        const nn = r.map((p, i) => { const a = r[max(0, i - 1)], b = r[min(n - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
        r.forEach((p, i) => {
          if (i) L += hypot(p[0] - r[i - 1][0], p[1] - r[i - 1][1]);
          for (let k = 0; k <= seg; k++) put(p[0] * cs[k], p[0] * sn[k], p[1], nn[i][0] * cs[k], nn[i][0] * sn[k], nn[i][1], k / seg, L, 0);
        });
        for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) { const a = base + i * (seg + 1) + k, b = a + seg + 1; quad(a, a + 1, b + 1, b); }
      }
      mark = own;
      return g;
    },
    /* extrude an outline along local z, centred, with a bevelled edge */
    ext(outer, d, bev = 0, holes = [], skip) {
      const o = area2(outer) < 0 ? [...outer].reverse() : outer, hs = holes.map(h => area2(h) > 0 ? [...h].reverse() : h), z = d / 2;
      const io = bev ? inset(o, bev) : o, ih = bev ? hs.map(h => inset(h, bev)) : hs, c = triangulate(io, ih);
      for (const s of [1, -1]) {
        const base = nv; room(c.v.length, c.t.length / 3);
        for (const p of c.v) put(p[0], p[1], z * s, 0, 0, s, p[0], p[1], 0);
        for (let i = 0; i < c.t.length; i += 3) tri(base + c.t[i], base + c.t[i + (s > 0 ? 1 : 2)], base + c.t[i + (s > 0 ? 2 : 1)]);
      }
      const wall = (r, ri) => {
        const n = r.length, en = r.map((p, i) => { const q = r[(i + 1) % n], l = hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; });
        const sm = (a, b) => { if (a[0] * b[0] + a[1] * b[1] <= (g.soft ? .6 : .75)) return a; const x = a[0] + b[0], y = a[1] + b[1], l = hypot(x, y); return [x / l, y / l]; };
        const from = en.map((e, i) => sm(e, en[(i + n - 1) % n])), to = en.map((e, i) => sm(e, en[(i + 1) % n])), solid = r.map((p, i) => !skip || !skip(p, r[(i + 1) % n]));
        const face = g.soft ? 9 : .7, side = g.soft ? 0 : .7; // how much the normals at the two edges of a bevel lean along z
        for (const [a, za, b, zb, k, l] of bev ? [[ri, -z, r, -z + bev, -face, -side], [r, -z + bev, r, z - bev, 0, 0], [r, z - bev, ri, z, side, face]] : [[r, -z, r, z, 0, 0]]) {
          room(n * 4, n * 2);
          for (let i = 0; i < n; i++) if (solid[i]) {
            const j = i + 1 < n ? i + 1 : 0, p = a[i], q = a[j], s = b[j], t = b[i], u = from[i], v = to[i];
            put(p[0], p[1], za, u[0], u[1], k, p[0], p[1], 0); put(q[0], q[1], za, v[0], v[1], k, q[0], q[1], 0); put(s[0], s[1], zb, v[0], v[1], l, s[0], s[1], 0); put(t[0], t[1], zb, u[0], u[1], l, t[0], t[1], 0);
            quad(nv - 4, nv - 3, nv - 2, nv - 1);
          }
        }
      };
      wall(o, io); hs.forEach((h, i) => wall(h, ih[i]));
      return g;
    },
    /* extrude an outline given as (x, z) upwards from y0 to y1 */
    vext(outer, y0, y1, bev, holes = []) {
      const f = p => [p[0], -p[1]];
      return g.in(mm(Tr(0, (y0 + y1) / 2, 0), Rx(-PI / 2)), () => g.ext(outer.map(f), y1 - y0, bev, holes.map(h => h.map(f))));
    },
    box(w, h, d, b = .002, r = .003) { return g.ext(rpoly([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], r, 3), d, b); },
    /* chamfered cylinder between two points */
    rod(a, b, r, seg = 20, c = min(r * .18, .002)) {
      const d = sub(b, a), l = len(d);
      return g.in(aim(a, d), () => g.lathe([[0, 0], [r - c, 0], [r, c], [r, l - c], [r - c, l], [0, l]], seg));
    },
    /* flanged hex screw, its head h high */
    bolt(p, d, r, h) {
      return g.in(aim(p, d), () => { g.lathe([[r * 1.55, 0], [r * 1.5, r * .25], [r, r * .4], [0, r * .4]], 14); g.lathe([[r * 1.08, 0], [r * 1.08, h * .9], [r * .9, h], [0, h]], 6); });
    },
    /* panel skinned over rows of control points, with real thickness and optional rounded corners.
       hard: rows meet in crisp creases with a small bevel, the way moulded race plastics do */
    skin(rows, { nu = 28, nv = 16, t = .0022, k = .25, uv, inner, hard = 0, div = 4 } = {}) {
      let f;
      if (hard) {
        const lerp = (a, b, q) => a.map((p, i) => p.map((x, j) => mix(x, b[i][j], q))), R = [rows[0]], cut = [];
        for (let i = 1; i < rows.length - 1; i++) R.push(lerp(rows[i], rows[i - 1], hard), lerp(rows[i], rows[i + 1], hard));
        R.push(rows[rows.length - 1]);
        for (let i = 0; i < R.length - 1; i++) { const n = i % 2 ? 1 : div; for (let q = 0; q < n; q++) cut.push([i, q / n]); }
        cut.push([R.length - 2, 1]); nv = cut.length - 1;
        f = (u, v) => { const [i, q] = cut[round(v * nv)], a = curve(R[i], u), b = curve(R[i + 1], u); return a.map((x, j) => mix(x, b[j], q)); };
      } else f = (u, v) => {
        let a = u * 2 - 1, b = v * 2 - 1; const c = a * sqrt(1 - k * b * b / 2), d = b * sqrt(1 - k * a * a / 2);
        return curve(rows.map(r => curve(r, (c + 1) / 2)), (d + 1) / 2);
      };
      const s = g.surf(nu, nv, f, { uv }), { ps, ns, w } = s, m0 = mat;
      if (inner !== undefined) g.set(inner);
      grid(nu, nv, flat(ps.map((p, i) => sub(p, mul(ns[i], t)))), { uv, flip: true });
      g.set(m0);
      const loop = [];
      for (let i = 0; i < nu; i++) loop.push(i * w); for (let j = 0; j < nv; j++) loop.push(nu * w + j);
      for (let i = nu; i > 0; i--) loop.push(i * w + nv); for (let j = nv; j > 0; j--) loop.push(j);
      const n = loop.length;
      g.surf(n, 4, (u, v) => {
        const i = loop[round(u * n) % n], q = round(v * 4) / 4 * PI, pv = loop[(round(u * n) + n - 1) % n], nx = loop[(round(u * n) + 1) % n];
        const e = norm(cross(sub(ps[nx], ps[pv]), ns[i])), c = (1 - cos(q)) / 2;
        return add(add(ps[i], mul(ns[i], -t * c)), mul(e, sin(q) * t * .5));
      }, { wrapU: true, flip: true, uv: (u, v) => { const p = ps[loop[round(u * n) % n]]; return uv ? uv(0, 0, p) : [0, 0]; } });
      return s;
    },
    /** What the renderer takes: interleaved vertices (gl.js VERTEX_SIZE) and indices: `solids` of them for solid surfaces, the first `casters` throwing a shadow; then those with holes, the first `cutCasters` throwing one. owners: for each triangle the part of the bike it belongs to, see mat() in look.js, if there is any. Same vertices are merged and empty triangles dropped.
     *  Triangles stay in the order they were built: measured on the target chip, sorting them for the vertex cache gains nothing. */
    mesh() {
      let size = 1024, m = 0; while (size < nv * 2) size *= 2;
      const table = new Uint32Array(size), now = new Uint32Array(nv); // the merged vertices by hash, number + 1; where each vertex went
      for (let i = 0, o = 0; i < nv; i++, o += 7) { // moves them up in place
        const a = W[o], b = W[o + 1], c = W[o + 2], d = W[o + 3], e = W[o + 4], f = W[o + 5], h = W[o + 6];
        let k = imul(imul(imul(imul(a, 0x9e3779b1) + b, 0x85ebca77) + c, 0xc2b2ae3d) + d, 0x27d4eb2f) + imul(e, 0x165667b1) + imul(f ^ h, 0x9e3779b1); k = (k ^ k >>> 15) & size - 1;
        for (; ; k = k + 1 & size - 1) {
          const q = table[k] * 7 - 7;
          if (q < 0) { const p = m * 7; W[p] = a; W[p + 1] = b; W[p + 2] = c; W[p + 3] = d; W[p + 4] = e; W[p + 5] = f; W[p + 6] = h; now[i] = m++; table[k] = m; break; }
          if (W[q] === a && W[q + 1] === b && W[q + 2] === c && W[q + 3] === d && W[q + 4] === e && W[q + 5] === f && W[q + 6] === h) { now[i] = table[k] - 1; break; }
        }
      }
      for (let i = 0; i < nt * 3; i++) I[i] = now[I[i]];
      nv = m;
      const N = new Int8Array(W.buffer), indices = new Uint32Array(nt * 3), owners = new Uint8Array(nt); const ends = []; let n = 0;
      for (const want of [1, 0, 3, 2]) {
        for (let t = 0; t < nt; t++) if ((S[t] & 3) === want) {
          const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2], p = a * 7, q = b * 7, r = c * 7, i = a * 28 + 12, j = b * 28 + 12, k = c * 28 + 12;
          const ux = F[q] - F[p], uy = F[q + 1] - F[p + 1], uz = F[q + 2] - F[p + 2], vx = F[r] - F[p], vy = F[r + 1] - F[p + 1], vz = F[r + 2] - F[p + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
          if (x * x + y * y + z * z < 1e-20) continue;
          // the shapes are wound either way: turn every triangle to face the way its normals point
          const out = x * (N[i] + N[j] + N[k]) + y * (N[i + 1] + N[j + 1] + N[k + 1]) + z * (N[i + 2] + N[j + 2] + N[k + 2]) >= 0;
          owners[n / 3] = S[t] >> 2; indices[n] = a; indices[n + 1] = out ? b : c; indices[n + 2] = out ? c : b; n += 3;
        }
        ends.push(n);
      }
      return { vertices: W.buffer.slice(0, nv * 28), indices: indices.slice(0, n), casters: ends[0], solids: ends[1], cutCasters: ends[2] - ends[1], ...(owned && { owners: owners.slice(0, n / 3) }) };
    },
  };
  return g;
}
