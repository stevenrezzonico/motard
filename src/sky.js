// The sky: its colour in any direction, the same sky as light and reflections, and drawing it behind everything.
import { BLOCKS, UNIT, program } from './gl.js';
import { GRADE_GLSL } from './grade.js';
import { GLARE, SKY_POWER, SUN } from './look.js';
import { CLOUDS_GLSL, startClouds } from './clouds.js';
import { startClouds as startPhotoClouds } from './photo/clouds.js';

const vec = (v) => `vec3(${v.map((x) => x.toFixed(5)).join()})`;
const DIM = SKY_POWER < 1 ? ` * ${SKY_POWER}` : ''; // what is lit by it
const LODS = 4; // the reflections: a cube map whose mip levels 1 to 4 get blurrier

// The air as two flat layers, which has a closed form, so no texture and no texels: clear air above, whose molecules scatter blue most,
// and low haze in the colour of the fog. Optical depth straight up for red, green and blue; ozone only swallows.
const AIR = [0.029, 0.095, 0.255], OZONE = [0.008, 0.028, 0.002], HAZE = 0.085, POWER = 15 * SKY_POWER;
const AGAIN = [0.05, 0.18, 0.45]; // light that is scattered more than once, against once
const sunMass = 1 / (SUN.y + 0.025 * Math.exp(-11 * SUN.y)); // the air the sunlight comes through, as `mass` below
const once = AIR.map((t, i) => POWER * 3 / (16 * Math.PI) * t * Math.exp(-(t + OZONE[i]) * sunMass));

/** vec3 skyColor(vec3 d, float disc): linear light from the unit direction d; disc: how bright the sun itself is. Needs BLOCKS. */
const skyOf = (photo) => `${CLOUDS_GLSL}
vec3 skyColor(vec3 d, float disc) {
  float up = max(d.y, 0.), mass = 1. / (up + .025 * exp(-11. * up)); // the air on the way: 1 straight up, 40 at the horizon
  vec3 off = d - uSun.xyz, thick = ${vec(AIR)} * (mass - ${sunMass.toFixed(5)});
  thick += step(abs(thick), vec3(1e-3)) * 2e-3; // as high as the sun it is 0 / 0
  float turn = dot(off, off), cosine = 1. - turn * .5, clear = exp(-${photo ? 0.1 : HAZE} / (up + .021)); // the haze lies so low that the way through it grows faster
  float ahead = max(1. - .9 * turn, 0.); ahead *= ahead;
  vec3 c = (${vec(once)} * cosine * cosine + ${vec(once.map((v, i) => v * (1 + AGAIN[i] / 0.75)))}) * mass * (1. - exp(-thick)) / thick;
  c = mix(uFog.rgb${photo ? ' * mix(vec3(1), vec3(1.33, 1.08, 1.07), smoothstep(0., .06, up))' : ''}, c${photo ? ' * vec3(.88, 1., 1.)' : ''}, clear);
  vec4 cloud = clouds(d);
  c = mix(c, cloud.rgb, cloud.a);
  // round the sun: the haze scatters mostly forwards; then the glare, and the disc of half a degree
  return c + ${GLARE} * ((1. - clear) * 1.7 * ahead * ahead + ${photo ? '.0008 / (turn + .00006) + .012 / (turn + .03)' : '.004 / (turn + .0003)'} + disc * (1. - cloud.a) * (1. - smoothstep(1.5e-5, 3.5e-5, turn)));
}`;
/** The same for every profile but photo. */
export const SKY_GLSL = skyOf(false);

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
const VS = (declare, way) => `#version 300 es
${BLOCKS}${declare}
out vec3 vDir;
void main() {
  vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.;
  gl_Position = vec4(p, .99997, 1.);
  ${way}
}`;
const SCREEN_VS = ({ photo }) => VS('', `mat4 rows = transpose(uViewProj); // the camera's own axes, so nothing needs inverting
  vec3 x = rows[0].xyz, y = rows[1].xyz;
  ${photo ? 'vDir = cross(y - rows[3].xyz * p.y, x - rows[3].xyz * p.x) * sign(dot(cross(y, x), rows[3].xyz)); // what lies in both planes: true for a picture that is moved aside too, see photo/steady.js' : 'vDir = rows[3].xyz + x * p.x / dot(x, x) + y * p.y / dot(y, y);'}`);
const FACE_VS = VS(`
uniform int uFace;
const mat3 FACES[6] = mat3[](mat3(0, 0, -1, 0, -1, 0, 1, 0, 0), mat3(0, 0, 1, 0, -1, 0, -1, 0, 0), mat3(1, 0, 0, 0, 0, 1, 0, 1, 0),
  mat3(1, 0, 0, 0, 0, -1, 0, -1, 0), mat3(1, 0, 0, 0, -1, 0, 0, 0, 1), mat3(-1, 0, 0, 0, -1, 0, 0, 0, -1));`, 'vDir = FACES[uFace] * vec3(p, 1.);');

