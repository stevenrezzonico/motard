// Knitted cloth: the loops lie in rows along U, each loop two legs that lean together, and every leg is a yarn of twisted fibres.
export default { tile: 0.044, deep: 0.34, side: 1024, glsl: `
vec4 recipe(vec2 uv) {
  vec2 p = uv * vec2(40, 32) + vec2(soft(uv, ivec2(18), 1), soft(uv, ivec2(18), 2)) * .22;
  float side = abs(fract(p.y) - .5) * 2., way = p.x + side * .8, leg = fract(way), id = rnd(ivec2(floor(vec2(way, p.y))), ivec2(40, 32), 3).x;
  float round = sqrt(max(1. - pow(abs(leg - .5) * 2.1, 2.), 0.)) * (.55 + .45 * sqrt(max(1. - pow(abs(side - .5) * 1.9, 2.), 0.)));
  float twist = .5 + .5 * sin((leg * 2.2 - side * 1.6 + id) * 12.566), fibre = soft(uv, ivec2(420), 4);
  vec2 loose = hairs(uv, ivec2(34), 3.14, .035, 5);
  float high = max(round * (.74 + .16 * twist + .1 * fibre), loose.x * .75 * step(.55, loose.y));
  return vec4(high, .54 + .34 * smoothstep(0., .8, high) + .05 * (id - .5) + .05 * fibre, .97 - .07 * high, 1);
}` };
