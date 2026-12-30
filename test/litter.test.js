import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atTheFeet } from '../src/litter.js';
import { CONTAINERS, LOT } from '../src/world.js';

test('weeds grow at the foot of things: on the lot, beside the containers and not in them', () => {
  const all = atTheFeet();
  assert.ok(all.length % 8 === 0 && all.length / 8 > 2000 && all.length / 8 < 20000, `${all.length / 8} weeds`);
  let beside = 0;
  for (let i = 0; i < all.length; i += 8) {
    const [x, y, z, size] = all.subarray(i, i + 4);
    assert.ok(Math.max(Math.abs(x), Math.abs(z)) < LOT - 0.6 && y === 0 && size > 0);
    for (const c of CONTAINERS) if (!c.y) {
      const u = Math.abs((x - c.x) * c.sin + (z - c.z) * c.cos) - c.halfU, v = Math.abs((x - c.x) * c.cos - (z - c.z) * c.sin) - c.halfV;
      assert.ok(Math.max(u, v) > 0, `in the container at ${c.x}, ${c.z}`);
      if (Math.max(u, v) < 0.15) beside++;
    }
  }
  assert.ok(beside > 200, `${beside} beside containers`);
});
