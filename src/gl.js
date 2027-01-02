// The little WebGL 2 every drawing module shares.
import { SURFACE_COUNT } from './look.js';
import { BONE_COUNT } from './bones.js';

/** Fixed places, the same in every program: uniform blocks and texture units. A shader names its samplers like this and needs no more. */
export const BLOCK = { Frame: 0, Surfaces: 1, Bones: 2, LastBones: 3, Shadows: 4, Rings: 5, Photo: 6 };
export const UNIT = {
  uDetail: 0, uArt: 1, uShadow: 2, uEnv: 3, uClouds: 4,
  uEarly: 6, uDepth: 7, // early.js: normal and motion, depth
  uShade: 8, uMirror: 9, uShafts: 10, // ao.js, water.js, fog.js
  uScene: 11, uGlow: 12, uBlurred: 13, // the picture before any finishing, bloom.js, blur.js
  uShadowRaw: 14, // the shadow map again, as plain depth
  uWork: 15, // for what a pass needs only while it runs
  // for photo/ alone; no shader may read more than 16 of all these
  uFine: 5, uHeight: 16, // bake.js
  uProbe: 17, uBounce: 18, uBefore: 19, uLens: 20, uAir: 21, // probe.js, bounce.js, steady.js, lens.js, and what fog.js or smoke.js need
  uSpare: 22, uSpare2: 23, // like uWork
  uSunlit: 24, // sun.js
  uAround: 25, uRise: 26, // around.js
};
export const VERTEX_SIZE = 28; // bytes: position 3 x f32, normal 4 x i8, uv 2 x u16, colour 3 x u8 and shade u8, ids 4 x u8 (surface, bone, second bone, its share)

/** GLSL every shader may paste after its #version line. */
export const BLOCKS = `
layout(std140) uniform Frame {
  mat4 uViewProj;
  mat4 uLastViewProj; // of the picture before; the same as uViewProj after the camera jumped
  vec4 uEye;       // xyz; w: seconds since the start
  vec4 uRight;     // from the middle of the picture to its right edge, 1 m in front of the eye; w: seconds the last picture stood
  vec4 uUp;        // the same to its upper edge; w: near plane
  vec4 uAhead;     // the way the camera looks; w: far plane
  vec4 uSun;       // direction towards the sun; how high the ground lies under the bike
  vec4 uSunColor;  // linear, times its power; w: exposure
  vec4 uFog;       // linear colour of the haze at the horizon; w: strength of the sky light
  vec4 uSize;      // of the main picture: width, height, 1 / width, 1 / height
};
layout(std140) uniform Surfaces { vec4 uSurface[${SURFACE_COUNT * 3}]; };
layout(std140) uniform Bones { vec4 uBone[${BONE_COUNT * 3}]; };
layout(std140) uniform LastBones { vec4 uLastBone[${BONE_COUNT * 3}]; }; // of the picture before
/** From a value of the depth texture to metres along uAhead, and the way from the eye through a point of the picture (0..1): eye + rayOf * distanceOf is the world. */
float distanceOf(float depth) { return uUp.w * uAhead.w / (uAhead.w - depth * (uAhead.w - uUp.w)); }
vec3 rayOf(vec2 uv) { return uAhead.xyz + uRight.xyz * (uv.x * 2. - 1.) + uUp.xyz * (uv.y * 2. - 1.); }
`;
export const FRAME_FLOATS = 64;

const waiting = new WeakMap(); // programs whose result nobody has asked for yet, per context: { now, late }, both lists of what asks

/**
 * Compiles a program; the driver works on all of them side by side until finish() or the first use() asks for the result.
 * kept: names of what the vertex shader hands over that is to be kept in a buffer.
 * late: one that takes seconds, for which finish() does not wait; until `done` something else has to do in its place. In a browser that cannot tell when it is ready it is like any other.
 * use() binds it; `at` then holds its own uniforms by name. The shared blocks and texture units are set already.
 */
