import test from 'node:test';
import assert from 'node:assert/strict';
import { Builder } from '../src/builder.js';
import { SUN, SURFACE } from '../src/look.js';
import { BONE, FIRST_CONE, bones } from '../src/bones.js';
import { BARRIER, BARRIERS, CONTAINER, CONTAINERS, STACKS, TIRE, CONE_HEIGHT, createCones } from '../src/world.js';
import { addBarriers } from '../src/barriers.js';
import { addContainers } from '../src/containers.js';
import { addCones, poseCones } from '../src/cones.js';
import { PROFILES } from '../src/quality.js';

const addProps = (g) => { addBarriers(g, PROFILES.high); addContainers(g, PROFILES.high); };

/** The mesh as a list of vertices { x, y, z, n, surface, bone } and its triangles. */
function read(fill) {
  const g = Builder();
  fill(g);
  const { vertices, indices, casters } = g.mesh(), f = new Float32Array(vertices), i8 = new Int8Array(vertices), u8 = new Uint8Array(vertices);
  const list = Array.from({ length: vertices.byteLength / 28 }, (_, i) => ({ x: f[i * 7], y: f[i * 7 + 1], z: f[i * 7 + 2], n: [...i8.subarray(i * 28 + 12, i * 28 + 15)].map((v) => v / 127), surface: u8[i * 28 + 24], bone: u8[i * 28 + 25] }));
  assert.ok(list.every((v) => Number.isFinite(v.x + v.y + v.z) && Math.abs(Math.hypot(...v.n) - 1) < 0.02), 'sound positions and normals');
  return { list, indices, triangles: indices.length / 3, casters: casters / 3 };
}
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, not ${b}`);
const props = read(addProps), barriers = props.list.filter((v) => v.surface === SURFACE.barrier), tyres = props.list.filter((v) => v.surface === SURFACE.rubber || v.surface === SURFACE.tread);

test('within budget', () => {
  assert.ok(props.triangles < 150000, `${props.triangles} triangles`);
  for (const [name, most] of [['fast', 80000], ['high', 90000]]) { const { triangles } = read((g) => { addBarriers(g, PROFILES[name]); addCones(g, createCones()); }); assert.ok(triangles <= most, `${name}: ${triangles} triangles for barriers, tyres and cones`); }
  assert.ok(props.casters < props.triangles);
  assert.ok(props.list.every((v) => v.bone === BONE.world));
});

const SLIP = 0.03; // no block stands quite in line, but none further out than one could feel
test('a barrier of the right size stands wherever the physics has one, and nowhere else', () => {
  const owned = new Set();
  for (const b of BARRIERS) {
    const s = Math.sin(b.yaw), c = Math.cos(b.yaw), size = { u: 0, v: 0, y: 0 };
    for (const p of barriers) {
      const dx = p.x - b.x, dz = p.z - b.z, u = Math.abs(dx * s + dz * c), v = Math.abs(dx * c - dz * s);
      if (u > BARRIER.length / 2 + 0.02 || v > BARRIER.width / 2 + SLIP) continue;
      owned.add(p);
      size.u = Math.max(size.u, u); size.v = Math.max(size.v, v); size.y = Math.max(size.y, p.y);
      if (!b.edge) assert.ok((dx * p.n[0] + (p.y - 0.4) * p.n[1] + dz * p.n[2]) > 0, 'faces outward');
    }
    near(size.u, BARRIER.length / 2, 0.03, 'half length'); near(size.v, BARRIER.width / 2, SLIP, 'half width'); near(size.y, BARRIER.height, 0.012, 'height');
  }
  assert.equal(owned.size, barriers.length);
});

test('containers fill the boxes the physics has, no more', () => {
  const steel = props.list.filter((v) => v.surface === SURFACE.container), owned = new Set();
  for (const c of CONTAINERS) {
    const size = [0, 0, 0];
    for (const p of steel) {
      const dx = p.x - c.x, dz = p.z - c.z, at = [Math.abs(dx * c.sin + dz * c.cos), Math.abs(dx * c.cos - dz * c.sin), p.y - c.y];
      if (at[0] > c.halfU + 1e-3 || at[1] > c.halfV + 1e-3 || at[2] < -1e-3 || at[2] > CONTAINER.height + 1e-3) continue;
      owned.add(p); at.forEach((v, i) => { size[i] = Math.max(size[i], v); });
    }
    near(size[0], c.halfU, 1e-3, 'half length'); near(size[1], c.halfV, 1e-3, 'half width'); near(size[2], CONTAINER.height, 1e-3, 'height');
  }
  assert.equal(owned.size, steel.length);
});

test('containers cost what they may, and nothing fixed on them sticks out by more than 5 cm', () => {
  const of = (profile) => read((g) => addContainers(g, PROFILES[profile])), fast = of('fast'), high = of('high');
  assert.ok(fast.triangles <= 13152 && high.triangles <= 60000, `${fast.triangles} and ${high.triangles} triangles`);
  assert.ok(high.casters < 1200, `${high.casters} triangles cast`);
  for (const p of high.list) if (p.surface === SURFACE.stencil) assert.ok(CONTAINERS.some((c) => {
    const dx = p.x - c.x, dz = p.z - c.z, y = p.y - c.y;
    return Math.abs(dx * c.sin + dz * c.cos) < c.halfU + 0.05 && Math.abs(dx * c.cos - dz * c.sin) < c.halfV + 0.05 && y > -0.05 && y < CONTAINER.height + 0.05;
  }), `${p.x} ${p.y} ${p.z}`);
});

test('in ultra, too, containers stay in the boxes the physics has, and each point says how high on its container it is', () => {
  const g = Builder(); addContainers(g, PROFILES.ultra);
  const { vertices } = g.mesh(), f = new Float32Array(vertices), u16 = new Uint16Array(vertices), u8 = new Uint8Array(vertices);
  for (let i = 0; i < f.length / 7; i++) {
    if (u8[i * 28 + 24] !== SURFACE.container) continue;
    const [x, y, z] = f.subarray(i * 7), code = u16[i * 14 + 9] / 65535 * 128, own = CONTAINERS.filter((c) => {
      const dx = x - c.x, dz = z - c.z;
      return Math.abs(dx * c.sin + dz * c.cos) < c.halfU + 0.01 && Math.abs(dx * c.cos - dz * c.sin) < c.halfV + 0.01 && y > c.y - 0.01 && y < c.y + CONTAINER.height + 0.01;
    });
    assert.ok(own.length, `${x} ${y} ${z}`);
    if (code) assert.ok(code > 16 && code < 7 * 16 && own.some((c) => Math.abs(c.y + (code % 1 - 0.15) / 0.7 * CONTAINER.height - y) < 0.01), `${y}: ${code}`);
  }
});

test('tyres are stacked where the physics has them', () => {
  for (const t of STACKS) {
    const own = tyres.filter((p) => Math.hypot(p.x - t.x, p.z - t.z) < (t.wall ? TIRE.radius + 0.025 : 1));
    assert.ok(own.length > 100);
    near(Math.max(...own.map((p) => Math.hypot(p.x - t.x, p.z - t.z))), TIRE.radius, 0.03, 'radius');
    near(Math.max(...own.map((p) => p.y)), t.n * TIRE.width, 1e-3, 'height'); near(Math.min(...own.map((p) => p.y)), 0, 1e-3, 'foot');
  }
});

test('the plain shader lays the tread on each side of a tyre from one direction', () => { // it chooses per corner, see SURFACE_VS: two choices in one triangle smear the tread
  const { list, indices } = read((g) => addBarriers(g, PROFILES.fast)), along = Array.from(indices, (i) => (list[i].surface === SURFACE.tread ? Math.abs(list[i].n[0]) > Math.abs(list[i].n[2]) : 0));
  assert.ok(along.includes(true) && along.every((v, i) => v === along[i - i % 3]));
});

test('no sunlight leaks through the hole of a stack: every ray meets a casting face turned to the sun', () => {
  const s = [SUN.x, SUN.y, SUN.z], sub = (a, b) => [a.x - b.x, a.y - b.y, a.z - b.z];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (const t of STACKS) {
    const faces = [], top = t.n * TIRE.width;
    for (let i = 0; i < props.casters * 3; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => props.list[props.indices[i + k]]), e = sub(b, a), f = sub(c, a), det = dot(cross(e, f), s);
      if (Math.hypot(a.x - t.x, a.z - t.z) < 1 && det > 0) faces.push({ a, e, f, det });
    }
    for (let x = -0.25; x <= 0.25; x += 0.013) for (let z = -0.25; z <= 0.25; z += 0.013) {
      if (Math.hypot(x, z) > 0.2) continue;
      const o = { x: t.x + x, y: top, z: t.z + z }; // Moller-Trumbore, looking down from the sun
      assert.ok(faces.some(({ a, e, f, det }) => {
        const d = sub(o, a), q = cross(s, d), u = dot(f, q) / det, v = -dot(e, q) / det;
        return u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6;
      }), `light gets through at ${x.toFixed(3)}, ${z.toFixed(3)}`);
    }
  }
});

test('every cone has its own bone, stands on the ground and follows the physics', () => {
  const cones = createCones(), { list, triangles } = read((g) => addCones(g, cones));
  assert.ok(triangles / cones.length <= 200, `${triangles / cones.length} triangles`);
  poseCones(cones);
  const world = (p, row) => { const o = p.bone * 12 + row * 4; return bones[o] * p.x + bones[o + 1] * p.y + bones[o + 2] * p.z + bones[o + 3]; };
  cones.forEach((c, i) => {
    const own = list.filter((p) => p.bone === FIRST_CONE + i), height = own.map((p) => world(p, 1));
    near(Math.min(...height), 0, 1e-3, 'foot'); near(Math.max(...height), CONE_HEIGHT, 1e-3, 'top');
    assert.ok(own.every((p) => Math.hypot(world(p, 0) - c.pos.x, world(p, 2) - c.pos.z) < 0.24));
  });

  const row = (i) => [...bones.slice((FIRST_CONE + i) * 12, (FIRST_CONE + i + 1) * 12)], [stood, other] = [row(0), row(1)];
  Object.assign(cones[0], { awake: true, pos: { x: 1, y: 2, z: 3 }, quat: { x: 0, y: 0, z: 1, w: 0 } });
  poseCones(cones);
  assert.deepEqual(row(0).map(Math.round), [-1, 0, 0, 1, 0, -1, 0, 2, 0, 0, 1, 3]);
  assert.deepEqual(row(1), other);
  Object.assign(cones[0], createCones()[0]); // a reset leaves it asleep, back in its place
  poseCones(cones);
  assert.deepEqual(row(0), stood);
});
