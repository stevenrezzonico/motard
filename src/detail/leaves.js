// What a tree is made of: a sheet with holes and four kinds of twigs, and two kinds of bark between them. See textures.js for what a recipe is.
import { N } from '../noise.js';

const { sin, cos, min, max, abs, floor, ceil, PI } = Math;
/** Where each piece lies, in texels: left, top, width, height. The birch's twigs hang from the top, the branches of spruce and pine grow from the left; the bark's left to right is up the trunk. Above and below the bark is room, or it would show at the edges of the twigs from afar. */
export const PIECES = { spruce: [0, 0, 256, 176], pine: [256, 0, 256, 176], birchBark: [0, 192, 256, 48], bark: [256, 192, 256, 48], birch: [0, 256, 256, 256], broad: [256, 256, 256, 256] };
/** What a hole counts. In the smaller pictures of the sheet leaves and holes run together, and this keeps them above a half wherever a third is leaves: so a crown stays as dense from afar. */
const HOLE = 0.25;

export default {
  seed: 97, bump: 1, tone: [0, 255], rough: [0, 0, 0],
  fill(h, t, rand, there) {
    let left, top, right, bottom;
    const some = (a, b) => a + (b - a) * rand();
    /** A leaf, needle, twig or scar: from its foot at x, y along the angle a, widest in the middle, or nearer to the foot when it is a `heart`. */
    function leaf(x, y, a, long, wide, tone, heart) {
      const c = cos(a), s = sin(a), steep = abs(s) > 0.05, reach = steep ? (wide + 0.5) / abs(s) : N, leanX = some(-0.35, 0.35), leanY = some(-0.35, 0.35);
      const x0 = max(left, min(x, x + c * long) - wide), x1 = min(right, max(x, x + c * long) + wide), y1 = min(bottom, max(y, y + s * long) + wide);
      for (let q = ceil(max(top, min(y, y + s * long) - wide)); q <= y1; q++) {
        const dy = q - y, middle = steep ? x + dy * c / s : x, last = min(x1, middle + reach);
        for (let p = ceil(max(x0, middle - reach)); p <= last; p++) {
          const dx = p - x, u = (dx * c + dy * s) / long;
          if (u <= 0 || u >= 1) continue;
          const v = abs(dy * c - dx * s), cover = min(1, wide * u * (1 - u) * (heart ? 6.75 * (1 - u) : 4) - v + 0.5), i = q * N + p;
          if (cover <= 0) continue;
          if (there[i] < cover) there[i] = cover;
          t[i] += (tone * (v < 0.8 ? 1.08 : 0.95) - t[i]) * cover; // the rib in the middle is lighter
          h[i] += (leanX * dx + leanY * dy - h[i]) * cover;
        }
      }
    }
    function piece(name, bark) { // bark: its tone; twigs lie on holes
      const [x, y, w, d] = PIECES[name];
      left = x; top = y; right = x + w - 1; bottom = y + d - 1;
      if (bark) for (let q = top; q <= bottom; q++) { t.fill(bark, q * N + left, q * N + right + 1); there.fill(1, q * N + left, q * N + right + 1); }
    }
    t.fill(0.65); // as light as the leaves, whose edges it runs into

    piece('birch'); // small leaves on thin strands with gaps between them, the front ones lighter
    for (let i = 0; i < 13; i++) {
      const side = (i * 0.618 % 1) * 2 - 1, tone = some(0.46, 0.62) + i * 0.022, end = top + some(110, 244) * (1 - 0.25 * abs(side));
      let x = left + 128 + side * 104, y = top + some(4, 50) + abs(side) * 30, a = PI / 2 - side * 0.3;
      while (y < end) {
        leaf(x, y, a, 13, 0.7, 0.4);
        for (const s of [-1, 1]) if (rand() < 0.9) leaf(x, y, a + s * some(0.4, 1.4), some(11, 16), some(4, 5.4), tone * some(0.85, 1.15), true);
        x += cos(a) * 10; y += sin(a) * 10; a += some(-0.35, 0.35) + (PI / 2 - a) * 0.2;
      }
    }

    piece('broad'); // larger ones on shoots to all sides: alder, rowan, willow
    for (let i = 0; i < 17; i++) {
      const turn = i * 2.4, from = some(0, 50), end = some(64, 118), tone = some(0.46, 0.62) + i * 0.018;
      let a = turn, x = left + 128 + cos(a) * from, y = top + 128 + sin(a) * from;
      for (let d = from; d < end; d += 12) {
        leaf(x, y, a, 15, 0.9, 0.4);
        for (const s of [-1, 1]) if (rand() < 0.9) leaf(x, y, a + s * some(0.4, 1.2), some(15, 23), some(4.5, 6.5), tone * some(0.85, 1.15));
        x += cos(a) * 12; y += sin(a) * 12; a += some(-0.3, 0.3);
      }
    }

    piece('spruce'); // twigs of all lengths, thick with short needles, on both sides of the branch
    const hairy = (x, y, a, long, tone) => {
      leaf(x, y, a, long, 1.1, tone * 0.6);
      for (let d = 0; d < long; d += 2.4) for (const s of [-1, 1]) leaf(x + cos(a) * d, y + sin(a) * d, a + s * some(0.5, 1), some(7, 11), 1.2, tone * some(0.8, 1.15));
    };
    for (let d = 14; d < 226; d += 12) for (const s of [-1, 1]) if (rand() < 0.88) hairy(left + d + some(-4, 4), top + 88, s * some(0.65, 1.2), 108 * min(1, d / 70 + 0.2) * (1 - d / 250) ** 0.7 * some(0.35, 1), some(0.5, 0.9));
    hairy(left + 4, top + 88, 0, 236, 0.75);

    piece('pine'); // long needles in brushes at the ends of the twigs
    for (let i = 0; i < 22; i++) {
      const x = left + 30 + i * 9 + some(-6, 6), y = top + 88 + (i * 0.618 % 1 * 2 - 1) * 60 * min(1, 0.5 + i / 16), foot = x - some(20, 34), tone = some(0.6, 0.95);
      leaf(foot, top + 88, Math.atan2(y - top - 88, x - foot), Math.hypot(y - top - 88, x - foot), 1.4, 0.4);
      for (let k = 0; k < 34; k++) leaf(x, y, some(-2.4, 2.4), some(16, 29), 1.4, tone * some(0.75, 1.1));
    }
    for (let i = 0; i < there.length; i++) there[i] = HOLE + (1 - HOLE) * there[i];

    piece('birchBark', 0.9); // white, with fine lines and black scars across
    for (let i = 0; i < 80; i++) leaf(some(left, right), some(top - 4, bottom), PI / 2, some(4, 14), 0.8, some(0.55, 0.8));
    for (let i = 0; i < 16; i++) leaf(some(left, right), some(top - 8, bottom - 6), PI / 2 + some(-0.2, 0.2), some(10, 28), some(1.5, 5), some(0.12, 0.3));
    piece('bark', 0.62); // furrows
    for (let i = 0; i < 150; i++) leaf(some(left - 30, right), some(top, bottom), some(-0.12, 0.12), some(24, 70), some(1, 2.6), some(0.36, 0.92));
  },
};
