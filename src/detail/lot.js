// The whole lot from above, for ground-look.js: tone is the rubber the tyres left, the last channel the dust nobody rides over,
// and the two halves of the normal, the slopes of hills that mean nothing, are two soft noises that have nothing to do with each other.
import { N, noise } from '../noise.js';
import { BARRIERS, CONTAINERS, FEATURES, LOT, SKIDPADS, STACKS, STRIP, TIRE, TRACK } from '../world.js';

const { abs, ceil, cos, max, min, sin, sqrt, PI } = Math, STEP = 2 * LOT / N; // metres between texels
const place = (v) => (v + LOT) / STEP - 0.5;

export default {
  seed: 31, bump: 6, tone: [6, 240], rough: [0, 0, 0],
  fill(h, t, rand, dust) {
    /** Calls paint(texel, x, z) for the texels round a place. */
    const near = (x, z, wide, long, paint) => {
      for (let j = max(0, ceil(place(z - long))), end = min(N - 1, place(z + long)), last = min(N - 1, place(x + wide)); j <= end; j++) for (let i = max(0, ceil(place(x - wide))); i <= last; i++) paint(j * N + i, (i + 0.5) * STEP - LOT, (j + 0.5) * STEP - LOT);
    };
    const rubber = (x, z, r, much) => near(x, z, r, r, (i, u, v) => { const d = 1 - ((u - x) * (u - x) + (v - z) * (v - z)) / (r * r); if (d > 0) t[i] = max(t[i], much * d * d); });
    /** Dirt against the foot of a box, `far` metres wide. */
    const dirt = ({ x, z, sin: s, cos: c }, halfU, halfV, far, much) => near(x, z, abs(s) * halfU + abs(c) * halfV + far, abs(c) * halfU + abs(s) * halfV + far, (i, u, v) => {
      const a = max(abs((u - x) * s + (v - z) * c) - halfU, 0), b = max(abs((u - x) * c - (v - z) * s) - halfV, 0), d = 1 - sqrt(a * a + b * b) / far;
      if (d > 0) dust[i] = max(dust[i], much * d);
    });

    for (const [cells, high] of [[13, 1.5], [31, 0.75], [83, 0.3]]) noise(h, N, cells, cells, high, rand);
    for (let i = 0; i < N * N; i++) dust[i] = 0.6 * h[i] - 0.12; // dusty corners
    for (let d = 0; d < 20; d++) for (let k = d; k < N - d; k++) for (const i of [d * N + k, (N - 1 - d) * N + k, k * N + d, k * N + N - 1 - d]) { // and what the wind leaves along the barriers
      dust[i] = max(dust[i], min(0.9, 1.15 - d * STEP / (6 + 5 * h[i])));
    }
    for (const f of FEATURES) dirt({ ...f, x: f.x + f.sin * f.length / 2, z: f.z + f.cos * f.length / 2 }, f.length / 2, f.width / 2, 1.8, 0.6);
    for (const c of CONTAINERS) if (!c.y) dirt(c, c.halfU, c.halfV, 1.6, 0.7);
    for (const b of BARRIERS) if (!b.edge) dirt(b, 1.5, 0.3, 1.3, 0.5);
    for (const s of STACKS) dirt({ x: s.x, z: s.z, sin: 0, cos: 1 }, 0, 0, TIRE.radius + 1.2, 0.5);

    const { line } = TRACK, mean = (i, n) => { let sum = 0; for (let k = -n; k <= n; k++) sum += line[(i + k + line.length) % line.length].bend; return sum / (2 * n + 1); };
    const lap = line.map((p, i) => { // wide into a corner, close to the inside, wide out of it
      const out = max(-2.7, min(2.7, (mean(i, 8) - mean(i, 3)) * 60)), hard = min(1, 0.45 + 7 * abs(mean(i + 2, 3)));
      return { x: p.x - p.tz * out, z: p.z + p.tx * out, hard };
    });
    lap.forEach((p, i) => {
      const q = lap[(i + 1) % lap.length];
      rubber(p.x, p.z, 3.6, 0.3);
      for (let k = 0; k < 3; k++) rubber(p.x + (q.x - p.x) * k / 3, p.z + (q.z - p.z) * k / 3, 1.7, p.hard);
    });
    for (const { x, z, radii: [a, b] } of SKIDPADS) for (let k = 0; k < 7; k++) { // laps that drifted a little apart
      const r = a + (b - a) * (0.2 + 0.6 * rand()), cx = x + rand() - 0.5, cz = z + rand() - 0.5, from = rand() * 2 * PI, turn = 2 + 4 * rand();
      for (let w = 0; w < turn; w += 0.5 / r) rubber(cx + r * sin(from + w), cz + r * cos(from + w), 1.3, (0.35 + 0.1 * k) * min(1, w * 2, (turn - w) * 2));
    }
    const streak = (x, z, dx, dz, long, from, to) => { for (let s = 0; s <= long; s += 0.4) rubber(x + dx * s, z + dz * s, 0.95, from + (to - from) * s / long); };
    streak(0, -66, 0, 1, 14, 1, 0.1); // away from the start box, the grid and the wheelie strip
    for (let i = 0; i < 8; i++) streak(line[0].x + (i % 2 ? -1.8 : 1.8), -63.6 - i * 3.5, 0, 1, 7, 0.9, 0.4);
    streak(STRIP.x, STRIP.z, 1, 0, 60, 0.8, 0.25); streak(STRIP.x + STRIP.length, STRIP.z, 1, 0, 6 + STRIP.box, 0.2, 0.9);
    for (const f of FEATURES) if (f.type !== 'landing') streak(f.x - f.sin * 16, f.z - f.cos * 16, f.sin, f.cos, 16, 0.05, 0.5);
    for (let i = 0; i < N * N; i++) dust[i] = 0.03 + 0.94 * max(0, dust[i]) * (1 - 0.9 * t[i]); // tyres sweep it away
  },
};
