// The drive chain. Every link is a rigid body on its own bone, laid round both sprockets each frame with a roller in every gullet.
import { Sc, Tr, circle } from './builder.js';
import { LIVERY } from './livery.js';
import { mat } from './look.js';
import { clamp } from './math.js';
import { bones, FIRST_LINK } from './bones.js';
import { FIT, SCALE, HUB_REAR, DRIVE, CHAIN_X, PITCH, TEETH } from './fit.js';

const { abs, acos, atan2, cos, exp, floor, min, round, sin, sqrt, PI } = Math, TAU = PI * 2;
const TOOTH_R = TAU / TEETH.rear, TOOTH_F = TAU / TEETH.front; // angle from one tooth to the next
const RR = PITCH / 2 / sin(TOOTH_R / 2), RF = PITCH / 2 / sin(TOOTH_F / 2); // pitch circles
const TILT = atan2(-FIT[1], FIT[2]); // how far the drawing is turned in bike space, and its gullets with it

// ---- the way round ---- seen from the left: angles run from +Z to +Y, lengths are counted in links so that one passes per tooth.
// It starts at the back of the rear sprocket, goes over it, along the top run, round the front sprocket and back along the bottom.
function route(hubY, hubZ, out) {
  const dy = DRIVE.y - hubY, dz = DRIVE.z - hubZ, d = sqrt(dy * dy + dz * dz), base = atan2(dy, dz), wrap = acos((RR - RF) / d);
  out.top = base + wrap; out.bottom = base - wrap; // where the runs touch both circles
  out.start = (PI - out.top) / TOOTH_R; out.front = 2 * wrap / TOOTH_F;
  out.seated = (TAU - 2 * wrap) / TOOTH_R + out.front; // links on the sprockets
  out.run = d * sin(wrap);
  return out;
}
const still = route(HUB_REAR.y, HUB_REAR.z, {});
export const LINKS = 2 * round(still.seated / 2 + still.run / PITCH); // even: outer and inner links take turns
// Of the links between the sprockets the top run gets slightly under half, so that the front sprocket fits the chain just as it was drawn.
const phase = TILT / TOOTH_R - still.start - (LINKS - still.seated) / 2 - (still.top + TILT) / TOOTH_F, SHIFT = round(phase) - phase;
const HOME = round(phase) * TOOTH_F + TILT;

/** Moves the links (bones FIRST_LINK + i) and returns the front sprocket's angle about X, 0 at rest. (hubY, hubZ): rear hub in bike space;
 *  spin: rear wheel on its arm; armTurn: swingarm from rest; pull: > 0 while the engine drives. */
export function createChain() {
  const way = {};
  let slack = 0;
  return { update({ elements: e }, hubY, hubZ, spin, armTurn, pull, speed, dt) {
    route(hubY, hubZ, way);
    slack += (clamp(0.5 + pull * 0.2, 0, 1) - slack) * (1 - exp(-dt * 10));
    const { top, bottom, start, front } = way, over = (LINKS - way.seated) / 2 - SHIFT, under = LINKS - way.seated - over;
    const ct = cos(top), st = sin(top), cb = cos(bottom), sb = sin(bottom);
    const travel = (TILT + armTurn + spin) / TOOTH_R, first = travel - floor(travel / LINKS) * LINKS;
    const shake = min(abs(speed) / 20, 1) * 0.004, sagTop = (1 - slack) * 0.018, sagBottom = 0.004 + slack * 0.012; // times k squared below, which leaves the sprockets along their tangents
    let py = 0, pz = 0; // the roller before
    for (let i = 0; i <= LINKS; i++) {
      let u = first + i, y, z;
      if (u >= LINKS) u -= LINKS;
      if (u < start) { const a = PI - u * TOOTH_R; y = hubY + RR * sin(a); z = hubZ + RR * cos(a); }
      else if ((u -= start) < over) {
        const t = u / over, k = 4 * t * (1 - t), r = RR + (RF - RR) * t - (sagTop + shake * sin(spin * 9 + t * 7)) * k * k;
        y = hubY + (DRIVE.y - hubY) * t + r * st; z = hubZ + (DRIVE.z - hubZ) * t + r * ct;
      } else if ((u -= over) < front) { const a = top - u * TOOTH_F; y = DRIVE.y + RF * sin(a); z = DRIVE.z + RF * cos(a); }
      else if ((u -= front) < under) {
        const t = u / under, k = 4 * t * (1 - t), r = RF + (RR - RF) * t + (sagBottom + shake * sin(spin * 9 + t * 8)) * k * k;
        y = DRIVE.y + (hubY - DRIVE.y) * t + r * sb; z = DRIVE.z + (hubZ - DRIVE.z) * t + r * cb;
      } else { const a = bottom - (u - under) * TOOTH_R; y = hubY + RR * sin(a); z = hubZ + RR * cos(a); }
      if (i) { // chassis * link, whose Z points from roller to roller and whose Y points out of the loop
        let dy = y - py, dz = z - pz; const l = 1 / sqrt(dy * dy + dz * dz), my = (y + py) / 2, mz = (z + pz) / 2;
        dy *= l; dz *= l;
        for (let r = 0, o = (FIRST_LINK + i - 1) * 12; r < 3; r++, o += 4) {
          const ex = e[r], ey = e[r + 4], ez = e[r + 8];
          bones[o] = ex; bones[o + 1] = ey * dz - ez * dy; bones[o + 2] = ey * dy + ez * dz; bones[o + 3] = ex * CHAIN_X + ey * my + ez * mz + e[r + 12];
        }
      }
      py = y; pz = z;
    }
    return (travel - start - over) * TOOTH_F - top - HOME;
  } };
}

