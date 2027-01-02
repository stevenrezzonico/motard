// The clouds of `photo`: a field of fair-weather cumulus with flat grey bases and torn rims, and thin ice high above it, ray-marched once at the start into the same kind of map as clouds.js makes.
import { UNIT, linear, screen } from '../gl.js';
import { SKY_POWER, SUN, SUN_COLOR, SUN_POWER } from '../look.js';

const vec = (v) => `vec3(${v.map((x) => x.toFixed(4)).join()})`;
const MAP = 3072, TILES = 8, NOISE = 128, PLAN = 1024, LIGHT = 512, LAYERS = 40; // texels a side: of the sky, which is drawn in 8 x 8 pieces, of the noise, of the plan of the field, and of each of the layers of light in it
const WIDE = 60, BASE = 1.25, HIGH = 2.4; // km: the field from side to side, its flat underside above the eye, the room above that

const HASH = `
vec3 random(ivec3 cell) { // pcg3d
  uvec3 v = uvec3(cell) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v >> 8u) / 16777215.;
}`;

// One slice of a block of noise that repeats: R bulges, like cauliflower, of four sizes; GBA three soft noises, mostly to push things about with.
const NOISE_FS = `${HASH}
uniform float uSlice;
out vec4 o;
void main() {
  vec3 at = vec3(vUv, uSlice), soft = vec3(0);
  float bulges = 0., amp = .5;
  for (int k = 0; k < 4; k++) {
    int n = 4 << k;
    vec3 p = at * float(n), f = fract(p), s = f * f * (3. - 2. * f);
    ivec3 c = ivec3(p);
    float near = 1.;
    for (int i = 0; i < 27; i++) {
      ivec3 e = ivec3(i % 3, i / 3 % 3, i / 9) - 1;
      vec3 r = random((c + e + n) % n + n * 7), to = vec3(e) + r - f;
      near = min(near, dot(to, to));
      if (min(e.x, min(e.y, e.z)) >= 0) { vec3 w = mix(1. - s, s, vec3(e)); soft += amp * r.zxy * w.x * w.y * w.z; }
    }
    bulges += amp * (1. - near); amp *= .5;
  }
  o = vec4(bulges, soft) / .9375;
}`;

// The plan of the field: R the square of the height each heap would reach if it were smooth, in km, below 0 between them; G how wide the heap is, in km from its middle.
// None stand before the sun, because its light falls on everything, and none overhead, where one would see nothing but a grey base.
// The 17 picks the weather: another whole number, another sky.
const PLAN_FS = `${HASH}
out vec4 o;
void main() {
  vec2 at = (vUv - .5) * ${WIDE}.;
  float best = -9., wide = 0.;
  for (int k = 0; k < 4; k++) {
    float size = 3.6 / exp2(float(k) * .75);
    vec2 p = at / size + float(k) * 9.3 + 17.;
    ivec2 c = ivec2(floor(p));
    for (int i = 0; i < 9; i++) {
      ivec2 e = c + ivec2(i % 3, i / 3) - 1;
      vec3 r = random(ivec3(e, k + 5));
      vec2 to = (vec2(e) + r.xy - p) * size, middle = at + to;
      // Both for the heap as a whole, or it would end in a straight cut.
      float crowd = smoothstep(-1.2, 1.3, sin(middle.x * .47 + sin(middle.y * .4)) + sin(middle.y * .52 + middle.x * .3 + 2.));
      float most = min(length(middle - vec2(${[SUN.x, SUN.z].map((v) => (v / SUN.y * (BASE + 0.3)).toFixed(3)).join()})) * .5 - .85, length(middle) * .3 - .3);
      float reach = min(size * .55 * sqrt(max(r.z - 1. + .8 * crowd, 0.)), most), high = .8 * (reach * abs(reach) - dot(to, to));
      if (high > best) { best = high; wide = reach; }
    }
  }
  o = vec4(best, max(wide, 0.), 0, 1);
}`;

