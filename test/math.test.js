import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, Quaternion, Matrix4, hypot } from '../src/math.js';

const near = (a, b, text) => { assert.equal(a.length, b.length); a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-12, `${text}: ${a} is not ${b}`)); };
const V = (...a) => new Vector3(...a), Q = (x, y, z, angle) => new Quaternion().setFromAxisAngle(V(x, y, z).normalize(), angle);
const spot = V(3, -2, 5), turn = Q(1, 2, -0.5, 1.1), stretch = V(2, 0.5, 3), local = V(0.3, -0.7, 1.2);

test('hypot is Math.hypot to the last bit: the ride depends on it', () => {
  for (let i = 0; i < 20000; i++) { const a = Math.sin(i) * 10 ** (i % 7 - 3), b = Math.cos(i * 1.7) * 10 ** (i % 5 - 2); assert.equal(hypot(a, b), Math.hypot(a, b)); }
  assert.deepEqual([hypot(0, 0), hypot(-0, -3), hypot(NaN, 1)], [0, 3, NaN]);
});

test('compose stretches along the local axes, then turns, then moves', () => {
  near(local.clone().applyMatrix4(new Matrix4().compose(spot, turn, stretch)).toArray(), local.clone().multiply(stretch).applyQuaternion(turn).add(spot).toArray(), 'stretch');
  near(local.clone().applyMatrix4(new Matrix4().compose(spot, turn, 2)).toArray(), local.clone().multiplyScalar(2).applyQuaternion(turn).add(spot).toArray(), 'one number');
  near(new Quaternion().setFromRotationMatrix(new Matrix4().compose(spot, turn)).toArray(), turn.toArray(), 'and back');
});

test('multiply applies the right-hand matrix first, and invert undoes a stretched one', () => {
  const a = new Matrix4().compose(spot, turn, stretch), b = new Matrix4().compose(V(-1, 0, 2), Q(0, 1, 0, 2), V(1, -2, 0.1));
  near(local.clone().applyMatrix4(new Matrix4().multiplyMatrices(a, b)).toArray(), local.clone().applyMatrix4(b).applyMatrix4(a).toArray(), 'order');
  const one = [...new Matrix4().elements];
  near([...new Matrix4().copy(a).invert().multiply(a).elements], one, 'inverse');
  near([...new Matrix4().copy(b).invert().premultiply(b).elements], one, 'inverse of a mirrored one');
});

test('perspective puts the near plane at -1, the far plane at 1 and the edges of the view at the edges of the screen', () => {
  const { elements: e } = new Matrix4().makePerspective(60, 1.5, 0.12, 900), up = Math.tan(Math.PI / 6);
  const screen = (x, y, z) => { const w = e[11] * z + e[15]; return [(e[0] * x + e[8] * z) / w, (e[5] * y + e[9] * z) / w, (e[10] * z + e[14]) / w]; };
  near(screen(0, 0, -0.12), [0, 0, -1], 'near'); near(screen(1.5 * up * 900, up * 900, -900), [1, 1, 1], 'far corner');
});

test('rotations: one vector onto another, also the opposite one, and halfway between two', () => {
  for (const to of [V(1, 2, 3).normalize(), V(0, -1, 0), V(0, 1, 0)]) near(V(0, 1, 0).applyQuaternion(new Quaternion().setFromUnitVectors(V(0, 1, 0), to)).toArray(), to.toArray(), 'onto');
  near(Q(0, 0, 1, 0.2).slerp(Q(0, 0, 1, 1.4), 0.5).toArray(), Q(0, 0, 1, 0.8).toArray(), 'halfway');
});
