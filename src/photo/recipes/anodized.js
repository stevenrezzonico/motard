// Cast or bead-blasted metal: shallow dents side by side, over the coarser grain of the mould. Dust stays in the low places.
export default { tile: 0.13, deep: 0.13, steep: 0.9, side: 1024, scatter: 1, glsl: `
vec4 recipe(vec2 uv) {
  vec4 dent = stones(uv, ivec2(230), 1);
  float high = .45 * smoothstep(0., .75, dent.x) + .25 * soft(uv, ivec2(300), 2) + .3 * soft(uv, ivec2(75), 3);
  vec4 spot = stones(uv, ivec2(40), 4);
  float chip = smoothstep(.2, .1, spot.x) * step(.97, spot.z), film = soft(uv, ivec2(31), 6);
  return vec4(high - .3 * chip, .66 + .17 * high + .05 * soft(uv, ivec2(400), 5) + .14 * chip, .55 - .14 * high + .05 * dent.w + .06 * film, 1);
}` };
