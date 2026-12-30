import test from 'node:test';
import assert from 'node:assert/strict';
import { createBikeModel } from '../src/bike.js';
import { VERTEX_SIZE } from '../src/gl.js';
import { LIVERY } from '../src/livery.js';
import { fitParts, startParts } from '../src/parts.js';
import { PROFILES } from '../src/quality.js';
import { createDetail } from '../src/textures.js';
import { createCones } from '../src/world.js';

/** The vertices as the triangles name them, one after the other. */
function corners({ vertices, indices }) {
  const from = Buffer.from(vertices), out = Buffer.alloc(indices.length * VERTEX_SIZE);
  indices.forEach((v, i) => from.copy(out, i * VERTEX_SIZE, v * VERTEX_SIZE, (v + 1) * VERTEX_SIZE));
  return out;
}

for (const profile of ['fast', 'ultra']) test(`made in shares, the meshes for ${profile} are what they are made at once`, async () => {
  const shares = startParts(PROFILES[profile]), whole = {};
  await shares.whole;
  fitParts(whole, createBikeModel(), createCones(), PROFILES[profile]);
  for (const name of ['world', 'movers']) {
    const [a, b] = [shares[name], whole[name]];
    assert.deepEqual([a.casters, a.solids, a.cutCasters], [b.casters, b.solids, b.cutCasters], name);
    assert.ok(corners(a).equals(corners(b)), `${name}: other triangles`);
    if (b.owners) assert.deepEqual(a.owners, b.owners, 'the editor asks whose each triangle is');
  }
  if (profile === 'fast') assert.ok(Buffer.from(shares.detail.data).equals(Buffer.from(createDetail().data)), 'the layers');
});

test('the meshes take nothing from a profile but what fitParts() looks at', () => {
  const read = new Set(), quality = new Proxy(PROFILES.fast, { get: (own, name) => { read.add(name); return own[name]; } });
  fitParts({}, createBikeModel(), createCones(), quality);
  assert.deepEqual([...read].filter((name) => !['fine', 'ao'].includes(name)), []);
});

test('colours chosen together with another profile are in the meshes, and nothing is made twice', () => {
  const parts = {}, fit = (profile) => { const { world, movers } = parts; fitParts(parts, createBikeModel(), createCones(), PROFILES[profile]); return [parts.world !== world, parts.movers !== movers]; }, { paint } = LIVERY;
  assert.deepEqual(fit('normal'), [true, true]);
  assert.deepEqual(fit('high'), [false, false]);
  LIVERY.paint = { tank: 0x123456 };
  assert.deepEqual(fit('normal'), [false, true]);
  LIVERY.paint = paint;
});
