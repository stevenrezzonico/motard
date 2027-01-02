// The clouds, as the sky and the reflections see them: a field of cumulus and some cirrus above it, ray-marched once at the start into a map of the whole sky.
import { UNIT, linear, screen } from './gl.js';
import { SKY_POWER, SUN, SUN_COLOR, SUN_POWER } from './look.js';

const vec = (v) => `vec3(${v.map((x) => x.toFixed(4)).join()})`;
const SUNNY = `vec2(${[SUN.x, SUN.z].map((v) => (v / SUN.y * 1.7).toFixed(3)).join()})`; // where the way to the sun crosses the clouds
const NOISE = 64, FIELD = 1024, TILES = 4; // texels a side of the noise block and of the plan of the cloud field; the sky is drawn in 4 x 4 pieces

/**
 * vec4 clouds(vec3 d): the clouds in the unit direction d: rgb their linear light, a how much of the sky behind they cover. Below the horizon there are none.
 * The map is the upper half of an octahedron laid flat: its middle is straight up, its rim the horizon, so it has no seam and no pole. Its colours are multiplied by their cover.
 */
export const CLOUDS_GLSL = `
uniform mediump sampler2D uClouds;
vec4 clouds(vec3 d) {
  d.y = max(d.y, 0.);
  d /= abs(d.x) + d.y + abs(d.z);
  vec4 c = texture(uClouds, vec2(d.x + d.z, d.x - d.z) * .5 + .5);
  return vec4(c.rgb / max(c.a, 1e-3), c.a);
}`;

const HASH = `
vec3 random(ivec3 cell) { // pcg3d
  uvec3 v = uvec3(cell) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v >> 8u) / 16777215.;
}`;

// One slice of a block of noise that repeats: R bulges, like cauliflower, of three sizes; G soft noise.
const NOISE_FS = `${HASH}
uniform float uSlice;
out vec4 o;
void main() {
  vec3 at = vec3(vUv, uSlice);
  float bulges = 0., soft = 0., amp = .5;
  for (int k = 0; k < 3; k++) {
    int n = 4 << k;
    vec3 p = at * float(n), f = fract(p), s = f * f * (3. - 2. * f);
    ivec3 c = ivec3(p);
    float near = 1.;
    for (int i = 0; i < 27; i++) {
      ivec3 e = ivec3(i % 3, i / 3 % 3, i / 9) - 1;
      vec3 r = random((c + e + n) % n + n * 7), to = vec3(e) + r - f;
      near = min(near, dot(to, to));
      if (min(e.x, min(e.y, e.z)) >= 0) { vec3 w = mix(1. - s, s, vec3(e)); soft += amp * r.x * w.x * w.y * w.z; }
    }
    bulges += amp * (1. - near); amp *= .5;
  }
  o = vec4(bulges / .875, soft / .875, 0, 1);
}`;

// The plan of the cloud field, 56 km a side: the square of the height each heap would reach if it were smooth, in km; below 0 between them.
// None stand before the sun, because its light falls on everything, and none overhead, where one would see nothing but a grey base.
// The 103 picks the weather: another whole number, another sky.
const FIELD_FS = `${HASH}
out vec4 o;
void main() {
  vec2 at = (vUv - .5) * 56.;
  at += .3 * sin(at.yx * 2.3 + vec2(0, 2)) + .12 * sin(at.yx * 6.1 + at);
  float best = -9., near = 9.;
  for (int k = 0; k < 3; k++) {
    float size = 4.2 / (1. + float(k));
    vec2 p = at / size + float(k) * 9.3 + 103.;
    ivec2 c = ivec2(p);
    for (int i = 0; i < 9; i++) {
      ivec2 e = c + ivec2(i % 3, i / 3) - 1;
      vec3 r = random(ivec3(e, k + 5));
      vec2 to = (vec2(e) + r.xy - p) * size, middle = at + to;
      // Both for the heap as a whole, or it would end in a straight cut.
      float crowd = smoothstep(-1., 1.2, sin(middle.x * .55 + sin(middle.y * .4)) + sin(middle.y * .62 + middle.x * .3 + 2.)), most = min(length(middle - ${SUNNY}) * .6 - .6, length(middle) * .3 - .25);
      float reach = min(size * (.46 + .02 * float(k)) * sqrt(max(r.z - 1. + (.95 - .1 * float(k * k)) * crowd, 0.) * 1.4), most);
      if (k == 2) near = min(near, dot(to, to) / (size * size));
      best = max(best, .8 * (reach * reach - dot(to, to)) - smoothstep(.8, .4, reach)); // too small a heap would leave nothing but crumbs
    }
  }
  o = vec4(best * (best > 0. ? 1.5 - 1.6 * near : 1.), 0, 0, 1);
}`;

