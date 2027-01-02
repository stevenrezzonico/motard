// The light from all round, kept for every metre of the lot: the sky as far as nothing hides it, and what sunlit ground and walls send on, twice.
// To find it the world is drawn as rays and not as a picture: flat on to a level sheet of places, along one direction, so that each pixel is what its place sees that way. Many directions and
// some heights, a few for every picture at the start; after that it is one look into a texture. Only what stands still is in it.
// shortcut: the places are 1 m apart and, as high as a roof, 3 to 4.5 m one over the other, so some light leaks through there and gaps narrower than that are left to bounce.js; more sheets when it shows.
import { BLOCKS, UNIT, program, screen, target } from '../gl.js';
import { DETAIL } from '../look.js';
import { SHADOW_GLSL } from '../shadows.js';
import { ENV_GLSL } from '../sky.js';
import { COVERED, FAR, HILLY, rise } from '../terrain.js';
import { LOT } from '../world.js';

const SIDE = LOT * 2 + 32, MANY = 352, SHEETS = 10, ROUNDS = [32, 96], DRAWS = 4; // metres a side, up to behind the grandstands; places a side, 1 m apart but on a large lot; heights; directions for each time the light goes on: the first shows only by way of the second; draws for one picture
const LOW = 0.35, WIDTH = 1.6, GROW = 2.2, GROUND = 3; // the sheets lie closest at the ground, where GROUND is the first above it
/** Height of a sheet above the ground, m. */
export const heightOf = (i) => LOW + WIDTH * Math.sinh((i - GROUND) / GROW);
/** One of n unit directions spread evenly over the sphere, as [x, y, z]. */
export const wayOf = (i, n) => { const y = 1 - (2 * i + 1) / n, r = Math.sqrt(1 - y * y), a = i * 2.399963; return [r * Math.cos(a), y, r * Math.sin(a)]; };
const float = (v) => v.toFixed(5);

/**
 * vec3 aroundAt(vec3 world, vec3 normal, float open): irradiance / pi from all round on a surface there, as envDiffuse(normal) * uFog.w gives it for a place where nothing stands.
 * open: how much of the sky it sees, for where the texture knows nothing. Needs BLOCKS and ENV_GLSL; may run in a branch and in a vertex shader.
 * uAround is four blocks of sheets, one over the other: rgb the mean of all light there, then the same times x, y and z of where it comes from. a of the first: whether the place lies in the open and not inside something; all is multiplied by it.
 */
