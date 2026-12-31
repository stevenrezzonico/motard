// Hills, jumps of earth, dirt and grass: what the wheels feel, what is drawn, and how it rides.
import test from 'node:test';
import assert from 'node:assert/strict';

const BIG = { type: 'hill', at: [-60, 60], size: [60, 90], yaw: 30, height: 4 };
globalThis.motardMap = JSON.stringify({ format: 'motard-map', version: 2, name: 'Test', ground: 'grass', start: { at: [-100, -100] }, objects: [
  { type: 'track', width: 9, points: [[-60, -40], [0, -50], [60, -40], [80, 0], [60, 40], [0, 50], [-60, 40], [-80, 0]], dirt: [[2, 5]] }, { type: 'track', width: 6, points: [[30, -130], [30, -90], [45, -78], [60, -90], [60, -130], [45, -142]], dirt: [[1, 3]], banks: 1.2 },
  BIG, { type: 'mound', at: [110, -110], yaw: 40, width: 10, shape: [{ bend: 8, angle: 20 }, { straight: 3 }, { flat: 8 }, { down: 5 }] }, { type: 'area', at: [0, 0], size: [20, 30], ground: 'asphalt' }, { type: 'area', at: [120, 100], size: [60, 60], ground: 'dirt' }, { type: 'stack', at: [-53, 56] },
] });
const { MAP } = await import('../src/map.js'), { FAR, bends, cover, edges, land, rise } = await import('../src/terrain.js'), { STACKS, contact, heightAt, walls } = await import('../src/world.js'), { Builder } = await import('../src/builder.js'), { addGround } = await import('../src/ground.js'), { createBike, stepBike } = await import('../src/physics.js');
const { abs, cos, hypot, max, sin, PI } = Math, near = (a, b, by, what) => assert.ok(abs(a - b) < by, `${what ?? ''} ${a}, not ${b}`), feel = (x, y, z) => contact(x, y, z, {});
const made = (x, z) => { const { soil, turf } = cover(x, z); return soil === 1 ? 'dirt' : turf === 1 ? 'grass' : soil + turf === 0 ? 'asphalt' : 'mixed'; };

test('a hill is as high and as long as the map says, and the ground beside it exactly level', () => {
  const s = sin(PI / 6), c = cos(PI / 6);
  near(rise(-60, 60), 4, 0.01, 'its top');
  near(rise(-60 + 22.5 * s, 60 + 22.5 * c), 4 * 0.75 ** 2, 0.01, 'halfway down along its yaw');
  near(rise(-60 + 15 * c, 60 - 15 * s), 4 * 0.75 ** 2, 0.01, 'and across');
  for (const [x, z] of [[-60 + 47 * s, 60 + 47 * c], [130, 0], [-159, 159]]) assert.deepEqual([rise(x, z), feel(x, 1, z)], [0, { d: 1, x: 0, y: 1, z: 0, on: null }]);
});

test('what a wheel feels is at right angles to the ground, without steps', () => {
  for (let k = 0; k < 4000; k++) {
    const x = -110 + 235 * ((k * 0.754877) % 1), z = -125 + 235 * ((k * 0.569840) % 1), y = rise(x, z), { x: gx, z: gz } = land, e = 1e-3, c = feel(x, y + 0.2, z);
    near((rise(x + e, z) - rise(x - e, z)) / 2 / e, gx, 1e-4, 'the slope'); near((rise(x, z + e) - rise(x, z - e)) / 2 / e, gz, 1e-4, 'the slope');
    near(hypot(c.x, c.y, c.z), 1, 1e-9); near(c.x, -gx * c.y, 1e-9); near(c.d, 0.2 * c.y, 1e-9); assert.equal(heightAt(x, z), y);
  }
});

