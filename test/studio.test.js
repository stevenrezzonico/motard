import test from 'node:test';
import assert from 'node:assert/strict';
import { createBikeModel } from '../src/bike.js';
import { createCamera } from '../src/camera.js';
import { BIKE, LIVERY, PARTS, RIDER, worn } from '../src/livery.js';
import { fitParts } from '../src/parts.js';
import { createBike } from '../src/physics.js';
import { PROFILES } from '../src/quality.js';
import { createStudio, hit, place, posed } from '../src/studio.js';
import { createCones } from '../src/world.js';

const parts = {}, model = createBikeModel(), cones = createCones(), ART = ['stripes', 'line', 'end', 'field', 'number', 'name', 'letters', 'lamp']; // the headlight is on no more than the masks (styles.test.js)
model.update(createBike(), 0);
fitParts(parts, model, cones, PROFILES.high, true);
const bike = posed(parts.movers), seen = bike, { mesh: { indices, owners }, at } = seen, X = 0, Z = -66; // where the bike stands
const sitting = createBikeModel(), names = (groups) => Object.values(groups).flatMap(Object.keys);
for (let i = 0; i < 90; i++) sitting.update(createBike(), 1 / 60);
const dressed = (shape) => { LIVERY.shape = shape; const fresh = {}; fitParts(fresh, sitting, cones, PROFILES.high); return posed(fresh.movers); };
const rider = dressed({}), CLOTHES = [{ helmet: 'enduro', top: 'tshirt', legs: 'jeans', hands: 'bare', feet: 'low' }, { helmet: 'open', top: 'hoodie', legs: 'shorts', hands: 'light', feet: 'high' }, { helmet: 'road', feet: 'high' }], others = CLOTHES.map(dressed);
LIVERY.shape = {}; model.update(createBike(), 0);

test('every part has a shape one can click on, or is a drawing on one', () => { for (const [seen, groups, shape] of [[bike, BIKE, {}], [rider, RIDER, {}], ...others.map((one, i) => [one, RIDER, CLOTHES[i]])]) {
  LIVERY.shape = shape; const list = names(groups).filter((part) => worn(part) && (part !== 'socks' || shape.legs === 'shorts')); LIVERY.shape = {};
  const { mesh: { indices, owners }, at } = seen;
  const mean = (t, k) => (at[indices[t * 3] * 3 + k] + at[indices[t * 3 + 1] * 3 + k] + at[indices[t * 3 + 2] * 3 + k]) / 3;
  for (const part of list) {
    const own = [...owners.keys()].filter((t) => PARTS[owners[t] - 1] === part), some = own.filter((_, i) => i % Math.ceil(own.length / 300) === 0);
    if (ART.includes(part)) { assert.equal(own.length, 0, part); continue; }
    assert.ok(own.length, `${part} has no shape`);
    const free = some.some((t) => { // seen from outside, from the side or from ahead, behind or above
      const p = [mean(t, 0), mean(t, 1), mean(t, 2)];
      return [[3, 0.3, 0], [-3, 0.3, 0], [2, 0.8, 2], [-2, 0.8, 2], [2, 0.8, -2], [-2, 0.8, -2], [0, 3, 0.5], [0, 1, 3], [0, 0.6, -3], [0, -1, 1]].some((d) => hit(seen, [p[0] + d[0], p[1] + d[1], p[2] + d[2]], d.map((v) => -v)) === part);
    });
    assert.ok(free, `${part} cannot be clicked`);
  }
} });

test('an arm and a leg are where both their bones have them, and the number on the back looks backwards', () => {
  const knee = place(rider, 'kneeSliders'), number = place(rider, 'backNumber'), { mesh: { indices, owners }, at } = rider; let gap = 0;
  for (let t = 0; t < owners.length; t++) if (['trousers', 'trouserStretch'].includes(PARTS[owners[t] - 1])) for (let k = 0; k < 3; k++) { // no triangle is torn where the bones change
    const [a, b] = [k, (k + 1) % 3].map((i) => indices[t * 3 + i] * 3);
    gap = Math.max(gap, Math.hypot(at[a] - at[b], at[a + 1] - at[b + 1], at[a + 2] - at[b + 2]));
  }
  assert.ok(gap < 0.12, `a side ${gap} m long`);
  assert.ok(Math.abs(knee.x - X) < 0.1 && knee.y > 0.3 && knee.y < 0.9, JSON.stringify(knee));
  assert.ok(number.out[2] < -0.5 && Math.abs(number.out[0]) < 0.2, JSON.stringify(number));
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
  studio.show('bike');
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
  studio.look(['skin']); studio.draw(1, 0); // there is none on a bike, nor under a race suit
  assert.ok(Object.values(camera.position).every(Number.isFinite));
});

test('a part lights up for a moment and keeps its own colour', async () => {
  const painted = [], scene = { movers: parts.movers, bare() {}, repaint: () => painted.push(LIVERY.paint.tank) }, own = LIVERY.paint;
  createStudio(scene, model).flash(['tank']);
  assert.ok(painted.length === 1 && painted[0] > 0 && LIVERY.paint === own);
  await new Promise((r) => setTimeout(r, 400));
  assert.deepEqual(painted.slice(1), [undefined]);
});
