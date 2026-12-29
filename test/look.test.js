import test from 'node:test';
import assert from 'node:assert/strict';
import { SURFACE, SURFACE_COUNT, mat, surfaceData } from '../src/look.js';
import { ENV_GLSL, SKY_GLSL } from '../src/sky.js';

test('every surface fills its row of the table with real numbers', () => {
  const data = surfaceData();
  assert.equal(data.length, SURFACE_COUNT * 12);
  assert.ok(data.every(Number.isFinite), 'a layer or a value has a wrong name');
  assert.equal(data[SURFACE.chrome * 12 + 5], 1, 'chrome is not metal: the names and the rows are out of step');
  assert.throws(() => mat('chrom'));
});

test('the sky and its light go into the shaders without a hole', () => {
  assert.doesNotMatch(SKY_GLSL + ENV_GLSL, /NaN|undefined|\[object/);
});
