import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDetail, createClouds } from '../src/textures.js';
import { rng } from '../src/noise.js';
import { DETAIL } from '../src/look.js';

const detail = createDetail(), clouds = createClouds();

/** Mean step between neighbours inside the tile and across its edge, along both directions; `get(x, y)` reads one channel. */
function steps(size, get) {
  let inside = 0, edge = 0;
  for (let i = 0; i < size; i++) {
    edge += Math.abs(get(0, i) - get(size - 1, i)) + Math.abs(get(i, 0) - get(i, size - 1));
    for (let j = 1; j < size; j++) inside += Math.abs(get(j, i) - get(j - 1, i)) + Math.abs(get(i, j) - get(i, j - 1));
  }
  return { inside: inside / (size - 1), edge };
}

test('random numbers keep their sequence', () => {
  const rand = rng(3);
  assert.deepEqual([rand(), rand(), rand()], [0.7202267837710679, 0.03866216051392257, 0.4561921926215291]);
});

test('every layer repeats without a seam, is not flat and is not clamped', () => {
  const { size, layers, data } = detail;
  assert.equal(layers, Object.keys(DETAIL).length);
  assert.equal(data.length, size * size * 4 * layers);
  for (const [name, layer] of Object.entries(DETAIL)) if (name !== 'cover') for (let c = 0; c < 4; c++) { // that one is a map of the lot, see terrain.test.js
    const get = (x, y) => data[(layer * size * size + y * size + x) * 4 + c], { inside, edge } = steps(size, get);
    let ends = 0, sum = 0;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const v = get(x, y); sum += v; ends += v === 0 || (v === 255 && c < 3); }
    assert.ok(inside > 0, `${name} ${c} is flat`);
    assert.ok(edge < inside * 1.5, `${name} ${c}: seam ${edge}, inside ${inside}`);
    if (c < 3 || !['leaves', 'wire'].includes(name)) assert.ok(ends < size * size * 0.01, `${name} ${c}: ${ends} texels at the end of the range`);
    if (c === 1 || c === 2) assert.ok(Math.abs(sum / (size * size) - 127.5) < 1, `${name}: normals lean`);
  }
});

test('normals follow the stones: both point down the slope of the height kept in the roughness', () => {
  const { size, data } = detail, at = (x, y, c) => data[((y & (size - 1)) * size + (x & (size - 1))) * 4 + c]; // asphalt, layer 0: higher is smoother
  let u = 0, v = 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    u += (at(x + 1, y, 3) - at(x - 1, y, 3)) * (at(x, y, 1) - 127.5);
    v += (at(x, y + 1, 3) - at(x, y - 1, 3)) * (at(x, y, 2) - 127.5);
  }
  assert.ok(u > 0 && v > 0 && Math.abs(u / v - 1) < 0.1, `${u} ${v}`);
});

test('the bumps are counted into the roughness, and taking them off again leaves the plain one', () => {
  const { size, data } = detail, from = DETAIL.concrete * size * size * 4; // its bump is 1 in the table, its recipe asks for 0.9 with stains
  let counted = 0, plain = 0;
  for (let i = from; i < from + size * size * 4; i += 4) {
    const m = (data[i + 3] / 255) ** 4, tilt = (data[i + 1] / 127.5 - 1) ** 2 + (data[i + 2] / 127.5 - 1) ** 2;
    counted += m; plain += Math.max(0, m - tilt) ** 0.25;
  }
  assert.ok(Math.abs(plain / size ** 2 - 0.9) < 0.02, `${plain / size ** 2}`);
  assert.ok((counted / size ** 2) ** 0.25 > plain / size ** 2, 'no rougher from afar');
});

test('clouds repeat without a seam and are made once', () => {
  const { size, data } = clouds, { inside, edge } = steps(size, (x, y) => data[y * size + x]);
  assert.equal(data.length, size * size);
  assert.ok(edge < inside * 1.5, `seam ${edge}, inside ${inside}`);
  assert.equal(createClouds(), clouds);
});

test('the same result every run', () => assert.deepEqual(createDetail(), detail));
