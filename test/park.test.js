import test from 'node:test';
import assert from 'node:assert/strict';
import { FEET, HOLES, LANES, PARK, along, inside, outline, spread } from '../src/park.js';
import { createBike, stepBike } from '../src/physics.js';
import { createStunts, updateStunts } from '../src/stunts.js';
import { FEATURES, LOT, LOW, contact, heightAt, hidden, walls } from '../src/world.js';

const { sin, cos, hypot, abs, min, max, PI } = Math, clamp = (v) => max(-1, min(1, v));
const REST = { steer: 0, weight: 0, sway: 0, throttle: 0, frontBrake: 0, rearBrake: 0, clutch: 0 };
const get = (name) => PARK.find((p) => p.name === name);

/** Rides on from `at` at v m/s; hands(bike): the controls. Returns the bike, the least upward part of what it rode on, and the stunts named. */
function ride(at, v, hands, seconds) {
  const bike = createBike(at), stunts = createStunts(), named = new Set();
  bike.vel.set(sin(at.yaw) * v, 0, cos(at.yaw) * v); bike.speed = bike.sim.wheelSpeed = v; bike.gear = v > 17 ? 3 : 2;
  let low = 1;
  for (let t = 0; t < seconds && !bike.crashed; t += 1 / 60) {
    stepBike(bike, { ...REST, ...hands(bike) }, 1 / 60);
    const said = updateStunts(stunts, bike, bike.events, 1 / 60);
    if (said) named.add(`${said.name} ${said.kind}`);
    bike.events.length = 0;
    if (bike.wheels.rear.on) low = min(low, bike.wheels.rear.n.y);
  }
  return { bike, low, named: [...named] };
}
/** Hands that keep to the lane of a piece that drifts sideways. */
const steady = (p, throttle) => (bike) => {
  if (!bike.grounded) return { throttle };
  const { pos, vel, R, wheels: { rear } } = bike, on = (v) => v.x * p.cos - v.z * p.sin, u = (pos.x - p.x) * p.sin + (pos.z - p.z) * p.cos, away = (q, s) => { const c = along(q, s); return hypot(c.u + 0.65 * c.nu - u, c.y + 0.65 * c.ny - pos.y); };
  let s = 0, best = Infinity;
  for (const q of p.prims) for (let k = 0; k <= 60; k++) { const far = away(q, q.l * k / 60); if (far < best) { best = far; s = q.s0 + q.l * k / 60; } }
  const aside = (on(pos) - on(p) - p.slope * s) / hypot(1, p.slope), want = rear.on ? p.slope / hypot(1, p.slope) - max(-0.25, min(0.25, 0.15 * aside)) : p.slope;
  return { throttle, steer: clamp((want - on(vel) / vel.length()) * (on(R) > 0 ? 2 : -2)) };
};

test('every face of the park is felt where its profile says', () => {
  for (const p of PARK) for (const part of p.prims) for (let i = 1; i < 12; i++) for (const v of [-0.4, 0, 0.3]) {
    const s = part.l * i / 12, { u, y, nu, ny } = along(part, s), w = v * p.width + p.slope * (part.s0 + s), a = p.yaw + v * p.width / (p.r || 1), r = p.r + p.out * u;
    const [x, z, nx, nz] = p.out ? [p.x + r * sin(a), p.z + r * cos(a), p.out * nu * sin(a), p.out * nu * cos(a)] : [p.x + p.sin * u + p.cos * w, p.z + p.cos * u - p.sin * w, nu * p.sin, nu * p.cos];
    if (p.thin && y < 0.6 && p.name !== 'board') continue; // the ground is as near as the shell there
    const c = contact(x + 0.3 * nx, y + 0.3 * ny, z + 0.3 * nz, {});
    assert.ok(abs(c.d - 0.3) < 1e-6 && hypot(c.x - nx, c.y - ny, c.z - nz) < 1e-6 && c.on.name === p.name, `${p.name} at ${s} m: ${c.d}`);
    walls(x + 0.3 * nx, y + 0.3 * ny, z + 0.3 * nz, 0.29, () => assert.fail(`${p.name}: a wall where one rides, at ${s} m`));
  }
});

