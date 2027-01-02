// The early pass, half the size of the picture, in `photo` all of it: for every pixel the surface's normal and how it moved since the last picture, and the depth. The passes after it work from these.
import { UNIT, target } from './gl.js';

/**
 * vec4 early = texture(uEarly, uv): xy the packed normal, zw the way the point moved over the picture since the last one, in widths and heights (0..1).
 * packNormal() takes a vector of any length. One of none, as in a folded joint of the rider, counts as up: 0 / 0 would grow into a white ball by way of the occlusion and the glow.
 * float depth = texture(uDepth, uv).r: for distanceOf(). 1 is the sky, whose early says nothing: it moves with the camera only.
 */
export const EARLY_GLSL = `
uniform highp sampler2D uEarly, uDepth;
vec2 packNormal(vec3 n) { n /= max(abs(n.x) + abs(n.y) + abs(n.z), 1e-6); return n.y >= 0. ? n.xz : (1. - abs(n.zx)) * vec2(n.x >= 0. ? 1. : -1., n.z >= 0. ? 1. : -1.); }
vec3 unpackNormal(vec2 p) { vec3 n = vec3(p.x, 1. - abs(p.x) - abs(p.y), p.y); if (n.y < 0.) n.xz = (1. - abs(n.zx)) * vec2(n.x >= 0. ? 1. : -1., n.z >= 0. ? 1. : -1.); return normalize(n); }
`;

export function createEarly(gl, { photo }) {
  const into = target(gl, [[UNIT.uEarly, gl.RGBA16F]], [UNIT.uDepth, gl.DEPTH_COMPONENT24]);
  return {
    resize(w, h) { const part = photo ? 1 : 2; into.resize(w / part, h / part); },
    draw(everything) {
      into.bind();
      gl.clear(gl.DEPTH_BUFFER_BIT);
      everything();
    },
  };
}
