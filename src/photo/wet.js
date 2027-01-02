// The puddles of `photo` in two layers: the ground as the water leaves it, which is lit like any other, and the water on top of that, which mirrors. What the other profiles do is in water.js.
import { BONE } from '../bones.js';
import { HUB_FRONT } from '../fit.js';
import { DETAIL } from '../look.js';
import { LOT } from '../map.js';
import { WHEEL_RADIUS } from '../physics.js';
import { FINE_RINGS_GLSL } from '../rings.js';

/** Metres from the camera to where the mirrored picture has faded into the sky alone. */
export const REACH = 110;
const MEAN = `heightAt(vec2(0), ${DETAIL.asphalt}., vec2(1, 0), vec2(0, 1))`; // of the height of the stones
const puddles = (at, lod) => `textureLod(uDetail, vec3(${at}, ${DETAIL.puddles}), ${lod})`;

// Behind a rolling wheel the water stands open for a moment, and is restless for longer. Where a wheel was in the last second follows from how it moves and turns now.
// x: how far the water is pushed away, 0 to 1; y: how restless it is.
const WAKE = `
vec2 wake(vec2 at) {
  vec2 found = vec2(0);
  if (uRight.w == 0.) return found;
  vec2 ahead = vec2(uBone[${BONE.chassis * 3}].z, uBone[${BONE.chassis * 3 + 2}].z), before = vec2(uLastBone[${BONE.chassis * 3}].z, uLastBone[${BONE.chassis * 3 + 2}].z);
  float turn = (ahead.x * before.y - ahead.y * before.x) / (max(dot(ahead, ahead), .01) * uRight.w);
  for (int i = 0; i < 2; i++) {
    int row = i == 0 ? ${BONE.front * 3} : ${BONE.rear * 3};
    vec4 hub = vec4(0, ${HUB_FRONT.y.toFixed(4)}, (i == 0 ? 1. : -1.) * ${HUB_FRONT.z.toFixed(4)}, 1);
    vec3 now = vec3(dot(uBone[row], hub), dot(uBone[row + 1], hub), dot(uBone[row + 2], hub));
    vec2 way = (now.xz - vec2(dot(uLastBone[row], hub), dot(uLastBone[row + 2], hub))) / uRight.w, off = now.xz - at;
    float pace = length(way);
    if (pace < 1. || now.y > ${(WHEEL_RADIUS + 0.06).toFixed(3)}) continue;
    way /= pace;
    float back = dot(off, way), age = back / pace, aside = off.x * way.y - off.y * way.x + .5 * turn / pace * back * back;
    if (age < 0. || age > 1.6) continue;
    float wide = .05 + .03 * age, rough = .09 + .5 * age;
    found = max(found, vec2(exp(-aside * aside / (wide * wide)) * (1. - smoothstep(.08, .4, age)), exp(-aside * aside / (rough * rough) - 2.2 * age) * smoothstep(1., 5., pace)));
  }
  return found;
}`;

/**
 * soak() as WATER_GLSL of water.js has it; flood: how much of the pixel lies under water. It leaves `damp`, how wet the ground is, and of the water `waves`, its normal, and `choppy`, how much steeper than that it gets within the pixel.
 * whole: for the surfaces themselves. The stones of the asphalt then stick out at the rim, for which it needs FINE_GLSL, and from who lays the detail out grainAt, its two places in the texture, grainStep, their derivatives, and grainShare, how much the second counts.
 */
