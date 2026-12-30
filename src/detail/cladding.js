// Painted trapezoid sheet, 32 ribs of 25 cm to the tile, in sheets of four ribs that overlap and are screwed on in rows; V runs up the wall. See textures.js for what a recipe is.
// The tone field is what the weather did to the paint, 0 is none. All of it is fine: broad stains would show the repeat, so they come with the vertex colours.
import { N, WRAP, dots, noise } from '../noise.js';

const RIB = N / 32, SHEET = RIB * 4, LAP = 358, { abs, max, min } = Math;

/** One row of sheet: the ribs, the seams between the sheets, the end of the upper row of sheets at LAP and the screws. */
function row(h, t, y, ribs, seams) {
  const above = y - LAP, proud = above >= 0 ? 0.3 * max(0, 1 - above / 60) : 0, dirt = above >= 0 ? 0 : above > -3 ? 0.32 : 0.09 * max(0, 1 + above / 70), screws = y % 64 === 9 ? 0.4 : 0;
  for (let x = 0, i = y * N; x < N; x++, i++) { h[i] = ribs[x] + proud; t[i] += seams[x] - dirt - (x % RIB === 0 ? screws : 0); }
}

export default {
  seed: 67, bump: 1, tone: [238, 90], rough: [0.62, -0.05, -0.5],
  fill(h, t, rand) {
    noise(t, N, 64, 2, 0.1, rand); noise(t, N, 256, 3, 0.12, rand); noise(t, N, 200, 60, 0.05, rand); // what the rain washed down
    const ribs = new Float32Array(N), seams = new Float32Array(N), tones = Float32Array.from({ length: N / SHEET }, () => (rand() - 0.5) * 0.07);
    for (let x = 0; x < N; x++) {
      const rise = min(1, max(0, (5.1 - abs((x % RIB) - (RIB - 1) / 2)) / 2)), at = (x + SHEET / 2 - 3) & WRAP; // 1 on the rib, 0 in the valley
      ribs[x] = rise * 1.1; seams[x] = tones[at / SHEET | 0] - (1 - rise) * 0.05 - (at % SHEET ? 0 : 0.18);
    }
    for (let y = 0; y < N; y++) row(h, t, y, ribs, seams);
    dots(26, 1, 5, rand, (i, rise, k) => { t[i] -= rise * k * 0.3; }); // knocks and rust
  },
};
