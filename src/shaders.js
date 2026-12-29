// The surface shader draws every solid thing: the look of three.js' physical material for one sun and one sky, in far fewer steps.
// Whatever stays the same over a triangle is worked out per vertex and passed on flat, because most of the screen is plain asphalt.
import { BLOCKS } from './gl.js';
import { FOG } from './look.js';
import { ENV_GLSL } from './sky.js';

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow; precision mediump sampler2DArray;
${BLOCKS}`;

const PLACE = `
layout(location = 0) in vec3 aPos;
layout(location = 4) in uvec4 aIds; // surface, bone, second bone, its share in 255ths
mat3x4 bone(uint i) { int at = int(i) * 3; return mat3x4(uBone[at], uBone[at + 1], uBone[at + 2]); }
mat3x4 place() { // world = vec4(rest position, 1) * place()
  mat3x4 m = bone(aIds.y);
  if (aIds.w > 0u) m += (bone(aIds.z) - m) * (float(aIds.w) / 255.);
  return m;
}`;

export const SURFACE_VS = `${HEAD}${ENV_GLSL}${PLACE}
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 aColor;
out vec3 vNormal, vToEye, vShadow, vRest;
out vec2 vUv;
out mediump vec3 vColor, vSky;
flat out vec3 vAlongU, vAlongV, vTangent, vBitangent;
flat out vec4 vLook;
flat out vec3 vMore;
void main() {
  mat3x4 m = place();
  int s = int(aIds.x) * 3;
  vec4 detail = uSurface[s], light = uSurface[s + 1], extra = uSurface[s + 2];
  vec3 world = vec4(aPos, 1.) * m, size = abs(aNormal);
  gl_Position = uViewProj * vec4(world, 1.);
  gl_Position.z -= extra.z * 4e-6 * gl_Position.w; // 1 cm nearer at 25 m, 16 cm at 100 m: depth itself gets coarser like that
  vNormal = vec4(aNormal, 0.) * m;
  vToEye = uEye.xyz - world;
  vShadow = (uSunProj * vec4(world + vNormal * uSun.w, 1.)).xyz; // read one texel off the surface, so it does not shade itself

  // The detail lies on the surface along the main axis of its rest-space normal. One choice per triangle keeps the texture's derivatives whole.
  bool level = size.y >= max(size.x, size.z), side = !level && size.x > size.z;
  vec3 u = side ? vec3(0, 0, 1) : vec3(1, 0, 0), v = level ? vec3(0, 0, 1) : vec3(0, 1, 0);
  vRest = aPos;
  vAlongU = u * detail.y; vAlongV = v * detail.y;
  vTangent = vec4(u, 0.) * m * detail.z; vBitangent = vec4(v, 0.) * m * detail.z;

  vUv = aUv * vec2(extra.y, 1.);
  vColor = mix(pow((aColor.rgb + .055) / 1.055, vec3(2.4)), aColor.rgb / 12.92, lessThan(aColor.rgb, vec3(.04045)));
  float sky = uFog.w * light.w;
  vSky = envDiffuse(vNormal) * sky;
  vLook = vec4(detail.xw, light.xy); // layer, tone, roughness, metal
  vMore = vec3(light.z, sky, extra.x); // lacquer, sky light, art
}`;

export const SURFACE_FS = `${HEAD}${ENV_GLSL}
in vec3 vNormal, vToEye, vShadow, vRest;
in vec2 vUv;
in mediump vec3 vColor, vSky;
flat in vec3 vAlongU, vAlongV, vTangent, vBitangent;
flat in vec4 vLook;
flat in vec3 vMore;
uniform sampler2DArray uDetail;
uniform sampler2D uArt;
uniform sampler2DShadow uShadow;
out vec4 color;
const float PI = 3.14159265;

float tap(vec2 texels) { return textureLod(uShadow, vShadow + vec3(texels / 2048., 0.), 0.); }
float pow5(float x) { float q = x * x; return q * q * x; }
/** GGX with height-correlated visibility. a: roughness squared. */
float shine(float a, float nl, float nv, float nh) {
  float a2 = a * a, k = 1. - a2, q = 1. - nh * nh * k;
  return a2 / (q * q * 2. * PI * (nl * sqrt(a2 + k * nv * nv) + nv * sqrt(a2 + k * nl * nl)));
}

