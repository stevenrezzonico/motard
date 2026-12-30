// Chain-link mesh, one tile is 8 by 8 openings of 7 cm: a sheet with holes. See textures.js for what a recipe is.
import { N, noise } from '../noise.js';

const { abs, max, sqrt } = Math;
const THICK = 1.9; // half a wire, in texels of 1.1 mm: a little stouter than real, or four samples a pixel would lose it

export default {
  seed: 101, bump: 1, tone: [205, 60], rough: [0.4, 0.04, 0.06],
  fill(h, t, rand, there) {
    noise(t, N, 16, 16, 0.7, rand); noise(t, N, 128, 128, 0.4, rand); // patches of dull zinc
    const off = (v) => abs((v & 63) - 32) * Math.SQRT1_2; // from the middle of the nearest wire of one way
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, d = Math.min(off(x + y), off(x - y));
      h[i] = sqrt(max(0, THICK * THICK - d * d));
      there[i] = 0.49 * max(0, Math.min(1, THICK + 0.5 - d)); // below a half: the passes that only know yes or no leave it out
    }
  },
};
