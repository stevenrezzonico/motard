import test from 'node:test';
import assert from 'node:assert/strict';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { createBikeModel } from '../src/bike.js';
import { bones, BONE, FIRST_LINK } from '../src/bones.js';
import { Builder } from '../src/builder.js';
import { createChain, LINKS } from '../src/chain.js';
import { GRIP, HEAD, HUB_FRONT, HUB_REAR, SHOCK_LOW, SHOCK_TOP, SPRING_LOW, SPRING_TOP } from '../src/fit.js';
import { Matrix4, Vector3 } from '../src/math.js';
import { createBike, RAKE, resetBike, stepBike, SUSPENSION_TRAVEL, TUNING } from '../src/physics.js';
import { createRider } from '../src/rider.js';

const BIKE = ['swing', 'rear', 'steer', 'lower', 'front', 'counter', 'shockA', 'shockB', 'spring'];
/** Where a bone takes a point of the bike at rest, in the world. */
const carry = (bone, p) => new Vector3(...[0, 4, 8].map((r) => { const o = BONE[bone] * 12 + r; return bones[o] * p.x + bones[o + 1] * p.y + bones[o + 2] * p.z + bones[o + 3]; }));
const together = (a, b, off, what) => assert.ok(a.distanceTo(b) < off, `${what}: ${a.distanceTo(b) * 1000} mm apart`);
/** From the world to bike space. */
const inside = (bike, p) => { const d = p.clone().sub(bike.pos); return new Vector3(-d.dot(bike.R), d.dot(bike.U), d.dot(bike.F)); };

test('at rest every bone of the bike is the chassis', () => {
  const bike = createBike(), model = createBikeModel();
  resetBike(bike, { x: 3, z: -5, yaw: 0.7 });
  model.update(bike, 1 / 60);
  for (const name of BIKE) for (let i = 0; i < 12; i++) assert.ok(Math.abs(bones[BONE[name] * 12 + i] - bones[BONE.chassis * 12 + i]) < 2e-6, `${name}[${i}]`);
  together(carry('chassis', HUB_REAR), bike.wheels.rear.pos, 1e-5, 'chassis and physics');
});

test('wheels stay on the physics hubs and the shock on its mounts, from full droop to the bump stop', () => {
  const bike = createBike(), model = createBikeModel(), reached = { front: [1, 0], rear: [1, 0] };
  resetBike(bike, { x: 0, y: 2.5, z: 0, yaw: 0.4 }); // dropped from a height
  for (let t = 0; t < 2; t += 1 / 120) {
    stepBike(bike, {}, 1 / 120);
    bike.steerAngle = 0; // the front hub is not on the steering axis
    model.update(bike, 1 / 120);
    for (const [name, hub, dz] of [['front', HUB_FRONT, 0.001], ['rear', HUB_REAR, 0.025]]) {
      const w = bike.wheels[name], seen = inside(bike, carry(name, hub)), real = inside(bike, w.pos), r = reached[name];
      r[0] = Math.min(r[0], w.compression); r[1] = Math.max(r[1], w.compression);
      assert.ok(Math.abs(seen.y - real.y) < 0.001 && Math.abs(seen.z - real.z) < dz && Math.abs(seen.x) < 1e-5, `${name} at ${w.compression}: ${seen.toArray()}, not ${real.toArray()}`);
    }
    const down = new Vector3().subVectors(SHOCK_LOW, SHOCK_TOP).normalize(), seat = (p, d) => new Vector3(p.x, p.y, p.z).addScaledVector(down, d);
    together(carry('shockA', SHOCK_TOP), carry('chassis', SHOCK_TOP), 1e-5, 'top mount');
    together(carry('shockB', SHOCK_LOW), carry('swing', SHOCK_LOW), 1e-5, 'lower mount');
    together(carry('spring', seat(SHOCK_TOP, SPRING_TOP)), carry('shockA', seat(SHOCK_TOP, SPRING_TOP)), 1e-5, 'upper spring seat');
    together(carry('spring', seat(SHOCK_LOW, -SPRING_LOW)), carry('shockB', seat(SHOCK_LOW, -SPRING_LOW)), 1e-5, 'lower spring seat');
  }
  assert.ok(!bike.crashed);
  for (const [lo, hi] of Object.values(reached)) assert.ok(lo === 0 && hi > 0.99 * SUSPENSION_TRAVEL, `the drop went from ${lo} to ${hi}`);
});