// ---- the links ---- in the drawing's axes: x along the chain, y out of the loop, z to the rider's right, the origin midway between two rollers.
const AXES = [0, 0, SCALE, 0, 0, SCALE, 0, 0, -SCALE, 0, 0, 0, 0, 0, 0, 1], HALF = PITCH / SCALE / 2, LEFT = Sc(1, 1, -1); // shapes are drawn facing right
const fan = (n) => Array.from({ length: n - 2 }, (_, i) => [0, i + 1, i + 2]).flat();
/** Outline of a side plate, anticlockwise from its waist; `end`: the corners of one end, top to bottom. */
const outline = (waist, end) => [[0, waist], ...end.map(([x, y]) => [-x, y]), [0, -waist], ...end.map(([x, y]) => [x, -y])];
const OUTER = outline(0.0052, [75, 25, -25, -75].map((a) => [HALF + 0.0073 * cos(a * PI / 180), 0.0073 * sin(a * PI / 180)]));
const PLAIN = outline(0.0052, [[HALF + 0.004, 0.0066], [HALF + 0.004, -0.0066]]), INNER = outline(0.0052, [[HALF, 0.0070], [HALF, -0.0070]]);

/** A side plate from z0 out to z1: its outside and its upper and lower edges. The neighbours hide its ends, and nobody sees its inside. */
function plate(g, pts, z0, z1) {
  const n = pts.length, walls = [];
  const out = pts.map((_, i) => { const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], x = b[1] - a[1], y = a[0] - b[0], l = sqrt(x * x + y * y); return [x / l, y / l]; });
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (pts[i][0] !== pts[j][0]) walls.push(n + i, n + j, 2 * n + j, n + i, 2 * n + j, 2 * n + i); }
  g.emit([...pts.map(([x, y]) => [x, y, z1]), ...pts.map(([x, y]) => [x, y, z0]), ...pts.map(([x, y]) => [x, y, z1])],
    [...out.map(([x, y]) => [x * 0.5, y * 0.5, 1]), ...out.map(([x, y]) => [x, y, 0]), ...out.map(([x, y]) => [x, y, 0])], // the face is shaded as if domed
    [...pts, ...pts, ...pts], [...fan(n), ...walls]);
}

export function addChain(g) {
  const sides = mat('chain', LIVERY.chain), steel = mat('chain', 0x8b8e91);
  g.in(AXES, () => {
    for (let i = 0; i < LINKS; i++) {
      g.bone(FIRST_LINK + i);
      if (i % 2) {
        g.set(steel).casts(false); // the outer plates' shadow covers these
        g.both(() => plate(g, INNER, 0.0035, 0.0053));
        for (const x of [-HALF, HALF]) g.in(Tr(x, 0), () => g.lathe([[0.0053, -0.0035], [0.0053, 0.0035]], 5));
      } else {
        g.set(sides).casts(true);
        g.in(LEFT, () => plate(g, OUTER, 0.0057, 0.0075)); plate(g, PLAIN, 0.0057, 0.0075);
        g.set(steel).casts(false); // pin heads, on the side that shows
        g.in(LEFT, () => { for (const x of [-HALF, HALF]) { const c = circle(x, 0, 0.0028, 6); g.emit(c.map(([a, b]) => [a, b, 0.0082]), c.map(() => [0, 0, 1]), c, fan(6)); } });
      }
    }
  });
}