test('the backs, the sides and the rock of the park are solid', () => {
  const hits = (x, y, z, r = 0.3) => { const all = []; walls(x, y, z, r, (nx, ny, nz, depth) => all.push([nx, ny, nz, depth])); return all; };
  for (const p of PARK.filter((p) => p.thin)) for (const part of p.prims) for (let i = 1; i < 12; i++) {
    const s = part.l * i / 12, { u, y, nu, ny } = along(part, s), w = p.slope * (part.s0 + s), n = [nu * p.sin, ny, nu * p.cos], b = p.thin + 0.1; // 10 cm behind the shell
    if (y < 1) continue;
    const found = hits(p.x + p.sin * u + p.cos * w - b * n[0], y - b * n[1], p.z + p.cos * u - p.sin * w - b * n[2]);
    assert.ok(found.some((h) => abs(h[3] - 0.2) < 0.02 && h[0] * n[0] + h[1] * n[1] + h[2] * n[2] < -0.99), `${p.name} at ${s} m: ${JSON.stringify(found)}`);
  }
  for (const p of PARK.filter((p) => p.name === 'bank')) {
    const r = p.r + p.out * (p.u1 + 0.1), [x, z] = p.out ? [p.x, p.z + r] : [p.x + p.sin * (p.u1 + 0.1), p.z + p.cos * (p.u1 + 0.1)];
    assert.deepEqual([hits(x, 2, z).map((h) => h.map((v) => +v.toFixed(3) + 0)), hits(x, 5, z).length], [[[+p.sin.toFixed(3) + 0, 0, +p.cos.toFixed(3) + 0, 0.2]], 0]);
  }
  const high = get('wall'), at = (u) => [high.x + high.sin * u, high.z + high.cos * u], [bx, bz] = at(high.u1 + 0.1), [ix, iz] = at(high.u1 - 0.2);
  assert.deepEqual([4, high.y1 - 0.2, high.y1 + 0.1].map((y) => hits(bx, y, bz).map((h) => h.map((v) => +v.toFixed(3) + 0))), [[[high.sin, 0, high.cos, 0.2]], [[high.sin, 0, high.cos, 0.2]], []]);
  assert.ok(hidden(ix, 10, iz) && hidden(ix, high.y1 - 1, iz) && !hidden(ix, high.y1 + 0.2, iz), 'the camera does not look through the high wall');
  assert.ok(hidden(-77, 2, 68 + 9.5 + 5.6) && !hidden(-77, 5, 68 + 9.5 + 5.6), 'the camera does not look through the bank');
  for (const [x, z, halfX, halfZ, high] of FEET) for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const found = hits(x + sx * (halfX + 0.2), high - 0.1, z + sz * (halfZ + 0.2));
    assert.ok(found.some((h) => h[0] * sx + h[2] * sz > 0.99 && abs(h[3] - 0.1) < 1e-9), `the concrete at ${x}, ${z}: ${JSON.stringify(found)}`);
  }
  const { x0, z0, z1 } = HOLES.find((h) => h.cliff), z = (z0 + z1) / 2, [[nx, ny, nz, depth]] = hits(x0 + 0.1, -20, z);
  assert.ok(nx === 1 && ny === 0 && nz === 0 && abs(depth - 0.2) < 1e-9 && !hits(x0 + 0.1, 0.5, z).length);
  assert.ok(!hits(77, -2, 50).length && !hits(60, -2, 50).length, 'nothing in the bowl or behind it');
});

test('all of the park lies on the lot, clear of the start, and its holes are closed rings', () => {
  for (const p of PARK) spread(p, (x, z) => assert.ok(max(abs(x), abs(z)) <= LOT - 2 && hypot(x, z + 66) > 20, `${p.name} at ${x}, ${z}`));
  for (const h of HOLES) for (const [x, z] of outline(h)) assert.ok(abs(inside(h, x, z).d) < 1e-6);
  for (const { x, z, yaw } of LANES) for (let k = 1; k < 14; k++) assert.equal(heightAt(x - k * sin(yaw), z - k * cos(yaw)), 0); // nothing stands in the way in
  assert.ok(heightAt(77, 50) < -3 && heightAt(12, -90) === -40 && heightAt(12, -99.7) === 0);
});

test('the loop: round with speed, down again without', () => {
  const p = get('loop'), yaw = Math.atan(p.slope), at = { x: p.x - 14 * sin(yaw), z: p.z - 14 * cos(yaw), yaw };
  const { bike, low, named } = ride(at, 15, steady(p, 0.5), 4.5);
  assert.ok(bike.crashed === null && low < -0.99 && bike.pos.z > p.z + 11 && bike.pos.y < 1, `${bike.crashed}, ${low}, at ${bike.pos.toArray()}`);
  assert.ok(named.includes('LOOP done') && named.includes('UPSIDE DOWN active'), named.join());
  assert.ok(ride(at, 9, steady(p, 0), 6).low > -0.5, 'round the loop without speed or gas');
});

