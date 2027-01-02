// The surface shader of `photo`: everything solid in the main picture once the card has compiled it. Until then, in the mirror picture and in all other profiles the shaders of shaders.js draw.
// It gathers what a surface is in a Mat, lets the parts of the world add to it, and lights it once.
import { HAZE_GLSL } from '../fog.js';
import { BLOCKS } from '../gl.js';
import { DICE, GROUND_GLSL } from '../ground-look.js';
import { LAMPS_GLSL, LAMP_LIT } from '../lamps.js';
import { DETAIL, SURFACE } from '../look.js';
import { SHADOW_GLSL } from '../shadows.js';
import { ENV_GLSL } from '../sky.js';
import { WATER_GLSL } from '../water.js';
import { MARKED } from './asphalt.js';
import { FINE_GLSL } from './bake.js';
import { BIKE_LOOK } from './bike-look.js';
import { PHOTO_BLOCK } from './block.js';
import { BOUNCE_GLSL } from './bounce.js';
import { LEAF_LOOK } from './leaf-look.js';
import { PROBE_GLSL } from './probe.js';
import { RIDER_LOOK } from './rider-look.js';
import { STONE_LOOK } from './stone-look.js';
import { SUN_GLSL } from './sun.js';
import { WATERED_GLSL } from './wet.js';
import { YARD_LOOK } from './yard-look.js';

/** What the looks get and change. Looks run in a branch: read textures with textureGrad or the functions of bake.js, and take no derivatives. */
export const MAT_GLSL = `
struct Spot { // where
  vec3 world, rest;    // in the world; as the mesh was built: on the bike in bike space, on the rider along each limb, else the same as world
  vec3 own, restOwn;   // the plain normal of the mesh, in both
  vec3 ray;            // towards the eye, unit length
  float dist, pixel;   // metres to the eye along its way of looking; metres one pixel covers there, head-on
  int surface, bone;   // of look.js SURFACE and bones.js BONE
  vec2 uv, ux, uy;     // and how far that moves to the next pixel each way
  vec2 at, dx, dy; float layer; // the place in its detail, in tiles; how far that moves to the next pixel each way; the layer: what the functions of bake.js take
  float tile;          // metres of one tile
  vec3 rayIn, sunIn;   // towards the eye and the sun as the detail lies: x along U, y along V, z off the surface
  float bend;          // how tightly the mesh is rounded there: 1 / radius, m
};
struct Mat { // what
  vec3 albedo;         // linear; of a metal its reflection
  vec3 normal;         // in the world, unit length, with the detail in it
  float rough, metal;  // 0 to 1. Dull things that are no metal also scatter their colour as rough ground does: flatter than a smooth wall, brightest with the sun in one's back
  float coat, coatRough; vec3 coatNormal; // clear lacquer on top: how much, how dull, its own normal
  float scratched;     // hairlines in that lacquer, which flash round the mirrored sun, 0 to 1
  float fuzz; vec3 fuzzTint; // light that fibres catch at the edges; it also carries the sunlight softly round the side
  vec3 grain; float stretch; // the way it is brushed, in the world, unit length, and how much that stretches its highlights across, 0 to 1
  float thin; vec3 thinTint; // light that comes through from behind: how much, and its colour. Of skin, .1 or so, it tints the edge of the shade
  float hollow, sunny; // share of the sky and of the sun that small bumps and hollows leave, 0 to 1
};`;

