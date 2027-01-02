import test from 'node:test';
import assert from 'node:assert/strict';
import { createScore, KINDS } from '../src/score.js';
import { createStunts, updateStunts } from '../src/stunts.js';

const stored = {};
globalThis.localStorage = { getItem: (key) => stored[key] ?? null, setItem(key, text) { stored[key] = text; } };
const fresh = () => { delete stored['motard-feats']; return createScore('Lot', null); }, wait = (s, seconds, busy = false) => { for (let t = 0; t < seconds; t += 0.1) s.update([], busy, false, 0.1); return s; };

test('one stunt after the other is a combo: each kind multiplies it, the same again is worth half; it counts when it is over', () => {
  const s = fresh();
  s.update([['wheelie', 120, 6]], false, false, 0.1); assert.deepEqual([s.points, s.times, s.show.text], [300, 1, '300']);
  wait(s, 2.5); s.update([['stoppie', 20, 2]], false, false, 0.1); assert.deepEqual([s.points, s.show.text], [600, '600 × 2']);
  wait(s, 2.5); s.update([['wheelie', 120, 6]], false, false, 0.1); assert.deepEqual([s.points, s.times], [750, 2]);
  wait(s, 10, true); assert.equal(s.points, 750, 'not while a stunt goes on');
  wait(s, 3.2); assert.deepEqual([s.points, s.show], [0, { text: '1,500 points', kind: 'done' }]);
  wait(s, 3); assert.equal(s.show, null);
  s.update([['wheelie', 160, 8], ['scrape', 1]], false, false, 0.1); s.update([['loop', 1]], false, false, 0.1); assert.equal(s.show.text, '1,200 × 3');
  s.put(); wait(s, 0.2); assert.equal(s.show.text, '3,600 points · best combo', 'put elsewhere: it ends there');
});

test('a fall loses the combo, but not the records; they stay for this map and this version', () => {
  const s = fresh();
  assert.equal(s.update([['wheelie', 120, 6]], false, false, 0.1), false, 'the first is no record');
  s.update([], false, true, 0.1); assert.deepEqual([s.points, s.show], [0, { text: 'Combo lost', kind: 'crash' }]);
  assert.equal(s.update([['wheelie', 119, 9]], false, false, 0.1), false); assert.equal(s.update([['wheelie', 121, 1]], false, false, 0.1), true);
  const row = (score, what) => score.rows().find(([name]) => name === what)[1];
  assert.deepEqual([row(createScore('Lot', null), 'Longest wheelie'), row(createScore('Lot', null), 'Loop'), row(createScore('version', null), 'Longest wheelie')], ['121 m', '', '']);
  stored['motard-feats'] = stored['motard-feats'].replace(/"version":"[^"]*"/, '"version":"0.1.0"'); assert.equal(row(createScore('Lot', null), 'Longest wheelie'), '');
  stored['motard-feats'] = 'broken'; assert.equal(row(createScore('Lot', null), 'Longest wheelie'), '');
});

test('what stunts.js finishes is known here, a flip over the void with all that is in it; a foot down is nothing', () => {
  const s = createStunts(), bike = (more) => ({ crashed: null, air: null, airTime: 0, grounded: true, F: { x: 0, y: 0, z: 1 }, wheelie: false, stoppie: false, pitch: 0.4, speed: 8, tuck: 0, loose: 0, slide: 0, risk: { tip: 0, loop: 0, bars: 0, slide: 0 }, rates: { turn: 0 }, sim: { kick: 0 }, pos: { x: 12, y: 0.65, z: -91 }, wheels: { front: { on: null }, rear: { speed: 8, on: null, grounded: true } }, ...more });
  const ride = (b, seconds, events = []) => { const feats = []; for (let t = 0; t < seconds; t += 0.05) { updateStunts(s, b, events, 0.05); feats.push(...s.feats); events = []; } return feats; };
  ride(bike({ grounded: false, air: { turned: 11.4, whipMax: 0.5 }, airTime: 2 }), 0.1);
  assert.deepEqual(ride(bike(), 0.1, [{ type: 'land' }]), [['air', 2], ['backflip', 2], ['whip', 30], ['void', 1]]);
  ride(bike({ wheelie: true, scrape: true }), 2); const [[kind, far, time], [tail, long]] = ride(bike(), 0.4);
  assert.ok(kind === 'wheelie' && Math.abs(far - 8 * time) < 1e-9 && Math.abs(time - 2) < 0.1 && tail === 'scrape' && long > 1.9, `${kind} ${far} ${time} ${tail} ${long}`);
  ride(bike({ wheels: { front: { on: null }, rear: { speed: 9, on: null, grounded: true } }, speed: 0 }), 3); assert.equal(ride(bike(), 0.1)[0][0], 'burnout');
  ride(bike({ wheelie: true }), 2); assert.deepEqual(ride(bike(), 0.5, [{ type: 'dab' }]), []);
  for (const k of ['loop', 'corkscrew', 'wall', 'wall180', 'spin', 'drift']) assert.ok(KINDS[k]);
});
