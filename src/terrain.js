// How high the ground lies in the map that is played, how it slopes, and what it is made of. A map without hills or dirt answers at once: all of it is level asphalt.
import { LOT, MAP } from './map.js';
import { clamp } from './math.js';
import { FAR, TILE } from './relief.js';

const { floor, ceil, max, abs } = Math, { cell: CELL, n, height, flat, paved, soil } = MAP.relief ?? {}, ACROSS = height ? ceil(n / TILE) : 0;
/** Whether the map has any hills, jumps of earth or banked corners; and whether it has any dirt or grass. */
export const HILLY = !!height, COVERED = !!paved;

/** The last answer of rise(): how high, and how much it climbs per metre along x and z. */
export const land = { y: 0, x: 0, z: 0 };
const level = () => { land.y = land.x = land.z = 0; return 0; };
const w = new Float64Array(8), d = new Float64Array(8); // per axis what each of four neighbours counts, and how fast that changes
function weigh(t, o) {
  const s = 1 - t;
  w[o] = s * s * s / 6; w[o + 1] = (3 * t * t * t - 6 * t * t + 4) / 6; w[o + 3] = t * t * t / 6; w[o + 2] = 1 - w[o] - w[o + 1] - w[o + 3];
  d[o] = -s * s / 2; d[o + 1] = (3 * t * t - 4 * t) / 2; d[o + 3] = t * t / 2; d[o + 2] = -d[o] - d[o + 1] - d[o + 3];
}
/** Height of the ground at (x, z). The places of the grid pull on a smooth sheet (a cubic B-spline), so that a wheel feels no steps between them. */
export function rise(x, z) {
  if (!HILLY) return 0;
  const u = (x + LOT) / CELL, v = (z + LOT) / CELL;
  if (!(u >= 1 && v >= 1 && u < n - 2 && v < n - 2) || flat[floor(v / TILE) * ACROSS + floor(u / TILE)]) return level();
  const i = floor(u), j = floor(v);
  weigh(u - i, 0); weigh(v - j, 4);
  let y = 0, dx = 0, dz = 0;
  for (let b = 0; b < 4; b++) {
    const row = (j - 1 + b) * n + i - 1, h0 = height[row], h1 = height[row + 1], h2 = height[row + 2], h3 = height[row + 3], here = h0 * w[0] + h1 * w[1] + h2 * w[2] + h3 * w[3];
    y += w[4 + b] * here; dz += d[4 + b] * here; dx += w[4 + b] * (h0 * d[0] + h1 * d[1] + h2 * d[2] + h3 * d[3]);
  }
  land.y = y; land.x = dx / CELL; land.z = dz / CELL;
  return y;
}
/** How much the ground bends at most within `reach` metres of a place, 1/m: how finely it has to be drawn. */
export function bends(x, z, reach) {
  if (!HILLY) return 0;
  const from = (v) => max(1, ceil((v - reach + LOT) / CELL)), to = (v) => Math.min(n - 2, floor((v + reach + LOT) / CELL));
  let most = 0;
  for (let j = from(z); j <= to(z); j++) for (let i = from(x); i <= to(x); i++) { const k = j * n + i, h = 2 * height[k]; most = max(most, abs(height[k - 1] + height[k + 1] - h), abs(height[k - n] + height[k + n] - h)); }
  return most / CELL ** 2;
}

/** The last answer of cover(): the shares of dirt and of grass, 0 to 1; the rest is asphalt. */
export const made = { soil: 0, turf: 0 };
const between = (f, k, a, b) => (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + n] * (1 - a) + f[k + n + 1] * a) * b;
/** Metres from (x, z) to the edge of the asphalt and to that of the dirt, > 0 inside, as [asphalt, dirt], 4 at most. */
export function edges(x, z) {
  const u = clamp((x + LOT) / CELL, 0, n - 1.001), v = clamp((z + LOT) / CELL, 0, n - 1.001), i = floor(u), j = floor(v), k = j * n + i;
  return [between(paved, k, u - i, v - j), between(soil, k, u - i, v - j)];
}
/** What the ground at (x, z) is made of. */
export function cover(x, z) {
  if (!COVERED) return made;
  const [tar, dirt] = edges(x, z), hard = clamp(tar / 0.3 + 0.5, 0, 1);
  made.soil = (1 - hard) * clamp(dirt / 0.3 + 0.5, 0, 1); made.turf = 1 - hard - made.soil;
  return made;
}
export { FAR };
