import test from 'node:test';
import assert from 'node:assert/strict';
import { addChain, createChain, LINKS } from '../src/chain.js';
import { Builder } from '../src/builder.js';
import { bones, FIRST_LINK, MAX_LINKS } from '../src/bones.js';
import { FIT, HUB_REAR, PIVOT, ARM, DRIVE, CHAIN_X, PITCH, TEETH } from '../src/fit.js';
import { Matrix4, Quaternion, Vector3 } from '../src/math.js';

const { asin, atan2, cos, hypot, sin, PI } = Math, chassis = new Matrix4(), REST = asin((HUB_REAR.y - PIVOT.y) / ARM);
const radius = (teeth) => PITCH / 2 / sin(PI / teeth);
/** The chain with the suspension at `lift` metres above rest: rollers as [y, z] from both links that hold them, and the sprockets. */
function pose(chain, spin, lift = 0, { pull = 0, speed = 0, dt = 1 } = {}) {
  const arm = asin((HUB_REAR.y - PIVOT.y + lift) / ARM), hub = { y: PIVOT.y + ARM * sin(arm), z: PIVOT.z - ARM * cos(arm) };
  const counter = chain.update(chassis, hub.y, hub.z, spin, arm - REST, pull, speed, dt), links = [];
  for (let i = 0; i < LINKS; i++) {
    const b = bones.subarray((FIRST_LINK + i) * 12), y = b[7], z = b[11], hy = b[6] * PITCH / 2, hz = b[10] * PITCH / 2;
    links.push({ y, z, from: [y - hy, z - hz], to: [y + hy, z + hz], x: b[3] });
  }
  return { links, counter, hub, wheel: arm - REST + spin };
}
/** Metres round the pitch circle from a roller to the nearest gullet: the drawing has one along (x, 0), then everything turned by `turn` about X. */
function offGullet([y, z], centre, x, turn, teeth) {
  const drawn = atan2(FIT[1] * x, FIT[2] * x), step = 2 * PI / teeth, k = (atan2(y - centre.y, z - centre.z) - drawn + turn) / step;
  return Math.abs(k - Math.round(k)) * step * radius(teeth);
}
const LIFTS = [-0.07, -0.03, 0, 0.06, 0.12, 0.18], SPINS = [0, 0.05, 1.234, -7.7, 1e6];

test('rollers sit in the gullets of both sprockets', () => {
  const chain = createChain();
  for (const lift of LIFTS) for (const spin of SPINS) for (const pull of [-3, 4]) {
    const { links, counter, hub, wheel } = pose(chain, spin, lift, { pull, speed: 30 });
    for (const [centre, x, turn, teeth, seated] of [[hub, -1, wheel, TEETH.rear, 21], [DRIVE, 1, counter, TEETH.front, 6]]) {
      const near = links.filter((l) => hypot(l.from[0] - centre.y, l.from[1] - centre.z) < radius(teeth) + 0.0015);
      assert.ok(near.length >= seated, `${near.length} rollers on ${teeth} teeth`);
      for (const { from } of near) {
        assert.ok(hypot(from[0] - centre.y, from[1] - centre.z) > radius(teeth) - 0.0015, 'a roller cuts into the sprocket');
        assert.ok(offGullet(from, centre, x, turn, teeth) < 0.001, `off its gullet on ${teeth} teeth: lift ${lift}, spin ${spin}`);
      }
    }
  }
});

test('links stay one pitch apart and in the plane of the sprockets', () => {
  const chain = createChain();
  for (const lift of LIFTS) for (const pull of [-3, 4]) {
    const { links } = pose(chain, 3, lift, { pull, speed: 30 });
    links.forEach((l, i) => {
      const next = links[(i + 1) % LINKS], gap = hypot(l.to[0] - next.from[0], l.to[1] - next.from[1]);
      assert.ok(gap < 0.0005, `link ${i} is ${gap * 1000} mm off the next`);
      assert.ok(Math.abs(l.x - CHAIN_X) < 1e-6);
    });
  }
});

test('nothing jumps: a full lap of the chain, a million radians, the suspension moving', () => {
  const chain = createChain(); let before;
  const follow = (spin, lift, limit) => {
    const now = pose(chain, spin, lift);
    if (before) {
      now.links.forEach((l, i) => assert.ok(hypot(l.y - before.links[i].y, l.z - before.links[i].z) < limit, `link ${i} jumps at spin ${spin}, lift ${lift}`));
      assert.ok(Math.abs(now.counter - before.counter) < limit / radius(TEETH.front), `the front sprocket jumps at spin ${spin}, lift ${lift}`);
    }
    before = now;
  };
  pose(chain, 0, 0, { dt: 9 });
  for (const from of [-9, 1e6]) { before = null; for (let i = 0; i < 2000; i++) follow(from + i * 0.01, 0, 0.0013); }
  before = null;
  for (let i = 0; i <= 500; i++) follow(2, -0.07 + i * 0.0005, 0.0013);
});

test('at rest the front sprocket stands as it was drawn, and turns three times per turn of the wheel', () => {
  const chain = createChain();
  assert.ok(Math.abs(pose(chain, 0).counter) < 1e-9);
  assert.ok(Math.abs(pose(chain, 2 * PI).counter - 6 * PI) < 1e-9);
});

test('the links ride with the chassis', () => {
  const placed = new Matrix4().compose(new Vector3(40, 2, -90), new Quaternion(0.1, 0.5, -0.3, 0.8).normalize()), local = new Vector3(0.01, 0.02, 0.03), a = new Vector3();
  const point = (i) => { const b = bones.subarray((FIRST_LINK + i) * 12), { x, y, z } = local; return new Vector3(...[0, 4, 8].map((r) => b[r] * x + b[r + 1] * y + b[r + 2] * z + b[r + 3])); };
  const at = (m) => { createChain().update(m, HUB_REAR.y, HUB_REAR.z, 1, 0, 0, 0, 1); return Array.from({ length: LINKS }, (_, i) => point(i)); };
  const still = at(chassis), moved = at(placed);
  still.forEach((p, i) => assert.ok(a.copy(p).applyMatrix4(placed).distanceTo(moved[i]) < 5e-5, `link ${i}`));
});

test('the links are cheap', () => {
  const g = Builder(); addChain(g);
  const { indices, casters } = g.mesh();
  assert.ok(LINKS % 2 === 0 && LINKS <= MAX_LINKS);
  assert.ok(indices.length / 3 <= LINKS * 44 && casters / 3 <= LINKS * 24, `${indices.length / 3 / LINKS} triangles a link, ${casters / 3 / LINKS} cast`);
});
