import test from 'node:test';
import assert from 'node:assert/strict';
import { N, rng } from '../src/noise.js';
import metal from '../src/detail/metal.js';
import anodized from '../src/detail/anodized.js';
import paint from '../src/detail/paint.js';
import sheet from '../src/detail/sheet.js';

test('tone and roughness of the hard materials fit their bytes: textures.js packs them without a check, so 1.01 would come out as a mirror', () => {
  for (const [name, { seed, tone, rough, fill }] of Object.entries({ metal, anodized, paint, sheet })) {
    const h = new Float32Array(N * N), t = new Float32Array(N * N);
    fill(h, t, rng(seed));
    const bad = h.findIndex((_, i) => { const r = rough[0] + rough[1] * h[i] + rough[2] * t[i], v = tone[0] + tone[1] * t[i]; return !(r >= 0 && r < 1 && v >= 0 && v < 255.5); });
    assert.equal(bad, -1, `${name}: texel ${bad}`);
  }
});
