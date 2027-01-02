// What the bike is made of, seen close: how each piece was cast, turned, brushed, woven or moulded, and what riding left on it. Shapes say where a piece stands and, by made() of motard-parts.js, how it was made; the colour stays the player's.
import { BONE, FIRST_LINK } from '../bones.js';
import { HUB_FRONT, HUB_REAR } from '../fit.js';
import { SURFACE } from '../look.js';
import { FINISH } from '../motard-parts.js';

const is = (...names) => `(${names.map((name) => `s.surface == ${SURFACE[name]}`).join(' || ')})`, hubOf = (hub) => `vec2(${hub.y.toFixed(3)}, ${hub.z.toFixed(3)})`;
export const BIKE_LOOK = `
vec3 carried(vec3 way, int bone) { return vec3(dot(uBone[bone * 3].xyz, way), dot(uBone[bone * 3 + 1].xyz, way), dot(uBone[bone * 3 + 2].xyz, way)); } // from bike space into the world
float fine(float size, float pixel) { return clamp(2. - 4. * pixel / size, 0., 1.); } // how much of a pattern is left to see, by the metres from one line to the next
void bikeLook(inout Mat m, Spot s) {
  bool art = ${is('livery', 'tyre')}, link = s.bone >= ${FIRST_LINK}, wheel = s.bone == ${BONE.front} || s.bone == ${BONE.rear};
  int made = art || s.uv.y > 0. ? 0 : int(s.uv.x * 65535. + .5);
  vec2 p = vec2(s.rest.z + .7 * s.rest.x, s.rest.y + .5 * s.rest.x + .3 * s.rest.z); // both change along any face
  float broad = drift(p * 11.), patches = mix(drift(p * 47.), .5, 1. - fine(.02, s.pixel)), grit = mix(drift(p * 900.), .5, 1. - fine(.0011, s.pixel));
  float edge = smoothstep(300., 800., s.bend) * smoothstep(.5, .8, broad * .6 + patches * .5), dirty = 1.;
  vec3 alu = vec3(.58, .59, .6);

  if (!art && s.uv.y > 0. || made == ${FINISH.disc}) { // rings round the axle
    vec2 off = s.rest.yz - (made == 0 ? s.uv.yx * 4. - 2. : wheel && s.rest.z > 0. ? ${hubOf(HUB_FRONT)} : ${hubOf(HUB_REAR)});
    float r = length(off), ring = (r + s.rest.x) * 1400., cut = mix(.55 * drift(vec2(ring, 0)) + .45 * drift(vec2(ring * .23, 7)), .5, 1. - fine(.0012, s.pixel)) - .5;
    m.grain = carried(vec3(0, -off.y, off.x) / max(r, 1e-4), s.bone);
    m.stretch = ${is('cast')} ? .3 : .85;
    if (m.stretch > .5) { m.normal = s.own; m.albedo = vColor.rgb; m.rough = .34 + .1 * patches; } // without the straight lines of its sheet
    m.normal = unit(m.normal + carried(vec3(0, off) / max(r, 1e-4), s.bone) * cut * .16 * m.stretch);
    m.albedo *= 1. + cut * .5 * m.stretch;
  }
  if (made == ${FINISH.carbon}) {
    vec2 at = s.at * s.tile / .0021, tow = fract(at) - .5, cell = floor(at);
    bool warp = mod(cell.x + cell.y, 4.) < 2.;
    float seen = fine(.0042, s.pixel), side = warp ? tow.x : tow.y;
    vec3 u = m.grain, v = cross(s.own, u);
    m.normal = unit(s.own + (warp ? u : v) * side * .5 * seen);
    m.coatNormal = unit(s.own * 8. + m.normal);
    m.albedo *= mix(1., .55 + .9 * (1. - 4. * side * side), seen);
    if (warp) m.grain = v;
    m.stretch = .85 * seen; m.metal = .5; m.rough = .36; m.coat = 1.; m.coatRough = .07;
  } else if (made == ${FINISH.powder}) {
    m.coat = .7; m.coatRough = .2 + .08 * broad; m.rough = .5;
    m.albedo = mix(m.albedo, alu * .7, edge * .5);
  } else if (made == ${FINISH.moulded} || ${is('livery')}) {
    m.coatRough += .07 + .1 * smoothstep(.55, .9, broad * .5 + patches * .5); m.scratched *= .6;
    m.coat = .8;
  } else if (made == ${FINISH.hide}) {
    bool top = s.restOwn.y > .75;
    vec2 at = (top ? s.rest.zx : s.rest.zy) / .0034;
    at.x += .5 * mod(floor(at.y), 2.);
    vec2 in_ = fract(at) - .5;
    float seen = fine(.0034, s.pixel) * (top ? 1. : .35), r = length(in_);
    vec3 lean = top ? vec3(in_.y, 0, in_.x) : vec3(0, in_.y, in_.x);
    m.normal = unit(m.normal + carried(lean, s.bone) * seen * 2. * smoothstep(.5, .3, r) * smoothstep(.1, .3, r));
    m.albedo *= 1. - .45 * seen * smoothstep(.36, .5, r);
    m.rough = (top ? .78 : .56) + .1 * broad; m.fuzz = .03;
  } else if (made == ${FINISH.titanium}) {
    m.rough = .24 + .16 * patches + .06 * grit; m.stretch *= .5;
    m.albedo *= .82 + .3 * broad;
  } else if (made == ${FINISH.scuffed}) {
    float worn = smoothstep(.35, .75, broad * .5 + patches * .6), lines = drift(vec2(p.x * 30. + p.y * 9., (p.y - p.x * .35) * 1500.)) * fine(.0009, s.pixel);
    m.rough = .46 + .3 * worn; m.albedo += worn * (.012 + .05 * smoothstep(.6, .9, lines));
  } else if (made == ${FINISH.pad}) { m.rough = .7; m.fuzz = .06; }
  else if (made == ${FINISH.grip}) { // ribs round it
    float turn = s.rest.x * 1290., seen = fine(.0049, s.pixel);
    m.normal = unit(m.normal + carried(vec3(cos(turn), 0, 0), s.bone) * seen * .8);
    m.albedo *= 1. - .5 * seen * smoothstep(-.2, -.9, sin(turn)); m.rough = .72;
  }
  else if (made == ${FINISH.disc}) {
    m.rough = .3 + .1 * broad;
    m.albedo *= mix(vec3(1.02, .94, .82), vec3(.9, .96, 1.05), drift(p * 9. + 4.));
  } else if ${is('anod')} {
    m.coat *= .6; m.coatRough = .26; m.rough = max(m.rough, .42);
    m.albedo = mix(m.albedo, alu, edge * .3); m.coat *= 1. - edge;
  } else if ${is('cast')} {
    m.rough = mix(m.rough, .34, edge); m.albedo = mix(m.albedo * (.85 + .3 * patches), alu, edge * .8); m.metal = mix(.45, .9, edge); // half paint, half the metal under it
  } else if ${is('rubber')} m.rough = .55 + .2 * broad;
  else if ${is('chrome')} {
    float down = s.rest.y - .47 * s.rest.z + .445, film = smoothstep(.0, .5, patches);
    m.rough = .05 + .09 * film * step(0., -down);
    m.albedo *= 1. - .55 * smoothstep(.004, .001, abs(down)); // where the seal wiped its oil to
    dirty = .4;
  } else if (link) {
    float black = smoothstep(.002, .006, abs(s.rest.y)) * (.5 + .5 * patches);
    m.albedo *= 1. - .7 * black; m.rough = mix(.35, .7, black);
    dirty = 0.;
  } else if ${is('tyre')} {
    vec2 off = s.rest.yz - (s.rest.z > 0. ? ${hubOf(HUB_FRONT)} : ${hubOf(HUB_REAR)});
    float r = length(off), turn = atan(off.x, off.y), wall = smoothstep(.277, .262, r), crown = smoothstep(.299, .307, r);
    float chalk = drift(vec2(turn * 7., r * 260.)) * .6 + .4 * patches;
    m.albedo = mix(m.albedo, vec3(.085, .08, .072), wall * smoothstep(.3, .9, chalk) * .55);
    m.rough = mix(.92, .62, wall); m.rough = mix(m.rough, .8, crown);
    vec3 round = carried(vec3(0, -off.y, off.x) / r, s.bone);
    float crumbs = drift(vec2(turn * 260., s.rest.x * 1100.)) - .5;
    m.normal = unit(m.normal + round * crumbs * .5 * (1. - wall) * (1. - crown) * fine(.0011, s.pixel));
    dirty = .3;
  }

  // The dust of the day: most low down and on what looks up, and where drops have dried.
  float low = link ? 0. : wheel ? .6 : smoothstep(.05, -.42, s.rest.y), film = dirty * low * (.035 + .35 * max(s.own.y, 0.)) * (.3 + .9 * patches);
  vec2 at2 = p * 95. + 2.5 * broad, cell = floor(at2), in2 = fract(at2) - .5; // bent, or they would stand in rows
  vec3 odds = dice(cell + 40.);
  float drop = length((in2 - (odds.xy - .5) * .7) * vec2(1, .75 + .25 * odds.x)), many = smoothstep(.45, .75, broad), size = .25 * odds.z * odds.z * odds.z * many, soft = s.pixel * 95.;
  film += dirty * (wheel ? 0. : low * low * many) * .15 * smoothstep(size + soft, size - soft, drop) * step(.55, odds.z) * (.5 + .5 * smoothstep(size * .4, size, drop));
  film = clamp(film, 0., .8);
  m.albedo = mix(m.albedo, vec3(.215, .2, .175), film); m.rough = mix(m.rough, .95, film); m.metal *= 1. - film; m.coat *= 1. - film; m.stretch *= 1. - film;
}`;
