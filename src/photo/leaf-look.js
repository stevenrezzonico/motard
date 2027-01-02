// Leaves, needles, bark and wire.
import { DETAIL } from '../look.js';
import { SHEET } from './recipes/leaves.js';

const [x, y] = SHEET.birchBark, [, last, , h] = SHEET.bark;

/** thereOf(detail, facing): how much of a pixel a sheet with holes covers; the multisampling turns it into a soft edge. leafLook() is called once after it, for the same point. */
export const LEAF_LOOK = `
vec2 lean; // of the detail, along the sheet
bool bark;
float thereOf(vec4 detail, float facing) {
  lean = detail.yz * 2. - 1.;
  vec2 ux = dFdx(vUv), uy = dFdy(vUv);
  float edge = fwidth(detail.a), texels = min(length(ux), length(uy)) * 2048.;
  if (vLook.x == ${DETAIL.wire}.) return min(detail.a * 2.04 / max(facing, .2), 1.); // a veil that is thicker seen along it
  bark = vUv.x > ${(x / 2048).toFixed(4)} && vUv.y > ${(y / 2048).toFixed(4)} && vUv.y < ${((last + h) / 2048).toFixed(4)};
  if (bark) return 1.;
  float across = abs(ux.x * uy.y - ux.y * uy.x) / (dot(ux, ux) + dot(uy, uy) + 1e-20); // small for a card seen from its edge, which would show as a streak
  return smoothstep(.05, .18, across) * clamp((detail.a - .5) / max(edge, .4 * smoothstep(1.5, 5., texels) + 1e-3) + .5, 0., 1.); // from afar, where leaves and holes run together, a veil as well
}
void leafLook(inout Mat m, Spot s) {
  vec3 px = dFdx(s.world), py = dFdy(s.world), a = cross(py, s.own), b = cross(s.own, px);
  vec2 ux = dFdx(s.uv), uy = dFdy(s.uv);
  vec3 u = a * ux.x + b * uy.x, v = a * ux.y + b * uy.y; // the ways of the sheet in the world
  float most = inversesqrt(max(max(dot(u, u), dot(v, v)), 1e-20));
  m.normal = unit(s.own * sqrt(max(1. - dot(lean, lean), .05)) + (u * lean.x + v * lean.y) * most);
  if (bark) m.thin = 0.;
  if (vLook.x != ${DETAIL.leaves}. || bark) return;
  float tone = m.albedo.g / max(vColor.g, 1e-3);
  m.albedo *= mix(vec3(.88, 1., 1.15), vec3(1.14, 1.02, .8), smoothstep(.2, .65, tone)); // old leaves are bluer, young and turning ones yellower
  m.thin *= 1.4;
  m.normal = unit(m.normal + uSun.xyz * (m.thin > 0. && dot(m.normal, uSun.xyz) < 0. ? -.3 : .3)); // leaves in a bunch face all ways: none is quite edge-on to the sun
}`;
