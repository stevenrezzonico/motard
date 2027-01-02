// The replay shows what was: bone by bone the same bike and rider as in the ride.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBikeModel } from '../src/bike.js';
import { BONE, FIRST_CONE, bones } from '../src/bones.js';
import { createBike, stepBike, stepCones } from '../src/physics.js';
import { blend, createReplay } from '../src/replay.js';
import { createCones } from '../src/world.js';

const DT = 1 / 60;
/** Rides off the middle kicker and falls; the bones of each picture, and what the replay kept. */
function ride(seconds, drive, at = { x: 24, z: -40, yaw: 0 }) {
  const cones = createCones(), bike = createBike(at), model = createBikeModel(), replay = createReplay(cones), seen = [], heard = [];
  for (let t = 0; t < seconds; t += DT) {
    stepBike(bike, drive(bike, t), DT); stepCones(cones, bike, DT); model.update(bike, DT);
    const events = bike.events.splice(0); replay.keep(bike, events, DT);
    seen.push(bones.slice(0, FIRST_CONE * 12)); heard.push(...events);
  }
  return { bike, cones, replay, seen, heard };
}
const apart = (a, b) => { let most = 0; for (let i = 0; i < a.length; i++) most = Math.max(most, Math.abs(a[i] - b[i])); return most; };

test('a jump and a fall, seen again: the same pictures, sounds and bones, also of the rider who is thrown off', () => {
  const { bike, replay, seen, heard, cones } = ride(5, (b) => (b.pos.z < -10 ? { throttle: 0.9, weight: 0.8 } : b.pos.z < 8 ? {} : { frontBrake: 1, weight: 1 })), last = JSON.stringify(bike.pos), again = [];
  assert.ok(bike.crashed && heard.some((e) => e.type === 'crash'), `${bike.crashed}`);
  replay.start(); let most = 0, n = 0;
  for (; !replay.still; n++) { const { events } = replay.step(DT); again.push(...events); if (n > 30 && n + 1 < seen.length - 1) most = Math.max(most, apart(bones.slice(0, FIRST_CONE * 12), seen[n + 1])); }
  assert.ok(most < 0.02 && Math.abs(n - seen.length) < 3, `${most} apart, ${n} pictures of ${seen.length}`);
  assert.deepEqual(again.map((e) => e.type), heard.map((e) => e.type)); assert.equal(JSON.stringify(bike.pos), last, 'the ride itself is not touched');
  const before = JSON.stringify(cones); replay.seek(0); replay.step(0); replay.stop(); assert.equal(JSON.stringify(cones), before, 'nor are the cones');
});

test('a quarter of the speed shows what lies between two pictures; a wheel goes on turning, and nothing is drawn between two places the bike was put to', () => {
  const { replay, bike, cones } = ride(2, () => ({ throttle: 0.5, weight: 0.5 }));
  replay.put(); Object.assign(bike, createBike({ x: 0, z: 0, yaw: 1 }));
  for (let i = 0; i < 30; i++) { stepBike(bike, {}, DT); replay.keep(bike, [], DT); }
  replay.start(); replay.slower(); replay.slower(); assert.equal(replay.speed, 0.25); replay.seek(1);
  let was = replay.bike?.pos.z, spin = 0, jumps = 0; replay.step(DT); was = replay.bike.pos.z; spin = replay.bike.wheels.rear.spin;
  for (let i = 0; i < 60; i++) { replay.step(DT); const gone = replay.bike.pos.z - was, by = replay.bike.vel.length() * DT / 4; assert.ok(Math.abs(gone - by) < 0.25 * by, `${gone} m, not ${by}`); assert.ok(replay.bike.wheels.rear.spin !== spin); was = replay.bike.pos.z; spin = replay.bike.wheels.rear.spin; }
  while (!replay.still) { const { jumped } = replay.step(DT); jumps += jumped; const { x, z } = replay.bike.pos; assert.ok(Math.abs(x - 24) < 0.1 || Math.hypot(x, z) < 0.1, `between the places: ${x}, ${z}`); }
  assert.equal(jumps, 1); assert.ok(cones);
});

test('it keeps half a minute, at 60 pictures a second however many there are, and leaves a cone that does not move in one piece', () => {
  const cones = createCones(), bike = createBike(), replay = createReplay(cones);
  for (let t = 0; t < 40; t += 1 / 240) replay.keep(bike, [], 1 / 240);
  assert.ok(replay.end > 29.9 && replay.end <= 30.001, `${replay.end} s`);
  replay.start(); replay.seek(99); replay.step(DT); assert.ok(replay.still && replay.at === replay.end);
  assert.deepEqual(blend({ a: 0, b: { c: 0 }, on: null, word: '', none: 1 }, { a: 1, b: { c: 3.1 }, on: cones, word: 'x', none: null }, { a: 2, b: { c: -3.1 }, on: null, word: 'y', none: null }, 0.5), { a: 1.5, b: { c: 3.1 }, on: cones, word: 'x', none: null });
  assert.ok(BONE.footR < FIRST_CONE);
});
