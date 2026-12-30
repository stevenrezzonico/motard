// The ground of the lot: one flat sheet from wall to wall.
import { mat } from './look.js';
import { createClouds } from './textures.js';

const { min, round } = Math, UP = [0, 1, 0];

// Grid lines of the ground in metres, the same along x and z, so nothing can crack. The land outside is in horizon.js.
const GRID = Array.from({ length: 65 }, (_, i) => (i - 32) * 5);

export function addGround(g) {
  const { size, data } = createClouds(), n = GRID.length, is = [];
  const stain = (x, z, k) => data[((z * k) & (size - 1)) * size + ((x * k) & (size - 1))] / 255 - 0.5;
  const byte = (v, tint) => round(255 * tint * (1.055 * min(1, v) ** (1 / 2.4) - 0.055)); // linear to sRGB
  for (const z of GRID) for (const x of GRID) { // broad stains hide the texture's repeat
    const v = 0.95 + stain(x, z, 1.6) * 0.34 + stain(x, z, 5) * 0.16;
    g.set(mat('asphalt', (byte(v, 1) << 16) | (byte(v, 0.995) << 8) | byte(v * 1.01, 0.975))).emit([[x, 0, z]], [UP], [[0, 0]], []);
  }
  for (let r = 1; r < n; r++) for (let c = 1; c < n; c++) {
    const i = (r - n) * n + c; // counted back from the next vertex
    is.push(i - 1, i, i - n, i - 1, i - n, i - n - 1);
  }
  g.emit([], [], [], is);
}
