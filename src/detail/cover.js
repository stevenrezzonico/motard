// What the ground is made of, from above, for ground-look.js: metres to the edge of the asphalt and to that of the dirt, 0 at half the scale, and in the other two numbers together how high the ground lies.
import { LOT } from '../map.js';
import { N } from '../noise.js';
import { COVERED, FAR, edges, rise } from '../terrain.js';
import { TRACKS, kerbs } from '../world.js';

/** Metres of height the whole scale stands for. */
export const TOP = 32;
const STEP = 2 * LOT / N, part = (v, whole) => Math.round(whole * Math.max(0, Math.min(1, v))), byte = (v) => part(v, 255);
export default {
  /** Fills the layer itself, as numbers and not as a picture of a surface. */
  raw(out) {
    if (!COVERED) return out.fill(0xff0000ff);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i + 0.5) * STEP - LOT, z = (j + 0.5) * STEP - LOT, [tar, dirt] = edges(x, z);
      const high = part(rise(x, z) / TOP, 65535);
      out[j * N + i] = byte(0.5 + 0.5 * tar / FAR) | byte(0.5 + 0.5 * dirt / FAR) << 8 | (high >> 8) << 16 | (high & 255) << 24;
    }
    for (const { ends: [[ax, az], [bx, bz]] } of TRACKS.flatMap(kerbs)) { // no grass hangs over a kerb: a hand of bare earth behind it
      const dx = bx - ax, dz = bz - az, from = (a, b) => Math.max(0, Math.floor((Math.min(a, b) - 2 + LOT) / STEP)), to = (a, b) => Math.min(N - 1, Math.ceil((Math.max(a, b) + 2 + LOT) / STEP));
      for (let j = from(az, bz); j <= to(az, bz); j++) for (let i = from(ax, bx); i <= to(ax, bx); i++) {
        const x = (i + 0.5) * STEP - LOT - ax, z = (j + 0.5) * STEP - LOT - az, t = Math.max(0, Math.min(1, (x * dx + z * dz) / (dx * dx + dz * dz))), k = j * N + i;
        out[k] = out[k] & ~0xff00 | Math.max(out[k] >> 8 & 255, byte(0.5 + 0.5 * (0.7 - Math.hypot(x - dx * t, z - dz * t)) / FAR)) << 8;
      }
    }
  },
};
