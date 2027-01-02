import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FRAME_FLOATS } from '../src/gl.js';
import { turn } from '../src/photo/probe.js';

// From the table of cube maps in the OpenGL ES specification: side, s and t (0 to 1) where a direction is read.
function read([x, y, z]) {
  const a = Math.abs(x), b = Math.abs(y), c = Math.abs(z);
  const [side, s, t, m] = a > b && a > c ? [x > 0 ? 0 : 1, x > 0 ? -z : z, -y, a] : b > c ? [y > 0 ? 2 : 3, x, y > 0 ? z : -z, b] : [z > 0 ? 4 : 5, z > 0 ? x : -x, -y, c];
  return { side, s: (s / m + 1) / 2, t: (t / m + 1) / 2 };
}

test('what each side of the cube shows is where the card looks for it', () => {
  const frame = new Float32Array(FRAME_FLOATS), eye = [3, 1, -7];
  frame.set(eye, 32); frame[43] = 0.12; frame[47] = 900;
  for (const way of [[2, 0.3, -0.5], [-2, 0.4, 1.1], [0.3, 2, 0.7], [-0.6, -2, 0.9], [0.2, 0.8, 2], [-1.2, 0.1, -2]]) {
    const { side, s, t } = read(way), m = (turn(frame, side), frame);
    const [x, y, z, w] = [0, 1, 2, 3].map((row) => m[12 + row] + way.reduce((sum, v, k) => sum + m[k * 4 + row] * (v + eye[k]), 0));
    assert.ok(Math.abs((x / w + 1) / 2 - s) < 1e-5 && Math.abs((y / w + 1) / 2 - t) < 1e-5, `side ${side}`);
    const d = (z / w + 1) / 2;
    assert.ok(Math.abs(0.12 * 900 / (900 - d * (900 - 0.12)) - 2) < 1e-3, `depth of side ${side}`); // distanceOf() in gl.js; all lie 2 m ahead
  }
});
