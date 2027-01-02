import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBikeModel } from '../src/bike.js';
import { Builder } from '../src/builder.js';
import { addCones } from '../src/cones.js';
import { EARLY_GLSL } from '../src/early.js';
import { UNIT } from '../src/gl.js';
import { surfaceData } from '../src/look.js';
import { addPlayground } from '../src/playground.js';
import { PROFILES } from '../src/quality.js';
import { SHARES, earlyShaders, shadowShaders, surfaceShaders } from '../src/shaders.js';

const found = (code, pattern) => [...code.matchAll(pattern)].map((m) => m.slice(1).join(' '));
const all = Object.entries(PROFILES).flatMap(([name, quality]) => [
  ...[...(quality.photo ? Object.keys(SHARES).map((share) => ({ share })) : [{}]), { cut: true }, { mark: true }, ...(quality.mirror ? [{ mirrored: true }, { mirrored: true, cut: true }] : [])].map((o) => [`${name} surface ${JSON.stringify(o)}`, surfaceShaders(quality, o)]),
  ...[{}, { cut: true }].flatMap((o) => [[`${name} shadow ${JSON.stringify(o)}`, shadowShaders(quality, o)], [`${name} early ${JSON.stringify(o)}`, earlyShaders(quality, o)]]),
]);

test('in photo each solid triangle is drawn by one of the shaders that share them, whole', () => {
  const table = surfaceData(), takes = Object.entries(SHARES).map(([name, when]) => [name, new Function('aIds', 's', 'extra', `return ${when.replace(/(\d)u\b/g, '$1')}`)]); // GLSL, but JavaScript too
  const read = (add, drawn) => {
    const g = Builder();
    add(g, PROFILES.ultra);
    const { vertices, indices, solids } = g.mesh(), ids = new Uint8Array(vertices), seen = new Map();
    const by = (i) => {
      const surface = ids[i * 28 + 24], bone = ids[i * 28 + 25], key = surface << 8 | bone;
      if (!seen.has(key)) { const own = takes.filter(([, take]) => take({ y: bone }, surface * 3, { w: table[surface * 12 + 11] })).map(([name]) => name); assert.ok(own.length === 1 && drawn.includes(own[0]), `surface ${surface} on bone ${bone}: ${own}`); seen.set(key, own[0]); }
      return seen.get(key);
    };
    for (let i = 0; i < solids; i += 3) { const name = by(indices[i]); assert.ok(name === by(indices[i + 1]) && name === by(indices[i + 2]), `triangle ${i / 3}`); }
    return new Set(seen.values());
  };
  assert.deepEqual([...read((g, quality) => { createBikeModel().add(g, quality); addCones(g, [0, 1]); }, ['ride', 'stone'])].sort(), ['ride', 'stone']); // what the renderer draws the movers with
  assert.deepEqual([...read(addPlayground, ['stone', 'yard', 'ground'])].sort(), ['ground', 'stone', 'yard']);
});

test('every shader starts with its version line', () => {
  for (const [name, pair] of all) for (const code of pair) assert.ok(code.startsWith('#version 300 es\n'), name);
});

test('what the vertex shader hands over is what the fragment shader takes', () => {
  const list = (code, way) => found(code, new RegExp(`(?:^|; |\n)((?:flat |centroid )?)${way} (?:mediump )?(\\w+) (v[^;]+);`, 'g')).sort();
  for (const [name, [vs, fs]] of all) if (!name.includes('shadow {}')) assert.deepEqual(list(vs, 'out'), list(fs, 'in'), name);
});

test('a normal without length never becomes 0 / 0, which the occlusion and the glow would blow up to a white ball', () => {
  for (const [name, [, fs]] of all) assert.doesNotMatch(fs, /normalize\(v[A-Z]/, name);
  assert.match(EARLY_GLSL, /packNormal\(vec3 n\) { n \/= max\(/);
});

test('textures have a unit of their own, at most 16 in one shader; the only other uniform is the cascade being drawn', () => {
  for (const [name, pair] of all) for (const code of pair) {
    const own = found(code, /^\s*uniform (?:\w+ )*?(\w+) (\w+(?:, \w+)*);/gm), samplers = own.filter((u) => u.startsWith('sampler') || u.includes('ampler'));
    for (const u of own) {
      const [type, ...names] = u.split(/[ ,]+/);
      if (type.includes('ampler')) for (const n of names) assert.ok(n in UNIT, `${name}: ${n}`); else assert.equal(u, 'int uCascade', name);
    }
    assert.ok(samplers.length <= 16, name);
  }
  assert.equal(new Set(Object.values(UNIT)).size, Object.keys(UNIT).length);
  assert.ok(Math.max(...Object.values(UNIT)) < 32);
});

test('attributes sit where the renderer binds them', () => {
  const places = { aPos: '0', aNormal: '1', aOut: '1', aUv: '2', aColor: '3', aIds: '4' };
  for (const [name, [vs]] of all) for (const u of found(vs, /layout\(location = (\d)\) in \w+ (\w+);/g)) { const [at, what] = u.split(' '); assert.equal(at, places[what], name); }
});

test('inside a branch no texture is read with automatic derivatives: Direct3D would run both sides', () => {
  for (const [name, [, fs]] of all.filter(([n]) => n.includes('surface'))) {
    const main = fs.slice(fs.indexOf('void main()')), first = main.search(/\n  if \(vMore/);
    assert.ok(first > 0, name);
    assert.doesNotMatch(main.slice(first), /\btexture\(|dFd[xy]|fwidth/, name);
    for (const hook of ['soak', 'groundLook', 'sunlight']) { // they run inside branches
      const at = fs.search(new RegExp(`(?:void|float) ${hook}\\(`));
      if (at < 0) continue;
      const body = fs.slice(at, fs.indexOf('\n}', at) + 2);
      assert.doesNotMatch(body, /\btexture\(|dFd[xy]|fwidth/, `${name}: ${hook}`);
    }
  }
});