test('the high wall: up without gas and back down on both wheels, up to 80 km/h, the faster the higher, and with the gas held as well; the body thrown back with it throws the bike off', () => {
  const p = get('wall'), up = (v, gas, weight = 0) => { let top = 0; const { bike, named } = ride({ x: p.x - 14 * p.sin, z: p.z - 14 * p.cos, yaw: p.yaw }, v, (b) => { top = max(top, b.pos.y); return { throttle: gas, weight: b.pos.y > 2 ? weight : 0 }; }, gas ? 12 : 7); return { bike, top, named, u: (bike.pos.x - p.x) * p.sin + (bike.pos.z - p.z) * p.cos }; };
  const tops = [9, 11, 13, 15, 17, 19.4, 22].map((v) => { const { bike, top, u } = up(v, 0); assert.ok(!bike.crashed && u < 0, `${v} m/s: ${bike.crashed} at ${u}`); return top; });
  assert.ok(tops.every((top, i) => !i || top > tops[i - 1] + 0.5) && tops.at(-1) > 16, tops.join());
  assert.ok(up(15, 0).named.some((n) => n.startsWith('WALL RIDE')) && [9, 12, 15, 20].every((v) => !up(v, 0.5).bike.crashed && up(v, 0.5, -1).bike.crashed));
});

test('the high wall: carved with the stick, the bike goes on turning in the air and comes down nose first, if the body goes with it', () => {
  const p = get('wall'), turn = (side, slant, v, steer, sway, from = 1) => {
    const yaw = p.yaw + side * slant, across = -15 * side;
    const { bike, named } = ride({ x: p.x + across * p.cos - 14 * sin(yaw), z: p.z - across * p.sin - 14 * cos(yaw), yaw }, v, (b) => { const wall = b.pos.y > from && (b.pos.x - p.x) * p.sin + (b.pos.z - p.z) * p.cos > 0; return { throttle: b.pos.y < 1.5 ? 0.4 : 0, steer: wall && b.grounded ? -steer * side : 0, sway: wall ? -sway * side : 0 }; }, 5);
    return { crashed: bike.crashed, half: named.includes('WALL 180 done'), out: bike.F.x * p.sin + bike.F.z * p.cos };
  };
  let named = 0;
  for (const side of [1, -1]) {
    for (const slant of [0, 0.1, 0.2, 0.3]) for (const v of [11.1, 12.2, 13.3, 14.4]) { const r = turn(side, slant, v, 0.9, 0.9); assert.ok(!r.crashed && r.out < 0, `${slant} rad at ${v} m/s: ${JSON.stringify(r)}`); named += r.half; }
  }
  assert.ok(named > 14, `only ${named} of 32 counted as a WALL 180`);
});

test('the high wall forgives a late hand: gas held too long, the stick alone or the body late; the body thrown all the way back it does not', () => {
  const p = get('wall'), carve = (side, slant, v, gas, until, steer, sway, late, weight = 0) => {
    const yaw = p.yaw + side * slant; let t = 0, top = 0;
    return ride({ x: p.x - 9 * sin(yaw), z: p.z - 9 * cos(yaw), yaw }, v, (b) => {
      top = max(top, b.pos.y); const wall = b.pos.y > 3 || (top > 4 && b.pos.y > 2); if (wall) t += 1 / 60;
      return { throttle: top < until ? gas : 0, steer: wall ? -steer * side : 0, sway: wall && t > late ? -sway * side : 0, weight: wall ? weight : 0 };
    }, 7).bike.crashed;
  };
  // m/s, rad off straight, the gas and up to which height, the stick, the body and how many seconds later: four rides that all ended in a fall once
  for (const [v, slant, ...hands] of [[12.2, 0.06, 0.6, 7, 1, 0, 0], [11, 0.3, 0.6, 6, 1, 1, 0.3], [14.7, 0.3, 0.5, 7, 1, 1, 0.9], [11, 0.2, 0.5, 6, 1, 0.4, 0.5]])
    for (const side of [1, -1]) for (const dv of [-1, 0, 1]) for (const ds of [-0.05, 0.05]) { const fell = carve(side, slant + ds, v + dv, ...hands); assert.ok(!fell, `${fell}: ${[side, slant + ds, v + dv, ...hands]}`); }
  for (const side of [1, -1]) for (const v of [9, 12, 15, 20]) assert.ok(carve(side, 0.15, v, 0.5, 7, 0.9, 0.9, 0, -1), `${v} m/s`);
});

