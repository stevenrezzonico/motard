// Rubber and moulded plastic after some weeks outside; a texel is 0.2 to 0.3 mm. See textures.js for what a recipe is.
// The tone field is dust: 0 clean, 1 grey with it. It dulls the surface more than it lightens it, and lies in the pores and scuffs.
import { N, dots, noise, scratches } from '../noise.js';

const { max, min } = Math;

export default {
  seed: 37, bump: 0.55, tone: [214, 41], rough: [0.72, 0, 0.24],
  fill(h, t, rand) {
    noise(h, N, 200, 200, 0.75, rand); // the grain of the mould
    noise(t, N, 5, 5, 0.6, rand); noise(t, N, 16, 16, 0.5, rand); noise(t, N, 60, 60, 0.4, rand);
    for (let i = 0; i < t.length; i++) t[i] = max(0, min(0.85, 0.3 + t[i] * 0.8 - h[i] * 0.25));
    dots(260, 0.9, 2.4, rand, (i, rise) => { h[i] -= rise * 0.8; t[i] = min(0.95, t[i] + rise * 0.4); }); // pores
    scratches(160, 8, 90, 3.2, 0.6, rand, (i, share, k) => { h[i] -= share * k * 0.4; t[i] += (0.95 - t[i]) * share * k * 0.7; });
  },
};