export const AROUND_GLSL = `
uniform highp sampler3D uAround;${HILLY ? '\nuniform highp sampler2D uRise;' : ''}
vec3 aroundAt(vec3 world, vec3 normal, float open) {
  vec3 at = world + normal * .5; // the nearest places may lie behind the surface
  float up = at.y${HILLY ? ` - textureLod(uRise, at.xz / ${SIDE}. + .5, 0.).r` : ''};
  vec3 p = vec3(at.xz / ${SIDE}. + .5, (clamp(${float(GROW)} * asinh((up - ${LOW}) / ${float(WIDTH)}) + ${float(GROUND)}, 0., ${float(SHEETS - 1)}) + .5) / ${float(SHEETS * 4)}), sky = envDiffuse(normal) * (uFog.w * open);
  vec4 all = textureLod(uAround, p, 0.);
  vec3 x = textureLod(uAround, p + vec3(0, 0, .25), 0.).rgb, y = textureLod(uAround, p + vec3(0, 0, .5), 0.).rgb, z = textureLod(uAround, p + vec3(0, 0, .75), 0.).rgb;
  float known = smoothstep(.02, .15, all.a) * clamp(${float(SIDE / 2 - 1)} - max(abs(at.x), abs(at.z)), 0., 1.);
  return mix(sky, max(all.rgb + 2. * (x * normal.x + y * normal.y + z * normal.z), .1 * all.rgb) / max(all.a, .02), known);
}`;

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow; precision mediump sampler2DArray; precision highp sampler3D;
${BLOCKS}uniform vec3 uWay; // along which all is seen
`;
const HIT_VS = `${HEAD}layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 3) in vec4 aColor;
layout(location = 4) in uvec4 aIds;
uniform mat4 uInto;
uniform sampler2DArray uDetail;${HILLY ? '\nuniform highp sampler2D uRise;' : ''}
out vec3 vWorld, vNormal;
out vec4 vColor;
flat out float vGround;
void main() {
  int s = int(aIds.x) * 3;
  float tone = textureLod(uDetail, vec3(.5, .5, uSurface[s].x), 9.).r;
  vWorld = aPos; vNormal = aNormal; vGround = uSurface[s + 2].w;
  vColor = vec4(mix(pow((aColor.rgb + .055) / 1.055, vec3(2.4)), aColor.rgb / 12.92, lessThan(aColor.rgb, vec3(.04045))) * mix(1., tone * (tone * (tone * .3053 + .6822) + .0125), uSurface[s].w), aColor.a);
  gl_Position = uInto * vec4(aPos${HILLY ? ` - vec3(0, textureLod(uRise, aPos.xz / ${SIDE}. + .5, 0.).r, 0)` : ''}, 1.); // hills are pressed flat: the sheets follow the ground
}`;
const HIT_FS = (quality) => `${HEAD}${ENV_GLSL}${SHADOW_GLSL({ ...quality, soft: 4 })}${AROUND_GLSL}${COVERED ? '\nuniform sampler2DArray uDetail;' : ''}
in vec3 vWorld, vNormal;
in vec4 vColor;
flat in float vGround;
out vec4 hit; // a: 1 something, -1 seen from inside
void main() {
  vec3 n = vNormal * inversesqrt(max(dot(vNormal, vNormal), 1e-9));
  if (dot(n, uWay) > 0.) { hit = vec4(0, 0, 0, -1); return; }
  vec3 albedo = vColor.rgb;${COVERED ? `
  vec2 edge = textureLod(uDetail, vec3(vWorld.xz * ${float(0.5 / LOT)} + .5, ${DETAIL.cover}), 0.).rg * ${float(2 * FAR)} - ${float(FAR)}; // see photo/land.js
  if (vGround > .5 && edge.x < 0. && max(abs(vWorld.x), abs(vWorld.z)) < ${float(LOT)}) albedo = edge.y > 0. ? vec3(.19, .15, .11) : vec3(.1, .12, .042);` : ''}
  float nl = dot(n, uSun.xyz), texel;
  int part = stillAt(vWorld);
  float sun = nl > 0. && edgeOf(vWorld, part) < .49 ? nl * shadowTap(readAt(vWorld, part, leanOf(n), texel), part, vec2(0)) : max(nl, 0.);
  hit = vec4(albedo * (aroundAt(vWorld, n, vColor.a) + uSunColor.rgb * (sun / 3.14159)), 1.);
}`;
const ADD_FS = `${BLOCKS}${ENV_GLSL}
uniform highp sampler2D uWork;
uniform vec3 uWay;
uniform float uShare; // of this direction in the mean
layout(location = 0) out vec4 all[4]; // as the blocks of uAround
void main() {
  vec4 hit = texelFetch(uWork, ivec2(gl_FragCoord.xy), 0);
  vec3 light = (hit.a == 0. ? textureLod(uEnv, uWay, 2.).rgb * uFog.w : hit.rgb) * uShare;
  all[0] = vec4(light, max(-hit.a, 0.) * uShare); all[1] = vec4(light * uWay.x, 0); all[2] = vec4(light * uWay.y, 0); all[3] = vec4(light * uWay.z, 0);
}`;
const KEEP_FS = `
uniform highp sampler3D uAround;
uniform int uSheet;
layout(location = 0) out vec4 all[4]; // as the blocks of uAround
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  #define SUM(k) texelFetch(uAround, ivec3(at, uSheet + k * ${SHEETS}), 0)
  vec4 sum = SUM(0);
  float open = clamp(1.4 - 5. * sum.a, 0., 1.); // who sees many things from inside is in one of them, or under the ground
  all[0] = vec4(sum.rgb * open, open); all[1] = SUM(1) * open; all[2] = SUM(2) * open; all[3] = SUM(3) * open;
}`;

/** Fills uAround. draw(world): a share of it, until all is there; world(): draws all that stands still. Returns whether it is done. */
export function createAround(gl, quality) {
  const hit = program(gl, HIT_VS, HIT_FS(quality), { late: true }), add = screen(gl, ADD_FS, { late: true }), keep = screen(gl, `precision highp sampler3D;${KEEP_FS}`, { late: true });
  const seen = target(gl, [[UNIT.uWork, gl.RGBA16F]], [UNIT.uSpare, gl.DEPTH_COMPONENT24]), nothing = new Float32Array(4), into = new Float32Array(16);
  const smooth = (type, unit) => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(type, t);
    gl.texParameteri(type, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    for (const side of 'STR') gl.texParameteri(type, gl[`TEXTURE_WRAP_${side}`], gl.CLAMP_TO_EDGE);
    return t;
  };
  const volume = () => {
    const t = smooth(gl.TEXTURE_3D, UNIT.uAround);
    gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA16F, MANY, MANY, SHEETS * 4);
    const sheets = Array.from({ length: SHEETS }, (_, i) => {
      const buffer = gl.createFramebuffer(), all = [0, 1, 2, 3].map((k) => gl.COLOR_ATTACHMENT0 + k);
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      all.forEach((place, k) => gl.framebufferTextureLayer(gl.FRAMEBUFFER, place, t, 0, i + k * SHEETS));
      gl.drawBuffers(all);
      return buffer;
    });
    return { t, sheets };
  };
  let sum, kept, at = 0, round = 0; // at: direction and sheet that are next
  function start() {
    sum = volume(); kept = volume(); // new textures are black: nothing is known yet
    seen.resize(MANY, MANY);
    if (HILLY) {
      const high = Float32Array.from({ length: MANY * MANY }, (_, i) => rise((i % MANY + 0.5) * SIDE / MANY - SIDE / 2, (Math.floor(i / MANY) + 0.5) * SIDE / MANY - SIDE / 2));
      smooth(gl.TEXTURE_2D, UNIT.uRise);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R16F, MANY, MANY);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, MANY, MANY, gl.RED, gl.FLOAT, high);
    }
  }
  /** What the sheet sees along direction i, first drawn into `seen`, then added to the sum. */
  function look(i, sheet, world) {
    const ways = ROUNDS[round], [x, y, z] = wayOf(i, ways), h = heightOf(sheet), s = Math.sign(y), k = 2 / SIDE, deep = 1 / 40; // a place of the world goes back along the direction to the sheet: x - x / y * (height - h)
    into.fill(0);
    into[0] = k; into[9] = k; into[4] = -x / y * k; into[5] = -z / y * k; into[12] = x / y * h * k; into[13] = z / y * h * k;
    into[6] = s * deep; into[14] = -s * h * deep - 1; into[15] = 1; // the nearest along it counts, and nothing behind the sheet
    seen.bind();
    gl.clearBufferfv(gl.COLOR, 0, nothing);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    hit.use();
    gl.uniform3f(hit.at.uWay, x, y, z);
    gl.uniformMatrix4fv(hit.at.uInto, false, into);
    gl.disable(gl.CULL_FACE);
    world();
    gl.enable(gl.CULL_FACE);
    gl.activeTexture(gl.TEXTURE0 + UNIT.uWork); gl.bindTexture(gl.TEXTURE_2D, seen.textures[0]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sum.sheets[sheet]);
    add.use();
    gl.uniform3f(add.at.uWay, x, y, z); gl.uniform1f(add.at.uShare, 1 / ways);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    add.draw();
    gl.disable(gl.BLEND);
  }
  const bind = ({ t }) => { gl.activeTexture(gl.TEXTURE0 + UNIT.uAround); gl.bindTexture(gl.TEXTURE_3D, t); };
  return {
    draw(world, jump) {
      if (round === ROUNDS.length) return true;
      if (!sum) start();
      const all = ROUNDS[round] * SHEETS;
      for (let n = jump ? DRAWS * 20 : DRAWS; n-- && at < all; at++) look(at / SHEETS | 0, at % SHEETS, world); // where the picture jumps nobody sees it stand for a moment
      if (at < all) return false;
      bind(sum);
      gl.viewport(0, 0, MANY, MANY);
      for (let i = 0; i < SHEETS; i++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, kept.sheets[i]);
        keep.use();
        gl.uniform1i(keep.at.uSheet, i);
        keep.draw();
        gl.bindFramebuffer(gl.FRAMEBUFFER, sum.sheets[i]);
        for (let k = 0; k < 4; k++) gl.clearBufferfv(gl.COLOR, k, nothing);
      }
      bind(kept);
      at = 0; round++;
      if (round < ROUNDS.length) return false;
      for (const b of [...sum.sheets, ...kept.sheets]) gl.deleteFramebuffer(b);
      gl.deleteTexture(sum.t);
      for (const p of [hit, add, keep]) p.delete();
      return true;
    },
  };
}