// Every reading of the detail goes through here. Where it may be shifted about, each place takes it from elsewhere, and the repeat is gone.
const SCATTER = `
vec4 opened(vec4 d, float layer) { d.yz = d.yz * 2. - 1.; d.a *= d.a; d.a = max(d.a * d.a - dot(d.yz, d.yz) * bumpsOf(layer), 0.); return d; } // x tone, yz tilt, w roughness^4 without the bumps the normal still shows
float drift(vec2 p) { // soft noise, 0 to 1
  vec2 i = floor(p), f = p - i;
  vec4 x = i.x + vec4(0, 1, 0, 1), y = i.y + vec4(0, 0, 1, 1), h = fract(sin(x * 12.9898 + y * 78.233) * 43758.5453);
  f *= f * (3. - 2. * f);
  return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
}
// The detail of a place. by: how far to move it, in tiles; relief: how high it is, the share of the sky and of the sun it gets.
vec4 detailOf(Spot s, vec2 by, out vec3 relief) {
  vec2 at = s.at + by;
  relief = vec3(1);
  float fine = deepOf(s.layer) * s.tile / s.pixel, near = smoothstep(.5, 1.2, fine); // the depth of its relief in pixels: below a quarter of one nobody sees it
  if (near > 0.) {
    at = sunk(at, s.layer, s.rayIn * vec3(near, near, 1), s.dx, s.dy);
    if (s.sunIn.z > 0.) relief.z = sunOn(at, s.layer, s.sunIn, s.dx, s.dy);
  }
  if (fine > .12) {
    relief.xy = reliefAt(at, s.layer, s.dx, s.dy);
    relief.y = mix(1., relief.y, smoothstep(.12, .25, fine));
    relief.z = mix(clamp(s.sunIn.z + 2. * relief.y * relief.y - 1., 0., 1.), relief.z, near); // without a look at the bumps themselves: what sees little sky is dark under a low sun
  }
  return opened(detailAt(at, s.layer, s.dx, s.dy), s.layer);
}
vec4 scattered(Spot s, out vec3 relief) {
  float how = scatterOf(s.layer);
  vec2 one = vec2(0), two = one;
  float share = 0.;
  if (how > 0.) {
    float k = drift(s.at * .35) * 6., i = floor(k);
    share = k - i;
    one = sin(vec2(3, 7) * i); two = sin(vec2(3, 7) * (i + 1.));
    if (how == 2.) { one = floor(one * 2.) * .5; two = floor(two * 2.) * .5; } // by whole boards, or the joints between them would break
    if (share > .65) one = two;
  }
  grainAt = vec4(s.at + one, s.at + two); grainStep = vec4(s.dx, s.dy); grainShare = 0.; // for the puddles, see wet.js
  vec4 a = detailOf(s, one, relief);
  if (abs(share - .5) > .15) return a;
  vec3 other;
  vec4 b = detailOf(s, two, other);
  share = clamp((share - .5) * 8. + .5 + 1.5 * (other.x - relief.x + b.x - a.x), 0., 1.); // what stands out of one goes over what lies low in the other
  grainShare = share;
  relief = mix(relief, other, share);
  float mean = detailAt(s.at, s.layer, vec2(1, 0), vec2(0, 1)).r; // as strong as either alone: a plain mix of two different grains goes flat
  return vec4(vec3(mean, 0, 0) + mix(a.xyz - vec3(mean, 0, 0), b.xyz - vec3(mean, 0, 0), share) * inversesqrt(share * share + (1. - share) * (1. - share)), mix(a.w, b.w, share));
}`;

const LIGHT = `
const float PI = 3.14159265;${LAMPS_GLSL}
float pow5(float x) { float q = x * x; return q * q * x; }
vec3 unit(vec3 v) { return v * inversesqrt(max(dot(v, v), 1e-30)); } // normalize() makes a hole in the picture of a vector without length
// GGX with height-correlated visibility. a: roughness squared; h: halfway between eye and sun.
float shine(float a, float nl, float nv, vec3 n, vec3 h) {
  float a2 = a * a, k = 1. - a2;
  vec3 off = cross(n, h); // the sine: near a sharp glint the cosine has no digits left
  float q = dot(off, off) * k + a2;
  return a2 / (q * q * 2. * PI * (nl * sqrt(a2 + k * nv * nv) + nv * sqrt(a2 + k * nl * nl)));
}
// The same for lacquer and the like, in which the sun is seen as the disc it is.
float glint(float a, float nl, float nv, vec3 n, vec3 v) {
  vec3 r = reflect(-v, n), l = uSun.xyz;
  float ahead = dot(r, l);
  l = ahead > .99999 ? r : unit(l + unit(r - ahead * l) * .0046);
  float wide = a / (a + .0023);
  return shine(a, nl, nv, n, unit(l + v)) * wide * wide;
}
// The same for brushed metal: smooth along the lines, rough across them.
float brushed(float a, float stretch, vec3 along, vec3 n, vec3 v, float nl, float nv, vec3 h) {
  float thin = sqrt(1. - .9 * stretch), s = max(a * thin, 1e-3), t = min(a / thin, 1.);
  vec3 across = cross(n, along), to = vec3(dot(h, along) / s, dot(h, across) / t, dot(h, n));
  float q = dot(to, to), l = length(vec3(s * dot(v, along), t * dot(v, across), nv)), e = length(vec3(s * dot(uSun.xyz, along), t * dot(uSun.xyz, across), nl));
  return .5 / (PI * s * t * q * q * (nl * l + nv * e));
}
// Hairlines in lacquer: of all that cross a place only those flash that lie across the way the half-vector leans, h. They form rings round the mirrored sun and turn with it. at: metres; pixel: metres in one.
float hairlines(vec2 at, vec2 h, float pixel) {
  float turn = (atan(h.y, h.x) / PI + 1.) * 20., light = 0.;
  for (int k = 0; k < 2; k++) {
    float set = floor(turn) + float(k), a = set * PI / 20.;
    vec2 way = vec2(-sin(a), cos(a)), p = vec2(dot(at, way) * 12., dot(at, vec2(way.y, -way.x)) * 330.);
    p.x += fract(floor(p.y) * .618 + set * .37);
    vec3 odds = dice(floor(p) + mod(set, 20.) * 57.);
    vec2 f = fract(p);
    float off = abs(f.y - .5 + (odds.x - .5) * .6 + (f.x - .5) * (odds.z - .5) * .5) / 330.;
    light += (1. - abs(turn - set)) * pow5(odds.y) * max(1. - off / max(pixel, 4e-5), 0.) * min(1.6e-5 / pixel, 1.) * min(f.x * 5., min(5. - f.x * 5., 1.));
  }
  return light * exp(-14. * dot(h, h));
}`;

