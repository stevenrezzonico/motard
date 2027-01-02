import test from 'node:test';
import assert from 'node:assert/strict';
import { createStunts, updateStunts } from '../src/stunts.js';

const bike = (extra = {}) => ({ crashed: null, air: null, airTime: 0, grounded: true, F: { x: 0, y: 0, z: 1 }, wheelie: false, stoppie: false, pitch: 0, speed: 8, tuck: 0, loose: 0, slide: 0, risk: { tip: 0, loop: 0, bars: 0, slide: 0 }, rates: { turn: 0 }, sim: { kick: 0 }, pos: { x: 0, y: 0.65, z: -60 }, wheels: { front: { on: null }, rear: { speed: 8, on: null } }, ...extra });
const run = (s, b, seconds, events = []) => { let out; for (let t = 0; t < seconds; t += 0.05) { out = updateStunts(s, b, events, 0.05); events = []; } return out; };

test('wheelie: shown while up, reported when down, and a short bounce does not end it', () => {
  const s = createStunts();
  assert.equal(run(s, bike({ wheelie: true, pitch: 0.4 }), 2).name, 'WHEELIE');
  assert.equal(run(s, bike({ wheelie: true, pitch: 1 }), 1).name, 'WHEELIE · BALANCE POINT');
  run(s, bike(), 0.1);
  assert.equal(run(s, bike({ stoppie: false, wheelie: true, pitch: 0.4 }), 1).detail.startsWith('4'), true);
  assert.equal(run(s, bike(), 0.4).kind, 'done');
  assert.equal(run(s, bike(), 3), null);
});

test('a wheelie says how far it went, and the next one starts again at nothing', () => {
  const s = createStunts(), fast = bike({ wheelie: true, pitch: 0.4, speed: 20 });
  assert.equal(run(s, { ...fast, speed: 1 }, 2).detail, '2.0 s', 'not for a few metres');
  assert.match(run(s, fast, 2.5).detail, /^4\.5 s · 5[123] m$/); assert.match(run(s, bike(), 0.4).detail, /^4\.5 s · 5[123] m$/);
  assert.match(run(s, fast, 2).detail, /^2\.0 s · (39|40|41) m$/);
});

test('backflip: counted once landed', () => {
  const s = createStunts(), air = { turned: 5.6, whipMax: 0 };
  assert.equal(run(s, bike({ grounded: false, air, airTime: 1.3 }), 0.2).name, 'BACKFLIP');
  assert.deepEqual(updateStunts(s, bike(), [{ type: 'land' }], 0.05), { name: 'BACKFLIP', detail: 'landed', kind: 'done' });
});

test('two flips count as two, also with the slopes and a landing on the rear wheel taking half a turn; one stays one', () => {
  const landed = (turned) => { const s = createStunts(); run(s, bike({ grounded: false, air: { turned, whipMax: 0 }, airTime: 2.3 }), 0.2); return updateStunts(s, bike(), [{ type: 'land' }], 0.05).name; };
  assert.deepEqual([10, 11.4, -11.4, 3.6, 5.6, 8, -8.5, 1.5].map(landed), ['BACKFLIP x2', 'BACKFLIP x2', 'FRONTFLIP x2', 'BACKFLIP', 'BACKFLIP', 'BACKFLIP', 'FRONTFLIP', 'AIR']);
});

test('crash and grip warnings', () => {
  assert.equal(run(createStunts(), bike({ crashed: 'highside' }), 0.1).name, 'HIGHSIDE');
  assert.equal(run(createStunts(), bike({ tuck: 0.3 }), 0.1).name, 'FRONT SLIDE');
});

test('a building fall is named, says where the body has to go, and hides the running stunt', () => {
  const s = createStunts(), up = (risk) => run(s, bike({ wheelie: true, pitch: 1, risk: { tip: 0, loop: 0, bars: 0, slide: 0, ...risk } }), 0.05);
  run(s, bike({ wheelie: true, pitch: 1 }), 1.5);
  assert.equal(up({ tip: 0.45 }).name, 'WHEELIE · BALANCE POINT');
  assert.deepEqual(up({ tip: 0.6 }), { name: 'TIPPING', detail: 'body left', kind: 'warn' });
  assert.equal(up({ tip: -0.6 }).detail, 'body right');
  assert.equal(up({ tip: -0.45 }).name, 'TIPPING', 'no flicker around the threshold');
  assert.equal(up({ tip: -0.45, loop: 0.5 }).name, 'TIPPING', 'no flicker between two warnings');
  assert.deepEqual(up({ tip: -0.45, loop: 0.7 }), { name: 'LOOPING OUT', detail: 'body forward', kind: 'warn' });
  assert.equal(up({ loop: 0.35 }).kind, 'active');
  assert.deepEqual(up({ bars: 0.6 }), { name: 'OVER THE BARS', detail: 'body back', kind: 'warn' });
});

test('drift warning: only a slide that keeps growing, and what to do with the body', () => {
  const slide = (risk) => bike({ loose: 0.85, slide: 0.7, risk: { tip: 0, loop: 0, bars: 0, slide: risk } });
  assert.equal(run(createStunts(), slide(0.25), 0.1).kind, 'active');
  assert.deepEqual(run(createStunts(), slide(0.6), 0.1), { name: 'DRIFT', detail: 'body into the turn', kind: 'warn' });
});