test('a jump stands turned, with sides, and a stack of tyres on top of the hill', () => {
  const s = sin(40 * PI / 180), c = cos(40 * PI / 180), at = (u, v) => rise(110 + s * u + c * v, -110 + c * u - s * v), top = 8 * (1 - cos(20 * PI / 180)) + 3 * sin(20 * PI / 180);
  near(at(9, 0), top, 0.01, 'the table'); near(at(9, 4), top, 0.02, 'near its side'); near(at(9, 5.9), top - 0.9 * 0.8, 0.05, 'on its side'); assert.equal(at(9, 9), 0);
  const { y } = STACKS[0]; assert.ok(y > 3 && y === rise(-53, 56));
  let hit = 0; walls(-53, y + 0.4, 56.3, 0.3, () => hit++); walls(-53, y + 1, 56.3, 0.3, () => hit++); assert.equal(hit, 1, 'solid as far up as it reaches');
});

test('the track lies over the areas, a jump over everything, and grass is what is left', () => {
  assert.deepEqual([made(0, -50), made(80, 0), made(60, 40), made(0, 0), made(0, 20), made(120, 100), made(0, -57)], ['asphalt', 'dirt', 'dirt', 'asphalt', 'grass', 'dirt', 'grass']);
  assert.equal(made(110 + 9 * sin(40 * PI / 180), -110 + 9 * cos(40 * PI / 180)), 'dirt');
  assert.ok(edges(0, -50)[0] > 3.5 && edges(0, -50)[1] === -FAR);
  const { line } = MAP.objects[1], out = (p, by) => rise(p.x - p.tz * by, p.z + p.tx * by), tight = line.filter((p) => p.dirt).reduce((a, p) => (abs(p.bend) > abs(a.bend) ? p : a));
  assert.ok(max(out(tight, 3), out(tight, -3)) > 0.4 && Math.min(out(tight, 3), out(tight, -3)) < 0.05, `the corner on dirt is banked on one side: ${out(tight, 4)}, ${out(tight, -4)}`);
});

test('the ground is drawn where the wheels feel it, whole, with nothing twice', () => {
  const g = Builder(); addGround(g);
  const { vertices, indices } = g.mesh(), F = new Float32Array(vertices), edges = new Set(); let off = 0, area = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const v = [0, 1, 2].map((k) => indices[i + k]), [a, b, c] = v.map((k) => [F[k * 7], F[k * 7 + 1], F[k * 7 + 2]]), up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    assert.ok(up > 0, 'a triangle faces down'); area += up / 2;
    v.forEach((p, k) => edges.add([p, v[(k + 1) % 3]].map((q) => `${F[q * 7]} ${F[q * 7 + 1]} ${F[q * 7 + 2]}`).join()));
    const x = (a[0] + b[0] + c[0]) / 3, z = (a[2] + b[2] + c[2]) / 3; off = max(off, abs((a[1] + b[1] + c[1]) / 3 - rise(x, z)));
  }
  let rim = 0; for (const e of edges) { const [a, b] = e.split(','); if (!edges.has(`${b},${a}`)) rim++; }
  assert.equal(rim, 4 * 64, 'only the edge of the lot is open'); near(area, 320 ** 2, 0.01); assert.ok(off < 0.025, `${off} m off`); assert.ok(bends(130, 0, 3) === 0);
  assert.ok(indices.length / 3 < 50000, `${indices.length / 3} triangles`);
});

