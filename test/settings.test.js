import test from 'node:test';
import assert from 'node:assert/strict';
import { RIDER, clean, wear, load, save } from '../src/settings.js';
import { BIKE, LIVERY, PARTS, fit, paintOf, strokes } from '../src/livery.js';
import { mat } from '../src/look.js';

test('whatever was stored comes back as valid settings', () => {
  const plain = { name: 'MOTARD', number: '45', swing: true, volume: 100, graphics: 'auto', colors: {}, shapes: {} };
  for (const raw of [undefined, null, 7, 'x', [], {}, { colors: null }, { shapes: 'five' }, { shapes: { frontWheel: 'square', tyres: 'five', rearWheel: 'toString' } }, { graphics: 'best' }, { graphics: 'constructor' }, { graphics: 7 }]) assert.deepEqual(clean(raw), plain);
  assert.deepEqual(clean({ name: ' zoé <b>o\'hara-9 and more', number: 'a1b234', swing: false, graphics: 'ultra', colors: { suit: 0xff0000, frame: 'red', lens: -1, chain: 1, constructor: 1 }, shapes: { rearWheel: 'five' } }), { name: ' ZOE BOHARA-', number: '123', swing: false, volume: 100, graphics: 'ultra', colors: { suit: 0xff0000, chain: 1 }, shapes: { rearWheel: 'five' } });
  assert.deepEqual([0, 35, 100, 101, -5, 2.5, '50', null].map((volume) => clean({ volume }).volume), [0, 35, 100, 100, 100, 100, 100, 100]);
  assert.deepEqual([clean({ name: '', number: '' }).name, clean({ name: '', number: '' }).number], ['', '']);
});

test('storage that is missing or refuses does not stop the game', () => {
  assert.doesNotThrow(() => save(clean()));
  assert.deepEqual(load(), clean());
});

test('chosen colours reach every part they belong to, and the defaults come back', () => {
  const before = { ...LIVERY }, tank = mat('paint', 'tank'), frame = paintOf('frame');
  try {
    const ann = clean({ name: 'Ann', number: 7, colors: { tank: 0x112233, panels: 1, panel: 0x445566 } });
    assert.deepEqual([wear(ann), wear({ ...ann, volume: 5 })], [true, false], 'the volume alone paints nothing anew');
    assert.deepEqual([paintOf('tank'), tank.color, paintOf('frame'), LIVERY.panel, LIVERY.stretch, LIVERY.name, LIVERY.number], [0x112233, 0x112233, frame, 0x445566, 0x445566, 'ANN', '7']);
    wear(clean({ colors: { light: 0x00ff00 } }));
    assert.deepEqual([paintOf('number'), paintOf('name')], [0x00ff00, 0x00ff00], 'a part may follow a colour of the rider');
  } finally { wear(clean()); }
  assert.deepEqual({ ...LIVERY }, before);
  for (const key of Object.values(RIDER).flat()) assert.ok(Number.isInteger(LIVERY[key]), key);
  for (const part of PARTS) assert.ok(Number.isInteger(paintOf(part)), part);
  assert.equal(PARTS.length, Object.values(BIKE).flatMap(Object.keys).length, 'no name twice');
  assert.throws(() => mat('paint', 'boddy'));
});

test('colours chosen before every part had its own are still on the same parts', () => {
  const { colors } = clean({ colors: { body: 1, accent: 2, rim: 3, dark: 4, frame: 5, tank: 6 } });
  assert.deepEqual(colors, { fender: 1, shroud: 1, side: 1, tail: 1, guards: 1, sliders: 1, tank: 6, stripes: 2, frontRim: 3, rearRim: 3, field: 4, end: 4, plate: 4, frame: 5 });
  assert.deepEqual(clean({ colors }).colors, colors);
});

test('every character a name or a number can hold can be drawn, and long ones shrink to their place', () => {
  for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 -') for (const line of strokes(c)) for (const [x, y] of line) assert.ok(x >= 0 && x < 0.95 && y >= -0.05 && y <= 1, `${c} at ${x}, ${y}`);
  assert.equal(fit('MOTARD', 'MOTARD'), 1);
  assert.equal(fit('', 'MOTARD'), 1);
  assert.ok(fit('WWWWWWWWWWWW', 'MOTARD') < 0.5 && fit('999', '45', 1.25) > 0.75);
});
