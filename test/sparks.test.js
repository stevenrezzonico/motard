// The sparks on a WebGL that only writes down what it is told.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OPEN } from '../src/blur.js';
import { Vector3 } from '../src/math.js';
import { PARK, along } from '../src/park.js';
import { TAIL, createBike } from '../src/physics.js';
import { PROFILES } from '../src/quality.js';
import { createSparks } from '../src/sparks.js';
import { contact } from '../src/world.js';

function start(quality = PROFILES.high) {
  const calls = [], answers = { getProgramParameter: true, getActiveUniform: { name: 'uSpot' } };
  const gl = new Proxy({}, { get: (_, name) => (/^[A-Z]/.test(name) ? name : (...args) => { calls.push([name, ...args.map((a) => (a instanceof Float32Array ? a.slice() : a))]); return answers[name] ?? {}; }) });
  const sparks = createSparks(gl, quality), codes = calls.filter(([n]) => n === 'shaderSource').map((c) => c[2]), room = calls.find(([n]) => n === 'bufferData')[2] / 36;
  const bike = createBike({ x: 0, z: 0, yaw: 0 });
  /** Rides on for some seconds, the tail on the ground or not; returns the calls of the last picture. */
  const ride = (seconds, speed, hz = 60, scrape = true) => {
    bike.scrape = scrape; bike.vel.set(0, 0, speed);
    bike.pos.y = 0.45; bike.F.set(0, 0.9, 0.436); bike.U.set(0, 0.436, -0.9);
    for (let i = Math.round(seconds * hz); i--;) { bike.pos.z += speed / hz; sparks.update(bike, 1 / hz); }
    calls.length = 0;
    sparks.draw(); sparks.late();
    return [...calls];
  };
  return { ride, codes, bike, room, sparks, calls };
}
/** What was sent to the shader: [x, y, z, heat, vx, vy, vz, seconds seen, thickness] of every spark. */
const sent = (calls) => { const c = calls.find(([n]) => n === 'bufferSubData'); return c ? Array.from({ length: c[5] / 9 }, (_, i) => [...c[3].slice(i * 9, i * 9 + 9)]) : []; };
const mean = (list, of) => list.reduce((sum, s) => sum + of(s), 0) / list.length;

test('without sparks nothing is asked of the graphics card, and 0.9 s after the scrape the last one is out', () => {
  const { ride } = start();
  assert.deepEqual(ride(1, 8, 60, false), []);
  assert.ok(ride(1, 8).length > 5);
  assert.deepEqual(ride(0.9, 8, 60, false), []);
});

test('as many sparks, as far behind the tail and as hot, at 30, 60 and 144 pictures a second', () => {
  const [a, b, c] = [30, 60, 144].map((hz) => {
    const { ride, bike } = start(), lists = Array.from({ length: 12 }, () => { const tail = () => bike.pos.z - 0.9 * TAIL.y + 0.436 * TAIL.z; return sent(ride(0.5, 8, hz)).map((s) => [tail() - s[2], s[3], s[1]]); }).slice(2);
    return [mean(lists, (l) => l.length), ...[0, 1, 2].map((i) => mean(lists, (l) => mean(l, (s) => s[i])))];
  });
  assert.ok(b[0] > 200 && b[0] < 1200, `${b[0]} sparks`);
  for (const other of [a, c]) other.forEach((v, i) => assert.ok(Math.abs(v / b[i] - 1) < 0.15, `${other} against ${b}`));
});

test('at walking pace there are few; none lies under the ground, and none is seen for longer than it lives or the shutter is open', () => {
  const { ride } = start(), slow = sent(ride(1, 1.4)), fast = sent(ride(1, 9));
  assert.ok(slow.length > 2 && slow.length < 40, `${slow.length}`);
  assert.ok(fast.length > 10 * slow.length);
  for (const s of [...slow, ...fast]) assert.ok(s[1] > 0 && s[1] < 1.5 && s[3] >= 0 && s[3] <= 1 && s[7] >= 0 && s[7] <= Math.fround(OPEN), `${s}`);
});

test('on the walls and over the pits of the stunt park they fly from where the tail drags, and none behind the surface', () => {
  const [loop, pipe, bank] = ['loop', 'pipe', 'bank'].map((name) => PARK.filter((p) => p.name === name).at(-1)), board = PARK.find((p) => p.name === 'board' && p.x === 24);
  for (const [p, part, s] of [[loop, 1, 4], [loop, 1, 10], [pipe, 0, 4], [bank, 0, 3], [board, 1, 0.5]]) {
    const { bike, sparks, calls } = start(), tip = new Vector3();
    for (let i = 0; i < 20; i++) {
      const { u, y, nu, ny } = along(p.prims[part], s + i * 0.1), aside = p.slope * (p.prims[part].s0 + s + i * 0.1), n = new Vector3(nu * p.sin, ny, nu * p.cos), way = new Vector3(ny * p.sin, -nu, ny * p.cos);
      tip.set(p.x + p.sin * u + p.cos * aside, y, p.z + p.cos * u - p.sin * aside);
      bike.F.copy(way).multiplyScalar(0.436).addScaledVector(n, 0.9); bike.U.copy(n).multiplyScalar(0.436).addScaledVector(way, -0.9);
      bike.pos.copy(tip).addScaledVector(bike.U, -TAIL.y).addScaledVector(bike.F, -TAIL.z);
      bike.vel.copy(way).multiplyScalar(6); bike.scrape = true;
      sparks.update(bike, 1 / 60);
    }
    calls.length = 0; sparks.draw(); sparks.late();
    const [, , ...spot] = calls.find(([name]) => name === 'uniform4f'), list = sent(calls), far = ([x, y, z]) => Math.hypot(x - tip.x, y - tip.y, z - tip.z);
    assert.ok(far(spot) < 0.05 && list.length > 100 && Math.min(...list.map(far)) < 0.1 && Math.max(...list.map(far)) < 4, `${p.name} at ${s} m: light ${far(spot)} m away, ${list.length} sparks`);
    for (const [x, y, z] of list) assert.ok(contact(x, y, z, {}).d > 0, `${p.name} at ${s} m: a spark at ${[x, y, z]}`);
  }
});

