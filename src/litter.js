// What grows and lies on the lot round the camera. Where the map has grass, blades of it, thicker from profile to profile; in `ultra` also weeds in the joints, the cracks and at the foot of things, fallen leaves and loose stones.
// With `photo` the blades are those of photo/lawn.js, and the rest is found here but drawn by photo/strewn.js.
// The graphics card finds the places itself, for every picture anew, from the same maps the asphalt is drawn with: so all of it is always there, though it is nowhere stored.
import { BLOCKS, program } from './gl.js';
import { HAZE_GLSL } from './fog.js';
import { CRACKED, DICE, START, SWARD_GLSL, lawn } from './ground-look.js';
import { TOP } from './detail/cover.js';
import { LAMPS_GLSL } from './lamps.js';
import { DETAIL, SUN } from './look.js';
import { N, rng } from './noise.js';
import { SHADOW_GLSL } from './shadows.js';
import { ENV_GLSL } from './sky.js';
import { evening } from './stored.js';
import { COVERED, FAR, rise } from './terrain.js';
import { HOLES, PARK, spread } from './park.js';
import { BARRIERS, CONTAINERS, FEATURES, LOT, STACKS } from './world.js';
import { createLawn } from './photo/lawn.js';
import { LEAVES_THERE, STONES_THERE, STREWN, STREWN_FS, STREWN_VS } from './photo/strewn.js';

