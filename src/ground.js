// The ground of the lot: one flat sheet from wall to wall, with holes where the bowl and the void are.
import { triangulate } from './builder.js';
import { mat } from './look.js';
import { DECK, HOLES, outline } from './park.js';
import { createClouds } from './textures.js';

const { min, round, floor, ceil } = Math, UP = [0, 1, 0];

// Grid lines of the ground in metres, the same along x and z, so nothing can crack. The land outside is in horizon.js.
const STEP = 5, HALF = 32, GRID = Array.from({ length: 2 * HALF + 1 }, (_, i) => (i - HALF) * STEP);

export function addGround(g) {
  const { size, data } = createClouds(), n = GRID.length, is = [];
  const stain = (x, z, k) => data[((z * k) & (size - 1)) * size + ((x * k) & (size - 1))] / 255 - 0.5;
  const byte = (v, tint) => round(255 * tint * (1.055 * min(1, v) ** (1 / 2.4) - 0.055)); // linear to sRGB
  const point = (x, z) => { // broad stains hide the texture's repeat
    const v = 0.95 + stain(x, z, 1.6) * 0.34 + stain(x, z, 5) * 0.16;
    g.set(mat('asphalt', (byte(v, 1) << 16) | (byte(v, 0.995) << 8) | byte(v * 1.01, 0.975))).emit([[x, 0, z]], [UP], [[0, 0]], []);
  };
  const cuts = HOLES.map((h) => { // the squares a hole reaches into, first and last line of the grid
    const cut = DECK[h.name], line = (v, up) => (up ? ceil((v + cut) / STEP) : floor((v - cut) / STEP)) + HALF;
    return { h, c0: line(h.x0), c1: line(h.x1, true), r0: line(h.z0), r1: line(h.z1, true) };
  });
  for (const z of GRID) for (const x of GRID) point(x, z);
  for (let r = 1; r < n; r++) for (let c = 1; c < n; c++) {
    if (cuts.some((k) => c > k.c0 && c <= k.c1 && r > k.r0 && r <= k.r1)) continue;
    const i = (r - n) * n + c; // counted back from the next vertex
    is.push(i - 1, i, i - n, i - 1, i - n, i - n - 1);
  }
  g.emit([], [], [], is);
  for (const { h, c0, c1, r0, r1 } of cuts) { // round a hole: from the points of the grid to its edge
    const ring = [];
    for (let c = c0; c < c1; c++) ring.push([GRID[c], GRID[r0]]);
    for (let r = r0; r < r1; r++) ring.push([GRID[c1], GRID[r]]);
    for (let c = c1; c > c0; c--) ring.push([GRID[c], GRID[r1]]);
    for (let r = r1; r > r0; r--) ring.push([GRID[c0], GRID[r]]);
    const { v, t } = triangulate(ring, [outline(h, DECK[h.name])]);
    for (const [x, z] of v) point(x, z);
    g.emit([], [], [], t.map((i) => i - v.length));
  }
}
