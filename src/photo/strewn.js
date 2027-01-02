// What grows and lies on the asphalt in `photo`: weeds of five kinds, leaves of three trees, pebbles, grit and twigs. litter.js finds the places; this is what it draws there.
import { HAZE_GLSL } from '../fog.js';
import { BLOCKS } from '../gl.js';
import { SUN } from '../look.js';
import { evening } from '../stored.js';
import { COVERED } from '../terrain.js';
import { HUE } from './land.js';
import { HEAD, LIGHT_GLSL } from './lawn.js';
import { blades } from './tiles.js';

/** A ball of 32 triangles. */
function ball() {
  const at = [[0, 1, 0], [0, -1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1]], turns = [];
  const half = (a, b) => at.push(at[a].map((v, i) => v + at[b][i])) - 1;
  for (const up of [0, 1]) for (let i = 0; i < 4; i++) { const a = 2 + i, b = 2 + (i + 1) % 4, p = half(up, a), q = half(a, b), r = half(b, up); turns.push(up, p, r, p, a, q, r, q, b, p, q, r); }
  return [at, turns];
}
const LEAF = Array.from({ length: 20 }, (_, i) => [(i % 4) / 1.5 - 1, (i >> 2) / 2 - 1, 0]);
/** The meshes of weeds, leaves and stones: corners, three numbers each, and triangles. */
export const STREWN = [blades(10, [0, 0.55]), [LEAF, LEAF.flatMap(([x, y], i) => (x < 0.9 && y < 0.9 ? [i, i + 1, i + 4, i + 1, i + 5, i + 4] : []))], ball()];

/** How much of the places for leaves and for stones is taken; the wind gathers them where the dust lies. */
export const LEAVES_THERE = 'step(vMore.z, .002 + (.02 + dust * dust) * smoothstep(-.7, .9, fine + 1.6 * dust * dust + .5 * sin(p.x * 1.3 + 3. * broad) * sin(p.y * 1.1))) * step(rubber, .3)', STONES_THERE = 'step(vMore.z, .03 + (.12 + 1.2 * dust) * smoothstep(-.7, .9, -fine)) * step(rubber, .4)';