const SKY_FS = ({ hdr, photo }) => `#version 300 es
precision highp float;
${BLOCKS}${skyOf(photo)}${hdr ? '' : GRADE_GLSL}
in vec3 vDir; out vec4 o;
void main() {
  vec3 d = normalize(vDir);
  d.y = max(d.y, 0.); // past the end of the land the screen shows the haze
  vec3 c = skyColor(d, 500.);
  float noise = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5; // hides the steps of the colour format
  o = vec4(${hdr ? 'c + c * noise * vec3(.0156, .0156, .0312)' : 'grade(c) + noise / 255.'}, 1.);
}`;
// What the reflections see: the sky without the sun, which every surface adds itself, with its shadow; and below it a sunlit lot.
// What the clouds and the warmer haze of photo add is taken off again: every material was tuned by this light.
const SCENE_FS = ({ photo }) => `#version 300 es
precision highp float;
${BLOCKS}${skyOf(photo)}
uniform float uTexel;
in vec3 vDir; out vec4 o;
float below(float y) { return clamp(.5 - y / uTexel * .4, 0., 1.); } // with a soft edge
void main() {
  vec3 d = normalize(vDir), under = d + uSun.xyz;
  float bearing = atan(d.z, d.x) / 6.2831853, facing = dot(normalize(d.xz), normalize(uSun.xz)), lit = .5 - .5 * facing;
  vec3 asphalt = vec3(.155, .143, .125) * (1. + .9 * pow(max(facing, 0.), 6.) * exp(5. * min(d.y, 0.)));
  asphalt *= mix(vec3(.3, .36, .48), vec3(1.), smoothstep(0., .2, dot(under, under))); // away from the sun lies one's own shadow
  float house = fract(sin(floor(bearing * 25.) * 12.9898) * 43758.5453), roof = house > .5 ? .02 + .04 * house : 0.;
  vec3 waves = sin(bearing * 6.2831853 * vec3(9, 23, 41) + vec3(0, 1, 2)); // whole numbers, so that the ends meet
  float crowns = .015 + dot(waves, vec3(.005, .004, .003));
  vec3 c = min(skyColor(d, 0.), 2.)${photo ? ' * vec3(.85, .92, .98)' : ''};
  c = mix(c, mix(vec3(.12, .14, .17), vec3(.5, .45, .38), lit)${DIM}, below(d.y - roof));
  c = mix(c, mix(vec3(.06, .07, .07), vec3(.1, .12, .07), lit)${DIM}, below(d.y - crowns));
  o = vec4(mix(c, asphalt${DIM}, below(d.y)), 1.);
}`;
// Averages the sky over the GGX lobe seen head-on, reading blurrier mip levels where the samples lie further apart. At roughness 1 that is exactly the cosine lobe of diffuse light.
const BLUR_FS = `#version 300 es
precision highp float;
uniform highp samplerCube uEnv;
uniform float uRough, uCount, uSide;
in vec3 vDir; out vec4 o;
void main() {
  vec3 n = normalize(vDir), x = normalize(cross(abs(n.y) < .9 ? vec3(0, 1, 0) : vec3(1, 0, 0), n)), y = cross(n, x), sum = vec3(0);
  float a = uRough * uRough, total = 0.;
  for (float i = .5; i < uCount; i++) {
    float u = i / uCount, q = 1. / (1. - u + a * a * u), up = (1. - u - a * a * u) * q, turn = i * 2.39996;
    if (up <= 0.) break;
    vec3 l = n * up + (x * cos(turn) + y * sin(turn)) * sqrt(1. - up * up);
    sum += textureLod(uEnv, l, log2(a * q * uSide * sqrt(6. / uCount)) + .5).rgb * up; total += up;
  }
  o = vec4(sum / total, 1.);
}`;

/**
 * The sky, to draw after everything solid. bake(): once before the first picture; it makes the clouds and the reflections and leaves them bound to their
 * units for good. The three uniform blocks must be bound before; the viewport is not put back.
 */
export function createSky(gl, quality) {
  // shortcut: without half-float targets reflections stop at white and lose the sun's glint; every WebGL 2 computer has them
  const half = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'), format = half ? gl.RGBA16F : gl.RGBA8;
  const side = quality.fine > 1 ? 256 : 128, empty = gl.createVertexArray();
  const clouds = (quality.photo ? startPhotoClouds : startClouds)(gl, quality), sky = program(gl, SCREEN_VS(quality), SKY_FS(quality)), scene = program(gl, FACE_VS, SCENE_FS(quality)), blur = program(gl, FACE_VS, BLUR_FS);
  const cube = (levels) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, t); gl.texStorage2D(gl.TEXTURE_CUBE_MAP, levels, format, side, side);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    return t;
  };
  const faces = (cube, level, { at }) => {
    gl.viewport(0, 0, side >> level, side >> level);
    for (let i = 0; i < 6; i++) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, cube, level);
      gl.uniform1i(at.uFace, i); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  };
  return {
    bake() {
      clouds();
      const target = gl.createFramebuffer();
      gl.bindVertexArray(empty);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.activeTexture(gl.TEXTURE0 + UNIT.uEnv);
      const env = cube(LODS + 1), sharp = cube(Math.log2(side) + 1);
      scene.use();
      gl.uniform1f(scene.at.uTexel, 1 / side);
      faces(env, 0, scene); faces(sharp, 0, scene);
      gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
      blur.use();
      gl.uniform1f(blur.at.uSide, side);
      for (let level = 1; level <= LODS; level++) {
        gl.uniform1f(blur.at.uRough, 1 - Math.sqrt(1 - level / LODS)); // the inverse of envSpecular's choice of level
        gl.uniform1f(blur.at.uCount, 32 << level); // the wider the lobe the more samples, on ever fewer pixels
        faces(env, level, blur);
      }
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, env);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(target); gl.deleteTexture(sharp); scene.delete(); blur.delete();
    },
    draw() {
      sky.use();
      gl.bindVertexArray(empty);
      gl.disable(gl.CULL_FACE); // the picture in the puddles is drawn with front and back swapped
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.CULL_FACE);
    },
  };
}
