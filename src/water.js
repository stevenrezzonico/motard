// Puddles: where water stands on the asphalt, how it changes the surface, and the picture mirrored in it. The tyres feel them through wetness() in detail/puddles.js.
import { FIRST_CONE, bones } from './bones.js';
import { HOLLOWS } from './detail/puddles.js';
import { BLOCK, UNIT, linear, target } from './gl.js';
import { DETAIL } from './look.js';
import { RINGS_GLSL, rings } from './rings.js';
import { CONTAINER, CONTAINERS, LOT } from './world.js';
import { REACH, WET_GLSL } from './photo/wet.js';

const FAR = 45; // metres to where the mirrored picture has faded into plain sky and boxes: a puddle there is a few pixels high
const list = (type, rows) => `${type}[](${rows.map((row) => `${type}(${row.map((v) => v.toFixed(3))})`)})`; // every number of a map goes through toFixed: GLSL knows no 1e-7, and 3 is no float

/** Where x or z is less than this, a puddle mirrors no container. No puddle near one lies across that line, or it would show. */
function border() {
  let line = Math.min(...CONTAINERS.flatMap(({ x, z }) => [x, z])) - 16;
  for (let across; (across = HOLLOWS.find(([x, z, r]) => Math.min(x, z) - r <= line && Math.min(x, z) + r >= line && CONTAINERS.some((c) => Math.hypot(c.x - x, c.z - z) < r + 25)));) line = Math.min(across[0], across[1]) - across[2] - 0.1;
  return line;
}

/**
 * void soak(vec3 world, float distance, inout vec3 albedo, inout float rough, inout vec3 normal, inout float flood): the ground at `world` as the water leaves it.
 * flood: 0 dry to 1 under standing water, which reflects by reflection(). Called for ground surfaces only, inside a branch: read textures with textureLod or textureGrad.
 * vec3 reflection(vec3 normal, vec3 sky): what standing water at this pixel mirrors; sky: the blurred sky from there. Without a mirror picture,
 * and beyond its reach, there is that and the containers as plain boxes: between their walls a puddle would glow as if it lay in the open.
 * In `photo` there is soak() alone, from photo/wet.js; whole: with the water itself.
 */
