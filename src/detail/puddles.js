// Puddles: a map of the whole lot instead of a surface. Its tone is how deep the ground lies under the water's edge, in no unit; the rest is fine noise for the edge and the ripples.
import { N, noise, rng, warp } from '../noise.js';
import { HOLES } from '../park.js';
import { LOT, SPAWN, STRIP } from '../world.js';

/** Where the rain gathered: [x, z, radius] of the hollows; each holds a few puddles. The first ones lie where the player comes by, the rest fall where they may. */
export const HOLLOWS = [
  [5, -42, 9], [-9, -14, 9], [9, 30, 9], // ahead of the start, both sides of the yellow line
  [-33, 114, 11], [-7, 126, 9], [34, 121, 11], [3, 99, 9], // drift circles
  [122.5, 97, 7], [121, 110, 7], [101.5, 104, 7], [145, 119, 7], [128, 130, 8], // between the containers
  [148, -74, 7], [142, -34, 7], [118, 6, 9], [105, -56, 9], [120, -100, 10], // the track and inside it
];
for (const rand = rng(41), limit = LOT - 8; HOLLOWS.length < 38;) {
  const x = (rand() * 2 - 1) * limit, z = (rand() * 2 - 1) * limit, r = 6 + 6 * rand();
  const strip = Math.abs(z - STRIP.z) < STRIP.width / 2 + r && x > STRIP.x - r && x < STRIP.x + STRIP.length + 20 + r, start = Math.hypot(x - SPAWN.x, z - SPAWN.z) < 6 + r;
  if (!strip && !start && HOLLOWS.every(([a, b, c]) => Math.hypot(a - x, b - z) > 1.3 * (r + c))) HOLLOWS.push([x, z, r]);
}
for (let i = HOLLOWS.length; i--;) { // it would run off into the bowl and the void
  const [x, z, r] = HOLLOWS[i];
  if (HOLES.some((h) => Math.hypot(Math.max(h.x0 - x, 0, x - h.x1), Math.max(h.z0 - z, 0, z - h.z1)) < r)) HOLLOWS.splice(i, 1);
}

export default {
  seed: 5, bump: 6, tone: [128, 110], rough: [0.5, 0.8, 0],
  fill(h, t, rand) {
    noise(t, N, 24, 24, 0.9, rand); noise(t, N, 52, 52, 1.7, rand); noise(t, N, 110, 110, 1, rand); noise(t, N, 220, 220, 0.45, rand);
    const aside = new Float32Array(N * N), step = 2 * LOT / N;
    noise(aside, N, 40, 40, 2, rand);
    const ground = warp(t, t, aside, 5); // this noise likes straight shores along x and z
    t.fill(-1);
    for (const [x, z, r] of HOLLOWS) {
      const first = (v) => Math.max(0, Math.ceil((v - r + LOT) / step)), last = (v) => Math.min(N, (v + r + LOT) / step);
      for (let j = first(z); j < last(z); j++) for (let i = first(x); i < last(x); i++) {
        const u = (i + 0.5) * step - LOT - x, v = (j + 0.5) * step - LOT - z, k = j * N + i;
        t[k] = Math.max(t[k], Math.min(1, ground[k] + 0.12 - 1.4 * ((u * u + v * v) / (r * r)) ** 2));
      }
    }
    for (const [cells, amp] of [[8, 0.36], [17, 0.24], [36, 0.18], [75, 0.12], [150, 0.09]]) noise(h, N, cells, cells, amp, rand);
  },
};
