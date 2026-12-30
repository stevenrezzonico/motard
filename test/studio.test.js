import test from 'node:test';
import assert from 'node:assert/strict';
import { createBikeModel } from '../src/bike.js';
import { createCamera } from '../src/camera.js';
import { LIVERY, PARTS } from '../src/livery.js';
import { fitParts } from '../src/parts.js';
import { createBike } from '../src/physics.js';
import { PROFILES } from '../src/quality.js';
import { createStudio, hit, place, posed } from '../src/studio.js';
import { createCones } from '../src/world.js';

const parts = {}, model = createBikeModel(), cones = createCones(), ART = ['stripes', 'line', 'end', 'field', 'number', 'name', 'letters', 'lamp']; // the headlight is on no more than the masks (styles.test.js)
model.update(createBike(), 0);
fitParts(parts, model, cones, PROFILES.high, true);
const seen = posed(parts.movers), { mesh: { indices, owners }, at } = seen, X = 0, Z = -66; // where the bike stands

test('every part has a shape one can click on, or is a drawing on one', () => {
  const mean = (t, k) => (at[indices[t * 3] * 3 + k] + at[indices[t * 3 + 1] * 3 + k] + at[indices[t * 3 + 2] * 3 + k]) / 3;
  for (const part of PARTS) {
    const own = [...owners.keys()].filter((t) => PARTS[owners[t] - 1] === part), some = own.filter((_, i) => i % Math.ceil(own.length / 300) === 0);
    if (ART.includes(part)) { assert.equal(own.length, 0, part); continue; }
    assert.ok(own.length, `${part} has no shape`);
    const free = some.some((t) => { // seen from outside, from the side or from ahead, behind or above
      const p = [mean(t, 0), mean(t, 1), mean(t, 2)];
      return [[3, 0.3, 0], [-3, 0.3, 0], [2, 0.8, 2], [-2, 0.8, 2], [2, 0.8, -2], [-2, 0.8, -2], [0, 3, 0.5]].some((d) => hit(seen, [p[0] + d[0], p[1] + d[1], p[2] + d[2]], d.map((v) => -v)) === part);
    });
    assert.ok(free, `${part} cannot be clicked`);
  }
});

test('where a part lies: one of each side in the middle, a drawing where it is drawn', () => {
  const tyres = place(seen, 'tyres'), front = place(seen, 'frontRim');
  assert.ok(Math.abs(tyres.x - X) < 0.02 && Math.abs(tyres.z - Z) < 0.1 && tyres.size > 0.9, JSON.stringify(tyres));
  assert.ok(front.z > Z + 0.5 && front.size > 0.2 && front.size < 0.4, JSON.stringify(front));
  for (const part of ART) assert.ok(place(seen, part).size > 0.1, part);
});

test('a click finds what the camera sees there, from wherever it looks', () => {
  const { camera } = createCamera(), scene = { camera, movers: parts.movers, repaint() {}, bare() {}, stand(at, middle, turn, up, far, fov) {
    camera.position.set(middle[0] + Math.sin(turn) * Math.cos(up) * far, middle[1] + Math.sin(up) * far, middle[2] + Math.cos(turn) * Math.cos(up) * far);
    camera.fov = fov; camera.aspect = 1.8; camera.lookAt({ x: middle[0], y: middle[1], z: middle[2] }); camera.update();
  } }, studio = createStudio(scene, model);
  studio.show(true);
  for (const part of ['shroud', 'plate', 'frontRim', 'can', 'swingarm']) {
    studio.look([part]);
    for (let i = 0; i < 200; i++) studio.draw(1 / 60, 0);
    // the corners of the part's triangles, put on the picture: most of what a click there finds is the part itself
    const v = new Float32Array(3), m = camera.viewProj.elements; let own = 0, all = 0;
    for (let t = 0; t < owners.length; t += 7) if (PARTS[owners[t] - 1] === part) {
      for (let k = 0; k < 3; k++) v[k] = (at[indices[t * 3] * 3 + k] + at[indices[t * 3 + 1] * 3 + k] + at[indices[t * 3 + 2] * 3 + k]) / 3;
      const w = m[3] * v[0] + m[7] * v[1] + m[11] * v[2] + m[15], x = (m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12]) / w, y = (m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13]) / w;
      assert.ok(Math.abs(x) < 1 && Math.abs(y) < 1, `${part} is on the picture`);
      all++; own += studio.pick((x + 1) / 2, (1 - y) / 2) === part;
    }
    assert.ok(own / all > 0.4, `${part}: ${own} of ${all}`);
  }
  assert.equal(studio.pick(0.01, 0.01), undefined, 'the sky');
});

test('a part lights up for a moment and keeps its own colour', async () => {
  const painted = [], scene = { movers: parts.movers, bare() {}, repaint: () => painted.push(LIVERY.paint.tank) }, own = LIVERY.paint;
  createStudio(scene, model).flash(['tank']);
  assert.ok(painted.length === 1 && painted[0] > 0 && LIVERY.paint === own);
  await new Promise((r) => setTimeout(r, 400));
  assert.deepEqual(painted.slice(1), [undefined]);
});
