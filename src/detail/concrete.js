// Concrete cast against boards: the marks of the form, its ties, air holes, rain streaks, and dirt above each joint. See textures.js for what a recipe is.
import { N, WRAP, dots, noise } from '../noise.js';

const { abs, exp, min } = Math;

export default {
  seed: 23, bump: 2.6, tone: [172, 60], rough: [0.9, 0, -0.12],
  fill(h, t, rand) {
    for (const [p, a] of [[3, 0.3], [8, 0.3], [23, 0.24], [90, 0.2]]) noise(t, N, p, p, a, rand);
    noise(t, N, 46, 2, 0.2, rand); // rain streaks
    noise(h, N, 170, 170, 0.12, rand); noise(h, N, 9, 9, 0.25, rand);
    const board = Array.from({ length: 4 }, () => (rand() - 0.5) * 0.12), half = N / 2, joint = (v) => v === 0 || v === half - 1;
    for (let y = 0; y < N; y++) { // four boards; v runs upwards on a wall, so the dirt is thickest at its foot
      const j = y + half / 2, dirt = 0.34 * exp(-min(y / 38, (N - 1 - y) / 7));
      for (let x = 0; x < N; x++) {
        const i = y * N + x, k = x + half / 2;
        t[i] += board[(j & half) / half * 2 + (k & half) / half] - dirt;
        if (joint(j & half - 1) || joint(k & half - 1)) { h[i] -= 0.4; t[i] -= 0.2; }
      }
    }
    for (let k = 0; k < 16; k++) { // ties, and the rust and water that run down from them
      const cx = 64 + (k & 3) * 128, cy = 64 + (k >> 2) * 128, long = 30 + 60 * rand();
      for (let y = -long | 0; y < 4; y++) for (let x = -3; x < 4; x++) {
        const i = ((cy + y) & WRAP) * N + cx + x, d = x * x + y * y;
        if (d < 12) { h[i] -= 0.5 * (1 - d / 12); t[i] -= 0.4 * (1 - d / 12); } else if (y < 0) t[i] -= 0.2 * (1 + y / long) * (1 - abs(x) / 4);
      }
    }
    dots(700, 0.7, 1.9, rand, (i, rise) => { h[i] -= rise * 0.5; t[i] -= rise * 0.35; }); // air holes
    dots(5000, 0.8, 1.6, rand, (i, rise, k) => { t[i] += (k - 0.5) * 0.24; });
  },
};
