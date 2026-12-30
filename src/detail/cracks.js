// Cracks: no surface of its own but what ground-look.js reads. Roughness: 1 in the middle of a crack, falling to 0 beside it over REACH texels; tone: tyre marks.
import { N, WRAP } from '../noise.js';

const { ceil, cos, floor, min, sin, sqrt, PI } = Math;
const REACH = 7;

export default {
  seed: 5, bump: 6, tone: [6, 240], rough: [0.03, 0.94, 0],
  fill(h, t, rand) {
    const at = (x, y) => (floor(y) & WRAP) * N + (floor(x) & WRAP), trail = [];
    function stamp(f, x, y, r, high) { // a cone, kept where it is higher than what is there
      for (let j = ceil(y - r); j <= y + r; j++) for (let i = ceil(x - r); i <= x + r; i++) {
        const v = high * (1 - sqrt((i - x) * (i - x) + (j - y) * (j - y)) / r), o = (j & WRAP) * N + (i & WRAP);
        if (v > f[o]) f[o] = v;
      }
    }
    /** Walks on, never quite straight, until it runs into another crack or gets too long. */
    function crack(x, y, way, most, high) {
      let drift = 0, jag = 0;
      for (let i = 0, end = most; i < end; i++) {
        drift = drift * 0.985 + (rand() - 0.5) * 0.11; jag = jag * 0.7 + (rand() - 0.5) * 1.3;
        const a = way + drift + jag, u = cos(a), v = sin(a);
        x += u; y += v;
        stamp(h, x, y, REACH, high * min(1, (most - i) / 40)); // it dies away
        if (i > 14 && end === most && h[at(x + u * 9, y + v * 9)] > 0.5) end = min(most, i + 9);
        if (i % 8 === 0) trail.push([x, y, a]);
      }
    }
    crack(0, 90, 0.1, 620, 1); crack(200, 0, 1.45, 620, 1); crack(30, 350, -0.15, 620, 1);
    for (let i = 0; i < 20; i++) {
      const [x, y, a] = trail[floor(rand() * trail.length)], side = rand() < 0.5 ? 1 : -1;
      crack(x, y, a + side * (1.1 + rand() * 0.8), 60 + 240 * rand(), i < 8 ? 0.92 : 0.82);
    }
    for (let i = 0; i < 9; i++) { // where somebody turned or braked
      const r = 170 + 500 * rand(), long = 120 + 190 * rand(), a0 = rand() * 2 * PI, x = rand() * N, y = rand() * N, high = 0.5 + 0.5 * rand(), wide = 4 + 3 * rand();
      for (let s = 0; s < long; s += 2) stamp(t, x + r * cos(a0 + s / r), y + r * sin(a0 + s / r), wide, high * min(1, s / 30, (long - s) / 60));
    }
  },
};
