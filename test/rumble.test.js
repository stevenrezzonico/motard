import test from 'node:test';
import assert from 'node:assert/strict';
import { createBike, stepBike } from '../src/physics.js';
import { createRumble, feelOf } from '../src/rumble.js';
import { createInput } from '../src/input.js';

const DT = 1 / 60, bike = (v = 0) => { const b = createBike(); b.vel.z = b.speed = b.sim.wheelSpeed = v; b.gear = v > 9 ? 2 : 1; return b; };
/** The motors of a gamepad that write down what they are told. */
const gamepad = (...effects) => { const told = [], m = { effects, resets: 0, told, playEffect(type, how) { told.push({ type, ...how }); return Promise.reject(new Error('hidden')); }, reset() { m.resets++; return Promise.resolve(); } }; return m; };
function ride(b, control, seconds, motors, rumble = createRumble()) {
  for (let t = 0; t < seconds; t += DT) { stepBike(b, control, DT); rumble.update(b, b.events.splice(0), motors, DT); }
  return rumble;
}

test('the motors tell the ground, the front and the rear tyre apart, and rest on a smooth ride', () => {
  const all = (b) => Object.values(feelOf(b, 0)), calm = bike(14), grass = bike(14), slow = bike(3), front = bike(14), rear = bike(14), near = bike(14);
  assert.deepEqual(all(calm), [0, 0, 0, 0]);
  grass.wheels.rear.turf = slow.wheels.rear.turf = 1; front.wheels.front.slip = rear.wheels.rear.slip = near.wheels.front.near = 1;
  assert.ok(feelOf(grass, 0).strong > 2 * feelOf(slow, 0).strong && feelOf(slow, 0).strong > 0);
  assert.ok(feelOf(front, 0).left > 0.5 && !feelOf(front, 0).right && feelOf(rear, 0).right > 0.5 && !feelOf(rear, 0).left);
  assert.ok(feelOf(near, 0).left > 0 && feelOf(near, 0).left < feelOf(front, 0).left, 'a warning before it lets go');
  front.crashed = 'lowside'; assert.deepEqual(all(front), [0, 0, 0, 0]);
});

test('standing and rolling along give no order at all; a drop is felt as hard as it is, and then it is over', () => {
  const still = gamepad('dual-rumble'); ride(bike(), {}, 1, still); ride(bike(12), { throttle: 0.15 }, 1, still);
  assert.deepEqual([still.told.length, still.resets], [0, 0]);
  const hardest = (height) => { const b = bike(8), m = gamepad('dual-rumble'); b.pos.y += height; ride(b, {}, 2.5, m); assert.ok(!b.crashed && m.resets > 0 && m.told.every((e) => e.type === 'dual-rumble' && e.duration > 50 && e.duration < 250 && !('leftTrigger' in e))); return Math.max(...m.told.map((e) => e.strongMagnitude)); };
  const [low, high] = [0.3, 2].map(hardest); assert.ok(low > 0.05 && high > low + 0.25 && high <= 1, `${low}, ${high}`);
});

test('a fall is felt, the triggers only where there are motors in them, and only a knock makes orders come faster than 20 times a second', () => {
  const m = gamepad('dual-rumble', 'trigger-rumble'), b = bike(14), rumble = createRumble();
  ride(b, { rearBrake: 1 }, 1, m, rumble);
  assert.ok(m.told.length > 5 && m.told.length <= 21 && m.told.every((e) => e.type === 'trigger-rumble') && m.told.some((e) => e.rightTrigger > 0.3), `${m.told.length}`);
  const before = m.told.length, fast = bike(14); ride(fast, { frontBrake: 1, steer: 1 }, 1, m, rumble);
  assert.ok(fast.crashed && m.told.slice(before).some((e) => e.strongMagnitude === 1), `${fast.crashed}`);
});

test('switched off, without a gamepad or with one that cannot shake nothing happens; switched on it shows at once', () => {
  const m = gamepad('dual-rumble'), rumble = createRumble(), b = bike(14); rumble.set(false); ride(b, { rearBrake: 1 }, 0.5, m, rumble);
  assert.equal(m.told.length, 0);
  rumble.set(true); assert.equal(m.told.length, 1); rumble.set(true); assert.equal(m.told.length, 1);
  ride(b, { rearBrake: 1 }, 0.3, m, rumble); const resets = m.resets; rumble.rest(); rumble.rest(); assert.equal(m.resets, resets + 1);
  for (const none of [null, undefined, {}]) assert.doesNotThrow(() => ride(bike(14), { rearBrake: 1 }, 0.3, none));
});

test('the gamepad lies still while the keys are used, and shakes again once it is', () => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'navigator'), listeners = {}, motors = {}, buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => [{ index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons, vibrationActuator: motors }] } });
  globalThis.addEventListener = (type, f) => { listeners[type] = f; };
  const read = createInput(), key = { code: 'KeyW', preventDefault() {} }, seen = [read(DT).motors];
  listeners.keydown(key); seen.push(read(DT).motors); listeners.keyup(key); seen.push(read(DT).motors);
  buttons[7] = { pressed: true, value: 1 }; seen.push(read(DT).motors);
  delete globalThis.addEventListener; Object.defineProperty(globalThis, 'navigator', before);
  assert.deepEqual(seen.map((m) => m === motors), [true, false, false, true]);
});