export const STREWN_VS = (quality) => `${HEAD}${BLOCKS}${LIGHT_GLSL(quality)}${HAZE_GLSL}${HUE}
layout(location = 0) in vec3 aCorner; // weeds: aside, along the blade, which blade; leaves: across, along
layout(location = 1) in vec4 aAt; // where, and how big
layout(location = 2) in vec4 aMore; // three numbers of its own, and how far it is turned
uniform int uKind;
uniform float uFlat; // 1: its shadow on the ground
out vec2 vOn;
flat out float vSort;
flat out vec3 vTint;
out mediump vec3 vLight, vHaze;
void main() {
  vec4 clip = uViewProj * vec4(aAt.xyz, 1.);
  float size = aAt.w, d = clip.w, reach = uKind == 0 ? 50. : uKind == 1 ? 40. : 18.;
  size *= clamp((reach - d) / (reach * .3), 0., 1.);
  gl_Position = vec4(2, 2, 2, 1);
  vOn = aCorner.xy; vSort = 0.; vTint = vec3(1); vLight = vHaze = vec3(0);
  vec3 own = fract(aMore.xyz * vec3(17.3, 11.9, 23.7)), p, n = vec3(0, 1, 0), tint = vec3(1);
  if (size < .02 || d < -.5 || uFlat > 0. && d > 22. || uKind == 0 && own.z > .7 || abs(clip.x) > d + 1.5) return;
  float c = cos(aMore.w), s = sin(aMore.w), need = d * uSize.w * length(uUp.xyz), thin = .5, shade = 1.;
  if (uKind == 0) {
    float t = aCorner.y, k = aMore.y${COVERED ? ' * .68' : ''};
    vSort = k < .58 ? 0. : k < .71 ? 1. : k < .82 ? 2. : k < .9 ? 3. : 4.; // tuft of grass, plantain, dandelion, dry stalks, moss
    vec3 one = fract(aMore.xyz * 7.13 + aCorner.z * vec3(.618, .755, .57));
    bool low = vSort == 1. || vSort == 2., tall = vSort == 3. && aCorner.z < 3.;
    float trod = low || vSort == 4. ? 0. : step(.66, own.x); // by a tyre, all to one side
    float long_ = size * (vSort == 4. ? .05 : low ? .055 + .055 * one.z : tall ? .16 + .2 * one.z : .05 + .15 * one.z * one.z), lay = vSort == 4. ? 1. : low ? 1.2 : tall ? .2 : .15 + one.y, way = aMore.w + aCorner.z * 2.4 + one.x;
    vec2 to = vec2(cos(way), sin(way)), lean = mix(to * lay, to * .3 + vec2(c, s), trod) + vec2(.8, .6) * (low ? .01 : .07) * (sin(uEye.w * 1.9 + dot(aAt.xz, vec2(.31, .22))) + .4 * sin(uEye.w * 5.1 + aAt.x * 3. + aCorner.z));
    float up = (vSort == 4. ? .12 * (1. - t * t) : t * (low ? .5 - .42 * t : 1. - .4 * min(dot(lean, lean), 1.) * t)) * (1. - .85 * trod), seeds = tall ? smoothstep(.7, .76, t) : 0.;
    float wide = vSort == 4. ? .035 * size : low ? .016 * size : mix(tall ? .0007 : .0016 * (1. - t * t), .0026 * (1.3 - t), seeds);
    vec3 across = vec3(-to.y, 0, to.x);
    p = vec3(0, up * long_ + .003, 0); p.xz = to * (low ? .004 : .02 * size * one.x) + lean * long_ * t * mix(t, 1., low || vSort == 4. ? .75 : .3);
    p += across * aCorner.x * max(wide, need * .9 * (1. - t));
    n = normalize(vec3(-lean.x * .5, 1., -lean.y * .5) + across * aCorner.x * .35);
    float dry = clamp(.25 + .6 * own.y + .5 * (one.y - .5) + .3 * trod, 0., 1.);
    tint = vSort == 4. ? vec3(.055, .066, .02) : low ? mix(vec3(.075, .1, .032), vec3(.19, .14, .055), step(.86, one.z) + .25 * dry) : tall ? mix(vec3(.22, .17, .09), vec3(.13, .085, .05), seeds) : sward(dry) * (.9 + .6 * one.x);
    shade = low ? .75 + .25 * t : vSort == 4. ? .8 : .35 + .65 * t;
  } else if (uKind == 1) {
    vSort = aMore.y < .5 ? 0. : aMore.y < .76 ? 1. : 2.; // birch, oak, maple
    float half_ = (vSort == 0. ? .02 : .032) * (.6 + .6 * own.x), old = step(.72, own.y), curl = 1. - .93 * old, k = own.z;
    vec2 at = aCorner.xy * vec2(half_ * (vSort == 0. ? .72 : vSort == 1. ? .6 : 1.), half_), bend = (vec2(fract(own.y * 9.), fract(own.y * 27.)) * 1.3 - .35) * curl * .32, high = bend * aCorner.xy * aCorner.xy;
    p = vec3(at.x, .0035 + half_ * (high.x + high.y - min(bend.x, 0.) - min(bend.y, 0.) + curl * .07 * (1. + sin(aCorner.y * 4. + aCorner.x * 3. + own.x * 9.))), at.y); // one that bends down stands on its rim: any lower and its own shadow, 3 mm high, would cover it
    n = normalize(vec3(-2. * bend.x * aCorner.x, 1., -2. * bend.y * aCorner.y - .2 * curl * cos(aCorner.y * 4. + aCorner.x * 3. + own.x * 9.)));
    vTint = old > 0. ? mix(vec3(.05, .035, .025), vec3(.085, .055, .036), k) : k < .6 ? mix(vec3(.1, .056, .032), vec3(.19, .105, .052), k / .6) : k < .88 ? vec3(.27, .16, .055) : k < .97 ? vec3(.37, .25, .05) : vec3(.12, .14, .04);
    thin = .35 * curl;
  } else {
    float twig = step(.93, own.y), r = .0018 + .011 * own.x * own.x * own.x * own.x * own.x;
    n = normalize(aCorner);
    p = n * (1. + .2 * sin(n.zxy * 3.1 + own * 20.) + .13 * sin(n.yzx * 6.3 + own.zxy * 30.)) * (twig > 0. ? vec3(.0016, .0016, .02 + .05 * own.x) : vec3(1., .66, .8) * r) * min(size * 1.6, 1.);
    p.x += twig * .006 * sin(n.z * 3. + own.x * 9.); p.y += twig > 0. ? .0015 : r * .4;
    tint = twig > 0. ? mix(vec3(.075, .055, .04), vec3(.15, .12, .09), own.z) : mix(vec3(.14, .133, .125), vec3(.36, .335, .3), own.z * own.z);
    thin = 0.; shade = .6 + .4 * n.y;
  }
  if (uKind > 0) { p.xz = vec2(c * p.x - s * p.z, s * p.x + c * p.z); n.xz = vec2(c * n.x - s * n.z, s * n.x + c * n.z); }
  vec3 world = aAt.xyz + p;
  vec4 on = lightOn(aAt.xyz);
  if (uFlat > 0.) {
    world += vec3(${(-SUN.x / SUN.y).toFixed(4)}, 0, ${(-SUN.z / SUN.y).toFixed(4)}) * p.y;
    world.y = aAt.y + .003;
    vLight = 1. - mix(vec3(.3), vec3(.74, .7, .64), on.a) * clamp((22. - d) / 8., 0., 1.);
  } else {
    float nl = dot(n, uSun.xyz);
    vLight = tint * (on.rgb * shade${evening ? ' + lampOn(world, n) * shade' : ''} + uSunColor.rgb * (on.a * .025 * (1. - n.y)) + uSunColor.rgb * (on.a / 3.1416 * min(shade + .15, 1.)) * (max(nl, 0.) + thin * vec3(.75, .8, .4) * max(.3 - nl, .1)));
    vHaze = haze(vec3(0), world - uEye.xyz, d);
    vLight *= haze(vec3(1), world - uEye.xyz, d) - vHaze;
  }
  gl_Position = uViewProj * vec4(world, 1.);
}`;

