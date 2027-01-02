// Smoke from a hot tyre that spins or slides, dust, and the mist over water that a wheel runs through or a wreck slides through. Each puff is one picture of a cloud that turns to the camera, and in `photo` a part of one body of air (photo/volume.js); where it goes and how much
// of the light the others leave it is worked out here, everything else by the graphics card.
import { HAZE_GLSL } from './fog.js';
import { BLOCKS, SCREEN_VS, UNIT, program, target } from './gl.js';
import { GRADE_GLSL } from './grade.js';
import { SUN } from './look.js';
import { Vector3, smoothstep } from './math.js';
import { rng } from './noise.js';
import { createVolume } from './photo/volume.js';
import { TUNING, WHEEL_RADIUS } from './physics.js';
import { SHADOW_GLSL } from './shadows.js';
import { ENV_GLSL } from './sky.js';

const { abs, cos, exp, floor, hypot, max, min, sin, sqrt, PI } = Math;
const LIFE = 4.6; // seconds a puff lasts at most: so many are made in that time as there may be, so none has to go early
const WIND = new Vector3(0.5, 0, 0.12); // m/s
const HEAT = 8, SKID = 4, COOL = 14, WARM = 0.3; // seconds of rubbing at 1 m/s that make a tyre as hot as it gets (at 4 m/s half of that), how much faster a locked one gets there, always rubbed at the same place, the seconds it stays hot, and the share of that heat at which it begins to smoke
const SMOKE = 0, THIN = 1, DUST = 2, MIST = 3; // kinds, the rows of TINT
/** The puffs are drawn so many times smaller than the picture: many lie over each other, and smoke has no sharp edges but those of the things before it. */
const coarse = ({ hdr, smoke }) => (!hdr ? 5 : smoke > 240 ? 2 : 4), early = (quality) => (quality.photo ? 1 : 2), float = (v) => v.toFixed(2);
const TILE = 192, CLOUDS = 4, HEAP = 64; // the baked picture: pixels a side of one cloud, and how many there are; HEAP: voxels a side of what it shows

const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2DArrayShadow; precision highp sampler2DArray; precision highp sampler3D;\n';

/** A cloud as voxels, 0 to 255: a heap of balls, with smaller ones all over them, and smaller ones again. */
function heap(rand) {
  const out = new Uint8Array(HEAP ** 3), H = HEAP / 2;
  const ball = (x, y, z, r, sizes) => {
    const to = (v) => min(HEAP - 1, floor((v + r + 1) * H)), from = (v) => max(0, floor((v - r + 1) * H)), k = 1 / (r * r), edge = 255 * min(1, r * 4);
    for (let c = from(z); c <= to(z); c++) for (let b = from(y); b <= to(y); b++) {
      const dz = (c + 0.5) / H - 1 - z, dy = (b + 0.5) / H - 1 - y, rest = 1 - (dz * dz + dy * dy) * k;
      if (rest > 0) for (let a = from(x), i = (c * HEAP + b) * HEAP + a; a <= to(x); a++, i++) { const dx = (a + 0.5) / H - 1 - x, v = edge * (rest - dx * dx * k); if (v > out[i]) out[i] = v; }
    }
    const [many, ...rest] = sizes;
    for (let i = 0; i < many; i++) {
      const up = 2 * rand() - 1, turn = rand() * 2 * PI, flat = sqrt(1 - up * up);
      ball(x + r * 0.85 * flat * cos(turn), y + r * 0.85 * up, z + r * 0.85 * flat * sin(turn), r * (0.3 + 0.25 * rand()), rest);
    }
  };
  for (let i = 0; i < 9; i++) { const far = i && 0.42, a = i * 2.4, up = (i - 4.5) / 4.5, flat = sqrt(1 - up * up); ball(far * flat * cos(a), far * up, far * flat * sin(a), 0.2 + 0.14 * rand(), [9, 5]); }
  return out;
}

