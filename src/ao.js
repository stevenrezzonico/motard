// Ambient occlusion: how much of the sky each point sees past its neighbours, and how much of the sun. Half the size of the picture, from the normals and depths of early.js. In `photo` photo/bounce.js does all this.
import { EARLY_GLSL } from './early.js';
import { BLOCKS, UNIT, screen, target } from './gl.js';
import { SHADOW_GLSL } from './shadows.js';

/**
 * float shadeAt(vec2 uv, vec3 normal, float wide): 0 in a closed corner, 1 in the open. The surfaces dim the light from the sky with it.
 * uShade is r: that shade, g: 1 / distance, which runs straight over a plane: where the smooth mean of both fits the point drawn, no edge is near;
 * else the point goes by those of its four neighbours that lie as far away as itself. b: the sunlight() there. After shadeAt() inSun is 0 or 1
 * where all of them agree on it and lie in one plane with the point, which is nearly everywhere, and -1 where the point has to look for itself:
 * also where a pixel covers so much ground that a thin shadow could lie between them. normal: the plain one; wide: metres from one pixel to the next.
 */
export const SHADE_GLSL = ({ soft }) => `${EARLY_GLSL}
uniform highp sampler2D uShade;
float inSun = -1.;
float shadeAt(vec2 uv, vec3 normal, float wide) {
  float here = gl_FragCoord.w; // 1 / distance too
  vec3 mean = textureLod(uShade, uv, 0.).rgb;
  if (abs(mean.g - here) < .02 * here) {
    if (abs(mean.b - .5) > .4996 && wide < ${soft > 9 ? '.2' : '(here > .11 ? .025 : .1)'} && abs(mean.g - here) < .003 * here && distance(textureLod(uEarly, uv, 0.).xy, packNormal(normal)) < .05) inSun = step(.5, mean.b);
    return mean.r;
  }
  ivec2 at = ivec2(uv * vec2(textureSize(uShade, 0)) - .5);
  vec2 a = texelFetch(uShade, at, 0).rg, b = texelFetchOffset(uShade, at, 0, ivec2(1, 0)).rg, c = texelFetchOffset(uShade, at, 0, ivec2(0, 1)).rg, d = texelFetchOffset(uShade, at, 0, ivec2(1, 1)).rg;
  vec4 off = vec4(a.g, b.g, c.g, d.g) / here - 1., near = 1. / (off * off + 1e-4);
  return dot(near, vec4(a.r, b.r, c.r, d.r)) / dot(near, vec4(1));
}`;

/**
 * Ground truth ambient occlusion (Jimenez and others, 2016): a cut through the point along a line of the picture, the highest thing within reach on both sides of it, and from these two horizons
 * the exact share of the sky in that cut. Each pixel of a 4 x 4 block looks along a line of its own; the blur puts them together.
 */
