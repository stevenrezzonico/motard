// Brushed metal, the lines along U, with the scratches of use across them.
export default { tile: 0.13, deep: 0.022, steep: 0.5, side: 1024, scatter: 1, glsl: `
vec4 recipe(vec2 uv) {
  float lines = .3 * soft(uv, ivec2(3, 210), 1) + .4 * soft(uv, ivec2(9, 400), 2) + .3 * soft(uv, ivec2(23, 512), 3), broad = soft(uv, ivec2(2, 60), 4);
  vec2 cut = hairs(uv, ivec2(11), 1.57, .008, 5), fine = hairs(uv, ivec2(31), .7, .02, 7);
  float deep = cut.x * cut.y * step(.45, cut.y) + .4 * fine.x * fine.y;
  return vec4(.25 + .75 * lines - .5 * deep, .83 + .1 * lines + .04 * broad - .1 * deep, .36 + .1 * lines + .06 * broad + .16 * deep, 1);
}` };
