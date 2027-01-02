// What sets one patch of the lot apart from the next: paving lanes, repairs, cracks, oil, rubber, dust. Worked out per pixel from its place, so it never repeats.
// Two layers of the detail texture are made for this file alone: detail/lot.js, the whole lot from above, and detail/cracks.js.
import { DETAIL, strongest } from './look.js';
import { PAVED } from './photo/asphalt.js';
import { COVERED, FAR, HILLY } from './terrain.js';
import { CORE, LOT } from './world.js';
import { ACROSS, LAND as PHOTO_LAND, SWARD } from './photo/land.js';

/** The blades of grass round the camera, in two squares, a fine one close by and a coarse one round it, by quality.turf: metres between places, how many of them a side, blades at each. */
const LAWNS = [[], [[0.2, 60, 10], [0.34, 84, 7]], [[0.18, 80, 10], [0.3, 120, 7]], [[0.165, 120, 10], [0.25, 180, 8]]];
export const lawn = ({ turf }) => (COVERED ? LAWNS[turf] : []);
/** How far from the camera the last of them stand, m. */
const reach = (quality) => { const [, far] = lawn(quality); return far ? 0.92 * far[0] * far[1] : 0; };
const float = (v) => v.toFixed(5), CRAZED = 1.3; // metres one tile of the cracks covers
export const CRACKED = 8.3;
const sharp = (at, layer, tile) => `textureGrad(uDetail, vec3((${at}) / ${float(tile)}, ${DETAIL[layer]}), dx / ${float(tile)}, dy / ${float(tile)})`; // with the pixel's true footprint
const turned = (layer, tile) => `textureGrad(uDetail, vec3(p.yx / ${float(tile)}, ${DETAIL[layer]}), dx.yx / ${float(tile)}, dy.yx / ${float(tile)}).rbga`; // the same laid the other way, so that both together do not repeat

export const DICE = `
vec3 dice(vec2 at) { // three random numbers per cell
  vec3 q = fract(at.xyx * vec3(.1031, .1030, .0973));
  q += dot(q, q.yxz + 33.33);
  return fract((q.xxy + q.yzz) * q.zyx);
}`;
/**
 * The grass, for the ground and for the blades of litter.js, so that one goes over into the other. bumps(): of its tufts, a hand to a metre wide, two soft numbers mostly within -1 to 1.
 * sward(): its colour, from green to straw. parched(): how dry it is. edge: metres to the nearest asphalt or dirt, less than 0 on the grass.
 */
export const SWARD_GLSL = `
vec2 bumps(vec2 p, vec2 dx, vec2 dy) { return textureGrad(uDetail, vec3(p / 23.7, ${DETAIL.lot}), dx / 23.7, dy / 23.7).gb * 6. - 3.; }
float parched(float broad, float fine, vec2 bump, float edge) { return clamp(.3 + .2 * broad - .12 * fine + .2 * bump.y + .45 * smoothstep(-1.4, 0., edge), 0., 1.); }
vec3 sward(float dry) { return mix(mix(vec3(.096, .15, .036), vec3(.18, .215, .058), smoothstep(0., .55, dry)), vec3(.34, .285, .125), smoothstep(.5, 1., dry)); }`;
/** The beginning of a function that has `vec3 world` and `float distance`: what is where on the lot. litter.js finds its places with it too. */
export const START = `
  vec2 p = world.xz, away = abs(p);
  if (max(away.x, away.y) > ${float(LOT)}) return;
  vec4 lot = textureLod(uDetail, vec3(p * ${float(0.5 / LOT)} + .5, ${DETAIL.lot}), max(0., distance * .03 - .5));
  float rubber = lot.r, dust = lot.a, broad = lot.g * 6. - 3., fine = lot.b * 6. - 3.; // the last two: soft noise, mostly within -1 to 1
  // paving lanes: along z in the middle and at the sides, along x at both ends
  bool turned = away.y > ${float(CORE)} && away.x < ${float(CORE)};
  vec2 q = turned ? p.yx : p;
  float lane = ${COVERED ? '.5' : 'q.x / 3.7 + .37 + .008 * broad'}, run = floor(lane), tone = 1.06 + .1 * broad + .1 * fine;`; // where there is grass, the asphalt is a track of one pour

