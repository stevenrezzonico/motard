// Painted steel that has stood outside for years. Its height is also where the paint gives way first: yard-look.js sets in rust, scrapes and dirt from it, and reads it in other sizes as noise.
// Nothing here stands out, because the tile comes back every 2.6 m.
export default { tile: 2.6, deep: 3, side: 1024, flat: true, glsl: `
vec4 recipe(vec2 uv) {
  vec2 off = vec2(soft(uv, ivec2(40), 31), soft(uv, ivec2(40), 32)) * .02;
  float weak = cloudy(uv + off, 8, 7, 3), crumbs = cloudy(uv + off, 120, 3, 9), runs = soft(uv, ivec2(190, 5), 5) * .6 + soft(uv, ivec2(420, 11), 6) * .4;
  float bare = smoothstep(.76, .79, .6 * crumbs + .45 * weak); // a few chips
  return vec4(clamp((mix(weak, crumbs, .3) - .5) * 1.9 + .5, 0., 1.), .9 + .07 * (runs - .5) + .1 * (weak - .5) + .06 * (crumbs - .5) - .42 * bare, .7 + .25 * (weak - .5) + .2 * (crumbs - .5) + .2 * bare, 1);
}` };
