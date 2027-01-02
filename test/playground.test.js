import test from 'node:test';
import assert from 'node:assert/strict';
import { addBuildings } from '../src/buildings.js';
import { Builder } from '../src/builder.js';
import { VERTEX_SIZE } from '../src/gl.js';
import { addGround } from '../src/ground.js';
import { addHorizon } from '../src/horizon.js';
import { addLines } from '../src/lines.js';
import { addLogs } from '../src/logs.js';
import { SUN, SURFACE } from '../src/look.js';
import { Strips } from '../src/marks.js';
import { addPark } from '../src/park-look.js';
import { DECK, FEET, HOLES, outline } from '../src/park.js';
import { SPAN } from '../src/photo/stone-look.js';
import { addPlayground } from '../src/playground.js';
import { PROFILES } from '../src/quality.js';
import { addRamps } from '../src/ramps.js';
import { LIFT } from '../src/skids.js';
import { FEATURES, contact, heightAt, LOT, LOW } from '../src/world.js';

/** A part of the world as triangles. */
function read(add, quality = PROFILES.high, g = Builder().casts(false)) {
  add(g, quality);
  const { vertices, indices, casters, solids, cutCasters } = g.mesh(), floats = new Float32Array(vertices), bytes = new Uint8Array(vertices);
  const at = (i) => floats.subarray(i * VERTEX_SIZE / 4, i * VERTEX_SIZE / 4 + 3), info = (i, k) => bytes[i * VERTEX_SIZE + k];
  const triangles = Array.from({ length: indices.length / 3 }, (_, t) => {
    const ids = [...indices.subarray(t * 3, t * 3 + 3)], [a, b, c] = ids.map(at), u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], twice = Math.hypot(...n), i = t * 3;
    return { ids, points: [a, b, c], n: n.map((x) => x / (twice || 1)), area: twice / 2, middle: a.map((x, k) => (x + b[k] + c[k]) / 3), surface: info(ids[0], 24), casts: i < casters || (i >= solids && i < solids + cutCasters) };
  }).filter((t) => t.area > 1e-9);
  return { triangles, at, info, normal: (i) => [12, 13, 14].map((k) => (info(i, k) << 24 >> 24) / 127), of: (surface) => triangles.filter((t) => t.surface === SURFACE[surface]) };
}
const ramps = read(addRamps), faces = ramps.triangles.filter((t) => t.casts); // the faces one rides on, the walls of concrete, and the dark inside of the frames

test('the ramps are where the physics feels them, and closed', () => {
  assert.ok(faces.length > 300);
  for (const { points, n, middle: [x, y, z], surface } of faces) {
    if (n[1] > 0.1) for (const p of points.map((p) => p.map((v, k) => v + ([x, y, z][k] - v) * 1e-3))) assert.ok(Math.abs(contact(...p, {}).d) < 1e-4, `${p} is off the surface`);
    if (n[1] > 0.1) assert.ok(Math.abs(contact(x, y, z, {}).d) < 2e-3, `the face at ${x}, ${z} is too coarse`);
    if (contact(x + 0.02 * n[0], y + 0.02 * n[1], z + 0.02 * n[2], {}).d < 0 && n[1] < 0.1) continue; // a side of the funbox, inside its other half, or the inside of a frame
    assert.ok(n[1] > 0.1 || surface !== SURFACE.wood, `the inside of a frame shows at ${[x, y, z]}`);
    const above = (s) => y + s * n[1] - heightAt(x + s * n[0], z + s * n[2]); // behind and in front of the triangle: 2 cm, but not so far behind a steep deck that it is past its lip
    assert.ok(above(n[1] > 0.1 ? -0.005 : -0.02) < 1e-3 && above(0.02) > 0, `inside out at ${[x, y, z]}`);
  }
});

