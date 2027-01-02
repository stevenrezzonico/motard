// All light but the sun's: how much of it small things near a point take away, and what they send on instead; the rest comes from around.js. In `photo` this is there in place of ao.js.
import { EARLY_GLSL } from '../early.js';
import { BLOCKS, UNIT, screen, target } from '../gl.js';
import { ENV_GLSL } from '../sky.js';
import { AROUND_GLSL, createAround } from './around.js';
import { PHOTO_BLOCK } from './block.js';

/**
 * float shadeAt(): 0 in a closed corner, 1 in the open: what near things leave of the sky. Call it first: the others go by what it finds.
 * vec3 bounced(): all light from round about that falls on the point, irradiance / pi as envDiffuse() gives it, with what shadeAt() says already taken off.
 * float roofed(vec3 sky): how much of a mirrored sky to believe there, 1 in the open, less under a roof or between walls; sky: what the light from round about would be if nothing stood anywhere.
 * uShade is r: that shade, g: 1 / distance. uBounce is rgb: the light. What is left of both is free.
 */
export const BOUNCE_GLSL = `${EARLY_GLSL}
uniform highp sampler2D uShade, uBounce;
vec4 known, glow; // of uShade and uBounce
float shadeAt() {
  float here = gl_FragCoord.w; // 1 / distance too
  ivec2 at = ivec2(gl_FragCoord.xy), best = at;
  known = texelFetch(uShade, at, 0);
  float off = abs(known.g - here);
  if (off >= .02 * here) for (int i = 0; i < 4; i++) { // at an edge the pixel may show the other side: go by the neighbour that lies as far away as the point
    ivec2 there = at + (i < 2 ? ivec2(i * 2 - 1, 0) : ivec2(0, i * 2 - 5));
    vec4 other = texelFetch(uShade, there, 0);
    if (abs(other.g - here) < off) { off = abs(other.g - here); best = there; known = other; }
  }
  glow = texelFetch(uBounce, best, 0);
  return known.r;
}
vec3 bounced() { return glow.rgb; }
const vec3 TONE = vec3(.3, .6, .1);
float roofed(vec3 sky) { return min(1.5 * dot(glow.rgb, TONE) / max(dot(sky, TONE) * known.r, 1e-3), 1.); } // 1.5: dark ground alone does not count
`;

const FAR = 70; // metres to where none of it can be seen any more

/**
 * Ground truth ambient occlusion (Jimenez and others, 2016) with a mask of 32 directions in each cut (Therrien and others, 2023): a cut through the point along a line of the picture, what things within reach stand in
 * it, each only so thick that light passes behind it, and how bright the picture before this one shows them. Each pixel of a 4 x 4 block looks along a line of its own; the blur puts them together.
 */
