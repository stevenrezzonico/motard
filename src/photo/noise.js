// Noise for the recipes of bake.js that repeats without a seam: uv runs from 0 to 1 over one tile, cells is how many of them lie side by side in it, seed any whole number.
export const NOISE_GLSL = `
uvec3 stir(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; } // pcg3d
// Three random numbers, 0 to 1, for a cell of the tile; cells beyond its edge are those from the other side.
vec3 rnd(ivec2 cell, ivec2 cells, int seed) { cell = ivec2(cell.x - cells.x * int(floor((float(cell.x) + .5) / float(cells.x))), cell.y - cells.y * int(floor((float(cell.y) + .5) / float(cells.y)))); return vec3(stir(uvec3(cell, seed)) >> 8u) / 16777215.; }
// Soft noise, 0 to 1.
float soft(vec2 uv, ivec2 cells, int seed) {
  vec2 p = uv * vec2(cells), i = floor(p), f = p - i;
  ivec2 c = ivec2(i);
  f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(rnd(c, cells, seed).x, rnd(c + ivec2(1, 0), cells, seed).x, f.x), mix(rnd(c + ivec2(0, 1), cells, seed).x, rnd(c + 1, cells, seed).x, f.x), f.y);
}
// Soft noise of several sizes, each half as large and half as strong as the one before; 0 to 1, mostly near .5.
float cloudy(vec2 uv, int cells, int octaves, int seed) {
  float sum = 0., amp = .5, all = 0.;
  for (int k = 0; k < octaves; k++) { sum += amp * soft(uv, ivec2(cells << k), seed + k * 17); all += amp; amp *= .5; }
  return sum / all;
}
// Scattered points, one in each cell: x the way to the nearest in cells, y to the one after it, z and w two random numbers of the nearest. y - x is 0 on the line halfway between two of them.
vec4 stones(vec2 uv, ivec2 cells, int seed) {
  vec2 p = uv * vec2(cells), i = floor(p), f = p - i;
  vec4 best = vec4(9);
  for (int k = 0; k < 9; k++) {
    ivec2 e = ivec2(k % 3, k / 3) - 1;
    vec3 r = rnd(ivec2(i) + e, cells, seed);
    vec2 to = vec2(e) + r.xy - f;
    float d = length(to);
    if (d < best.x) best = vec4(d, best.x, r.z, fract(r.z * 57.31 + r.x)); else best.y = min(best.y, d);
  }
  return best;
}
// Straight hairlines, one to a cell and at most a cell long: x how much of the place one covers, y a random number of that one. lean: how far from U they may point, in radians; wide: in cells.
vec2 hairs(vec2 uv, ivec2 cells, float lean, float wide, int seed) {
  vec2 p = uv * vec2(cells), i = floor(p), f = p - i, best = vec2(0);
  for (int k = 0; k < 9; k++) {
    ivec2 e = ivec2(k % 3, k / 3) - 1;
    vec3 r = rnd(ivec2(i) + e, cells, seed), q = rnd(ivec2(i) + e, cells, seed + 1);
    float turn = (r.z - .5) * 2. * lean, along = .15 + .4 * q.x;
    vec2 way = vec2(cos(turn), sin(turn)), to = f - vec2(e) - r.xy;
    float at = dot(to, way), cover = clamp(1.5 - abs(dot(to, vec2(-way.y, way.x))) / wide, 0., 1.) * clamp((along - abs(at)) * 8., 0., 1.);
    if (cover > best.x) best = vec2(cover, q.y);
  }
  return best;
}`;
