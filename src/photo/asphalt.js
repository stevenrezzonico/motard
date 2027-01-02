// The asphalt of `photo`, and all that is painted or rubbed on it. Where things are is the same as in ground-look.js, whose function this is a part of: litter.js grows its weeds in the same joints and cracks.
import { DETAIL } from '../look.js';
import { COVERED, HILLY } from '../terrain.js';
import { LOT } from '../world.js';

const WEB = 8.3, K = (0.5 / LOT).toFixed(8); // metres a tile of recipes/cracks.js covers: CRACKED of ground-look.js
const TOP = '.66'; // the mean height of recipes/asphalt.js
const LIGHT = (v) => `${v} * (${v} * (${v} * .3053 + .6822) + .0125)`; // from sRGB
const YOUNG = (v) => (COVERED ? `mix(1., ${v}, .6)` : v); // the asphalt of a track is not as old as that of a lot

/**
 * The middle of groundLook(), between START and the grass. On top of what that has: float high: how high the stone here is, 0 to 1; hollow, sunny: of Mat in surface.js. It leaves albedo, rough and normal as the asphalt has them, and rubber and dust as they came out.
 * mark: for the strips of marks.js.
 */
export const PAVED = (mark) => `
  vec3 paved = ${COVERED ? 'vec3(.5, .3, .7)' : 'dice(vec2(run, floor(q.y / 53. + run * .37)))'};
${mark ? HILLY ? '' : '  if (world.y > .05) return; // on a pad or a ramp\n' : ''}  float far = smoothstep(.005, .018, pixel), top = mix(high, ${TOP}, far); // from there on a stone is no more than a pixel
${mark ? '' : `  if (paint) { // the stripes on a ramp, worn from the tops of the grains; what is painted on the ground belongs to marks.js
    float worn = smoothstep(-.2 - far, .2 + far, 1.5 * (top - ${TOP}) + .25 * fine + .2 * broad - .35);
    albedo = mix(albedo * (vec3(.72, .7, .66) + .06 * fine + .3 * (1. - top)), vec3(.33, .32, .3), worn);
    rough = mix(.58, .85, worn);
    return;
  }
`}  vec2 torn = (p + .9 * vec2(broad, fine)) / ${WEB};
  vec4 old = detailAt(p * ${K} + .5, ${DETAIL.lot}., dx * ${K}, dy * ${K}), web = detailAt(p / ${WEB}, ${DETAIL.cracks}., dx / ${WEB}, dy / ${WEB});
  float aged = ${YOUNG(`2. * ${LIGHT('old.r')}`)}, mottled = ${YOUNG(`2. * ${LIGHT('web.r')}`)}, wave = web.r - .73, grain = clamp(albedo.g * 9., 0., 2.);
  float calm = clamp(detailAt(p / ${WEB}, ${DETAIL.cracks}., vec2(.008, 0), vec2(0, .008)).r - .73, -.06, .06); // without its hairlines: what was poured has soft edges
  dust = old.a;
${mark ? '  albedo *= mix(1., aged * mottled, .7);\n' : `  // every stone has its colour: blue-black, grey, buff or white
  vec3 tint = mix(vec3(.94, .995, 1.07), vec3(1), smoothstep(.055, .085, albedo.g));
  tint = mix(tint, vec3(1.1, 1., .84), smoothstep(.15, .18, albedo.g) * (1. - smoothstep(.27, .36, albedo.g)));
  albedo *= mix(vec3(1), mix(vec3(1.07, 1., .9), tint, smoothstep(.4, .55, top)), 1. - smoothstep(.003, .012, pixel));
  albedo *= mix(vec3(.9, 1., 1.17), vec3(.98, 1., 1.05), clamp(.5 + .9 * (paved.z - .5) + .2 * fine + 1.5 * wave, 0., 1.)) * ((tone + .32 * (paved.x - .5)) * mix(1., aged * mottled, .7)${COVERED ? ' * .84' : ''});
