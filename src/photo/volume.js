// Smoke, dust and mist as one body of air in `photo`: the puffs of smoke.js are laid into a grid of boxes that fills the part of the view they lie in, and every pixel looks through it step by step.
// So no puff can be told from the next, each part lies in the shade of the others and of the bike, and all of it throws a shadow.
import { HAZE_GLSL } from '../fog.js';
import { BLOCKS, SCREEN_VS, UNIT, program, screen, target } from '../gl.js';
import { SUN } from '../look.js';
import { Vector3 } from '../math.js';
import { SHADE_GLSL } from '../ao.js';
import { SHADOW_GLSL } from '../shadows.js';
import { ENV_GLSL } from '../sky.js';
import { NOISE_GLSL } from './noise.js';

const WIDE = 112, HIGH = 64, DEEP = 44, STEPS = 36; // boxes across, up and into the picture; looks along a ray
const NOISE = 64, TILE = 1.7; // texels and metres of the noise that tears it, before it repeats
const SHADE = 256; // texels a side of its shadow
const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler3D; precision highp sampler2DArray; precision highp sampler2DArrayShadow;\n';
const vec = (v) => `vec3(${v.toArray().map((x) => x.toFixed(5))})`, right = new Vector3(0, 1, 0).cross(SUN).normalize(), up = new Vector3().crossVectors(SUN, right);

// r: heaps of balls of three sizes, smaller ones on the larger; g: the same but finer; b, a: soft noise to push the others aside with.
const NOISE_FS = `${NOISE_GLSL}
uniform float uAt;
out vec4 o;
vec3 rnd(ivec3 c, int cells) { return rnd(c.xy, ivec2(cells), cells * 77 + (c.z + cells) % cells); }
float balls(vec3 p, int cells) {
  p *= float(cells);
  ivec3 c = ivec3(floor(p));
  float best = 1.;
  for (int k = 0; k < 27; k++) { ivec3 e = ivec3(k % 3, k / 3 % 3, k / 9) - 1; vec3 to = vec3(c + e) + rnd(c + e, cells) - p; best = min(best, dot(to, to)); }
  return 1. - sqrt(best);
}
vec3 soft(vec3 p, int cells) {
  p *= float(cells);
  ivec3 c = ivec3(floor(p));
  vec3 f = fract(p), sum = vec3(0);
  f = f * f * (3. - 2. * f);
  for (int k = 0; k < 8; k++) { ivec3 e = ivec3(k & 1, k >> 1 & 1, k >> 2); vec3 w = mix(1. - f, f, vec3(e)); sum += rnd(c + e, cells) * w.x * w.y * w.z; }
  return sum;
}
void main() {
  vec3 p = vec3(vUv, uAt), s = soft(p, 4) * .6 + soft(p, 9) * .28 + soft(p, 19) * .12, q = p + (s - .5) * .12;
  float a = balls(q, 3), b = balls(q, 7), c = balls(q, 15);
  o = vec4(a * .55 + b * .3 + c * .15, b * .5 + c * .3 + balls(q, 29) * .2, s.xy);
}`;

