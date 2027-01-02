import test from 'node:test';
import assert from 'node:assert/strict';
import { PACE, TOO_LATE, better, createGraphics, finer, guess, lag } from '../src/auto.js';

const angle = (name) => `ANGLE (${name} Direct3D11 vs_5_0 ps_5_0, D3D11)`, HD = 1904 * 991;
const XE = 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x0000A7A1) Direct3D11 vs_5_0 ps_5_0, D3D11)';

test('the first guess fits the graphics card and the screen', () => {
  for (const [profile, ...cards] of [
    ['ultra', angle('NVIDIA, NVIDIA GeForce RTX 3060 Laptop GPU (0x00002520)'), angle('AMD, AMD Radeon RX 6700 XT (0x000073DF)'), 'AMD Radeon RX 9070 XT (radeonsi, navi48)', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Pro, Unspecified Version)', angle('Intel, Intel(R) Arc(TM) A750 Graphics (0x000056A1)')],
    ['high', XE, angle('NVIDIA, NVIDIA GeForce GTX 1060 6GB (0x00001C03)'), 'NVIDIA GeForce GTX 980, or similar', angle('NVIDIA, NVIDIA GeForce RTX 3050 Laptop GPU (0x000025A2)'), angle('Intel, Intel(R) Arc(TM) Graphics (0x00007D55)'), 'ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)'],
    ['normal', '', 'Apple GPU', 'Mozilla', angle('AMD, AMD Radeon(TM) Graphics (0x00001638)'), 'Radeon R9 200 Series, or similar'],
    ['fast', angle('Intel, Intel(R) UHD Graphics 620 (0x00005917)'), angle('Intel, Intel(R) HD Graphics 4000 (0x00000166)'), 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', 'llvmpipe (LLVM 15.0.7, 256 bits)', angle('Microsoft, Microsoft Basic Render Driver (0x0000008C)')],
  ]) for (const card of cards) assert.equal(guess(card, HD, 1), profile, card);
  for (const card of ['Adreno (TM) 740', 'Mali-G78']) assert.equal(guess(card, 915 * 412, 2.6), 'fast', `${card}, a phone`);
  assert.equal(guess('Adreno (TM) 740', 1280 * 800, 2), 'fast', 'a tablet');
  assert.equal(guess(XE, 1920 * 1200, 2), 'normal', 'four times the pixels');
  assert.equal(guess('ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', 1440 * 900, 2), 'high', 'a laptop with a fine screen');
  assert.equal(guess('Apple GPU', 844 * 390, 3), 'normal', 'an unknown card gets no more, however small the screen');
  assert.equal(guess(angle('NVIDIA, NVIDIA GeForce RTX 4080 (0x00002704)'), 3840 * 2160, 1), 'ultra');
  assert.equal(guess(angle('NVIDIA, NVIDIA GeForce RTX 3060 (0x00002503)'), 3840 * 2160, 1), 'high');
});

test('a fast phone gets a sharper picture once it stands still, a slow one and a computer do not; one that was too slow with it goes back to the usual one', () => {
  const ADRENO = { card: 'Adreno (TM) 740', area: 915 * 412, density: 2.6, phone: true };
  assert.deepEqual([finer('fast', 2, 377e3, 2.6), finer('fast', 5.5, 377e3, 2.6), finer('fast', 9, 377e3, 2.6), finer('fast', 2, 377e3, 1.5), finer('high', 9, 377e3, 2.6)], [2, 1.5, 0, 2, 0]);
  const start = (ms, more) => { let f; withStorage(() => { f = fake({ ms: { fast: ms, normal: ms * 2.1, high: ms * 3.8 }, ...ADRENO, ...more }); f.run(3, 16.7, true, false); assert.equal(f.scene.fine, 0, 'not while riding'); f.run(3, 16.7, false, true); }); return f; };
  assert.deepEqual([start(9).scene.fine, start(4).scene.fine, start(4, { phone: false }).scene.fine], [0, 2, 0]);
  const quick = start(1); assert.deepEqual([quick.log, quick.scene.fine], [['fast', 'high'], 2]);
  const late = start(4); late.scene.speed = () => 30; late.run(6, 30); assert.deepEqual([late.scene.fine, late.scene.lower > 0, late.log], [0, true, ['fast']]);
  late.scene.speed = () => 4; late.run(200, 16.7, false, true); assert.equal(late.scene.fine, 0, 'not again');
  const own = start(3, { choice: 'normal' }); assert.deepEqual([own.log, own.scene.fine], [['normal'], 1.5]);
});

test('up only with a large reserve', () => {
  assert.equal(better('high', 11.7, HD, 1), 'high', 'Iris Xe');
  assert.equal(better('normal', 9.5, HD, 1), 'normal', 'Iris Xe');
  assert.equal(better('normal', 5, HD, 1), 'high');
  assert.equal(better('normal', 1, HD, 1), 'ultra');
  assert.equal(better('fast', 40, HD, 1), 'fast');
  assert.equal(better('ultra', 1, HD, 1), 'ultra');
});

/** Seconds until a series of picture times, in ms and repeated for a minute, counts as too slow; 0: it never does. */
function giveUp(pace, series) {
  for (let t = 0, late = 0, i = 0; t < 60; i++) { const real = series[i % series.length] / 1000; t += real; late = lag(late, real, pace); if (late >= TOO_LATE) return t; }
  return 0;
}
test('late pictures count, hiccups and fast screens do not', () => {
  for (const fine of [[16.7], [17.4, 18.3], [8.3], [6.9], [8.3, 16.7], [13.3, 26.7, 13.3, 13.3, 13.3, 13.3], [...Array(59).fill(16.7), 120], [...Array(20).fill(16.7), 33.3]]) assert.equal(giveUp(PACE.auto, fine), 0, `${fine}`);
  for (const slow of [[25], [33.3], [16.7, 33.3], [16.7, 16.7, 33.3], [120], [500]]) { const t = giveUp(PACE.auto, slow); assert.ok(t > 0.5 && t < 6, `${slow}: ${t}`); }
  assert.equal(giveUp(PACE.chosen, [16.7, 16.7, 33.3]), 0, 'what the player chose may be a little slower');
  assert.ok(giveUp(PACE.chosen, [25]) > 2);
});

/** A scene that only takes notes. ms: per profile; broken: profiles it cannot draw. */
function fake({ ms = {}, broken = [], ...first } = {}) {
  const log = [], scene = {
    gl: null, lost: null, lower: 0, tests: 0,
    setProfile(name) { if (broken.includes(name)) throw new Error('no'); log.push(name); scene.gl = {}; scene.lost = null; scene.lower = 0; },
    speed() { scene.tests++; return ms[log.at(-1)] ?? 11; }, lowerResolution() { return scene.lower < 2 && !!++scene.lower; }, fullResolution() { scene.lower = 0; }, fine: 0, sharpen(n) { scene.fine = n; },
  };
  const g = createGraphics(scene, { choice: 'auto', card: XE, area: HD, density: 1, ...first }, () => {});
  /** Rides (or rests) for some seconds with pictures so many ms apart. */
  const run = (seconds, apart, riding = true, calm = false) => { for (let t = 0; t < seconds; t += apart / 1000) g.tick(apart / 1000, riding, calm); };
  return { log, scene, g, run };
}
function withStorage(run) {
  const kept = new Map(), before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage'), quiet = console.error;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) } });
  console.error = () => {};
  try { run(kept); } finally { console.error = quiet; if (before) Object.defineProperty(globalThis, 'localStorage', before); else delete globalThis.localStorage; }
}

test('too slow: fewer pixels while riding, one profile down at rest, and the next start begins there', () => withStorage(() => {
  const { log, scene, run } = fake({ ms: { high: 20, normal: 7 } });
  run(5, 25);
  assert.deepEqual(log, ['high'], 'no change during the ride');
  assert.ok(scene.lower >= 1);
  run(0.1, 25, false, true);
  assert.deepEqual([...log, scene.lower], ['high', 'normal', 0]);
  run(60, 16.7); run(60, 16.7, true, true);
  assert.deepEqual(log, ['high', 'normal'], 'and it stays');
  assert.deepEqual(fake().log, ['normal']);
  assert.deepEqual(fake({ card: 'another' + XE }).log, ['high'], 'only on this card');
}));

test('another program that slows the game down for a while is forgiven, once', () => withStorage(() => {
  const ms = { high: 20 }, { log, scene, run } = fake({ ms });
  run(3, 25); assert.equal(scene.lower, 1);
  ms.high = 11; run(3, 16.7, true, true);
  assert.deepEqual([log, scene.lower], [['high'], 0]);
  ms.high = 20; run(3, 25); ms.high = 11; run(1, 16.7, true, true);
  assert.deepEqual(log, ['high', 'normal']);
}));

test('the slow start and pictures held back by something else change nothing', () => withStorage(() => {
  const start = fake({ ms: { high: 20 } });
  start.run(0.9, 90); start.run(20, 16.7);
  const saver = fake({ ms: { high: 9 } }); // a browser that allows 30 a second
  saver.run(300, 33.3); saver.run(5, 33.3, true, true);
  const screen = fake({ ms: { high: 9 } }); // one of 50 pictures a second
  screen.run(300, 20);
  assert.deepEqual([start.log, start.scene.lower, saver.log, saver.scene.lower, screen.log, screen.scene.lower], [['high'], 0, ['high'], 0, ['high'], 0]);
  assert.deepEqual([screen.scene.tests, saver.scene.tests], [1, 3], 'one test for good, and two for the first start at rest');
  const later = fake({ ms: { high: 9 } });
  later.run(30, 33.3); later.run(5, 16.7); later.run(5, 25);
  assert.equal(later.scene.tests, 2, 'the pace is back once the pictures were');
}));

test('nothing is measured while simpler shaders draw', () => withStorage((kept) => {
  const { log, scene, run } = fake({ ms: { high: 1 } });
  scene.plain = true; run(20, 50, true, true); run(5, 50);
  assert.deepEqual([log, scene.tests, scene.lower, kept.size], [['high'], 0, 0, 0]);
  scene.plain = false; run(0.9, 16.7, true, true); assert.equal(scene.tests, 0, 'nor right after');
  run(1, 16.7, true, true); assert.deepEqual(log, ['high', 'ultra']);
  scene.plain = true; run(8, 16.7); scene.lost = { hidden: false }; run(1, 16.7); scene.plain = false;
  assert.deepEqual([...log, JSON.parse(kept.get('motard-graphics-2')).profile], ['high', 'ultra', 'high', 'high'], 'real shaders that do not work count as a card that choked');
}));

test('up once a start, at rest, so that one slow day does not count for ever', () => withStorage(() => {
  const first = fake({ card: 'unknown', ms: { normal: 5, high: 8 } });
  first.run(3, 16.7);
  assert.deepEqual(first.log, ['normal']);
  first.run(3, 16.7, true, true); first.run(60, 16.7, true, true);
  assert.deepEqual(first.log, ['normal', 'high']);
  const second = fake({ card: 'unknown', ms: { high: 8 } });
  second.run(60, 16.7, true, true);
  assert.deepEqual(second.log, ['high']);
  const slow = fake({ card: 'slow today', ms: { normal: 20 } });
  slow.run(3, 25); slow.run(1, 25, true, true);
  assert.deepEqual([slow.log, fake({ card: 'slow today' }).log], [['normal', 'fast'], ['fast']]);
  const next = fake({ card: 'slow today', ms: { fast: 4, normal: 8 } });
  next.run(3, 16.7, true, true);
  assert.deepEqual(next.log, ['fast', 'normal']);
  next.scene.speed = () => 20; next.run(3, 25); next.run(1, 25, true, true); // fast enough at rest, but not on the road
  const last = fake({ card: 'slow today', ms: { fast: 4, normal: 8 } });
  last.run(3, 16.7, true, true);
  assert.deepEqual([next.log, last.log], [['fast', 'normal', 'fast'], ['fast']], 'not up and down again at every start');
}));

test('a profile chosen by hand stays; only the resolution drops', () => withStorage((kept) => {
  const { log, scene, g, run } = fake({ choice: 'ultra', ms: { ultra: 30, high: 11 } });
  run(10, 33.3); run(10, 33.3, true, true);
  assert.deepEqual(log, ['ultra']);
  assert.ok(scene.lower > 1 && kept.size === 0);
  run(60, 33.3);
  assert.equal(scene.tests, 3, 'at the lowest resolution it stops testing, which costs pictures too');
  assert.equal(g.choose('auto'), true);
  assert.equal(g.choose('high'), false, 'the same picture');
  assert.deepEqual(log, ['ultra', 'high']);
}));

test('what a card cannot draw ends in a lower profile', () => withStorage(() => {
  const poor = { broken: ['normal', 'high', 'ultra'] };
  assert.deepEqual(fake(poor).log, ['fast']);
  assert.equal(fake({ ...poor, choice: 'ultra' }).g.running, 'fast');
  assert.throws(() => fake({ broken: ['fast', ...poor.broken] }), /no/);
  const { log, scene, run } = fake({ choice: 'high' });
  run(20, 16.7);
  scene.lost = { hidden: true }; run(1, 16.7);
  scene.lost = { hidden: false }; run(1, 16.7);
  assert.deepEqual(log, ['high', 'high', 'normal'], 'lost behind another tab, then in use, and soon after');
  const now = fake({ choice: 'high' });
  now.run(600, 16.7); now.scene.lost = { hidden: false }; now.run(1, 16.7);
  assert.deepEqual(now.log, ['high', 'high'], 'once after a long ride: a new driver, or another program');
  now.run(600, 16.7); now.scene.lost = { hidden: false }; now.run(1, 16.7);
  assert.deepEqual(now.log, ['high', 'high', 'normal'], 'twice is this card');
  const slow = fake({ choice: 'ultra' }), { setProfile } = slow.scene; // a driver that needs a while
  slow.run(20, 16.7);
  slow.scene.lost = { hidden: false }; slow.scene.setProfile = () => { throw new Error('not yet'); };
  slow.run(2.5, 16.7); slow.scene.setProfile = setProfile; slow.run(2, 16.7);
  assert.deepEqual(slow.log, ['ultra', 'ultra']);
}));

test('a script that puts on its own profile is left alone', () => withStorage(() => {
  const { log, scene, run } = fake({ ms: { ultra: 40 } });
  scene.setProfile('ultra'); run(10, 40); run(10, 40, true, true);
  assert.deepEqual([log, scene.lower], [['high', 'ultra'], 0]);
}));

test('a lowered resolution comes back at rest, a minute later, if the card is fast enough again', () => withStorage(() => {
  for (const choice of ['ultra', 'auto']) {
    const ms = { ultra: 30, fast: 30 }, { scene, run } = fake({ choice, ms, card: 'Mali-400' });
    run(10, 33.3);
    const low = scene.lower;
    assert.ok(low > 0, choice);
    run(50, 16.7); run(50, 16.7, true, true);
    assert.equal(scene.lower, low, 'still slow');
    ms.ultra = ms.fast = 8; run(70, 16.7); assert.equal(scene.lower, low, 'not during the ride');
    run(1, 16.7, true, true); assert.equal(scene.lower, 0);
  }
}));

test('what this card choked on is not tried again', () => withStorage(() => {
  const first = fake({ choice: 'auto', broken: ['high'] });
  assert.deepEqual([first.log, first.g.running], [['normal'], 'normal']);
  const second = fake({ ms: { normal: 1 } });
  second.run(5, 16.7, true, true);
  assert.deepEqual(second.log, ['normal']);
}));