test('nothing of a ramp stands above its face or beside it', () => {
  for (const quality of [PROFILES.fast, PROFILES.high]) for (const { points } of read(addRamps, quality).triangles) for (const [x, y, z] of points) {
    const over = Math.min(...[[0, 0], [2e-3, 0], [-2e-3, 0], [0, 2e-3], [0, -2e-3]].map(([a, b]) => contact(x + a, y, z + b, {}).d)); // a point right on an edge may count as beside it
    assert.ok(over < 6e-3, `${[x, y, z]} stands out by ${over}`);
  }
});

test('the lot is whole, level and faces up', () => {
  const ground = read(addGround).triangles.filter((t) => t.points.every((p) => Math.max(Math.abs(p[0]), Math.abs(p[2])) <= LOT + 1e-3));
  assert.ok(ground.every((t) => t.n[1] > 0.9999 && t.points.every((p) => p[1] === 0)));
  const cut = HOLES.map((h) => Math.abs(outline(h, DECK[h.name]).reduce((sum, [x, z], i, all) => sum + (x * all[(i + 1) % all.length][1] - all[(i + 1) % all.length][0] * z) / 2, 0)));
  assert.ok(cut.every((area) => area > 340) && Math.abs(ground.reduce((sum, t) => sum + t.area, 0) + cut.reduce((a, b) => a + b) - (2 * LOT) ** 2) < 1); // no holes but the bowl and the void, no overlaps
});

test('the stunt park is where the tyres feel it, the right way out, and nothing covers its holes', () => {
  for (const quality of [PROFILES.fast, PROFILES.high]) {
    const { triangles, at, normal } = read(addPark, quality), ridden = triangles.filter((t) => t.casts && [SURFACE.slab, SURFACE.film].includes(t.surface));
    assert.ok(ridden.length > 5000);
    for (const { ids, middle } of ridden) for (const i of ids) {
      const p = [...at(i)].map((v, k) => v + (middle[k] - v) * 1e-3), c = contact(...p, {}), n = normal(i); // a point right on an edge may count as beside it
      assert.ok(Math.abs(c.d) < 0.013 && Math.abs(Math.hypot(...n.map((v, k) => v - [c.x, c.y, c.z][k]))) < 0.2, `${p} is ${c.d} off, faces ${n}`);
    }
  }
  const concrete = read(addPark).triangles.filter((t) => t.surface === SURFACE.concrete).flatMap((t) => t.points); // the feet are where one runs into them
  for (const [x, z, halfX, halfZ] of FEET) for (const k of [-1, 1]) assert.ok(concrete.some((p) => Math.hypot(p[0] - x - Math.sign(x < 0 ? k : x - 80) * halfX, p[2] - z - k * halfZ) < 0.04), `${x}, ${z}`);
  for (const { points } of read(addGround).triangles) { const [x, z] = [0, 2].map((k) => (points[0][k] + points[1][k] + points[2][k]) / 3); assert.ok(heightAt(x, z) >= 0, `ground over the hole at ${x}, ${z}`); }
});

test('paint lies on the ground or a ramp, face up', () => {
  const lines = read(addLines, PROFILES.high, Strips());
  for (const { n, points } of [...lines.of('line'), ...lines.of('scuff'), ...ramps.of('line')]) {
    assert.ok(n[1] > 0.3);
    for (const p of points) { const c = contact(...p, {}); assert.ok((c.d > 0.0035 && c.d < 0.2) || heightAt(p[0], p[2]) > 0 || c.on, `${p} is under the surface, or over a hole`); }
  }
});

test('the land outside begins under the edge of the lot, stays out of it, ends before the sky covers it, and keeps its budget', () => {
  for (const [name, most] of [['fast', 6000], ['high', 30000], ['ultra', 50000]]) {
    const { triangles } = read(addHorizon, PROFILES[name]), out = ([x, , z]) => Math.max(Math.abs(x), Math.abs(z)), rim = (p) => Math.abs(out(p) - LOT + 0.5) < 1e-3 && p[1] < 0;
    assert.ok(triangles.length <= most, `${name}: ${triangles.length}`);
    let round = 0;
    for (const { points } of triangles) points.forEach((p, k) => {
      const q = points[(k + 1) % 3];
      assert.ok(out(p) > LOT - 1.2 && Math.hypot(p[0], p[2]) < 610, `${p}`);
      if (rim(p) && rim(q)) round += Math.hypot(p[0] - q[0], p[2] - q[2]);
    });
    assert.ok(Math.abs(round - 8 * (LOT - 0.5)) < 0.1, `${round} m of the edge are closed`);
  }
});