// aPlace: middle, radius; aLook: two random numbers, optical depth, age; aLight: how much of the sun and of the sky the others leave, kind, height of the ground.
const PUFF = `${HEAD}${BLOCKS}
layout(location = 0) in vec4 aPlace;
layout(location = 1) in vec4 aLook;
layout(location = 2) in vec4 aLight;
vec2 corner() { return vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; }`;
// One layer of the grid: uSlice is where it begins and ends, in metres ahead of the eye; uRect the part of the picture it fills, -1 to 1.
const LAYER_VS = `${PUFF}
uniform vec4 uRect; uniform vec2 uSlice;
out vec3 vOff; // from the middle of the puff, in its radii
flat out vec4 vWhat; // light as above, 1 for dust and -1 for mist, strength
flat out vec4 vSeed; // place in the noise, its level
float upto(float x) { x = clamp(x, -1., 1.); return x * (.9375 + x * x * (-.625 + .1875 * x * x)); } // the share of a puff that lies before x
void main() {
  vec3 way = aPlace.xyz - uEye.xyz;
  float z = dot(way, uAhead.xyz), at = (uSlice.x + uSlice.y) * .5, box = length(uRight.xyz) * (uRect.z - uRect.x) * at / ${WIDE}., r = max(aPlace.w, 1.2 * box), part = upto((uSlice.y - z) / r) - upto((uSlice.x - z) / r);
  gl_Position = vec4(2, 2, 2, 1);
  if (part <= 0.) return;
  vec3 x = normalize(uRight.xyz), y = normalize(uUp.xyz), flat3 = x * corner().x * r + y * corner().y * r;
  vOff = flat3 + uAhead.xyz * (at - z);
  vec2 p = vec2(dot(way + flat3, x) / length(uRight.xyz), dot(way + flat3, y) / length(uUp.xyz)) / at;
  gl_Position = vec4((p - uRect.xy) / (uRect.zw - uRect.xy) * 2. - 1., 0, 1);
  vWhat = vec4(max(aLight.x * 1.25 - .25, 0.), aLight.y, aLight.z == 2. ? 1. : aLight.z == 3. ? -1. : 0., part * aLook.z * aPlace.w * aPlace.w / (r * r * (uSlice.y - uSlice.x)));
  vOff /= r;
  vSeed = vec4(aLook.x * .5, aLook.y * .37, aLook.x * .85, max(log2(box / r * ${(0.3 * NOISE).toFixed(1)}), 0.));
}`;
const LAYER_FS = `${HEAD}
uniform sampler3D uAir;
in vec3 vOff; flat in vec4 vWhat, vSeed;
out vec4 o;
void main() {
  float inside = 1. - dot(vOff, vOff);
  float lump = textureLod(uAir, vOff * .3 + vSeed.xyz, vSeed.w).r; // it goes along with the puff, so the smoke rolls
  float there = clamp(inside * 1.5 - (1. - lump) * 1.1, 0., 1.);
  o = vec4(1, vWhat.xyz) * (vWhat.w * there * .8);
}`;

