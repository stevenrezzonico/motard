// Asphalt of thirty years: crushed stones of three sizes, worn flat and polished on top, and the binder gone from between them. photo/asphalt.js gives the stones their colours by their tone.
export default { tile: 1.5, deep: 2.6, glsl: `
// A crushed stone in most cells of a grid, never the same shape twice: x how far inside its edge a place lies, in cells, less than 0 outside; y, z, w three random numbers of it.
vec4 chips(vec2 uv, ivec2 cells, float least, float most, int seed) {
  vec2 p = uv * vec2(cells), i = floor(p), f = p - i;
  vec4 best = vec4(-9);
  for (int k = 0; k < 9; k++) {
    ivec2 e = ivec2(k % 3, k / 3) - 1;
    vec3 r = rnd(ivec2(i) + e, cells, seed), q = rnd(ivec2(i) + e, cells, seed + 1);
    vec2 to = f - vec2(e) - .5 - (r.xy - .5) * .9;
    float a = q.x * 6.2832, size = mix(least, most, r.z * r.z);
    to = vec2(cos(a) * to.x + sin(a) * to.y, cos(a) * to.y - sin(a) * to.x);
    vec3 side = abs(vec3(to.x, dot(to, vec2(.45, .89)), dot(to, vec2(-.6, .8)))) * vec3(.72 + .4 * q.y, .85 + .35 * q.z, 1. + .3 * fract(q.y * 7.)); // three pairs of broken faces
    side *= side; side *= side;
    float inside = size - sqrt(sqrt(side.x + side.y + side.z));
    if (inside > best.x) best = vec4(inside, r.z, q.y, q.z);
  }
  return best;
}
// Its tone, from its random number: grey ones, blue-black ones, buff ones and a few white ones.
float kind(float u) { return u < .6 ? .34 + .17 * u : u < .84 ? .22 + .3 * (u - .6) : u < .975 ? .46 + .6 * (u - .84) : .62 + 3. * (u - .975); }
vec4 recipe(vec2 uv) {
  vec2 off = vec2(soft(uv, ivec2(310), 3), soft(uv, ivec2(310), 4)) * .0008;
  vec4 a = chips(uv + off, ivec2(112), .24, .54, 1), b = chips(uv + off, ivec2(196), .3, .52, 3), c = chips(uv + off, ivec2(350), .32, .52, 5);
  float worn = cloudy(uv, 5, 4, 9), grit = cloudy(uv, 300, 2, 7), sand = soft(uv, ivec2(900), 8);
  float bed = .08 + .3 * cloudy(uv, 40, 3, 10) + .12 * sand; // what is left of the binder, and the sand in it
  vec3 high = vec3(.86, .74, .56) + vec3(.14, .2, .26) * vec3(a.z, b.z, c.z), up = smoothstep(vec3(0), vec3(.1, .13, .2), vec3(a.x, b.x, c.x)), tops = mix(vec3(bed), high, up) * step(vec3(.001), up);
  float top = max(tops.x, max(tops.y, tops.z));
  vec4 stone = tops.x == top ? a : tops.y == top ? b : c;
  float there = top > bed ? smoothstep(bed, bed + .25, top) : 0., kinds = kind(stone.w), dusty = smoothstep(.35, .75, cloudy(uv, 9, 4, 11));
  top = max(top, bed) + .03 * (grit - .5);
  float tone = mix(mix(.19, .34, dusty) + .1 * (sand - .5), kinds + .12 * (grit - .5) + .07 * (sand - .5), there) + .06 * (worn - .5);
  return vec4(top, tone, mix(.98, .46 + .3 * stone.y + .15 * (grit - .5) + .1 * dusty, there), 1);
}` };
