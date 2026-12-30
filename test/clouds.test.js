import test from 'node:test';
import assert from 'node:assert/strict';
import { startClouds } from '../src/clouds.js';
import { PROFILES } from '../src/quality.js';

test('the pieces cover the map of the clouds once, and the scissors are put away', () => {
  for (const [name, quality] of Object.entries(PROFILES)) {
    const calls = [], answers = { getProgramParameter: true, getActiveUniform: { name: 'uSlice' } };
    const gl = new Proxy({}, { get: (_, key) => (/^[A-Z]/.test(key) ? key : (...args) => { calls.push([key, ...args]); return answers[key] ?? {}; }) });
    startClouds(gl, quality)();
    const of = (key) => calls.filter(([k]) => k === key).map((c) => c.slice(1)), size = of('viewport').at(-1)[2], places = new Set();
    for (const [x, y, w, h] of of('scissor')) {
      assert.ok(Number.isInteger(x) && Number.isInteger(y) && w === size / 4 && h === w && x + w <= size && y + h <= size, name);
      places.add(`${x} ${y}`);
    }
    assert.equal(places.size, 16, name);
    assert.deepEqual(of('disable').at(-1), ['SCISSOR_TEST'], name);
  }
});
