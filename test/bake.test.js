import test from 'node:test';
import assert from 'node:assert/strict';
import { DETAIL } from '../src/look.js';
import { FINE, FINE_GLSL, MEGABYTES } from '../src/photo/bake.js';
import { RECIPES } from '../src/photo/recipes.js';

test('every baked surface has a detail layer and a place of its own, and together they fit the graphics memory', () => {
  for (const [name, { side = 2048, tile, deep }] of Object.entries(RECIPES)) assert.ok((name in DETAIL || name === 'wear') && [1024, 2048].includes(side) && tile > 0 && deep > 0, name);
  const places = Object.values(FINE), reliefs = Math.ceil(places.length / 2);
  assert.equal(new Set(places).size, Object.keys(RECIPES).length);
  assert.ok(places.every((p) => p < 100 || p >= 100 + reliefs), 'the first layers of the smaller texture hold the relief');
  assert.ok(MEGABYTES > 0 && MEGABYTES <= 350, `${MEGABYTES} MB`);
});

test('the shader asks for the layers of look.js, and every number in it is a float', () => {
  for (const [name, place] of Object.entries(FINE)) if (name in DETAIL) assert.ok(FINE_GLSL.includes(`layer == ${DETAIL[name]}. ? ${place.toFixed(1)}`), name);
  assert.ok(!/undefined|NaN|\? -?\d+ :/.test(FINE_GLSL));
});
