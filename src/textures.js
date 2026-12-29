// The surface details and the clouds, computed at start. Each recipe fills a height field and a tone field;
// tone, normal and roughness all come from those two, so they always line up. Everything repeats without a seam.
import { DETAIL } from './look.js';

const { min, ceil, sqrt } = Math;
export const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const N = 512, WRAP = N - 1; // texels along one side of a detail layer; a power of two

// One row at a time in functions of their own: called often, they are compiled within the first milliseconds.
function smooth(line, px, out, o, size) {
  for (let x = 0; x < size; x++) { const g = (x * px) / size, i = g | 0, u = g - i, left = line[i]; out[o++] = left + (line[i + 1] - left) * u * u * (3 - 2 * u); }
}
function blend(rows, a, b, share, out, o, size) {
  for (let x = 0; x < size; x++) { const v = rows[a++]; out[o++] += v + (rows[b++] - v) * share; }
}

/** Adds repeating value noise with `px` by `py` cells to the `size` square field `out`. Unequal cells give streaks. */
function noise(out, size, px, py, amp, rand) {
  const rows = new Float32Array(size * py), line = new Float32Array(px + 1);
  for (let c = 0; c < py; c++) {
    for (let i = 0; i < px; i++) line[i] = amp * (rand() - 0.5);
    line[px] = line[0];
    smooth(line, px, rows, c * size, size);
  }
  for (let y = 0; y < size; y++) {
    const g = (y * py) / size, c = g | 0, v = g - c;
    blend(rows, c * size, ((c + 1) % py) * size, v * v * (3 - 2 * v), out, y * size, size);
  }
}

/** Calls paint(texel, 1 in the middle to 0 at the rim, a random number per dot) for `count` round dots, wrapping at the edges. */
function dots(count, rMin, rMax, rand, paint) {
  for (let i = 0; i < count; i++) {
    const cx = rand() * N, cy = rand() * N, u = rand(), r = rMin + (rMax - rMin) * u * u, k = rand(), s = 1 / (r * r);
    for (let y = ceil(cy - r); y <= cy + r; y++) for (let x = ceil(cx - r); x <= cx + r; x++) {
      const rise = 1 - ((x - cx) * (x - cx) + (y - cy) * (y - cy)) * s;
      if (rise > 0) paint((y & WRAP) * N + (x & WRAP), rise, k);
    }
  }
}

// bump: strength of the normals; tone: 0..255 as [at tone 0, per tone]; rough: 0..1 as [at zero, per height, per tone]
const RECIPES = {
  asphalt: {
    seed: 11, bump: 1.3, tone: [92, 74], rough: [0.97, -0.2, 0], // bump: a little over true (1.1) to stay crisp close up
    fill(h, t, rand) {
      noise(t, N, 6, 6, 0.16, rand); noise(t, N, 24, 24, 0.1, rand);
      noise(h, N, 256, 256, 0.25, rand);
      dots(60000, 0.7, 2.1, rand, (i, rise, k) => { // stones in the bitumen
        if (rise * 0.8 < h[i]) return;
        h[i] = rise * 0.8; t[i] = t[i] * 0.55 + (k - 0.5) * 0.42;
      });
    },
  },
  concrete: {
    seed: 23, bump: 2.6, tone: [172, 52], rough: [0.9, 0, -0.12],
    fill(h, t, rand) {
      for (const [p, a] of [[3, 0.5], [7, 0.35], [19, 0.25], [64, 0.18]]) noise(t, N, p, p, a, rand);
      noise(t, N, 40, 3, 0.16, rand); // rain streaks
      noise(h, N, 128, 128, 0.12, rand); noise(h, N, 16, 16, 0.2, rand);
      dots(420, 0.8, 1.9, rand, (i, rise) => { h[i] -= rise * 0.5; t[i] -= rise * 0.35; }); // air holes
      dots(5000, 0.8, 1.6, rand, (i, rise, k) => { t[i] += (k - 0.5) * 0.3; });
    },
  },
  rubber: {
    seed: 37, bump: 1.1, tone: [200, 60], rough: [0.86, 0, 0.22],
    fill(h, t, rand) {
      noise(h, N, 170, 170, 0.5, rand); noise(h, N, 60, 60, 0.35, rand);
      noise(t, N, 8, 90, 0.5, rand); noise(t, N, 30, 30, 0.4, rand); // scuffing
    },
  },
  metal: { // brushed along U
    seed: 41, bump: 0.5, tone: [218, 50], rough: [0.36, 0.3, 0.1],
    fill(h, t, rand) {
      for (const [px, py, a] of [[2, 256, 0.5], [6, 170, 0.4], [16, 512, 0.45]]) noise(h, N, px, py, a, rand);
      noise(t, N, 5, 5, 0.5, rand);
      for (let i = 0; i < h.length; i++) t[i] = t[i] * 0.5 + h[i] * 0.6;
    },
  },
  anodized: { // bead-blasted, then dyed: fine even grain
    seed: 53, bump: 0.55, tone: [236, 40], rough: [0.33, 0.16, 0.08],
    fill(h, t, rand) {
      noise(h, N, 256, 256, 0.5, rand); noise(h, N, 110, 110, 0.3, rand);
      noise(t, N, 4, 4, 0.35, rand);
      dots(60, 1, 2.2, rand, (i, rise) => { t[i] += rise * 0.4; }); // tiny chips
    },
  },
};

