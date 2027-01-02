// The ground of the lot: one flat sheet from wall to wall, with holes where the bowls, pools and pits are, and finer where terrain.js has hills or earth.
import { triangulate } from './builder.js';
import { mat } from './look.js';
import { DECK, HOLES, outline } from './park.js';
import { LOT } from './map.js';
import { HILLY, bends, land, rise } from './terrain.js';
import { cloud } from './textures.js';

const { max, min, round, floor, ceil, sqrt } = Math;

// Grid lines of the ground in metres, the same along x and z, so nothing can crack. The land outside is in horizon.js.
const STEP = 5, HALF = LOT / STEP, GRID = Array.from({ length: 2 * HALF + 1 }, (_, i) => (i - HALF) * STEP);
const OFF = 0.004; // metres a flat triangle may lie beside the ground the wheels feel
/** Into how many parts a square of the grid is cut each way: 1, 2, 4 ... 16. */
const parts = (c, r) => { const k = bends((GRID[c - 1] + GRID[c]) / 2, (GRID[r - 1] + GRID[r]) / 2, STEP / 2 + 0.5); return min(16, 2 ** max(0, ceil(Math.log2(STEP * sqrt(k / (8 * OFF)) || 1)))); };

export function addGround(g) {
  const n = GRID.length, is = [], stain = (x, z, k) => cloud(x, z, k) - 0.5;
  const byte = (v, tint) => round(255 * tint * (1.055 * min(1, v) ** (1 / 2.4) - 0.055)); // linear to sRGB
  const point = (x, z) => { // broad stains hide the texture's repeat
    const v = 0.95 + stain(x, z, 1.6) * 0.34 + stain(x, z, 5) * 0.16, y = rise(x, z), l = 1 / sqrt(1 + land.x ** 2 + land.z ** 2);
    g.set(mat('asphalt', (byte(v, 1) << 16) | (byte(v, 0.995) << 8) | byte(v * 1.01, 0.975))).emit([[x, y, z]], [[-land.x * l, l, -land.z * l]], [[0, 0]], []);
  };
  const cuts = []; // the squares a hole reaches into, first and last line of the grid
  for (const h of HOLES) {
    const cut = DECK[h.name], line = (v, up) => (up ? ceil((v + cut) / STEP) : floor((v - cut) / STEP)) + HALF, k = { holes: [h], c0: line(h.x0), c1: line(h.x1, true), r0: line(h.z0), r1: line(h.z1, true) };
    for (let o; (o = cuts.findIndex((q) => q.c0 < k.c1 && q.c1 > k.c0 && q.r0 < k.r1 && q.r1 > k.r0)) >= 0;) { // holes that share a square are cut out together
      const [q] = cuts.splice(o, 1);
      k.holes.push(...q.holes); k.c0 = min(k.c0, q.c0); k.c1 = max(k.c1, q.c1); k.r0 = min(k.r0, q.r0); k.r1 = max(k.r1, q.r1);
    }
    cuts.push(k);
  }
  const fine = HILLY ? GRID.map((_, r) => GRID.map((_, c) => (r && c ? parts(c, r) : 1))) : null, at = (c, r) => fine[r]?.[c] || 1, rough = [];
  for (const z of GRID) for (const x of GRID) point(x, z);
  for (let r = 1; r < n; r++) for (let c = 1; c < n; c++) {
    if (cuts.some((k) => c > k.c0 && c <= k.c1 && r > k.r0 && r <= k.r1)) continue;
    if (fine && max(at(c, r), at(c - 1, r), at(c + 1, r), at(c, r - 1), at(c, r + 1)) > 1) { rough.push([c, r]); continue; }
    const i = (r - n) * n + c; // counted back from the next vertex
    is.push(i - 1, i, i - n, i - 1, i - n, i - n - 1);
  }
  g.emit([], [], [], is);
  for (const [c, r] of rough) patch(c, r);
  for (const { holes, c0, c1, r0, r1 } of cuts) { // round a hole: from the points of the grid to its edge
    const ring = [];
    for (let c = c0; c < c1; c++) ring.push([GRID[c], GRID[r0]]);
    for (let r = r0; r < r1; r++) ring.push([GRID[c1], GRID[r]]);
    for (let c = c1; c > c0; c--) ring.push([GRID[c], GRID[r1]]);
    for (let r = r1; r > r0; r--) ring.push([GRID[c0], GRID[r]]);
    const { v, t } = triangulate(ring, holes.map((h) => outline(h, DECK[h.name])));
    for (const [x, z] of v) point(x, z);
    g.emit([], [], [], t.map((i) => i - v.length));
  }

  /** One square of hilly ground. Its edges are cut as fine as the finer of the two squares that meet there, so that these share all their points. */
  function patch(c, r) {
    const m = max(2, at(c, r)), size = STEP / m, x0 = GRID[c - 1], z0 = GRID[r - 1], all = [], tris = [], add = (x, z) => all.push([x, z]) - 1;
    const tri = (a, b, d) => { const [p, q, s] = [all[a], all[b], all[d]]; tris.push(...((q[1] - p[1]) * (s[0] - p[0]) - (q[0] - p[0]) * (s[1] - p[1]) > 0 ? [a, b, d] : [a, d, b])); };
    const inner = Array.from({ length: m - 1 }, (_, j) => Array.from({ length: m - 1 }, (_, i) => add(x0 + (i + 1) * size, z0 + (j + 1) * size)));
    for (let j = 1; j < m - 1; j++) for (let i = 1; i < m - 1; i++) { const [a, b, d, e] = [inner[j - 1][i - 1], inner[j - 1][i], inner[j][i - 1], inner[j][i]]; tri(a, b, e); tri(a, e, d); }
    for (const [near, place, row] of [
      [at(c, r - 1), (t) => [x0 + t * STEP, z0], inner[0]], [at(c, r + 1), (t) => [x0 + t * STEP, z0 + STEP], inner.at(-1)],
      [at(c - 1, r), (t) => [x0, z0 + t * STEP], inner.map((line) => line[0])], [at(c + 1, r), (t) => [x0 + STEP, z0 + t * STEP], inner.map((line) => line.at(-1))],
    ]) { // the gap between an edge and the row of points next to it
      const k = max(at(c, r), near), edge = Array.from({ length: k + 1 }, (_, i) => add(...place(i / k)));
      for (let a = 0, b = 0; a < k || b < m - 2;) if (b === m - 2 || (a < k && (a + 1) / k <= (b + 2) / m)) { tri(edge[a], edge[a + 1], row[b]); a++; } else { tri(edge[a], row[b + 1], row[b]); b++; }
    }
    for (const [x, z] of all) point(x, z);
    g.emit([], [], [], tris.map((i) => i - all.length));
  }
}
