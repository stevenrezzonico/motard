import test from 'node:test';
import assert from 'node:assert/strict';
import { createBike, stepBike } from '../src/physics.js';
import { createCones } from '../src/world.js';
import { createEngine } from '../src/engine.js';
import { createSound, earOf, listen, revsOf, soundOf } from '../src/sound.js';

const { abs, max, min } = Math;
const thrown = () => ({ vel: { x: 0, y: 0, z: 0 }, deep: 0, plunge: 0 }), bike = (extra = {}) => Object.assign(createBike(), extra.crashed && { ragdoll: thrown() }, extra), REST = { steer: 0, weight: 0, sway: 0, throttle: 0, frontBrake: 0, rearBrake: 0, clutch: 0 };

test('the engine follows the revs, is louder on the gas, stutters at the limiter and stops after a crash', () => {
  const idle = soundOf(bike({ rpm: 0.15 }), 0), top = soundOf(bike({ rpm: 0.92, throttle: 1, gear: 5 }), 0), off = soundOf(bike({ rpm: 0.92 }), 0);
  assert.ok(idle.fire > 12 && idle.fire < 16 && top.fire > 37 && top.fire < 41, `${idle.fire} to ${top.fire} Hz`);
  assert.ok(top.engine > off.engine && off.engine > idle.engine && idle.engine > 0.2);
  assert.ok(off.crack > 0 && top.crack === 0 && idle.crack === 0, 'pops only off the gas at high revs');
  const revved = bike(), ear = earOf(revved); for (let i = 0; i < 90; i++) { stepBike(revved, { ...REST, throttle: 1, clutch: 1 }, 1 / 60); listen(ear, revved, 1 / 60); }
  const over = Array.from({ length: 60 }, (_, i) => soundOf(revved, i / 60, ear).load > 0.98);
  assert.ok(over.includes(false) && over.includes(true), 'full gas with the clutch held');
  assert.ok(soundOf(revved, 0, ear).fire > 62, 'a free engine goes up to its limit');
  const burnout = soundOf(bike({ rpm: 1, throttle: 1 }), 0.5 / 12); assert.ok(burnout.fire < 54 && burnout.engine < top.engine, 'a long burnout does not scream');
  assert.equal(soundOf(bike({ rpm: 0, crashed: 'lowside' }), 0).engine, 0);
});

test('low in town, lower again after each change of gear without a chirp, and slow to climb in a tall gear', () => {
  const b = createBike(), ear = earOf(b), heard = [];
  for (let t = 0; t < 14 && b.gear < 4; t += 1 / 60) { stepBike(b, { ...REST, throttle: 0.7, weight: 0.5 }, 1 / 60); listen(ear, b, 1 / 60); heard.push([b.speed * 3.6, soundOf(b, 0, ear).fire * 120, b.gear]); }
  assert.ok(!b.crashed && b.gear === 4, `gear ${b.gear}`);
  const at = (kmh) => heard.find(([v]) => v >= kmh)[1];
  assert.ok(at(30) < 3700, `${at(30)} at 30 km/h`);
  assert.ok(Math.max(...heard.map((h) => h[1])) < 4700, 'a single pulls from low down');
  for (let i = 1; i < heard.length - 30; i++) if (heard[i][2] > heard[i - 1][2]) {
    assert.ok(max(...heard.slice(i, i + 8).map((h) => h[1])) < heard[i - 1][1] * 1.04, 'chirp');
    const low = Math.min(...heard.slice(i, i + 30).map((h) => h[1])); assert.ok(low < heard[i - 1][1] * 0.93, `from ${heard[i - 1][1]} to ${low}`);
  }
  for (let r = 0; r < 1; r += 0.01) for (const gear of [1, 3, 5]) for (const free of [0, 0.5, 1]) assert.ok(revsOf(r + 0.01, gear, free, 1) >= revsOf(r, gear, free, 1), 'never down while the engine goes up');
});

