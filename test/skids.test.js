import test from 'node:test';
import assert from 'node:assert/strict';
import { complete } from '../src/gl.js';
import { createBike, resetBike, stepBike } from '../src/physics.js';
import { PROFILES } from '../src/quality.js';
import { createSkids, createWetTracks } from '../src/skids.js';
import { contact } from '../src/world.js';

const BYTES = 64; // of a piece: [place, darkness, half the width as a vector, metres along] for each of its two ends
const { hypot, max, min } = Math;

/** The marks on a WebGL that only keeps what it is sent, and a bike to make them with. */
function start(quality = PROFILES.fast, create = createSkids) {
  const pieces = new Map(), seen = { size: 0, sent: 0, drawn: 0 };
  const calls = {
    bufferData: (_, size) => { seen.size = size / BYTES; },
    bufferSubData: (_, at, data) => { assert.ok(at >= 0 && at / BYTES < seen.size && Number.isInteger(at / BYTES) && data.every(Number.isFinite)); pieces.set(at / BYTES, [...data]); seen.sent++; },
    drawArraysInstanced: (...a) => { seen.drawn = a[3]; },
  };
  const gl = new Proxy({}, { get: (_, name) => calls[name] ?? (/^[A-Z]/.test(name) ? name : () => ({})) });
  const skids = create(gl, quality), bike = createBike({ x: 0, z: -60, yaw: 0 });
  complete(gl);
  return {
    skids, bike, seen, pieces,
    ride(input, seconds, hz = 60) { for (let i = 0; i < Math.round(seconds * hz); i++) { stepBike(bike, input, 1 / hz); skids.update(bike, 1 / hz); } },
    roll(v, at = { x: 0, z: -60, yaw: 0 }) { resetBike(bike, at); bike.vel.set(v * Math.sin(at.yaw), 0, v * Math.cos(at.yaw)); bike.speed = bike.sim.wheelSpeed = v; skids.update(bike, 1 / 60); },
    dark: () => [...pieces.values()].filter((d) => max(d[3], d[11]) > 0.3),
    black: () => max(0, ...[...pieces.values()].flatMap((d) => [d[3], d[11]])),
  };
}
const long = (d) => hypot(d[8] - d[0], d[9] - d[1], d[10] - d[2]), total = (list) => list.reduce((sum, d) => sum + long(d), 0), wide = (d) => 2 * hypot(d[12], d[13], d[14]);

test('rolling, turning and braking gently leave nothing, and nothing is sent or drawn', () => {
  for (const input of [{ throttle: 0.35 }, { steer: 0.7, throttle: 0.35, sway: 0.5 }, { frontBrake: 0.3 }]) {
    const { ride, roll, seen, skids } = start();
    roll(14); ride(input, 1.5); skids.draw();
    assert.deepEqual([seen.sent, seen.drawn], [0, 0], JSON.stringify(input));
  }
});

test('a burnout blackens one patch, more and more, the same at every picture rate', () => {
  const after = (seconds, hz) => { const s = start(); s.ride({ frontBrake: 1, throttle: 1 }, seconds, hz); assert.ok(total(s.dark()) < 0.5); return s.black(); };
  const short = after(0.6, 60), full = after(4, 60);
  assert.ok(short > 0.5 && full > short + 0.1 && full <= 1, `${short} ${full}`);
  assert.ok(Math.abs(after(2, 30) - after(2, 144)) < 0.02);
});

test('a locked rear wheel draws one even stripe as wide as its tyre, as long at 30 pictures a second as at 144', () => {
  const stripe = (hz) => {
    const s = start(); s.roll(16); s.ride({ rearBrake: 1 }, 1.5, hz);
    const all = [...s.pieces.values()].slice(6);
    for (const d of s.dark()) assert.ok(wide(d) > 0.085 && wide(d) < 0.1, `${wide(d)}`);
    all.slice(1).forEach((d, i) => assert.deepEqual(d.slice(0, 8), all[i].slice(8), 'a gap between two pieces'));
    return total(s.dark());
  };
  const [slow, fast] = [30, 144].map(stripe);
  assert.ok(slow > 15 && Math.abs(slow - fast) < 0.4, `${slow} ${fast}`);
});

test('a wet tyre leaves no rubber', () => {
  const s = start(); s.roll(0, { x: 103.5, z: -61, yaw: 0 }); s.ride({ frontBrake: 1, throttle: 1 }, 2);
  assert.ok(s.bike.wheels.rear.slip > 0.5 && s.pieces.size === 0, `${s.pieces.size}`);
});

