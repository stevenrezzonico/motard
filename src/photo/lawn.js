// The blades of grass of `photo` round the camera, in rings: close by many and bent, further out fewer and as wide as a pixel needs. A ring does not end: its blades sink into the ground, which looks the same from there on.
import { HIGH } from '../litter.js';
import { BLOCKS, program } from '../gl.js';
import { HAZE_GLSL } from '../fog.js';
import { DICE } from '../ground-look.js';
import { LAMPS_GLSL } from '../lamps.js';
import { DETAIL } from '../look.js';
import { evening } from '../stored.js';
import { SHADOW_GLSL } from '../shadows.js';
import { ENV_GLSL } from '../sky.js';
import { edges } from '../terrain.js';
import { LOT } from '../world.js';
import { BARE, EDGE, HUE, SWARD } from './land.js';
import { blades, createTiles, look } from './tiles.js';

export const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler2DShadow; precision highp sampler2DArrayShadow;\n';

/** The light at a place of the ground: what the passes before the picture know of it, where it is in the picture, else a plain look into the shadow maps. */
export const LIGHT_GLSL = (quality) => `${ENV_GLSL}${LAMPS_GLSL}${SHADOW_GLSL(quality)}
uniform highp sampler2D uShade, uBounce, uSunlit;
vec4 lightOn(vec3 at) { // rgb: of the sky and all round, as envDiffuse(); a: the share of the sun
  vec4 clip = uViewProj * vec4(at, 1.);
  vec2 uv = clip.xy / clip.w * .5 + .5;
  vec4 light = vec4(envDiffuse(vec3(0, 1, 0)) * uFog.w, sunlight(at + vec3(0, .03, 0), vec3(0, 1, 0)));
  if (clip.w < .1 || uv != clamp(uv, 0., 1.)) return light;
  vec2 sun = textureLod(uSunlit, uv, 0.).rg;
  if (abs(sun.g * clip.w - 1.) < .04) light.a = sun.r;
  if (abs(textureLod(uShade, uv, 0.).g * clip.w - 1.) < .04) light.rgb = textureLod(uBounce, uv, 0.).rgb;
  return light;
}`;

// One point per tuft. vAt: where and how high, m, 0 for nothing. vOwn: how steep the ground is along x and z, how dry the grass is, a number of its own. vSky: its light.
const FIND_VS = (quality) => `${HEAD}${BLOCKS}${DICE}
uniform sampler2DArray uDetail;
uniform vec4 uField; // metres between places, places a side, from, reach
uniform float uStalk; // 1: not blades but what stands above them, with seeds at its end
layout(location = 0) in vec2 aTile;
out vec4 vAt, vOwn, vSky;
${LIGHT_GLSL(quality)}${SWARD}${HIGH}
void main() {
  int side = int(uField.y);
  vec2 cell = aTile * uField.y + vec2(gl_VertexID % side, gl_VertexID / side);
  vec3 r = dice(cell + uField.y * 57.3), more = dice(cell + 31.7);
  vec2 p = (cell + r.xy) * uField.x;
  vAt = vOwn = vSky = vec4(0);
  gl_Position = vec4(0);
  if (max(abs(p.x), abs(p.y)) > ${(LOT - 0.6).toFixed(1)}) return;
  vec4 lot = textureLod(uDetail, vec3(p * ${(0.5 / LOT).toFixed(8)} + .5, ${DETAIL.lot}), 0.);
  float broad = lot.g * 6. - 3., fine = lot.b * 6. - 3.;
  vec2 edge = ${EDGE('p', '0.')}, bump = bumps(p, vec2(.05, 0), vec2(0, .05)), grown = growth(broad, fine, bump, max(edge.x, edge.y));
  ${BARE}
  float left = -bared - .3 * r.z + .05; // how far it is from there into the grass
  vec3 at = vec3(p.x, high(p), p.y);
  float far = distance(at, uEye.xyz), there = clamp((uField.w - far) / (uField.w * .35), 0., 1.) * (uField.z > 0. ? smoothstep(uField.z * .7, uField.z, far) : 1.);
  if (left < 0. || there == 0.) return;
  float size = mix(.046 + .022 * more.x + .012 * bump.x, .15 + .13 * more.x + .04 * bump.x, grown.y) * mix(.6, 1., smoothstep(0., .5, left));
  if (uStalk > 0.) size = step(more.z, mix(.05, .35, grown.y)) * mix(.1 + .1 * more.x, .26 + .24 * more.x, grown.y);
  vAt = vec4(at, size * there);
  vOwn = vec4((high(p + vec2(.4, 0)) - high(p - vec2(.4, 0))) / .8, (high(p + vec2(0, .4)) - high(p - vec2(0, .4))) / .8, grown.x, more.y);
  vSky = lightOn(at);
}`;

