import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STREWN } from '../src/photo/strewn.js';
import { createTiles, look } from '../src/photo/tiles.js';

test('the meshes of what grows and lies about hold together, and their corners fit into a byte', () => {
  for (const [corners, turns] of STREWN) {
    assert.ok(corners.length < 256 && turns.length % 3 === 0);
    assert.equal(new Set(turns).size, corners.length);
    assert.ok(turns.every((i) => i >= 0 && i < corners.length));
  }
});

test('only squares of ground that the picture shows, within reach, on which something grows are taken', () => {
  let drawn = 0, taken;
  const gl = new Proxy({}, { get: (_, name) => name === 'bufferSubData' ? (a, b, list, c, n) => { taken = Array.from(list.subarray(0, n)); } : name === 'drawElementsInstanced' ? (a, b, c, d, n) => { drawn = n; } : () => ({}) });
  // looks along +x with a quarter turn of view: w is x, and both sides of the picture lie at 45 degrees
  look({ viewProj: { elements: [0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0] } });
  const tiles = createTiles(gl, { gap: 0.5, side: 4, reach: 20, mesh: STREWN[2], there: (x, z) => z > 0 });
  tiles.pick({ x: 0, y: 1, z: 0 }); tiles.draw();
  assert.ok(taken.length > 20 && drawn === taken.length / 2 * 16, `${taken.length / 2} squares`);
  for (let i = 0; i < taken.length; i += 2) {
    const x = taken[i] * 2 + 1, z = taken[i + 1] * 2 + 1;
    assert.ok(z > 0 && Math.hypot(x, z) < 20 + 2 && z - x < 3, `${x} ${z}`);
  }
});
