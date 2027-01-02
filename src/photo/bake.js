// Makes the surfaces of recipes.js on the graphics card at the start: from height, tone and roughness to what the surface shader reads.
import { UNIT, screen } from '../gl.js';
import { DETAIL, strongest } from '../look.js';
import { NOISE_GLSL } from './noise.js';
import { RECIPES } from './recipes.js';

// Two texture arrays hold them all, as a shader may read only 16 textures. uFine: surfaces of 2048 texels a side, 22 MB each. uHeight, 1024 a side, 5.6 MB a layer: first the relief of all surfaces, two in a layer, then the surfaces that are content with 1024.
const LARGE = 2048, SMALL = 1024, SMALLS = 100; // from this number on a place is one in uHeight
const NAMES = Object.keys(RECIPES), side = (name) => RECIPES[name].side ?? LARGE, large = NAMES.filter((name) => side(name) === LARGE), small = NAMES.filter((name) => side(name) === SMALL), RELIEFS = NAMES.length + 1 >> 1;
/** The place of each surface: its layer in uFine, or SMALLS more than its layer in uHeight. */
export const FINE = Object.fromEntries([...large.map((name, i) => [name, i]), ...small.map((name, i) => [name, SMALLS + RELIEFS + i])]);
/** The height of a surface in GLSL, by its name; for one that is none of DETAIL, others have heightAt(). */
export const heightOf = (name, at, dx, dy) => { const i = NAMES.indexOf(name); return `textureGrad(uHeight, vec3(${at}, ${i >> 1}), ${dx}, ${dy}).${i % 2 ? 'b' : 'r'}`; };
/** Megabytes of graphics memory for all of them, with their smaller copies. */
export const MEGABYTES = (large.length * LARGE ** 2 + (RELIEFS + small.length) * SMALL ** 2) * 4 * 4 / 3 / 2 ** 20;

/** A number per layer as GLSL of `layer`: a chain of questions, which Direct3D works out faster than it reads a table, and leaves away where the layer is a plain number. */
const chain = (value, other) => `(${Object.entries(DETAIL).map(([name, i]) => [value(name), i]).filter(([v]) => v !== undefined && +v !== other).map(([v, i]) => `layer == ${i}. ? ${v} : `).join('')}${other}${Number.isInteger(other) ? '.' : ''})`;
const bumps = (name) => (strongest(DETAIL[name]) || 0) ** 2; // a surface without bumps of its own says nothing
/**
 * All take `at`, a place in tiles, and dx, dy, how far that moves from one pixel to the next; they may be read in a branch.
 * vec4 detailAt(vec2 at, float layer, vec2 dx, vec2 dy): what uDetail holds there, from the sharper texture if it has this surface: R tone, GB tilt, A roughness with the bumps counted in: see opened() in surface.js.
 * vec2 reliefAt(the same): x the height, 0 to 1 the highest; y how much of the sky a place sees past the bumps round it. (1, 1) where there is no recipe.
 * float heightAt(the same): the first of them alone.
 * vec2 sunk(vec2 at, float layer, vec3 ray, vec2 dx, vec2 dy): where a look from the ray's end meets the relief, which lies below the mesh. Read everything else there, with the same dx and dy. ray: towards the eye, x along U, y along V, z off the surface, as Spot.rayIn; x and y times 0 to 1 flatten the relief, to fade it out.
 * float sunOn(vec2 at, float layer, vec3 sun, vec2 dx, vec2 dy): how much of the sun the relief lets through to such a place, 0 to 1. sun: as the ray, Spot.sunIn.
 * float deepOf(float layer): from the lowest to the highest place, as a share of the tile; 0 where there is no recipe or it is `flat`. sunk() and sunOn() take up to eight reads each: for near places of coarse layers only.
 */
