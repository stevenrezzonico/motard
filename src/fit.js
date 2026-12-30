// Where the Motard 450 sits on the physics. It was drawn in its own space (X forward, Y up, Z to the rider's right, ground at y = 0);
// FIT turns and scales that into the game's (Z forward, Y up, right is -X, origin at the centre of mass) so that both hubs land on the physics hubs.
import { WHEELBASE, WHEEL_RADIUS, COM_HEIGHT, RAKE } from './physics.js';

const { sin, cos, hypot, atan2, PI } = Math;
/** The joints as they were drawn, in the drawing's own space: what is built round them and what moves them must agree. ARM: the way from the pivot to the rear hub. AXLE: of the front wheel, in the steering's space. LINK: the shock's lower end. CHAIN: how far to the left it runs. SPRING_: its seats, in from each end of the shock. */
export const DRAWN = { HEAD: [1.0711, 0.9631], PIVOT: [0.585, 0.415], SPROCKET: [0.662, 0.410], SHOCK: [0.640, 0.742], LINK: [0.497, 0.462], AXLE: [0.044, -0.760], ARM: [-0.585, -0.110], CHAIN: 0.0915, PITCH: 0.015875, SPRING_TOP: 0.054, SPRING_LOW: 0.040 };
const { HEAD: HEAD0, PIVOT: PIVOT0, AXLE: AXLE0, ARM: WAY0 } = DRAWN;
const ARM0 = 0.595, armLength = hypot(...WAY0), REAR0 = [PIVOT0[0] + WAY0[0] / armLength * ARM0, PIVOT0[1] + WAY0[1] / armLength * ARM0];
const frontAt = (rake) => [HEAD0[0] + AXLE0[0] * cos(rake) - AXLE0[1] * sin(rake), HEAD0[1] + AXLE0[0] * sin(rake) + AXLE0[1] * cos(rake)];
let rake = RAKE, tilt = 0; // the bike is tilted until its hubs are level; the drawing's rake makes up for that
for (let i = 0; i < 6; i++) { const f = frontAt(rake); tilt = atan2(f[1] - REAR0[1], f[0] - REAR0[0]); rake = RAKE + tilt; }
const FRONT0 = frontAt(rake);

export const SCALE = WHEELBASE / hypot(FRONT0[0] - REAR0[0], FRONT0[1] - REAR0[1]);
/** What the drawing is built with: rake in degrees, the rest in millimetres. */
export const SPEC = { rake: rake * 180 / PI, swing: ARM0 * 1000, fw: 120, rw: 155, disc: 310, spokes: 36, bore: 96, stroke: 62.1 };

const HUB_Y = WHEEL_RADIUS - COM_HEIGHT, HALF_BASE = WHEELBASE / 2, c = SCALE * cos(tilt), s = SCALE * sin(tilt);
/** A point of the drawing, in the game's bike space. */
export function at(x, y, z = 0) {
  const dx = x - REAR0[0], dy = y - REAR0[1];
  return { x: -z * SCALE, y: HUB_Y + dy * c - dx * s, z: dx * c + dy * s - HALF_BASE };
}
const o = at(0, 0);
/** The same as a column-major 4x4: use it as g.in(FIT, () => ...) round everything drawn in the 450's own space. */
export const FIT = [0, -s, c, 0, 0, c, s, 0, -SCALE, 0, 0, 0, 0, o.y, o.z, 1];

// ---- the joints, in bike space: { x, y, z } in metres ----
export const HUB_REAR = { x: 0, y: HUB_Y, z: -HALF_BASE }, HUB_FRONT = { x: 0, y: HUB_Y, z: HALF_BASE };
export const HEAD = at(...HEAD0); // steering head, on the raked axis
export const PIVOT = at(...PIVOT0), ARM = ARM0 * SCALE; // swingarm
export const SHOCK_TOP = at(...DRAWN.SHOCK), SHOCK_LOW = at(...DRAWN.LINK); // on the frame; on the swingarm
export const SPRING_TOP = DRAWN.SPRING_TOP * SCALE, SPRING_LOW = DRAWN.SPRING_LOW * SCALE;
export const DRIVE = at(...DRAWN.SPROCKET), CHAIN_X = DRAWN.CHAIN * SCALE, PITCH = DRAWN.PITCH * SCALE, TEETH = { front: 14, rear: 42 };
// The steering frame has its origin in HEAD and leans back by RAKE: up its Y runs the steering axis, +Z is forward, +X the rider's left.
export const GRIP = { x: 0.341 * SCALE, y: 0.2437 * SCALE, z: -0.055 * SCALE }; // centre of the left grip in it
export const PEG = at(0.634, 0.366, -0.190); // top of the left footpeg, bike space
export const SEAT = [at(0.838, 0.978), at(0.660, 0.921), at(0.500, 0.911), at(0.340, 0.917), at(0.180, 0.932)]; // along the top of the seat, front to back
