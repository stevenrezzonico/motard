// The shaders of everything solid: the surface itself, and its two plainer cousins for the shadow map and the early pass.
// Whatever stays the same over a triangle is worked out per vertex and passed on flat, because most of the screen is plain asphalt.
import { SHADE_GLSL } from './ao.js';
import { BONE, FIRST_CONE, FIRST_LINK } from './bones.js';
import { EARLY_GLSL } from './early.js';
import { HAZE_GLSL } from './fog.js';
import { BLOCKS } from './gl.js';
import { HUB_FRONT, HUB_REAR } from './fit.js';
import { GRADE_GLSL } from './grade.js';
import { GROUND_GLSL } from './ground-look.js';
import { LAMPS_GLSL, LAMP_LIT } from './lamps.js';
import { DETAIL, SURFACE } from './look.js';
import { MARK_FS, MARK_VS } from './marks.js';
import { WHEEL_RADIUS } from './physics.js';
import { HILLY } from './terrain.js';
import { SHADOW_GLSL } from './shadows.js';
import { ENV_GLSL } from './sky.js';
import { WATER_GLSL } from './water.js';
import { FINE_GLSL } from './photo/bake.js';
import { surfaceFs } from './photo/surface.js';
import { YARD } from './photo/yard-look.js';

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow; precision mediump sampler2DArray;
${BLOCKS}`;

/** Whether the finer points of a surface are worked out: not in `fast`, and not in the plain shaders. */
const rich = (quality, plain) => quality.hdr && !plain;

/** Whether CONTACT works out the shade of the bike under itself: where nothing else does. */
const contact = (quality, cut) => !quality.ao && !cut;

const NEAR = ({ cascades }) => (cascades > 2 ? 1 : 0); // the shadow cascade that is some 50 m wide round the bike

const PLACE = `
layout(location = 0) in vec3 aPos;
layout(location = 4) in uvec4 aIds; // surface, bone, second bone, its share in 255ths
mat3x4 bone(uint i) { int at = int(i) * 3; return mat3x4(uBone[at], uBone[at + 1], uBone[at + 2]); }
mat3x4 place() { // world = vec4(rest position, 1) * place()
  mat3x4 m = bone(aIds.y);
  if (aIds.w > 0u) m += (bone(aIds.z) - m) * (float(aIds.w) / 255.);
  return m;
}`;

// The wind moves what hangs loose, but not its shadow, which is drawn once. Leaves: a crown sways as a whole and every twig trembles by itself.
// Cloth: aUv.x says how loose it hangs here, aUv.y where it is on the wave that runs along it. slope: how much the wave tilts it.
const WIND = (cut) => (cut ? `
vec3 blown(vec3 p, int s, float t) {
  if (uSurface[s].x != ${DETAIL.leaves}. || uSurface[s + 1].y > 0.) return p;
  vec3 far = p.zxy * .3 + p.x * .11;
  return p + min(p.y * .25, 1.) * (.6 + .4 * sin(t * .6 + p.x * .03)) * (vec3(.08, .02, .06) * sin(t * vec3(1.3, 1.9, 1.1) + far) + .025 * sin(t * vec3(4.7, 5.3, 3.9) + p.yzx * 5.));
}` : `
vec3 blown(vec3 p, vec3 normal, vec2 loose, float t, out float slope) {
  float gust = (.8 + .2 * sin(t * .9 + p.z * .1)) * loose.x, at = loose.y * 40. - t * 6.5, way = dot(normal, vec3(.6, 0, .8)) < 0. ? -1. : 1.;
  slope = way * gust * 1.1 * cos(at);
  return p + normal * (way * gust * .34 * sin(at));
}`);

/** Of `photo` four shaders share what is solid and whole, by what the vertex shader knows: each leaves the corners of the others out of the picture. */
const RIDE = `(aIds.y > 0u && (aIds.y < ${FIRST_CONE}u || aIds.y >= ${FIRST_LINK}u))`;
const BUILT = `extra.w <= 0. && !${RIDE}`, OF_YARD = `(${YARD.map((name) => `s == ${SURFACE[name] * 3}`).join(' || ')})`;
export const SHARES = { ride: RIDE, stone: `${BUILT} && !${OF_YARD}`, yard: `${BUILT} && ${OF_YARD}`, ground: 'extra.w > 0.' };

const SURFACE_VS = (cut, fine, mark, mirrored, photo, share) => `${HEAD}${ENV_GLSL}${PLACE}${mark ? '' : WIND(cut)}
layout(location = 1) in vec3 ${mark ? 'aOut;\nconst vec3 aNormal = vec3(0, 1, 0);\nout vec4 vMark;\nout vec2 vSpot' : 'aNormal'};
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 aColor;
centroid out vec3 vNormal; // centroid: at the edge of a flat, distant thing the middle of a pixel lies metres beyond it, where colours and normals would run out into bright nonsense
out vec3 vToEye;
out vec2 vUv;
centroid out mediump vec4 vColor; // a: how much of the sky it sees, by hand
centroid out mediump vec4 vSky; // the light from all round; a: whether it can move
${photo ? 'out vec3 vRest, vRestNormal; flat out vec3 vAlongU, vAlongV;\nflat out ivec2 vWho; // surface, bone' : fine ? 'out vec3 vRest; flat out vec3 vAlongU, vAlongV;' : 'out vec2 vAt;'}
flat out vec3 vTangent, vBitangent;
flat out vec4 vLook;
flat out vec4 vMore;
void main() {
  mat3x4 m = place();
  int s = int(aIds.x) * 3;
  vec4 detail = uSurface[s], light = uSurface[s + 1], extra = uSurface[s + 2];${share ? `\n  if (!(${SHARES[share]})) { gl_Position = vec4(2, 2, 2, 1); return; }` : ''}
  vec3 world = vec4(aPos, 1.) * m, size = abs(aNormal);
${mirrored ? '  world.y = max(world.y, 0.); // flat on the ground, what lies in a hole does not hide what a puddle mirrors\n' : ''}${mark ? '' : cut ? '  world = blown(world, s, uEye.w);\n' : '  float slope = 0.;\n  if (extra.w < 0.) world = blown(world, aNormal, aUv, uEye.w, slope);\n'}  gl_Position = uViewProj * vec4(world, 1.);
  gl_Position.z -= extra.z * 4e-6 * gl_Position.w; // 1 cm nearer at 25 m, 16 cm at 100 m: depth itself gets coarser like that
  vNormal = vec4(aNormal, 0.) * m${mark || cut ? '' : ' - vec3(aNormal.z, 0, -aNormal.x) * slope'};
  vToEye = uEye.xyz - world;

  // The detail lies on the surface: U level, V up the slope, the same for the flat and the steep part of a curve so that no seam runs across.
  // One choice per triangle keeps the texture's derivatives whole; the plain shader takes it per vertex, which smears a few small triangles.
  bool side = size.x > (aIds.y == ${BONE.rear}u || aIds.y == ${BONE.front}u ? length(size.yz) : size.z); // a wheel is the same all round
  float rise = aIds.y > 0u ? aNormal.y + .4 : aNormal.y; // round parts have a seam where they turn under: on what moves it lies low, not at eye level
  float level = side ? aNormal.x : aNormal.z, back = abs(rise) < .03 ? 0. : abs(level) < .03 ? 1. : -sign(rise * level);
  vec3 u = side ? vec3(0, 0, 1) : vec3(1, 0, 0), v = side ? vec3(back, 1, 0) : vec3(0, 1, back);
  if (aIds.y >= ${BONE.pelvis}u && aIds.y <= ${BONE.footR}u) v = size.y < max(size.x, size.z) ? vec3(0, 1, 0) : side ? vec3(1, 0, 0) : vec3(0, 0, 1); // the rider is folded: there the sign of the slope would change from triangle to triangle
  ${fine ? 'vRest = aPos; vAlongU = u * detail.y; vAlongV = v * detail.y;' : 'vAt = vec2(dot(aPos, u), dot(aPos, v)) * detail.y;'}
  vTangent = vec4(u, 0.) * m * detail.z; vBitangent = vec4(normalize(v - aNormal * (dot(aNormal, v) / max(dot(aNormal, aNormal), 1e-4))), 0.) * m * detail.z;

  vUv = aUv * ${cut ? 'extra.y' : 'vec2(extra.y, 1.)'};
  vColor = vec4(mix(pow((aColor.rgb + .055) / 1.055, vec3(2.4)), aColor.rgb / 12.92, lessThan(aColor.rgb, vec3(.04045))), aColor.a);
  vSky = vec4(envDiffuse(vNormal) * uFog.w, float(min(aIds.y, 1u)));
  vLook = vec4(detail.xw, light.xy); // layer, tone, roughness, metal
  vMore = vec4(light.zw, extra.x, extra.w * (1. + extra.z)); // lacquer, fuzz, art, ground (2: a painted line)
${photo ? '  vRestNormal = aNormal; vWho = ivec2(aIds.xy);\n' : ''}${mark ? MARK_VS : ''}}`;

// The detail's roughness counts its bumps in. Those the normal still shows come off again; what the smaller mip levels have lost of them stays as roughness, so nothing sparkles or goes flat.
const DETAIL_GLSL = `
/** A reading of the detail as x tone, yz tilt, w roughness^4. */
vec4 opened(vec4 d) { d.yz = d.yz * 2. - 1.; d.a *= d.a; d.a = d.a * d.a - dot(d.yz, d.yz) * dot(vTangent, vTangent); return d; }`;

// Pieces of the detail of asphalt, concrete and grass are shifted about: each place takes it from elsewhere, and the repeat is gone.
const SCATTER = `
float drift(vec2 p) { // soft noise, 0 to 1
  vec2 i = floor(p), f = p - i;
  vec4 x = i.x + vec4(0, 1, 0, 1), y = i.y + vec4(0, 0, 1, 1), h = fract(sin(x * 12.9898 + y * 78.233) * 43758.5453);
  f *= f * (3. - 2. * f);
  return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
}
vec4 joined(vec4 a, vec4 b, float share, vec3 mean) { // as strong as either alone: a plain mix of two different grains goes flat
  return vec4(mean + mix(a.xyz - mean, b.xyz - mean, share) * inversesqrt(share * share + (1. - share) * (1. - share)), mix(a.w, b.w, share));
}
vec4 scattered(vec2 at, float layer, float dist) {
  vec2 dx = dFdx(at), dy = dFdy(at);
  if (layer > ${DETAIL.grass}.5) return opened(textureGrad(uDetail, vec3(at, layer), dx, dy));
  float k = drift(at * .35) * 6., i = floor(k);
  vec3 mean = vec3(textureLod(uDetail, vec3(at, layer), 9.).r, 0, 0);
  vec2 one = sin(vec2(3, 7) * i), two = sin(vec2(3, 7) * (i + 1.));
  bool boards = layer == ${DETAIL.concrete}.;
  if (boards) { one = floor(one * 2.) * .5; two = floor(two * 2.) * .5; } // by whole boards, or the joints between them would break
  vec4 a = opened(textureGrad(uDetail, vec3(at + one, layer), dx, dy)), b = opened(textureGrad(uDetail, vec3(at + two, layer), dx, dy));
  a = joined(a, b, smoothstep(.25, .75, k - i + .5 * (b.x - a.x)), mean);
  float near = 1.6 - .4 * dist; // the same again, finer, for who looks closely
  if (near > 0. && !boards) a = joined(a, opened(textureGrad(uDetail, vec3(at.yx * 5.3, layer), dx.yx * 5.3, dy.yx * 5.3)).xzyw, .3 * min(near, 1.), mean);
  return a;
}`;

// Without the occlusion pass the bike would float: this is the sky that wheels and engine keep from the still things right under them.
const CONTACT = `
vec3 from(vec3 world, int row) { return world - vec3(uBone[row].w, uBone[row + 1].w, uBone[row + 2].w); } // the bone that begins there
vec3 seen(vec3 p, int row) { return uBone[row].xyz * p.x + uBone[row + 1].xyz * p.y + uBone[row + 2].xyz * p.z; } // as that bone lies
float under(vec3 world) {
  vec3 p = from(world, ${BONE.chassis * 3});
  if (dot(p, p) > 5.) return 1.;
  p = (seen(p, ${BONE.chassis * 3}) + vec3(0, .15, 0)) / vec3(.3, .5, .65);
  float open = 1. - max(1. / (1. + dot(p, p)) - .08, 0.);
  for (int i = 0; i < 2; i++) {
    int row = i == 0 ? ${BONE.rear * 3} : ${BONE.front * 3};
    p = seen(from(world, row), row) - vec3(0, ${HUB_REAR.y}, i == 0 ? ${HUB_REAR.z} : ${HUB_FRONT.z});
    vec2 gap = max(vec2(abs(p.x) - .05, length(p.yz) - ${WHEEL_RADIUS}), 0.); // to the tyre
    open *= 1. - max(1. / (1. + 60. * dot(gap, gap)) - .05, 0.);
  }
  return open;
}`;

/** `photo` has other pictures of leaves and wire, so there every shader that draws them reads those. */
const SHARP = (layer) => `detailAt(vUv, ${layer}, dFdx(vUv), dFdy(vUv))`;

const SURFACE_FS = (quality, cut, plain, mark, mirrored) => `${HEAD}uniform sampler2DArray uDetail;
${quality.photo && cut ? FINE_GLSL : ''}${ENV_GLSL}${SHADOW_GLSL(plain || cut ? { ...quality, soft: 4 } : quality)}${HAZE_GLSL}${quality.hdr ? '' : GRADE_GLSL}${quality.ao && !plain ? SHADE_GLSL(quality) : ''}${mirrored ? '' : GROUND_GLSL({ ...quality, hdr: quality.hdr && !plain }, mark)}${plain ? '' : WATER_GLSL(quality)}
centroid in vec3 vNormal;
in vec3 vToEye;
in vec2 vUv;
centroid in mediump vec4 vColor;
centroid in mediump vec4 vSky;
${rich(quality, plain) ? 'in vec3 vRest; flat in vec3 vAlongU, vAlongV;' : 'in vec2 vAt;'}
flat in vec3 vTangent, vBitangent;
flat in vec4 vLook;
flat in vec4 vMore;
uniform sampler2D uArt;
out vec4 color;
const float PI = 3.14159265;
${mark ? MARK_FS : ''}
float pow5(float x) { float q = x * x; return q * q * x; }
vec3 unit(vec3 v) { return v * inversesqrt(max(dot(v, v), 1e-30)); } // normalize() makes a hole in the picture of a vector without length
/** GGX with height-correlated visibility. a: roughness squared. */
float shine(float a, float nl, float nv, float nh) {
  float a2 = a * a, k = 1. - a2, q = 1. - nh * nh * k;
  return a2 / (q * q * 2. * PI * (nl * sqrt(a2 + k * nv * nv) + nv * sqrt(a2 + k * nl * nl)));
}${contact(quality, cut) ? CONTACT : ''}${LAMPS_GLSL}${cut ? '' : DETAIL_GLSL + (rich(quality, plain) ? SCATTER : '')}

