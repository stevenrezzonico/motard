// Knitted stretch cloth: fine ribs along U, each a row of loops; a texel is under 0.1 mm. See textures.js for what a recipe is.
import { N, noise } from '../noise.js';

const { abs, sin, PI } = Math;

export default {
  seed: 89, bump: 0.55, tone: [170, 75], rough: [0.98, 0, -0.06],
  fill(h, t, rand) {
    const rib = Float32Array.from({ length: 32 }, (_, y) => abs(sin((y + 8.5) / 16 * PI))), loop = Float32Array.from({ length: 16 }, (_, x) => 0.5 + 0.5 * sin((x + 0.5) / 8 * PI));
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = t[y * N + x] = rib[y & 31] * (0.72 + 0.28 * loop[(x + (y & 16 ? 8 : 0) + (y & 15) / 2) & 15]);
    noise(t, N, 12, 12, 0.3, rand);
  },
};
