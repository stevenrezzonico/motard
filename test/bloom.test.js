// The bloom on a WebGL that keeps track of textures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBloom } from '../src/bloom.js';
import { UNIT } from '../src/gl.js';
import { PROFILES } from '../src/quality.js';

test('every size of the glow is drawn from its neighbour, never from itself, down and up again, and blending ends off', () => {
  for (const quality of Object.values(PROFILES).filter((q) => q.bloom)) {
    const units = {}, steps = [];
    let unit, into, blend = false, clamped = false;
    const own = {
      TEXTURE0: 0, shaderSource: (_, code) => { clamped ||= +code.match(/clamp\(litBeside\(.*?\), 0\., ([\d.e]+)\)/)?.[1] < 1e4; }, createTexture: () => ({}), createFramebuffer: () => ({}), getProgramParameter: (_, what) => what === 'LINK_STATUS',
      activeTexture: (u) => { unit = u; }, bindTexture: (_, t) => { units[unit] = t; }, texStorage2D: (_, levels, format, w) => { units[unit].width = w; },
      bindFramebuffer: (_, f) => { into = f; }, framebufferTexture2D: (a, b, c, t) => { into.texture = t; },
      enable: (what) => { blend ||= what === 'BLEND'; }, disable: (what) => { blend &&= what !== 'BLEND'; },
      drawArrays: () => steps.push([units[UNIT.uWork], into.texture, blend]),
    };
    const gl = new Proxy(own, { get: (o, name) => o[name] ?? (/^[A-Z]/.test(name) ? name : () => ({})) });
    const bloom = createBloom(gl, quality), n = quality.bloom;
    bloom.resize(1904, 992);
    bloom.draw();
    const sizes = Array.from({ length: n }, (_, i) => Math.round(1904 / ((quality.photo ? 4 : 2) << i)));
    assert.deepEqual(steps.map(([, to]) => to.width), [...sizes, quality.photo ? 1 : sizes[n - 1], ...sizes.slice(0, -1).reverse()]); // at the turn comes the glare of the sun, in `photo` the light of the whole picture
    steps.forEach(([from, to, added], i) => {
      assert.equal(added, i >= n);
      if (i && i !== n) { assert.notEqual(from, to); assert.equal(from.width, sizes[sizes.indexOf(to.width) + (i < n ? -1 : 1)]); }
    });
    assert.equal(units[UNIT.uGlow].width, sizes[0]);
    assert.equal(blend, false);
    assert.ok(clamped || quality.photo, 'one spark or one broken pixel would light up the whole picture'); // in `photo` lens.js sees to it
  }
});
