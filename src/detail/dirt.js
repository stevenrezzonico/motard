// Dry earth of a track: fine soil pressed flat in some places and crumbled in others, with clods and small stones. See textures.js for what a recipe is.
import { N, dots, noise } from '../noise.js';

export default {
  seed: 83, bump: 2.6, tone: [128, 100], rough: [0.94, 0.04, 0.02],
  fill(h, t, rand) {
    for (const [cells, high] of [[6, 0.5], [14, 0.45], [37, 0.3], [90, 0.2], [230, 0.14]]) noise(h, N, cells, cells, high, rand);
    for (let i = 0; i < N * N; i++) t[i] = 0.42 + 0.55 * h[i]; // what lies high is dry and light
    dots(9000, 1.2, 7, rand, (i, rise, k) => { // clods; the smaller ones lie in the hollows
      const up = Math.min(0.34, rise * (0.2 + 0.3 * k));
      if (up > 0.02) { h[i] += up * 0.8; t[i] += (k - 0.35) * 0.4 * Math.min(1, rise * 3); }
    });
    dots(700, 1.5, 5, rand, (i, rise, k) => { h[i] += 0.3 * Math.min(0.5, rise); if (rise > 0.15) t[i] = 0.55 + 0.6 * k; }); // stones
  },
};
