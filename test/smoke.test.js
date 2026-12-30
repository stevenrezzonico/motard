import test from 'node:test';
import assert from 'node:assert/strict';
import { createBike, resetBike, stepBike } from '../src/physics.js';
import { PROFILES } from '../src/quality.js';
import { createSmoke } from '../src/smoke.js';
import { STRIP } from '../src/world.js';

const HANDS_OFF = { throttle: 0, frontBrake: 0, rearBrake: 0, steer: 0, weight: 0, sway: 0, clutch: 0 };
const camera = { near: 0.12, far: 900, viewProj: { elements: Object.assign(Array(16).fill(0), { 15: 5 }) } }; // everything lies 5 m ahead in the middle of the picture

/** Rides on a WebGL that only counts; ride() returns how many puffs of smoke or dust every picture showed, and mist() is how many of water the last one did. */
function start(quality, speed = 0, at = { x: 0, z: -60, yaw: 0 }) {
  const calls = [], answers = { getProgramParameter: true, getActiveUniform: { name: 'uNear' }, isContextLost: false };
  const gl = new Proxy({ drawingBufferWidth: 640, drawingBufferHeight: 360 }, { get: (own, name) => own[name] ?? (/^[A-Z]/.test(name) ? name : (...args) => { calls.push([name, ...args]); return answers[name] ?? {}; }) });
  const smoke = createSmoke(gl, quality), bike = createBike(at);
  bike.vel.set(Math.sin(at.yaw) * speed, 0, Math.cos(at.yaw) * speed);
  bike.speed = bike.sim.wheelSpeed = speed;
  let wet = 0;
  return {
    bike, mist: () => wet,
    ride(controls, seconds, hz = 60) {
      const shown = [];
      for (let i = 0; i < seconds * hz; i++) {
        stepBike(bike, { ...HANDS_OFF, ...controls }, 1 / hz);
        smoke.update(bike, 1 / hz);
        calls.length = 0;
        smoke.draw(camera, null);
        const drawn = calls.find(([name]) => name === 'drawArraysInstanced');
        if (!drawn) assert.equal(calls.length, 0, 'without smoke the graphics card must have nothing to do');
        const puffs = calls.findLast(([name]) => name === 'bufferSubData')?.[3];
        wet = drawn ? Array.from({ length: drawn[4] }, (_, k) => puffs[k * 12 + 10]).filter((kind) => kind === 3).length : 0;
        shown.push(drawn ? drawn[4] - wet : 0);
      }
      return shown;
    },
  };
}
const BURNOUT = { frontBrake: 1, throttle: 1 }, STRAIGHT = { x: STRIP.x, z: STRIP.z, yaw: Math.PI / 2 }; // the strip is dry

test('riding, cornering and braking gently make no smoke', () => {
  const { ride } = start(PROFILES.high, 14);
  assert.equal(Math.max(...ride({ throttle: 0.35 }, 2), ...ride({ throttle: 0.3, steer: 0.4, sway: 0.4 }, 2), ...ride({ frontBrake: 0.3, rearBrake: 0.2 }, 1)), 0);
});

test('a burnout heats the tyre before it smokes, smokes as much as the profile allows and no more, and the smoke goes away', () => {
  for (const [name, quality] of Object.entries(PROFILES)) {
    const { ride } = start(quality), shown = ride(BURNOUT, 9), first = shown.findIndex((n) => n) / 60;
    assert.ok(first > 0.9 && first < 1.8 && shown[90] < 0.2 * shown[240], `${name}: after ${first} s`);
    assert.ok(Math.max(...shown) <= quality.smoke && Math.min(...shown.slice(300)) > quality.smoke * 0.6, `${name}: ${Math.min(...shown.slice(300))} to ${Math.max(...shown)}`);
    assert.equal(ride({}, 6).at(-1), 0, name);
    assert.ok(ride(BURNOUT, 0.8).at(-1) > 0, `${name}: a tyre that is still warm smokes sooner`);
  }
});

test('30 and 144 pictures a second show the same smoke', () => {
  const [slow, quick] = [30, 144].map((hz) => { const { ride } = start(PROFILES.high); return [1.7, 1, 2.5].map((s) => ride(BURNOUT, s, hz).at(-1)); });
  slow.forEach((n, i) => assert.ok(Math.abs(n - quick[i]) <= 0.05 * n + 2, `${slow} and ${quick}`));
});

test('a locked rear wheel smokes, and a hard landing raises dust once', () => {
  assert.ok(start(PROFILES.high, 18, STRAIGHT).ride({ rearBrake: 1 }, 1.4).at(-1) > 10);
  const { bike, ride } = start(PROFILES.high, 12, STRAIGHT);
  ride({}, 0.2);
  bike.pos.y += 4.5;
  const shown = ride({}, 4), most = Math.max(...shown);
  assert.ok(most > 5 && most < 60, `${most}`);
  assert.equal(shown.at(-1), 0);
});

test('in water a tyre makes mist and no smoke, and the water cools a hot one', () => {
  const wet = start(PROFILES.high, 0, { x: 103.5, z: -61, yaw: 0 });
  assert.equal(Math.max(...wet.ride(BURNOUT, 4)), 0);
  assert.ok(wet.mist() > 10, `${wet.mist()}`);
  const hot = start(PROFILES.high);
  hot.ride(BURNOUT, 4);
  hot.bike.pos.set(103.5, hot.bike.pos.y, -61);
  hot.ride(BURNOUT, 2); hot.ride({ frontBrake: 1 }, 6);
  hot.bike.pos.set(0, hot.bike.pos.y, -60);
  assert.equal(Math.max(...hot.ride(BURNOUT, 0.8)), 0);
});

test('a bike put elsewhere leaves its smoke behind', () => {
  const { bike, ride } = start(PROFILES.normal);
  assert.ok(ride(BURNOUT, 2.5).at(-1) > 0);
  resetBike(bike, { x: 40, z: 0, yaw: 1 });
  assert.deepEqual(ride({}, 0.1), Array(6).fill(0));
});
