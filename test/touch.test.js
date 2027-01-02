import test from 'node:test';
import assert from 'node:assert/strict';
import { stick, toPad } from '../src/touch.js';
import { createInput, createInputState, mapInput } from '../src/input.js';
import { PAD } from '../src/keys.js';

const on = (name, more = {}) => ({ on: name, dx: 0, dy: 0, high: 0.5, ...more });
const ride = (...fingers) => { const memory = createInputState(); let s; for (let t = 0; t < 1; t += 1 / 60) s = mapInput(new Set(), toPad(fingers), memory, 1 / 60); return s; };

test('the left thumb: sideways steers, up is the body forward, a corner is both in full, and a push that strays stays straight', () => {
  assert.deepEqual([stick(0, 0), stick(60, 0), stick(0, -60), stick(-60, 60)].map((v) => v.map((n) => n + 0)), [[0, 0], [1, 0], [0, 1], [-1, -1]]);
  assert.deepEqual([ride(on('stick', { dx: 12, dy: 60 })), ride(on('stick', { dx: 60, dy: 12 }))].map((s) => [s.steer, s.weight]), [[0, -1], [1, 0]]);
  assert.ok(stick(60, 30)[1] < 0 && stick(60, 30)[1] > -0.5);
});

test('the pedals: higher is more, the foot of the gas is the rear brake, the strip between them is both, and sideways leans the body', () => {
  const pedals = (s) => [s.throttle, s.frontBrake, s.rearBrake].map((v) => +v.toFixed(2));
  assert.deepEqual([ride(on('gas', { high: 0.9 })), ride(on('gas', { high: 0.1 })), ride(on('brake', { high: 1.4 })), ride(on('both', { high: 1 }))].map(pedals), [[1, 0, 0], [0, 0, 1], [0, 1, 0], [1, 1, 0]]);
  const some = [0.35, 0.5, 0.7].map((high) => ride(on('gas', { high })).throttle); assert.ok(some[0] < some[1] && some[1] < some[2] && some[2] < 1, String(some));
  assert.deepEqual([10, 70, -70].map((dx) => ride(on('gas', { dx })).sway), [0, 1, -1]);
  const all = ride(on('stick', { dx: 60, dy: 60 }), on('gas', { high: 1, dx: -70 }), on('clutch'));
  assert.ok(all.steer === 1 && all.weight < -0.6 && all.sway < -0.6 && all.throttle === 1 && all.clutch === 1, 'all of it at once');
});

test('the buttons, and the camera: one finger in the middle turns it, two zoom and never pull the clutch', () => {
  for (const name of ['reset', 'camera', 'pause']) assert.equal(mapInput(new Set(), toPad([on(name)]), createInputState(), 1 / 60)[name], true);
  const view = (...fingers) => { const { view, clutch } = ride(...fingers); return [view.x, view.y, view.zoom, clutch]; }, pull = (dx, dy) => on('view', { dx, dy });
  assert.deepEqual([view(pull(5, 9)), view(pull(40, 0)), view(pull(0, -40)), view(pull(0, -40), pull(0, -30)), view(pull(0, 0), pull(0, 0))], [[0, 0, 0, 0], [1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 0]]);
});

test('fingers stand in for a gamepad whatever its buttons were given to, mean nothing once the menu opens, and give way to a key or a real gamepad', () => {
  const listeners = {}, before = Object.getOwnPropertyDescriptor(globalThis, 'navigator'); let real = null, shown = false, cleared = 0;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => [real] } });
  globalThis.addEventListener = (type, listener) => { listeners[type] = listener; };
  const touch = { on: true, pad: toPad([on('gas', { high: 1 }), on('stick', { dx: 60 })]), clear() { cleared++; this.pad = toPad([]); }, hide() { this.on = false; } };
  const read = createInput(() => shown, () => ({ keys: { throttle: 'KeyW' }, pad: { ...PAD, throttle: PAD.camera, camera: PAD.throttle }, swap: true }), touch), now = () => { const s = read(1 / 60); return [s.throttle, s.steer]; };
  assert.deepEqual(now(), [1, 1]);
  shown = true; assert.deepEqual([now(), cleared], [[0, 0], 1]);
  shown = false; touch.pad = toPad([on('gas', { high: 1 })]); now();
  real = { connected: true, mapping: 'standard', index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; now(); assert.ok(touch.on, 'a gamepad that lies on the table');
  real.buttons[2] = { pressed: true, value: 1 }; now(); assert.ok(!touch.on);
  touch.on = true; listeners.keydown({ code: 'KeyW', preventDefault() {} }); now(); assert.ok(!touch.on);
  delete globalThis.addEventListener; Object.defineProperty(globalThis, 'navigator', before);
});
