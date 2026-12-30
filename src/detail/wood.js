// Weathered plywood, one sheet per tile, the grain along U: joints through the middle of the tile, rows of screws, growth rings, cracks. See textures.js for what a recipe is.
import { N, WRAP, dots, noise, scratches } from '../noise.js';

const { PI, exp, min, sin } = Math, HALF = N / 2;

export default {
  seed: 71, bump: 1.1, tone: [196, 62], rough: [0.82, 0.03, -0.1],
  fill(h, t, rand) {
    const rings = new Float32Array(N * N);
    noise(rings, N, 2, 4, 1, rand); noise(rings, N, 5, 13, 0.24, rand);
    noise(t, N, 6, 100, 0.3, rand); noise(t, N, 14, 256, 0.4, rand); noise(t, N, 4, 3, 0.4, rand);
    const edge = Float32Array.from(rings.subarray(0, N), (_, k) => 0.3 * exp(-min(k + HALF & WRAP, WRAP - k - HALF & WRAP) / 6)); // darker towards a joint
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const i = y * N + x, ring = sin((y / N * 5 + rings[i] * 3) * 2 * PI); // a log peeled like a roll of paper shows its rings as contour lines
        h[i] = t[i] * 0.5 + ring * 0.07;
        t[i] += ring * 0.13 - edge[y] - edge[x];
      }
    }
    scratches(110, 20, 150, 0.03, 0.03, rand, (i, share, k) => { h[i] -= share * k * 0.8; t[i] -= share * k * 0.35; }); // it cracks along the grain
    dots(26, 4, 16, rand, (i, rise, k) => { t[i] -= rise * k * 0.3; }); // stains
    for (const y of [7, N / 3 | 0, 2 * N / 3 | 0, N - 8]) for (const x of [7, 100, 200, 312, 412, N - 8]) { // screws, sunk in, and the rust round them
      for (let v = -7; v < 8; v++) for (let u = -7; u < 8; u++) {
        const i = (y + v + HALF & WRAP) * N + (x + u + HALF & WRAP), d = u * u + v * v;
        if (d < 50) t[i] -= 0.22 * (1 - d / 50);
        if (d < 7) { h[i] -= 0.9; t[i] -= 0.45; }
      }
    }
    for (let k = 0; k < N; k++) for (const i of [HALF * N + k, (HALF - 1) * N + k, k * N + HALF, k * N + HALF - 1]) { h[i] -= 1; t[i] -= 0.8; }
  },
};
