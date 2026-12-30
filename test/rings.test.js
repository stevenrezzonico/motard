import test from 'node:test';
import assert from 'node:assert/strict';
import { wetness } from '../src/detail/puddles.js';
import { createBike, stepBike } from '../src/physics.js';
import { RINGS_GLSL, rings, stir } from '../src/rings.js';

const COUNT = rings.length / 4, LAKE = { x: 103.5, z: -66, yaw: 0 }, DRY = { x: 0, z: -110, yaw: 0 };
const list = () => Array.from({ length: COUNT }, (_, i) => [...rings.slice(i * 4, i * 4 + 4)]).filter((r) => r[3] > 0);
/** Rides on from `at` for some seconds with nothing on the water before; returns the bike. */
function ride(at, speed, seconds, input = () => ({}), hz = 60) {
  stir(createBike(DRY), 9);
  const bike = createBike(at); bike.vel.z = bike.speed = bike.sim.wheelSpeed = speed;
  for (let i = 0; i < seconds * hz; i++) { stepBike(bike, input(bike), 1 / hz); stir(bike, 1 / hz); }
  return bike;
}

test('wheels lay rings where they roll through water, as many at 30 as at 144 pictures a second, and none on dry ground', () => {
  ride(DRY, 5, 1); assert.equal(list().length, 0);
  const count = (hz) => { const bike = ride(LAKE, 5, 1.2, () => ({ throttle: 0.2 }), hz), all = list(); for (const [x, z, r] of all) assert.ok(Math.abs(x - LAKE.x) < 0.2 && z < bike.pos.z + 1 && wetness(x, z) > -0.1 && r < 1.2, `${[x, z, r]}`); return all.length; };
  const [slow, fast] = [count(30), count(144)];
  assert.ok(slow > 12 && slow < 40 && Math.abs(slow - fast) < 4, `${slow} ${fast}`);
});

test('a ring runs outwards, gets fainter and is gone after a few seconds, but stands still while no time goes by', () => {
  const bike = ride(LAKE, 5, 1); bike.pos.y += 5; for (const w of Object.values(bike.wheels)) w.grounded = false; // off the water
  const newest = () => list()[0], before = newest();
  stir(bike, 0); assert.deepEqual(newest(), before);
  stir(bike, 0.5); const after = newest();
  assert.ok(after[2] > before[2] + 0.3 && after[3] < 0.8 * before[3] && after[0] === before[0]);
  for (let i = 0; i < 40; i++) stir(bike, 0.1);
  assert.equal(rings.every((v) => v === 0), true);
});

test('a bike that stands in the water leaves it still, one that spins its wheel there does not', () => {
  ride(LAKE, 0, 1, () => ({ frontBrake: 1 })); assert.equal(list().length, 0);
  const deep = { ...LAKE, z: -62 }, bike = ride(deep, 0, 2, () => ({ throttle: 1, frontBrake: 1 }));
  assert.ok(!bike.crashed && list().length >= 3 && list().every((r) => Math.abs(r[1] - bike.wheels.rear.pos.z) < 0.5), `${list().length}`);
});

test('bike and rider make rings where they strike the water and while they slide through it', () => {
  const bike = ride({ ...LAKE, z: -68 }, 11, 1.4, (b) => ({ frontBrake: 1, steer: 1 })), near = ({ pos }) => list().filter((r) => Math.hypot(r[0] - pos.x, r[1] - pos.z) < 2).length;
  assert.ok(bike.crashed && bike.plunge > 0 && near(bike) > 2 && near(bike.ragdoll) > 0, `${bike.crashed} ${near(bike)} ${near(bike.ragdoll)}`);
  for (let i = 0; i < 600; i++) { stepBike(bike, {}, 1 / 60); stir(bike, 1 / 60); }
  assert.equal(list().length, 0, 'they lie still');
});

test('the list never holds more than the shader reads, and the oldest have faded before they make room', () => {
  const bike = createBike(LAKE); bike.vel.z = 30;
  for (const w of Object.values(bike.wheels)) { w.grounded = true; w.deep = 1; w.speed = 30; }
  for (let i = 0; i < 300; i++) { stir(bike, 1 / 60); assert.ok(rings.every(Number.isFinite)); }
  const all = list();
  assert.ok(all.length === COUNT && all.at(-1)[3] < 0.2 * all[0][3], `${all.length}`);
  assert.ok(RINGS_GLSL.includes(`uRing[${COUNT}]`));
});
