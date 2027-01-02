// Painted trapezoid sheet, 32 ribs of 25 cm to the tile, in sheets of four ribs that lap over each other and are screwed on in rows; V runs up the wall.
// Ribs, seams and laps lie where detail/cladding.js has them. What repeats is kept faint: the large stains come from yard-look.js.
export default { tile: 8, deep: 42, side: 1024, flat: true, glsl: `
vec4 recipe(vec2 uv) {
  float rib = abs(fract(uv.x * 32.) - .5), crest = smoothstep(.33, .2, rib), near = fract(uv.x * 8. + .46), seam = smoothstep(.028, .012, near) * smoothstep(.0, .004, near);
  float above = fract(uv.y - .7), lap = smoothstep(.0, .0015, above) * smoothstep(.12, .0, above), under = smoothstep(.995, 1., above);
  vec2 row = vec2(uv.x * 32., uv.y * 8. - .14), at = (fract(row) - .5) * vec2(.25, 1.);
  float screw = smoothstep(.014, .009, length(at - vec2(.125 * sign(at.x), 0)));
  float fine = cloudy(uv, 90, 4, 3), runs = soft(uv, ivec2(200, 3), 7) * .6 + soft(uv, ivec2(480, 5), 8) * .4, sheet = rnd(ivec2(floor(uv.x * 8. + .46)), ivec2(8), 9).x;
  return vec4(clamp(.1 + .72 * crest + .06 * lap + .04 * screw + .03 * (fine - .5), 0., 1.), .935 - .05 * (1. - crest) + .06 * (runs - .5) + .05 * (fine - .5) + .04 * (sheet - .5) - .12 * seam - .22 * under - .2 * screw, .62 + .2 * (fine - .5) + .1 * (1. - crest), 1);
}` };
