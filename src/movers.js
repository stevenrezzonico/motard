// The moving things, made ready to draw: sorted so that what is near the camera comes first and hides the rest, and once more, plainer,
// for the shadows, the half-size early pass and the puddles, where nobody can tell but each vertex costs as much.
import { FIRST_CONE, FIRST_LINK } from './bones.js';

const GRID = 0.015, SLOTS = 1 << 18; // metres: corners in the same cell that look the same way become one, so thin tubes stay tubes
const RUN = 192, EYES = [[0, 1.6, -5], [0, 1.6, 5]]; // indices that stay together; where the camera is, more or less: behind, ahead

/** The solid triangles, in runs, from the nearest to the farthest of an eye. */
function nearest({ indices, solids }, at, [x, y, z], into) {
  const runs = Math.ceil(solids / RUN), far = new Float32Array(runs);
  for (let r = 0; r < runs; r++) {
    let sum = 0, some = 0;
    for (let i = r * RUN, end = Math.min(solids, i + RUN); i < end; i += 12, some++) { const o = indices[i] * 7, dx = at[o] - x, dy = at[o + 1] - y, dz = at[o + 2] - z; sum += Math.sqrt(dx * dx + dy * dy + dz * dz); }
    far[r] = sum / some;
  }
  let n = 0;
  for (const r of Uint16Array.from(far.keys()).sort((a, b) => far[a] - far[b])) { const run = indices.subarray(r * RUN, Math.min(solids, (r + 1) * RUN)); into.set(run, n); n += run.length; }
}

/**
 * Takes a Builder mesh. Returns the same with other indices: the solid triangles as they are best drawn from behind, those with holes (cuts: how many indices), the solid ones as from ahead (ahead: where they begin),
 * and plain: { from, cones, casters, solids }, where the plainer solid ones begin and how many they are, those that throw a shadow first; the last of these are the cones, after so many.
 */
export function prepared(mesh) {
  const { vertices, indices, casters, solids } = mesh, ahead = indices.length, length = ahead + solids, at = new Float32Array(vertices), bits = new Int32Array(vertices), sides = new Int8Array(vertices);
  const count = at.length / 7, first = new Int32Array(SLOTS).fill(-1), places = new Int32Array(count), kinds = new Int32Array(count), to = new Uint32Array(count);
  for (let i = 0; i < count; i++) {
    const o = i * 7, x = sides[o * 4 + 12], y = sides[o * 4 + 13], z = sides[o * 4 + 14], ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
    const side = ax > ay && ax > az ? (x > 0 ? 0 : 1) : ay > az ? (y > 0 ? 2 : 3) : z > 0 ? 4 : 5;
    const place = (Math.floor(at[o] / GRID) & 1023) << 20 | (Math.floor(at[o + 1] / GRID) & 1023) << 10 | Math.floor(at[o + 2] / GRID) & 1023, kind = (bits[o + 6] & 0xffffff) << 3 | side;
    let slot = Math.imul(place ^ Math.imul(kind, 0x9e3779b1), 0x85ebca6b) >>> 14;
    while (first[slot] >= 0 && (places[first[slot]] !== place || kinds[first[slot]] !== kind)) slot = slot + 1 & SLOTS - 1;
    if (first[slot] < 0) first[slot] = i;
    places[i] = place; kinds[i] = kind; to[i] = first[slot];
  }
  const all = new Uint32Array(length + solids);
  all.set(indices);
  nearest(mesh, at, EYES[0], all); nearest(mesh, at, EYES[1], all.subarray(ahead));
  let n = length, casting = 0, cones = -1;
  for (let i = 0; i < solids; i += 3) {
    if (i === casters) casting = n - length;
    const bone = bits[indices[i] * 7 + 6] >> 8 & 255;
    if (cones < 0 && bone >= FIRST_CONE && bone < FIRST_LINK) cones = n - length;
    const a = to[indices[i]], b = to[indices[i + 1]], c = to[indices[i + 2]];
    if (a !== b && b !== c && c !== a) { all[n++] = a; all[n++] = b; all[n++] = c; }
  }
  if (casters === solids) casting = n - length;
  return { ...mesh, indices: all.subarray(0, n), cuts: ahead - solids, ahead, plain: { from: length, cones: cones < 0 ? casting : cones, casters: casting, solids: n - length } };
}
