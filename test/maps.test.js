// Whole worlds from other maps than the game's own. The map is fixed once a page has loaded it, so each gets a thread of its own, which is this file again.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const { sin, cos, PI, max, abs } = Math;

if (!isMainThread) {
  globalThis.motardMap = workerData.map;
  const at = (name) => import(`../src/${name}.js`), W = await at('world'), P = await at('park'), { Builder } = await at('builder'), { addPlayground } = await at('playground'), { addCones } = await at('cones'), { PROFILES } = await at('quality'), { Strips } = await at('marks'), { addLines } = await at('lines'), { atTheFeet } = await at('litter'), { WATER_GLSL } = await at('water'), { rng } = await at('noise'), { createBike, stepBike } = await at('physics'), { CONTAINERS } = W;
  const { TROUBLE } = await at('map'), wrong = TROUBLE === null ? [] : [TROUBLE], look = (name, { vertices, indices }) => {
    const F = new Float32Array(vertices), n = F.length / 7; let far = 0;
    for (let i = 0; i < n; i++) { far = max(far, abs(F[i * 7]), abs(F[i * 7 + 2])); if (!(abs(F[i * 7]) < 1e5 && abs(F[i * 7 + 1]) < 1e3 && abs(F[i * 7 + 2]) < 1e5)) { wrong.push(`${name}: a point at ${F.slice(i * 7, i * 7 + 3)}`); break; } }
    if (indices.some((i) => i >= n)) wrong.push(`${name}: a triangle without its points`);
    return { far, n };
  };
  for (const name of workerData.profiles) {
    const g = Builder(), s = Strips(); addPlayground(g, PROFILES[name]); look(`${name} world`, g.mesh());
    addLines(s, PROFILES[name]); if (look(`${name} paint`, s.mesh()).far > W.LOT) wrong.push('paint beyond the fence');
  }
  const own = Builder(), ground = Builder(); addPlayground(ground, PROFILES.high, 0, 1); addPlayground(own, PROFILES.high, 5, 7); look('the park', own.mesh()); const cones = Builder(); addCones(cones, W.createCones()); look('cones', cones.mesh());
  let area = 0; { const { vertices, indices } = ground.mesh(), F = new Float32Array(vertices), p = (i) => [F[i * 7], F[i * 7 + 2]]; for (let i = 0; i < indices.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => p(indices[i + k])); area += abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2; } }
  if (W.STACKS.some((s) => P.HOLES.some((h) => P.inside(h, s.x, s.z).d > 0))) wrong.push('tyres over a hole');
  if (atTheFeet().some((v) => !Number.isFinite(v))) wrong.push('weeds nowhere');
  for (const mirror of [0, 0.5]) { const text = WATER_GLSL({ mirror }); if (/NaN|undefined|Infinity|\[0\]/.test(text) || /PLACE/.test(text) !== (CONTAINERS.length > 0)) wrong.push('the shader of the water'); }

  const { x, z, yaw } = workerData.at, s = sin(yaw), c = cos(yaw), rand = rng(5), felt = [], out = {};
  for (let k = 0; k < 4000; k++) { // what a wheel or a body would feel, as seen from the thing itself
    const [a, l, y] = [rand() * 56 - 22, rand() * 44 - 22, rand() ** 2 * 13 - (k % 3 ? 0.1 : 5)], px = x + s * a + c * l, pz = z + c * a - s * l, here = (nx, ny, nz) => [nx * s + nz * c, nx * c - nz * s, ny];
    W.contact(px, y, pz, out); const all = [...(abs(out.d) < 0.6 ? [out.d, ...here(out.x, out.y, out.z)] : [9]), W.heightAt(px, pz), +W.hidden(px, y, pz)]; // world.js looks no further than that
    W.walls(px, y, pz, 0.4, (nx, ny, nz, depth) => all.push(...here(nx, ny, nz), depth)); felt.push(all);
  }
  for (const [turn, away] of [[0, 14], [1.6, 12], [3.2, 16]]) { // and three rides at it
    const bike = createBike({ x: x - away * sin(yaw + turn), z: z - away * cos(yaw + turn), yaw: yaw + turn }); bike.vel.set(12 * sin(yaw + turn), 0, 12 * cos(yaw + turn)); bike.speed = bike.sim.wheelSpeed = 12;
    for (let i = 0; i < 240; i++) { stepBike(bike, { throttle: 0.5 }, 1 / 60); if (!(abs(bike.pos.x) < 400 && abs(bike.pos.z) < 400 && abs(bike.pos.y) < 100)) { wrong.push(`the bike is at ${bike.pos.toArray()}`); break; } }
  }
  parentPort.postMessage({ wrong, felt, area });
} else {
  const { default: test } = await import('node:test'), { default: assert } = await import('node:assert/strict'), { OBJECTS, PAINT } = await import('../src/map.js'), { readFileSync } = await import('node:fs');
  /** The world of a map; at: from where to feel it. */
  const world = (objects, at = { x: 0, z: 0, yaw: 0 }, profiles = ['fast'], more = {}) => new Promise((done, fail) => {
    const map = JSON.stringify({ format: 'motard-map', version: 3, name: 'Test', start: { at: [-150, -150] }, ...more, objects });
    new Worker(new URL(import.meta.url), { workerData: { map, at, profiles } }).once('message', done).once('error', fail);
  });
  const bend = [{ bend: 5, angle: 60 }], table = [{ bend: 9, angle: 30 }, { flat: 4 }, { down: 5 }], NEEDS = { // what they need besides a place
    ramp: { shape: table, width: 5, look: { deck: 'wood', number: '1', wheels: true, ruler: true } }, bank: { shape: bend, radius: 9, angle: 120 }, board: { shape: [{ bend: 6, angle: 120 }, { straight: 2 }], width: 4 }, pit: { size: [12, 9] }, block: { size: [2, 5] }, container: { text: 'MOTARD', size: 'short' },
    track: { points: [[0, 0], [0, 40], [20, 50], [30, 10], [18, -12]] }, circles: { radii: [8, 18], cones: 5, gates: 6 }, lane: { width: 4, text: 'A-1' }, log: { height: 0.3 }, strip: { length: 40, box: 8 }, hill: { size: [40, 60], height: 4 }, mound: { shape: [{ bend: 9, angle: 25 }, { flat: 4 }, { down: 5 }], width: 6 }, area: { size: [30, 20], ground: 'dirt' },
  };
  const near = (a, b, name) => a.felt.forEach((p, k) => { const q = b.felt[k]; assert.ok(p.length === q.length && p.every((v, i) => abs(v - q[i]) < 1e-6), `${name}, place ${k}: ${p} but ${q}`); });

  test('a lot with nothing on it', { concurrency: true }, async () => {
    const { wrong, area } = await world([], undefined, ['fast', 'high', 'ultra']);
    assert.deepEqual(wrong, []); assert.ok(abs(area - 320 ** 2) < 0.1);
  });
  test('the larger lots, flat with a runway across and with hills', { concurrency: true }, async () => {
    const hill = { type: 'hill', at: [60, 20], size: [90, 90], height: 6 }, [flat, hills] = await Promise.all([
      world([{ type: 'area', at: [0, 0], yaw: 45, size: [30, 1240], ground: 'asphalt' }, { type: 'plane', at: [-200, 200] }], undefined, ['fast', 'high', 'ultra'], { size: 960, ground: 'grass' }),
      world([hill, { type: 'mound', at: [-250, 250], ...NEEDS.mound }, { type: 'container', at: [-300, -300] }], undefined, ['fast', 'high'], { size: 640 })]);
    assert.deepEqual([...flat.wrong, ...hills.wrong], []); assert.ok(abs(flat.area - 960 ** 2) < 1);
  });
  test('a map with everything in it, at odd angles', { concurrency: true }, async () => {
    const map = JSON.parse(readFileSync(new URL('everything.json', import.meta.url), 'utf8')), all = JSON.stringify(map);
    for (const type of [...Object.keys(OBJECTS), ...Object.keys(PAINT)]) assert.ok(all.includes(`"type":"${type}"`), type);
    assert.deepEqual((await world(map.objects, { x: 0, z: 0, yaw: 0 }, ['fast', 'high', 'ultra'], map)).wrong, []);
  });
  test('a track leaves out the tyres that would hang over a pit', { concurrency: true }, async () => {
    assert.deepEqual((await world([{ type: 'pit', at: [0, 0], size: [30, 30] }, { type: 'track', points: [[-10, -40], [-10, 10], [0, 12], [10, 10], [10, -40], [0, -50]] }])).wrong, []);
  });
  const kinds = Object.keys(OBJECTS);
  for (let k = 0; k < 4; k++) test(`each thing alone on the lot, and the same when it is turned and moved, part ${k + 1}`, { concurrency: true }, async () => {
    for (const type of kinds.filter((_, i) => i % 4 === k)) {
      const thing = { type, ...NEEDS[type] }, [a, b] = await Promise.all([world([{ ...thing, at: [0, 0] }]), world([{ ...thing, at: [31.7, -18.4], yaw: 37 }], { x: 31.7, z: -18.4, yaw: 37 * PI / 180 }, ['high'])]);
      assert.deepEqual([...a.wrong, ...b.wrong], [], type); if (type !== 'hill' && type !== 'mound') near(a, b, type); // those lie on a grid of their own, see terrain.test.js
      assert.ok(abs(a.area - b.area) < 0.5, `${type}: ${a.area} or ${b.area} square metres of ground`);
    }
  });
}