void main() {
  vec4 detail = texture(uDetail, vec3(dot(vRest, vAlongU), dot(vRest, vAlongV), vLook.x));
  vec3 own = normalize(vNormal), v = normalize(vToEye);
  // derivatives must be taken out here: inside a branch the compiler would run both sides
  vec3 bend = max(abs(dFdx(own)), abs(dFdy(own))), dx = dFdx(vToEye), dy = dFdy(vToEye);
  vec2 ux = dFdx(vUv), uy = dFdy(vUv), tilt = detail.yz * 2. - 1.;
  vec3 n = own * sqrt(max(1. - dot(tilt, tilt), 0.)) + vTangent * tilt.x + vBitangent * tilt.y;

  vec3 albedo = vColor * mix(1., detail.r * (detail.r * (detail.r * .3053 + .6822) + .0125), vLook.y); // the tone is sRGB-coded
  if (vMore.z > 0.) {
    vec4 art = textureGrad(uArt, vUv, ux, uy);
    albedo = art.rgb * (art.rgb * (art.rgb * .3053 + .6822) + .0125); // sRGB-coded too: an sRGB texture takes the browser three times as long to upload
    // its alpha is height, 6 mm from 0 to 1: tilt the normal by the climb to the next pixel each way
    vec3 across = cross(own, dy), along = cross(dx, own);
    float area = dot(dx, across);
    n = own * abs(area) + sign(area) * .006 * (across * (textureGrad(uArt, vUv + ux, ux, uy).a - art.a) + along * (textureGrad(uArt, vUv + uy, ux, uy).a - art.a));
  }
  n = normalize(n);

  float curve = max(bend.x, max(bend.y, bend.z)); // small round things glitter less
  float rough = min(vLook.z * mix(1., detail.a, vLook.y) + curve, 1.), metal = vLook.w, a = rough * rough;
  float nl = dot(n, uSun.xyz), nv = max(dot(n, v), 1e-3), lv = dot(uSun.xyz, v);
  vec3 base = albedo * (1. - metal), f0 = mix(vec3(.04), albedo, metal);

  // Sky light. mirrored = f0 * (all - rim) + rim is the split-sum table of three.js as a formula, about .01 off at most on the surfaces here.
  float x = 1. - rough, rim = (x * x * (.432 + .485 * x) + .041) * exp2((-4.092 * nv - 4.805) * nv), all = 1. - a * (.191 + (1.059 - .599 * nv) * nv);
  vec3 again = 1. + f0 * (1. / all - 1.); // light that bounces more than once inside a rough surface
  vec3 r = reflect(-v, n), mirror = envSpecular(mix(r, n, a * a), rough) * vMore.y;
  vec3 lit = vSky * base * (1. - .04 * (all - rim) - rim) + mirror * (f0 * (all - rim) + rim) * again;

  // Sun light, and its shadow: four filtered taps on a turned square.
  float sun = 0., nh = 0., glance = 0.;
  if (nl > 0.) {
    vec2 from = abs(vShadow.xy - .5);
    float open = smoothstep(.47, .5, max(from.x, from.y));
    if (open < 1.) open = mix((tap(vec2(.46, 1.38)) + tap(vec2(1.38, -.46)) + tap(vec2(-.46, -1.38)) + tap(vec2(-1.38, .46))) * .25, 1., open);
    sun = nl * open;
    float h = inversesqrt(2. + 2. * lv + 1e-6);
    nh = min((nl + nv) * h, 1.); glance = pow5(1. - (1. + lv) * h);
    lit += uSunColor.rgb * sun * (base * ((.96 - .96 * glance) / PI) + (f0 + (1. - f0) * glance) * again * shine(a, nl, nv, nh));
  }

  if (vMore.x > 0.) { // clear lacquer on top
    float gloss = min(.06 + curve, 1.), f = vMore.x * (.04 + .96 * pow5(1. - nv));
    lit = lit * (1. - f) + envSpecular(r, gloss) * vMore.y * f;
    if (sun > 0.) lit += uSunColor.rgb * sun * vMore.x * (.04 + .96 * glance) * shine(gloss * gloss, nl, nv, nh);
  }

  // ACES film curve as three.js has it, sRGB, and only then the fog, which is the sky's own colour at the horizon
  lit = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * (lit * (uSunColor.w / .6));
  lit = (lit * (lit + .0245786) - .000090537) / (lit * (.983729 * lit + .432951) + .238081);
  lit = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * lit;
  lit = pow(clamp(lit, 0., 1.), vec3(1. / 2.4)) * 1.055 - .055;
  float far = uEye.w / gl_FragCoord.w;
  color = vec4(mix(vec3(${[FOG >> 16, (FOG >> 8) & 255, FOG & 255].map((v) => (v / 255).toFixed(4)).join()}), lit, exp(-far * far)), 1.);
}`;

export const SHADOW_VS = `${HEAD}${PLACE}
void main() { gl_Position = vec4((uSunProj * vec4(vec4(aPos, 1.) * place(), 1.)).xyz * 2. - 1., 1.); }`;
export const SHADOW_FS = `#version 300 es
void main() {}`;