const VIEW = `
uniform sampler3D uAir, uWork;
uniform vec4 uRect; uniform vec2 uReach; // nearest and farthest of it, metres ahead of the eye
float layerOf(float z) { return log(z / uReach.x) / log(uReach.y / uReach.x); }
vec4 body(vec3 way) { float z = dot(way, uAhead.xyz); vec2 p = vec2(dot(way, uRight.xyz) / dot(uRight.xyz, uRight.xyz), dot(way, uUp.xyz) / dot(uUp.xyz, uUp.xyz)) / z; return textureLod(uWork, vec3((p - uRect.xy) / (uRect.zw - uRect.xy), layerOf(z)), 0.); }`;
const LOOK_FS = (quality, S) => `${HEAD}${BLOCKS}${ENV_GLSL}${SHADOW_GLSL({ ...quality, soft: 4 })}${HAZE_GLSL}${VIEW}
uniform highp sampler2D uDepth;
in vec2 vUv;
out vec4 color;
float hg(float c, float g) { float k = 1. + g * g - 2. * g * c; return (1. - g * g) / (12.566 * k * sqrt(k)); }
/** What the noise leaves of smoke that is \`thick\`: thin smoke is torn into wisps, dense smoke gets a crisp rim, and mist is nearly even. */
float torn(float thick, float noise, float mist) {
  noise = clamp(noise * 3. - .85, 0., 1.);
  return thick * mix(1.3 * smoothstep(0., .25, .19 * log2(1. + 8. * thick) + .1 - .7 * (1. - noise)), .3 + .7 * noise, mist);
}
void main() {
  color = vec4(0);
  vec2 ndc = vUv * 2. - 1.;
  if (any(lessThan(ndc, uRect.xy)) || any(greaterThan(ndc, uRect.zw))) discard;
  float solid = distanceOf(texelFetch(uDepth, ivec2(gl_FragCoord.xy * ${S.toFixed(1)}), 0).r), end = min(layerOf(solid), 1.), clear = 1., sum = 0., per = log(uReach.y / uReach.x);
  if (end <= 0.) discard;
  vec3 ray = rayOf(vUv), way = normalize(ray), total = vec3(0), drift = vec3(.5, .3, .12) * uEye.w;
  float ahead = dot(way, uSun.xyz), reach = length(ray), jitter = (float((int(gl_FragCoord.x) & 1) * 2 ^ (int(gl_FragCoord.y) & 1) * 3) + .5) / 4.;
  float one = hg(ahead, .68) + hg(ahead, -.2) * .2, more = hg(ahead, .3);
  vec3 above = envDiffuse(vec3(0, 1, 0)) * uFog.w, below = envDiffuse(vec3(0, -1, 0)) * uFog.w;
  vec2 grid = (ndc - uRect.xy) / (uRect.zw - uRect.xy);
  for (int i = 0; i < ${STEPS}; i++) {
    float from = float(i) * ${(1 / STEPS).toFixed(6)}, upto = min(from + ${(1 / STEPS).toFixed(6)}, end);
    if (from >= end || clear < .01) break;
    float w = mix(from, upto, jitter);
    vec4 v = textureLod(uWork, vec3(grid, w), 0.);
    if (v.x < .004) continue;
    float z = uReach.x * exp(per * w), step1 = z * per * (upto - from) * reach;
    vec3 off = ray * z, world = uEye.xyz + off, q = (world - drift) * ${(1 / TILE).toFixed(4)};
    float lod = log2(z * length(uUp.xyz) * uSize.w * ${(2 * S * NOISE / TILE).toFixed(1)});
    vec4 n = textureLod(uAir, q, max(lod, 0.));
    float kind = v.w / v.x, mist = max(-kind, 0.);
    vec3 push = (n.bar - vec3(.5, .5, .45)) * (.9 * smoothstep(0., .5, v.x) * (1. - .7 * mist)); // the smoke is taken from a place beside: that rolls its rim up
    v = body(off + push);
    float lump = n.r * .5 + .5 * textureLod(uAir, q * 3.1 + push * .6, max(lod + 1.63, 0.)).g, thick = torn(v.x, lump, mist);
    if (thick < .002) continue;
    vec4 s = body(off + push + uSun.xyz * .17);
    float side = torn(s.x, textureLod(uAir, q + uSun.xyz * ${(0.17 / TILE).toFixed(4)}, max(lod, 0.)).r, mist);
    vec3 at = sunPlace(world, 1);
    float sun = max(abs(at.x - .5), abs(at.y - .5)) < .49 ? shadowTap(at, 1, vec2(0)) : 1.;
    float deep = -log(max(v.y / v.x, .004)) + side * .7;
    vec3 tint = mix(vec3(.64, .78, 1.), vec3(.64, .5, .36), max(kind, 0.));
    vec3 light = uSunColor.rgb * sun * (one * exp(-deep) + more * exp(-.5 * deep) + .17 * exp(-.2 * deep) + .03) + mix(below, above, .8) * (.5 * v.z / v.x);
    light *= tint * mix(clamp(lump * 2., .5, 1.3), 1., mist); // the folds between the lumps are darker
    float part = (1. - exp(-thick * step1)) * clear;
    total += light * part; sum += part * z; clear -= part;
  }
  float cover = 1. - clear;
  if (cover < .002) discard;
  color = vec4(haze(total / cover, ray, sum / cover) * cover, cover);
}`;

