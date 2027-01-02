// What the rider wears, closer than its mesh: seams and their stitches, ribs, holes for the air, creases that deepen as a joint bends, scratches, dust, skin.
import { BONE } from '../bones.js';
import { SURFACE } from '../look.js';
import { THIGH, UPPER_ARM } from '../rider-skin.js';

const is = (...names) => `(${names.map((name) => `s.surface == ${SURFACE[name]}`).join(' || ')})`;
/** The UVs of patch() in rider-skin.js. U * 8 is a number and a share f of the next one. 0: f * 50 mm from the edge of a piece, V * 2.56 m along it, or nothing at all where both are 0; 1: V * 128 counts ribs; 2: holes, f * 1.06 m across and V * 2.56 m along. */
export const RIDER_LOOK = `
bool isRider(Spot s) { return s.bone >= ${BONE.pelvis} && s.bone <= ${BONE.footR}; }
// How a number climbs over the surface, per metre, in the world; to: how far it moves to the next pixel each way.
vec3 uphill(vec2 to, Spot s) {
  float area = s.dx.x * s.dy.y - s.dx.y * s.dy.x;
  vec2 k = vec2(to.x * s.dy.y - to.y * s.dx.y, to.y * s.dx.x - to.x * s.dy.x) / ((abs(area) < 1e-12 ? 1e-12 : area) * s.tile);
  return k.x * unit(vTangent) + k.y * unit(vBitangent);
}
void sewn(inout Mat m, Spot s) {
  float what = floor(s.uv.x * 8.), f = s.uv.x * 8. - what;
  vec3 up = vec3(0);
  if (what == 0.) { // two rows of stitches, which pull the edge down
    float off = f * .05 - .0002, seen = 1. - smoothstep(.0006, .0022, s.pixel);
    float row = off < .0046 ? .0029 : .0063, x = (off - row) / .0011, dent = exp(-x * x), at = fract(s.uv.y * 2.56 / .0037 + row * 90.), held = smoothstep(.0, .2, at) * smoothstep(.86, .66, at);
    up = uphill(vec2(s.ux.x, s.uy.x) * .4, s) * (x * dent * .76 * (1. - .4 * held) * seen);
    float thread = held * (1. - smoothstep(.0003, .0003 + max(s.pixel, .0001), abs(off - row))) * seen;
    m.hollow *= 1. - .45 * dent * seen * (1. - thread);
    m.albedo = mix(m.albedo, min(m.albedo * 1.6 + .025, .75), thread * .8);
    m.rough = mix(m.rough, .8, thread);
  } else if (what == 1.) {
    vec2 to = vec2(s.ux.y, s.uy.y) * 128.;
    vec3 way = uphill(to, s);
    float x = fract(s.uv.y * 128.) * 2. - 1., seen = 1. - smoothstep(.2, .6, length(to)), deep = pow5(abs(x));
    up = way * (-x / max(length(way), 1.) * seen);
    m.hollow *= mix(.72, mix(1., .25, deep), seen);
    m.sunny *= mix(.85, mix(1., .5, deep), seen);
  } else {
    vec2 p = vec2(f * 1.0625, s.uv.y * 2.56) / .0052;
    p.x += .5 * mod(floor(p.y), 2.);
    float hole = (1. - smoothstep(.13, .13 + max(s.pixel / .0052, .03), length(fract(p) - .5))) * (1. - smoothstep(.001, .003, s.pixel));
    m.hollow *= 1. - hole; m.sunny *= 1. - hole; m.albedo *= 1. - .9 * hole;
  }
  m.normal = unit(m.normal - up);
}
vec3 hill(vec2 p) { // drift() less a half, and how it climbs each way
  vec2 i = floor(p), f = p - i, k = f * f * (3. - 2. * f);
  vec4 x = i.x + vec4(0, 1, 0, 1), y = i.y + vec4(0, 0, 1, 1), h = fract(sin(x * 12.9898 + y * 78.233) * 43758.5453);
  vec3 to = vec3(h.y - h.x, h.z - h.x, h.x - h.y - h.z + h.w);
  return vec3(h.x - .5 + dot(to, vec3(k, k.x * k.y)), 6. * f * (1. - f) * (to.xy + to.z * k.yx));
}
// How the creases climb. Cloth lies in ridges round the body, much metres high; bend: of the joint at the height J, 0 to 1, in whose hollow they crowd.
vec3 creased(vec3 p, float J, float bend, float much) {
  vec2 q = vec2((p.x + p.z) * 5., p.y * 17.);
  vec3 bent = hill(q * vec2(1.3, .4) + 3.);
  q.y += bent.x * 2.2;
  vec3 a = hill(q), b = hill(q * vec2(1.9, 1.7) + 7.);
  vec2 up = -72. * (a.x * exp(-36. * a.x * a.x) * smoothstep(.25, .7, drift(q * .7 + 11.)) * a.yz + .4 * b.x * exp(-36. * b.x * b.x) * b.yz * vec2(1.9, 1.7));
  up = vec2(up.x + up.y * bent.y * 2.86, up.y * (1. + bent.z * .88)) * vec2(5, 17);
  float y = p.y - J, hollow = smoothstep(.02, -.04, p.z) * exp(-y * y * 260.);
  return much * (1. + 1.5 * bend * exp(-y * y * 60.)) * up.xyx + .0021 * bend * hollow * cos(y * 420. + 1.3 * sin(p.x * 70.)) * vec3(91. * cos(p.x * 70.), 420, 0);
}
void riderLook(inout Mat m, Spot s) {
  if (s.uv.x > 0.) sewn(m, s);
  float worn = (drift(s.rest.xy * 31. + s.rest.zx * 17.) + .5 * drift(s.rest.zy * 83. + s.rest.xz * 47.)) / 1.5;
  bool arm = s.bone >= ${BONE.upperArmL} && s.bone <= ${BONE.foreArmR}, leg = s.bone == ${BONE.thighL} || s.bone == ${BONE.thighR};
  float soft = ${is('cotton')} ? .004 : ${is('denim')} ? .0032 : ${is('leather', 'worn')} ? .0012 : 0.;
  if (soft > 0. && (arm || leg || s.bone <= ${BONE.torso}) && s.pixel < .008) {
    float J = arm ? ${UPPER_ARM} : leg ? ${THIGH} : .1, bend = .4;
    if (s.bone == ${BONE.upperArmL} || s.bone == ${BONE.upperArmR} || leg) { int a = s.bone * 3, b = a + 6; bend = clamp(1. - dot(vec3(uBone[a].y, uBone[a + 1].y, uBone[a + 2].y), vec3(uBone[b].y, uBone[b + 1].y, uBone[b + 2].y)), 0., 1.); }
    vec3 up = creased(s.rest + vec3(0, 0, .31) * float(s.bone % 2), J, bend, soft) * (1. - smoothstep(.003, .008, s.pixel));
    m.normal = unit(m.normal - unit(vTangent) * dot(up, unit(vAlongU)) - unit(vBitangent) * dot(up, unit(vAlongV)));
  }
  if ${is('leather', 'worn', 'print')} {
    m.rough = (s.surface == ${SURFACE.worn} ? .36 : .44) + .14 * (worn - .5) + .25 * (1. - m.hollow);
    m.fuzz = 0.;
  } else if ${is('cloth', 'cotton', 'denim', 'ink')} {
    m.fuzz *= .6; m.fuzzTint = min(vec3(.3) + 2. * m.albedo, 1.);
  } else if ${is('skin')} { // blood shows through in patches
    m.albedo *= mix(vec3(1.06, 1.03, 1.02), vec3(.98, .88, .84), smoothstep(.3, .8, worn));
    m.rough = .46 + .2 * worn;
  } else if ${is('lens')} { // dust that a glove has wiped off the middle, in arcs
    vec2 p = (s.rest.xy - vec2(0, .004)) / vec2(.1, .046), q = s.rest.xy + vec2(.05, .3);
    float film = .05 + .3 * smoothstep(.5, 1.1, length(p)) * worn + .07 * smoothstep(.55, .9, drift(vec2(length(q) * 700., atan(q.x, q.y) * 9.))) + .5 * smoothstep(.86, .95, drift(s.rest.xy * 900.)) * step(.6, worn);
    m.albedo = mix(m.albedo, vec3(.24, .2, .15), film); m.metal = 1. - film; m.rough += .15 * film;
  } else if (${is('matt')} && (s.bone == ${BONE.shinL} || s.bone == ${BONE.shinR} || arm)) { // sliders: what the road has done to them
    float line = drift(vec2(s.rest.x * 500. + s.rest.z * 900., s.rest.y * 60.)) * .6 + .4 * drift(vec2(s.rest.x * 1700. + s.rest.z * 2100., s.rest.y * 90.));
    m.albedo = mix(m.albedo, vec3(.17), .5 * smoothstep(.5, .85, line) * smoothstep(.2, .6, worn));
    m.rough = mix(.8, .5, line);
  }
  // dust off the road, low on the legs and where little rubs it away
  float low = s.bone >= ${BONE.footL} ? .25 + .4 * smoothstep(-.03, -.1, s.rest.y) : s.bone >= ${BONE.thighL} ? .4 * smoothstep(.58, .95, s.rest.y) : 0.;
  if (low > 0.) {
    low *= (.35 + .65 * smoothstep(.25, .75, worn)) * (.7 + .3 * m.normal.y) * mix(1.5, 1., m.hollow);
    m.albedo = mix(m.albedo, vec3(.21, .175, .13), low * .55); m.rough = mix(m.rough, .9, low); m.coat *= 1. - low; m.metal *= 1. - low;
  }
}`;