const { cos, sin, PI } = Math, HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler2DShadow; precision highp sampler2DArrayShadow;\n';
const WEEDS = 0, LEAVES = 1, STONES = 2, TURF = 3;
/** What is looked for: metres between places, and how many of them a side; hole: the width of the finer square inside this one. */
const fields = (quality) => [...(quality.photo ? [] : lawn(quality)).map(([gap, side, blades], i, [near]) => ({ kind: TURF, gap, side, blades, hole: i * near[0] * near[1] })), ...(COVERED ? [] : [{ kind: WEEDS, gap: 0.4, side: 124 }]), ...(quality.photo ? [{ kind: LEAVES, gap: 0.22, side: 160 }, { kind: STONES, gap: 0.2, side: 90 }] : quality.fine > 1 ? [{ kind: LEAVES, gap: 0.5, side: 100 }, { kind: STONES, gap: 0.24, side: 80 }] : [])];
const bare = [...HOLES, ...PARK.map((p) => { const b = { x0: LOT, x1: -LOT, z0: LOT, z1: -LOT }; spread(p, (x, z) => { b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.z0 = Math.min(b.z0, z); b.z1 = Math.max(b.z1, z); }); return b; })];
const vec2 = (x, z) => `vec2(${x.toFixed(4)}, ${z.toFixed(4)})`;
/** Leaves a box bare: from its middle a along its yaw and b to either side. */
const none = (x, z, a, b, s = 0, c = 1) => `  if (all(lessThan(abs((p - ${vec2(x, z)}) * mat2(${vec2(s, c)}, ${vec2(c, -s)})), ${vec2(a, b)}))) vAt.w = 0.;`;
const covered = [...FEATURES.map(({ x, z, sin: s, cos: c, length, width }) => none(x + s * length / 2, z + c * length / 2, length / 2, width / 2, s, c)), // nothing grows through a ramp
  ...bare.map((b) => none((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, (b.z1 - b.z0) / 2 + 1.2, (b.x1 - b.x0) / 2 + 1.2))].join('\n'); // shortcut: a box round each hole, so the corners beside a round or turned one stay bare; its outline, once a map of the game has one in the grass

export const HIGH = `
/** Height of the ground: detail/cover.js keeps it in two numbers, which cannot be blended before they are put together. */
float high(vec2 p) {
  vec2 at = p * ${(0.5 * N / LOT).toFixed(6)} + ${N / 2 - 0.5}, f = fract(at); ivec2 i = ivec2(floor(at)); vec4 h;
  for (int k = 0; k < 4; k++) h[k] = dot(texelFetch(uDetail, ivec3(clamp(i + ivec2(k & 1, k >> 1), 0, ${N - 1}), ${DETAIL.cover}), 0).ba, vec2(256, 1)) * ${(255 * TOP / 65535).toFixed(8)};
  return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
}
`.slice(1);

// One point per place. vAt: where, and how big, 0 for nothing; vMore: three numbers of its own, and how far it is turned. Of grass: where and how high, m; how steep the ground is along x and z, how dry the blades are, and a number of its own.
const FIND_VS = ({ photo }) => `${HEAD}${BLOCKS}${DICE}
uniform sampler2DArray uDetail;
uniform vec2 uField;
uniform int uKind;
out vec4 vAt, vMore;
/** How deep a place in one paving lane lies in a crack: see ground-look.js. */
float crackAt(vec2 p, float broad, float fine, float bad) { return textureLod(uDetail, vec3((p + .9 * vec2(broad, fine)) / ${CRACKED.toFixed(1)}, ${DETAIL.cracks}), 0.).a * (.7 + .3 * bad) * step(.001, bad); }
${COVERED ? `${SWARD_GLSL}
${HIGH}` : ''}void find(vec3 world, float distance, vec2 cell) {${START}${COVERED ? `
  vec2 edge = (textureLod(uDetail, vec3(p * ${(0.5 / LOT).toFixed(8)} + .5, ${DETAIL.cover}), 0.).rg - .5) * ${2 * FAR}.;
  float made = max(edge.x, edge.y);
  vAt.y += high(p);
  if (uKind == ${TURF}) { // longer in tufts and where nobody rides, short and thin at the edge of the dirt
    vec2 bump = bumps(p, vec2(.05, 0), vec2(0, .05));
    vAt.w = step(.1, vAt.w) * step(made, -.06 - .5 * vMore.z * vMore.z) * (.065 + .03 * vMore.x + .025 * clamp(bump.x, -1., 1.2) + .035 * smoothstep(.2, 1.3, broad + .5 * fine)) * mix(.55, 1., smoothstep(.1, 1.5, -made)) * (1. + .9 * step(.985, vMore.y));
    vMore = vec4((high(p + vec2(.4, 0)) - high(p - vec2(.4, 0))) / .8, (high(p + vec2(0, .4)) - high(p - vec2(0, .4))) / .8, parched(broad, fine, bump, made), vMore.w);
    return;
  }
  vAt.w *= step(vMore.z, uKind == ${STONES} ? .05 + .5 * step(-.1, edge.y) + .35 * (step(-.9, edge.x) - step(0., edge.x)) : ${photo ? '.02 + .2 * smoothstep(.5, 0., abs(edge.x + .1)) * step(0., fine)' : '.06'});
  if (uKind == ${STONES} || edge.x < 0.) return;` : ''}
  if (uKind == ${LEAVES}) { vAt.w *= ${photo ? LEAVES_THERE : 'step(vMore.z, .11 + .7 * dust + .25 * max(fine, 0.)) * step(rubber, .5)'}; return; }
  if (uKind == ${STONES}) { vAt.w *= ${photo ? STONES_THERE : 'step(vMore.z, .04 + .45 * dust + .1 * max(fine, 0.)) * step(rubber, .4)'}; return; }
  float aside = (fract(lane + .5) - .5) * 3.7, wild = clamp(textureLod(uDetail, vec3(p * .011 + .3, ${DETAIL.lot}), 1.).g * 4.5 - 1.45 + dust, 0., 1.); // here they stand in rows, there hardly any
  if (abs(aside) < uField.x * .5) { // the nearest joint, unless it was sealed
    vec3 joint = dice(vec2(floor(lane + .5), floor(q.y / 29. + 91.)));
    if (turned) p.y -= aside; else p.x -= aside;
    vAt.w *= step(joint.x, .74) * step(vMore.z, .16 + .84 * wild);
  } else {
    vec3 paved = dice(vec2(run, floor(q.y / 53. + run * .37)));
    float bad = smoothstep(.2, .9, broad + 1.5 * paved.y - .95), best = .8;
    vec2 from = p;
    for (int i = 0; i < 8; i++) {
      vec2 at = (cell + dice(cell + float(i) * 7.3).xy) * uField.x;
      float line = crackAt(at, broad, fine, bad);
      if (line > best) { best = line; p = at; }
    }
    vAt.w *= step(.801, best) * step(paved.z, .5) * step(vMore.z, .15 + .85 * wild);
  }
  vAt.xz = p;
  vAt.w *= (.8 + .95 * wild) * (1. - rubber) * step(textureLod(uDetail, vec3(p * ${0.5 / LOT} + .5, ${DETAIL.puddles}), 0.).r, .45); // not under water
}
void main() {
  int side = int(uField.y);
  vec2 middle = uEye.xz + uAhead.xz / (length(uAhead.xz) + .01) * uField.x * uField.y * .42;
  vec2 cell = floor(middle / uField.x) + vec2(gl_VertexID % side, gl_VertexID / side) - floor(uField.y * .5);
  vec3 r = dice(cell + float(uKind) * 57.3);
  vMore = vec4(dice(cell + 31.7), r.z * 6.2832);
  vec2 p = (cell + r.xy) * uField.x;
  vAt = vec4(p.x, 0., p.y, .4 + .6 * vMore.x);
  if (max(abs(p.x), abs(p.y)) > ${(LOT - 0.6).toFixed(1)}) vAt.w = 0.;
  if (uKind == ${LEAVES} && vMore.y > ${photo ? '.99' : '.9'}) { // a few go with the wind, in hops
    float t = uEye.w * (.1 + .1 * r.x) + r.y, gone = fract(t), hop = abs(sin(t * 31.));
    p += vec2(.8, .6) * (gone - .5) * 9. + .25 * sin(t * vec2(13., 17.));
    vAt = vec4(p.x, .16 * hop * hop, p.y, vAt.w * smoothstep(0., .08, gone) * smoothstep(1., .92, gone));
    vMore.w += t * 23.;
    vMore.z *= .4;
  }
  find(vec3(p.x, 0, p.y), 0., cell);
  p = vAt.xz;
${covered}
  gl_Position = vec4(0);
}`;

const DRAW_VS = (quality) => `${HEAD}${BLOCKS}${ENV_GLSL}${LAMPS_GLSL}${SHADOW_GLSL(quality)}${HAZE_GLSL}
layout(location = 0) in vec3 aCorner;
layout(location = 1) in vec4 aAt;
layout(location = 2) in vec4 aMore;
uniform int uKind;
uniform vec3 uField; // m between places, places a side, and the width of the hole, m
uniform float uFlat; // 1: its shadow on the ground
${COVERED ? `uniform sampler2DArray uDetail;\n${SWARD_GLSL}
/** How far within a square in front of the camera, so wide, a place lies: 0 at its rim and outside, 1 from a tenth of the width on. */
float inside(float wide) { vec2 off = abs(aAt.xz - uEye.xz - uAhead.xz / (length(uAhead.xz) + .01) * wide * .42) / wide; return clamp((.5 - max(off.x, off.y)) * 10., 0., 1.); }
` : ''}out mediump vec3 vLight;
void main() {
  float size = aAt.w, w = dot(vec4(aAt.xyz, 1.), vec4(uViewProj[0].w, uViewProj[1].w, uViewProj[2].w, uViewProj[3].w)), far = uKind == ${TURF} ? uField.x * uField.y * .92 : uKind == ${WEEDS} ? 60. : uKind == ${LEAVES} ? 40. : 16.;
${COVERED ? `  if (uKind == ${TURF}) { // no edge anywhere: towards the rim of their square the blades sink into the ground, and those of the next one come up
    float there = inside(uField.x * uField.y);
    size *= uField.z > 0. ? min(there, 1. - inside(uField.z)) * clamp((far - w) / (far * .5), 0., 1.) : there;
  } else ` : ''}size *= clamp((far - w) / (far * .3), 0., 1.);
  gl_Position = vec4(2, 2, 2, 1);
  vLight = vec3(1);
  if (size < (uKind == ${TURF} ? .004 : .02) || w < -.5 || uFlat > 0. && w > 22. || abs(dot(vec4(aAt.xyz, 1.), vec4(uViewProj[0].x, uViewProj[1].x, uViewProj[2].x, uViewProj[3].x))) > w + 1.5) return; // nothing to be seen of it
  float c = cos(aMore.w), s = sin(aMore.w), pixel = 2. * w * uSize.w * length(uUp.xyz), shade = 1., thin = 0.;
  vec3 p, n = vec3(0, 1, 0), tint;
  ${COVERED ? `if (uKind == ${TURF}) { // aCorner: aside, along the blade, which blade
    float t = aCorner.y;
    vec3 own = fract(vec3(aAt.x * 7.13, aAt.z * 5.71, aMore.w) + (aCorner.z + 1.) * vec3(.618, .755, .57));
    float way = own.z * 6.2832 + aMore.w, lay = .1 + .9 * own.y * own.y, tall = size * (.5 + .75 * fract(own.x * 5.3 + own.y));
    vec2 out2 = vec2(cos(way), sin(way)), aside = vec2(-out2.y, out2.x), gust = vec2(.8, .6) * (sin(uEye.w * 1.9 + dot(aAt.xz, vec2(.31, .22))) + .4 * sin(uEye.w * 5.1 + aAt.x * 3. + aCorner.z)) * .09;
    p.xz = (own.xy - .5) * uField.x * 1.3 + (out2 * lay * (.3 + .7 * t) + gust * t) * tall * t + aside * aCorner.x * max(.0042 * (1. - t * t), pixel * (uField.z > 0. ? .65 : .45) * (1. - .7 * t));
    p.y = dot(p.xz, aMore.xy) + tall * t * (1.1 - .4 * lay * t) - .004;
    n = normalize(vec3(-aMore.x, 1., -aMore.y) + .4 * vec3(out2.x * lay, 0., out2.y * lay) + .3 * vec3(aside.x, 0., aside.y) * aCorner.x);
    shade = .38 + .62 * t; thin = .32;
    tint = sward(clamp(aMore.z + .5 * (own.z - .5) * own.x, 0., 1.)) * (1. + .4 * own.y);
  } else ` : ''}if (uKind == ${WEEDS}) { // aCorner: aside, along the blade, which blade
    float t = aCorner.y, broad = step(${COVERED ? '.95' : '.72'}, aMore.y); // some have broad leaves close to the ground
    vec3 own = fract(aMore.xyz * 7.13 + aCorner.z * vec3(.618, .755, .57));
    float way = aMore.w + aCorner.z * 2.4 + own.x, lay = mix(.2 + .7 * own.y, 1.25, broad), tall = size * mix(.29, .14, broad) * (.45 + .55 * own.z);
    vec2 out2 = vec2(cos(way), sin(way)), gust = vec2(.8, .6) * (sin(uEye.w * 1.9 + dot(aAt.xz, vec2(.31, .22))) + .4 * sin(uEye.w * 5.1 + aAt.x * 3. + aCorner.z)) * (.1 - .07 * broad);
    vec2 aside = vec2(-out2.y, out2.x);
    p.xz = out2 * (.012 + .05 * size * own.x + tall * lay * t * (.35 + .65 * t)) + gust * tall * t * t + aside * aCorner.x * max(mix(.0042, .021, broad) * mix(1. - t * t, sin(3.1416 * min(t * .9 + .08, 1.)), broad), pixel * .4 * (1. - t));
    p.y = tall * t * (1.1 - .55 * lay * t);
    n = normalize(vec3(out2.x * lay, 1.2, out2.y * lay) + vec3(aside.x, 0, aside.y) * aCorner.x * .5);
    shade = .3 + .7 * t; thin = .75;
    float dry = smoothstep(.35, .8, fract(aMore.x * 3.7) * .6 + own.x * .5) * (1. - broad);
    tint = mix(mix(vec3(.05, .1, .018), vec3(.12, .19, .032), t), vec3(.4, .3, .13), dry) * (.7 + .5 * own.z);${COVERED ? `
    float worn = textureLod(uDetail, vec3(aAt.xz * ${(0.5 / LOT).toFixed(8)} + .5, ${DETAIL.lot}), 0.).g * 6. - 3.; // as green or as dry as the ground it stands on, see ground-look.js
    tint = mix(tint, mix(vec3(.095, .165, .03), vec3(.31, .285, .09), clamp(.42 + .34 * worn, 0., 1.) * clamp(.42 + .34 * worn, 0., 1.)), .8) * (1.1 + .5 * t);
    shade = .6 + .4 * t;` : ''}
  } else if (uKind == ${LEAVES}) { // aCorner: across, along, 1 off the rib
    vec2 at = aCorner.xy * size * vec2(.034, .048);
    float curl = (.25 + 1.1 * aMore.x) * dot(at, at) * 9., tilt = (aMore.y - .5) * .7;
    p = vec3(at.x, .004 + curl + aCorner.z * .3 * abs(at.x) + max(tilt * at.y, 0.) + max(-tilt * at.y, 0.) * .2, at.y);
    n = normalize(vec3(-.6 * aCorner.x, 1., tilt - .8 * aCorner.y * aMore.x));
    p = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z); n = vec3(c * n.x - s * n.z, n.y, s * n.x + c * n.z);
    thin = .4; shade = .75;
    float k = fract(aMore.y * 5.3);
    tint = k < .45 ? mix(vec3(.52, .33, .045), vec3(.4, .2, .03), aMore.x) : k < .85 ? mix(vec3(.23, .115, .05), vec3(.13, .07, .04), aMore.x) : vec3(.16, .19, .045);
  } else {
    n = normalize(aCorner);
    vec3 rough = fract(aMore.xyz * 9.7 + dot(aCorner, vec3(1.3, 2.7, 4.1)));
    p = aCorner * (.7 + .5 * rough) * vec3(1., .62, .8) * size * size * .021;
    p = vec3(c * p.x - s * p.z, p.y + size * size * .007, s * p.x + c * p.z); n = vec3(c * n.x - s * n.z, n.y, s * n.x + c * n.z);
    shade = .45 + .55 * step(0., aCorner.y);
    tint = mix(vec3(.13, .125, .12), vec3(.36, .34, .31), aMore.y * aMore.y);
  }
  vec3 world = aAt.xyz + p;
  int i = edgeOf(aAt.xyz, 0) < .47 ? 0 : edgeOf(aAt.xyz, 1) < .47 ? 1 : stillAt(aAt.xyz);
  float free = shadowTap(sunPlace(aAt.xyz + vec3(0, .03, 0), i), i, vec2(0));
  if (uFlat > 0.) {
    world += vec3(${(-SUN.x / SUN.y).toFixed(4)}, 0, ${(-SUN.z / SUN.y).toFixed(4)}) * ${COVERED ? 'p.y' : 'world.y'};
    world.y = ${COVERED ? 'aAt.y + ' : ''}.004;
    vLight = 1. - vec3(.72, .69, .62) * (free * clamp((22. - w) / 8., 0., 1.));
  } else {
    float nl = dot(n, uSun.xyz);
    vec3 sun = uSunColor.rgb * (free / 3.1416);
    vLight = tint * (envDiffuse(n) * (uFog.w * shade)${evening ? ' + lampOn(world, n) * shade' : ''} + sun * (max(nl, 0.) * (1. - .3 * thin) + thin * vec3(.75, .9, .35) * max(.35 - .6 * nl, .12)) * min(shade + .2, 1.));
    vLight = haze(vLight, world - uEye.xyz, w);
  }
  gl_Position = uViewProj * vec4(world, 1.);
}`;
const DRAW_FS = `#version 300 es
precision mediump float;
in mediump vec3 vLight;
out vec4 color;
void main() { color = vec4(vLight, 1); }`;

/** The meshes as corners, three numbers each, which the shader bends into shape, and their triangles. */
const BLADE = [[-1, 0], [1, 0], [-0.8, 0.55], [0.8, 0.55], [0, 1]], TURNS = [0, 1, 2, 1, 3, 2, 2, 3, 4], BLADES = Array.from({ length: 10 }, (_, k) => k);
const RIM = [[0, -1], [0.62, -0.62], [1, 0], [0.72, 0.52], [0, 1.1]], AXES = [[1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1]];
const MESHES = [
  [BLADES.flatMap((k) => BLADE.map(([x, t]) => [x, t, k])), BLADES.flatMap((k) => TURNS.map((i) => k * 5 + i))],
  [[[0, 0, 0], ...[1, -1].flatMap((s) => RIM.map(([x, y]) => [x * s, y, +!!x]))], [1, 6].flatMap((o) => [0, 1, 2, 3].flatMap((i) => [0, o + i, o + i + 1]))],
  [[[0, 1, 0], [0, -1, 0], ...AXES], [0, 1].flatMap((up) => [0, 1, 2, 3].flatMap((i) => [up, 2 + i, 2 + (i + 1) % 4]))],
  [BLADES.flatMap((k) => [[-1, 0, k], [1, 0, k], [0, 1, k]]), BLADES.flatMap((k) => [0, 1, 2].map((i) => k * 3 + i))], // blades far away: a triangle each
];

/** Weeds along the foot of whatever stands on the lot: [x, y, z, size, three numbers of its own, turned] each. */
export function atTheFeet() {
  const rand = rng(77), all = [];
  const grow = (x, z, much) => { if (rand() < much) all.push(x, rise(x, z), z, 0.6 + rand() * rand(), rand(), rand(), rand(), rand() * 2 * PI); };
  const along = (x0, z0, x1, z1, much) => {
    const long = Math.hypot(x1 - x0, z1 - z0), wave = rand() * 6;
    for (let s = rand() * 0.4; s < long; s += 0.05 + 0.15 * rand()) grow(x0 + (x1 - x0) * s / long, z0 + (z1 - z0) * s / long, much * (0.5 + 0.5 * sin(s * 0.8 + wave) * cos(s * 0.23)));
  };
  const box = (x, z, yaw, u, v, much) => { // four sides, u along yaw
    const at = (a, b) => [x + sin(yaw) * a + cos(yaw) * b, z + cos(yaw) * a - sin(yaw) * b], corners = [at(-u, -v), at(u, -v), at(u, v), at(-u, v)];
    corners.forEach((c, i) => along(...c, ...corners[(i + 1) % 4], much));
  };
  for (const s of [-1, 1]) { const e = LOT - 0.86; along(-e, s * e, e, s * e, 0.9); along(s * e, -e, s * e, e, 0.9); }
  for (const b of BARRIERS) if (!b.edge) box(b.x, b.z, b.yaw, 1.54, 0.37, 0.4);
  for (const c of CONTAINERS) if (!c.y) box(c.x, c.z, c.yaw, c.halfU + 0.08, c.halfV + 0.08, 0.7);
  for (const f of FEATURES) for (const s of [-1, 1]) { const at = (a, b) => [f.x + f.sin * a + f.cos * b, f.z + f.cos * a - f.sin * b]; along(...at(0.6, s * (f.width / 2 + 0.05)), ...at(f.length - 0.6, s * (f.width / 2 + 0.05)), 0.5); }
  for (const t of STACKS) grow(t.x + 0.33 * cos(t.z), t.z + 0.33 * sin(t.z), 0.4);
  return new Float32Array(all);
}

/** An effect of scene.js, drawn after the marks on the ground. */
export function createLitter(gl, quality) {
  const search = program(gl, FIND_VS(quality), '#version 300 es\nvoid main() {}', { kept: ['vAt', 'vMore'] }), show = quality.photo ? program(gl, STREWN_VS(quality), STREWN_FS) : program(gl, DRAW_VS(quality), DRAW_FS), nothing = gl.createVertexArray(), into = gl.createTransformFeedback();
  const buffer = (data, use = gl.STATIC_DRAW, to = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(to, b); gl.bufferData(to, data, use); return b; };
  function heap({ kind, gap = 0, side = 0, blades = 10, hole = 0 }, places, count) {
    const mesh = (quality.photo ? STREWN : MESHES)[hole ? TURF : kind % TURF];
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    buffer(new Float32Array(mesh[0].flat()));
    buffer(new Uint8Array(mesh[1]), gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, places);
    for (const i of [1, 2]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16 - 16); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null);
    return { kind, gap, side, hole, places, count, vao, corners: kind % TURF ? mesh[1].length : mesh[1].length * blades / BLADES.length };
  }
  const found = fields(quality).map((field) => heap(field, buffer(field.side ** 2 * 32, gl.DYNAMIC_COPY), field.side ** 2)), feet = quality.fine > 1 ? atTheFeet() : [], all = [...found, ...(feet.length ? [heap({ kind: WEEDS }, buffer(feet), feet.length / 8)] : [])];
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  const heaps = () => { for (const { kind, gap, side, hole, vao, count, corners } of all) { gl.uniform1i(show.at.uKind, kind); gl.uniform3f(show.at.uField, gap, side, hole); gl.bindVertexArray(vao); gl.drawElementsInstanced(gl.TRIANGLES, corners, gl.UNSIGNED_BYTE, 0, count); } };
  const blades = quality.photo && COVERED && quality.turf && createLawn(gl, quality);
  return { update() {}, draw(camera) {
    if (blades) blades.draw(camera);
    search.use();
    gl.bindVertexArray(nothing);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, into);
    gl.enable(gl.RASTERIZER_DISCARD);
    for (const { kind, gap, side, places, count } of found) {
      gl.uniform1i(search.at.uKind, kind); gl.uniform2f(search.at.uField, gap, side);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, places);
      gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, count); gl.endTransformFeedback();
    }
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
    gl.disable(gl.RASTERIZER_DISCARD);

    show.use();
    gl.disable(gl.CULL_FACE);
    if (quality.fine > 1) {
      gl.uniform1f(show.at.uFlat, 1);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
      heaps();
      gl.disable(gl.BLEND);
    }
    gl.uniform1f(show.at.uFlat, 0);
    heaps();
    gl.enable(gl.CULL_FACE);
  } };
}