// That cloud from four sides, each lit from six. Lower half: how much light reaches what one sees from the right, from above and from
// behind, and how thick the cloud is; upper half: the same from the left, from below and from the front.
const BAKE_FS = `${HEAD}
uniform sampler3D uWork;
in vec2 vUv; out vec4 o;
mat3 turn;
float cloud(vec3 p) {
  p = turn * p * .86;
  p += .05 * sin(p.yzx * 6. + 1.) + .025 * sin(p.zxy * 14.) + .012 * sin(p.yzx * 31.); // drawn out a little, or it would be a cauliflower
  return textureLod(uWork, p * .5 + .5, 0.).r * smoothstep(.74, .55, dot(p, p));
}
float open(vec3 p, vec3 way) {
  float sum = 0., last = 0., at = .06;
  for (int i = 0; i < 5; i++) { sum += cloud(p + way * at) * (at - last); last = at; at *= 1.8; }
  return .7 * exp(-6. * sum) + .3 * exp(-1.5 * sum);
}
void main() {
  vec2 at = vUv * vec2(${CLOUDS}, 2);
  float side = at.y < 1. ? 1. : -1., a = floor(at.x) * 1.9, sum = 0., seen = 0.;
  turn = mat3(cos(a), 0, sin(a), 0, 1, 0, -sin(a), 0, cos(a)) * mat3(1, 0, 0, 0, cos(a), sin(a), 0, -sin(a), cos(a));
  vec3 p = vec3(fract(at) * 2. - 1., 1.), light = vec3(0);
  const float STEP = 2. / 32.;
  for (int i = 0; i < 32; i++) {
    p.z -= STEP;
    float there = cloud(p);
    if (there <= 0.) continue;
    float share = exp(-9. * sum) * there;
    light += share * vec3(open(p, vec3(side, 0, 0)), open(p, vec3(0, side, 0)), open(p, vec3(0, 0, -side)));
    seen += share; sum += there * STEP;
  }
  o = vec4(seen > 0. ? light / seen : vec3(1), min(sum, 1.));
}`;

// aPlace: middle, radius; aLook: turn, which cloud (+ .5: mirrored), optical depth, how far it has dissolved;
// aLight: how much of the sun and of the sky the others leave, kind, height of the ground.
// vMore: place in the smaller clouds that lie on it; they creep over it, so it seems to roll. vBody: optical depth, how far it has dissolved, how far
// it is below the eye and above the ground; vOne, vOther: light from the six sides, vRest: and from anywhere; vNear: distance, half the thickness, mip level of vMore.
const VS = (quality) => `${HEAD}${BLOCKS}${ENV_GLSL}${SHADOW_GLSL(quality)}${HAZE_GLSL}
layout(location = 0) in vec4 aPlace;
layout(location = 1) in vec4 aLook;
layout(location = 2) in vec4 aLight;
out vec2 vUv, vMore;
out vec4 vBody;
out mat3 vOne, vOther; out vec3 vRest;
flat out vec3 vNear;
const vec3 TINT[4] = vec3[](vec3(.84, .92, 1), vec3(.6, .76, .98), vec3(.62, .52, .4), vec3(.8, .9, 1));
float shade(vec3 p) {
  for (int c = 0; c < ${quality.cascades}; c++) {
    vec3 at = sunPlace(p, c);
    if (max(abs(at.x - .5), abs(at.y - .5)) < .49) return shadowTap(at, c, vec2(0));
  }
  return 1.;
}
void main() {
  int k = gl_VertexID, i = (k & 1) == 0 ? (8 - k / 2) % 8 : (k + 1) / 2; // round an octagon, as a strip
  float a = (float(i) + .5) * .7853982, mirrored = fract(aLook.y) > .25 ? -1. : 1.;
  vec2 q = vec2(cos(a), sin(a)) * 1.05;
  vec3 x = normalize(uRight.xyz), y = normalize(uUp.xyz), z = -uAhead.xyz, r = (cos(aLook.x) * x + sin(aLook.x) * y) * mirrored, u = cos(aLook.x) * y - sin(aLook.x) * x;
  vec3 off = (r * q.x + u * q.y) * aPlace.w, world = aPlace.xyz + off, way = aPlace.xyz - uEye.xyz;
  gl_Position = uViewProj * vec4(world, 1.);
  vUv = (vec2(floor(aLook.y), 0) + q * .5 + .5) / vec2(${CLOUDS}, 2);
  vMore = q * 1.25 + vec2(aLook.w * 1.3 + aLook.y * 1.7, aLook.x * .3);
  vNear = vec3(dot(way, uAhead.xyz), aPlace.w * .7, 0);
  vNear.z = log2(${float(2.5 * TILE * coarse(quality))} * vNear.x * length(uUp.xyz) / (aPlace.w * uSize.y));
  vBody = vec4(aLook.zw, uEye.y - world.y, world.y - aLight.w);

  float sun = (shade(aPlace.xyz) + shade(aPlace.xyz + off * .4) + shade(aPlace.xyz + off * .8)) / 3.;
  float toSun = dot(normalize(way), uSun.xyz), phase = .65 + .224 * pow(1.36 - 1.2 * toSun, -1.5);
  vec3 l = vec3(dot(uSun.xyz, r), dot(uSun.xyz, u), -dot(uSun.xyz, z)), tint = TINT[int(aLight.z)];
  vec3 beam = uSunColor.rgb * tint * (1.3 * .318 * phase * sun * aLight.x), sky = tint * (uFog.w * .36 * aLight.y);
  vec3 plus = l * max(l, 0.), minus = l * min(l, 0.); // the squares, each on its side
  mat3 one = mat3(envDiffuse(r) * sky + beam * plus.x, envDiffuse(u) * sky + beam * plus.y, envDiffuse(-z) * sky + beam * plus.z);
  mat3 other = mat3(envDiffuse(-r) * sky + beam * minus.x, envDiffuse(-u) * sky + beam * minus.y, envDiffuse(z) * sky + beam * minus.z);
  float body = min(aLook.z * .8, 1.); // thin smoke does not shade itself
  vec3 far = haze(vec3(0), way, vNear.x), clear = haze(vec3(1), way, vNear.x) - far;
  vRest = (one * vec3(1) + other * vec3(1)) * (1. - body) * clear + far;
  for (int c = 0; c < 3; c++) { one[c] *= body * clear; other[c] *= body * clear; }
  vOne = one; vOther = other;
}`;