/** kind: 'cut' for surfaces with holes, 'mark' for the strips of marks.js, or one of SHARES in shaders.js: one shader for all of them would take Direct3D 14 s. */
export const surfaceFs = (quality, kind, cut = kind === 'cut', mark = kind === 'mark', level = mark || kind === 'ground') => `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow; precision mediump sampler2DArray;
${BLOCKS}${PHOTO_BLOCK}uniform sampler2DArray uDetail;
uniform sampler2D uArt;
${FINE_GLSL}${ENV_GLSL}${SHADOW_GLSL(quality)}${HAZE_GLSL}${cut ? '' : SUN_GLSL}${level ? GROUND_GLSL(quality, mark) + WATER_GLSL(quality, true) : `${DICE}
vec4 grainAt, grainStep;
float grainShare; // for the ground alone`}${BOUNCE_GLSL}${PROBE_GLSL}${MAT_GLSL}
centroid in vec3 vNormal;
in vec3 vToEye;
in vec2 vUv;
centroid in mediump vec4 vColor;
centroid in mediump vec4 vSky;
in vec3 vRest, vRestNormal; flat in vec3 vAlongU, vAlongV;
flat in vec3 vTangent, vBitangent;
flat in vec4 vLook;
flat in vec4 vMore;
flat in ivec2 vWho;
out vec4 color;
${LIGHT}${level ? WATERED_GLSL : ''}${cut ? '' : SCATTER}${{ cut: LEAF_LOOK, mark: MARKED, stone: STONE_LOOK, yard: YARD_LOOK, ride: BIKE_LOOK + RIDER_LOOK }[kind] ?? ''}

