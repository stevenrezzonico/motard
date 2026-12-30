import test from 'node:test';
import assert from 'node:assert/strict';
import { Builder } from '../src/builder.js';
import wire from '../src/detail/wire.js';
import { VERTEX_SIZE } from '../src/gl.js';
import { N, rng } from '../src/noise.js';
import { PROFILES } from '../src/quality.js';
import { addStands } from '../src/stands.js';
import { LOT } from '../src/world.js';

test('what stands round the lot keeps out of it, within its budget, and the wire throws no shadow', () => {
  for (const [name, most] of [['fast', 14000], ['high', 60000]]) {
    const g = Builder();
    addStands(g.casts(false), PROFILES[name]);
    const { vertices, indices, casters, cutCasters } = g.mesh(), floats = new Float32Array(vertices);
    assert.ok(indices.length / 3 < most && casters / 3 < 2600, `${name}: ${indices.length / 3} triangles, ${casters / 3} casting`);
    assert.equal(cutCasters, 0);
    for (let i = 0; i < floats.length; i += VERTEX_SIZE / 4) assert.ok(Math.max(Math.abs(floats[i]), Math.abs(floats[i + 2])) > LOT + 0.5, `${floats.subarray(i, i + 3)} is in the way`);
  }
});

test('the wire counts as a hole where only yes or no is asked, and as a thin veil from afar', () => {
  const [h, t, there] = [0, 1, 2].map(() => new Float32Array(N * N));
  wire.fill(h, t, rng(wire.seed), there);
  assert.ok(there.every((v) => v < 0.5));
  const cover = there.reduce((sum, v) => sum + v, 0) / there.length / 0.49;
  assert.ok(cover > 0.12 && cover < 0.25, `${cover}`);
});