// behind: metres from the puff's middle to the solid thing at this place (without a picture of the depth: to the ground); only the smoke before it counts.
// The clouds are empty at their rim, so vMore repeats without a seam.
const FS = (quality) => `${HEAD}${BLOCKS}${quality.hdr ? 'uniform highp sampler2D uDepth;' : GRADE_GLSL}
uniform sampler2D uWork;
in vec2 vUv, vMore; in vec4 vBody; in mat3 vOne, vOther; in vec3 vRest;
flat in vec3 vNear;
out vec4 color;
void main() {
  vec4 one = texture(uWork, vUv), other = texture(uWork, vUv + vec2(0, .5)), more = textureLod(uWork, fract(vMore) / vec2(${CLOUDS}, 2), vNear.z);
  one.rgb *= mix(vec3(1), more.rgb, .6 * more.a);
  float behind = ${quality.hdr ? `distanceOf(texelFetch(uDepth, ivec2(gl_FragCoord.xy * ${float(coarse(quality) / 2)}), 0).r) - vNear.x` : 'vBody.z > 0. ? vNear.x * vBody.w / vBody.z : 99.'};
  float thick = one.a * smoothstep(vBody.y, vBody.y + .3, one.a * (.5 + 1.1 * more.a)) * (.55 + .9 * more.a) * clamp(behind / vNear.y * .5 + .5, 0., 1.);
  float cover = 1. - exp(-vBody.x * thick);
  vec3 light = vOne * one.rgb + vOther * other.rgb + vRest;
  color = vec4(${quality.hdr ? 'light' : 'grade(light)'} * cover, cover);
}`;

// Lays the small picture of the smoke over the big one. uDeep: where the whole layer lies, as depth.
// With a picture of the depth: where near and far things meet, each sample of the big picture must get the smoke that belongs to it, and the depth test
// sorts them. First (uNear 0) what lies far, and all places without such an edge; then what lies near.
// Where the edges are stands in the upper half of the small picture, since looking for them at every pixel of the big one takes too long: at the first of
// each four neighbours 1 - the depth halfway between the nearest and the farthest, or 0 if none is a tenth farther away than another.
const LAY_VS = `#version 300 es
uniform float uDeep;
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., uDeep, 1.); }`;
const FOUR = (quality, S) => `
uniform highp sampler2D uDepth;
ivec2 t[4]; vec4 d;
void four(ivec2 from, ivec2 size) { for (int i = 0; i < 4; i++) { t[i] = clamp(from + ivec2(i & 1, i >> 1), ivec2(0), size - 1); d[i] = texelFetch(uDepth, ivec2((vec2(t[i]) + .5) * ${float(S / early(quality))}), 0).r; } }`;
const EDGE_FS = (quality, S) => `${HEAD}${BLOCKS}${FOUR(quality, S)}
out vec4 color;
void main() {
  ivec2 size = ivec2(uSize.xy / ${float(S)} + .5);
  four(ivec2(gl_FragCoord.xy) - ivec2(0, size.y), size);
  float low = min(min(d.x, d.y), min(d.z, d.w)), high = max(max(d.x, d.y), max(d.z, d.w));
  color = vec4(high - low > .1 * (1. - low) ? 1. - (low + high) * .5 : 0.);
}`;
const LAY_FS = (quality, S, { hdr } = quality) => `${HEAD}${hdr ? FOUR(quality, S) : ''}
uniform highp sampler2D uWork;
uniform bool uNear;
out vec4 color;
void main() {
  ivec2 size = textureSize(uWork, 0)${hdr ? ' / ivec2(1, 2)' : ''};
  vec2 at = gl_FragCoord.xy / ${float(S)};${hdr ? `
  at = clamp(at, vec2(.5), vec2(size) - .5);
  ivec2 from = ivec2(at - .5);
  float edge = texelFetch(uWork, from + ivec2(0, size.y), 0).r;
  if (uNear && edge == 0.) discard;` : ''}
  color = textureLod(uWork, at / vec2(textureSize(uWork, 0)), 0.);
  if (color.a == 0.) discard;${hdr ? `
  gl_FragDepth = 0.;
  if (edge > 0.) {
    four(from, size);
    vec2 f = fract(at - .5);
    vec4 far = step(1. - edge, d), w = vec4((1. - f.x) * (1. - f.y), f.x * (1. - f.y), (1. - f.x) * f.y, f.x * f.y) * (uNear ? 1. - far : far) + 1e-5;
    color = (texelFetch(uWork, t[0], 0) * w.x + texelFetch(uWork, t[1], 0) * w.y + texelFetch(uWork, t[2], 0) * w.z + texelFetch(uWork, t[3], 0) * w.w) / (w.x + w.y + w.z + w.w);
    gl_FragDepth = 1. - edge;
  }` : ''}
}`;

