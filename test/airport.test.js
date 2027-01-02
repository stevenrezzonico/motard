// The airport: the largest lot there is, with a runway for long wheelies from corner to corner.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.motardMap = 'airport';
const { CHOSEN, MAP, TROUBLE, WIDER } = await import('../src/map.js'), { LOT, SPAWN, walls } = await import('../src/world.js'), { cover, made } = await import('../src/terrain.js');
const { createBike, stepBike } = await import('../src/physics.js'), { createStunts, updateStunts } = await import('../src/stunts.js');
const DT = 1 / 120, K = Math.SQRT1_2, END = 620;
/** A place on the lot from metres ahead along the runway, from its middle, and to the left of it. */
const at = (ahead, left = 0) => ({ x: (ahead + left) * K, z: (ahead - left) * K });
const along = ({ x, z }) => (x + z) * K, aside = ({ x, z }) => (x - z) * K;
const start = (place, yaw, speed) => { const bike = createBike({ ...place, yaw }); bike.vel.set(Math.sin(yaw) * speed, 0, Math.cos(yaw) * speed); bike.speed = bike.sim.wheelSpeed = speed; return bike; };

test('the lot is three times as wide, and its name is enough to play it', () => {
  assert.deepEqual([CHOSEN, TROUBLE, LOT, WIDER], ['airport', null, 480, 3]);
});

test('the runway is asphalt from end to end, with nothing in the way, and grass beside it', () => {
  for (let u = -END + 2; u < END; u += 2) for (const v of [-14, -7, 0, 7, 14]) {
    const { x, z } = at(u, v); cover(x, z); assert.ok(made.turf < 0.01, `grass at ${u}, ${v}`);
    walls(x, 1, z, 0.5, () => assert.fail(`something stands at ${u}, ${v}`));
  }
  const { x, z } = at(200, 30); cover(x, z); assert.ok(made.turf > 0.99);
  assert.ok(along(SPAWN) < -END + 30 && Math.abs(aside(SPAWN)) < 1, 'one starts at its end');
});

test('a rider with 150 ms reactions wheelies over more than a kilometre of it, and is told how far', () => {
  const bike = start(SPAWN, SPAWN.yaw, 9), stunts = createStunts(), seen = []; let said, up = 0, before = bike.pos.clone();
  for (let t = 0; t < 110 && !bike.crashed && along(bike.pos) < END - 20; t += DT) {
    seen.push({ pitch: bike.pitch, rate: bike.rates.pitch, lean: bike.lean, leanRate: bike.rates.lean });
    const late = seen[Math.max(0, seen.length - 19)], e = 0.95 - late.pitch - 0.28 * late.rate;
    stepBike(bike, t < 0.5 ? { throttle: 1, clutch: t < 0.3 ? 1 : 0, weight: -0.6 } : { throttle: Math.max(0, 0.12 + e * 1.1), rearBrake: Math.max(0, -e * 1.5 - 0.1), weight: -0.6, sway: -2.4 * late.lean - 1.3 * late.leanRate }, DT);
    if (bike.wheelie) { up += Math.hypot(bike.pos.x - before.x, bike.pos.z - before.z); said = updateStunts(stunts, bike, bike.events.splice(0), DT) ?? said; } before.copy(bike.pos);
  }
  assert.equal(bike.crashed, null); assert.ok(up > 1000, `${up} m`); assert.ok(Math.abs(aside(bike.pos)) < 14, `${aside(bike.pos)} m beside the middle`);
  const told = +said.detail.match(/ (\d+) m$/)[1]; assert.ok(Math.abs(told - up) < 0.03 * up, `${said.detail}, but it were ${up} m`);
});

test('hangars, planes and the tower are solid, and one rides under the wing of the jet', () => {
  const into = (type, size) => { const o = MAP.objects.find((o) => o.type === type && (!size || o.size === size)), bike = start({ x: o.x + Math.sin(o.yaw) * 40, z: o.z + Math.cos(o.yaw) * 40 }, o.yaw + Math.PI, 20); for (let t = 0; t < 4 && !bike.crashed; t += DT) stepBike(bike, { throttle: 0.4 }, DT); return bike.crashed; };
  for (const [type, size] of [['hangar'], ['tower'], ['plane', 'light'], ['plane', 'jet']]) assert.ok(into(type, size), `${type} ${size ?? ''}`);
  const o = MAP.objects.find((o) => o.size === 'jet'), s = Math.sin(o.yaw), c = Math.cos(o.yaw), spot = (u, v) => ({ x: o.x + s * u + c * v, z: o.z + c * u - s * v }); // u ahead of its middle, v to its left
  const bike = start(spot(18, 12), o.yaw + Math.PI, 12); for (let t = 0; t < 2.5; t += DT) stepBike(bike, { throttle: 0.3 }, DT);
  assert.equal(bike.crashed, null); assert.ok((bike.pos.x - o.x) * s + (bike.pos.z - o.z) * c < -8, 'behind the wing');
  const wing = spot(-3, 12); let hit = 0; walls(wing.x, 3.4, wing.z, 0.2, () => hit++); assert.ok(hit, 'and it is there');
});
