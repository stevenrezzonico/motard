// What the lens of `photo` is focused on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLens, focusOn } from '../src/photo/lens.js';
import { photo } from '../src/photo/block.js';
import { PROFILES } from '../src/quality.js';

const frame = (half) => { const f = new Float32Array(64); f[41] = half; return f; }; // half the height of the picture 1 m away

test('the whole bike is sharp, and a wide lens keeps more sharp than a long one', () => {
  for (const far of [1, 3, 8, 40]) {
    focusOn(frame(0.5), far);
    assert.ok(photo[12] > 0);
    assert.ok(1 / photo[13] < far && 1 / photo[14] > far);
    if (far >= 3) assert.ok(1 / photo[14] - 1 / photo[13] > 1.19);
  }
  const long = photo[12];
  focusOn(frame(1), 40);
  assert.ok(photo[12] < long / 3);
});

test('all is sharp for the cameras the rider wears', () => {
  for (const far of [-0.4, 0, 0.5]) { focusOn(frame(0.7), far); assert.equal(photo[12], 0); assert.ok(photo.every(Number.isFinite)); }
});

test('one spark or one broken pixel does not light up the whole picture', () => {
  const codes = [], gl = new Proxy({ shaderSource: (_, code) => codes.push(code), getProgramParameter: (_, what) => what === 'LINK_STATUS' }, { get: (o, name) => o[name] ?? (/^[A-Z]/.test(name) ? name : () => ({})) });
  createLens(gl, Object.values(PROFILES).find((q) => q.photo));
  assert.ok(codes.some((code) => +code.match(/clamp\(litBeside\(.*\), 0\., ([\d.e]+)\)/)?.[1] < 1e4));
});