/** Mixes grass and dirt in, as far as a place is made of them. blades: metres round the camera in which blades stand on it. px: metres of ground in a pixel. grass, soil: readings of their detail, tone and tilt. */
const LAND = (rich, blades = 0) => `
  vec2 edge = (textureLod(uDetail, vec3(p * ${float(0.5 / LOT)} + .5, ${DETAIL.cover}), max(0., distance * .012 - 1.)).rg - .5) * ${float(2 * FAR)};
  float px = min(length(dx) + length(dy), 4.), tuft = grass.r - .55, clod = soil.r - .6;
  float hard = smoothstep(-.06 - px, .06 + px, edge.x + .1 * tuft + .04 * fine - .02);
  if (hard < 1.) {
    // the asphalt ends in a strip of bare earth, and the grass comes and goes at the edge of the dirt
    float bared = max(edge.y + .5 * fine + .9 * tuft, min(edge.x, .1) + .34 + .22 * fine + .7 * tuft), brown = smoothstep(-.12 - px, .12 + px, bared);
    vec2 bump = bumps(p, dx, dy);
    float blade = grass.r * (grass.r * (grass.r * .3053 + .6822) + .0125) * 1.5;
    vec3 green = sward(parched(broad, fine, bump, max(edge.x, edge.y))) * max(1.08 + .08 * broad + .17 * bump.x, .5) * blade;${blades ? `
    green *= mix(.66, 1., smoothstep(${float(blades * 0.25)}, ${float(blades * 0.85)}, distance)); // the blades of litter.js stand in their own shade` : ''}
    // ridden earth is pressed flat and darker; beside the line it lies loose and light
    float ridden = smoothstep(.12, .8, rubber), crumb = soil.r * (soil.r * (soil.r * .3053 + .6822) + .0125) * 1.75;
    vec3 brownish = mix(vec3(.315, .205, .118), vec3(.165, .102, .058), clamp(ridden * .85 + .16 * broad, 0., 1.)) * (.92 + .12 * fine) * crumb;
    vec3 land = mix(green, brownish, brown);
    albedo = mix(land, albedo, hard);
    rough = mix(mix(.96, mix(.97, .84, ridden), brown), rough, hard);
    vec2 tilt = mix((grass.gb * 2. - 1.) * 1.1, (soil.gb * 2. - 1.) * mix(1.25, .55, ridden), brown);
    normal = normalize(mix(own + vec3(tilt.x, 0., tilt.y) * ${rich ? '1.' : '.7'}, normal, hard));
    rubber *= hard; dust *= hard;
  }`;

/**
 * void groundLook(vec3 world, float distance, bool paint, inout vec3 albedo, inout float rough, inout vec3 normal, vec3 own): for ground surfaces only; paint: this is painted. mark: for the strips of marks.js, which know themselves how worn they are.
 * own: the normal of the mesh, without its detail. photo gives more, see photo/asphalt.js. It runs inside a branch: read textures with textureLod or textureGrad.
 */
export const GROUND_GLSL = (quality, mark) => quality.hdr ? `${DICE}${COVERED ? quality.photo ? SWARD + ACROSS : SWARD_GLSL : ''}
void groundLook(vec3 world, float distance, bool paint, inout vec3 albedo, inout float rough, inout vec3 normal, vec3 own${quality.photo ? ', float high, inout float hollow, inout float sunny' : ''}) {${START}
  // what one pixel covers on level ground, along the picture's two axes
  vec3 ray = (world - uEye.xyz) / distance;
  float pixel = 2. * distance * uSize.w, stretch = distance / max(uEye.y - world.y, .1);
  vec2 dx = pixel * uSize.y * uSize.z * (uRight.xz + ray.xz * uRight.y * stretch), dy = pixel * (uUp.xz + ray.xz * uUp.y * stretch), size = abs(dx) + abs(dy) + 1e-4;
${quality.photo ? PAVED(mark) : `
  vec3 paved = ${COVERED ? 'vec3(.5, .3, .7)' : 'dice(vec2(run, floor(q.y / 53. + run * .37)))'};
${mark ? HILLY ? '' : '  if (world.y > .05) return; // on a pad or a ramp' : `  if (paint) { // the stripes on a ramp, worn from the tops of the grains; what is painted on the ground belongs to marks.js
    vec4 stone = ${sharp('p', 'asphalt', 1.5)};
    vec2 tilt = stone.gb * 2. - 1.;
    stone.a = sqrt(sqrt(max(pow(stone.a, 4.) - ${float(strongest(DETAIL.asphalt) ** 2)} * dot(tilt, tilt), 0.))); // without the bumps counted into it
    float high = (.96 - stone.a) * 4.2, blur = .25 + pixel * 20., worn = smoothstep(-blur, blur, high + .25 * fine + .2 * broad - 1.);
    albedo = mix(albedo * (vec3(.72, .7, .66) + .06 * fine + .3 * high), vec3(.33, .32, .3), worn);
    rough = mix(.58, .85, worn);
    return;
  }`}
  float grain = min(albedo.g * 10. - 1., 1.); // light stones and dark gaps, to fray edges with
  if (!paint) albedo *= tone + .36 * (paved.x - .5);

  // the joints between the lanes, some of them sealed
  float seam = abs(fract(lane + .5) - .5) * 3.7, across = turned ? size.y : size.x, tar = 0., crack = 0., patched = 0.;
  if (seam < .06 + across) {
    vec3 joint = dice(vec2(floor(lane + .5), floor(q.y / 29. + 91.)));
    float sealed = step(.74, joint.x), there = clamp((mix(.006, .028 + .006 * fine + .006 * grain, sealed) - seam) / across + .5, 0., 1.) * smoothstep(-.6, .3, fine + joint.y - .4 + sealed);
    there *= min(1., .06 / across);
    tar = there * sealed; crack = there - tar;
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
    vec2 off = abs(p - (cell + .5) * 19. - (vec2(more.z, fract(odds.z * 2.)) - .5) * (18. - 2. * reach)) - reach, in2 = clamp(.5 - (off + .01 * grain) / size, 0., 1.), out2 = clamp(.5 - (off - .035 - .01 * grain) / size, 0., 1.);
    patched = in2.x * in2.y;
    tar = max(tar * (1. - patched), out2.x * out2.y - patched); crack *= 1. - patched;
    albedo = mix(albedo, vec3(.064, .063, .062), patched * (paint ? step(.4, odds.y) : .55));
  }

  // cracks, sealed on some stretches, and tyre marks
  float near = clamp(1.5 - distance * .02, 0., 1.) * (1. - patched), bad = smoothstep(.2, .9, broad + 1.5 * paved.y - .95) * near, skid = smoothstep(.4, 1., -broad) * near;
  vec2 slope = vec2(0.);
  if (bad + skid > 0.) {
    vec4 web = ${sharp('p + .9 * vec2(broad, fine)', 'cracks', CRACKED)};
    float blur = pixel * 4. + .04, line = web.a * (.7 + .3 * bad) * step(.001, bad) + .02 * grain, here;
    if (paved.z > .5) { here = smoothstep(.72 - blur, .72 + blur, line); tar = max(tar, here); here *= .8 * (1. - here); }
    else { here = smoothstep(.84 - blur, .84 + blur, line); crack = max(crack, here + .2 * smoothstep(.4, .9, line)); here *= -.3; }
    slope = (web.gb * 2. - 1.) * here;
    rubber = max(rubber, web.r * skid * .8);
    float crazed = smoothstep(.5, .9, fine + bad - .55) * bad;
    if (crazed > 0. && distance < 40.) crack = max(crack, smoothstep(.6, .85, ${sharp('p', 'cracks', CRAZED)}.a * (.6 + .4 * crazed)) * (1. - distance / 40.));
  }

  oil.xy = p - (cell + .5) * 19. - oil.xy;
  if (${COVERED ? 'false' : `p.y < ${float(-LOT + 10)} && away.x < 78.`}) {
    vec2 bay = floor(p / 3.);
    vec3 drop = dice(bay + 7.);
    oil = vec3(p - (bay + .3 + .4 * drop.yz) * 3., drop.x < .6 ? .1 + .5 * drop.x : 0.);
  }
  rubber = max(rubber, .9 - .9 * smoothstep(oil.z * .3 - .05, oil.z - .04, length(oil.xy) + .02 * grain));

  albedo = mix(albedo, vec3(.014, .013, .012), min(crack, 1.) * .8);
  albedo = mix(albedo, vec3(.036, .036, .037), tar * .85);
  normal = mix(normal, vec3(0., 1., 0.), .5 * max(tar, rubber));
  normal.xz += slope;
  normal = normalize(normal);
  albedo *= 1. - rubber * (.58 + .1 * fine);
  rough = mix(rough, .7, max(tar, rubber * .7));
  dust = smoothstep(.05, .95, dust * (1.15 + .15 * fine - .15 * grain));
  albedo = mix(albedo, vec3(.2, .182, .155), dust * .75);
  rough = mix(rough, .95, dust);`}${COVERED && !mark ? quality.photo ? PHOTO_LAND(false) : `
  vec4 grass = .62 * ${sharp('p', 'grass', 3.1)} + .38 * ${turned('grass', 1.17)}, soil = .6 * ${sharp('p', 'dirt', 3.7)} + .4 * ${turned('dirt', 1.31)};${LAND(true, reach(quality))}` : ''}
}` : `${COVERED ? quality.photo ? SWARD : SWARD_GLSL : ''}
void groundLook(vec3 world, float distance, bool paint, inout vec3 albedo, inout float rough, inout vec3 normal, vec3 own) {${START}
  albedo *= (paint ? ${mark ? '1.' : '.8'} : tone + .2 * fract(run * .618) - .1) * (1. - .58 * rubber);
  albedo = mix(albedo, vec3(.2, .182, .155), dust * .75);${COVERED && !mark ? `
  vec2 dx = vec2(distance * .002), dy = dx;${quality.photo ? PHOTO_LAND(true) : `
  vec4 grass = textureLod(uDetail, vec3(p / 3.1, ${DETAIL.grass}), max(0., log2(distance * .3))), soil = textureLod(uDetail, vec3(p / 3.7, ${DETAIL.dirt}), max(0., log2(distance * .3)));${LAND(false)}`}` : ''}
}`;
