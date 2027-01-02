import test from 'node:test';
import assert from 'node:assert/strict';
import { toPad, motorOf } from '../src/touch.js';
import { drags } from '../src/drag.js';
import { createInput, createInputState, mapInput } from '../src/input.js';
import { PAD } from '../src/keys.js';

const on = (name, more = {}) => ({ on: name, dx: 0, dy: 0, ...more });
const ride = (...fingers) => { const memory = createInputState(); let s; for (let t = 0; t < 1; t += 1 / 60) s = mapInput(new Set(), toPad(fingers), memory, 1 / 60); return s; };

const shown = (s) => [s.steer, s.throttle, s.frontBrake, s.sway, s.weight].map((v) => +v.toFixed(2) + 0);

test('the left stick: up is gas, down the front brake, sideways steers; a corner is both in full, and a thumb that strays does nothing it should not', () => {
  const left = (dx, dy) => shown(ride(on('ride', { dx, dy }))).slice(0, 3);
  assert.deepEqual([left(0, 0), left(0, -60), left(0, 60), left(60, 0), left(-60, -60), left(60, 60)], [[0, 0, 0], [0, 1, 0], [0, 0, 1], [1, 0, 0], [-1, 1, 0], [1, 0, 1]]);
  assert.deepEqual([left(6, -60), left(0, 7), left(0, -7), left(52, 13), left(52, -13)], [[0, 1, 0], [0, 0, 0], [0, 0, 0], [1, 0, 0], [1, 0, 0]]);
  const some = [15, 25, 40].map((up) => left(0, -up)[1]); assert.ok(0 < some[0] && some[0] < some[1] && some[1] < some[2] && some[2] < 1, String(some));
  assert.ok(left(25, -52)[0] > 0.15, 'one can steer a little with the gas open');
});

test('the right stick is the body, as on the gamepad, and the buttons come on top: all of it at once', () => {
  const right = (dx, dy) => shown(ride(on('body', { dx, dy }))).slice(3);
  assert.deepEqual([right(60, 0), right(-60, 0), right(0, -60), right(0, 60), right(0, 5)], [[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]]);
  const all = ride(on('ride', { dx: 60, dy: -60 }), on('body', { dx: -40, dy: 40 }), on('frontBrake'), on('rearBrake'), on('clutch'));
  assert.ok(all.steer === 1 && all.throttle === 1 && all.frontBrake === 1 && all.rearBrake === 1 && all.clutch === 1 && all.sway < -0.5 && all.weight < -0.5);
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
  const touch = { on: true, pad: toPad([on('ride', { dx: 60, dy: -60 })]), clear() { cleared++; this.pad = toPad([]); }, hide() { this.on = false; } };
  const read = createInput(() => shown, () => ({ keys: { throttle: 'KeyW' }, pad: { ...PAD, throttle: PAD.camera, camera: PAD.throttle }, swap: true }), touch), now = () => { const s = read(1 / 60); return [s.throttle, s.steer]; };
  assert.deepEqual(now(), [1, 1]);
  shown = true; assert.deepEqual([now(), cleared], [[0, 0], 1]);
  shown = false; touch.pad = toPad([on('ride', { dy: -60 })]); now();
  real = { connected: true, mapping: 'standard', index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; now(); assert.ok(touch.on, 'a gamepad that lies on the table');
  real.buttons[2] = { pressed: true, value: 1 }; now(); assert.ok(!touch.on);
  touch.on = true; listeners.keydown({ code: 'KeyW', preventDefault() {} }); now(); assert.ok(!touch.on);
  delete globalThis.addEventListener; Object.defineProperty(globalThis, 'navigator', before);
});

test('a phone shakes with the same orders as a gamepad, the harder the longer, and not before the first tap', () => {
  const told = [], nav = { vibrate: (ms) => told.push(ms), userActivation: { hasBeenActive: false } }, motor = motorOf(nav), shake = (strongMagnitude, weakMagnitude) => motor.playEffect('dual-rumble', { duration: 120, strongMagnitude, weakMagnitude });
  shake(1, 0); assert.deepEqual(told, []); nav.userActivation.hasBeenActive = true;
  shake(1, 0); shake(0.5, 0); shake(0, 0.5); shake(0.1, 0.2); motor.reset(); assert.deepEqual(told, [60, 30, 18, 0]);
  assert.equal(motorOf({}), undefined, 'an iPhone'); assert.equal(motorOf(undefined), undefined);
});

test('a finger turns the picture, a second one zooms, one that stays clicks, and one that began elsewhere does nothing', () => {
  const on = {}, el = { addEventListener: (type, f) => { on[type] = f; }, setPointerCapture() {} }, told = [], at = (pointerId, clientX, clientY = 0) => ({ pointerId, clientX, clientY });
  drags(el, (e) => e.clientX >= 0, (x, y) => told.push(['turn', x, y]), (by) => told.push(['zoom', by]), () => told.push(['click']));
  on.pointerdown(at(1, 10)); on.pointermove(at(1, 12)); on.pointerup(at(1, 12)); assert.deepEqual(told.splice(0), [['click']]);
  on.pointerdown(at(1, 10)); on.pointermove(at(1, 20, 5)); assert.deepEqual(told.splice(0), [['turn', 10, 5]]);
  on.pointerdown(at(2, 120, 5)); on.pointermove(at(2, 220, 5)); on.pointerup(at(2, 220, 5)); assert.deepEqual(told.splice(0), [['zoom', 2]]);
  on.pointermove(at(1, 30, 5)); on.pointercancel(at(1)); on.pointermove(at(1, 99)); assert.deepEqual(told.splice(0), [['turn', 10, 0]]);
  on.pointerdown(at(3, -5)); on.pointermove(at(3, 50)); on.pointerup(at(3, 50)); assert.deepEqual(told, []);
});
