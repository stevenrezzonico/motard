// Grass and earth of `photo`, for the ground and for the blades of litter.js, so that one goes over into the other.
import { DETAIL } from '../look.js';
import { FAR } from '../terrain.js';
import { LOT } from '../world.js';
import dirt from './recipes/dirt.js';
import grass from './recipes/grass.js';

const at = (place, layer, tile, turn = '') => `detailAt((${place})${turn} / ${tile.toFixed(4)}, ${DETAIL[layer]}., dx${turn} / ${tile.toFixed(4)}, dy${turn} / ${tile.toFixed(4)})`;
/** Metres to the edge of the asphalt and to that of the dirt, > 0 inside: see detail/cover.js. */
export const EDGE = (place, level) => `((textureLod(uDetail, vec3((${place}) * ${(0.5 / LOT).toFixed(8)} + .5, ${DETAIL.cover}), ${level}).rg - .5) * ${2 * FAR}.)`;

/** sward(): the colour of the grass by how dry it is, the mean over blades and gaps. */
export const HUE = `
vec3 sward(float dry) { return mix(mix(vec3(.068, .094, .033), vec3(.105, .136, .044), smoothstep(0., .5, dry)), vec3(.24, .212, .115), smoothstep(.45, 1., dry)); }`;
/**
 * bumps(): two soft noises with humps a hand to two metres wide, mostly within -1 to 1. growth(): x how dry the grass is, 0 green to 1 straw; y how tall, 0 mown to 1. edge: metres to the nearest asphalt or dirt, less than 0 on the grass.
 */
export const SWARD = `${HUE}
vec2 bumps(vec2 p, vec2 dx, vec2 dy) { return textureGrad(uDetail, vec3(p / 23.7, ${DETAIL.lot}), dx / 23.7, dy / 23.7).gb * 6. - 3.; }
vec2 growth(float broad, float fine, vec2 bump, float edge) {
  float tall = smoothstep(-3., -3.9, edge) * smoothstep(-.1, .5, .8 * broad - .4 * fine + .25 * bump.x);
  return vec2(clamp(.3 + .2 * broad - .16 * fine + .15 * bump.y + .28 * smoothstep(-1.6, 0., edge) + .14 * tall, 0., 1.), tall);
}`;

/** float strip, bared: how wide the bare earth behind the asphalt is here, and how far inside earth a place lies, m. */
export const BARE = 'float strip = .06 + .34 * smoothstep(.1, 1.1, bump.y + .6 * fine), bared = max(edge.y + .35 * bump.x + .2 * fine, min(edge.x, .1) + strip);';
const LINEAR = (v) => `(${v} * (${v} * (${v} * .3053 + .6822) + .0125))`; // the tone is sRGB-coded
const DRY = 'vec3(.235, .187, .135)', PACKED = 'vec3(.145, .114, .082)', DAMP = 'vec3(.07, .053, .038)';

/** float acrossAt(vec2 p): a number that changes only across an earth track, not along it. */
export const ACROSS = `
float acrossAt(vec2 p) { return ${EDGE('p', '0.')}.y + 1.6 * textureLod(uDetail, vec3(p * ${(0.5 / LOT).toFixed(8)} + .5, ${DETAIL.lot}), 0.).r; }`;

