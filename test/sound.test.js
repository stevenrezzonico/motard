import test from 'node:test';
import assert from 'node:assert/strict';
import { createBike, stepBike } from '../src/physics.js';
import { createCones } from '../src/world.js';
import { createSound, soundOf } from '../src/sound.js';

const bike = (extra = {}) => Object.assign(createBike(), extra), REST = { steer: 0, weight: 0, sway: 0, throttle: 0, frontBrake: 0, rearBrake: 0, clutch: 0 };

test('the engine follows the revs, is louder on the gas, stutters at the limiter and stops after a crash', () => {
  const idle = soundOf(bike({ rpm: 0.15 }), 0), top = soundOf(bike({ rpm: 1, throttle: 1 }), 0), off = soundOf(bike({ rpm: 1 }), 0);
  assert.ok(idle.fire > 12 && idle.fire < 16 && top.fire > 90 && top.fire < 93, `${idle.fire} to ${top.fire} Hz`);
  assert.ok(top.engine > off.engine && off.engine > idle.engine && idle.engine > 0.2);
  assert.ok(off.pops > 0 && top.pops === 0 && idle.pops === 0, 'pops only off the gas at high revs');
  const over = Array.from({ length: 60 }, (_, i) => soundOf(bike({ rpm: 1.05, throttle: 1 }), i / 60).load);
  assert.ok(over.includes(0) && over.includes(1));
  assert.equal(soundOf(bike({ rpm: 0, crashed: 'lowside' }), 0).engine, 0);
});

test('tyres howl when they slide on the ground, and only then', () => {
  const b = bike({ speed: 12 }); b.vel.set(0, 0, 12);
  for (const w of [b.wheels.front, b.wheels.rear]) Object.assign(w, { grounded: true, slip: 0, speed: 12 });
  assert.equal(soundOf(b, 0).skid, 0);
  b.wheels.rear.slip = 0.8;
  assert.ok(soundOf(b, 0).skid > 0.7);
  b.wheels.rear.grounded = false;
  assert.equal(soundOf(b, 0).skid, 0);
});

test('silent until the player acts, then every value is a number; mute is remembered', () => {
  const made = [], store = {}, number = (...values) => assert.ok(values.every(Number.isFinite), `${values}`);
  const param = () => ({ value: 0, setValueAtTime: number, setTargetAtTime: number, exponentialRampToValueAtTime: number });
  const node = () => ({ gain: param(), frequency: param(), Q: param(), detune: param(), playbackRate: param(), delayTime: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), connect() {}, start() {}, stop() {}, setPeriodicWave() {} });
  class FakeContext {
    constructor() { made.push(this); this.state = 'suspended'; this.sampleRate = 800; this.currentTime = 1; }
    resume() { this.state = 'running'; return Promise.resolve(); }
    suspend() { this.state = 'suspended'; return Promise.resolve(); }
    createPeriodicWave() {} createBuffer(_, n) { return { getChannelData: () => new Float32Array(n) }; }
  }
  for (const name of ['Gain', 'BiquadFilter', 'WaveShaper', 'BufferSource', 'DynamicsCompressor', 'Delay', 'Oscillator']) FakeContext.prototype[`create${name}`] = node;
  const player = { hasBeenActive: false };
  Object.assign(globalThis, { AudioContext: FakeContext, document: { hidden: false, addEventListener() {} }, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } } });
  Object.defineProperty(globalThis, 'navigator', { value: { userActivation: player }, configurable: true });
  const sound = createSound(), b = createBike(), cones = createCones(), frame = (events = []) => { stepBike(b, { ...REST, throttle: 1 }, 1 / 60); sound.update(b, cones, events, 1 / 60); };
  frame();
  assert.deepEqual([made.length, sound.state], [0, 'blocked']);
  player.hasBeenActive = true;
  for (let i = 0; i < 90; i++) frame();
  Object.assign(cones[0], { awake: true }); b.vel.set(0, 0, 9);
  frame([{ type: 'land', airTime: 1, impact: 5, turned: 0 }, { type: 'crash', reason: 'lowside' }]);
  assert.deepEqual([made.length, sound.state], [1, 'on']);
  sound.toggle();
  assert.deepEqual([sound.state, made[0].state, createSound().state], ['muted', 'suspended', 'muted']);
  sound.toggle();
  assert.equal(made[0].state, 'running');
  sound.rest();
  assert.equal(made[0].state, 'suspended', 'paused');
});
