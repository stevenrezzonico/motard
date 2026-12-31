// The surface details and the clouds, computed at start. Each recipe fills a height field and a tone field;
// tone, normal and roughness all come from those two, so they always line up. Everything repeats without a seam.
import { DETAIL, strongest } from './look.js';
import { N, WRAP, noise, rng } from './noise.js';
import asphalt from './detail/asphalt.js';
import concrete from './detail/concrete.js';
import grass from './detail/grass.js';
import cladding from './detail/cladding.js';
import wood from './detail/wood.js';
import metal from './detail/metal.js';
import anodized from './detail/anodized.js';
import paint from './detail/paint.js';
import sheet from './detail/sheet.js';
import rubber from './detail/rubber.js';
import leather from './detail/leather.js';
import cloth from './detail/cloth.js';
import lot from './detail/lot.js';
import cracks from './detail/cracks.js';
import leaves from './detail/leaves.js';
import wire from './detail/wire.js';
import puddles from './detail/puddles.js';
import jersey from './detail/jersey.js';
import tread from './detail/tread.js';
import dirt from './detail/dirt.js';
import cover from './detail/cover.js';

const { min, max, sqrt } = Math;
/**
 * bump: strength of the normals; tone: 0..255 as [at tone 0, per tone]; rough: 0..1 as [at zero, per height, per tone].
 * fill(h, t, rand, there): adds to the height and the tone field, both N by N and 0 before; a fourth field says what is there (1) and what is a hole (0).
 */
const RECIPES = { asphalt, concrete, grass, cladding, wood, metal, anodized, paint, sheet, rubber, leather, cloth, jersey, tread, lot, cracks, puddles, dirt, cover, leaves, wire };

/** Packs row y of one layer, a texel per write: tone, normal and roughness from the two fields. Only the tone can pass 255, of the brightest blades, leaves and lugs. */
function pack(h, t, there, out, y, bump, t0, t1, r0, rh, rt, counted) {
  const row = y * N, below = ((y - 1) & WRAP) * N, above = ((y + 1) & WRAP) * N;
  for (let x = 0, left = h[row + WRAP], here = h[row]; x < N; x++) {
    const right = h[row + ((x + 1) & WRAP)], nx = (left - right) * bump, ny = (h[below + x] - h[above + x]) * bump, k = 127.5 / sqrt(nx * nx + ny * ny + 1), tone = t[row + x], squared = (r0 + rh * here + rt * tone) ** 2;
    out[row + x] = min(255, t0 + t1 * tone + 0.5) | (128 + nx * k) << 8 | (128 + ny * k) << 16 | (there ? 255 * max(0, min(1, there[row + x])) + 0.5 : 255 * min(1, sqrt(sqrt(squared * squared + counted * (1 - k * k / 16256.25)))) + 0.5) << 24;
    left = here; here = right;
  }
}

/**
 * The named layers, `size` square RGBA texels each. R: tone, an sRGB-coded multiplier of the vertex colour. G, B: the normal's
 * share along U (columns) and V (rows, first row at V 0: upload without flipping), 0.5 is flat. A: roughness with the bumps counted in, as
 * if seen from so far that none can be told apart: (roughness^4 + the normal's share off upright^2 * strongest(layer)^2)^(1/4). Sheets with holes: what is there.
 */
export function createLayers(names) {
  const data = new Uint8Array(N * N * 4 * names.length);
  const h = new Float32Array(N * N), t = new Float32Array(N * N), there = new Float32Array(N * N);
  names.forEach((name, i) => {
    if (RECIPES[name].raw) return RECIPES[name].raw(new Uint32Array(data.buffer, i * N * N * 4, N * N));
    const { seed, bump, tone: [t0, t1], rough: [r0, rh, rt], fill } = RECIPES[name], holes = fill.length > 3, counted = strongest(DETAIL[name]) ** 2;
    fill(h.fill(0), t.fill(0), rng(seed), there.fill(0));
    const out = new Uint32Array(data.buffer, i * N * N * 4, N * N);
    for (let y = 0; y < N; y++) pack(h, t, holes && there, out, y, bump, t0, t1, r0, rh, rt, counted);
  });
  return { size: N, layers: names.length, data };
}
/** All of them, in DETAIL order. */
export const createDetail = () => createLayers(Object.keys(DETAIL));

let clouds; // made once

/** Soft repeating clouds for large stains on the ground, one byte per texel. Shared: read only. */
export function createClouds() {
  if (clouds) return clouds;
  const size = 256, f = new Float32Array(size * size), rand = rng(7);
  [0.84, 0.52, 0.32, 0.2, 0.12].forEach((amp, i) => noise(f, size, 4 << i, 4 << i, amp, rand));
  return clouds = { size, data: new Uint8Array(Uint8ClampedArray.from(f, (v) => 255 * (0.5 + v)).buffer) };
}
/** One of them at a place, k to the metre, 0 to 1. */
export const cloud = (x, y, k) => { const { size, data } = createClouds(); return data[((y * k) & (size - 1)) * size + ((x * k) & (size - 1))] / 255; };
