// The shipping containers in the north-east: ISO boxes of folded steel, 40 and 20 feet long. No two have the same paint, wear and number; the dents of their long sides come from a small stock.
import { ID, Ry, Rz, Sc, Tr, blend, mix, mm } from './builder.js';
import { strokes, widths } from './livery.js';
import { SUN, SURFACE } from './look.js';
import { rng } from './noise.js';
import { CONTAINER, CONTAINERS, hidden } from './world.js';

const { PI, abs, cos, hypot, max, min, sign, sin, sqrt } = Math;
const W = CONTAINER.width / 2, H = CONTAINER.height;
const RUST = 0x5b3220, DUST = 0x6f675b, ZINC = 0x85898a, DARK = 0x0d0b0a, WHITE = 0xd9d8d0;
/** What has become of each colour of map.js on the boxes that have it, in their order; a colour of the map's own stays as it is. */
const PAINT = {
  0x2c4f78: [0x1d4a80, 0x27598c, 0x16365f, 0x3a6f9c, 0x1f4468], 0x9c3a2a: [0x8c2f1f, 0x7a2a20, 0xa3402a, 0x6d2c22], 0x3f6350: [0x2c6a4a, 0x1f5a44, 0x48785a, 0x2a5550, 0x3b6b3f],
  0x8d9194: [0x969ea3, 0xbfc5c7, 0xa9b1b6, 0x7f9f9b, 0xcdd0cf], 0xb5813a: [0xb5612a, 0xc98a22, 0xd19a35, 0xb9781f],
};
const PAINTED = -1, BARS = -2, IRON = -3, INK = -4; // tints a container chooses for itself; others are colours

/** Points and triangles as Builder.pour() takes them, and how to paint each point: its tint, how much of the sky it sees, how rusty it is, on which face of the box it is, and how far yard-look.js gets it drawn in from the fold beside it, so that no pixel at the fold is taken for one beyond it. */
const Part = (most) => ({ size: 0, face: new Uint8Array(most), pull: new Float32Array(most), ps: new Float32Array(3 * most), ns: new Float32Array(3 * most), count: 0, is: new Uint16Array(3 * most), tint: new Int32Array(most), open: new Float32Array(most), rust: new Float32Array(most) });

/** The faces of a box. yard-look.js gets with each point where on its container it is: (metres along the face, to its right, from its middle + 6.5) / 13 and (16 * face + age of 0 to 15 + .15 + .7 * metres up / H) / 128; with letters and decals the paint under them as 5, 6 and 5 bits, and 112.5 / 128; with holes and rubber 1 and 0. */
const SIDE = 1, BACK = 2, DOORS = 3, ROOF = 4, UNDERSIDE = 5, SHORT = 6; // SHORT: the side of a short one, whose folds lie elsewhere

