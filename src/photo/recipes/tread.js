// The treads of three used car tyres lying on each other, a third of the tile each; the middle one was painted once. V runs up the stack from the ground.
export default { tile: 0.57, deep: 7, side: 1024, glsl: `
vec4 recipe(vec2 uv) {
  int k = int(uv.y * 3.);
  float up = (fract(uv.y * 3.) - .5) * .19, off = abs(up);
  vec2 rings = k == 0 ? vec2(.019, .051) : k == 1 ? vec2(0, .036) : vec2(.012, .045);
  float blocks = k == 0 ? 18. : k == 1 ? 22. : 15., lean = k == 0 ? 1.1 : k == 1 ? -.7 : 1.9, shoulder = step(rings.y, off);
  float ring = smoothstep(.0052, .0038, min(abs(off - rings.x), abs(off - rings.y))), here = clamp(22. - 250. * off, 0., 1.);
  float at = fract(uv.x * blocks + up * lean * blocks + (off > rings.x && shoulder == 0. ? .02 * blocks : 0.)), cut = smoothstep(mix(.84, .74, shoulder), mix(.9, .8, shoulder), abs(at - .5) * 2.);
  float sipe = smoothstep(.03, .015, abs(abs(at - .5) - .2)) * (1. - shoulder), deep = max(ring, max(cut * mix(.7, .95, shoulder), sipe * .5)) * here, grain = soft(uv, ivec2(600), 3);
  float worn = cloudy(uv, 9, 6, 4), dust = smoothstep(.35, .8, deep) * (.35 + .5 * worn) + .12 * grain;
  vec2 scuff = hairs(uv, ivec2(40), .5, .03, 5);
  float paint = k == 1 ? (1. - smoothstep(.27, .33, 1.6 * (worn - .5) + .3 * (grain - .5) + 4.5 * off - .1 * cut)) * (1. - .8 * deep) : 0.; // gone first from the shoulders
  float tone = mix(.56 + .1 * dust - .22 * smoothstep(0., .6, deep) + .05 * scuff.x * scuff.y, .95 - .1 * worn, paint);
  return vec4(1. - .9 * deep * here - .5 * (1. - here) - .03 * grain - .02 * scuff.x, tone, .8 + .12 * dust + .03 * grain - .1 * paint, 1);
}` };
