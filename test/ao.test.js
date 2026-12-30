import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createShade } from '../src/ao.js';
import { UNIT } from '../src/gl.js';
import { PROFILES } from '../src/quality.js';

test('the blur reads the shade just drawn, whatever other passes left on the scratch unit', () => {
  const held = new Map(), units = {}, seen = [];
  let unit, buffer;
  const own = {
    TEXTURE0: 0, TEXTURE_2D: 'flat', COLOR_ATTACHMENT0: 0, createTexture: () => ({}), createFramebuffer: () => ({}), createProgram: () => ({}), getProgramParameter: (p, what) => what === 'LINK_STATUS',
    activeTexture: (u) => { unit = u; }, bindTexture: (kind, t) => { units[unit] = t; }, bindFramebuffer: (kind, b) => { buffer = b; },
    framebufferTexture2D: (kind, place, flat, t) => held.set(buffer, t), drawArrays: () => seen.push([held.get(buffer), units[UNIT.uWork], units[UNIT.uShade]]),
  };
  const gl = new Proxy(own, { get: (o, name) => o[name] ?? (/^[A-Z]/.test(name) ? name : () => ({})) }), shade = createShade(gl, PROFILES.high);
  shade.resize(640, 360);
  units[UNIT.uWork] = 'the depth of the mirror';
  shade.draw();
  const [[raw], [smooth, read, shown]] = seen;
  assert.equal(seen.length, 2);
  assert.equal(read, raw);
  assert.equal(shown, smooth);
  assert.notEqual(raw, smooth);
});
