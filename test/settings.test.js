import test from 'node:test';
import assert from 'node:assert/strict';
import { PARTS, clean, wear, load, save } from '../src/settings.js';
import { LIVERY, fit, strokes } from '../src/livery.js';
import { mat } from '../src/look.js';

test('whatever was stored comes back as valid settings', () => {
  const plain = { name: 'MOTARD', number: '45', swing: true, volume: 100, graphics: 'auto', colors: {} };
  for (const raw of [undefined, null, 7, 'x', [], {}, { colors: null }, { graphics: 'best' }, { graphics: 'constructor' }, { graphics: 7 }]) assert.deepEqual(clean(raw), plain);
  assert.deepEqual(clean({ name: ' zoé <b>o\'hara-9 and more', number: 'a1b234', swing: false, graphics: 'ultra', colors: { body: 0xff0000, rim: 'red', lens: -1, chain: 1, constructor: 1 } }), { name: ' ZOE BOHARA-', number: '123', swing: false, volume: 100, graphics: 'ultra', colors: { body: 0xff0000 } });
  assert.deepEqual([0, 35, 100, 101, -5, 2.5, '50', null].map((volume) => clean({ volume }).volume), [0, 35, 100, 100, 100, 100, 100, 100]);
  assert.deepEqual([clean({ name: '', number: '' }).name, clean({ name: '', number: '' }).number], ['', '']);
});

test('storage that is missing or refuses does not stop the game', () => {
  assert.doesNotThrow(() => save(clean()));
  assert.deepEqual(load(), clean());
});

test('chosen colours reach every part they belong to, and the defaults come back', () => {
  const before = { ...LIVERY }, paint = mat('paint', 'tank');
  try {
    const ann = clean({ name: 'Ann', number: 7, colors: { body: 0x112233 } });
    assert.deepEqual([wear(ann), wear({ ...ann, volume: 5 })], [true, false], 'the volume alone paints nothing anew');
    assert.deepEqual([LIVERY.body, LIVERY.tank, paint.color, LIVERY.frame, LIVERY.name, LIVERY.number], [0x112233, 0x112233, 0x112233, before.frame, 'ANN', '7']);
  } finally { wear(clean()); }
  assert.deepEqual({ ...LIVERY }, before);
  for (const key of Object.values(PARTS).flatMap((group) => Object.values(group).flat())) assert.ok(Number.isInteger(LIVERY[key]), key);
  assert.throws(() => mat('paint', 'boddy'));
});

test('every character a name or a number can hold can be drawn, and long ones shrink to their place', () => {
  for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 -') for (const line of strokes(c)) for (const [x, y] of line) assert.ok(x >= 0 && x < 0.95 && y >= -0.05 && y <= 1, `${c} at ${x}, ${y}`);
  assert.equal(fit('MOTARD', 'MOTARD'), 1);
  assert.equal(fit('', 'MOTARD'), 1);
  assert.ok(fit('WWWWWWWWWWWW', 'MOTARD') < 0.5 && fit('999', '45', 1.25) > 0.75);
});
