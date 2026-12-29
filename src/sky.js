// The sky: its colour in any direction, the same sky as light and reflections, and drawing it behind everything.
import { BLOCKS, UNIT, linear, program } from './gl.js';
import { FOG, SUN } from './look.js';
import { createClouds } from './textures.js';

const vec = (v) => `vec3(${v.map((x) => x.toFixed(5)).join()})`, rgb = (hex) => vec(linear(hex));
const SIZE = 128, LODS = 4; // the reflections: a cube map of 128 pixels a side, mip levels down to 8

/** vec3 skyColor(vec3 d): linear light from the unit direction d. */
export const SKY_GLSL = `
uniform mediump sampler2D uClouds;
vec3 skyColor(vec3 d) {
  float up = max(d.y, 0.), glow = log2(max(dot(d, ${vec(SUN.toArray())}), 1e-4)); // its powers are the sun, its glare and the haze round it
  vec3 c = mix(${rgb(FOG)}, ${rgb(0x86b2d8)}, smoothstep(0., .2, up));
  c = mix(c, ${rgb(0x3a78bd)}, smoothstep(.12, .85, up));
  vec2 uv = vec2(d.x, -d.z) / (up + .2) * .1;
  float puff = texture(uClouds, uv).r * .62 + texture(uClouds, uv * 2.7 + vec2(.3, -.3)).r * .38;
  float cover = smoothstep(.5, .74, puff) * smoothstep(.02, .22, up);
  c = mix(c, mix(vec3(.72, .77, .84), vec3(1.05, 1.03, 1.), smoothstep(.55, .8, puff)), cover * .85);
  c += vec3(1., .86, .62) * dot(exp2(glow * vec3(1400., 60., 8.)), vec3(14., .25, .14));
  return mix(${rgb(0x6d6a65)}, c, smoothstep(-.06, 0., d.y));
}`;

/**
 * The sky as light on a surface. Multiply both by the strength of the sky light (uFog.w) and the surface's own.
 * envDiffuse(n): irradiance / pi, so times albedo. envSpecular(r, rough): the reflection blurred for that roughness, so times the
 * Fresnel part. Give it the roughness (not squared) and, as three.js does, r = normalize(mix(reflect(-v, n), n, rough^4)).
 */
export const ENV_GLSL = `
uniform mediump samplerCube uEnv;
vec3 envDiffuse(vec3 n) { return textureLod(uEnv, n, ${LODS}.).rgb; }
vec3 envSpecular(vec3 r, float rough) { return textureLod(uEnv, r, ${LODS}. * rough * (2. - rough)).rgb; }
`;

