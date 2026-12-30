// Puddles: a map of the whole lot instead of a surface. Its tone is how deep the ground lies under the water's edge, in no unit; the rest is fine noise for the edge and the ripples.
import { MAP } from '../map.js';
import { N, noise, rng, warp } from '../noise.js';
import { LOT } from '../world.js';

/** Where the rain gathered: [x, z, radius] of the hollows; each holds a few puddles. */
export const HOLLOWS = MAP.puddles;

const SEED = 5, STEP = 2 * LOT / N; // metres a texel
/** Fills t, all 0 before, with how deep the ground lies: -1 dry, 0 at the water's edge, 1 the deepest. */
function hollows(t, rand) {
  noise(t, N, 24, 24, 0.9, rand); noise(t, N, 52, 52, 1.7, rand); noise(t, N, 110, 110, 1, rand); noise(t, N, 220, 220, 0.45, rand);
  const aside = new Float32Array(N * N);
  noise(aside, N, 40, 40, 2, rand);
  const ground = warp(t, t, aside, 5); // this noise likes straight shores along x and z
  t.fill(-1);
  for (const [x, z, r] of HOLLOWS) {
    const first = (v) => Math.max(0, Math.ceil((v - r + LOT) / STEP)), last = (v) => Math.min(N, (v + r + LOT) / STEP);
    for (let j = first(z); j < last(z); j++) for (let i = first(x); i < last(x); i++) {
      const u = (i + 0.5) * STEP - LOT - x, v = (j + 0.5) * STEP - LOT - z, k = j * N + i;
      t[k] = Math.max(t[k], Math.min(1, ground[k] + 0.12 - 1.4 * ((u * u + v * v) / (r * r)) ** 2));
    }
  }
}

let map; // made once, by whoever rides: the helpers that make the textures never ask
/** How deep the ground at (x, z) lies, as above: what the tyres feel of the puddles that soak() in water.js shows. Only the wobble of the shore, up to 25 cm, is left to the picture. */
export function wetness(x, z) {
  if (!map) hollows(map = new Float32Array(N * N), rng(SEED));
  const u = (x + LOT) / STEP - 0.5, v = (z + LOT) / STEP - 0.5, i = Math.floor(u), j = Math.floor(v);
  if (!(i >= 0 && j >= 0 && i < N - 1 && j < N - 1)) return -1;
  const k = j * N + i, a = u - i, b = v - j;
  return (map[k] * (1 - a) + map[k + 1] * a) * (1 - b) + (map[k + N] * (1 - a) + map[k + N + 1] * a) * b;
}

export default {
  seed: SEED, bump: 6, tone: [128, 110], rough: [0.5, 0.8, 0],
  fill(h, t, rand) {
    hollows(t, rand);
    for (const [cells, amp] of [[8, 0.36], [17, 0.24], [36, 0.18], [75, 0.12], [150, 0.09]]) noise(h, N, cells, cells, amp, rand);
  },
};
