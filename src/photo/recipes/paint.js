// Lacquer and glossy plastic, clean but for the grit of the ride. The waves are orange peel; hairlines are drawn by the surface shader, which knows where the sun is.
export default { tile: 0.3, deep: 0.026, steep: 0.07, side: 1024, scatter: 1, glsl: `
vec4 recipe(vec2 uv) {
  vec4 grit = stones(uv, ivec2(330), 7);
  float speck = smoothstep(.3, .1, grit.x) * step(.95, grit.z) * (.3 + .7 * grit.w), film = soft(uv, ivec2(700), 5) * .6 + soft(uv, ivec2(260), 6) * .4;
  return vec4(.62 * soft(uv, ivec2(58), 1) + .38 * soft(uv, ivec2(131), 2), .985 - .12 * speck - .03 * film, .29 + .05 * film + .2 * speck, 1);
}` };