export const WET_GLSL = (whole) => `
float damp = 0.;${whole ? `${FINE_RINGS_GLSL}${WAKE}
vec3 waves = vec3(0, 1, 0);
float choppy = 0.;
vec4 grainAt = vec4(0), grainStep = vec4(0);
float grainShare = 0.;` : ''}
void soak(vec3 world, float distance, inout vec3 albedo, inout float rough, inout vec3 normal, inout float flood) {
  if (abs(world.y) > .02 || max(abs(world.x), abs(world.z)) > ${LOT}.) return;
  float down = uEye.y - world.y, across = distance * 2. * uSize.w * length(uUp.xyz), along = across * distance / max(down, .05), blur = log2(across * along) * .5; // the metres of ground in a pixel
  float level = ${puddles(`world.xz / ${2 * LOT}. + .5`, 'blur + .7')}.r * 2.318 - 1.164;
  if (level < -.95) return;
  vec4 shore = ${puddles('world.xz * .2', 'blur + 6.7')};
  level += (shore.a - .5) * .9; // up to here as the tyres and the other profiles have it
  float patchy = ${puddles('world.zx * .31', 'blur + 7.3')}.a - .5, fine = 1. - smoothstep(.002, .02, along);
  float stone = ${whole ? `mix(heightAt(grainAt.xy, ${DETAIL.asphalt}., grainStep.xy, grainStep.zw), heightAt(grainAt.zw, ${DETAIL.asphalt}., grainStep.xy, grainStep.zw), grainShare) - ${MEAN}` : '0.'};

  // Dry, wet, and in between: the tops of the stones dry first, and the last water leaves its silt behind.
  float edge = level + .5 * patchy - .12 * stone, film = smoothstep(-.3, 0., level);
  damp = smoothstep(-.5, -.3, edge);
  float silt = (.7 * smoothstep(-.6, -.52, edge) * smoothstep(-.1, .15, patchy + .5 * shore.g - .25) + .3 * smoothstep(-.9, -.5, edge)) * (1. - damp);
  albedo = mix(albedo, vec3(.2, .182, .15), silt * (.34 - .5 * stone));
  albedo = mix(albedo, albedo * .5 / (1. - .47 * albedo), damp);
  rough = mix(rough, mix(mix(.55, .25, film), .42, 1. - fine), damp);
  normal = normalize(mix(normal, vec3(0, 1, 0), damp * (.25 + .35 * film)));

  float deep = level * (24. + 36. * max(level, 0.)) - 3.4 * stone, soft = .3 + 1.1 * (1. - fine) + 9. * along; // mm${whole ? `
  vec2 stirred = deep > -soft ? wake(world.xz) : vec2(0);
  deep -= 22. * stirred.x * (1. - .6 * smoothstep(20., 50., deep));` : ''}
  flood = smoothstep(-soft, soft, deep);${whole ? `
  if (flood == 0.) return;
  deep = max(deep, 0.);

  // The wind draws lines across its way, in patches that come and go.
  vec3 bumps = normal, v = normalize(uEye.xyz - world);
  const vec2 WIND = vec2(.8, .6);
  float t = uEye.w, gust = smoothstep(.47, .68, ${puddles('world.xz * .023 - WIND * t * .03', '2.')}.a), steep = .012 + .11 * gust + .8 * stirred.y, most = min(.2, .45 * down / distance); // steeper, and it would mirror the ground
  vec2 q = vec2(dot(world.xz, WIND), dot(world.xz, vec2(-WIND.y, WIND.x)));
  vec3 waved = ${puddles('vec2(q.x - .2 * t, .45 * q.y) * .9', 'max(blur + 8.85, 1.)')}.gba + ${puddles('vec2(.93 * q.x + .37 * q.y - .24 * t, .5 * q.y - .3 * q.x) * 1.7', 'max(blur + 9.75, 1.)')}.gba - 1.;
  vec2 tilt = waved.xy * vec2(1., .5) * steep;
  tilt = WIND * tilt.x + vec2(-WIND.y, WIND.x) * tilt.y + ringsAt(world.xz, along);
  tilt *= min(1., most / max(length(tilt), 1e-4));
  choppy = min(.22 * steep * smoothstep(-8., -4., blur), most);
  waves = normalize(vec3(tilt.x, 1, tilt.y) + vec3(bumps.x, 0, bumps.z) * exp(-deep * .7) * fine); // it climbs up what stands in it

  // The bottom: silt where the water stood longest, dirt in the water before it, more where a wheel stirred it up, and the light that the crests gather.
  float mud = smoothstep(2., 26., deep) * clamp(.45 + 1.6 * patchy + stirred.y, 0., .9), way = deep * (1. + inversesqrt(1. - .565 * (1. - v.y * v.y)));
  vec3 under = mix(albedo, vec3(.082, .07, .052), mud);
  under = mix(vec3(.07, .062, .046) * (1. + stirred.y), under, exp(-way * (1. + 3. * stirred.y) * vec3(.0045, .005, .0065))) * clamp(1. / (1. - deep * .0006 * (crest + 120. * waved.z * steep)), .6, 2.);
  float foam = smoothstep(.06, .2, waved.z + .25 * (shore.a - .5)) * stirred.y * smoothstep(3., 12., deep);
  albedo = mix(albedo, mix(under, vec3(.55), .7 * foam), flood);
  normal = normalize(mix(normal, vec3(0, 1, 0), flood * (.3 + .6 * mud)));
  rough = mix(rough, 1., flood);` : ''}
}`;