`}
  // the joints between the lanes, some of them sealed, none of them straight
  float seam = (fract(lane + .5) - .5) * 3.7 + .3 * calm, across = turned ? size.y : size.x, tar = 0., crack = 0., patched = 0.;
  vec2 slope = vec2(0.);
  if (abs(seam) < .09 + across) {
    vec3 joint = dice(vec2(floor(lane + .5), floor(q.y / 29. + 91.)));
    float sealed = step(.74, joint.x), half_ = mix(.005 + .05 * max(wave, 0.) + .006 * (1. - top), .022 + .1 * calm + .004 * top, sealed), side = abs(seam);
    float there = clamp((min(side + .5 * across, half_) - max(side - .5 * across, -half_)) / across, 0., 1.) * smoothstep(-.6, .3, fine + joint.y - .4 + sealed);
    tar = there * sealed; crack = there - tar;
    side = sign(seam) * mix(-.5, .3, sealed) * smoothstep(half_ - .012, half_, side) * (1. - smoothstep(half_, half_ + .008, side)) * (1. - far); // crumbled edges, or the rounded ones of the bitumen
    slope = turned ? vec2(0, side) : vec2(side, 0);
  }

  // repairs: squares and trenches of newer asphalt, sealed all round
  vec2 cell = floor(p / 19.);
  vec3 odds = dice(cell + 40.);
  vec3 oil = vec3((odds.yz - .5) * 17., .1 + .5 * odds.x); // a stain in each square without a repair, and one in most parking bays
  if (odds.x > ${COVERED ? '.85' : '.62'}) {
    oil.z = 0.;
    vec3 more = dice(cell + 80.);
    vec2 reach = odds.y > .75 ? vec2(.32, 8.) : mix(vec2(.5, .6), vec2(1.5, 3.), more.xy);
    if (odds.z > .5) reach = reach.yx;
    vec2 off = abs(p - (cell + .5) * 19. - (vec2(more.z, fract(odds.z * 2.)) - .5) * (18. - 2. * reach)) - reach, in2 = clamp(.5 - (off + .01) / size, 0., 1.), out2 = clamp(.5 - (off - .03 - .12 * calm - .006 * top) / size, 0., 1.);
    patched = in2.x * in2.y;
    tar = max(tar * (1. - patched), out2.x * out2.y - patched); crack *= 1. - patched;
    albedo = mix(albedo, vec3(.056, .0575, .06) * (.7 + .5 * odds.z) * (.55 + .45 * grain) * mottled, patched * ${mark ? 'step(.4, odds.y)' : '.9'});
  }

  // cracks, sealed in some lanes
  float bad = smoothstep(.2, .9, broad + 1.5 * paved.y - .95) * (1. - patched);
  if (bad > 0.) {
    vec4 split = detailAt(torn, ${DETAIL.cracks}., dx / ${WEB}, dy / ${WEB});
    float gone = smoothstep(0., .35, bad);
    if (paved.z > .5) { // a band of bitumen, as wide as the one who poured it was careful
      float soft_ = .025 + 2. * pixel, here = smoothstep(-soft_, soft_, .6 - heightAt(torn, ${DETAIL.cracks}., dx / ${WEB}, dy / ${WEB}) + .4 * calm);
      tar = max(tar, here * gone);
      slope -= (split.yz * 2. - 1.) * (8. * here * (1. - here) * gone) * (1. - far); // it stands a little proud
    } else {
      crack = max(crack, min(split.a * (2. - .8 * top), 1.) * gone);
      slope += (split.yz * 2. - 1.) * (.6 * gone);
    }
  }

  oil.xy = p - (cell + .5) * 19. - oil.xy;
  if (${COVERED ? 'false' : `p.y < ${(-LOT + 10).toFixed(1)} && away.x < 78.`}) {
    vec2 bay = floor(p / 3.);
    vec3 drop = dice(bay + 7.);
    oil = vec3(p - (bay + .3 + .4 * drop.yz) * 3., drop.x < .6 ? .1 + .5 * drop.x : 0.);
  }
  float oily = oil.z > 0. ? smoothstep(.35, 1.1, 1.2 - length(oil.xy) / oil.z + 2.2 * wave + .25 * (.6 - top)) : 0.;

  // what lies in them, and on all of it
  vec3 sand = vec3(.182, .174, .157);
  float moss = smoothstep(.1, .8, broad - fine + 3. * wave);
  albedo = mix(albedo, mix(vec3(.016), mix(sand * .55, vec3(.035, .05, .014), moss), smoothstep(-.1, .2, wave + .1 * fine) * .8), crack);
  rough = mix(rough, 1., crack);
  hollow *= 1. - .6 * crack; sunny *= 1. - .75 * crack;
  float worn = clamp(.35 + 2. * wave + .25 * fine, 0., 1.); // bitumen greys
  albedo = mix(albedo, mix(vec3(.014, .014, .0155), vec3(.036, .0355, .035), worn), tar * .96);
  rough = mix(rough, .42 + .35 * worn, tar);
  normal = mix(normal, own, .75 * tar);
  normal.xz += slope;
  normal = normalize(normal);
  hollow = mix(hollow, 1., tar); sunny = mix(sunny, 1., tar);
  float black = rubber * (.35 + .5 * top) * (1. + 1.5 * wave); // it sticks to the tops
  albedo *= 1. - clamp(black * .75, 0., .8);
  rough = mix(rough, .6, clamp(black, 0., 1.));
${COVERED ? `  float crumbs = smoothstep(.62, .54, detailAt(p / 1.3, ${DETAIL.cracks}., dx / 1.3, dy / 1.3).r) * smoothstep(.03, .15, rubber) * (1. - smoothstep(.3, .6, rubber)); // the tyres roll them off and throw them beside the line
  albedo = mix(albedo, vec3(.026), .85 * crumbs);