export const FINE_GLSL = `
uniform sampler2DArray uFine, uHeight;
float placeOf(float layer) { return ${chain((name) => FINE[name]?.toFixed(1), -1)}; }
float reliefOf(float layer) { return ${chain((name) => (RECIPES[name] ? NAMES.indexOf(name).toFixed(1) : undefined), -1)}; }
float deepOf(float layer) { return ${chain((name) => RECIPES[name] && !RECIPES[name].flat ? (RECIPES[name].deep / 1000 / RECIPES[name].tile).toFixed(6) : undefined, 0)}; }
float steepOf(float layer) { return ${chain((name) => RECIPES[name]?.steep?.toFixed(3), 1)}; }
float bumpsOf(float layer) { return ${chain((name) => bumps(name).toFixed(4), 0)}; }
float scatterOf(float layer) { return ${chain((name) => (RECIPES[name]?.scatter ?? { asphalt: 1, concrete: 2, grass: 1 }[name])?.toFixed(1), 0)}; }
vec4 detailAt(vec2 at, float layer, vec2 dx, vec2 dy) {
  float i = placeOf(layer);
  vec4 d;
  if (i < 0.) d = textureGrad(uDetail, vec3(at, layer), dx, dy); // with ? : Direct3D would read all three
  else if (i < ${SMALLS}.) d = textureGrad(uFine, vec3(at, i), dx, dy);
  else d = textureGrad(uHeight, vec3(at, i - ${SMALLS}.), dx, dy);
  d.yz = (d.yz - .5) * steepOf(layer) + .5;
  return d;
}
vec2 reliefAt(vec2 at, float layer, vec2 dx, vec2 dy) {
  float i = reliefOf(layer);
  if (i < 0.) return vec2(1);
  vec4 two = textureGrad(uHeight, vec3(at, floor(i * .5)), dx, dy);
  return fract(i * .5) == 0. ? two.xy : two.zw;
}
float heightAt(vec2 at, float layer, vec2 dx, vec2 dy) { return reliefAt(at, layer, dx, dy).x; }
float levelOf(vec2 dx, vec2 dy) { return ${Math.log2(SMALL)}. + .25 * log2(max(dot(dx, dx) * dot(dy, dy), 1e-24)); }
float heightIn(vec2 at, float i, float level) { vec4 two = textureLod(uHeight, vec3(at, floor(i * .5)), level); return fract(i * .5) == 0. ? two.x : two.z; }
vec2 sunk(vec2 at, float layer, vec3 ray, vec2 dx, vec2 dy) {
  float i = reliefOf(layer);
  vec2 way = ray.xy * (deepOf(layer) / max(ray.z, .15));
  float level = levelOf(dx, dy), above = 0., under = 0.;
  for (int k = 1; k < 9; k++) { // down in eight steps, then straight between the last two
    float down = float(k) * .125;
    under = heightIn(at - way * down, i, level) + down - 1.;
    if (under > 0.) return at - way * (down - .125 * under / (under + above));
    above = -under;
  }
  return at - way;
}
float sunOn(vec2 at, float layer, vec3 sun, vec2 dx, vec2 dy) {
  float i = reliefOf(layer);
  vec2 way = sun.xy * (deepOf(layer) / max(sun.z, .1));
  float level = levelOf(dx, dy), own = heightIn(at, i, level) + .02, free = 1.;
  for (int k = 1; k < 6; k++) { float up = (1. - own) * float(k) * .2; free = min(free, 1. - (heightIn(at + way * up, i, level) - own - up) * 9.); }
  return max(free, 0.);
}`;

// From a recipe's numbers to what can be averaged: tone as light, tilt, roughness^4 + (the strongest bump any surface gives this layer * tilt)^2.
const PACK_FS = `
uniform highp sampler2D uWork;
uniform vec3 uSlope; // from one texel's height to the next to a slope; that strongest bump, squared; 1 for a sheet with holes
out vec4 field;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy), last = textureSize(uWork, 0) - 1;
  vec4 own = texelFetch(uWork, at, 0);
  #define H(x, y) texelFetch(uWork, (at + ivec2(x, y)) & last, 0).r
  vec2 tilt = vec2(H(-1, 0) - H(1, 0), H(0, -1) - H(0, 1)) * uSlope.x;
  tilt *= inversesqrt(dot(tilt, tilt) + 1.);
  own.b *= own.b;
  field = vec4(pow(own.g, 2.2), tilt, uSlope.z > 0. ? own.a : own.b * own.b + uSlope.y * dot(tilt, tilt));
}`;
// One size of it as it is kept. Averaged before the roots are taken, or what is rough and glossy by turns would grow too smooth with the distance, and sparkle.
const KEEP_FS = `
uniform highp sampler2D uSpare;
uniform vec3 uKept; // which size; the steepest tilt that fits; 1 for a sheet with holes
out vec4 o;
void main() {
  vec4 f = texelFetch(uSpare, ivec2(gl_FragCoord.xy), int(uKept.x));
  o = vec4(pow(f.x, 1. / 2.2), f.yz / uKept.y * .5 + .5, uKept.z > 0. ? f.w : sqrt(sqrt(f.w)));
}`;
// The height, and how much of the sky is left between the highest slopes on eight sides, each looked for at three distances.
const RELIEF_FS = `
uniform highp sampler2D uWork;
uniform float uDeep; // from height to tiles
out vec4 o;
void main() {
  float own = textureLod(uWork, vUv, 0.).r, open = 0.;
  for (int k = 0; k < 8; k++) {
    float turn = float(k) * .7854, steep = 0., far = 1.6 / ${SMALL}.;
    for (int j = 0; j < 3; j++) { steep = max(steep, (textureLod(uWork, vUv + far * vec2(cos(turn), sin(turn)), 0.).r - own) * uDeep / far); far *= 3.; turn += .26; }
    open += .125 / (1. + steep * steep);
  }
  o = vec4(own, open, own, open);
}`;