// uWork: the noise, uSpare: the plan. Places in km, p.y from the underside up.
// cloud(p, lod, fine): how much of the light a km of what is at p swallows. It leaves behind `deep`: how deep p lies in the cloud, about; below 0 the way to the next one.
// A heap is pushed about by the wind, more so its top, then gets bulges of every size down to some metres; how far in it is still thin differs from place to place, so some rims are sharp and others torn.
const CLOUD = `
uniform highp sampler3D uWork;
uniform highp sampler2D uSpare;
const vec3 SUN = ${vec(SUN.toArray())};
float deep;
float cloud(vec3 p, float lod, bool fine) {
  vec4 wide = textureLod(uWork, p / 5.3 + .3, 0.);
  vec2 heap = textureLod(uSpare, (p.xz + (wide.gb - .5) * 1.1 - p.y * vec2(.25, .1)) / ${WIDE}. + .5, 0.).rg;
  float high = max(p.y, 0.);
  deep = min((heap.r - high * high) / (sqrt(abs(heap.r)) + high + .2), p.y + .12);
  if (deep < -.35) return 0.;
  vec4 mid = textureLod(uWork, p.zxy / 1.45, max(lod - 1.7, 0.));
  deep += ((mid.r - .72) * .75 + (wide.r - .7) * .6) * clamp(heap.g * 1.1, .4, 1.);
  if (fine && deep > -.12) {
    vec4 small = textureLod(uWork, (p.yzx + (mid.gba - .5) * .25) / .41, lod + .3);
    deep += (small.r - .7) * (.28 * mid.g + .05) + (textureLod(uWork, (p.zxy + (small.gba - .5) * .08) / .11, lod + 2.2).r - .7) * .09;
  }
  deep = min(deep, p.y + .04 + (mid.b - .5) * .2);
  return clamp(deep / mix(.015, .075, smoothstep(.35, .65, wide.a)), 0., 1.) * mix(35., 90., clamp(p.y * 1.4 + .1, 0., 1.)) * (.04 + smoothstep(.05, .35, heap.g));
}
// Where a place of the field lies in the layers of light, 0 to 1, and back: they are finer towards the middle.
vec2 into(vec2 at) { vec2 x = at / ${WIDE / 2}.; return (sqrt(.04 + 3.2 * abs(x)) - .2) / 1.6 * sign(x) * .5 + .5; }
vec2 outOf(vec2 uv) { vec2 x = uv * 2. - 1.; return (abs(x) * .8 + .2) * x * ${WIDE / 2}.; }`;

// One layer of the light in the field, from the one above: how much cloud lies towards the sun (R) and towards the sky (G), both as 1 / (1 + .1 * depth).
const LIGHT_FS = `${CLOUD}
uniform mediump sampler2D uSpare2;
uniform float uSlice;
out vec4 o;
void main() {
  const float STEP = ${(HIGH / LAYERS).toFixed(5)};
  vec2 at = outOf(vUv);
  float own = .1 * STEP * cloud(vec3(at.x, uSlice * ${HIGH}, at.y), 2., false), sun = textureLod(uSpare2, into(at + SUN.xz / SUN.y * STEP), 0.).r, sky = 0.;
  for (int i = 0; i < 4; i++) sky += .25 * textureLod(uSpare2, into(at + (vec2(i & 1, i >> 1) - .5) * 1.6 * STEP), 0.).g;
  o = vec4(1. / (1. / max(sun, .003) + own / SUN.y), 1. / (1. / max(sky, .003) + own), 0, 1);
}`;

// The sky map; uSpare2: the light. The march strides from cloud to cloud and, once in one, goes back to its very rim, or the strides would show as rings. In it the steps follow how thick it is.
// Light comes from the sun straight, glaring round the sun; scattered a few times, which still shows every bulge; and scattered so often that it only fades with the depth. Then from the blue above and the land below.
// Haze thins the far ones out, so they sink into whatever sky is behind.
const MAP_FS = `${CLOUD}
uniform highp sampler3D uSpare2;
out vec4 o;
float forward(float toSun, float g) { return .0796 * (1. - g * g) * pow(1. + g * g - 2. * g * toSun, -1.5); }
vec3 soft(vec2 at, float z) { return textureLod(uWork, vec3(at, z), 0.).gba; }
void main() {
  vec2 q = vUv * 2. - 1.;
  vec3 d = vec3(q.x + q.y, 0, q.x - q.y) * .5;
  d.y = max(1. - abs(d.x) - abs(d.z), 1e-4);
  d = normalize(d);
  const vec3 LIGHT = ${vec(linear(SUN_COLOR).map((v) => (v * 0.65 + 0.28) * SUN_POWER))}; // whiter than on the ground, as less air lies above
  float toSun = dot(d, SUN), t = ${BASE - 0.1} / d.y, end = min(${BASE + HIGH} / d.y, 30.), through = 1., cover = 0., stride = 0., before = 0., last = -1.;
  float once = 1.7 * mix(forward(toSun, .82), forward(toSun, -.15), .35), twice = 2.1 * mix(forward(toSun, .5), .0796, .4);
  vec3 sum = vec3(0);
  for (int i = 0; i < 160; i++) {
    if (t > end || through < .05) break;
    vec3 p = d * t; p.y -= ${BASE};
    float lod = max(log2(t * .2), 0.), most = .014 + .004 * t, water = cloud(p, lod, true), inner = deep;
    if (water <= 0.) { last = min(inner, -1e-3); before = 0.; stride = max(most * (1. + float(i) * .02), -inner * .45); t += stride; continue; }
    if (last < 0.) { t -= stride * inner / (inner - last); last = 1.; stride = .006; t += stride; continue; }
    float share = 1. - exp(-.5 * (before + water) * stride);
    vec2 open = 10. / max(textureLod(uSpare2, vec3(into(p.xz + SUN.xz * .1), (p.y + SUN.y * .1) / ${HIGH}), 0.).rg, .003) - 10.;
    float shade = open.x + cloud(p + SUN * .012, lod, true) * .026 + cloud(p + SUN * .05, lod, false) * .06;
    vec3 light = LIGHT * (once * exp(-shade) + twice * exp(-.35 * shade) + .088 / (1. + .1 * shade))
      + (${vec([0.16, 0.24, 0.37].map((v) => v * SKY_POWER))} * (.25 + .75 / (1. + .12 * open.y)) + ${vec([0.17, 0.16, 0.15].map((v) => v * SKY_POWER))} * exp(-max(p.y, 0.) * 2.5)) * (.6 + .8 * textureLod(uWork, p / vec3(1.3, .7, .9), lod).g); // the underside is mottled
    light *= .75 + .25 * clamp(inner * 8., 0., 1.); // thin rims have less to scatter with
    float clear = exp(-t / 18.) * smoothstep(30., 12., t);
    share *= through; through -= share; share *= clear;
    sum += light * vec3(1.03, 1., .93 + .07 * clear) * share; cover += share;
    before = water; stride = clamp(.55 / water, .006, most); t += stride;
  }
  // the ice: threads that the wind drew out of a few patches, 8 km up
  vec2 c = mat2(.8, .6, -.6, .8) * d.xz * 8. / max(d.y, .05), e = c + (soft(c * .019, .2).xy - .5) * 9.;
  float ice = soft(e * vec2(.06, .17), .6).y * .55 + soft(e * vec2(.16, .6), .8).z * .33 + soft(e * vec2(.5, 1.6), .1).x * .12;
  ice = smoothstep(.25, .9, ice) * smoothstep(.4, .75, soft(c * vec2(.013, .019), .9).y) * .32 * smoothstep(.05, .3, d.y) * through;
  o = vec4(sum + (${vec([0.95, 0.93, 0.92].map((v) => v * SKY_POWER))} + LIGHT * forward(toSun, .75) * .25) * ice, cover + ice);
}`;

