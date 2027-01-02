// The world that stands still, sorted by place, so that a picture draws only the pieces that can be in it, the nearest first: what they hide then costs little.
import { LOT } from './map.js';

const SIDE = 20, RIM = Math.ceil(LOT / SIDE) + 1; // metres a cell is wide; how many of them lie between the middle and the rim, whose cells also take all that stands further out
const SMALL = 0.2, FAR = 40; // metres: triangles smaller than that, further away than that, are left out where only the rough shape counts
const ROW = 2 * RIM, CELLS = ROW * ROW, FLAT = 1, CUT = 2; // layers of cells: what stands up; the plain ground, drawn last because everything else hides it; what has holes

export const CASTING = 1, ROUGH = 2; // for pick(): only what throws a shadow; no small things far away

/**
 * Takes a Builder mesh. indices: its triangles in the new order. The rest works on lists from list(), each { solid, cut }: runs of indices as WEBGL_multi_draw takes them.
 * sort(eye): the nearest first from now on. pick(into, m, only): what may be in a picture taken with the matrix m, or all of it without one; only: CASTING, ROUGH or nothing.
 */
export function createCells({ vertices, indices, casters, solids, cutCasters }) {
  const at = new Float32Array(vertices), length = indices.length, keys = new Uint16Array(length / 3), ends = new Uint32Array(CELLS * 9 + 1), boxes = new Float32Array(CELLS * 18);
  for (let i = 0; i < boxes.length; i++) boxes[i] = i % 6 < 3 ? Infinity : -Infinity;
  for (let i = 0, t = 0; i < length; i += 3, t++) {
    const a = indices[i] * 7, b = indices[i + 1] * 7, c = indices[i + 2] * 7, cut = i >= solids, casts = i < (cut ? solids + cutCasters : casters);
    const layer = cut ? CUT : casts || at[a + 1] > 0.01 || at[b + 1] > 0.01 || at[c + 1] > 0.01 ? 0 : FLAT;
    let x = (at[a] + at[b] + at[c]) / (3 * SIDE) + RIM, z = (at[a + 2] + at[b + 2] + at[c + 2]) / (3 * SIDE) + RIM;
    x = x < 0 ? 0 : x < ROW ? x | 0 : ROW - 1; z = z < 0 ? 0 : z < ROW ? z | 0 : ROW - 1;
    const own = (layer * ROW + z) * ROW + x;
    let size = 0;
    for (let k = own * 6, q = 0; q < 3; k++, q++) {
      const u = at[a + q], v = at[b + q], w = at[c + q], low = u < v ? (u < w ? u : w) : v < w ? v : w, high = u > v ? (u > w ? u : w) : v > w ? v : w;
      if (low < boxes[k]) boxes[k] = low;
      if (high > boxes[k + 3]) boxes[k + 3] = high;
      if (high - low > size) size = high - low;
    }
    const key = own * 3 + (casts ? 0 : layer || size > SMALL ? 1 : 2); // in each cell first what throws a shadow, last what is small
    keys[t] = key; ends[key + 1] += 3;
  }
  for (let k = 0; k < CELLS * 9; k++) ends[k + 1] += ends[k];
  const next = ends.slice(), sorted = new Uint32Array(length);
  for (let i = 0, t = 0; i < length; i += 3, t++) {
    const o = next[keys[t]]; next[keys[t]] = o + 3;
    sorted[o] = indices[i]; sorted[o + 1] = indices[i + 1]; sorted[o + 2] = indices[i + 2];
  }

  const order = Uint16Array.from({ length: CELLS * 3 }, (_, i) => i).filter((i) => ends[i * 3 + 3] > ends[i * 3]), far = new Float32Array(CELLS * 3);
  const run = () => ({ offsets: new Int32Array(order.length), counts: new Int32Array(order.length), n: 0 });
  /** Whether a box can be in the picture: it lies not wholly beyond one of its edges, nor behind the eye. */
  function inView(m, o) {
    const x = (boxes[o] + boxes[o + 3]) / 2, y = (boxes[o + 1] + boxes[o + 4]) / 2, z = (boxes[o + 2] + boxes[o + 5]) / 2, hx = boxes[o + 3] - x, hy = boxes[o + 4] - y, hz = boxes[o + 5] - z;
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    for (let row = 0; row < 3; row++) {
      const p = m[row] * x + m[row + 4] * y + m[row + 8] * z + m[row + 12];
      if (w + p + Math.abs(m[3] + m[row]) * hx + Math.abs(m[7] + m[row + 4]) * hy + Math.abs(m[11] + m[row + 8]) * hz < 0) return false;
      if (w - p + Math.abs(m[3] - m[row]) * hx + Math.abs(m[7] - m[row + 4]) * hy + Math.abs(m[11] - m[row + 8]) * hz < 0) return false;
    }
    return true;
  }
  return {
    indices: sorted,
    list: () => ({ solid: run(), cut: run() }),
    sort(eye) {
      for (const i of order) { const o = i * 6; far[i] = Math.hypot(Math.max(boxes[o] - eye.x, 0, eye.x - boxes[o + 3]), Math.max(boxes[o + 2] - eye.z, 0, eye.z - boxes[o + 5])) + (i >= CELLS && i < CELLS * 2 ? 1e4 : 0); }
      for (let k = 1; k < order.length; k++) { // hardly anything changes from picture to picture
        const i = order[k]; let j = k;
        for (; j && far[order[j - 1]] > far[i]; j--) order[j] = order[j - 1];
        order[j] = i;
      }
    },
    pick(into, m, only) {
      into.solid.n = into.cut.n = 0;
      for (let k = 0; k < order.length; k++) {
        const i = order[k], from = ends[i * 3], count = ends[i * 3 + (only === CASTING ? 1 : only === ROUGH && far[i] > FAR ? 2 : 3)] - from;
        if (!count || (m && !inView(m, i * 6))) continue;
        const to = i < CELLS * CUT ? into.solid : into.cut;
        to.offsets[to.n] = from * 4; to.counts[to.n++] = count;
      }
      return into;
    },
  };
}
