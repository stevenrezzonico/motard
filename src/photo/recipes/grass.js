// Mown grass from above: blades lying in every direction over one another, each bent and thin at its end, with brown thatch and earth in the gaps, and a few broad leaves.
export default { tile: 1.6, deep: 22, flat: true, glsl: `
vec4 recipe(vec2 uv) {
  float earth = cloudy(uv, 64, 3, 1), tuft = cloudy(uv, 8, 3, 2), high = .16 * earth, tone = .24 + .34 * earth;
  for (int k = 0; k < 9; k++) for (int j = 0; j < 9; j++) {
    vec2 p = uv * 32., i = floor(p);
    ivec2 cell = ivec2(i) + ivec2(j % 3, j / 3) - 1;
    vec3 a = rnd(cell, ivec2(32), 10 + k), b = rnd(cell, ivec2(32), 50 + k);
    float turn = a.z * 6.2832, leaf = step(.965, b.z), half_ = mix(.3 + .5 * b.x, .25, leaf), c = cos(turn), s = sin(turn);
    vec2 q = p - vec2(cell) - a.xy;
    q = vec2(c * q.x + s * q.y, c * q.y - s * q.x);
    float t = q.x / half_ * .5 + .5, off = q.y + (b.y - .5) * .9 * q.x * q.x, wide = mix(.022 + .03 * b.z, .12, leaf) * sqrt(max(t, 0.)) * (1. - t * t) * 1.9;
    float in_ = clamp((wide - abs(off)) * 50. + .5, 0., 1.) * step(0., t) * step(t, 1.), lie = (.2 + .8 * fract(b.y * 7.3 + a.x)) * (.45 + .55 * sin(t * 2.6 + .25)) * (.75 + .5 * tuft);
    if (in_ > 0. && lie > high) { high = mix(high, lie, in_); tone = mix(tone, (.66 + .36 * fract(b.x * 9.1 + a.y)) * (.55 + .5 * lie) * (1. - .1 * step(0., off)), in_); }
  }
  return vec4(min(high, 1.), pow(min(tone * (.96 + .3 * tuft), 1.), .55), .93 - .1 * high, 1);
}` };
