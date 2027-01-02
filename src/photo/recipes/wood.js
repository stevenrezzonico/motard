// Wood that has stood outside, the grain along U: pores and fibres, the rings of a log peeled like a roll of paper, cracks, a knot here and there. Seams and screws are laid by stone-look.js.
export default { tile: 1.25, deep: 1.6, side: 1024, flat: true, glsl: `
vec4 recipe(vec2 uv) {
  float warp = cloudy(uv * vec2(1, 2), 2, 3, 1), wave = soft(uv, ivec2(7, 60), 2) - .5;
  vec4 knot = stones(uv, ivec2(3, 4), 7); // the rings run round it
  float there = step(.82, knot.z), near = there * smoothstep(.34, 0., knot.x), eye = there * smoothstep(.05, .01, knot.x + .03 * warp);
  float ring = fract(uv.y * 5. + warp * 4. + .02 * wave + near * 1.3), late = smoothstep(.1, .85, ring) * smoothstep(1., .9, ring);
  float fibre = soft(uv, ivec2(18, 620), 3) - .5, hair = soft(uv, ivec2(60, 1000), 4) - .5, band = soft(uv, ivec2(5, 130), 5) - .5, cloud = cloudy(uv, 3, 4, 6) - .5;
  vec2 c = vec2(uv.x, uv.y + .004 * (warp - .5)) * vec2(6, 90); // it cracks along the grain
  vec3 k = rnd(ivec2(floor(c)), ivec2(6, 90), 8);
  c = fract(c);
  float crack = step(.72, k.x) * smoothstep(.14 * k.z + .02, 0., abs(c.y - .5)) * smoothstep(.5, .3, abs(c.x - .5) + .2 * k.y);
  float tone = .82 - .1 * late + .16 * fibre + .09 * hair + .12 * band + .14 * cloud - .3 * crack - .2 * eye - .08 * near;
  return vec4(.75 + .1 * late + .3 * fibre + .2 * hair - .7 * crack, tone, .8 - .1 * late + .1 * cloud + .1 * crack, 1);
}` };
