// Cracks: no surface of its own but what photo/asphalt.js reads. They lie where detail/cracks.js has them, as the weeds of litter.js grow there, but torn, with crumbled edges and thinner ones beside them.
// tone, which has nothing to do with them: patches, rims of dried water and hairlines, .73 in the middle; height: 1 far from a crack, falling slowly towards it over 11 cm and then into it; what is there: how much of a place is open crack, less than half where it has crazed.
import { DETAIL } from '../../look.js';
export default { tile: 8.3, deep: 14, cut: true, glsl: `
uniform sampler2DArray uDetail;
float field(vec2 uv) { // 1 in the middle of a crack, 0 from 11 cm beside it on; its texels are 16 mm wide, so they are smoothed
  vec2 p = uv * 512. - .5, i = floor(p), f = p - i, g = 1. - f;
  vec2 a = g * g * g / 6., d = f * f * f / 6., b = (3. * f * f * f - 6. * f * f + 4.) / 6., c = 1. - a - b - d, s = a + b, t = c + d;
  vec2 lo = (i - .5 + b / s) / 512., hi = (i + 1.5 + d / t) / 512.;
  #define OLD(x, y) textureLod(uDetail, vec3(x, y, ${DETAIL.cracks}), 0.).a
  return mix(mix(OLD(hi.x, hi.y), OLD(lo.x, hi.y), s.x), mix(OLD(hi.x, lo.y), OLD(lo.x, lo.y), s.x), s.y);
}
vec4 recipe(vec2 uv) {
  vec2 bend = vec2(cloudy(uv, 50, 5, 3), cloudy(uv, 50, 5, 4)) - .5;
  float near = field(uv + bend * .011), along = cloudy(uv, 23, 4, 5), crumbs = cloudy(uv, 260, 2, 6), fine = soft(uv, ivec2(900), 7);
  float open = smoothstep(-.02, .025, near - .845 + .16 * (along - .5) + .07 * (crumbs - .5)); // as wide as a finger here, a hair there
  vec4 cell = stones(uv + bend * .02, ivec2(46), 8), part = stones(uv + bend * .012, ivec2(118), 9);
  float hair = (1. - smoothstep(.02, .07, cell.y - cell.x)) * smoothstep(.54, .66, along), crazed = (1. - smoothstep(.03, .1, part.y - part.x)) * smoothstep(.6, .8, along + .45 * smoothstep(0., .4, near));
  float patches = cloudy(uv + bend * .05, 9, 6, 10), level = cloudy(uv + bend * .03, 6, 5, 11), rim = smoothstep(.555, .56, level) * (1. - smoothstep(.56, .6, level)), spots = smoothstep(.68, .8, cloudy(uv, 70, 3, 12));
  float high = .9 - .35 * smoothstep(.1, .9, near) - .5 * open + .015 * (crumbs - .5);
  float tone = .73 + .3 * (patches - .5) + .16 * (crumbs - .5) + .1 * (fine - .5) + .07 * rim - .14 * spots - .2 * hair;
  return vec4(high, max(tone, .05), 1, max(open, .4 * crazed));
}` };
