// Dry earth: fine soil with crumbs, clods and angular pebbles pressed into it. The roughness holds the height instead, as nothing else reads this surface: up to .55 it is soil, from .65 on stone. See land.js.
export default { tile: 2, deep: 20, flat: true, glsl: `
vec4 recipe(vec2 uv) {
  vec2 off = (vec2(soft(uv, ivec2(64), 3), soft(uv, ivec2(64), 4)) - .5) * .014;
  float lay = cloudy(uv, 8, 5, 1), grit = cloudy(uv, 256, 2, 2), high = .03 + .3 * lay + .06 * grit, tone = .44 + .32 * lay + .26 * grit;
  for (int k = 0; k < 4; k++) { // from clods to crumbs
    int cells = 32 << k;
    vec4 a = stones(uv + off, ivec2(cells), 20 + k);
    float up = step(a.z, .16 + .12 * float(k)) * smoothstep(.3, .6, soft(uv, ivec2(8), 60 + k)) * min((a.y - a.x) * 2.2, 1.) * smoothstep(.62, .3, a.x);
    high += up * 4. / float(cells) * (1. + a.w); tone = mix(tone, .5 + .36 * a.w + .2 * (grit - .5), min(up * 2., 1.) * .8);
  }
  high = min(high, .55);
  for (int k = 0; k < 3; k++) {
    vec4 a = stones(uv + off * .6, ivec2(16 << (k * 3 / 2)), 40 + k); // 16, 32, 128 across
    float up = step(a.z, k == 0 ? .025 : .045) * min((a.y - a.x - .12) * 2.6, 1.) * smoothstep(.56, .4, a.x), in_ = smoothstep(.08, .22, up);
    high = mix(high, .7 + up * .3 / float(k + 1), in_); tone = mix(tone, .42 + .42 * fract(a.w * 9.1) + .12 * grit, in_);
  }
  return vec4(high, min(tone, 1.), high, 1);
}` };