const LOOK = ({ ao }) => {
  const cuts = ao > 12 ? 2 : 1, steps = Math.round(ao / cuts / 2);
  return `${BLOCKS}${EARLY_GLSL}
out vec4 shade;
const float PI = 3.14159265;
float arc(float x) { float a = abs(x), r = (PI / 2. - .156583 * a) * sqrt(max(1. - a, 0.)); return x < 0. ? PI - r : r; } // acos, nearly
void main() {
  ivec2 here = ivec2(gl_FragCoord.xy), k = here & 3;
  float d = distanceOf(texelFetch(uDepth, here, 0).r);
  shade = vec4(1, 1. / d, 0, 1);
  if (d > 70.) return;
  vec2 size = vec2(textureSize(uDepth, 0));
  vec3 p = rayOf(vUv) * d, v = -normalize(p), n = unpackNormal(texelFetch(uEarly, here, 0).xy);
  if (dot(n, v) < 0.) n = -n; // the back of a leaf
  float metre = size.y * .5 / (length(uUp.xyz) * d), wide = min(1.2 * metre, size.y * .25), reach = wide / metre; // how far to look, in pixels and in metres: 1.2 m, less very close to the eye
  float seen = .1, open = .1; // a little open sky in both keeps cuts that hardly matter quiet
  for (int cut = 0; cut < ${cuts}; cut++) {
    float turn = (float(((k.x + k.y & 3) << 2) + k.x) / 16. + float(cut)) * PI / ${cuts}., start = (float(k.y - k.x & 3) + .5) / 4.;
    vec2 line = vec2(cos(turn), sin(turn));
    vec3 along = normalize(uRight.xyz) * line.x + normalize(uUp.xyz) * line.y, side = normalize(along - dot(along, v) * v), over = cross(side, v), across = n - dot(n, over) * over;
    float share = max(length(across), 1e-4), up = clamp(dot(across, v) / share, 0., 1.), tilt = dot(across, side) / share, lean = tilt < 0. ? -arc(up) : arc(up); // of the surface in this cut, from the way to the eye: cosine, sine, angle
    for (int way = -1; way < 2; way += 2) {
      float w = float(way), low = -tilt * w, top = low; // cosines again; low: the surface itself
      for (int i = 0; i < ${steps}; i++) {
        float t = (float(i) + start) / ${steps}.;
        vec2 at = floor(gl_FragCoord.xy + line * w * (1. + t * t * wide)) + .5, uv = at / size; // the middle of a pixel: between them there is no true depth
        vec3 to = rayOf(uv) * distanceOf(textureLod(uDepth, uv, 0.).r) - p;
        float far = dot(to, to), one = inversesqrt(far), above = (dot(to, n) - .008) * one; // what lies level with the surface hides nothing, wherever the rounding put it; nor does a painted line
        if (all(equal(uv, clamp(uv, 0., 1.)))) top = max(top, mix(low, dot(to, v) * one, clamp(1.3 - 1.3 * far / (reach * reach), 0., 1.) * clamp(above * 8., 0., 1.)));
      }
      float h = 2. * w * min(arc(top) + .03, lean * w + PI / 2.); // .03: more than arc() is off, so open ground is exactly 1
      seen += share * (up + h * tilt - cos(h - lean));
    }
    open += share * 4. * (up + lean * tilt); // the same with nothing in the way
  }
  shade.r = mix(seen / open, 1., smoothstep(40., 70., d));
}`;
};

/** The mean of the whole 4 x 4 block round a pixel, as four smooth reads of 2 x 2; a read that has anything in it far from the plane of the point is left out. And the sunlight. */
const SMOOTH = (quality) => `${BLOCKS}${EARLY_GLSL}${SHADOW_GLSL({ ...quality, sure: true })}
uniform highp sampler2D uWork;
out vec4 shade;
void main() {
  ivec2 here = ivec2(gl_FragCoord.xy);
  vec2 own = texelFetch(uWork, here, 0).rg, size = vec2(textureSize(uWork, 0)), sum = vec2(own.r, 1) * .01;
  float d = 1. / own.g;
  vec3 n = unpackNormal(texelFetch(uEarly, here, 0).xy);
  shade = vec4(own, d > uAhead.w * .99 ? 1. : dot(n, uSun.xyz) < -.2 ? 0. : sunlight(uEye.xyz + rayOf(vUv) * d, n), 1); // no need to look where the surface itself is in the way
  if (d > 70.) return;
  float level = dot(n, rayOf(vUv)) * d, thick = .12 + .02 * d;
  for (int i = 0; i < 4; i++) {
    vec2 uv = vec2(here + ivec2(i & 1, i >> 1) * 2 - 1) / size, s = textureLod(uWork, uv, 0.).rg;
    sum += vec2(s.r, 1) * max(1. - abs(dot(n, rayOf(uv)) / s.g - level) / thick, 0.);
  }
  shade.r = sum.x / sum.y;
}`;

export function createShade(gl, quality) {
  const raw = target(gl, [[UNIT.uWork, gl.RG16F]]), into = target(gl, [[UNIT.uShade, gl.RGBA16F]]), look = screen(gl, LOOK(quality)), smooth = screen(gl, SMOOTH(quality));
  return {
    resize(w, h) { raw.resize(w / 2, h / 2); into.resize(w / 2, h / 2); },
    draw() {
      raw.bind(); look.draw();
      gl.activeTexture(gl.TEXTURE0 + UNIT.uWork); gl.bindTexture(gl.TEXTURE_2D, raw.textures[0]);
      into.bind(); smooth.draw();
    },
  };
}