test('bars, wheels and sprocket turn the right way', () => {
  const bike = createBike(), model = createBikeModel(), ahead = { ...HUB_FRONT, z: HUB_FRONT.z + 0.3 }, top = (hub) => ({ ...hub, y: hub.y + 0.3 });
  resetBike(bike, { x: 0, z: 0, yaw: 0 });
  bike.steerAngle = 0.5; // to the right, which is -X
  model.update(bike, 1 / 60);
  assert.ok(carry('lower', ahead).x < -0.1 && carry('steer', ahead).x < -0.1);
  together(carry('steer', HEAD), carry('chassis', HEAD), 1e-5, 'steering head');
  bike.steerAngle = 0;
  for (const w of [bike.wheels.front, bike.wheels.rear]) w.spin = 0.2; // rolling forwards: the top goes forwards
  model.update(bike, 1 / 60);
  for (const [name, hub] of [['front', HUB_FRONT], ['rear', HUB_REAR]]) assert.ok(carry(name, top(hub)).z > hub.z + 0.05, name);
  assert.ok(Math.abs(Math.asin(bones[BONE.counter * 12 + 9]) - 0.6) < 1e-3, 'the front sprocket turns three times as far'); // 42 : 14 teeth
});

test('the whole mover: within budget, every bone used', () => {
  const g = Builder(); createBikeModel().add(g, { fine: 0 });
  const { vertices, indices, casters } = g.mesh(), ids = new Uint8Array(vertices), used = new Set();
  for (let o = 24; o < ids.length; o += 28) { used.add(ids[o + 1]); if (ids[o + 3]) used.add(ids[o + 2]); }
  for (const name of ['chassis', ...BIKE, 'pelvis', 'torso', 'head', 'handL', 'handR', 'footL', 'footR']) assert.ok(used.has(BONE[name]), `nothing on ${name}`);
  assert.ok(!used.has(BONE.world) && Math.max(...used) === FIRST_LINK + LINKS - 1);
  assert.ok(indices.length / 3 < 117000 + LINKS * 40 && casters / 3 < 59000 + LINKS * 24, `${indices.length / 3} triangles, ${casters / 3} cast`);
});

test('the hands go with the bars', () => {
  const bike = createBike(), model = createBikeModel(), at = (x) => ({ x, y: HEAD.y + GRIP.y * Math.cos(RAKE) + GRIP.z * Math.sin(RAKE), z: HEAD.z - GRIP.y * Math.sin(RAKE) + GRIP.z * Math.cos(RAKE) });
  for (const angle of [0, 0.3, TUNING.steerLock, -0.3, -TUNING.steerLock]) {
    bike.steerAngle = angle;
    for (let i = 0; i < 90; i++) model.update(bike, 1 / 30);
    for (const [hand, x] of [['handL', GRIP.x], ['handR', -GRIP.x]]) together(carry(hand, { x: 0, y: 0, z: 0 }), carry('steer', at(x)), 0.005, `${hand} and its grip at ${angle}`);
  }
});

test('10,000 updates leave little for the garbage collector', () => {
  setFlagsFromString('--expose-gc'); const gc = runInNewContext('gc');
  const bike = createBike(), model = createBikeModel(), rider = createRider(), chain = createChain(), still = new Matrix4(), { rear, front } = bike.wheels;
  const bytes = (update) => { // per call, the median of short runs, so that no collection hides it
    const run = (n) => { for (let i = 0; i < n; i++) { rear.spin += 0.3; front.compression = TUNING.suspensionSag + 0.05 * Math.sin(i / 9); bike.steerAngle = 0.4 * Math.sin(i / 50); update(); } };
    run(20000);
    return Array.from({ length: 51 }, () => { gc(); const before = process.memoryUsage().heapUsed; run(200); return (process.memoryUsage().heapUsed - before) / 200; }).sort((a, b) => a - b)[25];
  };
  const riders = bytes(() => rider.update(bike, 1 / 120, -bike.steerAngle, still)), chains = bytes(() => chain.update(still, HUB_REAR.y, HUB_REAR.z, rear.spin, 0, -1, 0, 1 / 120));
  const own = bytes(() => model.update(bike, 1 / 120)) - riders - chains;
  assert.ok(own < 300, `${own} bytes per update for the bike's own joints, next to ${riders} for the rider and ${chains} for the chain`); // V8 boxes a few plain numbers; one forgotten matrix shows
});
