// Procedural noise that repeats without a seam: soft noise, dots, scratches, cells and warping, on square fields of numbers.
const { abs, ceil, cos, floor, max, min, sin, sqrt } = Math;
export const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Texels along one side of a detail layer; a power of two. */
export const N = 512, WRAP = N - 1;

// One row at a time in functions of their own: called often, they are compiled within the first milliseconds.
function smooth(line, px, out, o, size) {
  for (let x = 0; x < size; x++) { const g = (x * px) / size, i = g | 0, u = g - i, left = line[i]; out[o++] = left + (line[i + 1] - left) * u * u * (3 - 2 * u); }
}
function blend(rows, a, b, share, out, o, size) {
  for (let x = 0; x < size; x++) { const v = rows[a++]; out[o++] += v + (rows[b++] - v) * share; }
}

/** Adds repeating value noise with `px` by `py` cells to the `size` square field `out`. Unequal cells give streaks. */
export function noise(out, size, px, py, amp, rand) {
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
export function dots(count, rMin, rMax, rand, paint) {
  for (let i = 0; i < count; i++) {
    const cx = rand() * N, cy = rand() * N, u = rand(), r = rMin + (rMax - rMin) * u * u, k = rand(), s = 1 / (r * r);
    for (let y = ceil(cy - r); y <= cy + r; y++) for (let x = ceil(cx - r); x <= cx + r; x++) {
      const rise = 1 - ((x - cx) * (x - cx) + (y - cy) * (y - cy)) * s;
      if (rise > 0) paint((y & WRAP) * N + (x & WRAP), rise, k);
    }
  }
}


/**
 * Calls paint(texel, how much of it is covered: 0..1, a random number per scratch) along `count` hairlines of `short` to `long` texels, wrapping at the edges.
 * lean: how far from U they may point, bend: how far they may turn on their way, both in radians.
 */
export function scratches(count, short, long, lean, bend, rand, paint) {
  for (let i = 0; i < count; i++) {
    const u = rand(), length = short + (long - short) * u * u, k = rand(), turn = (rand() - 0.5) * 2 * bend / length;
    let x = rand() * N, y = rand() * N, a = (rand() - 0.5) * 2 * lean;
    for (let s = 1; s < length; s++) {
      const c = cos(a), d = sin(a), along = abs(c) > abs(d), step = 1 / max(abs(c), abs(d)), cover = min(1, 4 * s / length, 4 - 4 * s / length); // thin at both ends
      x += c * step; y += d * step; a += turn;
      const p = along ? y : x, side = floor(p), share = p - side, q = floor(along ? x : y) & WRAP, one = side & WRAP, two = (side + 1) & WRAP;
      paint(along ? one * N + q : q * N + one, (1 - share) * cover, k); paint(along ? two * N + q : q * N + two, share * cover, k);
    }
  }
}

/**
 * Repeating cells round scattered points, `n` by `n` of them on a detail layer. Calls paint(texel, d1, d2, k) with the distances to the nearest and
 * the second nearest point, in cells, and the nearest one's random number: d2 - d1 is 0 along the borders, which makes cracks, stones and crystals.
 */
export function cells(n, rand, paint) {
  const px = new Float32Array(n * n), py = new Float32Array(n * n), key = new Float32Array(n * n), step = n / N;
  for (let i = 0; i < n * n; i++) { px[i] = rand(); py[i] = rand(); key[i] = rand(); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x * step, v = y * step, cu = floor(u), cv = floor(v);
    let d1 = 9, d2 = 9, k = 0;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const at = (cv + j + n) % n * n + (cu + i + n) % n, dx = cu + i + px[at] - u, dy = cv + j + py[at] - v, d = dx * dx + dy * dy;
      if (d < d1) { d2 = d1; d1 = d; k = key[at]; } else if (d < d2) d2 = d;
    }
    paint(y * N + x, sqrt(d1), sqrt(d2), k);
  }
}

/** Reads field `f` at places pushed aside by the fields `a` and `b`, up to `by` texels: straight things become natural ones. Returns a new field. */
export function warp(f, a, b, by) {
  const out = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, u = x + a[i] * by, v = y + b[i] * by, x0 = floor(u), y0 = floor(v), s = u - x0, t = v - y0;
    const at = (p, q) => f[(q & WRAP) * N + (p & WRAP)], top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * s, low = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * s;
    out[i] = top + (low - top) * t;
  }
  return out;
}
