// What time does to containers, buildings and stands: paint that chalks and peels, rust and what the rain washes out of it, dirt at the foot, panes with rooms behind them.
// All of it comes from where a point is, so no two things look alike and nothing repeats.
import { DETAIL, SURFACE } from '../look.js';

/** The surfaces this is for. */
export const YARD = ['facade', 'cladding', 'wall', 'glass', 'container', 'stencil'];
const is = (...names) => names.map((name) => `s.surface == ${SURFACE[name]}`).join(' || ');

export const YARD_LOOK = `
// Noise of many sizes, 0 to 1, mostly near .5: the height of sheet.js, 2.6 m of it in 1. across, down: how far the place moves from one pixel to the next.
float yardNoise(vec2 at, vec2 across, vec2 down) { return heightAt(at, ${DETAIL.sheet}., across, down); }
vec3 yardDice(vec2 cell) { return fract(sin(vec3(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)), dot(cell, vec2(419.2, 371.9)))) * 43758.5453); }
float yardGrey(vec3 c) { return dot(c, vec3(.3, .6, .1)); }

// Painted steel sheet of containers; containers.js says what is in uv. q: metres along and up; to, up: how far q moves from one pixel to the next.
void steelLook(inout Mat m, Spot s, vec2 q, vec2 to, vec2 up) {
  float code = s.uv.y * 128., face = floor(code / 16.), age = floor(code) - 16. * face, soft = clamp(4. * s.pixel, 0., .2), crest = .3, trough = 0., high = 1.3, edge = 0., fresh = 0.;
  if (s.uv.x > .999) return; // holes and rubber
  vec2 off = vec2(age * .37 + face * .71, age * .23);
  if (face == 7.) { // letters and labels: where they have come off shows the paint under them
    float c = floor(s.uv.x * 65535. + .5);
    vec3 under = pow(vec3(floor(c / 2048.) / 31., mod(floor(c / 32.), 64.) / 63., mod(c, 32.) / 31.), vec3(2.2));
    m.albedo = mix(m.albedo, under, smoothstep(.57, .65 + soft, yardNoise(q / 1.9, to / 1.9, up / 1.9)) * .9);
    age = 8.; face = 0.;
  } else if (face > 0.) {
    high = (fract(code) - .15) * 3.7143;
    if (face != 4.) { q = vec2(s.uv.x * 13. - 6.5, high); edge = max(smoothstep(.55, 0., 2.53 - high), smoothstep(.35, 0., high - .17)); }
    if ((face == 1. || face == 6.) && high > .18 && high < 2.52) { // the folds of the long sides are not quite sharp
      float f = face == 1. ? fract((q.x + 5.935) * 3.62258) : fract((q.x + 2.885) * 3.63951), g = .5 - abs(f - .5);
      float a = .49 * (f < .5 ? 1. : -1.) * (smoothstep(.07, .19, g) - smoothstep(.315, .435, g) - step(.13, g) + step(.375, g)) * smoothstep(.005, .003, s.pixel);
      m.normal.xz = vec2(cos(a) * m.normal.x + sin(a) * m.normal.z, cos(a) * m.normal.z - sin(a) * m.normal.x);
      crest = 1. - smoothstep(.08, .2, g); trough = smoothstep(.3, .4, g);
      vec3 cell = yardDice(vec2(floor(q.x / 2.3), age + face)); // painted over once, with a roller
      vec2 box = abs(vec2(fract(q.x / 2.3) - .5, high - 1.1 - .5 * cell.y)) - vec2(.2 + .25 * cell.z, .2 + .5 * cell.y);
      fresh = step(.7, cell.x) * smoothstep(.02, -.01, max(box.x, box.y));
    }
  } else age = 6.;
  age /= 15.;

  float big = yardNoise(q / 23. + off, to / 23., up / 23.), mid = yardNoise(q / 6.1 + off.yx, to / 6.1, up / 6.1), fine = yardNoise(q / 2.6, to / 2.6, up / 2.6), crumb = yardNoise(q / .47, to / .47, up / .47);
  vec2 thin = face == 4. ? vec2(.35) : vec2(1. / 2.1, .028), wide = vec2(1. / 37., .9);
  float runs = yardNoise(q * thin + off, to * thin, up * thin), line = yardNoise(q * wide + off.yx, to * wide, up * wide);

  // the sun bleaches it to chalk, most on the roof and high up, in clouds; what the rain washes off gathers in the folds
  m.albedo *= mix(vec3(1), vec3(.72, .76, .8), fresh);
  float lit = clamp(.35 + .5 * dot(s.own, uSun.xyz) + .5 * s.own.y, 0., 1.), chalk = (.18 + .5 * age) * lit * smoothstep(.3, .75, big + .35 * (mid - .5) + .25 * (runs - .5)) * (1. - .8 * fresh);
  m.albedo = mix(m.albedo, (yardGrey(m.albedo) * 1.1 + .05) * vec3(1.02, 1., .95), chalk);
  m.albedo *= 1. + .5 * (mid - .5) * (.4 + age) + .3 * (fine - .5);
  m.rough = clamp(m.rough + .25 * chalk + .5 * (mid - .5) - .08, .3, 1.);
  m.albedo *= mix(vec3(1), vec3(.5, .47, .42), (.25 + .6 * age) * smoothstep(.5, .78, runs + .12 * edge + .1 * trough) * (.35 + .65 * smoothstep(.2, 2.6, high)));

  // rust: first along the rails, then wherever something knocked against it; the rain draws it down
  float knock = crest * smoothstep(.6, .72, line) * (smoothstep(.15, .4, high) * smoothstep(1.7, 1.1, high) + smoothstep(2., 2.3, high));
  float bare = .4 * fine + .3 * mid + .2 * big + .1 * crumb + .05 * age + .12 * edge * (.4 + age) + .11 * knock, rust = smoothstep(.72 - soft * .4, .75 + soft * .4, bare), drip = smoothstep(.62, .8, runs + .1 * (fine - .5)) * edge * (.2 + .8 * age);
  m.albedo *= mix(vec3(1), vec3(.72, .5, .38), .8 * smoothstep(.62, .75, bare));
  vec3 paint = .12 * m.albedo; // it shines through, or rust would look green on red and orange on blue
  m.albedo = mix(m.albedo, paint + vec3(.085, .042, .024), .65 * drip);
  m.albedo = mix(m.albedo, paint + mix(vec3(.022, .013, .01), vec3(.1, .046, .025), smoothstep(.3, .75, .5 * crumb + .5 * runs)), rust);
  m.rough = mix(m.rough, .95, max(rust, drip * .5));

  // dust and splashes from the ground
  float foot = smoothstep(.75, .0, s.world.y + .9 * (.5 - mid) + .5 * (.5 - fine)) * clamp(1.2 - s.own.y, 0., 1.);
  m.albedo = mix(m.albedo, vec3(.135, .122, .104), foot * .5);
  m.rough = mix(m.rough, .95, foot * .7);
}

// Walls, trim and roofs of buildings and stands. Of walls uv says how high they end, in 64 m, and what they are made of: see tag() in buildings.js.
void wallLook(inout Mat m, Spot s, vec2 q, vec2 to, vec2 up, bool level) {
  // One way through for all kinds, with few reads: branches in here once made the whole shader a third slower, on every surface.
  bool known = s.uv.x > 0.; // towers and the stand do not say what they are
  float kind = known ? floor(s.uv.y * 16.) : ${is('cladding')} ? 1. : ${is('facade')} ? m.albedo.r > 1.7 * m.albedo.g ? 2. : 3. : 0., built = min(kind, 1.), high = level ? 99. : q.y, top = level ? 0. : known ? exp(-.3 * max(s.uv.x * 64. - high, 0.)) : .35 * built, shade = yardGrey(m.albedo), lit = clamp(.5 + dot(s.own, uSun.xyz), 0., 1.);
  bool sheet = kind == 1., brick = kind == 2. && !level; // roofs have neither courses nor a foot
  vec2 thin = level ? vec2(.2) : vec2(.13, .007);
  float big = yardNoise(q / 61., to / 61., up / 61.), mid = yardNoise(q / 13. + .31, to / 13., up / 13.), fine = yardNoise(q / 2.6, to / 2.6, up / 2.6), runs = yardNoise(q * thin, to * thin, up * thin);
  // each brick was burnt, each sheet hung and each patch of concrete mended at another time
  vec2 cell = q / (brick ? vec2(.26, .077) : sheet ? vec2(1, 99) : vec2(3.1, 2.3));
  cell.x += brick ? .5 * mod(floor(cell.y), 2.) : .32;
  vec2 rim = .5 - abs(fract(cell) - .5);
  vec3 one = yardDice(floor(cell));
  float near = brick ? smoothstep(.06, .02, s.pixel) : 0., odd = brick ? near * (.8 * one.x - .4) : sheet ? .1 * one.x - .05 - .16 * step(.965, one.x) : built * (one.y - .5) * .4 * step(.84, one.x) * step(.15 + .2 * one.z, min(rim.x, rim.y));
  m.albedo *= 1. + odd + (.4 + .6 * built) * (.45 * (big - .5) + .4 * (mid - .5)) + .25 * (fine - .5);
  float pale = .7 * near * (1. - smoothstep(.03, .07, rim.x) * smoothstep(.1, .22, rim.y)) + .35 * built * (sheet ? lit : 1.) * smoothstep(.52, .75, .6 * mid + .4 * big); // mortar, and salts, lime or chalk
  m.albedo = mix(m.albedo, vec3(1.35, 1.25, 1.1) * shade, pale);
  vec3 wash = sheet ? mix(vec3(.5, .47, .41), vec3(.6, .4, .28), smoothstep(.52, .6, big)) : vec3(.38, .36, .32); // soot and rust
  m.albedo *= mix(vec3(1), wash, (.5 + .35 * built) * smoothstep(.47, .7, runs + .16 * top) * (.3 + .7 * top));
  m.albedo = mix(m.albedo, vec3(.2, .24, .13) * shade, built * (sheet ? .2 : .42) * (1. - .8 * lit) * smoothstep(.5, .75, mid + .35 * exp(-high * 1.2) + .2 * top * runs)); // what grows where the sun does not get
  m.albedo = mix(m.albedo, vec3(.42, .37, .29) * shade, built * .6 * smoothstep(1.3, 0., high + 2.2 * (.5 - mid)));
  m.rough = clamp(m.rough + .4 * (mid - .5), .3, 1.);
}

// A pane, which mirrors the sky, and a room behind it: back wall, floor, ceiling with lamps, all worked out from the way one looks. uv as for walls; kind 6: a hall, else storeys of 3.5 m.
void paneLook(inout Mat m, Spot s, vec2 q, vec2 to, vec2 up, bool side) {
  bool hall = floor(s.uv.y * 16.) == 6.;
  vec3 size = hall ? vec3(11, s.uv.x * 64., 16) : vec3(3.4, 3.5, 5), into = -s.ray;
  vec3 d = vec3(side ? into.z : into.x, into.y, max(abs(side ? into.x : into.z), .05)), p = vec3(mod(q.x, size.x), mod(q.y, size.y), 0), room = yardDice(floor(q / size.xy) + s.own.xz * 7.);
  vec3 t = vec3((d.x > 0. ? size.x - p.x : -p.x) / (abs(d.x) < 1e-3 ? 1e-3 : d.x), (d.y > 0. ? size.y - p.y : -p.y) / (abs(d.y) < 1e-3 ? 1e-3 : d.y), size.z / d.z);
  float far = min(t.x, min(t.y, t.z));
  vec3 at = p + d * far;
  float wall = far != t.y ? mix(.15, .6, room.y) : d.y < 0. ? .2 : .6, light = .5 / (1. + .25 * at.z * at.z) + .04;
  vec3 seen = vec3(1, .95, .86) * wall * light * .3;
  if (far == t.y && d.y > 0.) seen += step(.72, room.x) * step(1.5, at.z) * step(abs(fract(at.x * .5) - .5), .04) * step(abs(fract(at.z * .4) - .5), .25); // lamps left on
  seen = mix(seen, vec3(.45, .43, .38) * (.8 + .2 * mix(.5, step(.5, fract(q.y * 6.)), smoothstep(.06, .02, s.pixel))), .8 * step(.8, room.z) * step(size.y * (.35 + .5 * room.x), p.y) * (hall ? 0. : 1.)); // blinds
  vec2 warp = vec2(yardNoise(q / 7., to / 7., up / 7.), yardNoise(q / 7. + .4, to / 7., up / 7.)) - .5;
  float dust = smoothstep(.45, .8, yardNoise(q * vec2(.3, .05), to * vec2(.3, .05), up * vec2(.3, .05)));
  m.albedo = mix(seen * vec3(.85, 1., .95), vec3(.2, .19, .17), .12 + .2 * dust);
  m.metal = 0.; m.rough = .12 + .3 * dust; m.coat = 1.; m.coatRough = .03;
  m.coatNormal = m.normal = normalize(s.own + .03 * (side ? vec3(0, warp.y, warp.x) : vec3(warp, 0)));
}

void yardLook(inout Mat m, Spot s) {
  // how far the point moves in the world from one pixel to the next, without derivatives, which a branch may not take
  vec3 ray = s.ray / max(dot(s.ray, s.own), .05), to = uRight.xyz - ray * dot(uRight.xyz, s.own), up = uUp.xyz - ray * dot(uUp.xyz, s.own);
  to *= 2. * s.dist * uSize.z; up *= 2. * s.dist * uSize.w;
  bool level = s.own.y > .7, side = abs(s.own.x) > abs(s.own.z), steel = ${is('container', 'stencil')};
  vec3 along = !steel ? side ? vec3(0, 0, 1) : vec3(1, 0, 0) : normalize(vec3(s.own.z, 1e-4, -s.own.x)); // containers stand at any angle, buildings do not
  vec2 q = level ? s.world.xz : vec2(side ? s.world.z : s.world.x, s.world.y), dx = level ? to.xz : vec2(dot(to, along), to.y), dy = level ? up.xz : vec2(dot(up, along), up.y);
  if (steel) steelLook(m, s, q, dx, dy);
  else if (${is('glass')}) paneLook(m, s, q, dx, dy, side);
  else wallLook(m, s, q, dx, dy, level);
}`;
