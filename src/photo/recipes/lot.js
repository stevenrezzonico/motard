// The whole lot from above, for photo/asphalt.js: what years of weather and wheels left on it between half a metre and ten. Where the map has its asphalt, its rubber, its dust and its puddles comes from detail/lot.js and detail/puddles.js.
// tone: lighter and darker places, .73 in the middle; what is there: dust, with the edges the wind gives it.
import { LOT } from '../../map.js';
import { DETAIL } from '../../look.js';
import { COVERED } from '../../terrain.js';
import { CORE } from '../../world.js';
export default { tile: 2 * LOT, deep: 20, cut: true, glsl: `
uniform sampler2DArray uDetail;
vec4 smoothed(vec2 uv, float layer) { // the old maps have 60 cm to a texel
  vec2 p = uv * 512. - .5, i = floor(p), f = p - i;
  return textureLod(uDetail, vec3((i + f * f * (3. - 2. * f) + .5) / 512., layer), 0.);
}
vec4 recipe(vec2 uv) {
  vec2 p = (uv - .5) * ${(2 * LOT).toFixed(1)}, bend = vec2(cloudy(uv, 90, 4, 1), cloudy(uv, 90, 4, 2)) - .5;
  vec4 lot = smoothed(uv, ${DETAIL.lot}.);
  float blotches = cloudy(uv + bend * .012, 47, 7, 3) - .5, small = cloudy(uv + bend * .004, 230, 4, 4) - .5;
  float level = smoothed(uv, ${DETAIL.puddles}.).r * 2.318 - 1.164 + .5 * small, soft_ = .05;
  float rims = .6 * smoothstep(-.95 - soft_, -.95, level) * (1. - smoothstep(-.95, -.8, level)) + smoothstep(-.8 - soft_, -.8, level) * (1. - smoothstep(-.8, -.6, level));
  float tone = .73 + .34 * blotches + .16 * small + .1 * rims - .05 * smoothstep(-1.1, -.9, level);
${COVERED ? '' : `  bool turned = abs(p.y) > ${CORE.toFixed(1)} && abs(p.x) < ${CORE.toFixed(1)};
  vec2 q = turned ? p.yx : p;
  float lane = fract(q.x / 3.7 + .37 + .008 * (lot.g * 6. - 3.)), path = 1. - smoothstep(.06, .16, abs(abs(lane - .5) - .24)), streaks = (turned ? soft(uv, ivec2(40, 1000), 6) : soft(uv, ivec2(1000, 40), 6)) - .5;
  tone += .07 * path * smoothstep(.45, .7, cloudy(uv, 31, 3, 7)) + .035 * streaks;
`}  float dust = clamp(lot.a * (1. + 1.6 * small) + .5 * (blotches + small) * lot.a + .12 * rims, 0., 1.);
  return vec4(.5 + blotches, max(tone, .05), 1, dust);
}` };
