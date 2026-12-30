// A concrete road block after years outside: rain streaks, air holes, hairline cracks, and the black lines of whatever rubbed along it. See textures.js for what a recipe is.
import { N, dots, noise, scratches } from '../noise.js';

export default {
  seed: 41, bump: 2.4, tone: [212, 70], rough: [0.9, 0, -0.08],
  fill(h, t, rand) {
    for (const [p, a] of [[4, 0.3], [11, 0.35], [37, 0.25], [120, 0.22]]) noise(t, N, p, p, a, rand);
    noise(t, N, 90, 3, 0.3, rand); noise(t, N, 200, 7, 0.16, rand); // rain streaks
    noise(h, N, 170, 170, 0.07, rand); noise(h, N, 40, 40, 0.12, rand); noise(h, N, 9, 9, 0.3, rand);
    dots(330, 0.7, 1.9, rand, (i, rise) => { h[i] -= rise * 0.6; t[i] -= rise * 0.5; }); // air holes
    dots(90, 3, 11, rand, (i, rise, k) => { if (rise + h[i] > 0.35) t[i] += (k - 0.6) * 0.35; }); // splashes, and where the skin came off
    scratches(46, 30, 300, 0.09, 0.2, rand, (i, share, k) => { for (let w = 0; w < 1 + k * 3; w++) t[(i + w * N) & (N * N - 1)] -= share * k * k * 0.5; });
    scratches(3, 90, 260, 0.4, 1.4, rand, (i, share) => { const j = (i & (N - 1)) * N + (i >> 9); h[j] -= share * 0.3; t[j] -= share * 0.45; }); // cracks run up and down
  },
};