const LOOK = ({ ao }) => `${BLOCKS}${PHOTO_BLOCK}${EARLY_GLSL}
uniform highp sampler2D uBefore;
uniform float uJump; // 1: the picture before shows another place
layout(location = 0) out vec4 shade; // what is left of the sky and how much this cut counts, both times that; 1 / distance
layout(location = 1) out vec3 light; // times that too
const float PI = 3.14159265, REACH = .9;
float arc(float x) { float a = abs(x), r = (PI / 2. - .156583 * a) * sqrt(max(1. - a, 0.)); return x < 0. ? PI - r : r; } // acos, nearly
int count(uint v) { v -= v >> 1 & 0x55555555u; v = (v & 0x33333333u) + (v >> 2 & 0x33333333u); return int((v + (v >> 4) & 0x0f0f0f0fu) * 0x01010101u >> 24); }
void main() {
  ivec2 here = ivec2(gl_FragCoord.xy), k = here & 3;
  float d = distanceOf(texelFetch(uDepth, here, 0).r);
  shade = vec4(1, 1, 1. / d, 1); light = vec3(0);
  if (d > ${FAR}.) return;
  vec2 size = vec2(textureSize(uDepth, 0));
  vec3 p = rayOf(vUv) * d, v = -normalize(p), n = unpackNormal(texelFetch(uEarly, here, 0).xy);
  if (dot(n, v) < 0.) n = -n; // the back of a leaf
  float metre = size.y * .5 / (length(uUp.xyz) * d), wide = min(REACH * metre, size.y * .3), reach = wide / metre;
  float turn = (float(((k.x + k.y & 3) << 2) + k.x) + fract(uTurn.x * .618034)) * PI / 16., start = (float(k.y - k.x & 3) + fract(uTurn.x * .754878)) / 4.;
  vec2 line = vec2(cos(turn), sin(turn));
  vec3 along = normalize(uRight.xyz) * line.x + normalize(uUp.xyz) * line.y, side = normalize(along - dot(along, v) * v), over = cross(side, v), across = n - dot(n, over) * over;
  float share = max(length(across), 1e-4), up = clamp(dot(across, v) / share, 0., 1.), tilt = dot(across, side) / share, lean = tilt < 0. ? -arc(up) : arc(up); // of the surface in this cut, from the way to the eye: cosine, sine, angle
  float all = up + lean * tilt, low = -.25 * (2. * up + (2. * lean - PI) * tilt); // the light of the whole cut, and of its part up to the eye, < 0
  uint seen = 0u;
  for (int i = 0; i < ${Math.round(ao / 2) * 2}; i++) {
    float way = (i & 1) == 0 ? 1. : -1., t = (float(i >> 1) + start) / ${Math.round(ao / 2)}.;
    vec2 at = floor(gl_FragCoord.xy + line * way * (1. + t * t * wide)) + .5, uv = at / size; // the middle of a pixel: between them there is no true depth
    vec3 to = rayOf(uv) * distanceOf(textureLod(uDepth, uv, 0.).r) - p;
    float far = length(to), fade = clamp(1.6 - 1.6 * far / reach, 0., 1.);
    vec4 early = textureLod(uEarly, uv, 0.);
    vec3 before = min(textureLod(uBefore, uv - early.zw, 0.).rgb, 3.), back = to - v * ((.06 + .3 * far) * fade);
    if (dot(to, n) < .006 + .0006 * d || fade == 0. || any(notEqual(uv, clamp(uv, 0., 1.)))) continue; // what lies level with the surface hides nothing, wherever the rounding put it
    // from the angles of its front and its back to the share of the light that comes from below them
    vec2 angle = clamp(way * vec2(arc(clamp(dot(to, v) / far, -1., 1.)), arc(clamp(dot(back, v) / length(back), -1., 1.))), lean - PI / 2., lean + PI / 2.);
    vec2 part = (sign(angle) * .25 * (up - cos(2. * angle - lean) + 2. * angle * tilt) - low) / all;
    ivec2 from = ivec2(clamp(vec2(min(part.x, part.y), max(part.x, part.y)) * 32. + .5, 0., 32.));
    if (from.y <= from.x) continue;
    uint mask = (from.y - from.x > 31 ? ~0u : (1u << from.y - from.x) - 1u << from.x) & ~seen;
    seen |= mask;
    light += before * (float(count(mask)) * step(dot(unpackNormal(early.xy), to), 0.));
  }
  float weight = share * all, near = 1. - smoothstep(${(FAR * 0.6).toFixed(1)}, ${FAR}., d);
  shade.xy = vec2(1. - float(count(seen)) / 32. * near, 1) * weight;
  light *= weight * near * (1. - uJump) / 32.;
}`;