export const WATER_GLSL = ({ mirror, photo }, whole) => photo ? WET_GLSL(whole) : `
${mirror ? 'uniform mediump sampler2D uMirror;' : ''}${RINGS_GLSL}
void soak(vec3 world, float distance, inout vec3 albedo, inout float rough, inout vec3 normal, inout float flood) {
  if (abs(world.y) > .02 || max(abs(world.x), abs(world.z)) > ${LOT}.) return;
  float down = uEye.y - world.y, across = distance * 2. * uSize.w * length(uUp.xyz), along = across * distance / down, blur = log2(across * along) * .5; // the metres of ground in a pixel
  float level = textureLod(uDetail, vec3(world.xz / ${2 * LOT}. + .5, ${DETAIL.puddles}), blur + .7).r * 2.318 - 1.164;
  if (level < -.8) return;
  level += (textureLod(uDetail, vec3(world.xz * .2, ${DETAIL.puddles}), blur + 6.7).a - .5) * .9;
  float damp = smoothstep(-.6, -.15, level + clamp(.9 - rough, -.1, .1) * 1.5), soft = .015 + .3 * along; // the stones' tops dry first
  flood = smoothstep(-soft, soft, level);
  albedo *= 1. - .5 * damp + .5 * damp * (1. - damp) * (1. - damp); // with a thin rim of dust where it dries
  vec2 drift = uEye.w * vec2(.012, .008), ripple = textureLod(uDetail, vec3(world.xz * .13 + drift, ${DETAIL.puddles}), 3.).gb + textureLod(uDetail, vec3(world.zx * .21 - drift, ${DETAIL.puddles}), 3.).gb - 1.;
  vec2 tilt = flood > 0. ? ringsAt(world.xz, along) : vec2(0);
  tilt *= min(1., min(.2, .45 * down / distance) / max(length(tilt), 1e-4)); // steeper, and it would mirror the ground
  normal = normalize(mix(mix(normal, vec3(0, 1, 0), damp * .5), vec3(ripple.x, 0, ripple.y) * min(.035, .2 * down / distance) + vec3(tilt.x, 1, tilt.y), flood));
  rough = mix(mix(rough, .42, damp), .06, flood);
}
vec3 boxes(vec3 normal, vec3 sky) {${CONTAINERS.length ? `
  vec3 ray = rayOf(gl_FragCoord.xy * uSize.zw), from = uEye.xyz + ray / gl_FragCoord.w, way = reflect(ray, normal) + 1e-5; // never quite along a wall: 1 / 0
  if (min(from.x, from.z) < ${border().toFixed(1)}) return sky;
  const vec4 PLACE[${CONTAINERS.length}] = ${list('vec4', CONTAINERS.map((c) => [c.x, c.z, c.sin, c.cos]))}; // the length runs along sine and cosine
  const vec2 SIZE[${CONTAINERS.length}] = ${list('vec2', CONTAINERS.map((c) => [c.halfU, c.y + CONTAINER.height / 2]))}; // half the length, height of the middle
  const vec3 PAINT[${CONTAINERS.length}] = ${list('vec3', CONTAINERS.map((c) => linear(c.color)))};
  float near = 1e3;
  vec3 face, paint;
  for (int i = 0; i < ${CONTAINERS.length}; i++) {
    vec2 to = from.xz - PLACE[i].xy, turn = PLACE[i].zw;
    vec3 middle = vec3(dot(to, turn), from.y - SIZE[i].y, dot(to, vec2(turn.y, -turn.x))), slope = 1. / vec3(dot(way.xz, turn), way.y, dot(way.xz, vec2(turn.y, -turn.x)));
    vec3 deep = abs(slope) * vec3(SIZE[i].x, ${CONTAINER.height / 2}, ${CONTAINER.width / 2}), in3 = -middle * slope - deep, out3 = -middle * slope + deep;
    float enter = max(in3.x, max(in3.y, in3.z));
    if (!(enter > 0. && enter < min(near, min(out3.x, min(out3.y, out3.z))))) continue;
    vec3 side = step(vec3(enter), in3) * -sign(slope);
    near = enter; paint = PAINT[i]; face = vec3(side.x * turn.x + side.z * turn.y, side.y, side.x * turn.y - side.z * turn.x);
  }
  if (near == 1e3) return sky;
  vec3 at = from + way * near + face * .1;
  int part = stillAt(at);
  return paint * (envDiffuse(face) * uFog.w + uSunColor.rgb * (max(dot(face, uSun.xyz), 0.) / 3.14159 * shadowTap(sunPlace(at, part), part, vec2(0))));` : ' return sky;'}
}
vec3 reflection(vec3 normal, vec3 sky) {
  sky /= uFog.w; // still water shows the sky as bright as it is
${mirror ? `  float far = smoothstep(${FAR * 0.65}, ${FAR}., 1. / gl_FragCoord.w);
  if (far > 0.) sky = boxes(normal, sky);
  vec3 way = reflect(rayOf(gl_FragCoord.xy * uSize.zw), normal) * vec3(1, -1, 1); // as the eye under the ground sees it
  ${photo ? 'vec4 to = uViewProj * vec4(way, 0.); vec2 at = to.xy / to.w * .5 + .5; // with the move of steady.js' : 'vec2 at = vec2(dot(way, uRight.xyz) / dot(uRight.xyz, uRight.xyz), dot(way, uUp.xyz) / dot(uUp.xyz, uUp.xyz)) / dot(way, uAhead.xyz) * .5 + .5;'}
  return mix(textureLod(uMirror, at, 0.).rgb, sky, far);` : '  return boxes(normal, sky);'}
}`;