/** Rides from a place for some seconds; returns the bike. */
function ride({ x, z, yaw, v }, controls, seconds, each) {
  const bike = createBike({ x, z, yaw }); bike.vel.set(v * sin(yaw), 0, v * cos(yaw)); bike.speed = bike.sim.wheelSpeed = v;
  for (let t = 0; t < seconds; t += 1 / 60) { stepBike(bike, controls, 1 / 60); each?.(bike, t); }
  return bike;
}
test('dirt and grass hold a bike less in a corner and slow it down more, and dirt stays on the tyres for a while', () => {
  const corner = (x, z) => ride({ x, z, yaw: 0, v: 11 }, { steer: 0.55, sway: 0.5, throttle: 0.95, weight: 0.4 }, 1.6), dirt = corner(120, 80), tar = corner(0, -12);
  assert.ok(!dirt.crashed && !tar.crashed);
  let most = [0, 0]; ride({ x: 120, z: 75, yaw: 0, v: 12 }, { steer: 0.8, sway: 0.4, throttle: 0.5 }, 1.5, (b) => { most[0] = max(most[0], b.wheels.rear.slip); }); ride({ x: 0, z: -14, yaw: 0, v: 12 }, { steer: 0.8, sway: 0.4, throttle: 0.5 }, 1.5, (b) => { most[1] = max(most[1], b.wheels.rear.slip); });
  assert.ok(most[0] > most[1] + 0.1, `slides ${most}`);
  const rolls = (x, z, yaw = 0) => 12 - ride({ x, z, yaw, v: 12 }, {}, 1).speed, [earth, turf, hard] = [rolls(120, 80), rolls(120, 0), rolls(0, -14)];
  assert.ok(turf > earth + 0.2 && earth > hard + 0.2, `${[turf, earth, hard]}`);
  const mud = []; ride({ x: 71, z: 32, yaw: 2.6, v: 1 }, {}, 0.1); ride({ x: 0, z: -14, yaw: 0, v: 12 }, {}, 1.2, (b) => { b.wheels.rear.mud ||= mud.length ? 0 : 1; mud.push(b.wheels.rear.mud); });
  assert.ok(mud[5] > 0.5 && mud.at(-1) < 0.4);
});

test('on dirt a slide follows the gas, and shutting it does not throw the rider', () => {
  const slide = (gas, v, steer) => { let most = 0; const b = ride({ x: 120, z: 80, yaw: 0, v }, {}, 0); for (let t = 0; t < 5 && !b.crashed; t += 1 / 60) { b.pos.x = 120; b.pos.z = 80; stepBike(b, { steer, throttle: gas(t, b) }, 1 / 60); if (t > 1.5) most = max(most, b.slide * 57.3); } return { most, end: b.crashed }; };
  const [some, more] = [0.45, 0.75].map((gas) => slide((t) => (t > 1 ? gas : 0.3), 9.7, 0.75));
  assert.ok(!some.end && !more.end && more.most > some.most + 10, `${JSON.stringify([some, more])}`);
  let shut = false; const { end } = slide((t, b) => { shut ||= b.slide > 0.62; return shut ? 0 : t > 1 ? 1 : 0.3; }, 21, 0.7); assert.ok(shut && end === null, `${shut}, ${end}`);
});

test('a bike rides over the hill, stands on its slope and lies on it after a fall', () => {
  let low = 9, high = 0; const over = ride({ x: -60 - 45 * sin(PI / 6), z: 60 - 45 * cos(PI / 6), yaw: PI / 6, v: 16 }, { throttle: 0.4, weight: 0.3 }, 4.5, ({ pos }) => { const y = pos.y - rise(pos.x, pos.z); low = Math.min(low, y); high = max(high, y); });
  assert.ok(!over.crashed && low > 0.5 && high < 1, `${low} to ${high} m above the ground, ${over.crashed}`);
  const stands = ride({ x: -45, z: 60, yaw: 0, v: 0 }, {}, 2); assert.ok(!stands.crashed && abs(stands.lean) < 0.3 && stands.pos.y > rise(-45, 60));
  const falls = ride({ x: -45, z: 45, yaw: 0, v: 15 }, { steer: 1, throttle: 1 }, 6); assert.ok(falls.crashed); near(falls.pos.y, rise(falls.pos.x, falls.pos.z) + 0.25, 0.3); near(falls.ragdoll.pos.y, rise(falls.ragdoll.pos.x, falls.ragdoll.pos.z) + 0.2, 0.3);
});