test('the estate stands clear of the lot, the right way out', () => {
  for (const [name, most] of [['fast', 10000], ['high', 45000]]) {
    const { triangles, normal } = read(addBuildings, PROFILES[name]);
    assert.ok(triangles.length < most, `${name}: ${triangles.length} triangles`);
    for (const { points, n, ids, middle } of triangles) {
      assert.ok(points.every((p) => Math.max(Math.abs(p[0]), Math.abs(p[2])) > LOT + 8), `${middle} is on the lot`);
      assert.ok(normal(ids[0]).reduce((sum, v, k) => sum + v * n[k], 0) > 0, `inside out at ${middle}`);
    }
  }
});

test('the covers of drains are the only rubber wider than a tyre, which is how the shader knows them, and lie flat with their middle on a whole metre', () => {
  const g = Strips(), lay = g.strip, rubber = [];
  g.strip = (paint, points, seed) => { if (paint.surface === SURFACE.scuff) rubber.push(points); lay.call(g, paint, points, seed); };
  addLines(g, PROFILES.ultra);
  const covers = rubber.filter((points) => points.some((p) => p[4] > 0.25));
  assert.ok(covers.length > 20, `${covers.length}`);
  for (const [[x, z, , , half], [x2, z2]] of covers) {
    const middle = (z + z2) / 2;
    assert.ok(x === x2 && Number.isInteger(x) && Math.abs(middle - Math.round(middle)) < 1e-9 && half === 0.32, `${x}, ${middle}`);
    for (const a of [-half, half]) for (const b of [-half, half]) assert.equal(heightAt(x + a, middle + b), 0);
  }
});

test('the marks on the ground are old, and cheap', () => {
  for (const [name, most] of [['fast', 16500], ['ultra', 40000]]) {
    const { triangles, info } = read(addLines, PROFILES[name], Strips());
    assert.ok(triangles.length < most, `${name}: ${triangles.length} triangles`);
    for (const { ids } of triangles) for (let k = 20; k < 23; k++) assert.ok(info(ids[0], k) < 206, 'paint is brighter than old road paint'); // 0.6 of the light
    const slope = FEATURES.find((f) => f.type === 'slope'), on = triangles.flatMap((t) => t.points).filter(([x, , z]) => Math.abs(z - slope.z) < 3 && x < slope.x - 28 && x > slope.x - 56).map(([x, y, z]) => y - heightAt(x, z));
    assert.ok(on.length > 100 && on.every((up) => up > 0.003 && up < 0.05), `${name}: the marks down the slope lie ${Math.min(...on)} to ${Math.max(...on)} m above it`);
  }
});

test('the whole world stays within the budget of each profile', () => {
  for (const [name, most, casting] of [['fast', 170000, 90000], ['ultra', 760000, 290000]]) {
    const { triangles } = read(addPlayground, PROFILES[name]), casters = triangles.filter((t) => t.casts).length;
    assert.ok(triangles.length < most && casters < casting, `${name}: ${triangles.length} triangles, ${casters} casting`);
    assert.ok(triangles.every((t) => t.points.every((p) => p.every(Number.isFinite))));
  }
});