void main() {
  float dist = 1. / gl_FragCoord.w;
  vec4 detail = ${cut ? (quality.photo ? SHARP('vLook.x') : 'texture(uDetail, vec3(vUv, vLook.x))') : rich(quality, plain) ? 'scattered(vec2(dot(vRest, vAlongU), dot(vRest, vAlongV)), vLook.x, dist)' : 'opened(texture(uDetail, vec3(vAt, vLook.x)))'};
  vec3 own = unit(vNormal)${cut ? ' * (gl_FrontFacing ? 1. : -1.)' : ''}, v = unit(vToEye);
  // derivatives must be taken out here: inside a branch the compiler would run both sides
  vec3 bend = max(abs(dFdx(own)), abs(dFdy(own))), dx = dFdx(vToEye), dy = dFdy(vToEye);
  vec2 ux = dFdx(vUv), uy = dFdy(vUv), tilt = detail.yz${cut ? ' * 2. - 1.' : ''};
${cut ? `  float there = vLook.x == ${DETAIL.wire}. ? min(detail.a * 2.04 / max(abs(dot(own, v)), .2), 1.) : clamp((detail.a - .5) / max(fwidth(detail.a), 1e-3) + .5, 0., 1.); // the multisampling turns it into a soft edge, and wire into a veil that is thicker seen along it
  if (there < .05${mirrored ? ` || vLook.x == ${DETAIL.wire}.` : ''}) discard;
` : ''}  vec3 world = uEye.xyz - vToEye;
  vec3 n = own * sqrt(max(1. - dot(tilt, tilt), 0.)) + vTangent * tilt.x + vBitangent * tilt.y;

  vec3 albedo = vColor.rgb * mix(1., detail.r * (detail.r * (detail.r * .3053 + .6822) + .0125), vLook.y); // the tone is sRGB-coded
  albedo = mix(albedo, vec3(.18, .055, .024) * detail.r, vLook.x == ${DETAIL.sheet}. && vColor.g > .01 ? 1. - smoothstep(.45, .84, detail.r) : 0.); // where the paint is off there is rust, but holes stay black
${mark ? '  float there = marked(vMore.w > 1.5, detail, albedo);\n' : ''}  if (vMore.z > 0.) {
    vec4 art = textureGrad(uArt, vUv, ux, uy);
    albedo = art.rgb * (art.rgb * (art.rgb * .3053 + .6822) + .0125); // sRGB-coded too: an sRGB texture takes the browser three times as long to upload
    // its alpha is height, 6 mm from 0 to 1: tilt the normal by the climb to the next pixel each way
    vec3 across = cross(own, dy), along = cross(dx, own);
    float area = dot(dx, across);
    n = n * abs(area) + sign(area) * .006 * (across * (textureGrad(uArt, vUv + ux, ux, uy).a - art.a) + along * (textureGrad(uArt, vUv + uy, ux, uy).a - art.a));
  }
${cut ? '' : `  float grain = sqrt(sqrt(max(detail.w, 1e-4)));
  albedo += vMore.x * max(grain - .3, 0.) * vec3(.08, .072, .06); // grey dust on lacquer, where it is dull
`}  n = unit(n);

  float curve = max(bend.x, max(bend.y, bend.z)), flood = 0.; // small round things glitter less
  float rough = min(vLook.z${cut ? '' : ' * mix(1., grain, vLook.y)'} + curve, 1.), metal = vLook.w;
${mirrored ? '' : `  if (vMore.w > 0.) {
    groundLook(world, dist, vMore.w > 1.5, albedo, rough, n, own);${plain ? '' : `
    soak(world, dist, albedo, rough, n, flood);`}
  }
`}  float a = rough * rough, nl = dot(n, uSun.xyz), nv = max(dot(n, v), 1e-3), lv = dot(uSun.xyz, v);
  vec3 base = albedo * (1. - metal), f0 = mix(vec3(.04 - .02 * flood), albedo, metal);

  // Sky light. mirrored = f0 * (all - rim) + rim is the split-sum table of three.js as a formula, about .01 off at most on the surfaces here.
  float open = max(vColor.a, 0.)${quality.ao && !plain ? ' * shadeAt(gl_FragCoord.xy * uSize.zw, own, max(length(dx), length(dy)))' : contact(quality, cut) ? ' * (vSky.a < .5 ? under(world) : 1.)' : ''}, glossy = open;
  vec3 around = vSky.rgb;
  float x = 1. - rough, rim = (x * x * (.432 + .485 * x) + .041) * exp2((-4.092 * nv - 4.805) * nv), all = 1. - a * (.191 + (1.059 - .599 * nv) * nv);
  vec3 again = 1. + f0 * (1. / all - 1.); // light that bounces more than once inside a rough surface
  vec3 r = reflect(-v, n), mirror = envSpecular(mix(r, n, a * a), rough) * uFog.w;
${rich(quality, plain) ? `  // The ground next to a moving thing sends up warm sunlight, or little where shadow lies. The baked sky has one plain ground for all places.
  float ground = 1.;
  if (vSky.a > .5) {
    float up = world.y${HILLY ? ' - uSun.w' : ''};
    vec2 aside = own.xz * (up * .5 + .2), round = vec2(up + .5, up * .5); // four places in a square on the ground, wide enough to see past its own shadow
    float lit = 0.;
    for (int i = 0; i < 4; i++) { lit += shadowTap(sunPlace(vec3(world.x + aside.x + round.x, ${HILLY ? 'uSun.w' : '0.'}, world.z + aside.y + round.y), ${NEAR(quality)}), ${NEAR(quality)}, vec2(0)) * .25; round = vec2(-round.y, round.x); }
    lit = max(lit, clamp(up * .5 - 1., 0., 1.));
    vec3 plain = envDiffuse(vec3(0, -1, 0)) * uFog.w, there = (envDiffuse(vec3(0, 1, 0)) * uFog.w + uSunColor.rgb * (uSun.y / PI * lit)) * .13;
    around += (there - plain) * (.5 - .5 * own.y);
    ground = there.g / max(plain.g, 1e-3);
  }
  // Reflections: a corner closed to the sky hides them more the smoother it is; none come from under the surface itself; those of the ground below are as bright as it is.
  float behind = clamp(1. + 1.4 * dot(r, own), 0., 1.);
  glossy = clamp(pow(nv + open, exp2(-16. * a - 1.)) - 1. + open, 0., 1.) * behind * behind * mix(1., ground, clamp(-4. * r.y, 0., 1.));
` : ''}${plain ? '' : '  if (flood > 0.) mirror = mix(mirror, reflection(n, mirror), flood);\n'}  vec3 lit = around * base * ((1. - .04 * (all - rim) - rim) * open) + mirror * (f0 * (all - rim) + rim) * again * glossy;
${rich(quality, plain) ? '  float fuzz = vMore.y * pow5(1. - nv); // fibres that stand off the cloth catch the light at the edges\n  lit += around * (fuzz * open);\n' : ''}
  // Sun light, and its shadow.
  float sun = 0., nh = 0., glance = 0., free = 0.;
  if (nl > 0.${cut && rich(quality, plain) ? ' || metal == 0.' : ''}) ${quality.ao && !plain && !cut ? 'if ((free = inSun) < 0.) ' : ''}free = sunlight(world, ${cut && rich(quality, plain) ? 'nl > 0. ? own : -own' : 'own'});
  if (nl > 0.) {
    sun = nl * free;
    float h = inversesqrt(2. + 2. * lv + 1e-6);
    nh = min((nl + nv) * h, 1.); glance = pow5(1. - (1. + lv) * h)${cut ? ' * step(.1, metal)' : ''}; // no glare on leaves: each would catch it whole
    lit += uSunColor.rgb * sun * (base * ((.96 - .96 * glance) / PI) + (f0 + (1. - f0) * glance) * again * shine(a, nl, nv, nh));
  }${cut && rich(quality, plain) ? ` else if (metal == 0.) lit += uSunColor.rgb * base * vec3(.8, 1., .36) * (-nl * free / PI); // a leaf lets light through, yellower` : ''}${LAMP_LIT('world', 'shine(a, nLamp, nv, max(dot(n, middle), 0.))')}

  if (vMore.x > 0.) { // clear lacquer on top
    float gloss = max(rough * rough, min(.06 + curve, 1.)), f = vMore.x * (.04 + .96 * pow5(1. - nv));
    lit = lit * (1. - f) + envSpecular(r, gloss) * (uFog.w * f * glossy);
    if (sun > 0.) lit += uSunColor.rgb * sun * vMore.x * (.04 + .96 * glance) * shine(gloss * gloss, nl, nv, nh);
  }

  lit = haze(lit, -vToEye, dist);
  color = vec4(${quality.hdr ? 'min(lit, 500.)' : 'grade(lit)'}, ${cut || mark ? 'there' : '1.'});
}`;

/** Holes, for the two passes that need no colour. */
const HOLES = (photo) => `
uniform sampler2DArray uDetail;
in vec2 vUv; flat in float vLayer;${photo ? FINE_GLSL : ''}`;
const HOLES_FROM = `
layout(location = 2) in vec2 aUv;
out vec2 vUv; flat out float vLayer;`;
const PASS_ON = 'int s = int(aIds.x) * 3; vUv = aUv * uSurface[s + 2].y; vLayer = uSurface[s].x;', PUNCH = (photo) => `if (${photo ? SHARP('vLayer') : 'texture(uDetail, vec3(vUv, vLayer))'}.a < .5) discard;`;
/** Holes smaller than a texel of the shadow map let their share of the light through: as many texels of a 4 x 4 pattern that lies still in the world stay open. Wire is there up to .49 only. */
const SIEVE = `
  float there = ${SHARP('vLayer')}.a * (vLayer == ${DETAIL.wire}. ? 2.04 : 1.), size = 2048.;
  ivec2 k = ivec2(gl_FragCoord.xy - floor(uBox[uCascade].xy / TEXEL + .5)) & 3;
  if (there < mix(.5, (float(((k.x + k.y & 3) << 2) + k.x) + .5) / 16., clamp(max(length(dFdx(vUv)), length(dFdy(vUv))) * size - 1., 0., 1.))) discard;`;

/** Each returns [vertex, fragment]. cut: for surfaces with holes. plain: without cracks, puddles, occlusion and the finer points, for the first pictures, as the real ones take seconds to compile. mirrored: plainer still, for the picture in the puddles. mark: for the strips of marks.js. share: one of SHARES, for what is real in `photo`. Of `photo` the real ones are in photo/surface.js. */
export const surfaceShaders = (quality, { cut = false, mirrored = false, plain = mirrored, mark = false, share } = {}) => {
  const photo = quality.photo && !plain;
  return [SURFACE_VS(cut, rich(quality, plain), mark, mirrored, photo, share), photo ? surfaceFs(quality, cut ? 'cut' : mark ? 'mark' : share) : SURFACE_FS(quality, cut, plain, mark, mirrored)];
};
/** Bike and rider as light: clear in the middle, bright along their edges. */
export const ghostShaders = ({ hdr }) => [`${HEAD}${PLACE}
layout(location = 1) in vec3 aNormal;
out vec3 vNormal, vTo;
void main() {
  mat3x4 m = place();
  vec3 world = vec4(aPos, 1.) * m;
  vNormal = vec4(aNormal, 0.) * m; vTo = uEye.xyz - world;
  gl_Position = uViewProj * vec4(world, 1.);
}`, `${HEAD}${hdr ? '' : GRADE_GLSL}
uniform float uShare;
in vec3 vNormal, vTo;
out vec4 color;
void main() {
  float edge = 1. - abs(dot(normalize(vNormal), normalize(vTo)));
  vec3 c = vec3(.25, .9, 1.6) * (.4 + 1.6 * edge * edge);
  color = vec4(${hdr ? 'c' : 'grade(c)'}, uShare * (.3 + .6 * edge));
}`];
export const shadowShaders = (quality, { cut = false } = {}) => [`${HEAD}${SHADOW_GLSL(quality)}${PLACE}${cut ? HOLES_FROM : ''}
uniform int uCascade;
void main() { ${cut ? PASS_ON : ''} gl_Position = vec4(sunPlace(vec4(aPos, 1.) * place(), uCascade) * 2. - 1., 1.); }`, cut ? `${HEAD}${quality.photo ? `${SHADOW_GLSL(quality)}uniform int uCascade;` : ''}${HOLES(quality.photo)}
void main() { ${quality.photo ? SIEVE : PUNCH(false)} }` : `#version 300 es
void main() {}`];
export const earlyShaders = (quality, { cut = false } = {}) => [`${HEAD}${PLACE}${WIND(cut)}${cut ? HOLES_FROM : '\nlayout(location = 2) in vec2 aUv;'}
layout(location = 1) in vec3 aNormal;
out vec3 vNormal, vNow, vLast;
mat3x4 lastBone(uint i) { int at = int(i) * 3; return mat3x4(uLastBone[at], uLastBone[at + 1], uLastBone[at + 2]); }
void main() {
  mat3x4 now = place(), last = lastBone(aIds.y);
  if (aIds.w > 0u) last += (lastBone(aIds.z) - last) * (float(aIds.w) / 255.);
  vec3 to = vec4(aPos, 1.) * now, from = vec4(aPos, 1.) * last;
${cut ? `  ${PASS_ON}
  to = blown(to, s, uEye.w); from = blown(from, s, uEye.w - uRight.w);` : `  float slope;
  if (uSurface[aIds.x * 3u + 2u].w < 0.) { from = blown(from, aNormal, aUv, uEye.w - uRight.w, slope); to = blown(to, aNormal, aUv, uEye.w, slope); }`}
  vec4 here = uViewProj * vec4(to, 1.), there = uLastViewProj * vec4(from, 1.);
  vNormal = vec4(aNormal, 0.) * now; vNow = here.xyw; vLast = there.xyw;
  gl_Position = here;
}`, `${HEAD}${EARLY_GLSL}${cut ? HOLES(quality.photo) : ''}
in vec3 vNormal, vNow, vLast;
out vec4 early;
void main() { ${cut ? PUNCH(quality.photo) : ''}
  early = vec4(packNormal(vNormal), (vNow.xy / vNow.z - vLast.xy / max(vLast.z, 1e-3)) * .5);
}`];