/** The mean of the whole 4 x 4 block round a pixel, as four smooth reads of 2 x 2; a read that has anything in it far from the plane of the point is left out. Then the same over time and the light from further off. */
const JOIN = `${BLOCKS}${EARLY_GLSL}${ENV_GLSL}${AROUND_GLSL}
uniform highp sampler2D uWork, uSpare, uShade, uBounce; // the last two: what this pass made of the picture before
uniform float uJump, uThere; // uThere: how much of uAround to show
layout(location = 0) out vec4 shade;
layout(location = 1) out vec4 glow;
void main() {
  ivec2 here = ivec2(gl_FragCoord.xy);
  vec4 own = texelFetch(uWork, here, 0), early = texelFetch(uEarly, here, 0);
  float d = 1. / own.b;
  shade = vec4(1, own.b, 0, 0); glow = vec4(0);
  if (d > uAhead.w * .99) return;
  vec2 size = vec2(textureSize(uWork, 0));
  vec3 n = unpackNormal(early.xy), ray = rayOf(vUv), world = uEye.xyz + ray * d, light = mix(envDiffuse(n) * uFog.w, aroundAt(world, n, 1.), uThere);
  vec4 sum = vec4(texelFetch(uSpare, here, 0).rgb, own.r) * .01, least = vec4(1e3), most = vec4(0);
  float total = own.g * .01;
  if (d < ${FAR}.) {
    float level = dot(n, ray) * d, thick = .03 + .015 * d;
    for (int i = 0; i < 4; i++) {
      vec2 uv = vec2(here + ivec2(i & 1, i >> 1) * 2 - 1) / size;
      vec3 s = textureLod(uWork, uv, 0.).rgb;
      vec4 some = vec4(textureLod(uSpare, uv, 0.).rgb, s.r);
      float k = max(1. - abs(dot(n, rayOf(uv)) / s.b - level) / thick, 0.);
      sum += some * k; total += s.g * k;
      if (k > 0.) { some /= max(s.g, 1e-3); least = min(least, some); most = max(most, some); }
    }
  }
  sum /= max(total, 1e-4); // light sent on, and what is left of the rest
  vec2 was = vUv - early.zw;
  vec4 old = textureLod(uShade, was, 0.);
  float still = old.g * dot(vec4(world, 1), vec4(uLastViewProj[0].w, uLastViewProj[1].w, uLastViewProj[2].w, uLastViewProj[3].w)), along = old.g * d; // the same place then: as it stands still, or as it goes with the camera
  if (most.a > 0. && uJump == 0. && min(abs(still - 1.), abs(along - 1.)) < .03 && all(equal(was, clamp(was, 0., 1.)))) {
    vec4 last = vec4(textureLod(uBounce, was, 0.).rgb - light * old.r, old.r), loose = (most - least) * .5 + .005; // little on open ground, or the shade of a tyre would stay there behind the bike
    sum = mix(clamp(last, least - loose, most + loose), sum, .1);
  }
  shade.r = sum.a;
  glow.rgb = light * sum.a + sum.rgb;
}`;

/** Draws uShade and uBounce, before the picture: uEarly and uDepth are of this picture, uBefore is the one before in linear light. world: see createAround(). */
export function createBounce(gl, quality) {
  const raw = target(gl, [[UNIT.uWork, gl.RGBA16F], [UNIT.uSpare, gl.R11F_G11F_B10F]]), pair = [0, 1].map(() => target(gl, [[UNIT.uShade, gl.RGBA16F], [UNIT.uBounce, gl.RGBA16F]])), around = createAround(gl, quality);
  const look = screen(gl, LOOK(quality), { late: true }), join = screen(gl, `precision highp sampler3D;${JOIN}`, { late: true });
  const show = (texture, unit) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, texture); };
  const showLast = () => { show(pair[now].textures[0], UNIT.uShade); show(pair[now].textures[1], UNIT.uBounce); };
  let now = 0, there = 0;
  return {
    resize(w, h) { raw.resize(w, h); for (const t of pair) t.resize(w, h); },
    draw(jump, world) {
      there = around.draw(world, jump) ? Math.min(1, there + (jump ? 1 : 0.02)) : 0; // where the picture jumps it need not come softly
      raw.bind(); look.use(); gl.uniform1f(look.at.uJump, +jump); look.draw();
      show(raw.textures[0], UNIT.uWork); show(raw.textures[1], UNIT.uSpare); showLast();
      now ^= 1;
      pair[now].bind(); join.use(); gl.uniform1f(join.at.uJump, +jump); gl.uniform1f(join.at.uThere, there); join.draw();
      showLast();
    },
  };
}