/** The scene seen from under the ground, as still water at y = 0 shows it. */
export function createMirror(gl, { mirror, photo }) {
  const reach = photo ? REACH : FAR, aside = photo ? 0.3 : 0.15, into = target(gl, [[UNIT.uMirror, gl.R11F_G11F_B10F, photo ? 7 : 1]], [UNIT.uWork, gl.DEPTH_COMPONENT24]), turned = new Float32Array(64), block = gl.createBuffer();
  gl.bindBuffer(gl.UNIFORM_BUFFER, block);
  gl.bufferData(gl.UNIFORM_BUFFER, turned.byteLength, gl.DYNAMIC_DRAW);
  const part = [0, 0, 0, 0], close = new Float32Array(16); // left, low, right and high edge of what is wanted of the picture, -1 to 1; the camera's matrix for that part alone
  function show(m, x, z, w) {
    const a = (m[0] * x + m[8] * z + m[12]) / w, b = (m[1] * x + m[9] * z + m[13]) / w;
    part[0] = Math.min(part[0], a); part[1] = Math.min(part[1], b); part[2] = Math.max(part[2], a); part[3] = Math.max(part[3], b);
  }
  /** Works out the part of a picture taken with the matrix m in which water stands near enough to mirror anything. Returns whether there is any. */
  function wet(m) {
    part[0] = part[1] = 9; part[2] = part[3] = -9;
    for (const [x, z, r] of HOLLOWS) {
      if (Math.abs(m[3] * x + m[11] * z + m[15] - reach / 2) > reach / 2 + r) continue;
      for (let k = 0; k < 4; k++) { // the square round it, as far as it lies before the eye
        const x1 = x + (k === 1 || k === 2 ? r : -r), z1 = z + (k > 1 ? r : -r), x2 = x + (k < 2 ? r : -r), z2 = z + (k === 1 || k === 2 ? r : -r);
        const w1 = m[3] * x1 + m[11] * z1 + m[15] - 0.3, w2 = m[3] * x2 + m[11] * z2 + m[15] - 0.3, t = w1 / (w1 - w2);
        if (w1 > 0) show(m, x1, z1, w1 + 0.3);
        if (w1 > 0 !== w2 > 0) show(m, x1 + (x2 - x1) * t, z1 + (z2 - z1) * t, 0.3);
      }
    }
    for (let k = 0; k < 4; k++) part[k] = Math.max(-1, Math.min(1, part[k] + (k < 2 ? -1 : 1) * (rings[3] && k % 2 ? 0.4 : aside))); // the ripples look a little further, and rings a good deal up and down
    return part[0] < part[2] && part[1] < part[3];
  }
  /** Whether water lies where bike and rider can show in it: that is between them and the eye, seen from above. */
  function shows(x, z) {
    let left = Infinity, right = -Infinity, near = Infinity, far = -Infinity;
    for (let o = 12; o < FIRST_CONE * 12; o += 12) { left = Math.min(left, bones[o + 3]); right = Math.max(right, bones[o + 3]); near = Math.min(near, bones[o + 11]); far = Math.max(far, bones[o + 11]); }
    const a = (left + right) / 2, b = (near + far) / 2, dx = x - a, dz = z - b, long = Math.hypot(dx, dz), wide = Math.hypot(right - left, far - near) / 2 + 2.2 + 0.07 * long; // what hangs on the outer bones, the water's rim, and the ripples
    return HOLLOWS.some(([c, d, r]) => { const t = Math.max(0, Math.min(1, ((c - a) * dx + (d - b) * dz) / (long * long || 1))); return Math.hypot(a + t * dx - c, b + t * dz - d) < r + wide; });
  }
  return {
    resize(w, h) { into.resize(w * mirror, h * mirror); },
    /** frame, frameBuffer: the renderer's Frame block. solids(matrix, bike), sky(): draw them with what is bound; matrix: the camera of the part that is wanted; bike: whether bike and rider can be in it. */
    draw(frame, frameBuffer, solids, sky) {
      if (frame[33] < 0 || !wet(frame)) return; // nor is any seen from down in a pit
      turned.set(frame);
      for (const o of [4, 5, 6, 7, 20, 21, 22, 23, 33, 37, 41, 45]) turned[o] = -turned[o]; // y upside down: in both matrices, the eye and the camera's axes
      gl.bindBufferBase(gl.UNIFORM_BUFFER, BLOCK.Frame, block);
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, turned);
      into.bind();
      const left = Math.floor((part[0] * 0.5 + 0.5) * into.width), low = Math.floor((part[1] * 0.5 + 0.5) * into.height), right = Math.ceil((part[2] * 0.5 + 0.5) * into.width), high = Math.ceil((part[3] * 0.5 + 0.5) * into.height);
      for (let k = 0; k < 16; k += 4) for (let row = 0; row < 4; row++) close[k + row] = row > 1 ? turned[k + row] : (turned[k + row] * 2 - (part[row] + part[row + 2]) * turned[k + 3]) / (part[row + 2] - part[row]);
      gl.clear(gl.DEPTH_BUFFER_BIT); // whole, which is quicker than a part; the sky covers all that is left of the colours
      gl.scissor(left, low, right - left, high - low);
      gl.enable(gl.SCISSOR_TEST);
      gl.frontFace(gl.CW); // mirrored triangles turn the other way; the ground itself then faces away and is left out
      solids(close, shows(frame[32], frame[34]));
      gl.frontFace(gl.CCW);
      sky();
      gl.disable(gl.SCISSOR_TEST);
      if (photo) { gl.activeTexture(gl.TEXTURE0 + UNIT.uMirror); gl.generateMipmap(gl.TEXTURE_2D); }
      gl.bindBufferBase(gl.UNIFORM_BUFFER, BLOCK.Frame, frameBuffer);
    },
  };
}
