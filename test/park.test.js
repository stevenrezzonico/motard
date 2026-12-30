import test from 'node:test';
import assert from 'node:assert/strict';
import { HOLES, LANES, PARK, VOID, along, inside, outline, spread } from '../src/park.js';
import { createBike, stepBike } from '../src/physics.js';
import { createStunts, updateStunts } from '../src/stunts.js';
import { LOT, contact, heightAt, walls } from '../src/world.js';

const { sin, cos, hypot, abs, min, max, PI } = Math, clamp = (v) => max(-1, min(1, v));
const REST = { steer: 0, weight: 0, sway: 0, throttle: 0, frontBrake: 0, rearBrake: 0, clutch: 0 };
const get = (name) => PARK.find((p) => p.name === name);

/** Rides on from `at` at v m/s; hands(bike): the controls. Returns the bike, the least upward part of what it rode on, and the stunts named. */
function ride(at, v, hands, seconds) {
  const bike = createBike(at), stunts = createStunts(), named = new Set();
  bike.vel.set(sin(at.yaw) * v, 0, cos(at.yaw) * v); bike.speed = bike.sim.wheelSpeed = v; bike.gear = v > 17 ? 3 : 2;
  let low = 1;
  for (let t = 0; t < seconds && !bike.crashed; t += 1 / 60) {
    stepBike(bike, { ...REST, ...hands(bike) }, 1 / 60);
    const said = updateStunts(stunts, bike, bike.events, 1 / 60);
    if (said) named.add(`${said.name} ${said.kind}`);
    bike.events.length = 0;
    if (bike.wheels.rear.on) low = min(low, bike.wheels.rear.n.y);
  }
  return { bike, low, named: [...named] };
}
/** Hands that keep to the lane of a piece that drifts sideways. */
const steady = (p, throttle) => (bike) => {
  if (!bike.grounded) return { throttle };
  const { pos, vel, R, wheels: { rear } } = bike, on = (v) => v.x * p.cos - v.z * p.sin, u = (pos.x - p.x) * p.sin + (pos.z - p.z) * p.cos, away = (q, s) => { const c = along(q, s); return hypot(c.u + 0.65 * c.nu - u, c.y + 0.65 * c.ny - pos.y); };
  let s = 0, best = Infinity;
  for (const q of p.prims) for (let k = 0; k <= 60; k++) { const far = away(q, q.l * k / 60); if (far < best) { best = far; s = q.s0 + q.l * k / 60; } }
  const aside = (on(pos) - on(p) - p.slope * s) / hypot(1, p.slope), want = rear.on ? p.slope / hypot(1, p.slope) - max(-0.25, min(0.25, 0.15 * aside)) : p.slope;
  return { throttle, steer: clamp((want - on(vel) / vel.length()) * (on(R) > 0 ? 2 : -2)) };
};

test('every face of the park is felt where its profile says', () => {
  for (const p of PARK) for (const part of p.prims) for (let i = 1; i < 12; i++) for (const v of [-0.4, 0, 0.3]) {
    const s = part.l * i / 12, { u, y, nu, ny } = along(part, s), w = v * p.width + p.slope * (part.s0 + s), a = p.yaw + v * p.width / (p.r || 1), r = p.r + p.out * u;
    const [x, z, nx, nz] = p.out ? [p.x + r * sin(a), p.z + r * cos(a), p.out * nu * sin(a), p.out * nu * cos(a)] : [p.x + p.sin * u + p.cos * w, p.z + p.cos * u - p.sin * w, nu * p.sin, nu * p.cos];
    if (p.thin && y < 0.6 && p.name !== 'board') continue; // the ground is as near as the shell there
    const c = contact(x + 0.3 * nx, y + 0.3 * ny, z + 0.3 * nz, {});
    assert.ok(abs(c.d - 0.3) < 1e-6 && hypot(c.x - nx, c.y - ny, c.z - nz) < 1e-6 && c.on.name === p.name, `${p.name} at ${s} m: ${c.d}`);
    walls(x + 0.3 * nx, y + 0.3 * ny, z + 0.3 * nz, 0.29, () => assert.fail(`${p.name}: a wall where one rides, at ${s} m`));
  }
});

test('all of the park lies on the lot, clear of the start, and its holes are closed rings', () => {
  for (const p of PARK) spread(p, (x, z) => assert.ok(max(abs(x), abs(z)) < LOT - 4 && hypot(x, z + 66) > 20, `${p.name} at ${x}, ${z}`));
  for (const h of HOLES) for (const [x, z] of outline(h)) assert.ok(abs(inside(h, x, z).d) < 1e-6);
  for (const [x, z, yaw] of LANES) for (let k = 1; k < 14; k++) assert.equal(heightAt(x - k * sin(yaw), z - k * cos(yaw)), 0); // nothing stands in the way in
  assert.ok(heightAt(77, 50) < -3 && heightAt(12, -90) === -VOID.depth && heightAt(12, -99.7) === 0);
});

test('the loop: round with speed, down again without', () => {
  const p = get('loop'), yaw = Math.atan(p.slope), at = { x: p.x - 14 * sin(yaw), z: p.z - 14 * cos(yaw), yaw };
  const { bike, low, named } = ride(at, 15, steady(p, 0.5), 4.5);
  assert.ok(bike.crashed === null && low < -0.99 && bike.pos.z > p.z + 11 && bike.pos.y < 1, `${bike.crashed}, ${low}, at ${bike.pos.toArray()}`);
  assert.ok(named.includes('LOOP done') && named.includes('UPSIDE DOWN active'), named.join());
  assert.ok(ride(at, 9, steady(p, 0), 6).low > -0.5, 'round the loop without speed or gas');
});

test('the pipe can be ridden up and round', () => {
  const { bike, low, named } = ride({ x: 80 + 3 * sin(0.4), z: -68 + 3 * cos(0.4), yaw: PI + 0.4 }, 17, () => ({ throttle: 0.4 }), 1.6);
  assert.ok(bike.crashed === null && low < 0.3 && named.some((n) => n.startsWith('FULL PIPE')), `${bike.crashed}, ${low}, ${named}`);
});

test('over the void: with speed across, without down', () => {
  const lane = { x: 60, z: -88, yaw: -PI / 2 }, over = ride(lane, 19, () => ({ throttle: 0.4 }), 6);
  assert.ok(over.bike.crashed === null && over.bike.pos.x < -10 && over.named.includes('VOID JUMP done'), `${over.bike.crashed} at ${over.bike.pos.toArray()}, ${over.named}`);
  const under = ride({ ...lane, x: 40, z: -91.5 }, 9, () => ({}), 6);
  assert.ok(under.bike.crashed === 'into the void' && under.bike.pos.y < -5);
  assert.equal(ride({ ...lane, z: -99.7 }, 12, () => ({}), 5).bike.crashed, null); // the plank between the two pits
});