export const STREWN_FS = `${HEAD}
uniform int uKind;
uniform float uFlat;
in vec2 vOn;
flat in float vSort;
flat in vec3 vTint;
in mediump vec3 vLight, vHaze;
out vec4 color;
void main() {
  vec3 tint = vTint;
  float x = abs(vOn.x), t = vOn.y, in_ = 1.;
  if (uKind == 0) {
    if (vSort == 1.) in_ = (t < .2 ? .14 : .1 + .9 * sin(3.1416 * pow((t - .2) * 1.25, .7))) - x; // plantain
    else if (vSort == 2.) in_ = (.13 + .95 * t * (1. - pow(t, 7.)) * (.95 - .6 * fract(t * 4.2 + .3 * sin(t * 11.)))) - x; // the teeth of the dandelion point back
    else if (vSort == 4.) in_ = .75 - t * t - .3 * x + .2 * sin(vOn.x * 9. + t * 14.);
    tint *= vSort == 1. || vSort == 2. ? .82 + .5 * smoothstep(.12, .03, x) : 1.;
  } else if (uKind == 1) {
    float u = t * .5 + .5, side = 0.;
    if (vSort == 2.) { // maple: five lobes round the end of the stalk
      vec2 q = vOn + vec2(0, .4);
      float a = abs(atan(q.x, q.y)), r = length(q), lobe = .5 + .5 * cos(a * 5.8);
      in_ = a > 2.95 ? .03 - x : 1.34 * (.38 + .62 * sqrt(lobe) * (1. - .16 * a)) * (.94 + .06 * sin(a * 34.)) * smoothstep(3.1, 2.3, a) - r;
      in_ = max(in_, t < -.35 ? .03 - x : -1.); side = smoothstep(.9, 1., lobe);
    } else {
      float v = (u - .17) / .83;
      in_ = v < 0. ? .05 - x : (vSort == 0. ? .98 * sin(3.1416 * pow(v, .6)) * (1. - .2 * v) + .06 * fract(v * 13.) : (.2 + .8 * sin(3.1416 * pow(v, 1.25))) * (.72 + .28 * cos(v * 30.))) * (1. - pow(v, 9.)) - x;
      side = smoothstep(.12, .0, abs(fract((v - x * .28) * 7.) - .5)) * step(0., v);
    }
    tint *= (1. + .35 * max(smoothstep(.05, .0, x), .6 * side)) * (.9 + .25 * sin(vOn.x * 5. + vTint.r * 90.) * sin(t * 7. + vTint.g * 70.)) * mix(.7, 1., smoothstep(0., .15, in_));
  }
  if (in_ < 0.) discard;
  color = vec4(uFlat > 0. ? vLight : vLight * tint + vHaze, 1);
}`;
