// The supermoto circuit: a map of the game's own, chosen by its name, that a careful and a quick rider get round.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.motardMap = 'circuit';
const { N } = await import('../src/noise.js'), { FAR } = await import('../src/terrain.js'), { LOT, TRACKS, kerbs } = await import('../src/world.js'), { default: ground } = await import('../src/detail/cover.js');
const { lawn } = await import('../src/ground-look.js'), { PROFILES } = await import('../src/quality.js');
const { CHOSEN, MAP, TROUBLE, readMap, source } = await import('../src/map.js'), { createRider, line, long } = await import('./lap.js'), { createBike, stepBike } = await import('../src/physics.js'), { cover, land, rise } = await import('../src/terrain.js'), { createLaps } = await import('../src/laps.js');

test('its name is enough to play it, and its file is a map as well', () => {
  assert.deepEqual([CHOSEN, TROUBLE], ['circuit', null]);
  assert.deepEqual(readMap(source()).objects.length, MAP.objects.length);
});

test('one lap of asphalt and dirt with hills, corners of all kinds and jumps', () => {
  const dirt = line.filter((p) => p.dirt).length / line.length, high = line.filter((p) => !p.dirt).map((p) => rise(p.x, p.z)), steep = line.map((p) => { rise(p.x, p.z); return p.dirt ? 0 : Math.abs(land.x * p.tx + land.z * p.tz); });
  assert.ok(long > 1400 && long < 1800, `${long} m`); assert.ok(dirt > 0.2 && dirt < 0.35, `${dirt} of it is dirt`);
  assert.ok(Math.max(...high) > 3 && Math.max(...steep) > 0.08, `the asphalt climbs to ${Math.max(...high)} m, by ${Math.max(...steep)}`);
  for (const p of line) { let near = 99; for (const q of line) { const way = Math.abs(p.s - q.s); if (Math.min(way, long - way) > 40) near = Math.min(near, Math.hypot(p.x - q.x, p.z - q.z)); } assert.ok(near > 15, `two parts of it are ${near} m apart at ${p.x}, ${p.z}`); }
});

test('it can be ridden sideways: the rear brake steps the bike out into corner after corner, without a fall and on the track', () => {
  const rider = createRider({ pace: 0.75 }), bike = createBike({ x: line[0].x, z: line[0].z, yaw: Math.atan2(line[0].tx, line[0].tz) }), seen = [];
  let corners = 0, sideways = false, grass = 0;
  for (let i = 0; i < 100 * 60; i++) {
    const c = rider(bike), late = Math.abs(seen.at(-9) ?? 0) * 57.3, { dirt } = line[rider.at];
    if (!dirt && bike.grounded && Math.abs(c.steer) > 0.3 && c.frontBrake > 0 && bike.speed > 7) Object.assign(c, { rearBrake: Math.max(0, Math.min(1, 1.2 - 0.03 * late)), throttle: 0, sway: Math.sign(c.steer) * (late > 26 ? 0.8 : 0.3) });
    stepBike(bike, c, 1 / 60); seen.push(bike.slide); grass += bike.wheels.rear.turf > 0.5;
    assert.equal(bike.crashed, null, `at ${line[rider.at].s} m`);
    const wide = !dirt && Math.abs(bike.slide) > 0.26; if (wide && !sideways) corners++; sideways = wide;
  }
  assert.ok(corners >= 5 && !grass, `${corners} corners, ${grass} frames on the grass`);
});

for (const [name, pace, most, body] of [['careful', 0.6, 125, { sway: 0, weight: 0 }], ['quick', 0.85, 108]]) test(`a ${name} rider gets round`, { concurrency: true }, () => {
  const bike = createBike(MAP.start), rider = createRider({ pace }), laps = createLaps(MAP); let t = 0, gone = 0, last = -1, air = 0, far = 0;
  while (laps.last === null && t < most) {
    stepBike(bike, { ...rider(bike), ...body }, 1 / 60); // the careful one never moves the body
    laps.update(bike, 1 / 60); t += 1 / 60;
    if (last >= 0) gone += (rider.at - last + line.length) % line.length;
    last = rider.at; if (!bike.grounded) air += 1 / 60; far = Math.max(far, Math.hypot(bike.pos.x - line[last].x, bike.pos.z - line[last].z));
    assert.ok(!bike.crashed, `${bike.crashed} at ${bike.pos.x.toFixed(0)}, ${bike.pos.z.toFixed(0)} after ${t.toFixed(1)} s`);
  }
  assert.ok(gone >= line.length - 3 && laps.last > 80 && laps.last < t, `${gone} of ${line.length} places in ${t} s, a lap of ${laps.last} s`); assert.equal(laps.cut, false); assert.ok(air > 2, `${air} s in the air`); assert.ok(far < 6, `${far} m off the middle`);
});

