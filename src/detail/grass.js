// Rough grass seen from above: blades lying in every direction over thatch, and clover. Only small things, so that nobody knows a patch of it again four metres on. See textures.js for what a recipe is.
import { N, dots, noise, scratches } from '../noise.js';

export default {
  seed: 61, bump: 0.5, tone: [186, 120], rough: [0.93, 0.05, 0.05],
  fill(h, t, rand) {
    noise(t, N, 18, 18, 0.16, rand); noise(t, N, 47, 47, 0.45, rand); noise(t, N, 128, 128, 0.7, rand);
    dots(900, 2, 4, rand, (i, rise, k) => { t[i] += (k - 0.6) * rise * 0.5; });
    scratches(26000, 5, 14, 3.2, 0.25, rand, (i, cover, k) => { h[i] = Math.max(h[i], cover * k); t[i] += ((k - 0.45) * 1.15 - t[i] * 0.7) * cover; });
  },
};
