// What use and weather do to concrete, wood and steel; no surface of its own, only stone-look.js reads it, along V: up the slope.
// Height: tyre marks; tone: water that ran down; the last channel: cracks, 1 in the middle of one.
export default { tile: 4, deep: 1, flat: true, cut: true, glsl: `
float marks(vec2 uv, ivec2 cells, float few, int seed) { // rubber a tyre left, a little bent, each strongest somewhere along it
  vec2 p = uv * vec2(cells);
  ivec2 i = ivec2(floor(p));
  float most = 0.;
  for (int k = 0; k < 15; k++) {
    ivec2 e = i + ivec2(k % 5 - 2, k / 5 - 1);
    vec3 a = rnd(e, cells, seed), b = rnd(e, cells, seed + 1);
    vec2 to = p - vec2(e) - a.xy;
    float wide = .12 + .3 * b.y * b.y, x = (to.x + ((b.x - .5) * to.y + (a.z - .6) * to.y * to.y) * 5. * float(cells.x) / (20. * float(cells.y))) / wide;
    float grooves = .7 + .3 * smoothstep(.2, .5, abs(fract(x * 2.2 + b.z) - .5)); // what the tread leaves out
    most = max(most, smoothstep(1., .8, abs(x)) * grooves * smoothstep(.4 + .55 * b.z, .15, abs(to.y)) * step(few, a.z) * a.z);
  }
  return most;
}
float runs(vec2 uv, ivec2 cells, int seed) { // each begins sharply and fades downwards
  vec2 p = uv * vec2(cells);
  ivec2 i = ivec2(floor(p));
  float most = 0.;
  for (int k = 0; k < 9; k++) {
    ivec2 e = i + ivec2(k % 3 - 1, k / 3);
    vec3 a = rnd(e, cells, seed), b = rnd(e, cells, seed + 1);
    vec2 to = vec2(e) + a.xy - p;
    float down = to.y / (.4 + 1.5 * b.x), wide = mix(.08, .55, b.y * b.y) * (1. - .5 * down);
    most = max(most, step(0., down) * smoothstep(1., .0, down) * smoothstep(wide, wide * .3, abs(to.x)) * (.3 + .7 * b.z));
  }
  return most;
}
float cracks(vec2 uv, ivec2 cells, float share, int seed) { // the edges between scattered points, some of them: cells to the nearest
  vec2 p = uv * vec2(cells), f = fract(p), near = vec2(0);
  ivec2 i = ivec2(floor(p)), own = ivec2(0);
  float best = 9., edge = 9.;
  for (int k = 0; k < 9; k++) { ivec2 e = ivec2(k % 3, k / 3) - 1; vec2 to = vec2(e) + rnd(i + e, cells, seed).xy - f; if (dot(to, to) < best) { best = dot(to, to); near = to; own = i + e; } }
  for (int k = 0; k < 25; k++) {
    ivec2 e = own + ivec2(k % 5, k / 5) - 2;
    vec2 to = vec2(e - i) + rnd(e, cells, seed).xy - f;
    if (e != own && fract(rnd(e, cells, seed).z + rnd(own, cells, seed).z) < share) edge = min(edge, dot(.5 * (near + to), normalize(to - near)));
  }
  return edge;
}
vec4 recipe(vec2 uv) {
  float fine = soft(uv, ivec2(520, 7), 1), mid = soft(uv, ivec2(150, 5), 2), cloud = cloudy(uv, 5, 4, 3), dust = cloudy(uv, 200, 3, 4);
  float rub = max(marks(uv, ivec2(20, 1), .45, 11), .7 * marks(uv, ivec2(24, 3), .78, 14)) * smoothstep(.2, .55, dust + .25 * fine) * smoothstep(.36, .52, cloud);
  float wet = max(runs(uv, ivec2(22, 2), 21), .8 * runs(uv, ivec2(70, 3), 24)) * (.6 + .5 * fine) + .22 * smoothstep(.45, .9, mid) * cloud;
  vec2 off = vec2(cloudy(uv, 7, 6, 31), cloudy(uv, 7, 6, 32)) * .1;
  float one = cracks(uv + off, ivec2(3), .5, 33) * 1333., net = cracks(uv + off * .5, ivec2(20), .8, 34) * 200.; // mm
  return vec4(rub, wet, 1, max(smoothstep(2.6, .6, one) + .18 * smoothstep(16., 0., one), smoothstep(2., .5, net) * smoothstep(.58, .64, cloudy(uv, 3, 3, 36)) * .7));
}` };