/** The tools: every part is made of folded sheet, blocks, and flat pieces laid on top of them. A look is { tint, open, inner: `open` down in the folds, rust }. */
function Workshop() {
  let part, M = ID, away = null, face = 0;
  const into = (p) => { part = p; };
  const tri = (a, b, c) => { const { is } = part, i = part.count; is[i] = a; is[i + 1] = b; is[i + 2] = c; part.count += 3; };
  const at = (m, fn) => { const before = M; M = mm(M, m); fn(); M = before; };
  const on = (f) => { face = f; };
  /** While fn runs, every normal is turned just out of the sun, which comes from `sun`: a shadow that costs nothing, for things too thin to cast one. */
  const shadow = (sun, fn) => { away = sun; fn(); away = null; };
  const point = (x, y, z, nx, ny, nz, tint, open, rust) => {
    if (away) { const l = 1 / sqrt(nx * nx + ny * ny + nz * nz), k = (nx * away[0] + ny * away[1] + nz * away[2]) * l + 0.05; nx = nx * l - away[0] * k; ny = ny * l - away[1] * k; nz = nz * l - away[2] * k; }
    const { ps, ns } = part, i = part.size++, j = 3 * i;
    ps[j] = M[0] * x + M[4] * y + M[8] * z + M[12]; ps[j + 1] = M[1] * x + M[5] * y + M[9] * z + M[13]; ps[j + 2] = M[2] * x + M[6] * y + M[10] * z + M[14];
    ns[j] = M[0] * nx + M[4] * ny + M[8] * nz; ns[j + 1] = M[1] * nx + M[5] * ny + M[9] * nz; ns[j + 2] = M[2] * nx + M[6] * ny + M[10] * nz;
    part.tint[i] = tint; part.open[i] = open; part.rust[i] = rust; part.face[i] = face;
  };

  /**
   * Sheet along the outline `line` of points [x, z], seen from +z, from y = lo to hi. marks: dents and rust, { x, y, w, h, deep, rust }, that fade out in an oval w by h about their middle;
   * the sheet gets more points only where they are. round: shade the folds as one curve.
   */
  function fold(line, lo, hi, { tint = PAINTED, open = 0.95, inner = open, rust = 0 }, marks, round) {
    const ends = [lo, hi], none = [], rows = [], near = [], last = line.length - 1;
    let bottom = Infinity, top = -Infinity;
    for (const [x, z] of line) {
      bottom = min(bottom, z); top = max(top, z);
      let ys = ends, here = none;
      if (marks) for (const m of marks) if (abs(x - m.x) < m.w) {
        if (here === none) { ys = [lo, hi]; here = []; }
        here.push(m);
        const u = (x - m.x) / m.w, tall = 0.8 * m.h * sqrt(1 - u * u);
        for (let y = m.y - tall; y < m.y + 1.1 * tall; y += tall) if (y > lo + 0.03 && y < hi - 0.03) ys.push(y);
      }
      rows.push(ys.length > 2 ? ys.sort((a, b) => a - b) : ys); near.push(here);
    }
    const across = (i) => line[i][1] - line[i + 1][1], along = (i) => line[i + 1][0] - line[i][0], middle = (bottom + top) / 2;
    for (let i = 0; i < last; i++) {
      const a = rows[i], b = rows[i + 1], p = part.size, q = p + a.length;
      let nx = across(i), nz = along(i), l = 1 / sqrt(nx * nx + nz * nz); nx *= l; nz *= l;
      for (let k = i; k < i + 2; k++) {
        const x = line[k][0], out = line[k][1], seen = out < middle ? inner : open;
        if (round) { const s = max(k - 1, 0), t = min(k, last - 1); nx = across(s) + across(t); nz = along(s) + along(t); l = 1 / sqrt(nx * nx + nz * nz); nx *= l; nz *= l; }
        for (const y of rows[k]) {
          let z = out, dx = 0, dy = 0, bad = rust;
          for (const m of near[k]) { const u = (x - m.x) / m.w, v = (y - m.y) / m.h, r = 1 - u * u - v * v; if (r > 0) { const d = 4 * m.deep * r; z -= m.deep * r * r; dx += d * u / m.w; dy += d * v / m.h; bad = max(bad, m.rust * r); } }
          part.pull[part.size] = k > i ? -0.002 : 0.002;
          point(x, y, z, nx - dx * nz, -dy * nz, nz, tint, seen, bad);
        }
      }
      for (let j = 0, k = 0; j + k < a.length + b.length - 2;) if (k === b.length - 1 || (j < a.length - 1 && a[j + 1] < b[k + 1])) { tri(p + j, q + k, p + j + 1); j++; } else { tri(p + j, q + k, q + k + 1); k++; }
    }
  }
  /** The same, lying: the outline's first number is the height, and the sheet runs from x = -to to `to`. */
  const lie = (line, to, look) => at(Rz(PI / 2), () => fold(line, -to, to, look));
  /** A flat convex piece at z. hole: it is one, and its normal looks down, out of the sun. */
  const flat = (ps, z, tint, open = 0.9, hole) => {
    const base = part.size;
    for (const [x, y] of ps) point(x, y, z, 0, hole ? -1 : 0, hole ? 0.2 : 1, tint, open, 0);
    for (let i = 2; i < ps.length; i++) tri(base, base + i - 1, base + i);
  };
  const patch = (x, y, w, h, z, tint, open) => flat([[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]], z, tint, open);
  /** A block with its middle at x, y, standing out to z, without its back; `below`: it is seen from below. */
  const block = (x, y, z, w, h, d, tint, below) => {
    const a = x - w / 2, b = x + w / 2;
    fold([[a, z - d], [a, z], [b, z], [b, z - d]], y - h / 2, y + h / 2, { tint, open: 0.85, inner: 0.6 });
    at([1, 0, 0, 0, 0, 0, below ? 1 : -1, 0, 0, below ? -1 : 1, 0, 0, x, y, z - d / 2, 1], () => patch(0, 0, w, d, h / 2, tint, 0.75));
  };

  /** The shadow of an upright bar at x, z on lying sheet with this outline; sun: where it comes from, seen from here. */
  const strip = (x, z, w, line, sun) => shadow(sun, () => {
    for (let i = 1; i < line.length; i++) {
      const base = part.size, k = sun[0] / sun[2];
      for (const [y, d] of [line[i - 1], line[i]]) for (const s of [-w / 2, w / 2]) point(x + s - k * (z - d), y, d + 0.0015, 0, 0, 1, PAINTED, d < -0.09 ? 0.55 : 0.85, 0);
      tri(base, base + 1, base + 2); tri(base + 1, base + 3, base + 2);
    }
  });

  /** Cuts a flat convex piece, n numbers x, y, x, y ... in `ps`, off at x = at, keeps what lies on `side` of it in `kept` and returns how many numbers that is. */
  const cut = (ps, n, at, side, kept) => {
    let m = 0, x = ps[n - 2], y = ps[n - 1], a = (x - at) * side;
    for (let i = 0; i < n; i += 2) {
      const u = ps[i], v = ps[i + 1], b = (u - at) * side;
      if (a * b < 0) { kept[m++] = at; kept[m++] = y + (v - y) * a / (a - b); }
      if (b >= 0) { kept[m++] = u; kept[m++] = v; }
      x = u; y = v; a = b;
    }
    return m;
  };
  const shapes = {}, bar = new Float64Array(8), some = new Float64Array(16), rest = new Float64Array(16); // the bars each letter is made of, cap height 1; letters this small need no cut corners
  const shape = (char) => shapes[char] ??= strokes(char).flatMap((all) => {
    const l = all.filter((p, i) => !i || i === all.length - 1 || hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 0.2);
    return l.slice(1).map(([c, d], i) => { const [a, b] = l[i], s = 0.08 / (hypot(c - a, d - b) || 1), u = (c - a) * s, v = (d - b) * s; return [a - u + v, b - v - u, c + u + v, d + v - u, c + u - v, d + v + u, a - u - v, b - v + u]; });
  });
  /** Letters `h` high, from x on with their foot at y, painted over the folds of `line`. */
  const write = (text, x, y, h, line) => {
    const wide = widths(text);
    let first = 1;
    for (let c = 0; c < text.length; c++) {
      while (first < line.length - 1 && line[first][0] < x - 0.1 * h) first++; // the fold this letter begins on
      for (const unit of shape(text[c])) {
        let from = Infinity, to = -Infinity;
        for (let i = 0; i < 8; i += 2) { const u = bar[i] = x + unit[i] * h; bar[i + 1] = y + unit[i + 1] * h; from = min(from, u); to = max(to, u); }
        for (let i = first; i < line.length && line[i - 1][0] < to; i++) {
          const [p, r] = line[i - 1], [q, e] = line[i]; if (q <= from) continue;
          const n = cut(some, cut(bar, 8, p, 1, some), q, -1, rest), slope = (e - r) / (q - p), base = part.size;
          for (let j = 0; j < n; j += 2) point(rest[j], rest[j + 1], r + slope * (rest[j] - p) + 0.002, -slope, 0, 1, INK, r < -0.03 ? 0.62 : 0.95, 0);
          for (let j = 2; j < n / 2; j++) tri(base, base + j - 1, base + j);
        }
      }
      x += (wide[c] + 0.32) * h;
    }
  };
  return { into, at, on, fold, lie, flat, patch, block, shadow, strip, write };
}
const long = (text, h) => widths(text).reduce((sum, w) => sum + w + 0.32, 0) * h;