test('a wheel in water throws drops, the faster the more, none of them burning; they fall back in', () => {
  const drops = (speed, deep) => {
    const { bike, sparks, calls, ride } = start();
    ride(1 / 60, speed, 60, false); bike.pos.y = 0.65; bike.F.set(0, 0, 1); bike.U.set(0, 1, 0);
    for (const [name, z] of [['front', 0.74], ['rear', -0.74]]) { const w = bike.wheels[name]; w.pos.set(0, 0.31, z); w.n.set(0, 1, 0); w.t.set(0, 0, 1); w.speed = speed; w.deep = deep; }
    const show = () => { sparks.update(bike, 1 / 60); calls.length = 0; sparks.draw(); sparks.late(); return sent(calls); };
    let list; for (let i = 0; i < 30; i++) list = show();
    for (const w of Object.values(bike.wheels)) w.deep = 0;
    for (let i = 0; i < 60; i++) show();
    assert.deepEqual(show(), []);
    return list;
  };
  const slow = drops(5, 1), fast = drops(16, 1);
  assert.ok(slow.length > 10 && fast.length > 3 * slow.length && fast.length < 900, `${slow.length} ${fast.length}`);
  for (const s of fast) assert.ok(s[8] < 0 && s[1] >= 0, `${s}`);
  assert.equal(drops(16, 0).length, 0);
});

test('in photo a tyre that spins tears clods out of the earth, and grass where that grows; on asphalt and in the other profiles there are none', () => {
  const thrown = (quality, soil, turf) => {
    const { bike, sparks, calls } = start(quality), { rear } = bike.wheels;
    Object.assign(rear, { soil, turf, N: 8, speed: 10 });
    for (let i = 0; i < 30; i++) sparks.update(bike, 1 / 60);
    calls.length = 0;
    sparks.draw(); sparks.late();
    return sent(calls);
  };
  const clods = thrown(PROFILES.ultra, 1, 0), turf = thrown(PROFILES.ultra, 0, 1);
  assert.ok(clods.length > 100 && clods.every((s) => s[8] < -1 && s[8] > -1.02), `${clods.length}`);
  assert.ok(turf.some((s) => s[8] < -2) && turf.every((s) => s[8] < -1));
  for (const none of [thrown(PROFILES.ultra, 0, 0), thrown(PROFILES.high, 1, 0)]) assert.equal(none.length, 0);
});

test('what falls into a puddle throws drops, the harder the more; sliding through it ploughs them up, and on dry ground there are none', () => {
  const [x, z] = [121, 95.5]; // in deep water
  const fall = (deep, plunge, speed, who = 'ragdoll') => {
    const { bike, sparks, calls } = start(); bike.pos.set(x, 0.3, z);
    Object.assign(bike, { crashed: 'lowside', ragdoll: { pos: new Vector3(x, 0.2, z), quat: bike.quat.clone(), vel: new Vector3(0, 0, speed), deep: 0, plunge: 0 } }); bike.vel.set(0, 0, speed);
    sparks.update(bike, 1 / 60);
    const body = who === 'ragdoll' ? bike.ragdoll : bike; body.deep = deep; body.plunge = plunge;
    for (let i = 0; i < 6; i++) sparks.update(bike, 1 / 60);
    calls.length = 0; sparks.draw(); sparks.late(); return sent(calls);
  };
  for (const who of ['ragdoll', 'wreck']) {
    const [soft, hard, slid] = [fall(1, 2, 0, who), fall(1, 8, 0, who), fall(1, 0, 7, who)];
    assert.ok(soft.length > 15 && hard.length > 2.5 * soft.length && slid.length > 40, `${who}: ${soft.length} ${hard.length} ${slid.length}`);
    for (const s of [...hard, ...slid]) assert.ok(s[8] < 0 && s[1] >= 0 && Math.hypot(s[0] - x, s[2] - z) < 3, `${s}`);
  }
  assert.ok(fall(0, 8, 0).length > 40, 'also when it has bounced off again by the next picture');
  assert.equal(fall(0, 0, 7).length + fall(1, 0, 0).length, 0);
});

test('there is room for all of them at full speed: none goes out before its time', () => {
  const { ride, room } = start();
  for (let i = 0; i < 180; i++) { const { length } = sent(ride(1 / 60, 15)); assert.ok(length < room, `${length} of ${room}`); }
});

test('linear light into the float picture, finished colours without one; the streaks come after the motion blur where there is one', () => {
  for (const quality of Object.values(PROFILES)) {
    const { codes, ride } = start(quality);
    assert.equal(codes.filter((c) => c.includes('grade(')).length, quality.hdr ? 0 : 2);
    assert.equal(codes.filter((c) => c.includes('uBlurred')).length, quality.blur ? 2 : 0);
    for (const c of codes) assert.ok(c.startsWith('#version 300 es\n'));
    assert.equal(ride(0.5, 8).filter(([n]) => n.startsWith('drawArrays')).length, 2);
  }
});
