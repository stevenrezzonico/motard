// Chain-link mesh: 8 by 8 openings of 7 cm of a wire of 3 mm, which goes over and under its neighbours.
export default { tile: 0.56, deep: 8, cut: true, glsl: `
vec4 recipe(vec2 uv) {
  vec2 p = uv * 8., way = vec2(p.x + p.y, p.x - p.y), off = (fract(way) - .5) * 49.5, next = sin(3.14159 * way.yx) * vec2(1, -1) * sin(3.14159 * (floor(way) + .5)).xy; // mm from the middle of each wire; which of them is above
  vec2 round = sqrt(max(3.2 - off * off, 0.)) + 1.2 * next, near = clamp((1.75 - abs(off)) / .3 + .5, 0., 1.);
  float one = step(round.y * near.y, round.x * near.x), old = cloudy(uv, 9, 4, 1), spots = cloudy(uv, 60, 3, 2);
  return vec4(.4 + .12 * max(round.x * near.x, round.y * near.y), .665 + .3 * old + .22 * (spots - .5) - .25 * near.x * near.y, .5, .49 * max(near.x, near.y)); // below a half: the passes that only know yes or no leave it out
}` };
