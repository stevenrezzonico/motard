// Brushed metal that is handled and scrubbed, the lines along U; a texel is about 0.6 mm. See textures.js for what a recipe is.
// The tone field is wear: 0 clean, up to 1 where fingers, oil and dried water left their film. It shows in the roughness, hardly in the colour.
import { N, dots, noise, scratches } from '../noise.js';

const { max, min } = Math;

export default {
  seed: 41, bump: 0.3, tone: [240, -46], rough: [0.3, 0.12, 0.36],
  fill(h, t, rand) {
    noise(t, N, 3, 4, 0.7, rand); noise(t, N, 9, 7, 0.6, rand); noise(t, N, 28, 40, 0.3, rand); // smudges of 1 to 10 cm
    noise(h, N, 4, 256, 0.4, rand); noise(h, N, 12, 512, 0.5, rand); // the brushing
    for (let i = 0; i < t.length; i++) t[i] = max(0, min(0.75, 0.24 + t[i] * 1.1 + h[i] * 0.12));
    dots(40, 3, 9, rand, (i, rise, k) => { t[i] = max(t[i], k * (rise < 0.3 ? min(rise * 6, 1) * 0.5 : 0.25)); }); // dried drops keep their rim
    scratches(400, 8, 70, 0.5, 0.2, rand, (i, share, k) => { t[i] += (0.55 - t[i]) * share * k * 0.7; });
    scratches(70, 20, 190, 1.2, 0.3, rand, (i, share, k) => { h[i] -= share * k * k * 0.7; t[i] += (0.8 - t[i]) * share * k; }); // deeper ones
  },
};