/** Outline of trapezoid sheet, w wide with its middle at 0: `out` and `into` are how far out its crests and troughs lie, crest and slope shares of the pitch; without them it is a zigzag. */
function wave(w, pitch, out, into, crest, slope) {
  const n = Math.round(w / pitch), step = w / n, line = [[-w / 2, out]];
  for (let i = 0; i < n; i++) for (const [t, z] of crest ? [[crest / 2, out], [crest / 2 + slope, into], [1 - crest / 2 - slope, into], [1 - crest / 2, out]] : [[0.5, into], [1, out]]) line.push([-w / 2 + (i + t) * step, z]);
  if (crest) line.push([w / 2, out]);
  return line;
}
const oval = (x, y, w, h, n) => Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * 2 * PI, c = cos(a), s = sin(a); return [x + w / 2 * sign(c) * abs(c) ** 0.7, y + h / 2 * sign(s) * abs(s) ** 0.7]; });

const ON_TOP = [0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, H, 0, 1], UNDER = [0, 0, 1, 0, -1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 0, 1]; // x along the box, z up or down
const SIDES = [-1, 1].map((s) => mm(Ry(s * PI / 2), Tr(0, 0, W))), CORNERS = [1, -1].map((s) => Sc(s, 1, 1));
const SHEET = { open: 0.97, inner: 0.62 }, RAIL = { inner: 0.5 };
const CAMS = [[0.07, 0.11, 0.06], [2.53, 0.11, 0.06]], FIXED = [...CAMS, [0.75, 0.085, 0.035], [2.05, 0.085, 0.035]]; // what holds the bars of the doors: height, width and height of each piece
const sideOf = (L, fine) => (fine ? wave(2 * L - 0.33, 0.278, -0.01, -0.046, 0.26, 0.245) : wave(2 * L - 0.33, 0.278, -0.01, -0.046));
const endOf = (fine) => (fine ? wave(2 * W - 0.2, 0.25, -0.012, -0.058, 0.44, 0.072) : wave(2 * W - 0.2, 0.25, -0.012, -0.058));
const LEAF = [[0.152, -0.07], ...[0, 1, 2, 3, 4].flatMap((i) => { const y = 0.29 + i * 0.402; return [[y, -0.07], [y + 0.05, -0.106], [y + 0.18, -0.106], [y + 0.23, -0.07]]; }), [2.458, -0.07]]; // of a door
const ROUGH_LEAF = LEAF.filter((_, i) => i % 4 !== 3 || i > 20).map(([y, z], i) => [i % 3 === 2 ? y + 0.06 : y, z]);

