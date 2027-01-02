// Motion blur: every pixel is smeared along the way it moved while the shutter was open. What stands still in the picture, like the bike the camera follows, stays sharp.
// At town speed the shutter is quick, so that the ground keeps its grain, and where the camera only turns next to nothing is smeared: a rider's eyes follow what they look at.
import { bones, BONE } from './bones.js';
import { EARLY_GLSL } from './early.js';
import { HUB_FRONT, HUB_REAR } from './fit.js';
import { SCENE_GLSL } from './fog.js';
import { BLOCKS, UNIT, screen, target } from './gl.js';

export const OPEN = 1 / 120; // seconds the shutter is open at full speed, however long the picture stands: half of it at 60 a second, a quarter at 30
const TOWN = 7, FULL = 28; // m/s of the camera: up to the one nothing but the wheels is smeared, from the other on everything is in full
const TILES = 80; // across the picture; the longest smear is two of them, one to each side
const WHEELS = [[BONE.rear, HUB_REAR], [BONE.front, HUB_FRONT]];

/**
 * vec3 lit(vec2 uv): the picture after fog and motion blur, whichever of them the profile has. vec3 litBeside(vec2 uv): a pixel or two from the place of the last lit(), with the fog and the smear of that place, which are smooth.
 * In `photo` lit() also leaves `nearest`: the depth of the nearest thing at its place or one pixel beside it.
 */
export const LIT_GLSL = (quality) => `${SCENE_GLSL(quality)}
${quality.blur ? 'uniform highp sampler2D uBlurred;\nvec4 smeared = vec4(0);' : ''}
vec3 litBeside(vec2 uv) { return ${quality.blur ? 'sceneBeside(uv) * (1. - smeared.a) + smeared.rgb' : 'sceneBeside(uv)'}; }
${quality.photo ? OUTLINE_GLSL(quality) : `vec3 lit(vec2 uv) { scene(uv); ${quality.blur ? 'smeared = textureLod(uBlurred, uv, 0.); ' : ''}return litBeside(uv); }`}`;

// Along an outline the smear, half the size, would make steps of two pixels. There only that part of it counts that belongs to the nearer side: what stands still, like the bike, keeps its smooth edge.
const OUTLINE_GLSL = ({ blur }) => `uniform highp sampler2D uDepth;
float nearest;
vec3 lit(vec2 uv) {
  scene(uv);
  ivec2 at = ivec2(uv * uSize.xy), last = textureSize(uDepth, 0) - 1;
  float far = nearest = texelFetch(uDepth, at, 0).r;
  for (int i = 0; i < 4; i++) { float d = texelFetch(uDepth, clamp(at + (i < 2 ? ivec2(i * 2 - 1, 0) : ivec2(0, i * 2 - 5)), ivec2(0), last), 0).r; nearest = min(nearest, d); far = max(far, d); }
${blur ? `  smeared = textureLod(uBlurred, uv, 0.);
  float z = distanceOf(nearest);
  if (smeared.a > .01 && distanceOf(far) > z * 1.08) {
    vec2 p = uv * vec2(textureSize(uBlurred, 0)) - .5, part = fract(p);
    vec4 sum = vec4(0);
    float all = 0.;
    for (int i = 0; i < 4; i++) {
      ivec2 c = ivec2(i & 1, i >> 1), from = clamp(ivec2(floor(p)) + c, ivec2(0), textureSize(uBlurred, 0) - 1);
      vec2 k = mix(1. - part, part, vec2(c));
      float w = k.x * k.y * (1e-3 + max(1. - 12. * abs(distanceOf(texelFetch(uDepth, min(from * 2, last), 0).r) / z - 1.), 0.));
      sum += texelFetch(uBlurred, from, 0) * w; all += w;
    }
    sum /= all;
    smeared = mix(sum, smeared, smoothstep(.1, .4, sum.a)); // a wheel that turns is soft at its own edge too
  }
` : ''}  return litBeside(uv);
}`;

/**
 * From one picture to the next a wheel makes up to half a turn, and the straight way from there to here cuts right across it.
 * Moves both wheels in `last`, the bones of the picture before, to where they would have come from without turning off their present way.
 */
export function straighten(last) {
  for (const [bone, hub] of WHEELS) {
    const o = bone * 12;
    let c = 0, s = 0;
    for (let i = o; i < o + 12; i += 4) { c += bones[i + 1] * last[i + 1]; s += bones[i + 2] * last[i + 1]; }
    const angle = Math.atan2(-s, c);
    for (let i = o; i < o + 12; i += 4) {
      const y = bones[i + 1] - angle * bones[i + 2], z = bones[i + 2] + angle * bones[i + 1];
      last[i + 3] += (last[i + 1] - y) * hub.y + (last[i + 2] - z) * hub.z;
      last[i + 1] = y; last[i + 2] = z;
    }
  }
  return last;
}

