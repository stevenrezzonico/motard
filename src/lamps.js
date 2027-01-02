// The light of the lamps on the masts of stands.js, in the evening. By day there is none, and no shader has a word of it.
import { LOT } from './map.js';
import { evening } from './stored.js';

const EDGE = LOT + 3, APART = EDGE / 3, float = (v) => v.toFixed(3); // the masts stand along the edges: in the corners, and twice between them

/**
 * vec3 lampAt(vec3 world, out vec3 way): the light of the nearest mast, and the direction to it. All four sides and both their halves are alike, so the
 * place is folded into one of them. It ends before the next mast is as near, so there is no edge between them. The lamps themselves shine because they are so close to it.
 * shortcut: one mast for each place and no shadow of it; a shadow would take a map of its own for every mast
 */
export const LAMPS_GLSL = evening ? `
vec3 lampAt(vec3 world, out vec3 way) {
  vec2 a = abs(world.xz);
  bool turned = a.y > a.x; if (turned) a = a.yx;
  bool corner = a.y > ${float(2 * APART)};
  way = vec3(${float(EDGE - 1)} - a.x, 14.85 - world.y, (corner ? ${float(EDGE - 1)} : ${float(APART)}) - a.y);
  float far = dot(way, way), open = max(1. - far * ${(1 / APART ** 2).toExponential(3)}, 0.);
  way *= inversesqrt(far);
  float facing = .9 * (corner ? .7071 * (way.x + way.z) : way.x) + .44 * way.y; // they look inwards and a little down
  if (turned) way = way.zyx;
  way.xz *= vec2(world.x < 0. ? -1. : 1., world.z < 0. ? -1. : 1.);
  return vec3(2900., 2800., 2500.) * (open * open * facing * facing / far);
}
vec3 lampOn(vec3 world, vec3 n) { vec3 way, lamp = lampAt(world, way); return lamp * (max(dot(n, way), 0.) / 3.14159); }` : '';
/** What a shader that has a surface's `base`, `f0`, `again`, `n`, `v` and `open` adds to its `lit`. world: the place; shine: what its glints are, as GLSL, with `nLamp` and `middle`. */
export const LAMP_LIT = (world, shine) => evening ? `
  vec3 toLamp, lamp = lampAt(${world}, toLamp);
  float nLamp = dot(n, toLamp);
  if (nLamp > 0. && lamp.r > 0.) {
    vec3 middle = unit(toLamp + v);
    lit += lamp * (nLamp * open) * (base / PI + (f0 + (1. - f0) * pow5(1. - dot(toLamp, middle))) * again * ${shine});
  }` : '';