/** All that is the same on containers of one kind, along z with the doors at +z, as [steel, what is painted, laid or fixed on it]. low: seen from below; hangs: over a gap; covered: with another on top. */
function build(tools, L, low, hangs, covered, fine) {
  const { into, at, on, fold, lie, flat, patch, block } = tools, steel = Part(6000), marks = Part(1500), small = L < 3.5;
  const hole = (x, y, w, h, z) => flat(oval(x, y, w, h, fine ? 8 : 4), z, DARK, 0.25, true);
  on(SIDE);
  for (const m of SIDES) at(m, () => {
    into(steel);
    if (!fine) fold(sideOf(L), 0.17, 2.53, SHEET);
    lie(fine ? [...(hangs ? [[0.174, -0.06], [0.018, -0.06]] : []), [0.018, -0.004], [0.166, -0.004], [0.174, -0.012], [0.174, -0.06]] : [[0, -0.004], [0.174, -0.004], [0.174, -0.05]], L - 0.16, RAIL);
    lie(fine ? [[2.53, -0.06], [2.53, -0.012], [2.538, -0.004], [2.584, -0.004], [2.592, -0.012], [2.592, -0.07]] : [[2.53, -0.05], [2.53, -0.004], [2.592, -0.004], [2.592, -0.1]], L - 0.16, RAIL);
    for (const corner of CORNERS) at(corner, () => {
      into(steel);
      fold(fine ? [[L - 0.165, -0.055], [L - 0.165, -0.004], [L - 0.014, -0.004], [L - 0.004, -0.014], [L - 0.004, -0.1], [L - 0.1, -0.1]] : [[L - 0.165, -0.004], [L - 0.004, -0.004], [L - 0.004, -0.1], [L - 0.112, -0.1]], 0.1, 2.5, {}, fine && [0.1, 2.5].map((y) => ({ x: L - 0.05, y, w: 0.4, h: 0.9, deep: 0, rust: 1 })));
      for (const y of [0, H - 0.118]) fold(fine ? [[L - 0.178, -0.01], [L - 0.178, 0], [L - 0.006, 0], [L, -0.006], [L, -0.162], [L - 0.01, -0.162]] : [[L - 0.178, 0], [L, 0], [L, -0.162]], y, y + 0.118, { rust: y ? 0.8 : 1.2 });
      into(marks);
      if (hangs && fine) { block(3.4, 0.055, 0.004, 0.2, 0.11, 0.02, 0x4b4540); block(3.4, 0.005, 0.1, 0.2, 0.01, 0.1, 0x4b4540); } // welded to the two below
      else if (low && fine) { block(L - 0.1, 0, 0.004, 0.11, 0.026, 0.02, 0x4b4540, true); block(L - 0.08, 0, 0.045, 0.02, 0.014, 0.05, 0x4b4540, true); } // the lock between two, with its lever
      for (const y of [0.06, H - 0.058]) { hole(L - 0.1, y, 0.085, 0.066, 0.001); at(mm(Tr(L, 0, 0), Ry(PI / 2)), () => hole(0.089, y, 0.066, 0.085, 0.001)); }
    });
    into(marks);
    if (small) for (const x of [-1.025, 1.025]) patch(x, 0.088, 0.36, 0.12, -0.002, DARK, 0.25); // for the forks of a truck
  });

  on(ROOF);
  if (!covered) at(ON_TOP, () => {
    into(steel);
    if (fine) fold([[0.02 - L, -0.006], ...wave(2 * L - 0.7, 0.36, -0.006, -0.026), [L - 0.02, -0.006]], 0.07 - W, W - 0.07, { open: 1, inner: 0.7 }); else patch(0, 0, 2 * L - 0.02, 2 * W - 0.1, -0.004, PAINTED, 1);
    for (const x of [-1, 1]) for (const y of [-1, 1]) { into(steel); patch(x * (L - 0.089), y * (W - 0.081), 0.178, 0.162, 0, PAINTED, 1); if (fine) { into(marks); hole(x * (L - 0.1015), y * (W - 0.089), 0.124, 0.064, 0.001); } }
  });
  on(UNDERSIDE);
  if (hangs) at(UNDER, () => { // plywood on cross members
    into(steel);
    for (let x = 0.2 - L; x < L - 0.2; x += fine ? 0.305 : 1.22) fold([[x, -0.15], [x, -0.02], [x + 0.05, -0.02], [x + 0.05, -0.15]], 0.06 - W, W - 0.06, { tint: 0x2c2b29, open: 0.6, inner: 0.3 });
    patch(0, 0, 2 * L - 0.2, 2 * W - 0.12, -0.15, 0x54432f, 0.3);
  });

  on(BACK);
  at(mm(Ry(PI), Tr(0, 0, L)), () => { // the closed end
    into(steel);
    if (!fine) fold(endOf(), 0.16, 2.5, SHEET);
    lie(fine ? [[0.018, -0.004], [0.16, -0.004], [0.168, -0.012], [0.168, -0.07]] : [[0, -0.004], [0.168, -0.004], [0.168, -0.062]], W - 0.1, RAIL);
    lie(fine ? [[2.49, -0.07], [2.49, -0.012], [2.498, -0.004], [2.584, -0.004], [2.592, -0.012], [2.592, -0.07]] : [[2.49, -0.062], [2.49, -0.004], [2.592, -0.004]], W - 0.1, RAIL);
    into(marks);
    if (!small) patch(0, 0.068, 1.03, 0.1, -0.002, DARK, 0.25); // for a trailer's gooseneck
  });

  on(DOORS);
  at(Tr(0, 0, L), () => { // the doors
    const x0 = 0.009, x1 = W - 0.112;
    into(steel);
    lie(fine ? [[0.018, -0.05], [0.132, -0.05], [0.14, -0.058], [0.14, -0.11]] : [[0, -0.05], [0.14, -0.05], [0.14, -0.11]], W - 0.1, RAIL);
    lie(fine ? [[2.47, -0.11], [2.47, -0.058], [2.478, -0.05], [2.584, -0.05], [2.592, -0.058], [2.592, -0.15]] : [[2.47, -0.11], [2.47, -0.05], [2.592, -0.05], [2.592, -0.15]], W - 0.1, RAIL);
    if (!fine) { lie(ROUGH_LEAF, x1, { open: 0.85, inner: 0.55 }); patch(0, 1.305, 0.02, 2.3, -0.068, 0x101010, 0.3); }
    else for (const m of CORNERS) at(m, () => {
      at(Tr((x0 + x1) / 2, 0, 0), () => lie(LEAF, (x1 - x0) / 2, { open: 0.85, inner: 0.55 }));
      if (low) return;
      for (const x of [x0, x1 - 0.06]) fold([[x, -0.1], [x, -0.069], [x + 0.06, -0.069], [x + 0.06, -0.106]], 0.152, 2.458, { open: 0.85, inner: 0.5 });
      for (const y of [0.38, 0.95, 1.65, 2.3]) { patch(1.09, y, 0.09, 0.075, -0.056, PAINTED, 0.8); fold([[1.1, -0.06], [1.108, -0.038], [1.132, -0.038], [1.14, -0.06]], y - 0.07, y + 0.07, { open: 0.8 }, null, true); } // hinges
    });
    for (const x of [-0.78, -0.2, 0.2, 0.78]) {
      if (!fine) { patch(x, 1.3, 0.04, 2.5, -0.03, BARS); continue; }
      const inside = abs(x) < 0.5, y = inside ? 1.3 : 1.12, to = sign(x) * (inside ? 1 : -1); // the handles lie across each other
      fold([[x - 0.017, -0.045], [x - 0.009, -0.019], [x + 0.009, -0.019], [x + 0.017, -0.045]], 0.05, 2.55, { tint: BARS }, null, true);
      for (const [v, w, h] of low ? CAMS : FIXED) block(x, v, -0.01, w, h, 0.055, IRON, low || v > 1.5);
      block(x, y, -0.008, 0.05, 0.08, 0.04, IRON, low); block(x + to * 0.26, y, -0.004, 0.5, 0.032, 0.014, BARS, low); block(x + to * 0.46, y + 0.01, -0.018, 0.045, 0.11, 0.05, IRON, low);
    }
    if (!fine) return;
    into(marks);
    patch(-0.47, 1.41, 0.2, 0.14, -0.067, ZINC); for (const y of [1.445, 1.415, 1.385]) patch(-0.47, y, 0.15, 0.012, -0.066, 0x2a2a2a); // the safety plate
    patch(-0.92, 2.3, 0.13, 0.13, -0.067, 0xd8a81c); flat([[-0.965, 2.255], [-0.875, 2.255], [-0.92, 2.34]], -0.066, 0x161412);
  });
  return [steel, marks];
}