test('a drift draws a long arc, wider than a straight skid', () => {
  const s = start(); s.roll(16); s.ride({ rearBrake: 1, steer: 0.4 }, 1.6);
  const list = s.dark();
  assert.ok(total(list) > 10 && max(...list.map(wide)) > 0.1, `${total(list)} ${max(...list.map(wide))}`);
  const power = start(); power.roll(14, { x: -20, z: 100, yaw: 0.8 }); power.ride({ steer: 0.8, throttle: 0.75, sway: 0.6 }, 2);
  assert.ok(total(power.dark()) > 8, `${total(power.dark())}`);
});

test('the ring is never overrun, and what is not sliding costs nothing', () => {
  const s = start({ ...PROFILES.fast }), { bike, skids, seen } = s, rear = bike.wheels.rear;
  s.ride({}, 0.2);
  Object.assign(rear, { slip: 1, speed: 0 });
  for (let i = 0; i < 400; i++) { rear.pos.x = 100 * Math.sin(i * 0.02); rear.pos.z = 100 * Math.cos(i * 0.02); skids.update(bike, 1 / 30); }
  skids.draw();
  assert.equal(seen.drawn, seen.size);
  assert.equal(s.pieces.size, seen.size);
  rear.slip = 0;
  for (let i = 0; i < 3; i++) { rear.pos.x += 1; skids.update(bike, 1 / 30); }
  const { sent } = seen;
  for (let i = 0; i < 60; i++) { rear.pos.x += 0.3; skids.update(bike, 1 / 60); }
  assert.equal(seen.sent, sent);
});

test('laps on one ring pile up a few layers only, and when those are overwritten the place takes new ones', () => {
  const s = start(), { bike, skids, seen, pieces } = s, rear = bike.wheels.rear;
  s.ride({}, 0.2);
  Object.assign(rear, { slip: 1, speed: 0 });
  const laps = (n, r) => { rear.grounded = false; skids.update(bike, 1 / 60); rear.grounded = true; for (let i = 0; i < n * 40; i++) { rear.pos.x = r * Math.sin(i * 0.157); rear.pos.z = r * Math.cos(i * 0.157); skids.update(bike, 1 / 60); } };
  const over = (x, z) => [...pieces.values()].filter((d) => {
    const l = long(d) || 1, dx = (d[8] - d[0]) / l, dz = (d[10] - d[2]) / l, ax = x - (d[0] + d[8]) / 2, az = z - (d[2] + d[10]) / 2;
    return Math.abs(ax * dx + az * dz) <= l / 2 && Math.abs(ax * dz - az * dx) <= wide(d) / 2;
  }).length;
  const ring = () => Array.from({ length: 90 }, (_, i) => over(Math.sin(i / 14.3), Math.cos(i / 14.3)));
  laps(100, 1);
  assert.ok(min(...ring()) >= 2 && max(...ring()) <= 10, `${ring()}`);
  assert.ok(pieces.size < seen.size / 8, `${pieces.size} pieces`);
  laps(1, 60);
  assert.equal(pieces.size, seen.size);
  assert.ok(max(...ring()) <= 1, 'all overwritten');
  laps(3, 1);
  assert.ok(min(...ring()) >= 2, `${ring()}`);
});

test('marks that fade already make room for new ones', () => {
  const { bike, skids, seen, pieces, ride } = start(), rear = bike.wheels.rear;
  ride({}, 0.2);
  Object.assign(rear, { slip: 1, speed: 0 });
  const laps = (n, r) => { rear.grounded = false; skids.update(bike, 1 / 60); rear.grounded = true; for (let i = 0; i < n * 40; i++) { rear.pos.x = r * Math.sin(i * 0.157); rear.pos.z = r * Math.cos(i * 0.157); skids.update(bike, 1 / 60); } };
  laps(20, 1);
  const black = pieces.size;
  laps(1, 1);
  assert.ok(pieces.size < black + 10, 'black, so it takes no more');
  laps((0.95 * seen.size - pieces.size) * 0.08 / 60 / 0.157 / 40, 60);
  const before = pieces.size;
  assert.ok(before > 0.92 * seen.size && before < 0.98 * seen.size, `${before} pieces`);
  laps(1, 1);
  assert.ok(pieces.size > before + 40, `${pieces.size - before} new pieces`);
});