// The looks of four neighbours start at different depths; together, each on its own side of an edge, they make one smooth picture.
const CALM_FS = (S) => `${HEAD}${BLOCKS}
uniform highp sampler2D uDepth, uSpare;
out vec4 color;
void main() {
  ivec2 here = ivec2(gl_FragCoord.xy), last = textureSize(uSpare, 0) - 1;
  float own = distanceOf(texelFetch(uDepth, here * ${S}, 0).r), all = 0.;
  color = vec4(0);
  for (int i = 0; i < 9; i++) {
    ivec2 o = ivec2(i % 3, i / 3) - 1, at = clamp(here + o, ivec2(0), last);
    float k = float((2 - abs(o.x)) * (2 - abs(o.y))) * max(1. - 8. * abs(distanceOf(texelFetch(uDepth, at * ${S}, 0).r) / own - 1.), 1e-3);
    color += texelFetch(uSpare, at, 0) * k; all += k;
  }
  color /= all;
}`;

// Its shadow: from the sun, r: how much lies there, g: the same times how far towards the sun.
const AXES = `const vec3 RIGHT = ${vec(right)}, UP = ${vec(up)}; uniform vec4 uMap; // the corner of the map along both, and its size`;
const SHADE_VS = `${PUFF}${AXES}
out vec2 vAt; flat out vec2 vWhat;
void main() {
  float r = max(aPlace.w, 2. * max(uMap.z, uMap.w) / ${SHADE}.);
  vAt = corner(); vWhat = vec2(1, dot(aPlace.xyz, uSun.xyz)) * .4 * aLook.z * aPlace.w * aPlace.w / (r * r);
  gl_Position = vec4((vec2(dot(aPlace.xyz, RIGHT), dot(aPlace.xyz, UP)) + vAt * r - uMap.xy) / uMap.zw * 2. - 1., 0, 1);
}`;
const SHADE_FS = `${HEAD}
in vec2 vAt; flat in vec2 vWhat; out vec4 o;
void main() { float k = max(1. - dot(vAt, vAt), 0.); o = vec4(vWhat * k * k, 0, 0); }`;
const CAST_FS = (quality) => `${BLOCKS}${ENV_GLSL}${SHADE_GLSL(quality)}${AXES}
uniform highp sampler2D uWork;
out vec4 color;
void main() {
  ivec2 here = ivec2(gl_FragCoord.xy);
  float depth = texelFetch(uDepth, here, 0).r;
  vec3 world = uEye.xyz + rayOf(vUv) * distanceOf(depth);
  vec2 at = (vec2(dot(world, RIGHT), dot(world, UP)) - uMap.xy) / uMap.zw, there = textureLod(uWork, at, 0.).rg;
  if (depth == 1. || there.r < .01 || at != clamp(at, 0., 1.)) discard;
  float before = clamp(there.g / there.r - dot(world, uSun.xyz) + .3, 0., 1.) * there.r;
  vec3 n = unpackNormal(texelFetch(uEarly, here, 0).xy), sky = envDiffuse(n) * uFog.w, sun = uSunColor.rgb * (.318 * max(dot(n, uSun.xyz), 0.) * texelFetch(uShade, here, 0).b);
  color = vec4((sky * (.7 + .3 * exp(-.5 * before)) + sun * exp(-.9 * before)) / (sky + sun), 1);
}`;