const [REAR, FRONT] = WHEELS.map(([bone]) => bone * 3); // where their rows begin
const hub = (name, block) => `vec3 ${name}(int i) { vec4 at = vec4(0, ${HUB_REAR.y}, i == ${REAR} ? ${HUB_REAR.z} : ${HUB_FRONT.z}, 1); return vec3(dot(${block}[i], at), dot(${block}[i + 1], at), dot(${block}[i + 2], at)); }`;
const WAYS_GLSL = `${BLOCKS}${EARLY_GLSL}
uniform float uOpen; // the share of the full smear at this speed
vec2 turn; // how far the turning of the camera alone moved this place of the picture
void turning(vec3 ray) { vec4 last = uLastViewProj * vec4(ray, 0.); turn = vUv - .5 - last.xy / last.w * .5; }
/** The share of a motion between two pictures, in pixels, that shows as a smear. */
float shown(vec2 pixels) { return uRight.w > 0. ? min(${OPEN} / uRight.w, uSize.x * ${2 / TILES} / max(length(pixels), 1e-3)) : 0.; }
vec2 smear(vec2 moved) {
  vec2 way = (moved - turn * .85 * clamp(dot(moved, turn) / max(dot(turn, turn), 1e-12), 0., 1.)) * uOpen * uSize.xy;
  return way * shown(way);
}
/** The middle of a wheel, and where it was in the picture before. */
${hub('hub', 'uBone')}
${hub('lastHub', 'uLastBone')}`;

// For every tile the fastest thing around that may smear over what is behind it: xy its smear, z how far away. w: the wheel there, by its first row in uBone, or 0.
const TILE_FS = `${WAYS_GLSL}
out vec4 most;
void main() {
  turning(rayOf(vUv));
  vec3 rear = hub(${REAR}), front = hub(${FRONT});
  float near = 6e4, best = 1.; // the most a half float holds
  most = vec4(0, 0, near, 0);
  for (int i = ${REAR}; i <= ${FRONT}; i += ${FRONT - REAR}) {
    vec4 at = uViewProj * vec4(i == ${REAR} ? rear : front, 1.);
    float radius = .17 / at.w / length(uUp.xyz) * uSize.y + uSize.x * ${0.75 / TILES};
    if (at.w > .1 && at.w < near && length((at.xy / at.w * .5 + .5 - vUv) * uSize.xy) < radius) { near = at.w; most.w = float(i); }
  }
  ivec2 size = textureSize(uEarly, 0);
  for (int i = 0; i < 40; i++) { // spread so that no two share a row or a column, and one falls on each column of uEarly up to some 1100 of them: beyond, a thin mast may be missed
    vec2 uv = vUv + (fract(float(i) * vec2(.618034, .025)) - .5) * uSize.x * ${3 / TILES} * uSize.zw;
    ivec2 at = clamp(ivec2(uv * vec2(size)), ivec2(0), size - 1);
    vec4 early = texelFetch(uEarly, at, 0);
    vec2 way = smear(early.zw);
    float fast = dot(way, way);
    if (fast > best && dot(early.xy, early.xy) > 1e-4) { // level ground lies behind everything
      float z = distanceOf(texelFetch(uDepth, at, 0).r);
      vec3 p = uEye.xyz + rayOf(uv) * z, a = p - rear, b = p - front;
      if (z < uAhead.w * .99 && min(dot(a, a), dot(b, b)) > .12) { best = fast; most.xyz = vec3(way, z); } // a wheel stays inside its own outline
    }
  }
}`;

