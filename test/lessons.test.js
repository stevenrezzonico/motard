// Every lesson, ridden from where it starts the way it says.
import test from 'node:test';
import assert from 'node:assert/strict';
import { clean } from '../src/settings.js';
import { createBike, stepBike } from '../src/physics.js';
import { createLessons, LESSONS } from '../src/lessons.js';
import { createStunts, updateStunts } from '../src/stunts.js';

const DT = 1 / 60;
/** Rides a lesson for some seconds; returns the best of what it asks for, and how it ended. */
function ride([kind, least, , place], seconds, drive) {
  const bike = createBike(place), s = createStunts(), feats = [], memory = {};
  let crashed = null;
  for (let t = 0; t < seconds && !crashed && !feats.some(([k, much]) => k === kind && much >= least); t += DT) { stepBike(bike, drive(bike, memory, t), DT); ({ crashed } = bike); updateStunts(s, bike, bike.events.splice(0), DT); feats.push(...s.feats); }
  return { much: Math.max(0, ...feats.filter(([k]) => k === kind).map(([, much]) => much)), crashed, feats, bike };
}
/** Gas for a speed in km/h, straight on, the body forward while it is far from that. */
const hold = (b, kmh) => ({ throttle: Math.max(0, Math.min(1, (kmh / 3.6 - b.speed) * 0.5 + 0.12)), weight: Math.max(0, Math.min(1, kmh / 3.6 - b.speed - 0.5)) });
const upright = (b) => -2.4 * b.lean - 1.3 * b.rates.lean;
const up = (b, { go }, t) => { const e = 0.95 - 0.06 * Math.max(0, 9 - b.speed) - b.pitch - 0.28 * b.rates.pitch; return t - go < 0.5 ? { throttle: 1, clutch: t - go < 0.3 ? 1 : 0, weight: -0.6 } : { throttle: Math.max(0, 0.12 + e * 1.1), rearBrake: Math.max(0, -e * 1.5 - 0.1), weight: -0.6, sway: upright(b) }; };
const wheelie = (far) => (b, m, t) => { if (b.speed < 8 && m.go === undefined) return { throttle: 0.3, weight: 0.5 }; m.go ??= t; m.x ??= b.pos.x; return b.pos.x - m.x < far ? up(b, m, t) : { rearBrake: b.pitch > 0.3 ? 1 : 0 }; };
const flip = (dir, until) => (b, m) => { m.round ||= b.air && b.air.turned * dir > until; return b.air && b.pos.z > -93 ? { weight: m.round ? 0 : -dir } : b.pos.z > -106 ? { throttle: 0.48 } : hold(b, 54); };
const HOW = {
  Wheelie: [14, wheelie(28)], 'Long wheelie': [60, wheelie(112)],
  Stoppie: [14, (b, m) => { m.fast ||= b.speed > 45 / 3.6; return !m.fast ? hold(b, 48) : b.speed < 1.5 ? { weight: -1 } : { frontBrake: b.pitch < -0.35 ? 0.35 : 0.75, weight: b.pitch < -0.35 ? -0.5 : 1, sway: upright(b) }; }],
  Burnout: [6, (b, m, t) => (t < 4.5 ? { frontBrake: 1, throttle: 1 } : {})],
  Drift: [12, (b, m, t) => { if (b.speed > 35 / 3.6) m.go ??= t; return m.go === undefined ? hold(b, 38) : t - m.go < 4 ? { steer: 1, sway: 1, throttle: t - m.go < 0.4 ? 0 : 0.75 } : {}; }],
  Jump: [8, (b) => (b.pos.z < -10 ? hold(b, 45) : {})],
  Backflip: [10, flip(1, 4.5)], Frontflip: [10, flip(-1, 6.6)],
};

for (const lesson of LESSONS) test(`lesson: ${lesson[2]}`, { skip: !HOW[lesson[2]] && 'physics.test.js and park.test.js ride it' }, () => {
  const { much, crashed, feats, bike } = ride(lesson, ...HOW[lesson[2]]);
  assert.ok(much >= lesson[1] && !crashed, `${much} of ${lesson[1]}; ${crashed}; ${JSON.stringify(feats)}; at ${bike.pos.x.toFixed(0)}, ${bike.pos.z.toFixed(0)}`);
});

test('the way to the loop is long enough, and the speeds the lessons name are within reach', () => {
  const [, least, , place] = LESSONS.find(([kind]) => kind === 'loop'), { bike } = ride(['none', least, , place], 6.5, (b) => (b.pos.z < -35 ? hold(b, 64) : { frontBrake: 0.3 }));
  let fast = 0; const b = createBike(place); while (b.pos.z < -35) { stepBike(b, hold(b, 64), DT); fast = Math.max(fast, b.speed); }
  assert.ok(fast > 55 / 3.6 && !bike.crashed && Math.abs(b.pos.x + 80) < 0.5, `${fast * 3.6} km/h, ${bike.crashed}`);
});

test('a lesson is done once, leads to the next one that is not, and names the controls of the device', () => {
  const l = createLessons(), pick = (i, device, binds = clean()) => { l.start(i); return l.text(binds, device); };
  assert.equal(l.text(clean(), 'pad'), null); assert.equal(l.place, null);
  const [title, how, goal] = pick(0, 'pad'); assert.ok(title === 'Wheelie' && /full gas \(RT\)/.test(how) && /\(right stick\)/.test(how) && /^Goal: 15 m\. Reset twice \(B\)/.test(goal), how + goal);
  assert.match(pick(0, 'keys')[1], /full gas \(W\)/); assert.match(pick(0, 'touch')[1], /full gas \(left thumb up\)/); assert.match(pick(0, 'pad', clean({ swap: true }))[1], /\(left stick\)/);
  for (let i = 0; i < LESSONS.length; i++) for (const device of ['pad', 'keys', 'touch']) assert.ok(!/undefined|[{}]/.test(pick(i, device).join()));
  l.start(0); l.update([['stoppie', 50]], 0.1); l.update([['wheelie', 9, 3]], 0.1); assert.match(l.text(clean(), 'pad')[2], /Best try: 9 m/); assert.deepEqual(l.text(clean(), 'pad', true), ['Wheelie', 'Goal: 15 m. Best try: 9 m.', '']);
  l.update([['wheelie', 15, 5]], 0.1); assert.deepEqual(l.text(clean(), 'pad').slice(0, 2), ['Wheelie: done', 'Next: Stoppie']);
  for (let t = 0; t < 6; t++) l.update([], 1); assert.equal(l.text(clean(), 'pad')[0], 'Stoppie');
  assert.deepEqual(l.list().slice(0, 3), [['Wheelie', true, false], ['Stoppie', false, true], ['Burnout', false, false]]);
  for (let i = 1; i < LESSONS.length; i++) { l.start(i); l.update([[LESSONS[i][0], LESSONS[i][1]]], 0.1); }
  assert.match(l.text(clean(), 'pad')[1], /all the lessons/); for (let t = 0; t < 6; t++) l.update([], 1); assert.equal(l.text(clean(), 'pad'), null);
});
