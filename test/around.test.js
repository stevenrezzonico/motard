import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heightOf, wayOf } from '../src/photo/around.js';

test('the directions are spread evenly, so that an even sky comes out as it is', () => {
  for (const n of [32, 96]) {
    const ways = Array.from({ length: n }, (_, i) => wayOf(i, n)), mean = (f) => ways.reduce((sum, way) => sum + f(way), 0) / n;
    for (const way of ways) assert.ok(Math.abs(Math.hypot(...way) - 1) < 1e-9 && Math.abs(way[1]) > 0.005, 'unit length, and never level: the sheets are');
    for (const k of [0, 1, 2]) {
      assert.ok(Math.abs(mean((way) => way[k])) < 0.02, `as much from one side as from the other: ${k}`);
      assert.ok(Math.abs(mean((way) => way[k] ** 2) - 1 / 3) < 0.01, `no side counts more: ${k}`);
    }
  }
});

test('the sheets rise from below the ground to over the roofs, closest at the ground', () => {
  const heights = Array.from({ length: 10 }, (_, i) => heightOf(i)), steps = heights.slice(1).map((h, i) => h - heights[i]);
  assert.ok(heights[0] < 0 && heights[9] > 10, heights.join(' '));
  assert.equal(steps.indexOf(Math.min(...steps)), 2, 'the last step up to the ground is the smallest, or as small');
});
