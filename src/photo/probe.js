// What smooth things mirror besides the sky: the world round the bike in a cube of its own, drawn piece by piece, and what is in the picture itself.
import { BONE, bones } from '../bones.js';
import { BLOCK, BLOCKS, UNIT, screen, target } from '../gl.js';

const SIDE = 256, LODS = 4; // pixels a side; its levels get blurrier exactly as those of envSpecular() in sky.js
const AT = BONE.chassis * 3; // the cube goes with the bike, so that what moves with it, its shadow above all, stays in place in there

/**
 * vec3 reflected(vec3 world, vec3 way, float rough, vec3 sky): the light that comes from `way` to a surface of that roughness; sky: envSpecular() there, for where nothing else is. May run in a branch.
 * probed: how much of the last answer was not the sky, 0 to 1: there the ground is as bright as it is.
 * uProbe: the light, as envSpecular() has it, and 1 / metres from the middle of the cube. Needs EARLY_GLSL.
 */
export const PROBE_GLSL = `
uniform mediump samplerCube uProbe;
uniform highp sampler2D uBefore;
float probed = 0.;
/** How far a point lies behind what the picture shows there. */
float deep(vec4 p, out vec2 uv) { uv = p.xy / p.w * .5 + .5; return p.w - distanceOf(textureLod(uDepth, uv, 0.).r); }
/** What the ray meets within a metre, if the picture shows it: the light it sent in the picture before, and how sure that is. */
vec4 beside(vec3 world, vec3 way) {
  vec4 from = uViewProj * vec4(world, 1), along = uViewProj * vec4(way, 0);
  float t = .012, last, start = fract(52.9829 * fract(dot(gl_FragCoord.xy + 5.588 * mod(uTurn.x, 32.), vec2(.06711056, .00583715))));
  vec2 uv;
  bool met = false;
  for (int i = 0; i < 20 && !met; i++) {
    float s = (float(i) + start) * .05;
    last = t; t = .02 + s * s * 1.1;
    vec4 p = from + along * t;
    float d = deep(p, uv);
    if (p.w < uUp.w || max(abs(uv.x - .5), abs(uv.y - .5)) > .5) return vec4(0);
    met = d > .003 && d < .2 + 1.5 * (t - last);
  }
  if (!met) return vec4(0);
  for (int i = 0; i < 5; i++) { float m = (last + t) * .5; if (deep(from + along * m, uv) > .003) t = m; else last = m; }
  float behind = deep(from + along * t, uv); // it may have gone by behind
  vec2 rim = 1. - smoothstep(.42, .5, abs(uv - .5));
  return vec4(min(textureLod(uBefore, uv - textureLod(uEarly, uv, 0.).zw, 0.).rgb, 4.), rim.x * rim.y * (1. - smoothstep(.02, .2, behind)));
}
vec3 reflected(vec3 world, vec3 way, float rough, vec3 sky) {
  vec3 off = world - vec3(uBone[${AT}].w, uBone[${AT + 1}].w, uBone[${AT + 2}].w);
  float aside = length(off);
  probed = (1. - smoothstep(18., 30., aside)) * max(1. - smoothstep(1.8, 2.8, aside), 1. - smoothstep(.5, .7, rough)); // dry ground and walls gain nothing
  if (probed == 0.) return sky;
  way = normalize(way);
  // Follow the ray until it is as far from the middle of the cube as what the cube shows there.
  float far = 1. / max(textureLod(uProbe, way, 2.).a, 2e-3), gap = 0.;
  if (way.y < 0.) far = max(far - off.y / min(way.y, -.02), .05); // most likely level ground
  vec3 to = off + way * far;
  for (int i = 0; i < 3; i++) {
    float there = 1. / max(textureLod(uProbe, to, 2.).a, 2e-3), here = length(to);
    gap = (there - here) / max(there, here);
    far = max(far + there - here, .05);
    to = off + way * far;
  }
  probed *= 1. - smoothstep(.15, .4, abs(gap)); // behind a corner the cube knows nothing
  sky = mix(sky, textureLod(uProbe, to, ${LODS}. * rough * (2. - rough)).rgb, probed);
  if (aside < 1.8 && rough < .35) { // the bike and its rider are not in the cube
    vec4 own = beside(world, way);
    own.a *= 1. - smoothstep(.2, .35, rough);
    sky = mix(sky, own.rgb / uFog.w, own.a);
    probed = max(probed, own.a);
  }
  return sky;
}`;

// A side of the cube as the card wants it: which way in the world its s and its t run, and the way it looks.
const SIDES = [[0, 0, -1, 0, -1, 0, 1, 0, 0], [0, 0, 1, 0, -1, 0, -1, 0, 0], [1, 0, 0, 0, 0, 1, 0, 1, 0], [1, 0, 0, 0, 0, -1, 0, -1, 0], [1, 0, 0, 0, -1, 0, 0, 0, 1], [-1, 0, 0, 0, -1, 0, 0, 0, -1]];
/** Turns the camera of a Frame block to side i of a cube round its eye. */
export function turn(frame, i) {
  const side = SIDES[i], near = frame[43], far = frame[47], deep = (far + near) / (far - near);
  for (let k = 0; k < 3; k++) {
    const s = side[k], t = side[3 + k], ahead = side[6 + k], o = k * 4;
    frame[o] = s; frame[o + 1] = t; frame[o + 2] = deep * ahead; frame[o + 3] = ahead;
    frame[36 + k] = s; frame[40 + k] = t; frame[44 + k] = ahead;
  }
  for (let row = 0; row < 4; row++) frame[12 + row] = -(frame[row] * frame[32] + frame[4 + row] * frame[33] + frame[8 + row] * frame[34]);
  frame[14] -= 2 * far * near / (far - near);
}

