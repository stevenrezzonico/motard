import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SURFACE_VS, SURFACE_FS, SHADOW_VS, SHADOW_FS } from '../src/shaders.js';
import { UNIT } from '../src/gl.js';

const all = { SURFACE_VS, SURFACE_FS, SHADOW_VS, SHADOW_FS };
const found = (code, pattern) => [...code.matchAll(pattern)].map((m) => m.slice(1).join(' '));

test('every shader starts with its version line', () => {
  for (const [name, code] of Object.entries(all)) assert.ok(code.startsWith('#version 300 es\n'), name);
});

test('what the vertex shader hands over is what the fragment shader takes', () => {
  const list = (code, way) => found(code, new RegExp(`^((?:flat )?)${way} (?:mediump )?(\\w+) (v[^;]+);`, 'gm')).sort();
  assert.ok(list(SURFACE_VS, 'out').length > 4);
  assert.deepEqual(list(SURFACE_VS, 'out'), list(SURFACE_FS, 'in'));
});

test('the renderer sets no uniforms, so each one is a texture with a unit of its own', () => {
  for (const code of Object.values(all)) for (const u of found(code, /^uniform (?:\w+ )*(\w+ \w+);/gm)) {
    const [type, name] = u.split(' ');
    assert.match(type, /^sampler/, u); assert.ok(name in UNIT, u);
  }
});

test('attributes sit where the renderer binds them', () => {
  const at = (code) => found(code, /layout\(location = (\d)\) in \w+ (\w+);/g).sort();
  assert.deepEqual(at(SURFACE_VS), ['0 aPos', '1 aNormal', '2 aUv', '3 aColor', '4 aIds']);
  assert.deepEqual(at(SHADOW_VS), ['0 aPos', '4 aIds']);
});

test('inside a branch no texture is read with automatic derivatives: Direct3D would run both sides', () => {
  const main = SURFACE_FS.slice(SURFACE_FS.indexOf('void main()')), first = main.indexOf('if (');
  assert.ok(first > 0);
  assert.doesNotMatch(main.slice(first), /\btexture\(|dFd[xy]|fwidth/);
});