/** The plain box behind the sheet that alone throws the shadow, from y = lo to hi; if `fine`, it has steps at the doors and shows round their leaves as the rubber seal. It reaches out to the corners, or light would shine through there; but not on doors in the sun, where it would shade them in steps. It lies well behind all of the sheet, dents and all, or from afar the two would fight for their place. */
function caster({ into, at, fold, patch }, L, lo, hi, sunny, fine) {
  const box = Part(100), look = { tint: DARK, open: 0.2 }, a = W - 0.14, b = W - 0.04, c = W - 0.098, d = L - 0.17, e = L - 0.04, f = L - 0.2, g = sunny ? L - 0.09 : e;
  const half = fine ? [[c, d], [c, g], [b, g], [b, f], [a, f], [a, -f], [b, -f], [b, -e], [c, -e], [c, 0.15 - L]] : [[W - 0.1, L - 0.16], [W - 0.1, 0.11 - L]], ring = [...half, ...half.map(([x, z]) => [-x, z]).reverse()];
  into(box); fold([...ring, ring[0]], lo, hi, look); at(ON_TOP, () => patch(0, 0, 2 * L - 0.1, 2 * W - 0.1, hi - H, DARK, 0.2));
  return box;
}

/** Dents, and streaks of rust from the top, for a wall that reaches from x = -to to `to`. */
function wounds(rand, age, to, dents, streaks) {
  const some = (n, make) => Array.from({ length: rand() * n * age + 0.5 | 0 }, make);
  return [...some(dents, () => ({ x: (rand() * 2 - 1) * (to - 0.6), y: 0.5 + rand() * 1.3, w: 0.2 + rand() * 0.45, h: 0.2 + rand() * 0.6, deep: 0.015 + rand() * 0.035, rust: rand() * 0.5 * age })),
    ...some(streaks, () => ({ x: (rand() * 2 - 1) * (to - 0.1), y: 2.55, w: 0.06 + rand() * 0.12, h: 0.3 + rand() * rand() * 1.9, deep: 0, rust: 0.35 + rand() * 0.5 }))];
}