const DRAW_VS = `${HEAD}${BLOCKS}${DICE}${ENV_GLSL}${HAZE_GLSL}${HUE}
layout(location = 0) in vec3 aCorner; // aside, along the blade, which blade
layout(location = 1) in vec4 aAt;
layout(location = 2) in vec4 aOwn;
layout(location = 3) in vec4 aSky;
uniform vec4 uField;
uniform float uStalk;
out mediump vec3 vLight;
void main() {
  float size = aAt.w, d = (uViewProj * vec4(aAt.xyz, 1.)).w, t = aCorner.y;
  gl_Position = vec4(2, 2, 2, 1);
  vLight = vec3(0);
  if (size < .004 || d < -.3) return;
  vec3 own = dice(vec2(aOwn.w * 871.3 + aCorner.z * 17.13, aOwn.w * 311.7 + aCorner.z * 3.71)), two = dice(own.zx * 531.7 + aCorner.z);
  float way = own.x * 6.2832, tall = smoothstep(.09, .15, size), long_ = size * (.55 + .75 * own.y), lay = mix(.2, 1.15, own.z * own.z) * (1. - .75 * uStalk);
  vec2 to = vec2(cos(way), sin(way));
  // gusts run over the field, and each blade trembles in them
  float gust = sin(dot(aAt.xz, vec2(.31, .22)) - uEye.w * 1.7 + .8 * sin(dot(aAt.xz, vec2(-.13, .19)) + uEye.w * .4));
  vec2 lean = to * lay + vec2(.8, .6) * mix(.05, .2, tall) * (.6 + .6 * gust + .3 * (1. + gust) * sin(uEye.w * 6.3 + two.x * 6.2832));
  float bow = .4 * min(dot(lean, lean), 1.);
  vec3 p = vec3(0, long_ * t * (1. - bow * t), 0), along = vec3(0, long_ * (1. - 2. * bow * t), 0);
  p.xz = (two.xy - .5) * uField.x * mix(1.5, .7, tall) + lean * long_ * t * t; along.xz = lean * long_ * 2. * t;
  p.y += dot(p.xz, aOwn.xy) - .005;
  vec3 world = aAt.xyz + p, v = normalize(uEye.xyz - world), across = vec3(-to.y, 0, to.x), n = normalize(cross(across, along) + vec3(0, 1e-4, 0));
  // never thinner than most of a pixel: what is fewer out there is wider
  vec3 side = normalize(cross(along, v) + 1e-5);
  if (dot(side, across) < 0.) side = -side;
  float wide = mix(.0015, .0024, two.z) * (1. + .5 * tall), need = d * uSize.w * length(uUp.xyz) * .9, far = clamp(need / wide - .6, 0., 1.);
  float seeds = uStalk * smoothstep(.68, .78, t), thick = mix(wide * (1. - t * t) * (.75 + t * .6), mix(.0007, mix(.002, .0045, own.x) * (1.3 - t), seeds), uStalk);
  float clock = uStalk * (1. - tall) * step(.55, own.z) * smoothstep(.72, .8, t);
  thick = mix(thick, .011, clock); far = max(far, uStalk);
  world += normalize(mix(across, side, far)) * aCorner.x * max(thick, need * mix(1. - t, .5 + .5 * seeds, uStalk));

  if (dot(n, v) < 0.) n = -n;
  n = normalize(mix(n + across * aCorner.x * .4, vec3(0, 1, 0), .5 * far)); // out there one blade stands for many, and is as all of them are
  two.xy = mix(two.xy, vec2(.5), .6 * far);
  float nl = dot(n, uSun.xyz), high_ = mix(t * (1. - bow * t) / (1. - bow), .5 + .4 * t, .7 * far), dry = clamp(aOwn.z + .55 * (two.y - .5) + .6 * step(.94, own.z), 0., 1.);
  vec3 tint = mix(vec3(.075, .057, .034), sward(dry) * (1.35 + .7 * two.x) * mix(1., .76, smoothstep(0., mix(14., 36., tall), d)), smoothstep(-.1, .5, high_)), sun = uSunColor.rgb * (aSky.w / 3.1416 * mix(exp2(-2.6 * (1. - high_)), 1., .12));
  tint = mix(tint, mix(vec3(.2, .19, .08), mix(vec3(.3, .22, .12), vec3(.13, .09, .06), own.y * own.y), max(seeds, .3)), uStalk);
  tint = mix(tint, own.y < .5 ? vec3(.42, .29, .02) : vec3(.42, .41, .38), clock); // dandelions, in flower and in seed
  vLight = tint * (aSky.rgb * (.3 + .7 * high_)${evening ? ' + lampOn(world, vec3(0, 1, 0)) * (.3 + .7 * high_)' : ''} + sun * (max(nl, 0.) + max(-nl, 0.) * vec3(.9, 1.05, .45) + .15));
  vec3 h = normalize(uSun.xyz + v);
  float glance = 1. - dot(v, h); glance *= glance; glance *= glance;
  vLight = vLight * 1.08 + aSky.rgb * .035;
  vLight += sun * vec3(.13, .12, .07) * far * pow(max(-dot(v, uSun.xyz), 0.), 3.); // far off, against the sun, as the ground between them glares
  vLight += sun * step(0., nl) * (.04 + .9 * glance) * pow(max(dot(n, h), 0.), 22.) * 2.5; // the sheen of its skin
  vLight = haze(vLight, world - uEye.xyz, d);
  gl_Position = uViewProj * vec4(world, 1.);
}`;
const DRAW_FS = `#version 300 es
precision mediump float;
in mediump vec3 vLight;
out vec4 color;
void main() { color = vec4(vLight, 1); }`;

