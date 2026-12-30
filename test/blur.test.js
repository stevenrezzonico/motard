import test from 'node:test';
import assert from 'node:assert/strict';
import { straighten } from '../src/blur.js';
import { bones, setBone, BONE } from '../src/bones.js';
import { HUB_FRONT, HUB_REAR } from '../src/fit.js';
import { Matrix4, Quaternion, Vector3 } from '../src/math.js';

test('a wheel comes from where its present way points, however far it turned', () => {
  const axle = new Vector3(1, 0, 0), lean = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.6), q = new Quaternion();
  for (const [bone, hub] of [[BONE.rear, HUB_REAR], [BONE.front, HUB_FRONT]]) for (const angle of [0.3, 1.2, 3, -1.2]) {
    const middle = new Vector3(5, 0.31, -7), step = new Vector3(0.1, 0, 0.35);
    const pose = (at, spin) => { q.copy(lean).multiply(new Quaternion().setFromAxisAngle(axle, spin)); const h = new Vector3(hub.x, hub.y, hub.z).applyQuaternion(q); return new Matrix4().compose(at.clone().sub(h), q.clone()); };
    const at = (rows, p) => [0, 4, 8].map((i) => rows[bone * 12 + i] * p.x + rows[bone * 12 + i + 1] * p.y + rows[bone * 12 + i + 2] * p.z + rows[bone * 12 + i + 3]);
    setBone(bone, pose(middle.clone().sub(step), 2 - angle));
    const last = new Float32Array(bones);
    setBone(bone, pose(middle, 2));
    straighten(last);
    const rim = new Vector3(hub.x + 0.05, hub.y + 0.2, hub.z + 0.1), now = at(bones, rim), then = at(last, rim);
    const out = new Vector3(...now).sub(middle), turn = axle.clone().applyQuaternion(lean).cross(out).multiplyScalar(angle).add(step);
    ['x', 'y', 'z'].forEach((k, i) => assert.ok(Math.abs(now[i] - then[i] - turn[k]) < 1e-4, `${bone} ${angle}: ${now[i] - then[i]} instead of ${turn[k]}`));
  }
});