test('360: a stoppie turned half round and carried on in a wheelie, reported once', () => {
  const degrees = (d, seconds) => ({ rates: { turn: d / 57.3 / seconds } });
  const ride = (front, rear, gap = 0.1) => {
    const s = createStunts(), names = [];
    const go = (b, seconds) => { for (let t = 0.025; t < seconds; t += 0.05) names.push(updateStunts(s, b, [], 0.05)?.name); };
    go(bike({ stoppie: true, pitch: -0.6, ...degrees(front, 1) }), 1);
    go(bike(), gap);
    go(bike({ wheelie: true, pitch: 0.6, ...degrees(rear, 1) }), 1);
    go(bike(), 4);
    return names.filter((n, i) => n === '360' && names[i - 1] !== '360').length;
  };
  assert.equal(ride(190, 170), 1);
  assert.equal(ride(-190, -170), 1, 'the other way round');
  assert.equal(ride(190, -170), 0, 'turned back');
  assert.equal(ride(400, -40), 0, 'turned back after a full turn on the front');
  assert.equal(ride(120, 240), 0, 'too little on the front wheel');
  assert.equal(ride(170, 120), 0, 'not all the way round');
  assert.equal(ride(190, 170, 1), 0, 'two separate stunts');
});

test('drift: angle while sliding, time when it ends', () => {
  const s = createStunts(), now = run(s, bike({ loose: 0.5, slide: -0.35 }), 1.5);
  assert.deepEqual([now.name, now.kind, now.detail.slice(0, 3)], ['DRIFT', 'active', '20°']);
  assert.equal(run(s, bike(), 0.1).kind, 'done');
});

test('tail scrape: shown while the tail drags', () => {
  const s = createStunts();
  run(s, bike({ wheelie: true, pitch: 1.2 }), 1);
  assert.equal(run(s, bike({ wheelie: true, pitch: 1.3, scrape: true }), 0.2).name, 'TAIL SCRAPE');
  assert.equal(run(s, bike({ wheelie: true, pitch: 0.9 }), 1).name, 'WHEELIE · BALANCE POINT');
});

test('a ride on a wall: the loop counts only all the way round, others by their time, and a short gap does not end it', () => {
  const on = (name, y, seconds, s) => run(s, bike({ wheels: { front: { on: null }, rear: { on: name && { name }, n: { y } } } }), seconds);
  const loop = (...parts) => { const s = createStunts(); for (const [y, seconds] of parts) on('loop', y, seconds, s); return on(null, 1, 0.5, s); };
  assert.equal(loop([0.5, 0.5], [-1, 0.5], [0.5, 0.5], [0.95, 0.1])?.name, 'LOOP');
  assert.equal(loop([0.5, 0.5], [-1, 0.5], [0.5, 0.5]), null, 'fallen off on the way down');
  assert.equal(loop([0.5, 0.5], [0, 0.5], [0.5, 0.5]), null, 'half way up and down again');
  const s = createStunts();
  on('bank', 0.4, 0.6, s); on(null, 1, 0.3, s); on('bank', 0.4, 0.6, s);
  assert.deepEqual([on(null, 1, 0.5, s)].map(({ name, detail, kind }) => [name, detail, kind]), [['WALL RIDE', '1.2 s', 'done']]);
});

test('wall 180: up the wall nose first and down it nose first; back down on the rear wheel, or over the top of a loop, is none', () => {
  const on = (y, F) => bike({ F, wheels: { front: { on: null }, rear: { on: { name: 'wall' }, n: { y } } } }), up = { x: 0.2, y: 0.98, z: 0 }, down = { x: 0.4, y: -0.9, z: 0 };
  const turn = (s, F, turned = 0.3) => { run(s, bike({ F, grounded: false, air: { turned, whipMax: 0 }, airTime: 1.2 }), 0.2); return run(s, on(0.5, F), 0.05, [{ type: 'land' }]) && s.done?.name; };
  const s = createStunts(); run(s, on(0, up), 0.5); assert.equal(turn(s, down), 'WALL 180'); assert.equal(s.done.detail, 'landed');
  const back = createStunts(); run(back, on(0, up), 0.5); assert.equal(turn(back, up), 'AIR');
  const flip = createStunts(); run(flip, on(0, up), 0.5); assert.equal(turn(flip, down, 3), 'BACKFLIP');
  const loop = createStunts(); run(loop, on(0, up), 0.3); run(loop, on(-1, { x: 0, y: 0, z: -1 }), 0.3); assert.equal(turn(loop, down), 'AIR');
});

test('a foot on the ground ends the stunt: it shows, and the wheelie does not count', () => {
  const s = createStunts(), b = { ...bike(), wheelie: true }; run(s, b, 1.5); assert.match(run(s, b, 0.05).name, /WHEELIE/);
  b.wheelie = false; assert.equal(run(s, b, 0.05, [{ type: 'dab' }]).name, 'FOOT DOWN');
  assert.equal(run(s, b, 1).name, 'FOOT DOWN'); assert.equal(run(s, b, 2), null);
});