const RINGS = [
  { gap: 0.1, side: 12, reach: 4.6, mesh: blades(12, [0, 0.3, 0.6, 0.85]) },
  { gap: 0.16, side: 14, reach: 11, mesh: blades(10, [0, 0.5]) },
  { gap: 0.3, side: 12, from: 3, reach: 28, mesh: blades(9, [0, 0.5]) },
  { gap: 0.7, side: 8, from: 9, reach: 75, mesh: blades(8, [0]) },
  { gap: 0.35, side: 12, reach: 40, mesh: blades(2, [0, 0.4, 0.7, 0.78, 0.9]), stalk: 1 },
];

export function createLawn(gl, quality) {
  const search = program(gl, FIND_VS(quality), '#version 300 es\nvoid main() {}', { kept: ['vAt', 'vOwn', 'vSky'] }), show = program(gl, DRAW_VS, DRAW_FS), into = gl.createTransformFeedback();
  const green = (x, z, half) => { const [tar, dirt] = edges(x, z); return Math.max(tar, dirt) < half * 1.42 + 0.2; }; // not in the middle of asphalt or earth
  const rings = RINGS.map((ring) => ({ stalk: 0, ...ring, ...createTiles(gl, { ...ring, there: green }) }));
  const each = (p, run) => { p.use(); for (const r of rings) { gl.uniform4f(p.at.uField, r.gap, r.side, r.from ?? 0, r.reach); gl.uniform1f(p.at.uStalk, r.stalk); run(r); } };
  const find = (r) => r.find(), draw = (r) => r.draw();
  return { draw(camera) {
    look(camera);
    for (const r of rings) r.pick(camera.position);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, into);
    gl.enable(gl.RASTERIZER_DISCARD);
    each(search, find);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
    gl.disable(gl.RASTERIZER_DISCARD);
    gl.disable(gl.CULL_FACE);
    each(show, draw);
    gl.enable(gl.CULL_FACE);
  } };
}