/** The picture of the clouds, read as uWork. */
function bake(gl) {
  const volume = gl.createTexture(), atlas = gl.createTexture(), into = gl.createFramebuffer(), cut = program(gl, SCREEN_VS, BAKE_FS);
  gl.activeTexture(gl.TEXTURE0 + UNIT.uWork);
  gl.bindTexture(gl.TEXTURE_3D, volume);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, HEAP, HEAP, HEAP, 0, gl.RED, gl.UNSIGNED_BYTE, heap(rng(5)));
  for (const way of ['S', 'T', 'R']) gl.texParameteri(gl.TEXTURE_3D, gl[`TEXTURE_WRAP_${way}`], gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.bindTexture(gl.TEXTURE_2D, atlas);
  gl.texStorage2D(gl.TEXTURE_2D, 5, gl.RGBA8, TILE * CLOUDS, TILE * 2);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.bindFramebuffer(gl.FRAMEBUFFER, into);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, atlas, 0);
  gl.viewport(0, 0, TILE * CLOUDS, TILE * 2);
  gl.disable(gl.DEPTH_TEST);
  cut.use();
  gl.bindVertexArray(gl.createVertexArray());
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.enable(gl.DEPTH_TEST);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(into); gl.deleteTexture(volume); cut.delete();
  return atlas;
}

/**
 * update(bike, dt) once per picture; draw(camera, buffer) after everything solid, into the same picture.
 * camera: { viewProj, near, far }; buffer: the frame buffer that is bound, null for the page.
 */