// The sky map. uWork holds the noise, uClouds still the plan. Everything in km, heights above the widest part of the heaps, which floats at 1.4,
// a little higher here and lower there. Below it each has a belly, rounded like its top but not as deep.
// cloud(p): how deep inside a cloud p lies, about; below 0 the way to the next one. It leaves behind `hull`, the same for the smooth heap, and
// `heart`, the same again. The march strides from cloud to cloud, then halves its way back to the very surface, or the strides
// would show as grain; between clouds it strides longer and longer, so that no way ends in the middle. For the light it looks towards the sun
// in growing strides through ever softer clouds. Haze thins the far ones out, so they sink into whatever sky is behind. Last the cirrus: ice drawn out by the wind, 8 km up.
const SKY_FS = (steps) => `
uniform highp sampler3D uWork;
uniform highp sampler2D uClouds;
out vec4 o;
float hull, heart;
float cloud(vec3 p, float lod) {
  float heap = textureLod(uClouds, p.xz / 56. + .5, 0.).r, squat = 1.;
  p.y += textureLod(uWork, vec3(p.xz / 11., .5), 0.).g - .5;
  if (p.y < 0.) squat = 2.8;
  float high = abs(p.y) * squat;
  hull = heart = (heap - high * high) / (sqrt(abs(heap)) + high + .3);
  if (hull < -.35) return hull / squat;
  float bulge = textureLod(uWork, p / 2.3, max(lod - 2.3, 0.)).r - .72;
  heart += (bulge * (.6 + .45 * clamp(heap, 0., 1.)) + (textureLod(uWork, p.zxy / .47, lod).r - .7) * .2) * clamp(.85 + p.y * .5, .85, 1.);
  return heart;
}
float forward(float toSun, float g) { return .0796 * (1. - g * g) * pow(1. + g * g - 2. * g * toSun, -1.5); }
float soft(float x, float y, float z) { return textureLod(uWork, vec3(x, y, z), 0.).g; }
void main() {
  vec2 q = vUv * 2. - 1.;
  vec3 d = vec3(q.x + q.y, 0, q.x - q.y) * .5;
  d.y = max(1. - abs(d.x) - abs(d.z), 1e-4);
  d = normalize(d);
  const vec3 SUN = ${vec(SUN.toArray())}, LIGHT = ${vec(linear(SUN_COLOR).map((v) => v * SUN_POWER))};
  float toSun = dot(d, SUN), t = .5 / d.y, end = min(3.4 / d.y, 27.), through = 1.;
  vec4 sum = vec4(0);
  float edge = forward(toSun, .72), run = .4, from = t;
  for (int i = 0; i < ${steps}; i++) {
    if (t > end || through < .01) break;
    vec3 p = d * t; p.y -= 1.4;
    float lod = max(log2(t * .17), 0.), deep = cloud(p, lod), step = .012 + .003 * t;
    if (deep <= 0.) { from = t; t += max(step * (1. + float(i) * .03), -deep * .6); continue; }
    if (from < t) {
      for (int k = 0; k < 6; k++) { float mid = (from + t) * .5; if (cloud(d * mid - vec3(0, 1.4, 0), lod) > 0.) t = mid; else from = mid; }
      from = t; run = .4; p = d * t; p.y -= 1.4; deep = cloud(p, lod);
    }
    float open = (1. - .65 * smoothstep(-.12, .3, hull)) * (1. - .45 * smoothstep(.45, -.35, p.y)), inner = heart, behind = 0., last = 0., way = .012 + .0025 * t, facing = 0.;
    for (int k = 0; k < 5; k++) {
      float there = cloud(p + SUN * way, lod);
      if (k == 1 || k == 2) facing += clamp(.35 + .6 * (deep - there) / way, 0., 1.) * .5;
      behind += clamp(there / (.03 + way * .3), 0., 1.) * (way - last) * 80.;
      last = way; way *= 2.7;
    }
    step *= run; run *= 1.25;
    float share = 1. - exp(-min(deep / mix(.12, .05, clamp(p.y * 4. + 1., 0., 1.)), 1.) * 70. * step);
    vec3 light = LIGHT * ((.17 * exp(-.3 * behind) * (.35 + .65 * facing) + .04 * exp(-.04 * behind)) * open + edge * 1.1 * exp(-behind))
      + mix(vec3(.34, .38, .43), vec3(.2, .3, .46), clamp(p.y * 1.1 + .3, 0., 1.)) * (.4 + .6 * exp(-inner * 3.)) * (${(0.4 * SKY_POWER).toFixed(3)} + ${(0.6 * SKY_POWER).toFixed(3)} * open);
    sum += vec4(light, 1) * (through * share * exp(-t * t / 170.));
    through *= 1. - share;
    t += step; from = t;
  }
  vec2 c = mat2(.8, .6, -.6, .8) * d.xz * 8. / max(d.y, .05);
  c.y += soft(c.x * .012, c.y * .012, .2) * 9.;
  float ice = soft(c.x * .012, c.y * .06, .4) * .5 + soft(c.x * .03, c.y * .22, .6) * .3 + soft(c.x * .09, c.y * .7, .8) * .2;
  ice = smoothstep(.4, .8, ice) * smoothstep(.3, .62, soft(c.x * .011, c.y * .017, .9)) * .5 * smoothstep(.05, .3, d.y) * through;
  o = sum + vec4(${vec([1.5, 1.3, 1.1].map((v) => v * SKY_POWER))} + LIGHT * edge * .15, 1) * ice;
}`;