` : ''}  albedo = mix(albedo, albedo * vec3(.3, .29, .28), oily);
  rough = mix(rough, .5, oily * .8);
  dust = smoothstep(.05, .95, dust * (1.15 + .15 * fine + 1.2 * wave) + .5 * dust * (${TOP} - top)); // first in the gaps
  albedo = mix(albedo, sand, dust * .7);
  rough = mix(rough, .97, dust);`;

/**
 * What marks.js calls marked(), here with the real stones: how much of the pixel is under paint, or under rubber. high: how high the stone below is. Paint gives way on the tops of the stones first, rubber sticks to them.
 * It also leaves albedo, rough and normal as they are there. To paste after drift() of surface.js; it takes derivatives, so call it outside of every branch.
 */
export const MARKED = `
in vec4 vMark; // metres from the middle of the strip, half its width, how much is left of it, and a number of its own
in vec2 vSpot; // the place on the ground, before the strip grew: always one on the paint
float marked(bool paint, float high, float pixel, vec3 own, inout vec3 albedo, inout float rough, inout vec3 normal) {
  vec2 p = vSpot, dx = dFdx(p), dy = dFdy(p), cross_ = vec2(dFdx(vMark.x), dFdy(vMark.x));
  float s = vMark.x, w = vMark.y, left = vMark.z, wide = max(length(cross_), 1e-4), far = smoothstep(.005, .018, pixel), blur = mix(.13, .42, far);
  float share = clamp((min(s + .5 * wide, w) - max(s - .5 * wide, -w)) / wide, 0., 1.);
  high = mix(high, ${TOP}, far);
  float wave = detailAt(p / 2.9 + vMark.w, ${DETAIL.cracks}., dx / 2.9, dy / 2.9).r - .73, broad = drift(p * mat2(.9, .5, -.5, .9) + vMark.w * 90.) - .5;
  if (paint) {
    float ridden = textureLod(uDetail, vec3(p * ${K} + .5, ${DETAIL.lot}), 0.).r, much = .02 + left - .35 * ridden + 1.5 * wave + .5 * broad - .25 * (1. - smoothstep(0., .03, w - abs(s)));
    float there = smoothstep(-blur, blur, 1.25 * much - .7 * high + .18 * far);
    albedo = mix(vec3(dot(albedo, vec3(.3, .6, .1))), albedo, .84) * ((.56 + .34 * smoothstep(.1, .9, much) + .9 * wave) * (1. - ridden * (.25 + .25 * high))); // faded and dirty
    normal = normalize(mix(normal, own, .6));
    rough = .62 - .6 * wave;
    return share * there;
  }
  if (w > .25) { // wider than any tyre: a cover of cast iron, its middle on a whole metre
    const mat2 LEAN = mat2(.707, .707, -.707, .707);
    wave = clamp(wave, -.04, .08);
    vec2 q = p - floor(p + .5), cell = fract(q * LEAN * 21.) - .5, bars = abs(cell);
    float r = vMark.w > .6 ? max(abs(q.x) * 1.25, abs(q.y)) : length(q), soft_ = pixel * 1.5 + .001, rib = smoothstep(.28, .36, max(bars.x, bars.y)) * (1. - step(.245, r)), slit = vMark.w > .6 ? step(r, .24) * smoothstep(.3, .36, abs(fract(q.x * 16.) - .5)) * step(abs(abs(q.y) - .12), .1) : 0.;
    float gap = max(smoothstep(soft_, 0., abs(r - .252) - .003), slit), worn = mix(1. - rib, .5, smoothstep(.004, .02, pixel));
    albedo = mix(mix(vec3(.075, .057, .045), vec3(.1, .098, .095), worn * smoothstep(-.1, .1, wave)), vec3(.008), gap) * (1. + 1.5 * wave);
    rough = mix(.8, .42, worn * (1. - gap));
    cell = LEAN * (sign(cell) * smoothstep(.24, .3, bars) * (1. - smoothstep(.34, .4, bars)));
    normal = normalize(own + vec3(cell.x, 0, cell.y) * (.6 * step(r, .24) * (1. - gap) * (1. - far)));
    return smoothstep(soft_, -soft_, r - .3);
  }
  float along = (p.x + p.y) * .5, streaks = mix(.5, .6 * drift(vec2(s * 90. + vMark.w * 60., along)) + .4 * drift(vec2(s * 260. + vMark.w * 90., along * 2.)), clamp(1.5 - wide * 60., 0., 1.));
  float body = mix(1. - smoothstep(.55, 1., abs(s) / w + .5 * (streaks - .5)), .65, clamp(wide / w, 0., 1.)), much = left * body * (.35 + 1.1 * streaks) * (.8 + .6 * broad);
  albedo = vec3(.026, .0255, .026);
  normal = normalize(mix(normal, own, .5));
  rough = .6;
  return min(share * mix(smoothstep(-.22, .22, high - 1.02 + .75 * much) * smoothstep(0., .15, much), .9 * much, far), .93);
}`;

/** float stoneAt(vec2 p, vec2 dx, vec2 dy): how high the stone at a place of level ground is, as scattered() of surface.js has laid it. To paste after FINE_GLSL. */
export const STONE_AT = `
float stoneAt(vec2 p, vec2 dx, vec2 dy) {
  p /= 1.5;
  vec2 i = floor(p * .35), f = p * .35 - i;
  vec4 h = fract(sin((i.x + vec4(0, 1, 0, 1)) * 12.9898 + (i.y + vec4(0, 0, 1, 1)) * 78.233) * 43758.5453);
  f *= f * (3. - 2. * f);
  return heightAt(p + sin(vec2(3, 7) * floor(mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y) * 6. + .5)), ${DETAIL.asphalt}., dx / 1.5, dy / 1.5);
}`;