/** For smoke.js, which calls cast(), fill() and look() in this order. S: how many pixels of the picture, each way, one of `into` stands for. */
export function createVolume(gl, quality, S) {
  const layer = program(gl, LAYER_VS, LAYER_FS), look = program(gl, SCREEN_VS, LOOK_FS(quality, S)), calm = program(gl, SCREEN_VS, CALM_FS(S)), shade = program(gl, SHADE_VS, SHADE_FS), cast = screen(gl, CAST_FS(quality)), stir = screen(gl, NOISE_FS);
  const map = target(gl, [[UNIT.uWork, gl.RG16F]]), raw = target(gl, [[UNIT.uSpare, gl.RGBA16F]]), empty = gl.createVertexArray(), nothing = new Float32Array(4);
  map.resize(SHADE, SHADE);
  const solid = (unit, format, w, h, d, levels, wrap) => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_3D, t);
    gl.texStorage3D(gl.TEXTURE_3D, levels, format, w, h, d);
    for (const way of ['S', 'T', 'R']) gl.texParameteri(gl.TEXTURE_3D, gl[`TEXTURE_WRAP_${way}`], wrap);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return Array.from({ length: d }, (_, i) => {
      const buffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, i);
      return buffer;
    });
  };
  const noise = solid(UNIT.uAir, gl.RGBA8, NOISE, NOISE, NOISE, 7, gl.REPEAT);
  gl.viewport(0, 0, NOISE, NOISE);
  stir.use();
  noise.forEach((buffer, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, buffer); gl.uniform1f(stir.at.uAt, (i + 0.5) / NOISE); stir.draw(); gl.deleteFramebuffer(buffer); });
  stir.delete();
  gl.generateMipmap(gl.TEXTURE_3D);
  const layers = solid(UNIT.uWork, gl.RGBA16F, WIDE, HIGH, DEEP, 1, gl.CLAMP_TO_EDGE), grid = gl.getParameter(gl.TEXTURE_BINDING_3D);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  return {
    /** Lays `count` puffs, the instances of `vao`, into the grid. rect: the part of the picture they are in, -1 to 1: left, low, right, high; near, far: metres ahead of the eye. Adds to what is there, so blending is on and set back. */
    fill(vao, count, rect, near, far) {
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.viewport(0, 0, WIDE, HIGH);
      layer.use();
      gl.uniform4fv(layer.at.uRect, rect);
      gl.bindVertexArray(vao);
      for (let i = 0; i < DEEP; i++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, layers[i]);
        gl.clearBufferfv(gl.COLOR, 0, nothing);
        gl.uniform2f(layer.at.uSlice, near * (far / near) ** (i / DEEP), near * (far / near) ** ((i + 1) / DEEP));
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      }
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    },
    /** Looks through it, into the lower part of `into`, w x h. */
    look(rect, near, far, into, w, h) {
      raw.resize(w, h); raw.bind();
      gl.clearBufferfv(gl.COLOR, 0, nothing);
      gl.activeTexture(gl.TEXTURE0 + UNIT.uWork); gl.bindTexture(gl.TEXTURE_3D, grid);
      look.use();
      gl.uniform4fv(look.at.uRect, rect);
      gl.uniform2f(look.at.uReach, near, far);
      gl.bindVertexArray(empty);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      into.bind(); gl.viewport(0, 0, w, h);
      gl.activeTexture(gl.TEXTURE0 + UNIT.uSpare); gl.bindTexture(gl.TEXTURE_2D, raw.textures[0]);
      calm.use();
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    /** Darkens the picture in `bound` where it stands before the sun. area: the corner and the size of what the puffs cover as seen from the sun, along `right` and `up`. Leaves blending on and the depth test off, as fill() wants them. */
    cast(vao, count, area, bound) {
      map.bind();
      gl.clearBufferfv(gl.COLOR, 0, nothing);
      gl.blendFunc(gl.ONE, gl.ONE);
      shade.use();
      gl.uniform4fv(shade.at.uMap, area);
      gl.bindVertexArray(vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      gl.bindFramebuffer(gl.FRAMEBUFFER, bound);
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.activeTexture(gl.TEXTURE0 + UNIT.uWork); gl.bindTexture(gl.TEXTURE_2D, map.textures[0]);
      gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
      cast.use();
      gl.uniform4fv(cast.at.uMap, area);
      cast.draw();
      gl.disable(gl.DEPTH_TEST);
    },
    right, up, // along the two sides of the shadow, both square to the way of the sun
  };
}
