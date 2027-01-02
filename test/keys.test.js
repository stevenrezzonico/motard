// Own keys and buttons: what is given to what, and that the bike and the menu hear them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTIONS, KEYS, PAD, bind, cleanKeys, cleanPad, free, guide, keyName } from '../src/keys.js';
import { createInput, createInputState, mapInput, toStandard } from '../src/input.js';

const pad = (pressed = {}, axes = [0, 0, 0, 0]) => ({ connected: true, mapping: 'standard', index: 0, axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: !!pressed[i], value: pressed[i] ?? 0 })) });
const ride = (keys, p, binds, seconds = 1) => { const memory = createInputState(); let s; for (let t = 0; t < seconds; t += 1 / 60) s = mapInput(new Set(keys), p, memory, 1 / 60, { keys: KEYS, pad: PAD, swap: false, ...binds }); return s; };

test('a key that something else had changes places with it, so nothing is ever without one', () => {
  const keys = bind(KEYS, 'throttle', 'KeyS');
  assert.deepEqual([keys.throttle, keys.frontBrake], ['KeyS', 'KeyW']);
  assert.deepEqual(bind(KEYS, 'throttle', 'KeyP'), { ...KEYS, throttle: 'KeyP' });
  assert.deepEqual(bind(KEYS, 'throttle', 'KeyW'), KEYS);
  let all = PAD; for (let i = 0; i < 200; i++) all = bind(all, Object.keys(PAD)[i % 13], (i * 7) % 16);
  assert.equal(new Set(Object.values(all)).size, Object.keys(PAD).length);
});

test('whatever was stored comes back as a full set', () => {
  for (const raw of [undefined, null, 5, {}, { throttle: 'Escape' }, { throttle: 'KeyS' }, { throttle: 7 }, { other: 'KeyP' }]) assert.deepEqual(cleanKeys(raw), KEYS);
  for (const raw of [undefined, 'x', { throttle: 16 }, { throttle: 0 }, { throttle: '5' }]) assert.deepEqual(cleanPad(raw), PAD);
  const own = { ...bind(KEYS, 'throttle', 'KeyS'), more: 1 }; assert.deepEqual(cleanKeys(own), bind(KEYS, 'throttle', 'KeyS'));
  assert.deepEqual(['KeyA', 'Digit1', 'Space', 'Enter', 'NumpadAdd', 'Escape', 'Tab', 'F5', 'ControlLeft', 'AltRight', 'MetaLeft', '<b>', ''].map(free), [true, true, true, true, true, false, false, false, false, false, false, false, false]);
});

test('every key and button does what it was given to, and no longer what it did', () => {
  const keys = bind(bind(KEYS, 'throttle', 'KeyP'), 'steerLeft', 'KeyD');
  assert.deepEqual([ride(['KeyP'], null, { keys }).throttle, ride(['KeyW'], null, { keys }).throttle, ride(['KeyD'], null, { keys }).steer, ride(['KeyA'], null, { keys }).steer], [1, 0, -1, 1]);
  const buttons = bind(bind(PAD, 'throttle', 2), 'rearBrake', 6);
  assert.deepEqual([ride([], pad({ 2: 1 }), { pad: buttons }).throttle, ride([], pad({ 7: 1 }), { pad: buttons }).throttle], [1, 0]);
  assert.ok(ride([], pad({ 2: 1 }), { pad: buttons }, 0.05).throttle < 0.3, 'a button is pulled bit by bit');
  const half = ride([], pad({ 6: 0.5 }), { pad: buttons }); assert.ok(half.rearBrake > 0.2 && half.rearBrake < 0.6 && !half.frontBrake, 'a trigger as far as it is pulled');
  assert.equal(ride([], pad({ 4: 1 }), { pad: buttons }).frontBrake, 1);
  assert.equal(ride([], pad({ 7: 0.9 }), { pad: bind(PAD, 'clutch', 7) }).clutch, 1);
  const left = pad({}, [0.9, 0, 0, 0]), right = pad({}, [0, 0, 0.9, 0]);
  assert.ok(ride([], left, { swap: true }).sway > 0.8 && !ride([], left, { swap: true }).steer && ride([], right, { swap: true }).steer > 0.8);
  assert.ok(ride(['Escape'], null, {}, 0.01).pause);
  for (const name in KEYS) for (const other in KEYS) if (name !== other) assert.notEqual(KEYS[name], KEYS[other]);
});

test('the gamepad moves the menu as ever, tells which button was pressed, and nothing held goes on under another name', () => {
  let shown = false, now = pad(); globalThis.addEventListener = () => {}; Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [now] }, configurable: true });
  const read = createInput(() => shown, () => ({ keys: KEYS, pad: bind(bind(PAD, 'mute', 9), 'camera', 1), swap: false })), next = (p = now) => { now = p; return read(1 / 60); };
  delete globalThis.addEventListener;
  assert.equal(next().button, -1); assert.deepEqual([next(pad({ 2: 1 })).button, next().button], [2, -1]);
  assert.equal(next(pad({ 1: 1 })).camera, true);
  shown = true; assert.equal(next().reset, false, 'B was pressed for something else'); next(pad());
  assert.deepEqual([next(pad({ 1: 1 })).reset, next(pad({ 13: 1 })).nav.y, next(pad({ 9: 1 })).pause], [true, -1, true]);
  shown = false; assert.equal(next().mute, false, 'Menu closed the menu, and that is all'); next(pad()); assert.equal(next(pad({ 9: 1 })).mute, true);
});

test('a controller without a mapping has X and both sticks to press, too', () => {
  const raw = (i) => ({ mapping: '', id: 'Xbox 045e', axes: [0, 0, 0, -1, -1, 0, 0, 0, 0, 2], buttons: Array.from({ length: 15 }, (_, k) => ({ pressed: k === i, value: +(k === i) })) });
  for (const [hid, standard] of [[3, 2], [13, 10], [14, 11]]) assert.ok(toStandard(raw(hid)).buttons[standard].pressed);
});

test('the table in the picture names what the player has', () => {
  const text = (binds) => guide({ keys: KEYS, pad: PAD, swap: false, ...binds }).map((row) => row.join(' | ')).join('\n');
  assert.match(text(), /Throttle \| RT \| W\n.*\nRear brake \| LB \| Space\nSteer \| Left stick \| A D\n.*↑ ↓ ← →\nClutch pop \| A or RB, release \| Left Shift/);
  assert.match(text({ keys: bind(KEYS, 'throttle', 'Digit1'), pad: bind(PAD, 'throttle', 2), swap: true }), /Throttle \| X \| 1\n.*\n.*\nSteer \| Right stick/);
  assert.match(text({ pad: bind(PAD, 'up', 2) }), /Custom camera \| X ↓ ← →, RB \+ X ↓ \| I K J L, U O/);
  for (const [name, [, key]] of Object.entries(ACTIONS)) if (key) assert.ok(keyName(key).length < 12, name);
});
