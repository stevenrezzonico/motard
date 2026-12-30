// The treads of three used car tyres lying on each other, a third of the tile each; the middle one was painted once. V must run up the stack from the ground.
// See textures.js for what a recipe is.
import { N, dots, noise } from '../noise.js';

const { abs, floor, max, min } = Math;
const TEXEL = 0.57 / N, WIDE = 0.19; // metres
// per tyre: its grooves round the crown (metres from the middle), blocks per tile, how far the cuts between them lean
const TYRES = [[[0.019, 0.051], 18, 1.1], [[0, 0.036], 22, -0.7], [[0.012, 0.045], 15, 1.9]];

export default {
  seed: 43, bump: 1.1, tone: [184, 146], rough: [0.84, 0, 0.1],
  fill(h, t, rand) {
    const worn = new Float32Array(N * N);
    for (const [p, a] of [[5, 0.5], [13, 0.5], [40, 0.35], [110, 0.2]]) noise(worn, N, p, p, a, rand);
    noise(t, N, 90, 90, 0.16, rand); noise(t, N, 9, 9, 0.2, rand);
    for (let y = 0; y < N; y++) {
      const up = (y + 0.5) * TEXEL, k = floor(up / WIDE), d = up - (k + 0.5) * WIDE, off = abs(d), [[inner, outer], blocks, lean] = TYRES[k], shoulder = off > outer;
      const round = max(0, min(1, 5 - 900 * min(abs(off - inner), abs(off - outer)))), here = min(1, max(0, 22 - 250 * off)); // here: nothing where one tyre ends and the next begins
      const step = blocks / N, from = (d * lean + (off > inner && !shoulder ? 0.02 : 0)) * blocks + 100, thin = shoulder ? 0.76 : 0.86, depth = shoulder ? 0.9 : 0.6;
      for (let x = 0; x < N; x++) {
        const i = y * N + x, at = from + x * step, cut = min(1, max(0, (abs(at - floor(at) - 0.5) * 2 - thin) * 9)), deep = max(round, cut * depth) * here, w = worn[i];
        h[i] -= deep;
        if (k !== 1) t[i] += deep * (max(0, w + 0.1) * 0.9 - 0.75); // dust lies in some of the grooves
        else t[i] += w + off * 4.5 - cut * 0.1 > 0.3 ? -0.9 : 0.35 - deep; // paint, gone first from the shoulders
      }
    }
    dots(1500, 0.7, 1.6, rand, (i, rise, k) => { t[i] += (k - 0.4) * 0.3; }); // grit
  },
};