test('the finest world alone tells stone-look.js where its edges are, and the rain runs from the upper one', () => {
  for (const name of ['fast', 'high', 'ultra']) {
    const { triangles, at, info } = read((g, quality) => { addPark(g, quality); addRamps(g, quality); addLogs(g, quality); }, PROFILES[name]), uv = (i, k) => (info(i, 16 + k) | info(i, 17 + k) << 8) / 65535;
    const bare = ['concrete', 'slab', 'wood', 'film', 'mark'].map((s) => SURFACE[s]), told = triangles.filter((t) => bare.includes(t.surface) && t.ids.some((i) => uv(i, 0) || uv(i, 2)));
    if (name !== 'ultra') { assert.equal(told.length, 0, name); continue; }
    const cast = told.filter((t) => t.surface === SURFACE.concrete), top = Math.max(...cast.flatMap((t) => t.points.map((p) => p[1]))), wall = cast.filter((t) => t.points.some((p) => p[1] > top - 1));
    assert.ok(wall.length > 50);
    for (const i of wall.flatMap((t) => t.ids)) assert.ok(Math.abs(top - at(i)[1] - uv(i, 2) % 0.5 * SPAN) < 0.05, `${uv(i, 2) % 0.5 * SPAN} m below an edge ${top} m high at a height of ${at(i)[1]}`);
  }
});

test('logs, kerbs and tyres are as high and as wide as the tyres feel them', () => {
  for (const quality of [PROFILES.fast, PROFILES.high, PROFILES.ultra]) {
    const points = read(addLogs, quality).triangles.flatMap((t) => t.points);
    for (const b of LOW) {
      const own = points.filter(([, , z]) => Math.abs(z - b.z) < 1), top = Math.max(...own.map((p) => p[1])), wide = Math.max(...own.map((p) => Math.abs(p[0] - b.x)));
      assert.ok(Math.abs(top - b.h) < 0.012 && Math.min(...own.map((p) => p[1])) > -0.01 && wide > b.halfV - 0.13 && wide < b.halfV + 0.1, `${b.kind} at ${b.z}: ${top} high, ${wide} wide`);
    }
  }
});

test('the sun does not shine through the ground into a pit, nor through a loop or a pipe', () => {
  const S = SUN.toArray(), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], from = (a, b) => a.map((v, k) => v - b[k]);
  for (const quality of [PROFILES.fast, PROFILES.high]) {
    const casters = read(addPark, quality).triangles.filter((t) => t.casts && dot(t.n, S) > 1e-3); // as the shadow maps are drawn: without the backs
    const shaded = (p) => casters.some(({ points: [a, b, c] }) => [[a, b], [b, c], [c, a]].every(([q, r]) => dot(cross(from(q, p), from(r, p)), S) >= 0) && dot(from(a, p), cross(from(b, a), from(c, a))) > 0);
    for (const pit of HOLES) {
      const sunny = outline(pit).filter(([, , ox, oz]) => (ox * S[0] + oz * S[2]) / Math.hypot(S[0], S[2]) > 0.6), y = pit.cliff ? -6 : pit.floor * 0.6;
      assert.ok(sunny.length > 5);
      for (const [x, z, ox, oz] of sunny) assert.ok(shaded([x - ox, y, z - oz]), `${pit.name}: light at ${[x, y, z]}`);
    }
    assert.ok(shaded([80, 1, -82]), 'light in the pipe');
    assert.ok(!shaded([77, -3, 50]) && !shaded([-60, 0.1, 0]), 'no light in the open');
  }
});

test('tyre marks lie above the floor of the pipe and of the narrow plank', () => {
  const { triangles } = read(addPark);
  let floors = 0;
  for (const { middle: [x, y, z], n } of triangles) if (n[1] > 0.99 && y > 0 && y < 0.05) {
    const { d } = contact(x, y, z, {});
    if (Math.abs(d) < 0.02) { floors++; assert.ok(d < LIFT, `${d} m above the ground at ${x}, ${z}`); }
  }
  assert.ok(floors > 50, `${floors}`);
});

test('the stunt park is drawn where it is ridden, also in the middle of each triangle', () => {
  for (const quality of [PROFILES.fast, PROFILES.high]) {
    const { triangles } = read(addPark, quality), ridden = triangles.filter((t) => t.casts && [SURFACE.slab, SURFACE.film].includes(t.surface));
    assert.ok(ridden.length > 2000);
    for (const { middle } of ridden) { const { d } = contact(...middle, {}); assert.ok(Math.abs(d) < 0.03, `${d} m off at ${middle}`); }
  }
});
