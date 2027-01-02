// The skin of concrete: cloudy cement, sand that shows through it, and the holes that air left. Joints, ties, stains and cracks are not in it: stone-look.js lays them where they belong.
export default { tile: 2.6, deep: 3, flat: true, glsl: `
float pores(vec2 uv, ivec2 cells, float most, float few, int seed) { // round holes of any size up to \`most\` cells, one in so many cells
  vec4 a = stones(uv, cells, seed);
  float r = most * (.3 + .7 * a.w * a.w);
  return step(few, a.z) * smoothstep(r, r * .55, a.x);
}
vec4 recipe(vec2 uv) {
  vec2 off = vec2(cloudy(uv, 7, 3, 21), cloudy(uv, 7, 3, 22)) * .06;
  float cloud = cloudy(uv + off, 4, 6, 1) - .5, skin = cloudy(uv + off.yx, 23, 5, 2) - .5, sand = soft(uv, ivec2(900), 3) - .5, grit = soft(uv, ivec2(420), 6) - .5;
  float holes = max(pores(uv, ivec2(40), .085, .35 - cloud, 4), pores(uv + .37, ivec2(120), .11, .55 - 2. * cloud, 5));
  float bare = smoothstep(.1, .3, skin + .6 * cloud + .3 * grit); // here the cement skin is gone, and it is sandy
  float high = .8 + .1 * skin + .05 * sand * (1. + 2. * bare) + .05 * grit - .05 * bare - .75 * holes;
  return vec4(high, .683 + .2 * cloud + .15 * skin + .07 * sand + .05 * grit - .03 * bare - .2 * holes, .88 - .2 * cloud + .12 * skin + .06 * bare, 1);
}` };
