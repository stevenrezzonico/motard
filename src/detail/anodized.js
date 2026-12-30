// Cast or bead-blasted metal, dyed or painted thin; a texel is 0.2 to 0.4 mm. See textures.js for what a recipe is.
// The tone field is grime: oily dust, which stays in the low spots, and is rubbed off where hands and boots pass.
import { N, dots, noise, scratches } from '../noise.js';

const { max, min } = Math;

export default {
  seed: 53, bump: 0.34, tone: [218, -46], rough: [0.4, -0.05, 0.4],
  fill(h, t, rand) {
    noise(h, N, 256, 256, 0.55, rand); noise(h, N, 128, 128, 0.5, rand); noise(h, N, 50, 50, 0.2, rand); // the grain of the mould
    noise(t, N, 4, 4, 0.8, rand); noise(t, N, 13, 13, 0.6, rand); noise(t, N, 40, 40, 0.3, rand);
    for (let i = 0; i < t.length; i++) t[i] = max(0, min(1, 0.32 + t[i] - h[i] * 0.45));
    scratches(120, 6, 70, 1.5, 0.3, rand, (i, share, k) => { h[i] -= share * k * 0.35; t[i] -= t[i] * share * k; });
    dots(70, 0.9, 2.6, rand, (i, rise) => { h[i] -= rise * 0.5; t[i] = max(-0.35, t[i] - rise * 1.4); }); // chips down to the bare metal
  },
};