test('the high wall leans back by 6 degrees all the way up, and is higher than the bike can climb, flat out and however the gas is held', () => {
  const p = get('wall'), front = [6, 35, p.y1 - 0.1].map((y) => { const c = contact(p.x + p.sin * 5.5, y, p.z + p.cos * 5.5, {}); return [c.d, c.x, c.y, c.z].map((v) => +v.toFixed(6) + 0); });
  for (const [, x, y, z] of front) assert.ok(abs(y - Math.cos(84 * Math.PI / 180)) < 1e-4 && -x * p.sin - z * p.cos > 0.99, front.join(' | '));
  for (const v of [22, 30, 36]) for (const back of [0, 1, 3]) for (const until of [6, 15, 100]) { // the longest run-up on the lot ends at 34 m/s
    let top = 0;
    ride({ x: p.x - 14 * p.sin, z: p.z - 14 * p.cos, yaw: p.yaw }, v, (b) => {
      const { n } = b.wheels.rear.on ? b.wheels.rear : b.wheels.front; top = max(top, b.pos.y);
      return { throttle: b.pos.y < until ? max(0, 1 - back * max(0, b.F.dot(n))) : 0 }; // back: how soon the hands shut the gas when the front comes off the wall
    }, 7);
    assert.ok(top > 15 && top < p.y1 - 5, `${v} m/s: ${top} m up a wall of ${p.y1} m`);
  }
});

test('the slope: both wheels stay down over its top, and a stoppie holds longer there than on the flat, with the same hands', () => {
  const p = FEATURES.find((f) => f.type === 'slope'), { u0, u1 } = p.prims.at(-1), on = (b) => (b.pos.x - p.x) * p.sin + (b.pos.z - p.z) * p.cos;
  const hold = (v, flat) => {
    let held = 0, air = 0, over = false;
    const { bike } = ride({ x: p.x - 14 * p.sin, z: flat ? -122 : p.z, yaw: p.yaw }, v, (b) => {
      if (!b.grounded) air++;
      if (b.stoppie && !over) held += 1 / 60; else if (held) over = true; // the first one counts
      if (over || on(b) < u0 + 1) return { throttle: over ? 0 : max(0, clamp(0.12 + 0.3 * (v - b.speed))) };
      const e = b.pitch + 0.55;
      return { sway: clamp(-2.4 * b.lean - 1.3 * b.rates.lean), weight: b.stoppie ? clamp(1.2 * e + 0.3 * b.rates.pitch) : 1, frontBrake: max(0, clamp(0.6 + 1.2 * e + 0.45 * b.rates.pitch)) };
    }, 60 / v + 4);
    assert.ok(!bike.crashed, `${v} m/s, ${flat ? 'flat' : 'slope'}: ${bike.crashed}`);
    return { held, air };
  };
  for (const v of [8, 9, 10, 11, 12]) {
    const slope = hold(v), flat = hold(v, true);
    assert.ok(slope.air < 8 && slope.held > 1.4 * flat.held && flat.held > 0.7, `${v} m/s: ${slope.held} s against ${flat.held} s, ${slope.air} pictures in the air`);
  }
  assert.ok(u1 - u0 === 30 && heightAt(p.x + p.sin * u0, p.z + p.cos * u0) === 4);
});

test('the pipe can be ridden up and round', () => {
  const { bike, low, named } = ride({ x: 80 + 3 * sin(0.4), z: -68 + 3 * cos(0.4), yaw: PI + 0.4 }, 17, () => ({ throttle: 0.4 }), 1.6);
  assert.ok(bike.crashed === null && low < 0.3 && named.some((n) => n.startsWith('FULL PIPE')), `${bike.crashed}, ${low}, ${named}`);
});

test('the edges of the pipe are no wall for who comes in on its lane', () => {
  const lane = LANES.find((l) => l.text === 'PIPE'), aside = lane.width / 2 - 0.05;
  for (const off of [-aside, aside]) for (const v of [4, 8, 14]) { const { bike } = ride({ x: 80 + off, z: -68, yaw: PI }, v, () => ({ throttle: 0.1 }), 14 / v); assert.ok(bike.crashed === null && bike.pos.z < -72, `${off} m aside, ${v} m/s: ${bike.crashed} at ${bike.pos.z}`); }
});

