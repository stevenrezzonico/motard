// Asphalt: worn stones of 4 to 12 mm in dark bitumen. See textures.js for what a recipe is.
import { N, dots, noise } from '../noise.js';

export default {
  seed: 11, bump: 1.3, tone: [74, 104], rough: [0.96, -0.24, 0], // bump: a little over true (1.1) to stay crisp close up
  fill(h, t, rand) {
    noise(h, N, 256, 256, 0.3, rand);
    dots(52000, 0.7, 2.1, rand, (i, rise, k) => {
      const top = 0.45 + 0.4 * k, up = rise * 1.7 < top ? rise * 1.7 : top; // worn flat, some standing higher
      if (up > h[i]) { h[i] = up; t[i] = up * (0.28 + 0.62 * k * k * k); } // the odd one is nearly white
    });
    noise(t, N, 5, 5, 0.08, rand); noise(t, N, 21, 21, 0.1, rand); // here more bitumen, there more stone
  },
};