/** What draws a recipe. One of several parts is drawn a part after the other: as one program Direct3D would compile for seconds. */
function painter(gl, { glsl, cut }) {
  const parts = [glsl].flat().map((code) => screen(gl, `${NOISE_GLSL}${code}\nout vec4 o;\nvoid main() { o = recipe(vUv); }`, { late: !cut })); // the simple shaders need those with holes
  return { draw() { for (const p of parts) p.draw(); }, delete() { for (const p of parts) p.delete(); } };
}

/** Starts the shaders. The function it returns makes one surface at each call, which takes the card some 10 to 40 ms, and returns true once all are there, in both textures on their units for good: call it between pictures; it does not put the viewport back. smooth(target, made): how textures are to be read; made: their smaller copies are there already. */
export function startBake(gl, smooth) {
  const pack = screen(gl, PACK_FS), keep = screen(gl, KEEP_FS), relief = screen(gl, RELIEF_FS), recipes = Object.fromEntries(NAMES.map((name) => [name, painter(gl, RECIPES[name])]));
  function* work() {
    const spare = [], buffer = gl.createFramebuffer(), into = (texture) => { gl.bindFramebuffer(gl.FRAMEBUFFER, buffer); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0); };
    const make = (unit, type, format, size, levels, layers) => {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(type, t);
      if (layers) gl.texStorage3D(type, levels, format, size, size, layers); else { gl.texStorage2D(type, levels, format, size, size); spare.push(t); }
      return t;
    };
    const fine = make(UNIT.uFine, gl.TEXTURE_2D_ARRAY, gl.RGBA8, LARGE, Math.log2(LARGE) + 1, large.length);
    smooth(gl.TEXTURE_2D_ARRAY, true);
    const height = make(UNIT.uHeight, gl.TEXTURE_2D_ARRAY, gl.RGBA8, SMALL, Math.log2(SMALL) + 1, RELIEFS + small.length);
    const bench = Object.fromEntries([LARGE, SMALL].map((size) => {
      const raw = make(UNIT.uWork, gl.TEXTURE_2D, gl.RGBA16F, size, 1);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      return [size, { raw, field: make(UNIT.uSpare, gl.TEXTURE_2D, gl.RGBA16F, size, Math.log2(size) + 1) }];
    }));
    const onto = (unit, texture) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, texture); };
    const brew = (name) => { // the recipe's own numbers
      const { raw } = bench[side(name)];
      into(raw);
      gl.viewport(0, 0, side(name), side(name));
      recipes[name].draw();
      onto(UNIT.uWork, raw);
    };
    const store = (name) => { // and from them the surface in all its sizes
      const { tile, deep, steep = 1, cut } = RECIPES[name], { field } = bench[side(name)], at = FINE[name];
      into(field);
      pack.use();
      gl.uniform3f(pack.at.uSlope, deep * side(name) / (2000 * tile), bumps(name), cut ? 1 : 0);
      pack.draw();
      onto(UNIT.uSpare, field);
      gl.generateMipmap(gl.TEXTURE_2D);
      keep.use();
      for (let level = 0; side(name) >> level; level++) {
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, at < SMALLS ? fine : height, level, at % SMALLS);
        gl.viewport(0, 0, side(name) >> level, side(name) >> level);
        gl.uniform3f(keep.at.uKept, level, steep, cut ? 1 : 0);
        keep.draw();
      }
    };
    for (const [i, name] of NAMES.entries()) {
      brew(name);
      if (side(name) === LARGE) store(name);
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, height, 0, i >> 1);
      gl.viewport(0, 0, SMALL, SMALL);
      gl.colorMask(i % 2 === 0, i % 2 === 0, i % 2 > 0, i % 2 > 0);
      relief.use();
      gl.uniform1f(relief.at.uDeep, RECIPES[name].deep / 1000 / RECIPES[name].tile);
      relief.draw();
      gl.colorMask(true, true, true, true);
      yield;
    }
    gl.activeTexture(gl.TEXTURE0 + UNIT.uHeight); smooth(gl.TEXTURE_2D_ARRAY);
    for (const name of small) { brew(name); store(name); yield; } // after the smaller copies of the relief, which are made for the whole array
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(buffer); spare.forEach((t) => gl.deleteTexture(t));
    for (const p of [pack, keep, relief, ...Object.values(recipes)]) p.delete();
  }
  const surfaces = work();
  return () => surfaces.next().done;
}