test('who touches the loop with the bars from outside at walking pace stops, and does not go over them', () => {
  const p = get('loop'), yaw = 2.59, bike = ride({ x: p.x - 1.59 - 1.5 * sin(yaw), z: p.z + 5.96 - 1.5 * cos(yaw), yaw }, 2.8, () => ({ throttle: 0.06 }), 5).bike;
  assert.ok(bike.crashed === null && hypot(bike.pos.x - p.x, bike.pos.z - p.z) < 9, `${bike.crashed} at ${bike.pos.toArray()}`);
});

test('over the void: with speed across, without down', () => {
  const lane = { x: 60, z: -88, yaw: -PI / 2 }, over = ride(lane, 19, () => ({ throttle: 0.4 }), 6);
  assert.ok(over.bike.crashed === null && over.bike.pos.x < -10 && over.named.includes('VOID JUMP done'), `${over.bike.crashed} at ${over.bike.pos.toArray()}, ${over.named}`);
  const under = ride({ ...lane, x: 40, z: -91.5 }, 9, () => ({}), 6);
  assert.ok(under.bike.crashed === 'into the void' && under.bike.pos.y < -5);
  assert.equal(ride({ ...lane, z: -99.7 }, 12, () => ({}), 5).bike.crashed, null); // the plank between the two pits
});

test('the skate pool: one smooth wall all round, deep in the round end and shallow in the other', () => {
  const pool = HOLES.find((h) => h.name === 'pool');
  assert.ok(abs(heightAt(-137, 54) + 5) < 1e-9 && abs(heightAt(-117, 54) + 2.4) < 1e-9);
  for (let x = pool.x0; x < pool.x1; x += 0.7) for (let z = pool.z0; z < pool.z1; z += 0.7) {
    const { d } = inside(pool, x, z);
    if (d < 0.02) continue;
    const y = heightAt(x, z), n = { ...contact(x, y, z, {}) }, c = contact(x + 0.05 * n.x, y + 0.05 * n.y, z + 0.05 * n.z, {});
    assert.ok(y < 0 && abs(n.d) < 1e-9 && abs(hypot(hypot(n.x, n.y), n.z) - 1) < 1e-9, `${x}, ${z}: ${n.d}`);
    if (d > 0.1) assert.ok(abs(c.d - 0.05) < 2e-3 && c.on.name === 'pool', `${x}, ${z}: ${c.d}`);
  }
  for (const [x, z, ox, oz] of outline(pool)) { // no step at the edge, and upright enough there to throw a bike up
    const at = (out) => contact(x + ox * out, 0.3, z + oz * out, {}).d;
    assert.ok(abs(at(1e-6) - 0.3) < 1e-5 && abs(at(-1e-6) - 0.3) < 1e-5 && contact(x - ox * 0.01, -0.02, z - oz * 0.01, {}).y < 0.65, `${x}, ${z}`);
  }
});

test('one rides into the pool, up its far wall and back; over the deep edge with the weight forward is over the bars', () => {
  const { bike, low, named } = ride({ x: -104, z: 54, yaw: -PI / 2 }, 12, () => ({ throttle: 0.15 }), 5);
  assert.equal(bike.crashed, null);
  assert.ok(low < 0.4 && named.some((n) => n.startsWith('POOL')), `${low} ${named}`);
  const drop = (weight, gas) => ride({ x: -157, z: 54, yaw: PI / 2 }, 5, (b) => ({ throttle: b.pos.x > -152.5 ? gas : max(0, 0.12 + (5 - b.speed) * 0.2), weight }), 5).bike.crashed;
  assert.deepEqual([drop(0, 0.4), drop(0, 0), drop(1, 0)], [null, 'over the bars', 'over the bars']);
});

test('over the edge of the pool at a slant, in and out, the bike goes on as it was: the edge does not roll it round', () => {
  for (const v of [5, 8, 11]) for (const slant of [0.5, 0.8]) {
    const yaw = -PI / 2 + slant;
    assert.equal(ride({ x: -124 - 4 * sin(yaw), z: 46.5 - 4 * cos(yaw), yaw }, v, () => ({ throttle: 0.2 }), 4 / v + 1).bike.crashed, null, `into it at ${v} m/s, slanted ${slant}`);
    let most = 0, up = null; // rad/s
    ride({ x: -122, y: heightAt(-122, 54), z: 54, yaw: slant }, v + 3, ({ U }) => { if (up) most = max(most, hypot(hypot(U.x - up.x, U.y - up.y), U.z - up.z) * 60); up = { x: U.x, y: U.y, z: U.z }; return { throttle: 0.2 }; }, 1.6);
    assert.ok(most < 4.5, `out of it at ${v + 3} m/s, slanted ${slant}: turned at ${most} rad/s`);
  }
});

