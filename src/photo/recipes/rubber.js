// Moulded rubber and plastic: a fine matt grain with pits, and pale dust that holds on in them.
export default { tile: 0.16, deep: 0.1, steep: 0.7, side: 1024, scatter: 1, glsl: `
vec4 recipe(vec2 uv) {
  float grain = .5 * soft(uv, ivec2(256), 1) + .3 * soft(uv, ivec2(480), 2) + .2 * soft(uv, ivec2(90), 3);
  vec4 pit = stones(uv, ivec2(120), 4);
  float hole = smoothstep(.32, .12, pit.x) * step(.72, pit.z);
  vec2 scuff = hairs(uv, ivec2(17), 1.57, .012, 5);
  float dust = clamp(.9 * hole + .5 * scuff.x * scuff.y + .55 * (1. - grain) - .1, 0., 1.);
  return vec4(grain * (1. - .7 * hole) - .1 * scuff.x, .87 + .1 * dust, .74 + .16 * dust, 1);
}` };
