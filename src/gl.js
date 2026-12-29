// The little WebGL 2 every drawing module shares.
import { SURFACE_COUNT } from './look.js';
import { BONE_COUNT } from './bones.js';

/** Fixed places, the same in every program: uniform blocks and texture units. */
export const BLOCK = { Frame: 0, Surfaces: 1, Bones: 2 };
export const UNIT = { uDetail: 0, uArt: 1, uShadow: 2, uEnv: 3, uClouds: 4, uDot: 5 };
export const VERTEX_SIZE = 28; // bytes: position 3 x f32, normal 4 x i8, uv 2 x u16, colour 4 x u8, ids 4 x u8 (surface, bone, second bone, its share)

/** GLSL every shader may paste after its #version line. */
export const BLOCKS = `
layout(std140) uniform Frame {
  mat4 uViewProj;
  mat4 uSunProj;   // world -> shadow map, already 0..1
  vec4 uEye;       // xyz, fog density
  vec4 uSun;       // direction towards the sun, metres one shadow texel covers
  vec4 uSunColor;  // linear, times its power; w: exposure
  vec4 uFog;       // linear colour; w: strength of the sky light
};
layout(std140) uniform Surfaces { vec4 uSurface[${SURFACE_COUNT * 3}]; };
layout(std140) uniform Bones { vec4 uBone[${BONE_COUNT * 3}]; };
`;
export const FRAME_FLOATS = 48;

/** Compiles a program and binds the shared blocks and texture units; returns it with its other uniforms by name. */
export function program(gl, vertex, fragment) {
  const p = gl.createProgram();
  const shaders = [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].map(([type, code]) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(p, s);
    return s;
  });
  gl.linkProgram(p);
  // asking for the result makes the driver finish, so ask once, after both shaders and the link are under way
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`shader: ${shaders.map((s) => gl.getShaderInfoLog(s)).join('')}${gl.getProgramInfoLog(p)}`);
  shaders.forEach((s) => gl.deleteShader(s));
  gl.useProgram(p);
  for (const [name, slot] of Object.entries(BLOCK)) { const i = gl.getUniformBlockIndex(p, name); if (i !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, i, slot); }
  const at = {};
  for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) {
    const name = gl.getActiveUniform(p, i).name.replace('[0]', ''), where = gl.getUniformLocation(p, name);
    if (!where) continue; // it lives in a block
    if (name in UNIT) gl.uniform1i(where, UNIT[name]); else at[name] = where;
  }
  return { program: p, at };
}

/** sRGB hex -> linear [r, g, b]. */
export const linear = (hex) => [hex >> 16, (hex >> 8) & 255, hex & 255].map((v) => { v /= 255; return v < 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
