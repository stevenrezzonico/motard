// Painted steel that has stood outside for years, a container's height per tile: V 1 is its upper edge, V 0 its foot. See textures.js for what a recipe is.
// The height is in dents, the tone field what is left of the paint: 1 fresh, 0.8 bleached or washed out, below 0.7 rust.
import { N, WRAP, dots, noise, scratches } from '../noise.js';

const { max } = Math;

/** Row `y` of the paint, under the row before. `wet`: the rust that runs down, a number per column. t: before, how well the rain runs there; after, the paint. */
function bleed(t, rust, rough, wet, y, last) {
  const foot = y < 72 ? (1 - y / 72) ** 2 : 0, head = y > N - 26 ? (y - N + 27) / 26 : 0, dirt = foot * 0.16 + head * head * 0.16; // splashed from the ground, and left under the edge by the rain
  for (let x = 0, i = y * N; x < N; x++, i++) {
    const r = rust[i], bare = r < 0 ? 0 : r > 1 ? 1 : r, run = wet[x] * (0.95 + t[i] * 0.045), w = wet[x] = run > bare * 0.6 ? run : bare * 0.6;
    if (!last) continue;
    const stain = w * (0.6 + rough[i] * 0.5), v = 0.9 + t[i] * 0.08 + rough[i] * 0.14 - dirt * (1 + rough[i] * 1.6) - (stain > bare * 0.5 ? stain : bare * 0.5);
    t[i] = v > 1 ? 1 : v;
  }
}

export default {
  seed: 79, bump: 0.5, tone: [40, 208], rough: [1, 0, -0.32],
  fill(h, t, rand) {
    const rust = new Float32Array(N * N), rough = new Float32Array(N * N), wet = new Float32Array(N);
    noise(rough, N, 7, 5, 0.5, rand); noise(rough, N, 37, 31, 0.5, rand); noise(rough, N, 140, 140, 0.5, rand); // breaks everything up
    noise(t, N, 60, 2, 0.8, rand); noise(t, N, 170, 3, 1, rand);
    dots(260, 1.5, 9, rand, (i, rise, k) => { const y = i / N, edge = y < 34 || y > N - 20 ? 0.45 : 0; rust[i] = max(rust[i], rise + rough[i] * 2.4 - 1.4 + k * 0.45 + edge); }); // chips, most of them on the rails
    for (let y = 0; y < 16; y++) for (let x = 0; x < N; x++) { const i = (WRAP - y) * N + x; rust[i] = max(rust[i], rough[i] * 2 + 0.1 - (y - 8) * (y - 8) * 0.018); } // under the upper edge
    for (let y = 1.5 * N; y--;) bleed(t, rust, rough, wet, y & WRAP, y < N); // from the top down, after half a round without paint, so that it closes
    scratches(60, 8, 120, 0.35, 0.15, rand, (i, share, k) => { t[i] -= share * k * k * (0.24 + rough[i] * 0.4); }); // what forks and corners tore open
    noise(h, N, 7, 5, 3, rand); noise(h, N, 200, 200, 0.12, rand); // sheet is never flat, nor is old paint
    dots(12, 24, 80, rand, (i, rise, k) => { h[i] -= rise * rise * (1 + 2 * k); }); // dents
  },
};
