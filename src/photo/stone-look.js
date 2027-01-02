// What time does to concrete, wood and everything else that stands still and is not in yard-look.js: streaks, stains, worn edges.
// Where a mesh is built for it (fine > 1) its UVs say what the shader cannot know, see told() in the builders; 0, 0 is: nothing told.
// concrete: metres along the wall and below its upper edge, over SPAN; V from .5 on: the same on a face that tyres reach.
// slab, wood, film, plate, barrier: U up to .48: how near an edge that gets knocked, 0 from EDGE metres on; V: how much rubber lies there, on a barrier its height in metres.
// slab, film, U from .5 on: metres along, over SPAN; V: to .49 how far down a band of tiles, from .5 on metres below the lip of a bowl or from the middle of a strip, over 32. wood, V 0, U more: a log. mark: the same as slab, U beginning at a quarter for each of BASE, what the paint lies on.
import { FIRST_CONE } from '../bones.js';
import { DETAIL, SURFACE } from '../look.js';
import { BARRIER } from '../world.js';
import { FINE, heightOf } from './bake.js';

export const SPAN = 160, EDGE = 0.1, BASE = ['slab', 'wood', 'film', 'steel'];
const is = (...names) => names.map((name) => `k == ${SURFACE[name]}`).join(' || ');
export const STONE_LOOK = `
vec2 gA, gB; // what one pixel covers on the surface, in metres along its U and V
vec3 wear(vec2 at, vec2 by, vec2 dx, vec2 dy) { at *= by; dx *= by; dy *= by; return vec3(${heightOf('wear', 'at', 'dx', 'dy')}, textureGrad(uFine, vec3(at, ${FINE.wear}), dx, dy).ra); } // rubber, water, cracks
float cloud(vec2 at, float by) { return textureGrad(uFine, vec3(at * by, ${FINE.concrete}), gA * by, gB * by).r * 9. - 6.; } // soft, mostly -1 to 1
float seam(float e, float wide, float pix) { return clamp((wide * .5 - e) / pix + .5, 0., 1.) * min(1., wide / pix); } // a line, e metres away
void over(inout Mat m, vec3 color, float much) { m.albedo = mix(m.albedo, color, much); }
const vec3 RUBBER = vec3(.038, .037, .036), DIRT = vec3(.14, .124, .102), ALGAE = vec3(.085, .105, .045);
void stoneLook(inout Mat m, Spot s) {
  int k = s.surface;
  bool cone = s.bone >= ${FIRST_CONE}, concrete = ${is('concrete')}, slab = ${is('slab')}, film = ${is('film')}, wood = film || ${is('wood')}, paint = ${is('mark')}, barrier = ${is('barrier')}, metal = ${is('plate', 'steel')}, tyre = ${is('tread', 'rubber')};
  float low = s.world.y, foot = max(low, 0.); // shortcut: the ground is at 0, so on a hill nothing has a dirty foot; to change that the builders must tell the height over it
  if (!(cone || concrete || slab || wood || paint || barrier || metal || tyre) || cone && tyre || concrete && low < -.25) return; // the foot of a cone, and rock
  vec3 n = s.own, a = s.ray - n * dot(n, s.ray), U = vAlongU, V = vAlongV, c = vColor.rgb;
  float tile = inversesqrt(dot(U, U)), nv = max(abs(dot(n, s.ray)), .06);
  U *= tile; V *= tile; // the detail's axes, unit length: level, and up the slope
  a *= s.pixel / (nv * max(length(a), 1e-3));
  vec3 b = cross(n, a) * nv;
  gA = vec2(dot(a, U), dot(a, V)); gB = vec2(dot(b, U), dot(b, V));
  vec2 p = vec2(dot(s.rest, U), dot(s.rest, V)), size = abs(gA) + abs(gB) + 1e-5;
  float pix = max(size.x, size.y), shady = smoothstep(.1, -.4, dot(n, uSun.xyz)), edge = vUv.x < .5 ? vUv.x * 2. : 0., rub = vUv.x < .5 ? vUv.y : 0., below = 0.;

  // First where each kind takes its details from, then all of them are read in one place: a shader that reads them in every branch takes seconds to compile.
  bool poured = concrete && vUv.x > 0., band = slab && vUv.x >= .5, shell = band && vUv.y >= .5, strip = wood && vUv.x >= .5, beam = wood && !strip && rub == 0., bark = beam && vUv.x > 0.;
  int on = int(vUv.x * 4.); // BASE
  vec2 at = p, other = p + 1.3, by = vec2(.25), too = vec2(.11, .09), skin = p, scale = vec2(0), third = p.yx + 5.3, q = vec2(0), cell, dim, r, e, dx = gA, dy = gB;
  vec3 h = vec3(0), lift, sky = vec3(.06, .9, 3.1); // how large the clouds are: three to the metre
  float layer = ${DETAIL.concrete}., much = 1.;
  if (concrete) {
    sky = vec3(.045, .21, .09); too = vec2(.083, .031); third = vec2(p.x, 3.);
    if (poured) { // one lift of formwork on the other; no panel has the skin of another
      q = vec2(vUv.x, fract(vUv.y * 2.) * .5) * ${SPAN}.; dim = vec2(2.4, 3.); cell = floor(q / dim);
      h = dice(cell + 3.7); lift = dice(vec2(cell.y, 17.3));
      at = vec2(p.x + 4. * lift.x, -q.y); skin = vec2(p.x, -q.y) + h.xy * 7.3; scale = vec2(1. / tile);
    }
    other = at + 1.7;
  } else if (slab) {
    sky.yz = vec2(.3, .17); scale = vec2(1. / tile);
    if (shell) { // round a bowl, where up the slope is another way at every place
      vec3 level = normalize(vec3(n.z, 1e-5, -n.x)), up = cross(n, level);
      below = (vUv.y - .5) * 32.;
      at = vec2((vUv.x - .5) * ${SPAN}., -below); other = at + 1.3;
      dx = vec2(dot(a, level), dot(a, up)); dy = vec2(dot(b, level), dot(b, up));
      rub = .8 * exp(-pow((below - 2.3) / 1.5, 2.)); edge = max(0., .9 - below / .06);
    }
  } else if (wood) {
    sky.xy = vec2(.09, .4); layer = ${DETAIL.wood}.; scale = bark ? vec2(.9, 2.) : vec2(.8); too = vec2(.13, .11);
    if (beam) { float row = bark ? 0. : floor(p.y / .19); skin += vec2(row * 3.7, row * .31); } // and beams and planks
    else { // sheets of plywood, every other row moved by half of one
      dim = (strip ? 1.22 : tile) * vec2(2, 1);
      q = (strip ? vec2((vUv.y - .5) * 32., (vUv.x - .5) * ${SPAN}.) : p - .5 * tile) / dim;
      if (strip) { rub = .8 * exp(-pow(q.x * dim.x, 2.) * 1.6); skin = q * dim; }
      q.x += .5 * mod(floor(q.y), 2.);
      h = dice(floor(q) + 9.); r = fract(q) * dim; e = min(r, dim - r);
      skin += h.xy * 7.3; much = film && !strip ? .35 : 1.;
    }
  } else if (paint) { sky.yz = vec2(.33, 1.7); layer = ${DETAIL.wood}.; if (on == 1 || on == 2) scale = vec2(.8); }
  else if (barrier) { sky.yz = vec2(.45, 1.9); by = vec2(.3); other = p.yx + 2.3; too = vec2(.5, .3); scale = vec2(.385); }
  else if (metal) sky.xy = vec2(.15, .8);
  else if (cone) {
    p = vec2(atan(s.rest.x, s.rest.z) * .07 + float(s.bone) * .37, s.rest.y); at = p.yx; third = p; by = vec2(1.3); sky.z = 2.3;
    gA = dx = vec2(s.pixel / nv * .7, 0); gB = dy = gA.yx;
  }

  vec3 near = wear(at, by, dx, dy), far = wear(other, too, barrier ? dx.yx : dx, barrier ? dy.yx : dy); // what slid along a barrier left its marks level
  float broad = cloud(p, sky.x), mid = cloud(p + h.zx * 7.3, sky.y), fine = cloud(third, sky.z), grain = 1.;
  if (scale.x > 0.) {
    vec4 d = opened(detailAt(skin * scale, layer, gA * scale, gB * scale), layer);
    if (layer == ${DETAIL.concrete}.) d.r *= mix(1., .667 / textureGrad(uFine, vec3(skin * scale, ${FINE.concrete}), vec2(.1, 0), vec2(0, .1)).r, .75); // without its clouds: on a large face one would see them repeat
    grain = mix(1., d.r * (d.r * (d.r * .3053 + .6822) + .0125), much);
    m.albedo = c * grain; m.normal = unit(s.own + vTangent * d.y + vBitangent * d.z); m.rough = vLook.z * mix(1., sqrt(sqrt(max(d.w, 1e-4))), much);
  }

  if (concrete) {
    float steep = 1. - abs(n.y), wet = .5 * near.y * steep, dark = 0.;
    if (poured) {
      vec2 g = q / dim, each = vec2(1.2, 1.), t = (fract(q / each) - .5) * each;
      e = (.5 - abs(fract(g) - .5)) * dim;
      vec3 o = dice(floor(q / each) + 51.);
      float leak = smoothstep(.1, 0., e.y) * (.5 + .5 * mid) + .5 * smoothstep(.05, 0., e.x) * (.5 - .5 * mid), d = length(t), hole = clamp((.02 - d) / pix + .5, 0., 1.) * min(1., 1.6e-3 / (pix * pix)), ring = smoothstep(.04, .034, d) * smoothstep(.012, .004, pix);
      m.albedo *= (1. + .2 * (h.x - .5) + .16 * (lift.x - .5)) * (1. + (h.y - .5) * vec3(.05, 0, -.05)) * (1. - .2 * leak) * (1. - .1 * ring);
      dark = max(max(.6 * seam(e.x, .01, size.x), .75 * seam(e.y, .018, size.y)), .85 * hole);
      float run = smoothstep(.016 + .02 * o.x, .004, abs(t.x + .006 * mid)) * step(0., t.y) * exp(-t.y / (.06 + .4 * o.y * o.y)) * o.z; // rust and water from the ties
      m.albedo *= 1. - vec3(.25, .32, .4) * run;
      float tall = smoothstep(4., 20., q.y + low); // it runs down in some places, and further on a high wall
      wet = smoothstep(-.5, .6, fine) * (far.y * mix(.5 * exp(-q.y / 1.2), 3. * exp(-q.y / 18.) + .25, tall) + near.y * .7 * exp(-fract(g.y) * 2.5) * lift.y * lift.y) + .45 * tall * exp(-q.y / 1.5);
      over(m, vec3(.52, .51, .48), .55 * smoothstep(.3, .9, near.y) * smoothstep(.55, .8, fract(h.z * 7. + .3 * mid)) * steep); // lime
    }
    m.albedo *= (1. + .13 * broad + .07 * mid) * (1. - .7 * near.z * smoothstep(-.1, .6, broad)) * mix(vec3(1), vec3(.4, .4, .385), min(wet, 1.)) * (1. - dark);
    m.hollow = 1. - .8 * dark;
    over(m, DIRT, .7 * clamp(exp(-foot / .22) * (.75 + .4 * mid), 0., 1.));
    over(m, ALGAE, .75 * shady * smoothstep(.1, .9, exp(-foot / .5) + .35 * mid)); // where the sun never comes
    if (vUv.y >= .5) over(m, RUBBER, .8 * near.x * smoothstep(13., 6., low));
  } else if (band && !shell) { // glazed tiles, 11 cm wide, some of them newer, and what the water left on them
    mid = .7 * (mid + fine);
    q = vec2((vUv.x - .5) * ${SPAN}., vUv.y * (c.b > .2 ? .69 : 1.33)) / .1083; e = (.5 - abs(fract(q) - .5)) * .1083; h = dice(floor(q) + 5.);
    float joint = max(seam(e.x, .006, size.x), seam(e.y, .006, size.y));
    m.albedo = mix(c * (.7 + .6 * h.x) * (1. + (h.y - .5) * vec3(.3, .05, -.1)), vec3(.3, .29, .26) * (1. + .4 * mid), joint);
    over(m, vec3(.45, .44, .41), clamp(.25 + 2. * vUv.y * vUv.y + .2 * mid, 0., 1.) * .5); // lime
    over(m, RUBBER, .5 * near.x);
    m.normal = unit(s.own + (U * (h.y - .5) + V * (h.z - .5)) * .05); m.rough = mix(.16 + .2 * h.z + .1 * mid, .8, joint);
  } else if (slab) {
    mid = .7 * (mid + fine);
    m.albedo *= (.85 + .11 * broad + .08 * mid) * (1. - .75 * near.z * smoothstep(-.1, .5, broad) * smoothstep(6., 4., below));
    m.rough *= 1. - .25 * min(rub * 1.5, 1.); // polished
    over(m, DIRT, (.6 * exp(-foot / .05) + (.17 + .15 * mid) * exp(-foot / .7)) * step(-.01, low));
    over(m, RUBBER, min(.85 * max(near.x, far.x) * smoothstep(.02, .5, rub) + .3 * rub * rub * (.7 + .4 * mid), .9));
    over(m, vec3(.4, .385, .36) * (1. + .3 * mid), smoothstep(.78, .84, edge + .22 * mid)); // chipped
  } else if (wood) {
    if (!film || strip) over(m, dot(m.albedo, vec3(.35, .5, .15)) * vec3(1.04, 1., .93), beam ? .45 + .2 * mid : .25 + .5 * h.y); // grey by now, some more than others
    m.albedo *= 1. + .12 * mid + .1 * broad;
    if (beam) {
      if (bark) m.albedo = mix(vec3(.1, .082, .067) * clamp(grain * 2.4 - .4, .2, 1.8) * (1. + .25 * mid), m.albedo, smoothstep(.15, .3, mid + .5 * broad + .3 * grain - .15)); // in places it fell off
      over(m, DIRT, .5 * exp(-foot / .05));
      return;
    }
    m.albedo *= .78 + .44 * h.x;
    if (film && !strip) {
      float through = smoothstep(.1, .5, rub + .25 * mid - .45 + .25 * h.z); // the brown skin is worn off
      over(m, vec3(.3, .225, .15) * (.8 + .2 * mid), .7 * through);
      m.rough = mix(.5 + .08 * mid, .8, through);
    }
    vec2 screw = vec2(abs(fract(r.x * 5.) - .5) * .2, e.y > .2 ? abs(fract(r.y * 3. / dim.y + .5) - .5) * dim.y / 3. : abs(e.y - .025));
    if (e.x < .04) screw = vec2(abs(e.x - .025), abs(fract(r.y * 5.) - .5) * .2);
    float d = length(screw), gap = max(seam(e.x, .005, size.x), seam(e.y, .005, size.y)), black = max(near.x, far.x) * smoothstep(.02, .45, rub) + .4 * rub * rub * (.7 + .4 * mid);
    m.albedo *= (1. - .3 * exp(-min(e.x, e.y) / .018)) * (1. - .35 * smoothstep(.022, .005, d) * smoothstep(.05, .01, pix)) * (1. - .8 * gap);
    m.hollow = 1. - .7 * gap;
    over(m, vec3(.1, .095, .09), .8 * clamp((.0055 - d) / pix + .5, 0., 1.) * min(1., 1e-4 / (pix * pix)));
    over(m, RUBBER, min(.8 * black, .88));
    m.rough = mix(m.rough, .62, min(black, 1.));
  } else if (paint) { // worn through to what it lies on
    if (vUv.x > 0.) edge = fract(vUv.x * 4.); else { edge = .62 * smoothstep(.1, .4, n.y) * smoothstep(.99, .9, n.y); rub = .3; } // a box shows its edges by its normals
    vec3 base = on == 1 ? vec3(.42, .36, .29) * grain : on == 2 ? vec3(.1, .075, .058) : vec3(.33, .325, .315);
    float gone = smoothstep(-.14, .14, .5 * mid + .45 * fine + 1.5 * rub + 1.1 * max(edge - .2, 0.) + (scale.x > 0. ? .96 - 1.6 * grain : 0.) - 1.15);
    m.albedo = mix(c * (.68 + .1 * mid + .08 * fine) * (1. - .5 * near.y * (1. - abs(n.y))) + .015, base * (1. + .12 * fine), gone);
    m.rough = mix(.55, .86, gone);
    over(m, RUBBER, .75 * near.x * smoothstep(.05, .5, rub));
  } else if (barrier) {
    float h = vUv.y, dye = smoothstep(.4, .6, 1. - min(c.r, min(c.g, c.b)) / max(max(c.r, 1e-3), max(c.g, c.b))), which = dice(vec2(floor(p.x / 2.3), 7.)).x;
    edge = max(edge, 1. - (${BARRIER.height.toFixed(2)} - h) / .05);
    float chip = smoothstep(.74, .82, .7 * edge + .35 * mid + .3 * fine), gone = dye * max(smoothstep(-.1, .1, .5 * mid + .5 * fine + .8 * edge + .8 * far.x + .9 * smoothstep(.42, .28, h) - .85), chip);
    m.albedo *= 1.6;
    over(m, vec3(.35, .345, .33) * (1. + .15 * mid), gone);
    m.rough = mix(m.rough, .9, gone) - .25 * dye * (1. - gone);
    m.albedo *= mix(vec3(1), vec3(.45, .44, .41), clamp(near.y * 1.3 * exp((h - .8) / .35), 0., 1.)) * (1. + .1 * mid) * (1. - .6 * near.z);
    over(m, which < .5 ? RUBBER : which < .65 ? vec3(.5) : which < .82 ? vec3(.03, .07, .2) : vec3(.28, .03, .02), .75 * far.x * smoothstep(.08, .25, h) * smoothstep(.8, .5, h)); // of tyres, and the paint of cars
    over(m, vec3(.44, .42, .385) * (1. + .2 * fine), chip * (1. - dye));
    over(m, DIRT, clamp(exp(-h / .13) * (.75 + .5 * mid), 0., .85));
    over(m, ALGAE, .7 * shady * smoothstep(.2, .9, exp(-h / .3) + .4 * mid));
  } else if (metal) { // zinc has flowers as large as the stones of asphalt; rust where it is gone
    float flower = textureGrad(uFine, vec3(p * 1.1, ${FINE.asphalt}), gA * 1.1, gB * 1.1).r - textureGrad(uFine, vec3(p, ${FINE.asphalt}), vec2(1, 0), vec2(0, 1)).r, rust = smoothstep(.5, .95, .6 * broad + .6 * mid + .5 * edge);
    m.albedo *= (1. + 1.3 * flower) * (1. + .12 * mid);
    over(m, vec3(.15, .062, .03) * (1. + .3 * mid), rust); over(m, RUBBER, .7 * near.x * smoothstep(.05, .5, rub));
    m.metal *= 1. - rust; m.rough = mix(m.rough * (1. + .5 * flower), .9, rust);
  } else if (cone) { // bleached, dragged about, and the sun comes through it
    m.albedo *= 1. + .12 * mid;
    over(m, vec3(.09, .08, .07), clamp(.5 * smoothstep(.1, 1.1, fine + .4 * mid) + .8 * near.x, 0., .8));
    m.rough += .1 * fine; m.thin = .22; m.thinTint = vec3(1.4, .7, .5);
  } else { // rubber, paler with dust
    m.albedo = mix(m.albedo * .8, vec3(dot(m.albedo, vec3(.27))), smoothstep(.5, .7, c.b / max(c.r, 1e-3)));
    over(m, vec3(.18, .175, .165), clamp(.05 + .1 * mid + .1 * fine + .1 * max(n.y, 0.), 0., .4));
    m.rough = min(m.rough + .1, 1.);
  }
}`;
