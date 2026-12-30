import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlur, straighten } from '../src/blur.js';
import { createSparks } from '../src/sparks.js';
import { bones, setBone, BONE } from '../src/bones.js';
import { HUB_FRONT, HUB_REAR } from '../src/fit.js';
import { Matrix4, Quaternion, Vector3 } from '../src/math.js';
import { PROFILES } from '../src/quality.js';

const codes = [], gl = new Proxy({ shaderSource: (_, code) => codes.push(code), getProgramParameter: () => true, getActiveUniform: () => ({ name: 'uDepth' }) }, { get: (own, name) => own[name] ?? (/^[A-Z]/.test(name) ? name : () => ({})) });
createBlur(gl, PROFILES.high); createSparks(gl, PROFILES.high);
const line = (what) => codes.map((c) => c.match(what)?.[1]).find(Boolean);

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
    const arc = new Function('uLastBone', 'uBone', 'i', 'vec3', 'dot', `return ${line(/float angle = (.*?);/)};`), row = (rows) => Array.from({ length: bone * 3 + 3 }, (_, i) => ({ x: rows[i * 4], y: rows[i * 4 + 1], z: rows[i * 4 + 2] }));
    const turned = arc(row(last), row(bones), bone * 3, (...a) => a, (a, b) => a.reduce((s, v, k) => s + v * b[k], 0));
    assert.ok(Math.abs(turned - angle) < 1e-4, `the shader turns the spokes by ${turned} instead of ${angle}`);
    const rim = new Vector3(hub.x + 0.05, hub.y + 0.2, hub.z + 0.1), now = at(bones, rim), then = at(last, rim);
    const out = new Vector3(...now).sub(middle), turn = axle.clone().applyQuaternion(lean).cross(out).multiplyScalar(angle).add(step);
    ['x', 'y', 'z'].forEach((k, i) => assert.ok(Math.abs(now[i] - then[i] - turn[k]) < 1e-4, `${bone} ${angle}: ${now[i] - then[i]} instead of ${turn[k]}`));
  }
});

test('the smeared picture never covers all, for the sparks are drawn as much brighter as it leaves them; a picture without time is not smeared', () => {
  const most = +line(/color \*= ([.\d]+); \/\/ the sharp/);
  assert.ok(most > 0.9 && most < 0.995, `${most}`);
  assert.ok(line(/(light \/= 1\. - textureLod\(uBlurred, uv, 0\.\)\.a;)/));
  const shown = new Function('uRight', 'uSize', 'pixels', 'min', 'max', 'length', `return ${line(/float shown\(vec2 pixels\) \{ return (.*?); \}/)};`), smeared = (dt) => shown({ w: dt }, { x: 1920 }, 30, Math.min, Math.max, (v) => v);
  assert.equal(smeared(0), 0);
  assert.ok(smeared(1 / 60) > 0.1 && smeared(1 / 60) <= 1.5, `${smeared(1 / 60)}`);
});