// One triangle over the whole target, just nearer than the far plane so it passes the depth test wherever nothing else was drawn.
const VS = `#version 300 es
${BLOCKS}
uniform int uFace; // of the cube map while baking, then -1: the screen
out vec3 vDir;
const mat3 FACES[6] = mat3[](mat3(0, 0, -1, 0, -1, 0, 1, 0, 0), mat3(0, 0, 1, 0, -1, 0, -1, 0, 0), mat3(1, 0, 0, 0, 0, 1, 0, 1, 0),
  mat3(1, 0, 0, 0, 0, -1, 0, -1, 0), mat3(1, 0, 0, 0, -1, 0, 0, 0, 1), mat3(-1, 0, 0, 0, -1, 0, 0, 0, -1));
void main() {
  vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.;
  gl_Position = vec4(p, .99997, 1.);
  mat4 rows = transpose(uViewProj); // the camera's own axes, so nothing needs inverting
  vec3 x = rows[0].xyz, y = rows[1].xyz;
  vDir = uFace < 0 ? rows[3].xyz + x * p.x / dot(x, x) + y * p.y / dot(y, y) : FACES[uFace] * vec3(p, 1.);
}`;
// On the screen the sky is not tone-mapped, only sRGB-coded; none of its colours reach the straight part of that curve.
const SKY_FS = `#version 300 es
precision highp float;
${SKY_GLSL}
uniform highp int uFace;
in vec3 vDir; out vec4 o;
void main() {
  vec3 d = normalize(vDir);
  if (uFace < 0) d.y = max(d.y, 0.); // past the end of the land the screen shows the haze; only the reflections need a dark ground
  vec3 c = skyColor(d);
  o = vec4(uFace < 0 ? pow(c, vec3(1. / 2.4)) * 1.055 - .055 : c, 1.);
}`;
// Averages the sky over the GGX lobe seen head-on, reading blurrier mip levels where the samples lie further apart.
const BLUR_FS = `#version 300 es
precision highp float;
uniform highp samplerCube uEnv;
uniform float uRough, uCount;
in vec3 vDir; out vec4 o;
void main() {
  vec3 n = normalize(vDir), x = normalize(cross(abs(n.y) < .9 ? vec3(0, 1, 0) : vec3(1, 0, 0), n)), y = cross(n, x), sum = vec3(0);
  float a = uRough * uRough, total = 0.;
  for (float i = .5; i < uCount; i++) {
    float u = i / uCount, q = 1. / (1. - u + a * a * u), up = (1. - u - a * a * u) * q, turn = i * 2.39996;
    if (up <= 0.) break;
    vec3 l = n * up + (x * cos(turn) + y * sin(turn)) * sqrt(1. - up * up);
    sum += textureLod(uEnv, l, log2(a * q * ${SIZE}. * sqrt(6. / uCount)) + .5).rgb * up; total += up;
  }
  o = vec4(sum / total, 1.);
}`;

/**
 * Bakes the reflections and returns the sky, to draw after everything solid. Leaves the clouds and the reflections bound to their
 * units for good. The three uniform blocks must be bound before; the viewport is not put back.
 */
export function createSky(gl) {
  // shortcut: without half-float targets reflections stop at white and lose the sun's glint; every WebGL 2 computer has them
  const half = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'), format = half ? gl.RGBA16F : gl.RGBA8;
  const { size, data } = createClouds(), empty = gl.createVertexArray(), target = gl.createFramebuffer();
  const texture = (unit, kind, levels, format, side) => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(kind, t); gl.texStorage2D(kind, levels, format, side, side);
    gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    return t;
  };
  texture(UNIT.uClouds, gl.TEXTURE_2D, Math.log2(size) + 1, gl.R8, size);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, size, size, gl.RED, gl.UNSIGNED_BYTE, data);
  gl.generateMipmap(gl.TEXTURE_2D);

  gl.bindVertexArray(empty);
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  const faces = (cube, level, { at }) => {
    gl.viewport(0, 0, SIZE >> level, SIZE >> level);
    for (let i = 0; i < 6; i++) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, cube, level);
      gl.uniform1i(at.uFace, i); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  };
  const env = texture(UNIT.uEnv, gl.TEXTURE_CUBE_MAP, LODS + 1, format, SIZE), sharp = texture(UNIT.uEnv, gl.TEXTURE_CUBE_MAP, Math.log2(SIZE) + 1, format, SIZE);
  const sky = program(gl, VS, SKY_FS);
  faces(env, 0, sky); faces(sharp, 0, sky);
  gl.uniform1i(sky.at.uFace, -1);
  gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
  const blur = program(gl, VS, BLUR_FS);
  for (let level = 1; level <= LODS; level++) {
    gl.uniform1f(blur.at.uRough, 1 - Math.sqrt(1 - level / LODS)); // the inverse of envSpecular's choice of level
    gl.uniform1f(blur.at.uCount, 32 << level); // the wider the lobe the more samples, on ever fewer pixels
    faces(env, level, blur);
  }
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, env);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(target); gl.deleteTexture(sharp); gl.deleteProgram(blur.program);
  return {
    draw() { gl.useProgram(sky.program); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); },
  };
}