/** Starts the shaders; the function it returns makes what clouds() reads and leaves it bound to its unit for good. Call that once, before the sky is baked into the reflections. It draws: the Frame block must be bound, the viewport is not put back. */
export function startClouds(gl, quality) {
  const size = quality.hdr ? 512 * (1 + 2 * quality.ratio) : 1024; // as fine as the pixels of the screen
  const noise = screen(gl, NOISE_FS), field = screen(gl, FIELD_FS), sky = screen(gl, SKY_FS(quality.hdr ? 110 : 80));
  return () => {
    const target = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    // shortcut: without half-float targets there are no clouds; every WebGL 2 computer has them
    const picture = (side, levels) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA16F, side, side);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      for (const way of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, way, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      gl.viewport(0, 0, side, side);
      return t;
    };

    const block = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + UNIT.uWork);
    gl.bindTexture(gl.TEXTURE_3D, block);
    gl.texStorage3D(gl.TEXTURE_3D, 6, gl.RG8, NOISE, NOISE, NOISE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.viewport(0, 0, NOISE, NOISE);
    noise.use();
    for (let i = 0; i < NOISE; i++) {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, block, 0, i);
      gl.uniform1f(noise.at.uSlice, (i + 0.5) / NOISE);
      noise.draw();
    }
    gl.generateMipmap(gl.TEXTURE_3D);

    gl.activeTexture(gl.TEXTURE0 + UNIT.uClouds);
    const plan = picture(FIELD, 1);
    field.draw();
    const map = picture(size, 6);
    gl.bindTexture(gl.TEXTURE_2D, plan);
    gl.enable(gl.SCISSOR_TEST);
    for (let i = 0, side = size / TILES; i < TILES * TILES; i++) { // in pieces, so that a weak chip can show pictures in between
      gl.scissor((i % TILES) * side, Math.floor(i / TILES) * side, side, side);
      sky.draw();
      gl.flush();
    }
    gl.disable(gl.SCISSOR_TEST);
    gl.bindTexture(gl.TEXTURE_2D, map);
    gl.generateMipmap(gl.TEXTURE_2D);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(target); gl.deleteTexture(plan); gl.deleteTexture(block);
    for (const p of [noise, field, sky]) p.delete();
  };
}