export function createSmoke(gl, quality) {
  const S = coarse(quality), COUNT = quality.smoke, RATE = COUNT / LIFE, FEW = (240 / COUNT) ** 0.5; // the fewer, the bigger and denser
  const rand = rng(3), some = (k) => (rand() - 0.5) * 2 * k, between = (a, b) => a + (b - a) * rand();
  const puffs = Array.from({ length: COUNT }, () => ({ p: new Vector3(), v: new Vector3(), age: 1, life: 0, floor: 0, small: 0, grow: 0, dense: 0, rise: 0, turn: 0, spin: 0, cloud: 0, kind: 0, r: 0, thick: 0, sun: 0, sky: 0, far: 0, size: 0, x: 0, y: 0, w: 0, h: 0 }));
  const order = [...puffs], data = new Float32Array(COUNT * 12), bikeAt = new Vector3(), contact = new Vector3(), slip = new Vector3(), wake = new Vector3(), aside = new Vector3(), drag = new Vector3(), nothing = new Float32Array(4);
  const tyres = ['rear', 'front'].map((name) => ({ name, last: new Vector3(), owed: 0, dug: 0, burn: 0, heat: 0 }));
  const UP = new Vector3(0, 1, 0), rect = [0, 0, 0, 0], area = [0, 0, 0, 0]; // the last two, for `photo`: what the puffs cover in the picture, and seen from the sun
  const cell = (v, size) => max(0, min(size, floor((v * 0.5 + 0.5) * size)));
  let next = 0, live = 0, wheels = null, packed = 0, looked = 0, owed = 0, beaten = 0, plunged = 0, nearest = 0, clock = 0, frame = 0, pull = 0; // the last three: seconds so far, and since the last picture; how fast the wake takes smoke along, 1/s

  const volume = quality.photo && createVolume(gl, quality, S), atlas = !volume && bake(gl), show = !volume && program(gl, VS(quality), FS(quality)), vao = gl.createVertexArray(), buffer = gl.createBuffer();
  const lay = program(gl, LAY_VS, LAY_FS(quality, S)), edges = quality.hdr && program(gl, LAY_VS, EDGE_FS(quality, S)), small = target(gl, [[UNIT.uWork, quality.hdr ? gl.RGBA16F : gl.RGBA8]]), empty = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(i, 1); }
  gl.bindVertexArray(null);

  /** For `photo`: eddies of two sizes that turn over in time, and the air that the bike drags along behind it. */
  function stirred({ p, v, age }, dt) {
    const { x, y, z } = p, t = clock, a = 0.4 * min(1, 2 * age) * dt, b = 0.3 * min(1, 4 * age) * dt; // each axis goes by the other two alone, so the air is neither pressed together nor torn apart
    p.x += a * (sin(1.9 * z + 0.9 * t) + cos(2.3 * y - 0.7 * t)) + b * (sin(5.3 * z - 1.7 * t) + cos(4.7 * y + 1.3 * t));
    p.y += a * (sin(2.1 * x - 0.8 * t) + cos(1.7 * z + 0.6 * t)) + b * (sin(4.9 * x + 1.5 * t) + cos(5.6 * z - 1.1 * t));
    p.z += a * (sin(2.2 * y + 0.7 * t) + cos(1.8 * x + 0.9 * t)) + b * (sin(5.1 * y - 1.4 * t) + cos(5.9 * x - 1.6 * t));
    const along = 1 - exp(-pull * dt * exp(-2 * ((x - wake.x) ** 2 + (y - wake.y) ** 2 + (z - wake.z) ** 2)));
    v.multiplyScalar(1 - along).addScaledVector(drag, along);
  }
  function move(s, dt) {
    const slow = exp(-2.4 * dt), way = (1 - slow) / 2.4;
    s.age += dt;
    const left = max(0, 1 - s.age / s.life);
    s.p.addScaledVector(s.v, way).addScaledVector(WIND, dt);
    s.v.multiplyScalar(slow);
    if (volume) { if (s.kind === MIST) s.v.y -= 6 * dt; else stirred(s, dt); }
    s.r = s.small + s.grow * (1 - exp(-1.3 * s.age) + 0.12 * s.age);
    s.p.y = max(s.p.y + s.rise * dt, s.floor + 0.45 * s.r); // it cannot sink into the ground, so it swells upwards
    s.thick = max(0, s.dense * (0.35 / (s.r + 0.15)) ** 1.1 * min(1, s.age * 25) * left * left - 0.03); // the last bit of it covers much and shows nothing
  }
  /** Works out how much smoke lies between a puff and the sun, and above it. */
  function shade(s, share) {
    let sun = 0, sky = 0;
    for (const o of puffs) {
      if (o.age >= o.life || o === s) continue;
      const x = o.p.x - s.p.x, y = o.p.y - s.p.y, z = o.p.z - s.p.z, along = x * SUN.x + y * SUN.y + z * SUN.z, near = 1 / (o.r * o.r);
      if (along > 0) sun += o.thick * max(0, 1 - (x * x + y * y + z * z - along * along) * near);
      if (y > 0) sky += o.thick * max(0, 1 - (x * x + z * z) * near);
    }
    s.sun += (0.2 + 0.8 * exp(-0.6 * sun) - s.sun) * share;
    s.sky += (0.35 + 0.65 * exp(-0.45 * sky) - s.sky) * share;
  }
  /** A new puff at a place on the ground, for the caller to push; end with look(). None while the oldest still lasts. */
  function start(x, y, z) {
    const s = puffs[next];
    if (s.age < s.life) return null;
    next = (next + 1) % COUNT;
    s.p.set(x, y, z); s.floor = y; s.turn = rand() * 2 * PI; s.spin = some(1); s.cloud = floor(rand() * CLOUDS) + (rand() < 0.5 ? 0.5 : 0);
    return s;
  }
  /** What the puff is like, and where it is now, `age` seconds after it was made. */
  function look(s, age, kind, life, small, grow, dense, rise) {
    s.kind = kind; s.life = life * between(0.7, 1); s.small = small * sqrt(FEW); s.grow = grow * between(0.75, 1.25) * sqrt(FEW); s.dense = dense * between(0.7, 1.3) * FEW ** 1.4; s.rise = rise * between(0.5, 1.5);
    s.age = 0;
    move(s, age); shade(s, 1);
  }
  /** One puff where a tyre slides over the ground, `age` seconds ago on the way from `last` to `contact`. burn: 0 to 1. */
  function burnOff({ n, t }, vel, burn, locked, last, back, age, rate) {
    const s = start(contact.x + (last.x - contact.x) * back, contact.y + (last.y - contact.y) * back, contact.z + (last.z - contact.z) * back);
    if (!s) return;
    if (!locked && rand() < 0.35) { // some sticks to the spinning tyre and leaves it farther up
      const up = between(0.3, 1.5), away = slip.length() * between(0.1, 0.24);
      s.p.addScaledVector(n, WHEEL_RADIUS * (1 - cos(up))).addScaledVector(t, -WHEEL_RADIUS * sin(up));
      s.v.copy(t).multiplyScalar(-cos(up) * away).addScaledVector(n, sin(up) * away);
    } else s.v.copy(slip).multiplyScalar(0.04 + 0.3 * rand() ** 1.5).addScaledVector(n, slip.length() * 0.1 * rand() ** 2);
    s.v.addScaledVector(vel, 0.12); s.v.x += some(0.7); s.v.y += 0.4 * rand(); s.v.z += some(0.7);
    const small = min(0.7, 0.13 + 1.2 * vel.length() / rate); // no gaps between them when it goes fast
    if (locked) look(s, age, THIN, 2.6, small, 0.4, 0.6 * burn, 0.12); else look(s, age, SMOKE, LIFE, small, 0.55, 3.4 * burn, 0.35);
  }
  /** Water beaten to mist at `contact`, behind a wheel or a body at v m/s. */
  function mist({ n, t, deep }, vel, v) {
    const s = start(contact.x, contact.y, contact.z);
    if (!s) return;
    s.v.copy(vel).multiplyScalar(0.3).addScaledVector(t, -0.12 * v * rand()).addScaledVector(n, 0.12 * v * rand()); s.v.x += some(0.08 * v); s.v.z += some(0.08 * v);
    if (!volume) return look(s, 0, MIST, 0.9, 0.12, 0.6, 0.9 * deep, -0.4);
    // what the tyre presses out stands up in a sheet on each side, and what it carries along comes off behind it
    const up = rand(), behind = rand() < 0.3;
    aside.crossVectors(n, t).multiplyScalar(rand() < 0.5 ? -1 : 1);
    s.v.copy(vel).multiplyScalar(0.25 + 0.2 * rand()).addScaledVector(n, v * (behind ? 0.1 + 0.2 * up : 0.05 + 0.2 * up)).addScaledVector(aside, v * (behind ? 0.03 : 0.1 + 0.16 * up)); s.v.x += some(0.03 * v); s.v.z += some(0.03 * v);
    const age = rand() * frame;
    s.p.addScaledVector(vel, -age);
    look(s, age, MIST, 0.7, 0.1, 0.55, 0.45 * deep, -0.2);
  }
  /** Dry earth that a wheel throws up at `contact`; much: 0 to 1, by how fast it rolls and how much it slides. */
  function trail({ n, t }, vel, much) {
    const s = start(contact.x, contact.y, contact.z);
    if (!s) return;
    s.v.copy(slip).multiplyScalar(0.05 + 0.22 * rand()).addScaledVector(vel, 0.1).addScaledVector(n, 0.4 + 1.4 * much * rand()).addScaledVector(t, -0.6 * rand()); s.v.x += some(0.5); s.v.z += some(0.5);
    look(s, 0, DUST, 1.6 + 1.6 * much, 0.16 + 0.1 * much, 0.6 + 0.5 * much, 0.2 + 1.5 * much, 0.18);
  }
  function dust({ pos, n }, much) {
    for (let i = (4 + 8 * much) / FEW; i > 0; i--) {
      const a = rand() * 2 * PI, out = between(0.6, 1.4 + 1.8 * much), s = start(pos.x - n.x * WHEEL_RADIUS, pos.y - n.y * WHEEL_RADIUS, pos.z - n.z * WHEEL_RADIUS);
      if (!s) return;
      s.v.set(cos(a) * out, 0.3 * rand(), sin(a) * out);
      look(s, 0, DUST, 1.9, 0.12, 0.55, 0.5 + 0.8 * much, 0.1);
    }
  }

  /** Finds the puffs in the picture and puts them first in `order`, the farthest first. Returns how many. */
  function arrange(e) {
    const wide = hypot(e[0], e[4], e[8]), tall = hypot(e[1], e[5], e[9]);
    let count = 0;
    for (const s of puffs) {
      const { x, y, z } = s.p, far = e[3] * x + e[7] * y + e[11] * z + e[15];
      s.far = 0;
      if (s.age >= s.life || far < 0.5 || !s.thick) continue;
      s.size = min(s.r, 0.6 * far);
      s.x = (e[0] * x + e[4] * y + e[8] * z + e[12]) / far; s.y = (e[1] * x + e[5] * y + e[9] * z + e[13]) / far; s.w = s.size * wide / far; s.h = s.size * tall / far;
      if (abs(s.x) < 1 + s.w && abs(s.y) < 1 + s.h) { s.far = far; count++; }
    }
    for (let i = 1; i < COUNT; i++) { // nearly in order already, since the last picture
      const s = order[i];
      let k = i;
      for (; k && order[k - 1].far < s.far; k--) order[k] = order[k - 1];
      order[k] = s;
    }
    return count;
  }
  /** In `photo`: all of them as one body, see photo/volume.js. count: how many are in the picture; the others throw a shadow into it. */
  function drawBody(count, bound) {
    const { right, up } = volume;
    rect[0] = rect[1] = 1; rect[2] = rect[3] = -1; area[0] = area[1] = 1e9; area[2] = area[3] = -1e9;
    let o = 0, near = 1e9, far = 0;
    for (let i = 0; i < COUNT; i++) {
      const s = order[i], { p, x, y, w, h } = s, seen = i < count, r = seen ? s.size : s.r, thick = s.age < s.life ? s.thick * (seen ? smoothstep(s.far, 0.5, 1.7) : 1) : 0;
      if (seen) {
        near = min(near, s.far - r); far = max(far, s.far + r);
        rect[0] = min(rect[0], x - w); rect[1] = min(rect[1], y - h); rect[2] = max(rect[2], x + w); rect[3] = max(rect[3], y + h);
      } else if (!thick) continue;
      const a = p.dot(right), b = p.dot(up);
      area[0] = min(area[0], a - r); area[1] = min(area[1], b - r); area[2] = max(area[2], a + r); area[3] = max(area[3], b + r);
      data[o++] = p.x; data[o++] = p.y; data[o++] = p.z; data[o++] = r;
      data[o++] = s.turn; data[o++] = s.cloud; data[o++] = thick; data[o++] = s.age / s.life;
      data[o++] = s.sun; data[o++] = s.sky; data[o++] = s.kind; data[o++] = s.floor;
    }
    if (!o) return;
    near = max(near, 0.3); area[2] -= area[0]; area[3] -= area[1];
    for (let i = 0; i < 4; i++) rect[i] = max(-1, min(1, rect[i]));
    gl.enable(gl.BLEND); gl.depthMask(false); gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, o);
    volume.cast(vao, o / 12, area, bound);
    if (count) {
      const wide = small.width, tall = small.height / 2;
      volume.fill(vao, count, rect, near, far);
      gl.disable(gl.BLEND);
      small.bind();
      gl.viewport(0, tall, wide, tall); edges.use(); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
      volume.look(rect, near, far, small, wide, tall);
      gl.enable(gl.BLEND);
      over(bound, rect[0], rect[1], rect[2], rect[3], wide, tall);
      layBoth();
      gl.disable(gl.SCISSOR_TEST);
    }
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.CULL_FACE);
  }
  /** Makes ready to lay the small picture over the part of the big one from `left` to `right` and `low` to `high`. */
  function over(bound, left, low, right, high, wide, tall) {
    gl.enable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, bound);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    const a = cell(left, wide), b = cell(low, tall);
    gl.enable(gl.SCISSOR_TEST); gl.scissor(S * a, S * b, S * (cell(right, wide) + 1 - a), S * (cell(high, tall) + 1 - b));
    gl.activeTexture(gl.TEXTURE0 + UNIT.uWork); gl.bindTexture(gl.TEXTURE_2D, small.textures[0]);
    lay.use();
    gl.bindVertexArray(empty);
  }
  function layBoth() {
    gl.uniform1i(lay.at.uNear, 0); gl.depthFunc(gl.LEQUAL); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.uniform1i(lay.at.uNear, 1); gl.depthFunc(gl.GREATER); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthFunc(gl.LESS);
  }
  /** Draws the puffs into the small picture and makes ready to lay it over the big one. side: 1 for those farther than `middle`, -1 for the nearer ones; one beside it is shared out. Returns whether there is anything. */
  function paint(count, middle, side, bound) {
    let o = 0, left = 1, right = -1, low = 1, high = -1; // the part of the picture they cover
    for (let i = 0; i < count; i++) {
      const s = order[i], { p, far, x, y, w, h } = s, thick = s.thick * smoothstep(far, 0.5, 1.7) * smoothstep((far - middle) * side, -0.4, 0.4);
      if (thick <= 0) continue;
      nearest = far;
      left = min(left, x - w); right = max(right, x + w); low = min(low, y - h); high = max(high, y + h);
      data[o++] = p.x; data[o++] = p.y; data[o++] = p.z; data[o++] = s.size;
      data[o++] = s.turn + s.spin * (1 - exp(-0.7 * s.age)); data[o++] = s.cloud; data[o++] = thick; data[o++] = 0.35 * s.age / s.life;
      data[o++] = s.sun; data[o++] = s.sky; data[o++] = s.kind; data[o++] = s.floor;
    }
    if (!o) return false;
    const wide = small.width, tall = quality.hdr ? small.height / 2 : small.height;
    small.bind();
    gl.disable(gl.SCISSOR_TEST);
    gl.clearBufferfv(gl.COLOR, 0, nothing);
    gl.disable(gl.DEPTH_TEST);
    if (edges) { gl.viewport(0, tall, wide, tall); edges.use(); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.viewport(0, 0, wide, tall);
    gl.activeTexture(gl.TEXTURE0 + UNIT.uWork); gl.bindTexture(gl.TEXTURE_2D, atlas);
    show.use();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, o);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 8, o / 12);
    over(bound, left, low, right, high, wide, tall);
    return true;
  }

  return {
    update(bike, dt) {
      const { vel, sim } = bike;
      bikeAt.copy(bike.pos);
      if (bike.wheels !== wheels) { // put back to the start or to its last good place: a clean go
        wheels = bike.wheels; packed = 0;
        for (const s of puffs) s.life = 0;
        for (const tyre of tyres) tyre.burn = tyre.heat = 0;
      }
      clock += dt; frame = dt;
      drag.copy(vel).multiplyScalar(0.55); wake.copy(bike.pos).addScaledVector(bike.F, -0.9); wake.y -= 0.1; pull = 7 * min(1, vel.length() / 5);
      for (const s of puffs) if (s.age < s.life) move(s, dt);
      for (const tyre of tyres) {
        const wheel = wheels[tyre.name], { t, n } = wheel, along = vel.dot(t);
        const hard = 1 - wheel.soil - wheel.turf, rub = wheel.grounded && !wheel.wet ? hard * wheel.slip * smoothstep(max(abs(wheel.speed), abs(along)), 0.5, 5) * min(1, wheel.N / 5) : 0, locked = along > 1.5 && wheel.speed < along * 0.9;
        slip.copy(vel).addScaledVector(n, -vel.dot(n)).addScaledVector(t, -wheel.speed);
        tyre.heat = min(1, tyre.heat * exp(-dt * (1 / COOL + 3 * wheel.wet)) + sqrt(rub * slip.length()) * (locked ? SKID : 1) / HEAT * dt); // water cools it at once
        const burn = rub * smoothstep(tyre.heat, WARM, 1);
        contact.copy(wheel.pos).addScaledVector(n, -WHEEL_RADIUS);
        if (!tyre.burn) tyre.last.copy(contact);
        if (burn > 0.02) {
          const rate = RATE * smoothstep(burn, 0, 0.3);
          for (tyre.owed += rate * dt; tyre.owed >= 1;) { tyre.owed--; const age = tyre.owed / rate; burnOff(wheel, vel, burn ** 0.8, locked, tyre.last, age / dt, age, rate); }
        }
        const v = max(abs(wheel.speed), vel.length());
        if (wheel.deep > 0.1) for (tyre.owed += (volume ? 300 : 60 / FEW) * smoothstep(v, 3, 14) * dt; tyre.owed >= 1; tyre.owed--) mist(wheel, vel, v);
        const loose = (wheel.soil + 0.12 * wheel.turf) * min(1, wheel.N / 5) * min(1, 0.3 * smoothstep(v, 6, 24) + 0.12 * slip.length()); // earth flies off where a tyre slides, and a little wherever it rolls fast
        if (loose > 0.03) for (tyre.dug += RATE * (0.12 + 0.6 * loose) * dt; tyre.dug >= 1; tyre.dug--) trail(wheel, vel, loose);
        tyre.burn = burn;
        tyre.last.copy(contact);
      }
      const plunge = bike.crashed ? bike.plunge + bike.ragdoll.plunge : 0, hit = max(0, plunge - plunged);
      plunged = plunge;
      if (bike.crashed) for (const { pos, vel, deep } of [bike, bike.ragdoll]) if (hit || deep > 0.1) {
        const v = hypot(vel.x, vel.z);
        slip.copy(vel).divideScalar(v || 1);
        for (beaten += (hit + 70 * deep * smoothstep(v, 3, 12) * dt) / FEW; beaten >= 1; beaten--) { contact.set(pos.x + some(0.6), 0.06, pos.z + some(0.6)); mist({ n: UP, t: slip, deep: 0.3 }, vel, max(v, 2 * hit)); }
      }
      if (sim.packed > packed) for (const { name } of tyres) if (wheels[name].grounded && !wheels[name].wet) dust(wheels[name], sim.packed / TUNING.packTime);
      packed = sim.packed;
      for (owed += COUNT * 8 * dt; owed >= 1; owed--) { // each of them eight times a second
        const s = puffs[looked = (looked + 1) % COUNT];
        if (s.age < s.life) shade(s, 0.5);
      }
      live = 0;
      for (const s of puffs) if (s.age < s.life) live++;
    },
    draw(camera, bound) {
      if (!live) return;
      const { near, far: end } = camera, e = camera.viewProj.elements, count = arrange(e);
      if (volume || count) small.resize(gl.drawingBufferWidth / S, Math.round(gl.drawingBufferHeight / S) * (quality.hdr ? 2 : 1));
      if (volume) return drawBody(count, bound);
      if (!count) return;
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE);
      if (quality.hdr) {
        if (paint(count, 0, 1, bound)) layBoth();
      } else { // no depth to read: what lies beyond the bike, behind all that is nearer than it, then what lies before the bike, behind all that is nearer than the smoke
        const middle = e[3] * bikeAt.x + e[7] * bikeAt.y + e[11] * bikeAt.z + e[15];
        for (let side = 1; side > -2; side -= 2) if (paint(count, middle, side, bound)) {
          gl.uniform1f(lay.at.uDeep, 1 - 2 * near * (end / (side > 0 ? max(middle, nearest) : nearest - 0.3) - 1) / (end - near));
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
      }
      gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.CULL_FACE);
    },
  };
}