/** startClouds() of clouds.js for `photo`, with the same contract. */
export function startClouds(gl) {
  const { TEXTURE_2D, TEXTURE_3D } = gl, noise = screen(gl, NOISE_FS), plan = screen(gl, PLAN_FS), light = screen(gl, LIGHT_FS), sky = screen(gl, MAP_FS);
  return () => {
    const buffer = gl.createFramebuffer(), other = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    const texture = (unit, format, side, levels, deep) => { // flat, or a block so many layers deep
      const t = gl.createTexture(), kind = deep ? TEXTURE_3D : TEXTURE_2D;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(kind, t);
      if (deep) gl.texStorage3D(kind, levels, format, side, side, deep); else gl.texStorage2D(kind, levels, format, side, side);
      gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      if (unit !== UNIT.uWork) for (const way of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(kind, way, gl.CLAMP_TO_EDGE);
      return t;
    };
    const on = (t, side) => { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, TEXTURE_2D, t, 0); gl.viewport(0, 0, side, side); };

    const block = texture(UNIT.uWork, gl.RGBA8, NOISE, 6, NOISE);
    gl.viewport(0, 0, NOISE, NOISE);
    noise.use();
    for (let i = 0; i < NOISE; i++) {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, block, 0, i);
      gl.uniform1f(noise.at.uSlice, (i + 0.5) / NOISE);
      noise.draw();
    }
    gl.generateMipmap(TEXTURE_3D);

    const field = texture(UNIT.uSpare, gl.RG16F, PLAN, 1);
    on(field, PLAN);
    plan.draw();

    const lit = texture(UNIT.uSpare2, gl.RG16F, LIGHT, 1, LAYERS), turns = [0, 1].map(() => texture(UNIT.uSpare2, gl.RG16F, LIGHT, 1));
    on(turns[0], LIGHT);
    gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.clearColor(0, 0, 0, 1);
    light.use();
    for (let i = LAYERS; i--;) { // drawn flat and then copied: a block that is being read cannot be drawn into
      gl.bindTexture(TEXTURE_2D, turns[0]);
      on(turns.reverse()[0], LIGHT);
      gl.uniform1f(light.at.uSlice, (i + 0.5) / LAYERS);
      light.draw();
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, other);
      gl.framebufferTextureLayer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, lit, 0, i);
      gl.blitFramebuffer(0, 0, LIGHT, LIGHT, 0, 0, LIGHT, LIGHT, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    }

    const map = texture(UNIT.uClouds, gl.RGBA16F, MAP, 6);
    on(map, MAP);
    gl.enable(gl.SCISSOR_TEST);
    for (let i = 0, side = MAP / TILES; i < TILES * TILES; i++) { // in pieces, so that a weak chip can show pictures in between
      gl.scissor((i % TILES) * side, Math.floor(i / TILES) * side, side, side);
      sky.draw();
      gl.flush();
    }
    gl.disable(gl.SCISSOR_TEST);
    gl.generateMipmap(TEXTURE_2D);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    for (const b of [buffer, other]) gl.deleteFramebuffer(b);
    for (const t of [block, field, lit, ...turns]) gl.deleteTexture(t);
    for (const p of [noise, plan, light, sky]) p.delete();
  };
}