/** quality: a row of quality.js. */
export function addContainers(g, quality) {
  const tools = Workshop(), { into, at, on, fold, shadow, strip, write } = tools, fine = quality.fine > 0, rich = quality.fine > 1, soft = quality.ao ? 0.6 : 1, // the ambient occlusion does part of the darkening
    kinds = {}, used = {}, ends = Part(3000), paints = Part(6000), cs = new Uint32Array(6000), ts = rich && new Float32Array(12000), front = endOf(true), DOOR = [[0, -0.07], [W, -0.07]];
  // A stock of beaten sides, from hardly to badly; containers of the same age share them, end for end and in other paint.
  const stock = {}, beaten = (L) => stock[L] ??= Array.from({ length: 4 }, (_, k) => { const side = Part(3000); into(side); on(SIDE); fold(sideOf(L, true), 0.17, 2.53, SHEET, wounds(rng(200 + k), 0.3 + k / 5, L - 0.2, 0.8 * L, 1.2 * L)); return side; });
  CONTAINERS.forEach((c, i) => {
    const rand = rng(100 + i), L = c.length / 2, low = c.y > 1, small = L < 3.5, k = used[c.color] = (used[c.color] ?? -1) + 1, shades = PAINT[c.color] ?? [c.color], paint = shades[k % shades.length];
    const covered = CONTAINERS.some((o) => o.y > c.y && hypot(o.x - c.x, o.z - c.z) < 0.1 && o.length === c.length), hangs = low && !CONTAINERS.some((o) => o.y < c.y && hypot(o.x - c.x, o.z - c.z) < 2);
    const out = L + 0.9, shut = (s) => hidden(c.x + s * c.sin * out, c.y + 1.3, c.z + s * c.cos * out), turn = rand() < 0.3 ? !shut(-1) && shut(1) : !shut(-1), yaw = c.yaw + (turn ? PI : 0), sun = [cos(yaw) * SUN.x - sin(yaw) * SUN.z, SUN.y, sin(yaw) * SUN.x + cos(yaw) * SUN.z]; // the doors go where there is room to open them
    const age = 0.25 + rand() * 0.75, wear = Array.from({ length: 8 }, () => rand() * 0.6 * age), bars = rand() < 0.6 ? ZINC : blend(paint, 0, 0.12), letters = blend((paint >> 8 & 255) > 0x7c ? 0x1c1c1c : WHITE, paint, 0.1 + 0.2 * age);
    const sheets = Array.from({ length: 12 }, () => { const t = 0.92 + rand() * 0.14; return blend(blend(0, paint, min(t, 1)), 0xffffff, t - 1); }), faded = blend(paint, 0xffffff, 0.04 + 0.08 * age);
    if (rand() < 0.4) sheets[rand() * 11 | 0] = blend(paint, rand() < 0.5 ? 0xffffff : 0x303030, 0.2); // one was replaced

    const under = ((paint >> 19 & 31) << 11 | (paint >> 10 & 63) << 5 | paint >> 3 & 31) / 65535;
    /** Paints a part and hands it over. own: it has rust of its own, and coordinate `own` runs along the box. way: -1 if it is turned end for end. */
    const show = (surface, { size, count, ps, ns, is, tint, open, rust, face, pull }, own, way = 1) => {
      for (let j = 0; j < size; j++) {
        const x = ps[j * 3], y = ps[j * 3 + 1], z = ps[j * 3 + 2], t = tint[j], near = low ? 0 : max(0, 1 - y / 1.5) ** 2;
        if (rich) {
          if (t === DARK) { ts[2 * j] = 1; ts[2 * j + 1] = 0; } else if (surface === 'stencil' && t !== PAINTED) { ts[2 * j] = under; ts[2 * j + 1] = 112.5 / 128; } else {
            const f = face[j] === SIDE && abs(ns[j * 3 + 2]) > 0.9 && own !== 0 ? (z > 0 ? DOORS : BACK) : face[j], along = f === SIDE ? (own === 0 ? (x + pull[j]) * way : -sign(x) * z) : f === ROOF ? z : f === BACK ? -x : x;
            ts[2 * j] = (along + 6.5) / 13; ts[2 * j + 1] = ((f === SIDE && small ? SHORT : f) * 16 + (age * 15.99 | 0) + 0.15 + 0.7 * y / H) / 128;
          }
        }
        let color = t, bad = rich ? 0 : own >= 0 ? rust[j] : rust[j] * wear[(x > 0) + 2 * (z > 0) + 4 * (y > 1)];
        if (t === PAINTED) {
          if (ns[j * 3 + 1] > 0.5 && y > H - 0.03) { color = faded; if (open[j] < 0.8) color = blend(color, DUST, 0.2 + 0.3 * age); else if (!rich) bad = max(bad, (sin(z * 1.7 + i) * sin(x * 2.3 + z * 0.6) - 0.35) * age); }
          else color = blend(sheets[(ps[j * 3 + (own ?? 2)] + L) / 1.12 | 0], DUST, age * near * 0.4);
          color = blend(color, RUST, min(bad, 1));
        } else if (t < 0) color = t === INK ? letters : t === BARS ? bars : blend(bars, 0, 0.2);
        if (rich && t === DARK && surface === 'container') color = 0x262422; // the rubber of the doors
        cs[j] = (1 - soft * (1 - open[j] * (1 - 0.5 * near))) * 255 << 24 | color;
      }
      g.set({ surface: SURFACE[surface], color: 0 }).pour(ps, ns, cs, size, is, count, ts);
    };

    g.in(mm(Tr(c.x, c.y, c.z), Ry(yaw)), () => {
      const sunny = sun[2] > 0.1, [steel, marks] = kinds[[L, low, hangs, covered]] ??= build(tools, L, low, hangs, covered, fine);
      g.casts(true); show('container', caster(tools, L, hangs ? 0.16 : 0, covered ? H : H - 0.07, sunny, fine)); g.casts(false);
      show('container', steel); show('stencil', marks);
      if (!fine) return;

      ends.size = ends.count = paints.size = paints.count = 0;
      const code = `${Array.from({ length: 3 }, () => 'BDHKQVWY'[rand() * 8 | 0]).join('')}X ${100000 + rand() * 899999 | 0} ${rand() * 10 | 0}`; // real ones end their letters with U, J or Z
      const side = kinds[L] ??= sideOf(L, true), walls = beaten(L), word = c.text;
      on(SIDE);
      for (const m of SIDES) at(m, () => {
        const end = rand() * 2 | 0;
        g.in(mm(m, CORNERS[end]), () => show('container', walls[min(max((age - 0.25) * 5 + rand() * 3 - 1.5, 0), 3) | 0], 0, 1 - 2 * end));
        into(paints);
        if (word) write(word, -long(word, 0.5) / 2, 1, 0.5, side); else if (rand() < (low ? 0.2 : 0.4)) write(code, L - 0.45 - long(code, 0.1), 2.3, 0.1, side);
      });
      on(BACK);
      at(mm(Ry(PI), Tr(0, 0, L)), () => {
        const marks = wounds(rand, age, W - 0.1, 1.5, 4), lee = -sun[0] / -sun[2] * 0.046; // how far the shadow of a fold reaches
        into(ends); fold(front, 0.16, 2.5, SHEET, marks);
        into(paints);
        if (sun[2] < -0.1) shadow([-sun[0], sun[1], -sun[2]], () => {
          for (let j = 2; j < front.length - 2; j += 4) { const [[p, z], [q]] = [front[j], front[j + 1]], u = lee > 0 ? max(p, front[j + 2][0] - lee) : p, v = lee > 0 ? q : min(q, front[j - 1][0] - lee); if (v > u) fold([[u, z + 0.0015], [v, z + 0.0015]], 0.16, 2.5, { open: 0.62 }, marks); }
        });
      });
      on(DOORS);
      at(Tr(0, 0, L), () => {
        into(paints);
        if (sunny && !low) { for (const x of [-0.78, -0.2, 0.2, 0.78]) strip(x, -0.03, 0.036, LEAF, sun); strip(sign(sun[0]) * (W - 0.06), -0.01, 0.1, [[0.152, -0.069], [2.458, -0.069]], sun); } // of the bars and of the post
        [code.slice(0, 4), code.slice(5), small ? '22G1' : '42G1'].forEach((line, row) => write(line, 0.25, 2.365 - row * 0.1, 0.07, DOOR)); // between two bars
        if (!low && rand() < 0.4) { write(`MAX ${small ? 24000 : 30480} KG`, 0.25, 1.828, 0.046, DOOR); write(`TARE ${(small ? 2180 : 3680) + (rand() * 20 | 0) * 10} KG`, 0.25, 1.75, 0.046, DOOR); }
      });
      show('container', ends, 2); show('stencil', paints, 2);
    });
  });
}
