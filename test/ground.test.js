import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Builder } from '../src/builder.js';
import { VERTEX_SIZE } from '../src/gl.js';
import { addGround } from '../src/ground.js';
import { DETAIL } from '../src/look.js';
import { createDetail } from '../src/textures.js';
import { CIRCLES, FEATURES, LOT, TRACKS } from '../src/world.js';

const { size, data } = createDetail(), at = (layer, x, y, c) => data[((DETAIL[layer] * size + y) * size + x) * 4 + c] / 255;
const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const mean = (get) => { let sum = 0; for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) sum += get(x, y); return sum / size ** 2; };

test('the asphalt is as bright as real worn asphalt', () => {
  const g = Builder(), tone = mean((x, y) => linear(at('asphalt', x, y, 0)));
  addGround(g);
  const { vertices } = g.mesh(), floats = new Float32Array(vertices), bytes = new Uint8Array(vertices), light = [];
  for (let i = 0; i < bytes.length; i += VERTEX_SIZE) if (Math.max(Math.abs(floats[i / 4]), Math.abs(floats[i / 4 + 2])) < LOT) light.push(linear(bytes[i + 20] / 255) * tone);
  const all = light.reduce((sum, v) => sum + v, 0) / light.length;
  assert.ok(all > 0.08 && all < 0.13 && Math.min(...light) > 0.055 && Math.max(...light) < 0.16, `${all}, ${Math.min(...light)} to ${Math.max(...light)}`);
});

test('the two soft noises swing about zero, mostly within -1 to 1', () => {
  for (const c of [1, 2]) {
    const noise = (x, y) => at('lot', x, y, c) * 6 - 3, spread = Math.sqrt(mean((x, y) => noise(x, y) ** 2));
    assert.ok(Math.abs(mean(noise)) < 0.05 && spread > 0.5 && spread < 1.2, `${mean(noise)}, ${spread}`);
  }
});

test('the map of the lot lies where the track, the circles and the ramps are', () => {
  const texel = (v) => Math.floor((v / (2 * LOT) + 0.5) * size), map = (x, z, c) => at('lot', texel(x), texel(z), c);
  const rubber = TRACKS[0].line.map((p) => Math.max(...[-3, -2, -1, 0, 1, 2, 3].map((k) => map(p.x - p.tz * k, p.z + p.tx * k, 0))));
  assert.ok(Math.min(...rubber) > 0.3, 'the track has a gap in its racing line');
  assert.ok(map(60, -80, 0) < 0.05, 'open ground is dark with rubber');
  for (const { x, z, radii: [a, b] } of CIRCLES) assert.ok(map(x, z, 0) < 0.05 && Array.from({ length: 24 }, (_, i) => { for (let r = a; r < b; r += 0.5) if (map(x + r * Math.sin(i), z + r * Math.cos(i), 0) > 0.2) return 1; return 0; }).reduce((s, v) => s + v) > 18);
  for (const f of FEATURES) assert.ok(map(f.x + f.cos * (f.width / 2 + 0.5) + f.sin * f.length / 2, f.z - f.sin * (f.width / 2 + 0.5) + f.cos * f.length / 2, 3) > 0.2, `no dirt beside the ${f.type} at ${f.x}, ${f.z}`);
});
