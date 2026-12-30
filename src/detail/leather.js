// Leather that has seen some seasons: pebbled grain, soft creases, and polish on what stands out; a texel is 0.5 mm. See textures.js for what a recipe is.
// The creases run along U, which is round the body and the limbs. The tone field is 0 on sound leather and -1 in a crack: the print on the back breaks there.
import { N, noise } from '../noise.js';

const { abs, max, min } = Math;

export default {
  seed: 83, bump: 0.9, tone: [245, 215], rough: [0.47, -0.06, -0.3],
  fill(h, t, rand) {
    const fold = new Float32Array(N * N), slack = new Float32Array(N * N);
    noise(fold, N, 5, 12, 1, rand); noise(fold, N, 13, 29, 0.5, rand); // a crease lies where this passes 0
    noise(slack, N, 3, 4, 1.9, rand); // how much there is of it
    noise(t, N, 26, 58, 1, rand); noise(t, N, 90, 90, 0.4, rand); // and so for the cracks
    noise(h, N, 210, 210, 0.27, rand);
    for (let i = 0; i < h.length; i++) {
      const loose = max(0, min(1, slack[i] + 0.55)), puff = min(abs(fold[i]), 0.25);
      h[i] += loose * 4 * puff;
      t[i] = -max(0, 1 - abs(t[i]) * 11) * max(0, min(0.9, slack[i] * 1.3 + 0.1)) + slack[i] * 0.04;
    }
  },
};
