import test from 'node:test';
import assert from 'node:assert/strict';
import { KEYS, PAD } from '../src/keys.js';
import { clean, wear, load, save } from '../src/settings.js';
import { BIKE, LIVERY, PARTS, RIDER, fit, paintOf, strokes } from '../src/livery.js';
import { mat } from '../src/look.js';

test('whatever was stored comes back as valid settings', () => {
  const plain = { name: 'MOTARD', number: '45', swing: true, ghost: true, rumble: true, volume: 100, graphics: 'auto', values: false, keys: KEYS, pad: PAD, swap: false, colors: {}, shapes: {} };
  for (const raw of [undefined, null, 7, 'x', [], {}, { colors: null }, { shapes: 'five' }, { shapes: { frontWheel: 'square', tyres: 'five', rearWheel: 'toString' } }, { graphics: 'best' }, { graphics: 'constructor' }, { graphics: 7 }]) assert.deepEqual(clean(raw), plain);
  assert.deepEqual(clean({ name: ' zoé <b>o\'hara-9 and more', number: 'a1b234', swing: false, ghost: false, rumble: false, graphics: 'ultra', values: true, colors: { boots: 0xff0000, frame: 'red', lens: -1, chain: 1, constructor: 1 }, shapes: { rearWheel: 'five' } }), { name: ' ZOE BOHARA-', number: '123', swing: false, ghost: false, rumble: false, volume: 100, graphics: 'ultra', values: true, keys: KEYS, pad: PAD, swap: false, colors: { boots: 0xff0000, chain: 1 }, shapes: { rearWheel: 'five' } });
  assert.deepEqual([0, 35, 100, 101, -5, 2.5, '50', null].map((volume) => clean({ volume }).volume), [0, 35, 100, 100, 100, 100, 100, 100]);
  assert.deepEqual([clean({ name: '', number: '' }).name, clean({ name: '', number: '' }).number], ['', '']);
});

test('storage that is missing or refuses does not stop the game', () => {
  assert.doesNotThrow(() => save(clean()));
  assert.deepEqual(load(), clean());
});

test('chosen colours reach every part they belong to, and the defaults come back', () => {
  const before = structuredClone(LIVERY), tank = mat('paint', 'tank'), lens = mat('lens', 'glass'), frame = paintOf('frame');
  try {
    const ann = clean({ name: 'Ann', number: 7, colors: { tank: 0x112233, panels: 1, glass: 0x445566 } });
    assert.deepEqual([wear(ann), wear({ ...ann, volume: 5 })], [true, false], 'the volume alone paints nothing anew');
    assert.deepEqual([paintOf('tank'), tank.color, paintOf('frame'), lens.color, LIVERY.name, LIVERY.number], [0x112233, 0x112233, frame, 0x445566, 'ANN', '7']);
  } finally { wear(clean()); }
  assert.deepEqual({ ...LIVERY }, before);
  for (const part of PARTS) assert.ok(Number.isInteger(paintOf(part)), part);
  assert.equal(PARTS.length, [BIKE, RIDER].flatMap(Object.values).flatMap(Object.keys).length, 'no name twice');
  assert.throws(() => mat('paint', 'boddy'));
});

test('colours chosen before every part had its own are still on the same parts', () => {
  const { colors } = clean({ colors: { body: 1, accent: 2, rim: 3, dark: 4, frame: 5, tank: 6 } });
  assert.deepEqual(colors, { fender: 1, shroud: 1, side: 1, tail: 1, guards: 1, sliders: 1, tank: 6, stripes: 2, frontRim: 3, rearRim: 3, field: 4, end: 4, plate: 4, frame: 5 });
  assert.deepEqual(clean({ colors }).colors, colors);
  const { colors: rider } = clean({ colors: { suit: 1, panel: 2, helmet: 3, lens: 4, boot: 5, light: 6, number: 7 } });
  assert.deepEqual(rider, { jacket: 1, trousers: 1, gloves: 1, gaiters: 1, jacketPanels: 2, jacketStretch: 2, trouserPanels: 2, trouserStretch: 2, glovePanels: 2, bootPanels: 2, padding: 2, strap: 2, shell: 3, peak: 3, goggles: 3, glass: 4, boots: 5, number: 7, name: 6, backNumber: 6, backName: 6, helmetLines: 6, strapName: 6 });
  assert.deepEqual(clean({ colors: rider }).colors, rider, 'no part has the name of an old colour');
});

test('every character a name or a number can hold can be drawn, and long ones shrink to their place', () => {
  for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 -') for (const line of strokes(c)) for (const [x, y] of line) assert.ok(x >= 0 && x < 0.95 && y >= -0.05 && y <= 1, `${c} at ${x}, ${y}`);
  assert.equal(fit('MOTARD', 'MOTARD'), 1);
  assert.equal(fit('', 'MOTARD'), 1);
  assert.ok(fit('WWWWWWWWWWWW', 'MOTARD') < 0.5 && fit('999', '45', 1.25) > 0.75);
});