test('with the clutch pulled a burst of gas sends the revs up at once, and they come down with pops', () => {
  const b = createBike(), ear = earOf(b), revs = [], cracks = [];
  for (let t = 0; t < 1.5; t += 1 / 60) { stepBike(b, { ...REST, clutch: 1, throttle: t < 0.3 ? 1 : 0 }, 1 / 60); listen(ear, b, 1 / 60); const s = soundOf(b, 0.5 / 12, ear); revs.push(s.fire * 120); cracks.push(s.crack * s.fire / 60); }
  assert.ok(revs[18] > 6000, `${revs[18]} after 0.3 s`); assert.ok(revs[36] > 2500 && revs[36] < 5000 && revs[89] < 2000, `${revs[36]}, ${revs[89]}`);
  const pops = cracks.reduce((a, c) => a + c); assert.ok(pops > 2 && pops < 9, `${pops} pops`);
});

/** A second of the engine after one to settle. */
const run = (s, rate = 48000) => { const engine = createEngine(rate), out = new Float32Array(2 * rate); engine.set({ crack: 0, ...s }); engine.fill(out); return out.subarray(rate); };
const level = (x) => Math.sqrt(x.reduce((sum, v) => sum + v * v, 0) / x.length);
/** What is left of a sound below this frequency. */
const below = (x, hz, rate = 48000) => { const k = 1 - Math.exp(-2 * Math.PI * hz / rate); let a = 0, b = 0; return x.map((v) => { a += (v - a) * k; b += (a - b) * k; return b; }); };

test('the engine beats: at idle one hears each stroke and the pause after it, on the gas it is loud and deep, and a pop stands out', () => {
  const idle = run({ fire: 14, load: 0 }), pull = run({ fire: 36, load: 1 }), shut = run({ fire: 36, load: 0 }), pops = run({ fire: 36, load: 0, crack: 1 });
  for (const x of [idle, pull, shut, pops, run({ fire: 70, load: 1, crack: 1 }, 44100)]) assert.ok(x.every((v) => abs(v) <= 1), 'a number within bounds');
  const loud = Array.from({ length: 200 }, (_, i) => level(idle.subarray(i * 240, i * 240 + 240))), strokes = loud.filter((v, i) => v > 0.1 && loud[i - 1] <= 0.1).length;
  assert.ok(strokes >= 11 && strokes <= 17, `${strokes} strokes`); assert.ok(loud.filter((v) => v < 0.03).length > 80, 'pauses');
  assert.ok(level(pull) > 2 * level(shut) && level(shut) > 0.05 && level(pops) > 1.5 * level(shut));
  assert.ok(level(below(pull, 400)) > 0.75 * level(pull), 'deep'); assert.ok(level(pull.map((v, i) => v - below(pull, 2500)[i])) < 0.5 * level(pull));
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
  const node = () => ({ gain: param(), frequency: param(), Q: param(), detune: param(), playbackRate: param(), delayTime: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), connect() {}, start() { counts.started++; }, stop() {} });
  class FakeContext {
    constructor() { made.push(this); this.state = 'suspended'; this.sampleRate = 800; this.currentTime = 1; }
    resume() { this.state = 'running'; return Promise.resolve(); }
    suspend() { this.state = 'suspended'; return Promise.resolve(); }
    createScriptProcessor() { return node(); } createBuffer(_, n) { return { getChannelData: () => new Float32Array(n) }; }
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

test('in the browser the engine runs in a thread of its own, from text that needs nothing of this page, and without one on the page', async () => {
  const { player, made } = browser(), told = [], b = createBike();
  let text, Processor; player.hasBeenActive = true;
  Object.assign(globalThis, { AudioWorkletNode: class { constructor() { this.port = { postMessage: (s) => told.push(s) }; } connect() {} } });
  Object.defineProperty(AudioContext.prototype, 'audioWorklet', { value: { addModule: async (url) => { text = decodeURIComponent(url.replace('data:text/javascript,', '')); } } });
  const sound = createSound(); sound.update(b, [], [], 1 / 60); await new Promise((r) => setTimeout(r)); sound.update(b, [], [], 1 / 60); sound.update(b, [], [], 1 / 60);
  assert.ok(made.length === 1 && told.length > 0 && told[0].fire > 10);
  new Function('registerProcessor', 'AudioWorkletProcessor', 'sampleRate', text)((name, made) => { Processor = made; }, class { port = {}; }, 48000);
  const engine = new Processor(), out = new Float32Array(48000); engine.port.onmessage({ data: { fire: 36, load: 1, crack: 0 } });
  assert.equal(engine.process([], [[out]]), true); assert.ok(level(out) > 0.1);
});
