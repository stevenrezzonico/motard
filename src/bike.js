// The Motard 450 put together: its shapes, and the bones that move them. Every vertex is written in bike space with the bike
// standing at rest, so a bone is the chassis times the way its part has moved since.
import { Vector3, Quaternion, Matrix4 } from './math.js';
import { RAKE, TUNING } from './physics.js';
import { HEAD, PIVOT, ARM, HUB_FRONT, HUB_REAR, SHOCK_TOP, SHOCK_LOW, SPRING_TOP, SPRING_LOW, DRIVE } from './fit.js';
import { BONE, setBone } from './bones.js';
import { addBody } from './motard-body.js';
import { addRolling } from './motard-rolling.js';
import { createRider } from './rider.js';
import { addRider } from './rider-shape.js';
import { addChain, createChain } from './chain.js';

const { sin, cos, asin, atan2, hypot } = Math;
const AXLE = new Vector3(1, 0, 0), STEER = new Vector3(0, cos(RAKE), -sin(RAKE)); // the steering axis, pointing up
const ARM_REST = asin((HUB_REAR.y - PIVOT.y) / ARM);
const SY = SHOCK_LOW.y - SHOCK_TOP.y, SZ = SHOCK_LOW.z - SHOCK_TOP.z, SHOCK = hypot(SY, SZ), DY = SY / SHOCK, DZ = SZ / SHOCK; // down the shock, at rest
const SEAT = SHOCK_TOP.y * DY + SHOCK_TOP.z * DZ + SPRING_TOP; // how far down that line the spring starts

const q = new Quaternion(), v = new Vector3(), world = new Matrix4();
/** A turn about an axis through a point. */
function about(out, p, axis, angle) {
  q.setFromAxisAngle(axis, angle);
  v.copy(p).applyQuaternion(q);
  return out.compose(v.set(p.x - v.x, p.y - v.y, p.z - v.z), q);
}

const PARTS = [addBody, addRolling, addRider, addChain];
/** { head, add(g, quality, from, to), update(bike, dt) }; head is the rider's, for the helmet camera. quality: a row of quality.js; its `fine` says how much small stuff the bike is built with. from, to: only these parts. */
export function createBikeModel() {
  const rider = createRider(), chain = createChain();
  const chassis = new Matrix4(), swing = new Matrix4(), steer = new Matrix4(), lower = new Matrix4(), damper = new Matrix4(), shaft = new Matrix4(), spring = new Matrix4(), turn = new Matrix4();
  const put = (bone, m) => setBone(bone, world.multiplyMatrices(chassis, m));

  function add(g, quality, from = 0, to = PARTS.length) { g.fine = quality.fine; for (const part of PARTS.slice(from, to)) part(g, quality); }

  /** The damper turns about its top mount, the shaft follows the swingarm and the spring stretches between their seats. */
  function moveShock() {
    const low = v.copy(SHOCK_LOW).applyMatrix4(swing), y = low.y - SHOCK_TOP.y, z = low.z - SHOCK_TOP.z, length = hypot(y, z), grown = length - SHOCK;
    put(BONE.shockA, about(damper, SHOCK_TOP, AXLE, atan2(z, y) - atan2(SZ, SY)));
    const s = shaft.copy(damper).elements, e = spring.elements, k = grown / (SHOCK - SPRING_TOP - SPRING_LOW);
    s[13] += y / length * grown; s[14] += z / length * grown;
    put(BONE.shockB, shaft);
    e[5] = 1 + k * DY * DY; e[6] = e[9] = k * DY * DZ; e[10] = 1 + k * DZ * DZ; e[13] = -k * SEAT * DY; e[14] = -k * SEAT * DZ;
    put(BONE.spring, turn.multiplyMatrices(damper, spring));
  }

  function update(bike, dt) {
    const { front: wf, rear: wr } = bike.wheels, dive = wf.compression - TUNING.suspensionSag, squat = wr.compression - TUNING.suspensionSag;
    setBone(BONE.chassis, chassis.compose(bike.pos, bike.quat));

    const arm = asin((HUB_REAR.y + squat - PIVOT.y) / ARM);
    put(BONE.swing, about(swing, PIVOT, AXLE, arm - ARM_REST));
    put(BONE.rear, about(turn, HUB_REAR, AXLE, wr.spin).premultiply(swing));
    moveShock();

    put(BONE.steer, about(steer, HEAD, STEER, -bike.steerAngle));
    const e = lower.copy(steer).elements;
    e[13] += STEER.y * dive; e[14] += STEER.z * dive;
    put(BONE.lower, lower);
    put(BONE.front, about(turn, HUB_FRONT, AXLE, wf.spin).premultiply(lower));

    const counter = chain.update(chassis, PIVOT.y + ARM * sin(arm), PIVOT.z - ARM * cos(arm), wr.spin, arm - ARM_REST, bike.throttle * 5 - 1, wr.speed, dt);
    put(BONE.counter, about(turn, DRIVE, AXLE, counter));
    rider.update(bike, dt, -bike.steerAngle, chassis);
  }
  return { head: rider.head, add, update };
}
