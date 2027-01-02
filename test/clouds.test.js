import test from 'node:test';
import assert from 'node:assert/strict';
import { startClouds } from '../src/clouds.js';
import { startClouds as startPhotoClouds } from '../src/photo/clouds.js';
import { PROFILES } from '../src/quality.js';

const record = (quality) => { // what goes to the card
  const calls = [], answers = { getProgramParameter: true, getActiveUniform: { name: 'uSlice' } };
  const gl = new Proxy({}, { get: (_, key) => (/^[A-Z]/.test(key) ? key : (...args) => { calls.push([key, ...args]); return answers[key] ?? {}; }) });
  (quality.photo ? startPhotoClouds : startClouds)(gl, quality)();
  return (key) => calls.filter(([k]) => k === key).map((c) => c.slice(1));
};

test('the pieces cover the map of the clouds once, and the scissors are put away', () => {
  for (const [name, quality] of Object.entries(PROFILES)) {
    const of = record(quality), size = of('viewport').at(-1)[2], places = new Set(), side = size / (quality.photo ? 8 : 4);
    for (const [x, y, w, h] of of('scissor')) {
      assert.ok(Number.isInteger(x) && Number.isInteger(y) && w === side && h === side && x + w <= size && y + h <= size, name);
      places.add(`${x} ${y}`);
    }
    assert.equal(places.size, (size / side) ** 2, name);
    assert.deepEqual(of('disable').at(-1), ['SCISSOR_TEST'], name);
  }
});

test('the light in the clouds of photo is read where it was written', () => {
  const codes = record(PROFILES.ultra)('shaderSource').map(([, code]) => code), code = codes.find((c) => c.includes('vec2 into('));
  assert.doesNotMatch(codes.join(), /NaN|undefined|\[object/);
  const { abs, sqrt, sign } = Math; // one of the two axes: they are alike
  const [into, outOf] = ['into', 'outOf'].map((name) => { const [, own, body] = code.match(new RegExp(`vec2 ${name}\\(vec2 (\\w+)\\) \\{(.*)\\}`)); return new Function('abs', 'sqrt', 'sign', own, body.replace('vec2 x', 'let x')).bind(null, abs, sqrt, sign); });
  for (let uv = 0.01; uv < 1; uv += 0.07) assert.ok(abs(into(outOf(uv)) - uv) < 1e-9, `${uv}`);
  assert.ok(abs(outOf(1) - 30) < 1e-9, 'the light ends before the field does');
});