test('a black place takes no marks from the rest of the lot', () => {
  const lay = (black) => {
    const { bike, skids, pieces, ride } = start(PROFILES.high), rear = bike.wheels.rear, found = {};
    ride({}, 0.2);
    Object.assign(rear, { slip: 1, speed: 0 });
    const line = (x, z) => { rear.grounded = false; skids.update(bike, 1 / 60); rear.grounded = true; for (let i = 0; i < 40; i++) { rear.pos.x = x + i * 0.08; rear.pos.z = z; skids.update(bike, 1 / 60); } };
    for (let k = 0; k < black; k++) line(0, k % 12 * 0.08);
    for (const [x, z] of [[0, 0], ...[12.8, 25.6, 51.2, 64, 102.4, 128].flatMap((far) => [[far, 0], [0, far], [-far, 0], [far, -far]])]) {
      pieces.clear(); line(x, z + 0.48);
      found[`${x} ${z}`] = total([...pieces.values()]);
    }
    return found;
  };
  const clean = lay(0), after = lay(60);
  for (const [place, metres] of Object.entries(clean)) {
    if (place === '0 0') assert.ok(after[place] < metres / 4, `${after[place]} of ${metres} m on the black place`);
    else assert.ok(after[place] > 0.9 * metres, `${place}: ${after[place]} of ${metres} m`);
  }
});

test('a jump, a reset and a crash break the strip', () => {
  const lift = (s) => { for (const w of Object.values(s.bike.wheels)) w.grounded = false; };
  for (const [name, away] of Object.entries({
    jump: (s) => { lift(s); s.bike.wheels.rear.pos.z += 5; s.skids.update(s.bike, 1 / 60); },
    reset: (s) => { s.roll(16, { x: 0, z: -30, yaw: 0 }); },
    crash: (s) => { s.bike.crashed = 'lowside'; for (let i = 0; i < 9; i++) { s.bike.wheels.rear.pos.z += 0.5; s.skids.update(s.bike, 1 / 60); } s.roll(16, { x: 0, z: -30, yaw: 0 }); },
  })) {
    const s = start(); s.roll(16); s.ride({ rearBrake: 1 }, 0.6);
    const before = s.dark().length, far = max(...s.dark().map((d) => d[10]));
    away(s);
    assert.ok(before > 50 && s.dark().length <= before + 1, name);
    s.bike.wheels.rear.grounded = true; s.ride({ rearBrake: 1 }, 0.6);
    assert.ok(s.dark().length > before + 50, `${name}: the marks stay and new ones follow`);
    for (const d of s.pieces.values()) assert.ok(long(d) < 0.4 && min(d[2], d[10]) < far + 60, `${name}: a piece ${long(d)} m long`);
  }
});

test('tyres that come out of a puddle leave wet tracks that get fainter, and dry ones none', () => {
  const dry = start(PROFILES.fast, createWetTracks); dry.roll(12, { x: 0, z: -66, yaw: 0 }); dry.ride({ throttle: 0.2 }, 0.8); dry.skids.draw();
  assert.deepEqual([dry.seen.sent, dry.seen.drawn], [0, 0]);
  const track = (hz) => {
    const s = start(PROFILES.fast, createWetTracks); s.roll(12, { x: 5, z: -58, yaw: 0 }); s.ride({ throttle: 0.2 }, 5, hz); s.skids.draw();
    const rear = [...s.pieces.values()].filter((d) => wide(d) > 0.08).sort((a, b) => a[2] - b[2]);
    assert.ok(s.seen.drawn > 0 && rear.length > 60 && s.bike.wheels.rear.wet === 0);
    for (const d of rear) assert.ok(max(d[3], d[11]) <= 1 && long(d) < 0.3, `${d}`);
    const end = rear.filter((d) => d[2] > -34); // out of the water for good
    end.slice(1).forEach((d, i) => assert.ok(d[2] - end[i][10] < 1e-6 && d[3] <= end[i][3] + 1e-6, `a gap, or wetter again, at ${d[2]}`));
    return [total(end), end.at(-1)[11], s];
  };
  const [slow, faint, s] = track(30), [fast] = track(144);
  assert.ok(slow > 20 && slow < 70 && Math.abs(slow - fast) < 1.5 && faint < 0.2, `${slow} ${fast} m, ${faint} at the end`);
  s.bike.wheels.front.grounded = s.bike.wheels.rear.grounded = false; s.seen.drawn = 0;
  for (let i = 0; i < 300; i++) s.skids.update(s.bike, 0.1);
  s.skids.draw();
  assert.equal(s.seen.drawn, 0, 'dry again');
});

