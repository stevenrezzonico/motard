// The lap clock on a round track of 100 m in radius, ridden by a point.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clock, createLaps, gapText } from '../src/laps.js';
import { readMap } from '../src/map.js';
import game from '../package.json' with { type: 'json' };

const { PI, cos, sin, abs } = Math, R = 100, stored = {};
globalThis.localStorage = { getItem: (key) => stored[key] ?? null, setItem(key, text) { stored[key] = text; } };
const ROUND = (more = {}, yaw = 0) => JSON.stringify({ format: 'motard-map', version: 1, name: 'Round', start: { at: [R, -9] }, objects: [{ type: 'grid', at: [R, 0], yaw }, { type: 'track', width: 8, points: Array.from({ length: 24 }, (_, i) => [R * cos(i * PI / 12), R * sin(i * PI / 12)]) }], ...more }), round = (...a) => readMap(ROUND(...a));
/** Rides from one angle to another (degrees, 0 at the line) at 20 m/s; r: how far from the middle of the circle. */
function ride(laps, from, to, { r = R, dt = 1 / 60, crashed = false } = {}) {
  const a = from * PI / 180, b = to * PI / 180, whole = abs(b - a) * r / 20;
  for (let t = 0; t < whole;) { const step = Math.min(dt, whole - t), at = a + (b - a) * (t += step) / whole; laps.update({ pos: { x: r * cos(at), z: r * sin(at) }, crashed }, step); }
  return laps;
}
const fresh = () => { delete stored['motard-laps']; return createLaps(round()); }, LAP = 2 * PI * R / 20, near = (a, b, by = 0.01) => assert.ok(abs(a - b) < by, `${a}, not ${b}`);

test('a lap takes as long as it takes, however fast the pictures come, and the best one is kept', () => {
  for (const dt of [1 / 240, 1 / 60, 1 / 23]) {
    const laps = fresh(); assert.ok(laps.home && !laps.running);
    ride(laps, -5, 180, { dt }); assert.ok(laps.running && laps.last === null); near(laps.time, LAP / 2, 0.002);
    ride(laps, 180, 365, { dt }); near(laps.last, LAP, 0.002); assert.deepEqual([laps.gap, laps.say.detail, laps.best], [null, 'first lap', laps.last]);
    const first = laps.last; ride(laps, 5, 361, { dt, r: 98 }); assert.ok(laps.last < first && laps.best === laps.last && laps.gap < 0); near(laps.gap, -LAP * 0.02, 0.05);
    ride(laps, 1, 361, { dt, r: 102 }); assert.ok(laps.gap > 0 && laps.best < laps.last);
    assert.equal(createLaps(round()).best, laps.best, 'after the page was loaded again');
    const now = stored['motard-laps'], { version, ...old } = JSON.parse(now);
    for (const other of [{ ...old, version: '1.0.0' }, old]) { stored['motard-laps'] = JSON.stringify(other); assert.equal(createLaps(round()).best, null, 'not from another version of the game'); }
    const again = createLaps(round()); ride(again, -5, 365, { dt, r: 103 }); assert.equal(createLaps(round()).best, again.best, 'the first lap of a new version is its best, slower or not'); stored['motard-laps'] = now;
    assert.equal(createLaps(round({ objects: round().objects.map(({ type }) => (type === 'grid' ? { type, at: [90, 0] } : { type, points: [[90, 0], [0, 90], [-90, 0], [0, -90]] })) })).best, null, 'not on another track');
  }
});

test('a short cut does not count, a wide line, a jump and a way back do', () => {
  let laps = fresh(); ride(laps, -5, 60);
  const [x, z] = [R * cos(PI / 3), R * sin(PI / 3)]; for (let i = 1; i <= 400; i++) laps.update({ pos: { x: x + (-R - x) * i / 400, z: z - z * i / 400 } }, 1 / 60); // straight across the grass
  assert.ok(laps.cut && laps.say.name === 'SHORT CUT');
  ride(laps, 180, 365); assert.deepEqual([laps.last, laps.best, laps.cut, laps.say.name], [null, null, false, 'LAP NOT COUNTED']);
  ride(laps, 5, 361); assert.ok(laps.last > 0, 'the next one does');
  laps = fresh(); ride(laps, -5, 60); ride(laps, 60, 90, { r: 112 }); ride(laps, 90, 361); assert.ok(laps.last > 0, 'wide over the grass');
  laps = fresh(); ride(laps, -5, 60); ride(laps, 60, 30); ride(laps, 30, 361); near(laps.last, LAP * 420 / 360, 0.02);
});

test('a jump that was passed on the grass is missing from the lap; one that was flown over is not', () => {
  delete stored['motard-laps']; const { objects } = JSON.parse(ROUND()), jump = { type: 'mound', at: [0, R], yaw: -90, width: 8, shape: [{ bend: 8, angle: 20 }, { flat: 5 }, { down: 5 }] };
  const laps = createLaps(round({ version: 2, objects: [...objects, jump] }));
  ride(laps, -5, 80); ride(laps, 80, 100, { r: 108 }); assert.ok(!laps.cut, 'still beside it'); ride(laps, 100, 361); assert.deepEqual([laps.last, laps.say.name], [null, 'LAP NOT COUNTED']);
  ride(laps, 1, 200); ride(laps, 200, 260, { r: 108 }); ride(laps, 260, 361); assert.ok(laps.last > 0, 'wide somewhere else');
});

test('to and fro over the line is no lap, and backwards round neither', () => {
  const laps = fresh(); ride(laps, -5, 10); ride(laps, 10, -10); ride(laps, -10, 10); assert.equal(laps.last, null); near(laps.time, LAP / 36, 0.05);
  ride(laps, 10, -370); ride(laps, -370, -350); assert.equal(laps.last, null);
});

test('after a crash the clock runs on; from the start it begins anew, and far from the track it goes away', () => {
  const laps = fresh(); ride(laps, -5, 90); ride(laps, 90, 95, { crashed: true });
  laps.put({ pos: { x: R * cos(1.4), z: R * sin(1.4) } }, false); ride(laps, 1.4 * 180 / PI, 361); assert.ok(laps.last > LAP + 0.5 && !laps.cut);
  laps.put({ pos: { x: R, z: -9 } }, true); assert.ok(!laps.running); ride(laps, -5, 365); near(laps.last, LAP, 0.02);
  ride(laps, 5, 90); ride(laps, 90, 100, { r: 40 }); assert.ok(laps.running); ride(laps, 100, 100 + 720, { r: 40 }); assert.ok(!laps.running);
});

test('a grid that looks the other way is ridden the other way', () => {
  delete stored['motard-laps']; const laps = createLaps(round({}, 180)); ride(laps, 5, -365); near(laps.last, LAP, 0.02);
});

test('the playground has laps on its small track, a map without a track has none', () => {
  const laps = createLaps(readMap(JSON.parse(readFileSync(new URL('../maps/lot.json', import.meta.url), 'utf8')))); assert.ok(laps && !laps.home);
  assert.equal(createLaps(round({ objects: [{ type: 'grid', at: [0, 0] }] })), null);
  for (const bad of ['{', '[]', JSON.stringify({ version: game.version, 'Round 627.8': 'x' }), 'null']) { stored['motard-laps'] = bad; assert.equal(createLaps(round()).best, null); }
});

test('times as a clock shows them', () => {
  assert.deepEqual([clock(0), clock(83.456), clock(59.999), clock(605.04, 1), gapText(-0.416), gapText(1.2)], ['0:00.00', '1:23.46', '1:00.00', '10:05.0', '−0.42', '+1.20']);
});