/** Packs row y of one layer, a texel per write: tone, normal and roughness from the two fields. Only the tone can pass 255 (chips in the anodizing). */
function pack(h, t, out, y, bump, t0, t1, r0, rh, rt) {
  const row = y * N, below = ((y - 1) & WRAP) * N, above = ((y + 1) & WRAP) * N;
  for (let x = 0, left = h[row + WRAP], here = h[row]; x < N; x++) {
    const right = h[row + ((x + 1) & WRAP)], nx = (left - right) * bump, ny = (h[below + x] - h[above + x]) * bump, k = 127.5 / sqrt(nx * nx + ny * ny + 1), tone = t[row + x];
    out[row + x] = min(255, t0 + t1 * tone + 0.5) | (128 + nx * k) << 8 | (128 + ny * k) << 16 | (255 * (r0 + rh * here + rt * tone) + 0.5) << 24;
    left = here; here = right;
  }
}

/**
 * Layers of `size` square RGBA texels in DETAIL order. R: tone, an sRGB-coded multiplier of the vertex colour. G, B: the normal's
 * share along U (columns) and V (rows, first row at V 0: upload without flipping), 0.5 is flat. A: roughness.
 */
export function createDetail() {
  const layers = Object.keys(DETAIL).length, data = new Uint8Array(N * N * 4 * layers);
  const h = new Float32Array(N * N), t = new Float32Array(N * N);
  for (const [name, layer] of Object.entries(DETAIL)) {
    const { seed, bump, tone: [t0, t1], rough: [r0, rh, rt], fill } = RECIPES[name];
    fill(h.fill(0), t.fill(0), rng(seed));
    const out = new Uint32Array(data.buffer, layer * N * N * 4, N * N);
    for (let y = 0; y < N; y++) pack(h, t, out, y, bump, t0, t1, r0, rh, rt);
  }
  return { size: N, layers, data };
}

let clouds; // made once: the sky and the ground's stains both ask for them

/** Soft repeating clouds for the sky and for large stains on the ground, one byte per texel. Shared: read only. */
export function createClouds() {
  if (clouds) return clouds;
  const size = 256, f = new Float32Array(size * size), rand = rng(7);
  [0.84, 0.52, 0.32, 0.2, 0.12].forEach((amp, i) => noise(f, size, 4 << i, 4 << i, amp, rand));
  return clouds = { size, data: new Uint8Array(Uint8ClampedArray.from(f, (v) => 255 * (0.5 + v)).buffer) };
}