test('a jump, a reset and a crash break the wet track too, also a reset in a picture without time', () => {
  const update = (s, dt = 1 / 60) => { for (const w of Object.values(s.bike.wheels)) w.wet = 0.9; s.skids.update(s.bike, dt); }, roll = (s, n) => { for (let i = 0; i < n; i++) { s.bike.wheels.front.pos.z += 0.2; s.bike.wheels.rear.pos.z += 0.2; update(s); } };
  const fly = (s, n) => { for (const w of Object.values(s.bike.wheels)) w.grounded = false; roll(s, n); for (const w of Object.values(s.bike.wheels)) w.grounded = true; };
  for (const [name, away] of Object.entries({
    jump: (s) => fly(s, 20),
    reset: (s) => { resetBike(s.bike, { x: 0, z: -20, yaw: 0 }); update(s); },
    'reset while paused': (s) => { resetBike(s.bike, { x: 0, z: -20, yaw: 0 }); update(s, 0); update(s); },
    crash: (s) => { s.bike.crashed = 'lowside'; s.bike.ragdoll = { pos: s.bike.pos, quat: s.bike.quat, wet: 0 }; roll(s, 20); s.bike.crashed = null; },
  })) {
    const s = start(PROFILES.fast, createWetTracks);
    update(s); roll(s, 20);
    const before = s.pieces.size;
    away(s);
    assert.ok(before > 10 && s.pieces.size <= before + 2, `${name}: ${s.pieces.size - before} pieces on the way`);
    roll(s, 20);
    assert.ok(s.pieces.size > before + 10, `${name}: the track goes on`);
    for (const d of s.pieces.values()) assert.ok(long(d) < 0.3, `${name}: a piece ${long(d)} m long`);
  }
});

test('no mark hangs in the air beside a log or a kerb', () => {
  const s = start(PROFILES.high);
  s.roll(14, { x: -26, z: -74, yaw: 0 });
  for (let i = 0; i < 300 && s.bike.pos.z < -40 && !s.bike.crashed; i++) s.ride({ rearBrake: 1 }, 1 / 60);
  assert.ok(s.dark().length > 100, `${s.dark().length}`);
  for (const d of s.dark()) { const over = contact((d[0] + d[8]) / 2, (d[1] + d[9]) / 2, (d[2] + d[10]) / 2, {}).d; assert.ok(over < 0.06, `${over} m off at z ${d[2]}`); }
});

test('a locked wheel marks the loop as well, up to its ceiling', () => {
  const s = start(PROFILES.high);
  s.roll(17, { x: -78.35, z: -30, yaw: 0 });
  for (let i = 0; i < 160 && !s.bike.crashed; i++) s.ride(i < 80 ? { throttle: 0.5 } : { rearBrake: 1 }, 1 / 60);
  const high = s.dark().filter((d) => d[1] > 8);
  assert.ok(high.length > 5, `${high.length} dark pieces above 8 m, the highest at ${Math.max(...s.dark().map((d) => d[1]))}`);
});

test('a wreck and its rider leave wet tracks as well once they are out of the water, but not in the air', () => {
  const slide = (wet, y = 0.2) => {
    const s = start(PROFILES.fast, createWetTracks), { bike } = s; bike.crashed = 'lowside'; bike.pos.y = y; bike.wet = wet;
    bike.ragdoll = { pos: bike.pos.clone(), quat: bike.quat.clone(), wet }; bike.ragdoll.pos.x += 2;
    for (let i = 0; i < 60; i++) { bike.pos.z += 0.1; bike.ragdoll.pos.z += 0.1; s.skids.update(bike, 1 / 60); }
    return [...s.pieces.values()];
  };
  const wet = slide(0.9); for (const x of [0, 2]) assert.ok(Math.abs(total(wet.filter((d) => Math.abs(d[0] - x) < 0.1)) - 5.8) < 0.3, `at ${x}`);
  assert.deepEqual([slide(0).length, slide(1).length, slide(0.9, 1.5).length], [0, 0, 0], 'dry, still in the puddle, in the air');
});