const SMEAR_FS = (quality) => `${WAYS_GLSL}${SCENE_GLSL(quality)}
uniform highp sampler2D uWork;
out vec4 color; // a: how much of the sharp picture it covers; rgb is multiplied by it
/** Adds up what is seen from here along a path, t * (xy + t * zw) pixels for t from -.5 to .5. back: what lies no nearer than z; front: what does, as far as it moves and so gets here. */
void gather(vec4 path, float z, int count, out vec4 front, out vec4 back) {
  vec2 size = vec2(textureSize(uEarly, 0));
  float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  front = back = vec4(0);
  for (int i = 0; i < ${quality.blur * 3}; i++) {
    if (i == count) break;
    float t = (float(i) + dither) / float(count) - .5;
    vec2 o = t * (path.xy + t * path.zw), uv = vUv + o * uSize.zw;
    ivec2 at = ivec2(clamp(uv * size, vec2(0), size - 1.));
    vec4 c = vec4(scene(uv), 1.);
    if (distanceOf(texelFetch(uDepth, at, 0).r) > z * .99) back += c;
    else front += c * clamp(abs(dot(smear(texelFetch(uEarly, at, 0).zw), o)) / max(dot(o, o), .25) - 1., 0., 1.);
  }
}
/** The path on which the wheel i carries the point p round its axis. moved: its motion since the last picture. */
vec4 arc(int i, vec3 p, vec3 axis, out vec2 moved) {
  vec3 middle = hub(i), d = p - middle;
  d -= axis * dot(d, axis);
  float angle = -dot(vec3(uLastBone[i].y, uLastBone[i + 1].y, uLastBone[i + 2].y), vec3(uBone[i].z, uBone[i + 1].z, uBone[i + 2].z)); // see straighten()
  vec4 at = uViewProj * vec4(p, 1.), now = uViewProj * vec4(middle, 1.), last = uLastViewProj * vec4(lastHub(i), 1.);
  vec4 go = uViewProj * vec4(cross(axis, d) * angle, 0.), bend = uViewProj * vec4(d * angle * angle * -.5, 0.);
  vec2 place = at.xy / at.w;
  moved = (now.xy / now.w - last.xy / last.w + (go.xy - place * go.w) / at.w) * .5;
  float share = shown(moved * uSize.xy);
  return vec4(moved, (bend.xy - place * bend.w) / at.w * .5 * share) * share * uSize.xyxy;
}
void main() {
  ivec2 here = ivec2(gl_FragCoord.xy)${quality.photo ? ' * 2' : ''};
  vec4 most = texelFetch(uWork, ivec2(vUv * vec2(textureSize(uWork, 0))), 0), front, back;
  vec3 ray = rayOf(vUv);
  float depth = texelFetch(uDepth, here, 0).r, z = distanceOf(depth);
  turning(ray);
  vec4 early = texelFetch(uEarly, here, 0);
  vec2 moved = depth < 1. ? early.zw : turn, turned; // the sky is so far away that nothing else moves it
  vec4 way = vec4(smear(moved), 0, 0), over = most.z < z * .97 ? vec4(most.xy, 0, 0) : vec4(0);
  int wheel = int(most.w), count = wheel > 0 ? ${quality.blur * 3} : ${quality.blur}; // spokes are thin
  if (wheel > 0) {
    vec3 middle = hub(wheel), axis = vec3(uBone[wheel].x, uBone[wheel + 1].x, uBone[wheel + 2].x), p = uEye.xyz + ray * z, d = p - middle;
    if (dot(d, d) < .12 && dot(early.xy, early.xy) > 1e-4) { // on the wheel, or on something beside it that does not turn along. The level ground under it moves like the tread, but stays sharp
      vec4 path = arc(wheel, p, axis, turned);
      if (distance(turned, moved) < .2 * length(turned) + 2e-4) way = path;
    }
    // Between the spokes: they pass at the distance of the nearest thing around this place.
    float near = z * .99, scale = uSize.y * .5 / length(uUp.xyz) / z;
    for (int i = 0; i < 8; i++) near = min(near, distanceOf(textureLod(uDepth, vUv + vec2(cos(float(i) * .785), sin(float(i) * .785)) * (i % 2 == 0 ? .03 : .012) * scale * uSize.zw, 0.).r));
    p = uEye.xyz + ray * near; d = p - middle; d -= axis * dot(d, axis);
    if (near < z * .99 && dot(d, d) < .045) {
      vec4 path = arc(wheel, p, axis, turned);
      if (z > near + .4) way = path; else over = path; // the ground far behind turns along: its own streaks would leave sharp bits of spokes
    }
  }
  color = vec4(0);
  float share = smoothstep(1., 4., length(way.xy));
  bool passes = length(over.xy) > 1. && distance(over.xy, way.xy) > .25 * length(over.xy); // else both are smeared alike, and once is enough
  if (share > 0.) {
    gather(way, z, count, front, back);
    if (!passes) back += front; // or it would count twice
    color = back * share / max(back.a, 1.);
  }
  if (passes) {
    gather(over, z, count, front, back);
    front /= float(count);
    color += back / max(back.a, 1.) * (1. - color.a) * smoothstep(0., .3, front.a); // covers the sharp outline of what passes
    color = color * (1. - front.a) + front;
  }
  color *= .98; // the sharp picture always shows a little: that is how sparks.js gets through
}`;

/** Draws uBlurred, half the size of the picture: what moves, smeared, over the sharp scene(). */
export function createBlur(gl, quality) {
  const tiles = target(gl, [[UNIT.uWork, gl.RGBA16F]]), into = target(gl, [[UNIT.uBlurred, gl.RGBA16F]]);
  const find = screen(gl, TILE_FS), smear = screen(gl, SMEAR_FS(quality));
  return {
    resize(w, h) {
      into.resize(w / 2, h / 2); tiles.resize(TILES, Math.min(TILES * h / w, 1024)); // a page without a width yet
    },
    /** speed: of the camera, m/s. */
    draw(speed) {
      const t = Math.max(0, Math.min(1, (speed - TOWN) / (FULL - TOWN))), open = t * t * (3 - 2 * t);
      tiles.bind(); find.use(); gl.uniform1f(find.at.uOpen, open); find.draw();
      gl.activeTexture(gl.TEXTURE0 + UNIT.uWork); gl.bindTexture(gl.TEXTURE_2D, tiles.textures[0]);
      into.bind(); smear.use(); gl.uniform1f(smear.at.uOpen, open); smear.draw();
    },
  };
}
