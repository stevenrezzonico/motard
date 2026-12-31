import test from 'node:test';
import assert from 'node:assert/strict';
import { createBike, stepBike } from '../src/physics.js';
import { createCones } from '../src/world.js';
import { createSound, pulseWave, soundOf } from '../src/sound.js';

const { abs, max, min } = Math;
const thrown = () => ({ vel: { x: 0, y: 0, z: 0 }, deep: 0, plunge: 0 }), bike = (extra = {}) => Object.assign(createBike(), extra.crashed && { ragdoll: thrown() }, extra), REST = { steer: 0, weight: 0, sway: 0, throttle: 0, frontBrake: 0, rearBrake: 0, clutch: 0 };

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
  Object.assign(b.wheels.front, { near: 1 });
  assert.ok(soundOf(b, 0).skid > 0.1 && soundOf(b, 0).skid < 0.3, 'softly, just before one lets go');
  Object.assign(b.wheels.front, { wet: 1, slip: 1 });
  assert.ok(soundOf(b, 0).skid === 0 && soundOf(b, 0).wash > 0.5, 'and a wet one hisses');
});

test('a wreck scrapes along the ground, not while it falls into the void; the wind goes by the whole speed', () => {
  const wreck = (x, y, z, ...vel) => { const b = bike({ crashed: 'into the void' }); b.pos.set(x, y, z); b.vel.set(...vel); return soundOf(b, 0); };
  assert.ok(wreck(0, 0.5, 0, 9, 0, 0).scrape > 0.7 && wreck(12, -39.5, -90, 9, 0, 0).scrape > 0.7);
  assert.equal(wreck(12, -20, -90, 9, -20, 0).scrape, 0);
  assert.equal(wreck(12, -20, -90, 0, -20, 0).wind, wreck(0, 0.5, 0, 20, 0, 0).wind);
});

/** A browser that only pretends to play. started: how many single sounds began. */
function browser() {
  const made = [], store = {}, counts = { started: 0 }, number = (...values) => assert.ok(values.every(Number.isFinite), `${values}`);
  const param = () => ({ value: 0, setValueAtTime: number, setTargetAtTime: number, exponentialRampToValueAtTime: number });
  const node = () => ({ gain: param(), frequency: param(), Q: param(), detune: param(), playbackRate: param(), delayTime: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), connect() {}, start() { counts.started++; }, stop() {}, setPeriodicWave() {} });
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
  return { made, player, heard, counts };
}

test('silent until the player acts, then every value is a number; mute is remembered', () => {
  const { made, player, heard } = browser();
  const sound = createSound(), b = createBike(), cones = createCones(), frame = (events = []) => { stepBike(b, { ...REST, throttle: 1 }, 1 / 60); sound.update(b, cones, events, 1 / 60); };
  frame();
  assert.deepEqual([made.length, sound.state], [0, 'blocked']);
  heard.keydown(); // Escape, say, which a browser does not count
  assert.equal(made.length, 0);
  player.hasBeenActive = true; heard.keydown();
  assert.deepEqual([made.length, made[0]?.state], [1, 'running'], 'from inside the key, or Safari stays silent');
  for (let i = 0; i < 90; i++) frame();
  Object.assign(cones[0], { awake: true }); b.vel.set(0, 0, 9);
  frame([{ type: 'land', airTime: 1, impact: 5, turned: 0 }, { type: 'dab' }, { type: 'crash', reason: 'lowside' }]);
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

test('a wreck and its rider wash through a puddle, and one hears them strike the water', () => {
  const lie = (speed, deep) => { const b = bike({ crashed: 'lowside' }); b.pos.y = 0.3; b.vel.z = speed; b.deep = deep; return soundOf(b, 0); }, rider = bike({ crashed: 'lowside' });
  assert.ok(lie(9, 1).wash > 0.9 && lie(9, 0).wash === 0 && lie(0, 1).wash === 0 && lie(9, 1).scrape < 0.5 * lie(9, 0).scrape);
  rider.ragdoll.vel.z = 9; rider.ragdoll.deep = 1; assert.ok(soundOf(rider, 0).wash > 0.9);
  const { player, counts } = browser(), sound = createSound(), b = bike({ crashed: 'lowside' }), frame = () => { const before = counts.started; sound.update(b, [], [], 1 / 60); return counts.started - before; };
  player.hasBeenActive = true;
  frame(); frame(); assert.equal(frame(), 0);
  b.ragdoll.plunge = 4; assert.ok(frame() > 0); assert.equal(frame(), 0, 'once');
});

test('a fall into the void is heard when the wreck comes down, not at its edge', () => {
  const { player, counts } = browser(), sound = createSound(), b = createBike(), frame = (vy, events = []) => { b.vel.y = vy; const before = counts.started; sound.update(b, [], events, 1 / 60); return counts.started - before; };
  player.hasBeenActive = true;
  frame(0); frame(0);
  b.crashed = 'into the void'; b.ragdoll = thrown();
  assert.equal(frame(-9, [{ type: 'crash', reason: 'into the void' }]), 0, 'at the edge');
  for (let v = -10; v > -28; v--) assert.equal(frame(v), 0, 'on the way down');
  assert.ok(frame(3) > 0, 'at the bottom');
  b.crashed = 'over the bars'; frame(-14);
  assert.equal(frame(0), 0, 'any other crash was heard when it began');
});

test('a page that is hidden goes silent, and one that comes back stays so until somebody rides', () => {
  const { made, player, heard } = browser(), sound = createSound(), b = createBike();
  player.hasBeenActive = true;
  sound.update(b, [], [], 1 / 60); sound.update(b, [], [], 1 / 60);
  assert.equal(made[0].state, 'running');
  document.hidden = true; heard.visibilitychange();
  assert.equal(made[0].state, 'suspended');
  document.hidden = false; heard.visibilitychange();
  assert.equal(made[0].state, 'suspended', 'the menu may be open');
  sound.update(b, [], [], 1);
  assert.equal(made[0].state, 'running');
});

test('the wave of the engine has the overtones it was tuned with', () => {
  let wave;
  pulseWave({ createPeriodicWave: (...parts) => { wave = parts; } });
  for (const [k, real, imag] of [[1, -10.7285, -25.2159], [2, 89.6587, -78.0219], [7, 8.5545, 17.2057], [60, -3.4005, 2.0840], [419, -0.0968, -0.0003]]) assert.ok(abs(wave[0][k] - real) < 1e-3 && abs(wave[1][k] - imag) < 1e-3, `${k}: ${wave[0][k]}, ${wave[1][k]}`);
});
