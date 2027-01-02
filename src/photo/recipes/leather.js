// Leather: pebbles of two sizes with folds between them, pores, and soft creases along U, which is round the body and the limbs. The tone is dark only in the cracks: what is printed on it breaks there.
export default { tile: 0.26, deep: 0.22, steep: 0.8, scatter: 1, glsl: `
vec4 recipe(vec2 uv) {
  vec2 off = (vec2(soft(uv, ivec2(70), 1), soft(uv, ivec2(70), 2)) - .5) * .008, at = uv + off;
  vec4 a = stones(at, ivec2(240, 270), 3), b = stones(at, ivec2(520, 560), 4);
  float pebble = smoothstep(0., .45, a.y - a.x), small = smoothstep(0., .5, b.y - b.x), pore = smoothstep(.2, .08, b.x) * step(.93, b.z);
  float fold = abs(soft(uv + off * 2., ivec2(6, 15), 5) + .4 * soft(uv, ivec2(17, 41), 6) - .7), slack = smoothstep(.42, .75, soft(uv, ivec2(3, 4), 7)), crease = smoothstep(.09, 0., fold) * slack;
  float split = smoothstep(.035, .01, abs(soft(uv + off, ivec2(26, 58), 8) + .4 * soft(uv, ivec2(90), 9) - .7)) * slack;
  float high = .42 * pebble + .16 * small + .1 * a.z + .32 * (1. - crease) - .2 * pore;
  return vec4(high, .95 - .22 * split - .05 * (1. - pebble), .5 - .07 * pebble + .05 * a.w + .2 * split, 1);
}` };
