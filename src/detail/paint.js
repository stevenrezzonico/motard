// Lacquer and glossy plastic after a day's ride; a texel is about 0.6 mm. See textures.js for what a recipe is.
// The tone field is dirt: 0 clean, 1 dusty. It shows in the roughness: a black panel has no colour to lose.
import { N, dots, noise, scratches } from '../noise.js';

const { max, min } = Math;

export default {
  seed: 73, bump: 0.12, tone: [250, -30], rough: [0.3, 0, 0.55],
  fill(h, t, rand) {
    noise(h, N, 56, 56, 0.5, rand); noise(h, N, 100, 100, 0.2, rand); // orange peel, waves of 3 to 6 mm
    for (const [p, q, a] of [[3, 4, 0.7], [8, 6, 0.45], [13, 17, 0.35], [29, 22, 0.25], [51, 64, 0.2]]) noise(t, N, p, q, a, rand); // dust, and where a sleeve wiped it off
    for (let i = 0; i < t.length; i++) t[i] = max(0, min(0.7, 0.14 + t[i] * 0.8));
    scratches(420, 20, 150, 3.2, 1.5, rand, (i, share, k) => { t[i] += (0.6 - t[i]) * share * k * k * 0.5; }); // swirls of the wash
    scratches(45, 15, 120, 1, 0.3, rand, (i, share, k) => { h[i] -= share * k; t[i] += (0.9 - t[i]) * share * k; });
    dots(50, 3, 10, rand, (i, rise, k) => { const r = rise + h[i] * 1.6; if (r > 0) t[i] = max(t[i], k * (r < 0.3 ? min(r * 6, 1) * 0.4 : 0.12)); }); // dried drops keep their rim
    dots(1300, 0.7, 1.5, rand, (i, rise, k) => { t[i] = max(t[i], rise * k * k); }); // grit
  },
};