test('off the void ramps a little askew the bike flies as straight as it rode: the lip does not roll it', () => {
  for (const z of [-88, -95]) for (const v of [14, 20]) for (const askew of [-0.1, 0.05, 0.1]) {
    const yaw = -PI / 2 + askew;
    let lean = 0;
    ride({ x: 34, z: z - 17.5 * Math.tan(askew), yaw }, v, (b) => { if (!b.grounded) lean = max(lean, Math.abs(b.lean)); return { throttle: 0.4 }; }, 28 / v);
    assert.ok(lean > 0 && lean < 0.12, `ramp at ${z}, ${v} m/s, askew ${askew}: leant ${lean}`);
  }
});

test('a bike climbs what is lower than half its wheel, at any speed and slanted, and hard braking stops it there', () => {
  assert.ok(LOW.every((b) => b.h < 0.31) && LOW.length > 5);
  for (const b of LOW) for (const v of [2, 5, 10, 18]) for (const turn of [0, 0.6]) {
    const far = 1.6 + v * 0.1, { bike } = ride({ x: b.x - far * sin(turn), z: b.z - far * cos(turn), yaw: turn }, v, () => ({ throttle: 0.2 }), far / v + 0.6 + 1.5 / v);
    assert.ok(!bike.crashed && bike.wheels.rear.pos.z > b.z + b.halfU, `${b.kind} ${b.h} m high at ${v} m/s, turned by ${turn}: ${bike.crashed ?? bike.pos.z}`);
  }
  const log = LOW.find((b) => b.h === 0.3), { bike } = ride({ x: log.x, z: log.z - 1.8, yaw: 0 }, 4, () => ({ frontBrake: 0.5, rearBrake: 0.5 }), 2);
  assert.ok(!bike.crashed && bike.pos.z < log.z);
});

test('the big air: 15 m/s carry over the gap, 11 do not', () => {
  const kicker = FEATURES.findLast((f) => f.type === 'kicker'), jump = (v) => ride({ x: kicker.x - 12, z: kicker.z, yaw: PI / 2 }, v, () => ({ throttle: 0.2 }), 5).bike;
  assert.equal(jump(15).crashed, null);
  assert.ok(jump(15).pos.x > 69 && jump(11).crashed, `${jump(15).pos.x}`);
});

test('a wreck pressed into the face of the banked wall or the high one is not pushed out at its back', () => {
  for (const p of PARK.filter((p) => p.name === 'bank' || p.name === 'wall')) for (const share of [0.4, 0.6]) {
    const { u, y, nu, ny } = along(p.prims[0], p.prims[0].l * share), deep = 0.5, at = u - deep * nu, r = p.r + p.out * at;
    const [x, z] = p.out ? [p.x, p.z + r] : [p.x + p.sin * at, p.z + p.cos * at], all = [];
    walls(x, y - deep * ny, z, 0.3, (...hit) => all.push(hit));
    assert.deepEqual(all, [], `${share} of the way up, at ${x}, ${z}`);
  }
});

test('past the lip of the bank and the board the push has the right length and points away from the lip', () => {
  for (const name of ['bank', 'board']) {
    const p = get(name), a = p.prims.at(-1).a1;
    let felt = 0;
    for (const gap of [0.2, 0.31, 0.45]) for (let turn = 0; turn < 1.45; turn += 0.05) { // from square off the face to nearly straight on
      const nu = -sin(a) * cos(turn) + cos(a) * sin(turn), ny = cos(a) * cos(turn) + sin(a) * sin(turn), u = p.u1 + nu * gap, r = p.r + p.out * u;
      const c = p.out ? contact(p.x + r * sin(p.yaw), p.y1 + ny * gap, p.z + r * cos(p.yaw), {}) : contact(p.x + p.sin * u, p.y1 + ny * gap, p.z + p.cos * u, {});
      if (c.on !== p) continue;
      felt++;
      assert.ok(abs(hypot(c.x, c.y, c.z) - 1) < 1e-6 && abs(c.d - gap) < 1e-3, `${name}, ${gap} m off the lip: ${c.d} m, normal ${hypot(c.x, c.y, c.z)} long`);
    }
    assert.ok(felt > 20, `${name}: ${felt}`);
  }
});