/** vec3 watered(vec3 lit, vec3 v, float flood, float free): the light from the ground as it comes through the water of soak() and with what that mirrors. v: towards the eye; free: how much of the sun gets there. */
export const WATERED_GLSL = `
uniform mediump sampler2D uMirror;
vec3 watered(vec3 lit, vec3 v, float flood, float free) {
  float nv = max(dot(waves, v), 1e-3), c = nv + choppy, g = sqrt(.7689 + c * c), p = (g - c) / (g + c), q = (c * (g + c) - 1.) / (c * (g - c) + 1.), f = .5 * p * p * (1. + q * q); // Fresnel, for 1.33
  vec3 r = reflect(-v, waves), sky = envSpecular(r, .1);
  vec4 to = uViewProj * vec4(r.x, -r.y, r.z, 0.); // as the eye under the ground sees it
  vec2 at = to.xy / to.w * .5 + .5, off = abs(at - .5);
  float there = (1. - smoothstep(${(REACH * 0.7).toFixed(1)}, ${REACH}., 1. / gl_FragCoord.w)) * (1. - smoothstep(.5, .58, max(off.x, off.y))) * step(0., to.w);
  // Waves too small to show draw what is mirrored out upwards and downwards.
  float drawn = choppy * 2. / length(uUp.xyz), lod = log2(max(drawn * .35 * uSize.y, 1.));
  vec3 seen = vec3(0);
  for (int i = 0; i < 6; i++) { float k = (float(i) - 2.5) / 3.; seen += textureLod(uMirror, at + vec2(0, k * (.4 + .6 * abs(k)) * drawn * 1.5), lod).rgb; }
  sky = mix(sky, seen / 6., there);
  float nl = dot(waves, uSun.xyz);
  if (nl > 0. && there < 1.) sky += uSunColor.rgb * (free * nl * (1. - there) * shine(.01, nl, nv, waves, unit(uSun.xyz + v))); // the picture has the sun in it, the sky has not
  return mix(lit, lit * (1. - f) + sky * f, flood);
}`;

/**
 * What a wet wheel, a wreck or its rider leaves on dry ground, darker and smooth enough to shine; after WET_GLSL(false) and FINE_GLSL. The tyre wets the tops of the stones, and all between them only while it drips; its grooves stay dry. Then the tops dry first.
 * vAlong: metres along a piece, 0.25 to the next, so that what repeats four times in one goes on in the next.
 */
export const WET_TRACK_FS = (dry) => `
in float vAlong;
uniform float uNow;
void main() {
  vec2 at = vWorld.xz / 1.5;
  float distance = 1. / gl_FragCoord.w, stone = heightAt(at, ${DETAIL.asphalt}., dFdx(at), dFdy(at)) - ${MEAN}, patchy = texture(uDetail, vec3(vWorld.zx * .31, ${DETAIL.puddles})).a - .5;
  float wet = vMark.w, age = (uNow - vMark.z) / ${dry}., aside = abs(vMark.y) * 12.5, blurred = fwidth(vAlong) * 16.;
  float groove = abs(fract(vAlong * 16. + .25 * sign(vMark.y) - 1.2 * aside) - .5);
  float print = 1. - .9 * (1. - smoothstep(.1, .15 + blurred, groove)) * smoothstep(.08, .14, aside) * (1. - smoothstep(.3, .9, blurred)) * (1. - .7 * smoothstep(.85, 1., wet)) * step(abs(vMark.y), .1 * abs(vMark.x)); // a wreck and its rider are wider, and have no tread
  float there = smoothstep(-.1, .25, 1.5 * wet - .35 + (1. - wet) * (1.3 * stone + .7 * patchy)) * smoothstep(0., .35, 1. - age * (1.15 + 1.4 * stone + 1.2 * patchy)) * print * (1. - smoothstep(.7, 1., abs(vMark.x) + .35 * stone + .5 * patchy));
  vec3 none = vec3(0), up = vec3(0, 1, 0), way = vWorld - uEye.xyz, v = -normalize(way), n = normalize(vNormal);
  float rough = .9, flood = 0.;
  soak(vWorld, distance, none, rough, up, flood);
  there *= .5 * (1. - flood) * (1. - damp); // what is wet already does not get any darker

  float g = mix(.5, .3, wet * max(1. - 2. * age, 0.)), a2 = g * g * g * g;
  vec3 middle = normalize(uSun.xyz + v);
  float nv = max(dot(n, v), 0.), nh = max(dot(n, middle), 0.), lh = 1. - dot(uSun.xyz, middle), q = 1. - (1. - a2) * nh * nh, f = 1. - nv;
  vec3 shine = envSpecular(reflect(-v, n), g) * (uFog.w * (.02 + .3 * f * f * f * f * f)) + uSunColor.rgb * (max(dot(n, uSun.xyz), 0.) * sunlight(vWorld, n) * (.02 + lh * lh * lh * lh * lh) * a2 / (12.57 * q * q));
  color = vec4(haze(shine / .5, way, distance) * there, there);
}`;