test('the row of bumps can be ridden with the body back, on any gas that would not loop the bike out on level ground', () => {
  const first = MAP.objects.find((o) => o.type === 'mound' && o.prims.at(-1).y0 < 0.5), s = Math.sin(first.yaw), c = Math.cos(first.yaw);
  for (const [weight, throttle] of [[0, 1], [-0.5, 0.6], [-0.5, 1], [-1, 0.6], [-1, 1]]) for (let from = throttle < 1 ? 30 : 54; from <= 84; from += 3) {
    const bike = createBike({ x: first.x - 9 * s, z: first.z - 9 * c, yaw: first.yaw }); bike.vel.set(s * from / 3.6, 0, c * from / 3.6);
    for (let t = 0; t < 8 && (bike.pos.x - first.x) * s + (bike.pos.z - first.z) * c < 45; t += 1 / 60) stepBike(bike, { steer: 0, weight, throttle }, 1 / 60);
    assert.ok(!bike.crashed, `${bike.crashed} from ${from} km/h, body ${weight}, gas ${throttle}`);
  }
});

test('no blade of grass stands on a kerb: the picture of the ground has earth there', () => {
  const layer = new Uint32Array(N * N), pieces = TRACKS.flatMap(kerbs), at = (i, j) => ((layer[j * N + i] >> 8 & 255) / 255 - 0.5) * 2 * FAR; ground.raw(layer);
  const read = (x, z) => { const u = (x + LOT) * N / (2 * LOT) - 0.5, v = (z + LOT) * N / (2 * LOT) - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; };
  assert.ok(pieces.length > 40, `${pieces.length}`);
  for (const { ends: [[ax, az], [bx, bz]] } of pieces) for (const t of [0, 0.5, 1]) for (const aside of [-0.42, 0, 0.42]) {
    const long = Math.hypot(bx - ax, bz - az), x = ax + (bx - ax) * t - (bz - az) / long * aside, z = az + (bz - az) * t + (bx - ax) / long * aside;
    assert.ok(read(x, z) > -0.06, `${read(x, z)} at ${x}, ${z}`);
  }
});

test('on dirt the bike does not hold at full lean, wherever the body is: the front slides away; at three quarters, or sliding on the gas, it does', () => {
  const spot = line.find((p) => p.dirt && [-2, 0, 2].every((d) => cover(p.x + d, p.z + d).soil === 1) && Math.abs(rise(p.x, p.z)) < 0.05 && Math.hypot(land.x, land.z) < 0.01);
  const fell = (steer, sway, gas) => { const bike = createBike({ ...spot, yaw: 0 }); let t = 0; bike.vel.z = bike.speed = bike.sim.wheelSpeed = 13; bike.gear = 3; for (; t < 5 && !bike.crashed; t += 1 / 60) { bike.pos.x = spot.x; bike.pos.z = spot.z; stepBike(bike, { steer, sway, throttle: gas ?? Math.max(0, Math.min(1, 0.12 + (13 - bike.speed) / 2)) }, 1 / 60); } return bike.crashed && t; };
  for (const sway of [0, 0.5, 1]) { const t = fell(-1, -sway); assert.ok(t > 1 && t < 3, `body ${sway}: ${t}`); assert.equal(fell(-0.75, -sway), null); }
  assert.equal(fell(1, 1, 0.6), null);
});

test('a kerb holds a tyre as the asphalt does, and the grass begins behind it', () => {
  for (const { ends: [[ax, az], [bx, bz]] } of TRACKS.flatMap(kerbs)) {
    const long = Math.hypot(bx - ax, bz - az), loose = (aside) => { const { soil, turf } = cover((ax + bx) / 2 - (bz - az) / long * aside, (az + bz) / 2 + (bx - ax) / long * aside); return soil + turf; };
    for (const aside of [-0.25, 0, 0.25]) assert.ok(loose(aside) < 0.1, `${loose(aside)} at ${ax}, ${az}`);
    if (long > 0.1) assert.ok(Math.max(loose(-0.9), loose(0.9)) > 0.9, `${loose(-0.9)}, ${loose(0.9)} behind ${ax}, ${az}`); // in the tightest corner two of them are mere slivers, with no way of their own
  }
});

test('blades of grass stand round the camera from normal graphics on, thicker and farther with each profile, in two squares one in the other', () => {
  const thick = ([gap, , blades]) => blades / gap ** 2, wide = ([gap, side]) => gap * side, [none, ...some] = ['fast', 'normal', 'high', 'ultra'].map((name) => lawn(PROFILES[name]));
  assert.deepEqual(none, []);
  some.forEach(([near, far], i) => {
    assert.ok(wide(far) > 2 * wide(near) && thick(near) > 2 * thick(far), `${near}, ${far}`);
    if (i) for (const k of [0, 1]) assert.ok(thick(some[i][k]) > thick(some[i - 1][k]) && wide(some[i][k]) > wide(some[i - 1][k]), `${some[i]}`);
  });
});