// Half the size of what was drawn, so it is smooth. Every surface adds the sun itself: here it is cut off, as in sky.js.
const TAKE_FS = `${BLOCKS}
uniform highp sampler2D uWork, uSpare2;
out vec4 o;
void main() { o = vec4(min(textureLod(uWork, vUv, 0.).rgb, 2.), 1. / (distanceOf(textureLod(uSpare2, vUv, 0.).r) * length(vec3(vUv * 2. - 1., 1)))); }`;
// The same lobe as BLUR_FS in sky.js, with half the samples.
const BLUR_FS = `
uniform highp samplerCube uSpare;
uniform vec3 uS, uT;
uniform float uRough, uCount;
out vec4 o;
void main() {
  vec3 n = normalize(cross(uT, uS) + uS * (vUv.x * 2. - 1.) + uT * (vUv.y * 2. - 1.)), x = normalize(cross(abs(n.y) < .9 ? vec3(0, 1, 0) : vec3(1, 0, 0), n)), y = cross(n, x);
  float a = uRough * uRough, total = 0.;
  vec4 sum = vec4(0);
  for (float i = .5; i < uCount; i++) {
    float u = i / uCount, q = 1. / (1. - u + a * a * u), up = (1. - u - a * a * u) * q, turn = i * 2.39996;
    if (up <= 0.) break;
    sum += textureLod(uSpare, n * up + (x * cos(turn) + y * sin(turn)) * sqrt(1. - up * up), log2(a * q * ${SIDE}. * sqrt(6. / uCount) + 1e-4) + .5) * up; total += up;
  }
  o = sum / total;
}`;

/** Draws uProbe. frame, frameBuffer: the renderer's Frame block, as createMirror() in water.js takes it; solids(matrix): the world without bike and rider, as the plain shaders show it, with what is bound; sky(): behind it. */
export function createProbe(gl) {
  const into = target(gl, [[UNIT.uWork, gl.R11F_G11F_B10F]], [UNIT.uSpare2, gl.DEPTH_COMPONENT24]), take = screen(gl, TAKE_FS), blur = screen(gl, BLUR_FS);
  const turned = new Float32Array(64), block = gl.createBuffer(), buffer = gl.createFramebuffer();
  gl.bindBuffer(gl.UNIFORM_BUFFER, block);
  gl.bufferData(gl.UNIFORM_BUFFER, turned.byteLength, gl.DYNAMIC_DRAW);
  const cube = (unit, levels) => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, t); gl.texStorage2D(gl.TEXTURE_CUBE_MAP, levels, gl.RGBA16F, SIDE, SIDE);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    return t;
  };
  const sharp = cube(UNIT.uSpare, Math.log2(SIDE) + 1), shown = cube(UNIT.uProbe, LODS + 1);
  const draw = (pass, cube, level, i) => {
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, cube, level);
    gl.viewport(0, 0, SIDE >> level, SIDE >> level);
    pass.draw();
  };
  const put = (unit, kind, texture) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(kind, texture); };
  into.resize(SIDE * 2, SIDE * 2);
  let first = 0;
  return {
    /** Three sides of the cube for every picture, by turns, and all six after a jump. */
    draw(frame, frameBuffer, solids, sky, jump) {
      const step = jump ? 1 : 2;
      first = jump ? 0 : 1 - first;
      turned.set(frame);
      for (let k = 0; k < 3; k++) turned[32 + k] = bones[AT * 4 + 3 + k * 4];
      turned[60] = turned[61] = SIDE * 2; turned[62] = turned[63] = 0.5 / SIDE;
      gl.bindBufferBase(gl.UNIFORM_BUFFER, BLOCK.Frame, block);
      for (let i = first; i < 6; i += step) {
        turn(turned, i);
        gl.bufferSubData(gl.UNIFORM_BUFFER, 0, turned);
        into.bind();
        gl.clear(gl.DEPTH_BUFFER_BIT); // the sky covers all that is left of the colours
        solids(turned);
        sky();
        put(UNIT.uWork, gl.TEXTURE_2D, into.textures[0]); put(UNIT.uSpare2, gl.TEXTURE_2D, into.textures[1]);
        gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
        draw(take, sharp, 0, i);
      }
      gl.bindBufferBase(gl.UNIFORM_BUFFER, BLOCK.Frame, frameBuffer);
      put(UNIT.uSpare, gl.TEXTURE_CUBE_MAP, sharp);
      gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
      blur.use();
      for (let level = 0; level <= LODS; level++) {
        gl.uniform1f(blur.at.uRough, 1 - Math.sqrt(1 - level / LODS)); // the inverse of envSpecular's choice of level
        gl.uniform1f(blur.at.uCount, level ? 16 << level : 1);
        for (let i = first; i < 6; i += step) {
          const s = SIDES[i];
          gl.uniform3f(blur.at.uS, s[0], s[1], s[2]); gl.uniform3f(blur.at.uT, s[3], s[4], s[5]);
          draw(blur, shown, level, i);
        }
      }
    },
  };
}
