import test from 'node:test';
import assert from 'node:assert/strict';
import { createBike, resetBike, stepBike } from '../src/physics.js';
import { PROFILES } from '../src/quality.js';
import { createSmoke } from '../src/smoke.js';

const HANDS_OFF = { throttle: 0, frontBrake: 0, rearBrake: 0, steer: 0, weight: 0, sway: 0, clutch: 0 };
const camera = { near: 0.12, far: 900, viewProj: { elements: Object.assign(Array(16).fill(0), { 15: 5 }) } }; // everything lies 5 m ahead in the middle of the picture

/** Rides on a WebGL that only counts; ride() returns how many puffs every picture showed. */
function start(quality, speed = 0) {
  const calls = [], answers = { getProgramParameter: true, getActiveUniform: { name: 'uNear' }, isContextLost: false };
  const gl = new Proxy({ drawingBufferWidth: 640, drawingBufferHeight: 360 }, { get: (own, name) => own[name] ?? (/^[A-Z]/.test(name) ? name : (...args) => { calls.push([name, ...args]); return answers[name] ?? {}; }) });
  const smoke = createSmoke(gl, quality), bike = createBike({ x: 0, z: -60, yaw: 0 });
  bike.vel.z = bike.speed = bike.sim.wheelSpeed = speed;
  return {
    bike,
    ride(controls, seconds, hz = 60) {
      const shown = [];
      for (let i = 0; i < seconds * hz; i++) {
        stepBike(bike, { ...HANDS_OFF, ...controls }, 1 / hz);
        smoke.update(bike, 1 / hz);
        calls.length = 0;
        smoke.draw(camera, null);
        const drawn = calls.find(([name]) => name === 'drawArraysInstanced');
        if (!drawn) assert.equal(calls.length, 0, 'without smoke the graphics card must have nothing to do');
        shown.push(drawn ? drawn[4] : 0);
      }
      return shown;
    },
  };
}
const BURNOUT = { frontBrake: 1, throttle: 1 };

test('riding, cornering and braking gently make no smoke', () => {
  const { ride } = start(PROFILES.high, 14);
  assert.equal(Math.max(...ride({ throttle: 0.35 }, 2), ...ride({ throttle: 0.3, steer: 0.4, sway: 0.4 }, 2), ...ride({ frontBrake: 0.3, rearBrake: 0.2 }, 1)), 0);
});

test('a burnout smokes from the first moment, as much as the profile allows and no more, and the smoke goes away', () => {
  for (const [name, quality] of Object.entries(PROFILES)) {
    const { ride } = start(quality), shown = ride(BURNOUT, 9);
    assert.ok(shown[Math.round(0.5 * 60)] > 0, name);
    assert.ok(Math.max(...shown) <= quality.smoke && Math.min(...shown.slice(300)) > quality.smoke * 0.6, `${name}: ${Math.min(...shown.slice(300))} to ${Math.max(...shown)}`);
    assert.equal(ride({}, 6).at(-1), 0, name);
  }
});

test('30 and 144 pictures a second show the same smoke', () => {
  const [slow, quick] = [30, 144].map((hz) => { const { ride } = start(PROFILES.high); return [0.7, 1, 2.5].map((s) => ride(BURNOUT, s, hz).at(-1)); });
  slow.forEach((n, i) => assert.ok(Math.abs(n - quick[i]) <= 0.05 * n + 2, `${slow} and ${quick}`));
});

test('a locked rear wheel smokes, and a hard landing raises dust once', () => {
  assert.ok(start(PROFILES.high, 18).ride({ rearBrake: 1 }, 1).at(-1) > 10);
  const { bike, ride } = start(PROFILES.high, 12);
  ride({}, 0.2);
  bike.pos.y += 4.5;
  const shown = ride({}, 4), most = Math.max(...shown);
  assert.ok(most > 5 && most < 60, `${most}`);
  assert.equal(shown.at(-1), 0);
});

test('a bike put elsewhere leaves its smoke behind', () => {
  const { bike, ride } = start(PROFILES.normal);
  ride(BURNOUT, 2);
  resetBike(bike, { x: 40, z: 0, yaw: 1 });
  assert.deepEqual(ride({}, 0.1), Array(6).fill(0));
});