void main() {
  float dist = 1. / gl_FragCoord.w;
  vec3 own = unit(vNormal)${cut ? ` * (gl_FrontFacing || vLook.x == ${DETAIL.leaves}. ? 1. : -1.)` : ''}, v = unit(vToEye);
  // derivatives must be taken out here: inside a branch the compiler would run both sides
  vec3 bendX = dFdx(own), bendY = dFdy(own), dx = dFdx(vToEye), dy = dFdy(vToEye);
  vec2 ux = dFdx(vUv), uy = dFdy(vUv), at = ${cut ? 'vUv' : mark ? '(vRest.xz - v.xz / max(v.y, .1) * .005) * vAlongU.x' : 'vec2(dot(vRest, vAlongU), dot(vRest, vAlongV))'}; // a mark lies 5 mm above the stones it is on
  float perMetre = length(vAlongU), slant = length(vAlongV - vRestNormal * dot(vRestNormal, vAlongV)) / max(perMetre, 1e-6); // U and V may lean out of the surface
  vec3 alongU = unit(vTangent), alongV = unit(vBitangent);
  mat3 lay = mat3(alongU - own * dot(own, alongU), alongV * slant, own);
  Spot s = Spot(uEye.xyz - vToEye, vRest, own, vRestNormal, v, dist, 2. * dist * uSize.w * length(uUp.xyz), vWho.x, vWho.y, vUv, ux, uy, at, dFdx(at), dFdy(at), vLook.x, 1. / max(perMetre, 1e-6), v * lay, uSun.xyz * lay, sqrt(max(dot(bendX, bendX) / max(dot(dx, dx), 1e-12), dot(bendY, bendY) / max(dot(dy, dy), 1e-12))));
${cut ? `  vec4 detail = detailAt(at, s.layer, s.dx, s.dy);
  float there = thereOf(detail, abs(dot(own, v)));
  if (there < .05) discard;
  vec2 tilt = detail.yz * 2. - 1.;
` : `  vec3 relief;
  vec4 detail = scattered(s, relief);
  vec2 tilt = detail.yz;
`}
  Mat m;
  m.normal = own * sqrt(max(1. - dot(tilt, tilt), 0.)) + vTangent * tilt.x + vBitangent * tilt.y;
  m.albedo = vColor.rgb * mix(1., detail.r * (detail.r * (detail.r * .3053 + .6822) + .0125), vLook.y); // the tone is sRGB-coded
  m.albedo = mix(m.albedo, vec3(.18, .055, .024) * detail.r, vLook.x == ${DETAIL.sheet}. && vColor.g > .01 ? 1. - smoothstep(.45, .84, detail.r) : 0.); // where the paint is off there is rust, but holes stay black
${level ? '' : `  if (vMore.z > 0.) {
    vec4 art = textureGrad(uArt, vUv, ux, uy);
    m.albedo = art.rgb * (art.rgb * (art.rgb * .3053 + .6822) + .0125); // sRGB-coded too
    // its alpha is height, 6 mm from 0 to 1: tilt the normal by the climb to the next pixel each way
    vec3 across = cross(own, dy), along = cross(dx, own);
    float area = dot(dx, across);
    m.normal = m.normal * abs(area) + sign(area) * .006 * (across * (textureGrad(uArt, vUv + ux, ux, uy).a - art.a) + along * (textureGrad(uArt, vUv + uy, ux, uy).a - art.a));
  }
`}  m.normal = unit(m.normal);
${cut ? '' : `  float grain = sqrt(sqrt(max(detail.w, 1e-5))), bump = min(length(vTangent), 1.);
  bool lacquer = s.layer == ${DETAIL.paint}.;
  m.albedo += vMore.x * (.003 + .009 * max(own.y, 0.) + .1 * max(grain - .36, 0.)) * vec3(1., .9, .76); // the dust of the day on lacquer, most on what looks up
`}  m.rough = min(vLook.z${cut ? '' : ' * mix(1., grain, vLook.y)'}, 1.); m.metal = vLook.w;
  m.coat = ${level ? '0.' : 'vMore.x'}; m.fuzz = ${level ? '0.' : 'vMore.y'}; m.fuzzTint = vec3(1);
  m.coatRough = ${cut ? '.06; m.coatNormal = own; m.scratched = 0.' : 'lacquer ? .05 + max(grain - .345, 0.) : max(.06, m.rough * m.rough); m.coatNormal = lacquer ? m.normal : unit(own + m.normal); m.scratched = lacquer ? 1. : 0.'};
  m.grain = ${cut || level ? 'vec3(0); m.stretch = 0.;' : `alongU; // plates and discs are brushed along U, tubes are polished; where U changes its way the normal is far from any axis
  vec3 axis = abs(vRestNormal);
  m.stretch = s.layer == ${DETAIL.metal}. ? .8 * smoothstep(.9, .99, max(max(axis.x, axis.y), axis.z)) : 0.;`}
  m.thin = ${cut ? '1. - step(1e-3, m.metal)' : level ? '0.' : `s.surface == ${SURFACE.skin} ? .15 : 0.`}; m.thinTint = ${cut ? 'vec3(.8, 1., .36)' : 'vec3(1., .3, .16)'};
  m.hollow = ${cut ? '1.; m.sunny = 1.' : 'mix(1., relief.y, bump); m.sunny = mix(1., relief.z, bump)'};
${mark ? '  float there = marked(vMore.w > 1.5, relief.x, s.pixel, own, m.albedo, m.rough, m.normal);\n' : ''}  float flood = 0.;
${level ? `  if (vMore.w > 0.) {
    ${mark ? 'if (vMark.y < .25) ' : ''}groundLook(s.world, dist, vMore.w > 1.5, m.albedo, m.rough, m.normal, own, relief.x, m.hollow, m.sunny);
    soak(s.world, dist, m.albedo, m.rough, m.normal, flood);
    m.hollow = mix(m.hollow, 1., flood); m.sunny = mix(m.sunny, 1., flood);
  }` : { cut: '  leafLook(m, s);', stone: '  stoneLook(m, s);', yard: '  yardLook(m, s);', ride: '  if (isRider(s)) riderLook(m, s); else bikeLook(m, s);' }[kind]}

  // Where the surface itself turns within a pixel, as on a bolt, that is roughness too: or its glint would come and go from picture to picture (after Tokuyoshi and Kaplanyan).
  float turn = min(.35 * (dot(bendX, bendX) + dot(bendY, bendY)), .3);
  vec3 n = m.normal, h = unit(uSun.xyz + v);
  float a = sqrt(min(m.rough * m.rough * m.rough * m.rough + turn, 1.)), rough = sqrt(a), nl = dot(n, uSun.xyz), nv = max(dot(n, v), 1e-3), lv = dot(uSun.xyz, v);
  vec3 base = m.albedo * (1. - m.metal), f0 = mix(vec3(.04 - .04 * flood), m.albedo, m.metal);
  if (m.coat > 0.) { vec3 q = sqrt(f0), under = (1. - 5. * q) / (5. - q); f0 = mix(f0, under * under, m.coat); } // under lacquer less light turns back: the step from air is taken already

  // Sky light. mirrored = f0 * (all - rim) + rim is the split-sum table of three.js as a formula, about .01 off at most on the surfaces here.
  float hand = (.5 + .5 * max(vColor.a, 0.)) * m.hollow, open = hand * shadeAt(); // what a mesh says of its own shade counts half: the picture knows most of it
  vec3 around = bounced() * hand;
  float x = 1. - rough, rim = (x * x * (.432 + .485 * x) + .041) * exp2((-4.092 * nv - 4.805) * nv), all = 1. - a * (.191 + (1.059 - .599 * nv) * nv);
  vec3 again = 1. + f0 * (1. / all - 1.); // light that bounces more than once inside a rough surface
  vec3 facing = n;
  if (m.stretch > 0.) {
    m.grain -= n * dot(n, m.grain); m.stretch *= dot(m.grain, m.grain); m.grain = unit(m.grain); // lines that leave the surface are none
    facing = unit(mix(n, unit(cross(cross(m.grain, v), m.grain)), m.stretch * min(2. * a, 1.))); // brushed metal mirrors a whole fan of directions: the middle of it
  }
  float blur = min(rough * (1. + .3 * m.stretch), 1.);
  vec3 r = reflect(-v, facing), way = mix(r, n, a * a), mirror = reflected(s.world, way, blur, envSpecular(way, blur) * roofed(vSky.rgb)) * uFog.w;
  // The ground next to a moving thing sends up warm sunlight, or little where shadow lies. The baked sky has one plain ground for all places.
  float ground = 1.;
${level ? '' : `  if (vSky.a > .5) {
    float up = s.world.y - uSun.w;
    vec2 aside = own.xz * (up * .5 + .2), round = vec2(up + .5, up * .5); // four places in a square on the ground, wide enough to see past its own shadow
    float lit = 0., bare = 0.; // bare: without what moves
    for (int i = 0; i < 4; i++) { vec3 at = vec3(s.world.x + aside.x + round.x, uSun.w, s.world.z + aside.y + round.y); int part = stillAt(at); lit += shadowTap(sunPlace(at, 1), 1, vec2(0)) * .25; bare += shadowTap(sunPlace(at, part), part, vec2(0)) * .25; round = vec2(-round.y, round.x); }
    around -= min(uSunColor.rgb * (uSun.y / PI * .1 * max(bare - lit, 0.) * clamp(2. - up * .5, 0., 1.) * (.5 - .5 * own.y)), around * .7); // its own shadow on the ground, which bounced() knows nothing of
    lit = max(lit, clamp(up * .5 - 1., 0., 1.));
    vec3 plain = envDiffuse(vec3(0, -1, 0)) * uFog.w, there = (envDiffuse(vec3(0, 1, 0)) * uFog.w + uSunColor.rgb * (uSun.y / PI * lit)) * .13;
    ground = there.g / max(plain.g, 1e-3);
  }
`}  // Reflections: a corner closed to the sky hides them more the smoother it is; none come from under the surface itself; those of the ground below are as bright as it is.
  float behind = clamp(1. + 1.4 * dot(r, own), 0., 1.), glossy = clamp(pow(nv + open, exp2(-16. * a - 1.)) - 1. + open, 0., 1.) * behind * behind * mix(1., ground, clamp(-4. * r.y, 0., 1.) * (1. - probed));
  vec3 lit = around * base * (1. - .04 * (all - rim) - rim) + mirror * (f0 * (all - rim) + rim) * again * glossy;
  lit += around * (m.fuzzTint * (m.fuzz * (.3 * exp(-4.9 * nv) + .005)) + base * m.thinTint * (m.thin * .5)); // what comes through is about half as strong as on the lit side

  // Sun light, and its shadow.
  float sun = 0., glance = 0., free = 0.;
  if (nl > 0. || m.thin > .2) free = ${cut ? 'sunlight(s.world, nl > 0. ? own : -own)' : 'sunAt(s.world, own, max(length(dx), length(dy)) / dist)'};
  if (nl > 0.) {
    sun = nl * (free *= m.sunny);
    glance = pow5(1. - dot(uSun.xyz, h))${cut ? ' * step(.1, m.metal)' : ''}; // no glare on leaves: each would catch it whole
    // rough ground: the energy-preserving Oren-Nayar of Portsmouth and others, its light of many bounces as a mean
    float dull = ${cut ? '0.' : 'clamp(rough * 1.7 - .6, 0., 1.)'}, back = lv - nl * nv, flat_ = (1. + dull * back / (back > 0. ? max(nl, nv) : 1.)) / (1. + .288 * dull);
    vec3 soft = ${cut ? 'vec3(1)' : '(1. + m.fuzz * m.fuzzTint + m.thin * m.thinTint) / (1. + (m.fuzz * m.fuzzTint + m.thin * m.thinTint) / nl)'}; // among fibres and in skin light goes round the side: the shade begins where it did, but its edge is steeper
    float shone;
    if (m.stretch > 0.) shone = brushed(a, m.stretch, m.grain, n, v, nl, nv, h); else shone = shine(a, nl, nv, n, h);
    lit += uSunColor.rgb * sun * (base * soft * (flat_ + .17 * dull * base) * ((.96 - .96 * glance) / PI) + (f0 + (1. - f0) * glance) * again * shone);
    if (m.fuzz > 0.) { float side = 1. - dot(n, h) * dot(n, h); lit += uSunColor.rgb * m.fuzzTint * (sun * m.fuzz * side * side * .08 / (nl + nv - nl * nv)); } // fibres standing on end (after Estevez and Kulla)
  } else if (m.thin > .2) lit += uSunColor.rgb * base * m.thinTint * (-nl * free * m.thin / PI); // through leaves and cones, but no arm${LAMP_LIT('s.world', 'shine(a, nLamp, nv, n, middle)')}
${level ? '  if (flood > 0.) lit = watered(lit, v, flood, free);\n' : ''}
  if (m.coat > 0.) {
    n = m.coatNormal;
    float cv = max(dot(n, v), 1e-3), cl = dot(n, uSun.xyz), ca = sqrt(min(m.coatRough * m.coatRough * m.coatRough * m.coatRough + turn, 1.)), f = m.coat * (.04 + .96 * pow5(1. - cv));
    r = reflect(-v, n);
    lit = lit * (1. - f) + reflected(s.world, r, sqrt(ca), envSpecular(r, sqrt(ca)) * roofed(vSky.rgb)) * (uFog.w * f * glossy);
    if (sun > 0. && cl > 0.) lit += uSunColor.rgb * (cl * free * m.coat * (.04 + .96 * glance)) * (glint(ca, cl, cv, n, v) + 12. * m.scratched * hairlines(at * s.tile, vec2(dot(h, alongU), dot(h, alongV)), s.pixel));
  }

  color = vec4(min(haze(lit, -vToEye, dist), 500.), ${cut || mark ? 'there' : '1.'});
}`;