/** The part of groundLook() in ground-look.js that mixes grass and earth in, as far as a place is made of them. plain: for the shaders that draw until the real ones are ready, and for what is mirrored: the same tones without detail. */
export const LAND = (plain) => `
  vec2 edge = ${EDGE('p', 'max(0., distance * .012 - 1.)')};
  if (edge.x < .8) {
    float px = min(length(dx) + length(dy), 4.);
    vec2 bump = bumps(p, dx, dy);
    vec2 grown = growth(broad, fine, bump, max(edge.x, edge.y));
${plain ? `    vec3 land = mix(sward(grown.x), mix(${DRY}, ${PACKED}, smoothstep(.12, .8, rubber)), smoothstep(-.12 - px, .12 + px, edge.y));
    albedo = mix(land, albedo, smoothstep(-.06 - px, .06 + px, edge.x));` : `
    vec2 q2 = p;
    vec4 soil = ${at('q2', 'dirt', dirt.tile)}, turf = ${at('p', 'grass', grass.tile)}, tufts = ${at('p', 'dirt', 5.3, '.yx')};
    float sunk = 1.;
    if (distance < 12. && edge.y > -.6) { // close by its relief shows: what lies low is seen further on, and lies in the shade of what stands higher
      vec2 on = ray.xz / max(-ray.y, .3) * ${(dirt.deep * 0.0006).toFixed(4)};
      q2 += on * (1. - soil.a);
      soil = ${at('q2', 'dirt', dirt.tile)};
      sunk = mix(clamp(1.3 - 2.6 * max(${at('q2 + uSun.xz * .014', 'dirt', dirt.tile)}.a - soil.a, 0.), .5, 1.), 1., smoothstep(6., 12., distance));
    }
    // the asphalt crumbles at its edge; behind it earth lies bare here and there, and the grass comes and goes at the edge of the dirt
    float rough2 = soil.r - .7, hard = smoothstep(-.02 - px * .7, .02 + px * .7, edge.x + .045 * bump.x + .03 * bump.y + .12 * rough2);
    ${BARE}
    float brown = smoothstep(-.07 - px, .07 + px, bared + .5 * (tufts.r - .7) + .25 * rough2);

    float blade = ${LINEAR('turf.r')} * 1.82, tuft = ${LINEAR('tufts.r')} * 2.2;
    blade *= (.3 + .6 * blade) * mix(1., tuft, .4);
    vec3 green = mix(vec3(.05, .037, .024), sward(clamp(grown.x + .3 * (tuft - 1.), 0., 1.)) * blade * 1.1, smoothstep(.05, .5, blade)) * (1. + .1 * bump.x + .06 * broad) * mix(1., mix(.72, .5, grown.y), 1. - smoothstep(0., mix(14., 36., grown.y), distance)); // between the blades of lawn.js it is darker
    green *= mix(vec3(1), vec3(1.3, 1.4, .95), pow(max(dot(ray, uSun.xyz), 0.), 3.)); // and against the sun they are lit through

    // Ridden earth is pressed flat, darker and smooth; beside the line it lies loose, light and dry. The ruts run along the track: where the way to its edge and the rubber on it stay the same.
    vec2 next = vec2(acrossAt(p + vec2(.5, 0)), acrossAt(p + vec2(0, .5))) * 2.;
    float here = acrossAt(p), way = (here + .16 * fine + .09 * bump.x + .05 * bump.y) * 10., wave = .5 + .5 * cos(way), groove = wave * wave * wave * wave;
    next -= here * 2.;
    float ridden = smoothstep(.08, .6, rubber + .1 * bump.x), deep = (.25 + .75 * ridden) * smoothstep(-.9, .5, bump.y + .6 * sin(way * .37 + 2. * broad)), print = textureGrad(uDetail, vec3(p / 6.1, ${DETAIL.cracks}), dx / 6.1, dy / 6.1).r, flat_ = max(groove * deep, .8 * print);
    float washed = smoothstep(-.9, -.1, edge.x) * (.7 + .3 * bump.y), stone = smoothstep(.56, .66, soil.a + .27 * washed), // rain leaves gravel where the asphalt ends
       crumb = ${LINEAR('soil.r')} * 2.2, wet = .5 * smoothstep(.5, 1.6, .7 * broad - .4 * fine + .4 * bump.y + 2. * (tufts.r - .7) + .8 * flat_);
    vec3 brownish = mix(mix(${DRY}, ${PACKED}, clamp(.55 * ridden + .2 * bump.y + .6 * flat_, 0., 1.)), ${DAMP}, wet) * mix(1., tuft, .5);
    brownish = mix(brownish * mix(1., crumb, mix(1., .4, max(.5 * ridden, flat_))), vec3(.25, .235, .215) * crumb * mix(1., .6, wet), stone * (1. - .6 * flat_)) * mix(sunk, 1., .5 * flat_);

    vec3 land = mix(green, brownish, brown);
    albedo = mix(land, mix(albedo, ${DRY} * .8, .5 * smoothstep(.5, 0., edge.x + .3 * bump.y - .2) * smoothstep(.55, .85, soil.r)), hard); // and sand on it
    rough = mix(mix(.95, mix(.97, .8, max(ridden, wet)), brown), rough, hard);
    vec2 tilt = mix(turf.gb * 2. - 1., (soil.gb * 2. - 1.) * mix(1., .4, max(.4 * ridden, flat_)) + (tufts.bg * 2. - 1.) * .8 * (1. - .7 * flat_) - next * (.8 * deep * wave * wave * wave * sin(way) * min(.04 / px, 1.)), brown);
    normal = normalize(mix(own + vec3(tilt.x, 0., tilt.y), normal, hard));
    rubber *= hard; dust *= hard;
    hollow = mix(1., hollow, hard); sunny = mix(1., sunny, hard);`}
  }`;