export function program(gl, vertex, fragment, { kept, late } = {}) {
  const p = gl.createProgram(), at = {}, parallel = gl.getExtension('KHR_parallel_shader_compile');
  const shaders = [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].map(([type, code]) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, code); gl.attachShader(p, s);
    return s;
  });
  if (kept) gl.transformFeedbackVaryings(p, kept, gl.INTERLEAVED_ATTRIBS);
  const compile = () => { shaders.forEach((s) => gl.compileShader(s)); gl.linkProgram(p); };
  if (!waiting.has(gl)) waiting.set(gl, { now: new Set(), late: new Set() });
  late &&= !!parallel;
  const list = waiting.get(gl)[late ? 'late' : 'now'];
  let done = false;
  function ready() {
    list.delete(ready);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`shader: ${shaders.map((s) => gl.getShaderInfoLog(s)).join('')}${gl.getProgramInfoLog(p)}`);
    done = true;
    shaders.forEach((s) => gl.deleteShader(s));
    gl.useProgram(p);
    for (const [name, slot] of Object.entries(BLOCK)) { const i = gl.getUniformBlockIndex(p, name); if (i !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, i, slot); }
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) {
      const name = gl.getActiveUniform(p, i).name.replace('[0]', ''), where = gl.getUniformLocation(p, name);
      if (!where) continue; // it lives in a block
      if (name in UNIT) gl.uniform1i(where, UNIT[name]); else at[name] = where;
    }
  }
  list.add(ready);
  if (late) Object.assign(ready, { begin: compile, there: () => gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR) }); else compile();
  return { at, get done() { return done; }, use() { if (list.has(ready)) ready(); gl.useProgram(p); }, delete() { list.delete(ready); gl.deleteProgram(p); } };
}
/** Begins with the late programs; call it once after all others are made, so that those go first. */
export const begin = (gl) => waiting.get(gl)?.late.forEach((ready) => ready.begin());
/** Waits for every program under way but the late ones, so that a broken one shows at the start and none makes the first pictures wait. */
export const finish = (gl) => waiting.get(gl)?.now.forEach((ready) => ready());
/** Whether the late ones are ready too, all of them; from then on they are `done`. Does not wait. Throws if one is broken, after it took the others. */
export function complete(gl) {
  const { late } = waiting.get(gl) ?? { late: [] };
  if (![...late].every((ready) => ready.there())) return false;
  let broken;
  late.forEach((ready) => { try { ready(); } catch (error) { broken ??= error; } });
  if (broken) throw broken;
  return true;
}

/** One triangle over the whole target; `vUv` runs from 0 to 1. */
export const SCREEN_VS = `#version 300 es
out vec2 vUv;
void main() { vUv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(vUv * 2. - 1., 0., 1.); }`;
const nothing = new WeakMap(); // an empty vertex array per context
/** A program over the whole target: `in vec2 vUv` runs from 0 to 1. draw() uses it on what is bound; set its own uniforms after use(). Depth is neither tested nor written. options: of program(). */
export function screen(gl, fragment, options) {
  const own = program(gl, SCREEN_VS, `#version 300 es\nprecision highp float; precision highp int; precision highp sampler2DShadow; precision highp sampler2DArrayShadow; precision highp sampler2DArray;\nin vec2 vUv;\n${fragment}`, options);
  if (!nothing.has(gl)) nothing.set(gl, gl.createVertexArray());
  return { ...own, get done() { return own.done; }, draw() {
    own.use();
    gl.bindVertexArray(nothing.get(gl));
    gl.disable(gl.DEPTH_TEST);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
  } };
}

/**
 * A picture to draw into, whose textures stay on their units. colours: [[unit, format, how many levels if more than one: the caller fills them], ...], depth: [unit, format] or nothing.
 * resize(w, h) before the first bind(); bind() also sets the viewport. textures: the colours, then the depth.
 */
export function target(gl, colours, depth) {
  const buffer = gl.createFramebuffer(), all = [...colours.map(([unit, format, levels = 1], i) => [unit, format, gl.COLOR_ATTACHMENT0 + i, gl.LINEAR, levels]), ...(depth ? [[...depth, gl.DEPTH_ATTACHMENT, gl.NEAREST, 1]] : [])];
  let textures = [];
  const own = {
    width: 0, height: 0, buffer, get textures() { return textures; },
    resize(width, height) {
      width = Math.max(1, Math.round(width)); height = Math.max(1, Math.round(height));
      if (own.width === width && own.height === height) return;
      Object.assign(own, { width, height });
      textures.forEach((t) => gl.deleteTexture(t));
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      textures = all.map(([unit, format, place, filter, levels]) => {
        const t = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texStorage2D(gl.TEXTURE_2D, Math.min(levels, 1 + Math.floor(Math.log2(Math.max(width, height)))), format, width, height);
        for (const [name, value] of [['MIN_FILTER', levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : filter], ['MAG_FILTER', filter], ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${name}`], value);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, place, gl.TEXTURE_2D, t, 0);
        return t;
      });
      gl.drawBuffers(colours.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
    bind() { gl.bindFramebuffer(gl.FRAMEBUFFER, buffer); gl.viewport(0, 0, own.width, own.height); },
  };
  return own;
}

/** sRGB hex -> linear [r, g, b]. */
export const linear = (hex) => [hex >> 16, (hex >> 8) & 255, hex & 255].map((v) => { v /= 255; return v < 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
