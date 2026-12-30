import test from 'node:test';
import assert from 'node:assert/strict';
import { createBike, stepBike } from '../src/physics.js';
import { createCones } from '../src/world.js';
import { createSound, soundOf } from '../src/sound.js';

const { abs, max, min } = Math;
const bike = (extra = {}) => Object.assign(createBike(), extra), REST = { steer: 0, weight: 0, sway: 0, throttle: 0, frontBrake: 0, rearBrake: 0, clutch: 0 };

test('the engine follows the revs, is louder on the gas, stutters at the limiter and stops after a crash', () => {
  const idle = soundOf(bike({ rpm: 0.15 }), 0), top = soundOf(bike({ rpm: 0.98, throttle: 1, gear: 5 }), 0), off = soundOf(bike({ rpm: 0.98 }), 0);
  assert.ok(idle.fire > 12 && idle.fire < 16 && top.fire > 66 && top.fire < 69, `${idle.fire} to ${top.fire} Hz`);
  assert.ok(top.engine > off.engine && off.engine > idle.engine && idle.engine > 0.2);
  assert.ok(off.pops > 0 && top.pops === 0 && idle.pops === 0, 'pops only off the gas at high revs');
  const revved = bike(); for (let i = 0; i < 90; i++) stepBike(revved, { ...REST, throttle: 1, clutch: 1 }, 1 / 60);
  const over = Array.from({ length: 60 }, (_, i) => soundOf(revved, i / 60).load > 0.98);
  assert.ok(over.includes(false) && over.includes(true), 'full gas with the clutch held');
  assert.equal(soundOf(bike({ rpm: 0, crashed: 'lowside' }), 0).engine, 0);
});

test('the note climbs evenly with road speed, low in town, and a change of gear does not chirp', () => {
  const b = createBike(), heard = [];
  let gear = 1;
  for (let t = 0; t < 14 && b.gear < 4; t += 1 / 60) {
    stepBike(b, { ...REST, throttle: 0.7, weight: 0.5 }, 1 / 60); gear += (b.gear - gear) * min(1, 8 / 60);
    heard.push([b.speed * 3.6, soundOf(b, 0, gear).fire * 120, b.gear]);
  }
  assert.ok(!b.crashed && b.gear === 4, `gear ${b.gear}`);
  const at = (kmh) => heard.find(([v]) => v >= kmh)[1];
  assert.ok(at(30) < 3700, `${at(30)} at 30 km/h`);
  for (const [v, revs] of heard) if (v > 8) assert.ok(abs(revs - (1650 + 46 * v)) < 700, `${revs | 0} at ${v | 0} km/h`);
  for (let i = 1; i < heard.length; i++) if (heard[i][2] > heard[i - 1][2]) assert.ok(max(...heard.slice(i, i + 8).map((h) => h[1])) < heard[i - 1][1] * 1.04, 'chirp');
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

test('a wreck scrapes along the ground, not while it falls into the void; the wind goes by the whole speed', () => {
  const wreck = (x, y, z, ...vel) => { const b = bike({ crashed: 'into the void' }); b.pos.set(x, y, z); b.vel.set(...vel); return soundOf(b, 0); };
  assert.ok(wreck(0, 0.5, 0, 9, 0, 0).scrape > 0.7 && wreck(12, -39.5, -90, 9, 0, 0).scrape > 0.7);
  assert.equal(wreck(12, -20, -90, 9, -20, 0).scrape, 0);
  assert.equal(wreck(12, -20, -90, 0, -20, 0).wind, wreck(0, 0.5, 0, 20, 0, 0).wind);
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
  FakeContext.prototype.createGain = function () { const made = node(); this.out ??= made; return made; }; // the first one is the way out
  const player = { hasBeenActive: false }, heard = {};
  Object.assign(globalThis, { AudioContext: FakeContext, document: { hidden: false, addEventListener: (type, f) => { heard[type] = f; } }, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } } });
  Object.defineProperty(globalThis, 'navigator', { value: { userActivation: player }, configurable: true });
  const sound = createSound(), b = createBike(), cones = createCones(), frame = (events = []) => { stepBike(b, { ...REST, throttle: 1 }, 1 / 60); sound.update(b, cones, events, 1 / 60); };
  frame();
  assert.deepEqual([made.length, sound.state], [0, 'blocked']);
  heard.keydown(); // Escape, say, which a browser does not count
  assert.equal(made.length, 0);
  player.hasBeenActive = true; heard.keydown();
  assert.deepEqual([made.length, made[0]?.state], [1, 'running'], 'from inside the key, or Safari stays silent');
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
  assert.equal(sound.state, 'on', 'a pause does not ask for a key');

  const out = made[0].out.gain, levels = [];
  out.setTargetAtTime = (value) => levels.push(value);
  for (const percent of [100, 50, 0]) sound.setVolume(percent);
  assert.deepEqual([out.value, ...levels], [1, 1, 0.25, 0], 'as loud as ever at 100, silent at 0');
  const quiet = createSound();
  quiet.setVolume(0); quiet.update(b, cones, [], 1 / 60);
  assert.equal(made[1].out.gain.value, 0, 'set before there is any sound');
});

test('a wet tyre hisses through the water instead of howling', () => {
  const slide = (wet) => { const b = bike(); Object.assign(b.wheels.rear, { grounded: true, slip: 1, speed: 14, wet, deep: wet }); b.vel.z = 14; return soundOf(b, 0); };
  assert.ok(slide(0).skid > 0.9 && slide(0).wash === 0);
  assert.ok(slide(1).skid === 0 && slide(1).wash > 0.5);
});
