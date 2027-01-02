// Bike physics: a rigid body on two suspension probes. All forces are per unit mass (m/s²).
// On the ground, pitch is free (suspension, drive, brakes, rider weight) and lean follows the rider's steering.
// Both tires have a friction ellipse: overload one while leaned over and the bike goes down.
// Orientation is always a quaternion, so flips and steep faces have no singular angles.
import { Vector3, Quaternion, clamp, hypot, smoothstep } from './math.js';
import { wetness } from './detail/puddles.js';
import { DEEPEST } from './park.js';
import { COVERED, HILLY, cover, land as hill, rise } from './terrain.js';
import { contact, walls, SPAWN } from './world.js';

export const WHEELBASE = 1.48, WHEEL_RADIUS = 0.31, COM_HEIGHT = 0.65, SUSPENSION_TRAVEL = 0.25;
export const RAKE = 0.44; // fork angle from the chassis vertical, rad
export const TAIL = { y: 0.328, z: -1.025 }; // tip of the rear fender, relative to the centre of mass

export const TUNING = {
  gravity: 9.81,
  enginePower: 14, // peak drive in 1st gear, m/s²
  topSpeed: 36, // m/s
  engineBrake: 3.3, // off the throttle at full rpm in 1st gear, m/s²; the longer the gear, the less of it reaches the wheel
  clutchKick: 20, // extra drive when a revving clutch is dumped, m/s²
  clutchPush: 0.3, // share of it that pushes the bike along: a flywheel holds no more than about 1 m/s
  clutchTwist: 3.5, // chassis kick-up from the same dump, rad/s² per m/s²
  frontBrake: 13, // full lever, m/s²
  rearBrake: 6.5,
  grip: 1.3, // sideways friction coefficient; lengthways is 10 % higher (the ellipse)
  wetGrip: 0.55, // share of it that a wet tire keeps; a damp road costs part of that
  planing: 0.3, planeFrom: 10, planeFull: 28, // and what standing water takes away on top, the faster the more, m/s
  waterDrag: 0.0015, // each wheel ploughs through it: m/s² per (m/s)²
  dryTime: 0.9, dryWay: 9, // s and m in which a tire loses two thirds of its wetness on dry ground
  wetSlide: 0.6, plough: 0.05, dripTime: 1.5, // a wreck or its rider in a puddle: the share of the friction that is left, how hard deep water holds back what slides through it, 1/m, and s in which two thirds of it run off
  soilGrip: 0.74, turfGrip: 0.6, soilSoft: 0.5, soilTuck: 3, soilEven: 0.75, // share of the grip there is on dirt and on grass, by how much slower a tire lets go there, how fast the front goes away all the same when it is leaned further than dirt holds, 1/s, and how much of the grip that a sliding rear loses on asphalt it keeps there: earth gives way little by little
  soilDrag: 0.5, turfDrag: 1.1, soilRough: 0.012, // how much both hold a rolling bike back, m/s², and how high dirt is uneven, m
  mudSlip: 0.08, cleanWay: 13, // grip that dirt on a tire costs on the asphalt after it, and m in which a tire loses two thirds of it
  slideGrip: 0.9, // grip left in a straight skid; leaned over it is `leanSlideGrip`
  leanSlideGrip: 0.65,
  leanDrive: 0.72, fastLeanDrive: 0.48, // share of the rear's lengthways grip left at full lean, slow and above 20 m/s
  slipAngle: 0.1, // rear slip (tangent) at peak grip
  maxLean: 0.87, // lean at full stick, rad
  leanSpeed: 7, // 1/s
  bodyLean: 0.16, leanMost: 0.97, // how far the rider's body to one side tips the bike over that way at full stick, rad, in a turn where it stands up by as much with the body outside, and the lean at which that ends
  loadEase: 12, // how fast the steering feels that the bike got heavier or lighter in a bend of the park, 1/s
  wallPull: 0.7, // share of the downhill pull of a wall that the lean has to hold
  steerLock: 0.6, // rad, at walking pace
  looseRate: 1, looseFrom: 0.15, looseFull: 0.45, // how fast an overloaded rear steps out, 1/s, and the overload at which that starts and is in full swing
  looseCatch: 1.3, spinCatch: 0.5, // how fast it comes back, and how little of that is left while it still spins or locks, 1/s
  bodyCatch: 1.3, // the body into the turn pulls a sliding rear back in, 1/s
  gasFrom: 0.275, gasSlide: 2, gasRate: 0.8, gasCatch: 2.5, gasGrip: 1.5, // hanging fully into a turn at full lean, the throttle sets the slide: where it starts, slide per throttle beyond that (past 1 the bike goes down), how fast it steps out and comes back, 1/s, and the rear's sideways grip lost per rad still missing
  hangIn: 0.21, hangGas: 0.12, bodySteer: 0.3, // grip gained with the body into the corner, how much of it is left for gas and brakes, and how much tighter it makes a slow turn, or wider with the body outside
  skidRate: 1.8, skidFrom: 0.86, skidFull: 0.95, // how fast a rear locked by the brake steps out in a turn, 1/s: it settles at an angle, unless stick and body lean the bike this far over, rad
  slideHold: 0.35, // a sliding rear grips this much less, so less throttle holds a drift than starts it
  scrub: 0.6, // share of the rear tire's sideways drag that slows a slide
  driftAngle: 0.92, // slide angle with the rear fully loose, rad
  driftTurn: 7, // how fast the bike swings to that angle, 1/s
  alignFrom: 4, alignFull: 12, // speeds between which a sliding bike starts to swing back in line with its travel, m/s
  driftStand: 0.5, // how far a drifting bike stands up out of its lean
  snap: 12, snapFrom: 6, // the gas shut in a slide, the rear grips again and stands the bike up: rad/s² per m/s that it still goes sideways beyond the second; upright, it throws the rider
  burnGrip: 0.45, // grip left under a tire that is smoking against the front brake
  wheelieSpin: 6.5, donutSpin: 4.5, // turn rate at full stick, pivoting on one wheel or around the front, rad/s
  lazyDonut: 0.25, // share of the donut's rate that steering alone gives: the body into the turn gives the rest, and to the outside it stops it
  pivotGrip: 1.3, // a wheelie pivots at most this much faster than the tire can carry it round, so a fast one turns slowly
  circleFrom: 3.5, circleFull: 6.5, circleFast: 10, // a wheelie turns as its lean demands. Below the first speed the stick stands it up again; around the second it swings the bike round and scrubs off speed instead, up to the third, m/s
  slowBody: 0.65, slowTip: 1.5, // there the body pulls the bike over this much less, and falling sideways is damped more, 1/s
  bodyHold: 0.12, standTime: 0.3, // out of a wheelie or a stoppie at walking pace: the lean the rider's body holds on both wheels, rad, on top of what full steering holds at the speed the bike has so much later, s, for gas stands it up
  footLean: 0.4, footStop: 0.2, footSpeed: 4, footTime: 0.6, // and with the gas shut a foot on the ground: rad, less so much of it per rad/s at which the bike falls, s, and nothing from this speed on, m/s; it then takes so long to push the bike up, s
  circleCalm: 0.2, // so much of the lean of a steered circle needs no warning, rad
  circleLean: 0.75, circleSteer: 0.4, // share of the turn that would hold the lean which it makes by itself, and what full steering into the lean adds: past 1 it stands up, below it falls in
  lazySpin: 0.14, spinLean: 0.35, hipThrow: 0.28, // share of it that steering alone gives, the lean into the turn that gives all of it, and how much lean a full throw of the body counts for, rad
  leanBrake: 0.85, tuckRate: 3.2, tuckCatch: 3, // the front forgives far less: share of its braking grip left at full lean, how fast it goes when it is overloaded, and how fast it comes back as soon as it is not, 1/s
  suspensionSag: 0.07, // m at rest
  compressionDamping: 6, reboundDamping: 8, // 1/s
  bumpStop: 130, // m/s²
  packFrom: 1, packFull: 7, packTime: 0.55, packDamping: 10, // a landing keeps the suspension down, long enough to see it: the impacts, m/s, between which that starts and is in full swing, s it lasts then, and how much harder it comes back up
  pitchDamping: 3, // both wheels down, 1/s
  weightShift: 0.18, // how far full rider weight moves the centre of mass, m
  riderPull: 1.2, // pitch kick from throwing the weight, rad/s
  noseLift: 9, // weight back under throttle at low speed: the rider pulls the front up, rad/s²
  heave: 1.8, heaveSpeed: 12, heaveTime: 0.6, // weight forward, then thrown back: how fast the front comes up at walking pace, rad/s, the speed at which that is halved, m/s, and s in which the throw has to come
  hop: 2, hopTime: 0.35, hopFrom: 5, hopTo: 8.5, // in a slow wheelie on the rear brake, the body thrown forward from all the way back: the rear wheel springs off the ground, m/s, the throw may take s, and the speeds, m/s, between which it fades to nothing
  tailLift: 7, // weight forward on the front brake: the rider pulls the rear up, rad/s²
  balanceAssist: 0.35, // share of the tipping torque cancelled near the balance point; 0 = raw
  tailSpring: 500, tailDamping: 15, tailLimit: 27, tailDrag: 0.2, tailBite: 0.01, // the rear fender on the ground props a steep wheelie up: 1/s², 1/s, m/s², friction, and more of it per m/s, so the throttle sets a pace
  tailFold: 0.9, // s it stands under throttle before it folds, unless the rider's weight is forward
  tipSpeed: 1.6, tipDamping: 0.6, tipFall: 0.75, // on one wheel the bike falls over sideways: growth rate 1/s, damping 1/s, and the lean it is down at, rad
  gyro: 2, gyroFrom: 6, gyroFull: 16, // what the wheel it rolls on adds to that damping as it spins faster, 1/s, and the speeds between which it comes, m/s
  bodyPull: 4.4, tailSteer: 0.9, // the rider's body pulls it back, or over, and on the tail the bars help, rad/s²
  steerCatch: 0.15, // share of the tire's push that holds a leaning bike up without the body
  tipHold: 0.4, wobble: 0.3, // what the rider holds without the player's help, fading over 3 s, and the wobble that needs it, rad/s²
  balanceDamping: 2.2, slowDamping: 2.8, // pitch damping on one wheel, and what a wheelie at walking pace adds, 1/s
  bodyPitch: 3.2, noseBody: 1, // on the rear wheel, and on the front, the body pitches the bike this much at full stick, on top of its weight, rad/s²
  swingCarry: 1.8, // s a wheelie goes on round after half a turn on the front wheel, instead of circling as it leans
  stoppieSteer: 5, barRate: 3.5, hipFlick: 0.5, // on the front wheel: the sideways push of the tire at full stick, m/s², how fast the bars lay it into a new direction, 1/s, which leaves little of it at walking pace, and the turn a full throw of the body gives, rad/s
  pushDown: 5, // past the balance point with the throttle shut, rad/s²
  lipPull: 4.6, lipPush: 3, pullTime: 0.35, // the same on a ramp, thrown back and thrown forward, rad/s, and s in which two thirds of that are gone again: a throw long before the lip does not turn the bike in the air
  lipLegs: 0.35, // share of the kick of a ramp under the rear wheel alone that the rider's legs let through under them
  fastest: 0.9, // the fastest such a throw alone turns the bike, rad/s, so with the body in the middle
  airLean: 0.3, // in the air the body only turns the bike against itself: how far at full stick, rad. It comes back with the stick
  airBack: 4.5, airThrown: 5, airFront: 4.1, spent: 0.6, airFrom: 0.1, airFull: 0.35, // held all the way back or forward in the air it makes the bike turn that much faster that way, rad/s, the second after a swing from front to back before the lip, less that share of the spin it already has from the ramp; s after take-off between which that comes in
  steepFrom: 5.5, steepFull: 7.5, // a body held since before the ramp turns nothing on a low jump, where it only keeps the nose up, and as much as any other on one that goes up this fast, m/s
  spinUp: 7, // how fast a rear wheel that lost its grip gathers speed, 1/s: it has the weight of the engine on it, so a short hop of its load does not show
  rearReel: 0.036, frontReel: 0.025, // spin of the bike for each m/s that a wheel gains or loses in the air, rad/s: gas lifts the nose, both brakes drop it
  airHold: 6, // how firmly the rider steadies the bike in the air, 1/s
  airTrim: 1.1, // hands off, or with the body on the side that helps, the rider keeps the nose on the flight path with so much spin at most, rad/s
  landAhead: 0.2, noseMost: 1.2, noseFrom: 4, // flip or not, the bike is judged by where its nose would be this many s after it touches down, rad up or down: beyond that nothing brings it back, unless it touches down slower than this, m/s
  legs: 12, arms: 1.6, stance: 0.1, legTime: 0.2, // what is left of a landing when the suspension bottoms out goes into the rider's legs: the most they take, m/s, how much more it counts on the front wheel alone, which only the arms hold, the share of the legs lost with the body all the way forward or back, and s in which they are ready again
  crooked: 7, twitch: 0.6, // the hardest crooked landing the rider can hold, m/s across the bike, and how much one less hard throws it over, rad/s per m/s
  whipAngle: 1.05, // rad
  whipSpeed: 2.2, whipReturn: 1.1, // how fast a full throw of the body whips the bike out, and how much of that comes back without help, 1/s
  airSettle: 0.8, // hands off, the bike slowly turns to its flight path, 1/s
  wallFrom: 0.75, wallFull: 0.5, // the high wall is hard to ride, so there the rider helps, from where it is this steep on: the upward part of its normal
  wallPress: 16, wallCalm: 7, // presses a wheel that comes off it back down, 1/s², 1/s
  wallRound: 4.5, wallHands: 8, // turns the bike in the air to where it comes down, this fast at most, rad/s, and how firmly, 1/s
  wallCrooked: 1.5, // and holds landings on it that are so many times as crooked
};

export const CROWN = 0.07; // tire profile radius
const HALF = WHEELBASE / 2, DROP = COM_HEIGHT - WHEEL_RADIUS;
const PITCH_INERTIA = 0.3, YAW_INERTIA = 0.25; // radii of gyration squared, m²
const SUBSTEP = 1 / 480, ROLLING = 0.2;
const GEAR_TOP = [0.3, 0.47, 0.64, 0.82, 1], OVERREV = 1.08; // redline speed per gear as a share of the 5th gear redline
const LOOP_OUT = 1.8, OVER_BARS = 1.38, FLIPPED = 3; // rad
const VOID = -6; // whoever is this far down has fallen into it, m
const WHIP_AXIS = new Vector3(0, -0.72, 0.69).normalize(); // nose right and laid over to the right

const { PI, min, max, abs, sign, sin, cos, tan, atan, atan2, acos, asin, sqrt } = Math;
const num = (v, lo, hi) => (Number.isFinite(v) ? clamp(v, lo, hi) : 0);
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);

const makeWheel = () => ({
  grounded: false, compression: 0, spin: 0, speed: 0, slip: 0, near: 0, pos: V(), // pos: hub in the world
  n: V(0, 1, 0), t: V(0, 0, 1), arm: V(), N: 0, impact: 0, // contact, internal
  wet: 0, deep: 0, // 0..1: water on the tire, and how deep it stands in a puddle
  soil: 0, turf: 0, mud: 0, slope: false, // 0..1: how much of what it stands on is dirt and grass, and how much dirt sticks to it; whether it stands on a hill
  on: null, face: V(), bend: V(), // the piece of park.js it rolls on, which way that looks there, and how this turns from step to step
});

/** Upright, stationary, both wheels down. Lean > 0 is to the right, pitch > 0 is nose up. */
export function createBike(at = SPAWN) {
  const bike = { // one literal: filled in later, an object this big turns into a slow hash table
    pos: V(at.x, (at.y ?? rise(at.x, at.z)) + COM_HEIGHT, at.z), vel: V(), w: V(),
    quat: new Quaternion().setFromAxisAngle(V(0, 1, 0), at.yaw),
    F: V(), U: V(), R: V(), // body axes: forward, up, right
    lean: 0, pitch: 0, rates: { lean: 0, pitch: 0, turn: 0 }, // against the ground; turn > 0 is to the right
    speed: 0, accel: 0, rpm: 0.15, gear: 1, throttle: 0, steerAngle: 0, rider: 0, sway: 0, // the rider's body: rider > 0 is weight forward, sway > 0 is to the right
    risk: { tip: 0, loop: 0, bars: 0, slide: 0 }, // how close each fall is, for the HUD: tip -1..1 (its sign is the side), the others 0..1
    wheels: { front: makeWheel(), rear: makeWheel() },
    grounded: true, air: null, airTime: 0,
    loose: 0, tuck: 0, // 0..1, how far the rear and the front have let go
    slide: 0, // rad, > 0 when the nose points right of the travel direction
    wheelie: false, stoppie: false, scrape: false, // scrape: the tail drags on the ground
    crashed: null, crashTime: 0, ragdoll: null, events: [],
    wet: 0, deep: 0, plunge: 0, // the wreck, and the ragdoll as well: 0..1 water on it and how deep it lies in a puddle; plunge only grows, by how hard it hits the water, m/s
    sim: { shift: 0, clutch: 0, flywheel: 0, kick: 0, wheelSpeed: 0, overDrive: 0, reverse: false, freshBrake: false, burn: 0, folded: 0, solo: 0, swung: 0, carry: 0, packed: 0, slam: 0, pull: 0, fore: 0, wound: 0, heave: 0, heaved: false, cocked: 0, foot: 0, load: TUNING.gravity, wall: 0, round: 0 },
  };
  for (const w of [bike.wheels.front, bike.wheels.rear]) { w.compression = TUNING.suspensionSag; w.grounded = true; }
  axes(bike);
  placeHubs(bike, TUNING);
  return bike;
}
export function resetBike(bike, at) { Object.assign(bike, createBike(at)); }

export function axes(bike) {
  bike.F.set(0, 0, 1).applyQuaternion(bike.quat);
  bike.U.set(0, 1, 0).applyQuaternion(bike.quat);
  bike.R.set(-1, 0, 0).applyQuaternion(bike.quat);
}

const RAKE_UP = cos(RAKE), RAKE_BACK = -sin(RAKE);
const strut = V(), n = V(), S = V(), way = V(), tmp = V(), tmp2 = V(), com = V(), c = { d: 0, x: 0, y: 1, z: 0, on: null, fx: 0, fy: 1, fz: 0 };
const dq = new Quaternion();

/** Hub of one wheel relative to the centre of mass. The fork moves along the rake, the swingarm straight up. */
function hubOffset(bike, front, compression, T, out) {
  strut.copy(bike.U);
  if (front) strut.multiplyScalar(RAKE_UP).addScaledVector(bike.F, RAKE_BACK);
  return out.copy(bike.F).multiplyScalar(front ? HALF : -HALF).addScaledVector(bike.U, -DROP)
    .addScaledVector(strut, compression - T.suspensionSag);
}

export function placeHubs(bike, T = TUNING) {
  const { pos, wheels: { front, rear } } = bike;
  hubOffset(bike, true, front.compression, T, front.pos).add(pos);
  hubOffset(bike, false, rear.compression, T, rear.pos).add(pos);
}

function rotate(quat, w, dt) {
  const a = w.length() * dt;
  if (a < 1e-9) return;
  dq.setFromAxisAngle(tmp2.copy(w).normalize(), a);
  quat.premultiply(dq).normalize();
}

const inp = { steer: 0, weight: 0, sway: 0, throttle: 0, front: 0, rear: 0, clutch: 0 }; // the input of this step, checked
export function stepBike(bike, input, dt, T = TUNING) {
  inp.steer = num(input.steer, -1, 1); inp.weight = num(input.weight, -1, 1); inp.sway = num(input.sway, -1, 1); inp.throttle = num(input.throttle, 0, 1);
  inp.front = num(input.frontBrake, 0, 1); inp.rear = num(input.rearBrake, 0, 1); inp.clutch = num(input.clutch, 0, 1);
  const total = num(dt, 0, 0.1), steps = Math.ceil(total / SUBSTEP - 1e-6), before = bike.speed;
  for (let i = 1; i <= steps; i++) substep(bike, T, total / steps, i === steps);
  if (steps) bike.accel += ((bike.speed - before) / total - bike.accel) * min(1, 6 * total);
}

function crash(bike, reason) {
  if (bike.crashed) return;
  const { pos, vel, quat, w, U, R } = bike, side = sign(bike.lean) || 1;
  Object.assign(bike, { crashed: reason, crashTime: 0, wheelie: false, stoppie: false, scrape: false, air: null, throttle: 0, risk: { tip: 0, loop: 0, bars: 0, slide: 0 } });
  const seat = tmp.copy(U).multiplyScalar(0.55 + BELLY), ragdoll = { pos: pos.clone().add(seat), vel: vel.clone().add(tmp2.crossVectors(w, seat)), quat: quat.clone(), w: w.clone(), wet: 0, deep: 0, plunge: 0 }; // thrown off the way the seat was moving
  if (reason === 'highside') { // the bike snaps upright and throws the rider over the outside
    ragdoll.vel.addScaledVector(R, -side * 2.5).y += 4;
    ragdoll.w.addScaledVector(bike.F, -side * 5);
    w.addScaledVector(bike.F, -side * 6);
    vel.y += 1.8;
  } else if (reason === 'lowside') {
    w.addScaledVector(bike.F, side * 2.5);
    ragdoll.vel.multiplyScalar(0.95);
  }
  bike.ragdoll = ragdoll;
  bike.events.push({ type: 'crash', reason });
}

/** The hubs are only placed in the last one: until then `probe` works out its own. */
function substep(bike, T, dt, last) {
  if (bike.crashed) return tumbling(bike, T, dt, last);
  const { pos, vel, rates, wheels: { front, rear } } = bike;
  bike.throttle += (inp.throttle - bike.throttle) * min(1, 18 * dt);
  const riderMove = (inp.weight - bike.rider) * min(1, 9 * dt);
  bike.rider += riderMove;
  const bodyMove = (inp.sway - bike.sway) * min(1, 9 * dt);
  bike.sway += bodyMove;

  probe(bike, front, true, T, dt);
  probe(bike, rear, false, T, dt);
  if (bike.crashed) return;
  bike.sim.packed = max(0, bike.sim.packed - dt);
  if (bike.sim.slam > T.legs * (1 - T.stance * abs(inp.weight))) return crash(bike, 'hard landing');
  bike.sim.slam *= 1 - min(1, dt / T.legTime);
  const any = front.grounded || rear.grounded;
  vel.y -= T.gravity * dt;
  if (any) {
    n.set(0, 0, 0);
    if (front.grounded) n.add(front.n);
    if (rear.grounded) n.add(rear.n);
    n.normalize();
    S.copy(bike.R).addScaledVector(n, -bike.R.dot(n)); // the axle seen from above: sideways, however steep the bike stands
    const level = S.length();
    if (level < 0.01) return crash(bike, 'lowside');
    way.crossVectors(n, S.divideScalar(level));
    bike.lean = asin(clamp(-bike.R.dot(n), -1, 1));
    bike.pitch = atan2(bike.F.dot(n) / level, bike.F.dot(way));
    if (!bike.grounded) {
      land(bike, T);
      if (bike.crashed) return;
    }
    ground(bike, T, riderMove, bodyMove, dt);
    if (bike.crashed === 'highside') return; // the throw has set how it turns
    bike.w.copy(way).multiplyScalar(rates.lean + surfaceRoll(bike) / dt).addScaledVector(S, rates.pitch).addScaledVector(n, -rates.turn);
    rotate(bike.quat, bike.w, dt);
  } else {
    air(bike, T, riderMove, dt);
  }

  // Drag is whatever makes 5th gear run out of push at topSpeed.
  const speed = vel.length();
  const drag = max(0, driveCurve(1 / OVERREV) * T.enginePower * GEAR_TOP[0] - ROLLING) / T.topSpeed ** 2;
  vel.multiplyScalar(1 / (1 + drag * speed * dt));
  pos.addScaledVector(vel, dt);
  axes(bike);
  if (last) placeHubs(bike, T);
  if (pos.y < VOID) return crash(bike, 'into the void');
  bodyContacts(bike);
}

/** By how much the park surface under the wheels rolled about the bike's way in this step: the rider goes along with a corkscrew or the wall of a pipe. */
function surfaceRoll({ wheels: { front, rear } }) {
  if (!front.on && !rear.on) return 0;
  const a = front.on ? front.bend.dot(way) : 0, b = rear.on ? rear.bend.dot(way) : 0;
  return front.on && rear.on ? (a + b) / 2 : a + b;
}

/** Suspension contact of one wheel. Over-travel is resolved on the spot, so nothing sinks through. */
function probe(bike, wheel, isFront, T, dt) {
  const { pos, vel, w } = bike, previous = wheel.compression, packed = min(1, bike.sim.packed / T.packTime * 2) * (isFront ? 1 - bike.throttle * max(0, -bike.rider) : 1); // on the gas with the body back the front comes up all the same
  hubOffset(bike, isFront, previous, T, wheel.pos).add(pos);
  contact(wheel.pos.x, wheel.pos.y, wheel.pos.z, c);
  // Not the contact normal: that turns round an edge as the wheel rolls over it, which must not take the bike along.
  if (c.on) { tmp.set(c.fx, c.fy, c.fz); if (c.on === wheel.on) wheel.bend.crossVectors(wheel.face, tmp); else wheel.bend.set(0, 0, 0); wheel.face.copy(tmp); } else wheel.bend.set(0, 0, 0);
  const cn = wheel.n.set(c.x, c.y, c.z), low = lowest(wheel.pos);
  // A leaned round-profile tire stands on its shoulder, a little lower than the full radius.
  const radius = (WHEEL_RADIUS - CROWN) * sqrt(max(0, 1 - bike.R.dot(cn) ** 2)) + CROWN;
  // With the bike on end the strut lies flat and could not carry it: let it give a little towards the ground anyway.
  const upright = strut.dot(cn), along = max(0.2, upright), give = (along - upright) * (previous - T.suspensionSag);
  wheel.pos.addScaledVector(cn, give);
  let compression = previous + (radius - c.d - give + (wheel.soil && T.soilRough * wheel.soil * uneven(wheel.pos.x, wheel.pos.z))) / along;
  wheel.grounded = compression > 0;
  wheel.on = wheel.grounded ? c.on : null;
  if (!wheel.grounded) {
    wheel.compression = max(0, previous - 6 * dt);
    wheel.N = wheel.slip = wheel.deep = wheel.soil = wheel.turf = 0; wheel.slope = false;
    return;
  }
  soak(wheel, low && c.y === 1, vel.length(), T, dt);
  wheel.slope = low && c.y !== 1;
  if (COVERED) dig(wheel, low, vel.length(), T, dt);
  wheel.arm.copy(wheel.pos).sub(pos).addScaledVector(cn, -radius);
  const pivot = tmp.crossVectors(wheel.arm, cn);
  let closing = -(vel.dot(cn) + pivot.dot(w));
  wheel.impact = max(0, -vel.dot(cn));
  if (compression > SUSPENSION_TRAVEL) {
    pos.addScaledVector(cn, (compression - SUSPENSION_TRAVEL) * along);
    compression = SUSPENSION_TRAVEL;
    if (closing > 0) { // bottomed out: the rest of the impact goes straight into the chassis and the rider's legs
      const impulse = closing / (1 + pivot.lengthSq() / PITCH_INERTIA);
      vel.addScaledVector(cn, impulse);
      bike.sim.slam += impulse * (isFront && !bike.wheels.rear.grounded ? T.arms : 1);
      if (bike.grounded) {
        S.crossVectors(bike.F, cn).normalize();
        bike.rates.pitch += impulse * pivot.dot(S) / PITCH_INERTIA;
      }
      closing = 0;
    }
  }
  const deep = max(0, compression / SUSPENSION_TRAVEL - 0.65) / 0.35;
  const damping = max(1, 0.6 / along) * (closing > 0 ? T.compressionDamping * closing / (1 + closing / 12) : T.reboundDamping * (1 + T.packDamping * packed) * closing);
  wheel.N = max(0, T.gravity / 2 / T.suspensionSag * compression + damping + T.bumpStop * deep * deep * (closing > 0 ? 1 : 0.35 * (1 - packed)));
  wheel.compression = compression;
}

/** Whether the surface `contact` found below p is the bare ground. */
const lowest = (p) => !c.on && (HILLY ? abs((p.y - rise(p.x, p.z)) / hypot(1, hypot(hill.x, hill.z)) - c.d) < 0.02 : c.y === 1 && abs(p.y - c.d) < 0.02);
/** What the ground is made of under a tire, and how much of it the tire carries on. */
function dig(wheel, low, speed, T, dt) {
  const { soil, turf } = cover(wheel.pos.x, wheel.pos.z);
  wheel.soil = low ? soil : 0; wheel.turf = low ? turf : 0;
  wheel.mud = max(wheel.soil, 0.5 * wheel.turf, wheel.mud * (1 - min(1, dt * speed / T.cleanWay)));
  if (wheel.mud < 0.01) wheel.mud = 0;
}
/** The bumps of ridden dirt, -1 to 1. */
const uneven = (x, z) => (sin(2.1 * x + 1.3 * z) + sin(3.7 * z - 1.9 * x + 1) + sin(4.3 * x + 0.7 * z + 2)) / 3;
/** Water gets on a tire at once, and off again as it rolls. low: it stands on the level ground of the lot, for ramps, pads and the park rise out of the wet. */
function soak(wheel, low, speed, T, dt) {
  const level = low ? wetness(wheel.pos.x, wheel.pos.z) : -1, film = smoothstep(level, -0.5, 0.05);
  wheel.deep = smoothstep(level, -0.05, 0.6);
  wheel.wet = max(film, wheel.wet * (1 - min(1, dt * (1 / T.dryTime + speed / T.dryWay))));
  if (wheel.wet < 0.01) wheel.wet = 0;
}
/** Share of its grip a tire has left. */
const gripLeft = ({ wet, deep, soil, turf, mud }, speed, T) => (1 - (1 - T.wetGrip) * wet) * (1 - T.planing * deep * smoothstep(speed, T.planeFrom, T.planeFull)) * (1 - (1 - T.soilGrip) * soil - (1 - T.turfGrip) * turf - T.mudSlip * mud * (1 - soil - turf));

const redline = (gear, T) => GEAR_TOP[gear - 1] * T.topSpeed * OVERREV;
const driveCurve = (rpm) => (rpm > 1.02 ? 0 : 0.7 + 1.1 * rpm - 0.8 * rpm * rpm);

/** Automatic gearbox plus the A-button clutch. Returns the drive asked of the rear tire. */
function engine(bike, T, speed, dt) {
  const { sim } = bike, wheelRpm = abs(sim.wheelSpeed) / redline(bike.gear, T), engaged = 1 - inp.clutch, road = abs(speed);
  sim.shift = max(0, sim.shift - dt);
  if (bike.grounded && sim.shift === 0) {
    if (bike.gear < 5 && road / redline(bike.gear, T) > 0.93) { bike.gear++; sim.shift = 0.1; }
    else if (bike.gear > 1 && bike.loose < 0.15 && road / redline(bike.gear - 1, T) < 0.7) { bike.gear--; sim.shift = 0.1; }
  }
  // Revving against the clutch stores flywheel energy; letting go spends it in about a quarter of a second.
  const held = inp.clutch > 0.5;
  sim.flywheel += ((held ? bike.throttle : 0) - sim.flywheel) * min(1, (held ? 8 : 5) * dt);
  sim.kick = engaged * T.clutchKick * sim.flywheel * sqrt(bike.throttle) * GEAR_TOP[0] / GEAR_TOP[bike.gear - 1];
  const revs = max(0.15, (0.15 + 0.85 * bike.throttle) * inp.clutch + min(1, wheelRpm) * engaged);
  sim.clutch = inp.clutch; // for the ear alone, as are the revs: a free engine shoots up and takes its time to come down
  bike.rpm += (revs - bike.rpm) * min(1, (8 + inp.clutch * (revs > bike.rpm ? 4 : -5)) * dt);
  const push = T.enginePower * GEAR_TOP[0] / GEAR_TOP[bike.gear - 1] * driveCurve(max(wheelRpm, 0.35));
  const coast = T.engineBrake * GEAR_TOP[0] / GEAR_TOP[bike.gear - 1] * min(1, wheelRpm) * (1 - min(1, bike.throttle * 6)) * clamp(speed, -1, 1);
  return engaged * (push * bike.throttle * (sim.shift > 0 ? 0.5 : 1) - coast) + T.clutchPush * sim.kick;
}

function ground(bike, T, riderMove, bodyMove, dt) {
  const { pos, vel, rates, sim, wheels: { front, rear } } = bike, g = T.gravity;
  bike.grounded = true;
  bike.air = null;
  if (front.grounded) front.t.crossVectors(front.n, S).normalize();
  if (rear.grounded) rear.t.crossVectors(rear.n, S).normalize();
  const lead = rear.grounded ? rear : front, before = bike.loose, press = helped(bike, T);
  const v = vel.dot(lead.t), side = vel.dot(S), speed = abs(v), flat = hypot(v, side);
  const onRear = !front.grounded, onFront = !rear.grounded, pitch = bike.pitch, leaned = abs(bike.lean), wetRear = gripLeft(rear, flat, T), wetFront = gripLeft(front, flat, T);

  let drive = engine(bike, T, v, dt), frontForce = inp.front * T.frontBrake, rearForce = inp.rear * T.rearBrake;
  // At walking pace, with the gas shut, the rider can put a foot down. It holds the bike back, and until it is up again there is no gas.
  const foot = T.footLean * max(0, 1 - 2 * inp.throttle) * (1 - smoothstep(flat, 1, T.footSpeed)); // the lean it holds
  sim.foot = max(0, sim.foot - dt);
  if (sim.foot > 0) drive = min(drive, 0);
  // At a standstill, letting go of the front brake and pulling it again walks the bike backwards.
  if (v > 0.8 || v < (sim.reverse ? -2 : -0.8) || inp.throttle > 0.05) { sim.reverse = false; sim.freshBrake = false; }
  else if (inp.front < 0.1) { sim.freshBrake = true; sim.reverse = false; }
  else if (sim.freshBrake) sim.reverse = true;
  if (sim.reverse) {
    drive = clamp((-1.6 * inp.front - v) * 4, -3, 3);
    frontForce = 0;
  } else if ((sim.foot > 0 || (inp.throttle < 0.05 && v < 0.5)) && v > -1.5 && rear.grounded && n.y > 0.97) rearForce = max(rearForce, 3); // feet down
  const most = 0.5 * speed / dt; // never brake past a standstill
  frontForce = min(frontForce, onFront ? 0.5 * flat / dt : most) * sign(v);
  rearForce = min(rearForce + ROLLING, most) * sign(v);

  // ---- steering: bars at walking pace, lean at speed ----
  // In the bends of the park, in a dip and on a crest the bike weighs more, or less, than on the level, and turns as much tighter for the same lean.
  // Walls and slopes pull it downhill as well: too slow to press itself against them, it has to stand up straight on them, which costs the grip.
  const park = front.on || rear.on || front.slope || rear.slope || n.y < 0.97, slope = park ? T.wallPull * g * S.y : 0, weight = park ? clamp(front.N + rear.N, 0.3 * g, 6 * g) : g, down = sim.load += (weight - sim.load) * (weight === g ? 1 : min(1, T.loadEase * dt));
  const tight = tan(T.steerLock) / WHEELBASE, curvature = inp.steer / hypot(1 / tight, v * v / (down * tan(T.maxLean)));
  // On the rear wheel the bike pivots on that tire: steered it comes round slowly, leaned into the turn as well it swings.
  const stick = sign(inp.steer) * sqrt(abs(inp.steer)), tilted = (1 - press) * (onFront ? smoothstep(-pitch, 0.1, 0.35) * max(smoothstep(inp.front, 0, 0.2), smoothstep(sim.solo, 0.3, 0.8)) : onRear ? smoothstep(pitch, 0.15, 0.45) : 0);
  const eager = T.lazySpin + (1 - T.lazySpin) * smoothstep((bike.lean + T.hipThrow * bike.sway) * sign(stick), 0, T.spinLean);
  const quickest = min(T.wheelieSpin, T.pivotGrip * T.grip * wetRear * g / max(flat, 1)), pivot = tilted * stick * eager * quickest;
  // On the rear wheel the lean turns it: a wide bend at speed, a small circle at walking pace, where steering stands it up and letting go drops it in.
  const rolls = onRear ? tilted * (1 - min(1, 2 * sim.carry)) : 0, slow = rolls * (1 - smoothstep(flat, T.circleFrom, T.circleFull)), swings = smoothstep(flat, T.circleFrom, T.circleFull) * (1 - smoothstep(flat, T.circleFull, T.circleFast)), steerIn = inp.steer * sign(bike.lean);
  const circle = clamp(g * tan(clamp(bike.lean, -1.1, 1.1)) / max(flat, 1) * (T.circleLean + T.circleSteer * steerIn) + T.lazySpin * stick * quickest * (1 - smoothstep(leaned, 0, 0.2)), -T.wheelieSpin, T.wheelieSpin);
  if (rear.grounded && sim.swung > 0.5 && flat > 3 && abs(atan2(side, v)) > 0.55) return crash(bike, 'highside'); // the rear set down crossways, as after a jump
  // Half a turn on the front wheel, then its momentum helps the wheelie round.
  sim.swung = onFront && !press ? sim.swung + abs(rates.turn) * dt : 0;
  sim.carry = sim.swung > 1.5 ? T.swingCarry : max(0, sim.carry - dt);
  const inside = bike.sway * sign(stick);
  const fast = speed / (speed + 5);
  const backwards = v < 0 && abs(side) < -v;
  const slide = flat < 1.5 ? 0 : backwards ? atan2(side, -v) : atan2(-side, v); // > 0: the nose points right of the travel direction
  bike.slide = slide;
  const tipped = clamp(bike.lean / 0.3, -1, 1), into = bike.sway * (tipped + (1 - abs(tipped)) * clamp(slide / 0.3, -1, 1)), hang = 1 + max(0, into) * T.hangIn * (1 - front.soil); // the rider's body into the corner, or outside it; hardly leaned, the slide tells which way it goes
  const tips = T.bodyLean * bike.sway * abs(inp.steer) * min(1, speed / 4); // on both wheels the body pulls the bike over, or up, while the hands hold the bars turned
  let wanted = (1 - fast) * v * curvature * (1 + T.bodySteer * into) + (backwards ? -1 : 1) * (fast * down * tan(clamp(bike.lean, -1.1, 1.1)) - fast * slope) / max(speed, 3);
  const aside = clamp(bike.lean / (0.35 * (1 - T.driftStand * bike.loose)), -1, 1); // which way the drift goes; stick centred, it straightens
  // Fast, a sliding bike swings back in line with its travel. Slow, the tires stop the sideways motion first and it leaves the way it points.
  const swift = smoothstep(flat, T.alignFrom, T.alignFull), off = bike.loose > 0.05 ? T.driftTurn * (T.driftAngle * bike.loose * aside - slide) : -5 * (slide - clamp(slide, -0.12, 0.12));
  wanted += off * slide < 0 ? off * swift : off;

  // ---- tires ----
  // Each tire gives as much grip as it carries weight, lengthways and sideways together. In balance the push of the road goes through the centre of
  // mass, so the lean alone says which share of it the corner takes, on both tires alike.
  const rubber = T.grip * max(1, hang), spare = T.grip * (1 + max(0, into) * T.hangGas * (1 - rear.soil)), risky = smoothstep(leaned, 0.2, 0.6); // spare: the grip that counts for the gas and the rear brake; risky: how readily a tire lets go at this lean
  const corner = min(1, tan(min(leaned - max(0, tips * sign(bike.lean)), 1.2)) / spare); // what the body inside tips the bike further costs no grip
  const slideGrip = T.slideGrip + (T.leanSlideGrip - T.slideGrip) * risky, falls = 1 - T.soilEven * (rear.soil + rear.turf); // falls: how much of what a sliding rear loses on asphalt it loses here
  const share = (s, lost = 1) => (s > 1 ? (1 + (slideGrip - 1) * lost * min(1, (s - 1) * 2)) / s : 1);
  const sideSlip = (w) => clamp(-(side + rates.turn * w.arm.dot(w.t)) / ((speed + 1.2) * T.slipAngle), -1.2, 1.2);
  let rearSide = 0, frontSide = 0, donut = 0, settles = 2, snap = 0;
  vel.multiplyScalar(1 - (T.waterDrag * (front.deep + rear.deep) * flat + (T.soilDrag * (front.soil + rear.soil) + T.turfDrag * (front.turf + rear.turf)) / (2 * max(flat, 1))) * dt);
  sim.overDrive = 0;
  // Full throttle lights the rear tire up when the front brake holds the bike, or when it is steered hard without weight on the back.
  // It keeps smoking until the throttle closes or the bike runs away.
  const askew = smoothstep(abs(inp.steer), 0.4, 0.7) * (1 - smoothstep(-bike.rider, 0.1, 0.3));
  const held = smoothstep(inp.front, 0.05, 0.2);
  const lit = (1 - inp.clutch) * smoothstep(inp.throttle, 0.5, 0.85) * max((sim.burn > 0.5 ? 1 : held) * (1 - smoothstep(flat, 7, 11)), askew * (1 - smoothstep(flat, 6, 9.5)));
  sim.burn += ((front.grounded && rear.grounded ? lit : 0) - sim.burn) * min(1, 20 * dt);
  if (rear.grounded) {
    const limit = max(rubber * rear.N * wetRear, 1e-3) * (1 - (1 - T.burnGrip) * sim.burn);
    const leanDrive = T.leanDrive + (T.fastLeanDrive - T.leanDrive) * smoothstep(speed, 10, 20);
    const lengthways = 1.1 * limit * spare / rubber * (1 - (1 - leanDrive) * risky);
    const sx = (drive - rearForce) / lengthways;
    const sy = sideSlip(rear);
    const load = hypot(sx, corner / wetRear) * (1 + T.slideHold * falls * bike.loose), over = max(0, load - 1);
    const pull = sx * lengthways, gives = lengthways + (1.1 * limit - lengthways) * (1 - min(1, 3 * over)), k = share(hypot(pull / gives, sy), falls); // up to where it begins to spin or lock, the tire has all its grip lengthways
    const locked = sx < 0, asked = atan(v * v * abs(curvature) / down); // the lean the stick asks for
    const risk = max(locked ? smoothstep(leaned, 0.1, 0.3) : risky, min(1, 1.7 * abs(slide)) * swift, sim.burn * abs(stick));
    // Hanging fully in, the rider holds the slide where the throttle puts it; the less lean the stick asks for, the more throttle that takes.
    const power = T.gasSlide * max(0, bike.throttle * (1 - inp.clutch) * min(1, tan(asked) / tan(T.maxLean)) - T.gasFrom) * risk, hung = locked || !power ? 0 : smoothstep(into, 0.6, 0.8);
    rearSide = sy * k * limit * (1 - min(0.6, T.gasGrip * hung * max(0, T.driftAngle * bike.loose - abs(slide)))); // or the front, at its own limit, could not turn the bike into the slide
    push(bike, rear, pull * k, rearSide, T, dt);
    sim.overDrive = sx;
    rear.slip = clamp(max(over, abs(slide) * 1.5 - 0.2) * min(1, speed + abs(sx)), 0, 1);
    rear.near = smoothstep(load, 0.8, 1);
    // Gas or brake let go while the rear hangs far out at speed: once the wheel rolls again it grips, and the push from the side stands the bike up. Some gas, or the body into the turn, stops that.
    snap = (1 - press) * T.snap * falls * max(0, abs(side) - T.snapFrom) * (1 - smoothstep(bike.throttle * (1 - inp.clutch), 0.05, 0.25)) * (1 - smoothstep(-sx, 0.3, 0.6)) * (1 - smoothstep(abs(sim.wheelSpeed - v), 0.2 * speed, 0.5 * speed)) * (1 - max(0, into)) * smoothstep(leaned, 0, 0.2);
    if (snap && abs(slide) > 0.3 && leaned < 0.16) return crash(bike, 'highside');
    if (front.grounded) donut = held * clamp(sx - 1, 0, 1) * (1 - smoothstep(flat, 4, 7)); // brake off, the slide drives out instead
    // Once it slides it keeps stepping out, until less throttle or brake, or the rider's body into the turn, brings it back.
    const sliding = smoothstep(over, T.looseFrom, T.looseFull) * risk;
    // How far stick and body lean it at this speed, however far round it is by now. Hanging in at full stick, on dirt or fast, nothing catches a rear locked by the brake.
    const laid = inp.rear > 0.3 ? atan(flat * flat * abs(inp.steer) / hypot(1 / tight, flat * flat / (down * tan(T.maxLean))) / down) + max(0, tips * sign(bike.lean)) + 0.1 * rear.soil : 0;
    const gone = laid && max(smoothstep(laid, T.skidFrom, T.skidFull) * smoothstep(flat, 4, 7.5), smoothstep(asked, 0.7, 0.85) * smoothstep(flat, 12, 17));
    const skid = 0.35 + 0.35 * smoothstep(asked, 0.25, 0.65) + 0.6 * gone - 0.4 * into * (1 - gone); // where it settles: beyond 1 it goes down
    if (locked) settles = skid; else settles += (power - settles) * hung;
    const grows = locked ? T.skidRate * (1 + 0.2 * gone) * clamp(2 * (skid - bike.loose), 0, 1) : T.looseRate / wetRear * (1 - 0.5 * donut) * (1 - T.soilSoft * (rear.soil + rear.turf));
    const free = grows * sliding - (T.looseCatch + (T.spinCatch - T.looseCatch) * sliding) * bike.loose - T.bodyCatch * max(0, into) * (1 - gone);
    bike.loose += (free + ((power > bike.loose ? T.gasRate : T.gasCatch) * (power - bike.loose) - free) * hung) * dt;
    bike.loose = clamp(bike.loose, 0, 2 - 1.4 * press); // it hardly presses on a wall this steep: any tire would slide away
    if (bike.loose > 1 && leaned > 0.2) return crash(bike, 'lowside');
    bike.loose = min(1, bike.loose); // nearly upright it only slides: there is nothing to slide out from under
  } else {
    rear.slip = rear.near = 0;
    bike.loose = max(0, bike.loose - 3 * dt);
  }
  let flung = 0;
  if (onFront) {
    // What the tire gives turns the bike, and nothing else does. The wheel rolls the way it travels, as far as the bars turn; beyond their lock it is
    // dragged along sideways. Brake and drag pull against the travel: ahead of the centre of mass, they swing the bike round, the more the further it has turned.
    const limit = max(T.grip * front.N * wetFront, 1e-3), reach = front.arm.dot(way), across = side + rates.turn * reach, roll = hypot(v, across), c0 = v / max(roll, 0.01), s0 = -across / max(roll, 0.01);
    const dragged = smoothstep(atan2(abs(across), abs(v)), T.steerLock, T.steerLock + 0.3), brake = abs(frontForce);
    const back = min(brake > 1.1 * limit ? limit * T.slideGrip : brake + (limit - min(limit, brake)) * dragged, 0.2 * roll / dt);
    const steer = stick * min(T.stoppieSteer, T.barRate * roll, sqrt(max(0, limit * limit - back * back))) * (1 - dragged);
    frontSide = steer * abs(c0);
    push(bike, front, -back * c0 + steer * s0 * sign(c0), back * s0 + frontSide, T, dt);
    flung = back * s0 * -front.arm.dot(n) / (0.1 + front.arm.dot(n) ** 2);
    rates.turn += (back * s0 + frontSide) * reach / YAW_INERTIA * dt;
    front.slip = clamp(max(dragged * min(1, roll), brake / (1.1 * limit) - 1), 0, 1); front.near = smoothstep(brake / (1.1 * limit), 0.8, 1);
    bike.tuck = max(0, bike.tuck - 3 * dt);
  } else if (front.grounded) {
    const limit = max(rubber * front.N * wetFront, 1e-3), sideLimit = rubber * max(front.N, 0.1 * g) * wetFront; // a light front still steers a little
    const even = rear.N > 1e-3 ? rearSide * front.N / rear.N : 0; // what it has to push sideways to turn with the rear
    const lengthways = 1.1 * limit * (1 - (1 - T.leanBrake) * risky), sx = -frontForce / lengthways;
    // Rolling, it steers the bike. Under a donut it is the pivot, and holds its place.
    const steer = clamp((even + YAW_INERTIA / HALF * 12 * (wanted - rates.turn)) / sideLimit, -1, 1);
    const sy = steer + (sideSlip(front) - steer) * donut, k = share(hypot(sx, sy)), force = frontSide = sy * k * sideLimit;
    // Steered, it pushes square to itself and not to the frame: that holds the bike back by as much as the sideways push would speed it up.
    const holds = (1 - donut) * max(0, force * (side + rates.turn * front.arm.dot(front.t))) / max(speed, 1) * sign(v);
    push(bike, front, sx * k * lengthways - holds, force, T, dt);
    rates.turn += (1 - donut) * (force - even) * HALF / YAW_INERTIA * dt + donut * (T.donutSpin * stick * clamp(T.lazyDonut + (1 - T.lazyDonut) * inside, 0, 1) - rates.turn) * 6 * dt;
    // Only the turn the rider asks for counts, not the fold of a front that is going: off the brake, or with less stick, it grips again.
    const asks = min(corner, abs(v * v * curvature + slope) / down / rubber), load = hypot(sx, asks / wetFront), over = max(0, load - 1);
    front.slip = clamp(over, 0, 1); front.near = smoothstep(load, 0.8, 1);
    // On water a locked front goes away even upright.
    bike.tuck += (over ? (T.tuckRate * (1 - T.soilSoft * (front.soil + front.turf)) * min(over, 1) + T.soilTuck * front.soil * max(0, asks / wetFront - 1)) * max(risky, 1 - wetFront) : -T.tuckCatch * bike.tuck) * dt;
    rates.lean += sign(bike.lean) * 25 * bike.tuck * dt; // the bike folds under
    if (bike.tuck > 1) { if (leaned > foot) return crash(bike, 'lowside'); bike.tuck = 0; dab(bike, T); }
  } else {
    front.slip = front.near = 0;
    bike.tuck = max(0, bike.tuck - 3 * dt);
  }
  if (bike.loose > 0.05 && flat > 1.5) {
    // In a slide the front wheel is countersteered: it pushes square to the direction of travel and does not slow the bike.
    // The spinning rear also drags less than a skidding one, which lets a drift carry its speed.
    const travel = park ? flat : hypot(vel.x, vel.z), along = (park ? side : vel.x * S.x + vel.z * S.z) / travel;
    const drag = swift * (min(0, frontSide * along) + (1 - T.scrub) * min(0, rearSide * along));
    if (park) vel.addScaledVector(lead.t, -drag * v / travel * dt).addScaledVector(S, -drag * side / travel * dt);
    else { vel.x -= drag * vel.x / travel * dt; vel.z -= drag * vel.z / travel * dt; }
  }
  if (onFront) rates.turn += T.hipFlick * bodyMove + (1 - tilted) * (0.7 * wanted - rates.turn) * min(1, 9 * dt);
  if (onRear) rates.turn += (tilted * (pivot + (circle - pivot) * rolls * (1 - abs(stick) * swings)) + (1 - tilted) * 0.7 * wanted - rates.turn) * min(1, 9 * dt);
  // ---- lean ----
  // On both wheels the steering sets it. On one, the bike is a slow inverted pendulum: gravity takes it over, the tire turning it throws it
  // to the outside, and the rider's body pulls it to its own side. The rider holds small errors on their own, for a while.
  if (front.grounded && rear.grounded && sim.solo > 0.2 && !sim.carry) { // back on both, too slow to ride out of the lean: a foot down, or it falls over
    const holds = T.bodyHold + atan((flat + T.standTime * max(0, drive) * (1 - inp.rear)) ** 2 * tight / g);
    if (leaned + T.footStop * max(0, rates.lean * sign(bike.lean)) > holds + foot) return crash(bike, 'tipped over');
    if (leaned > holds) dab(bike, T);
  }
  sim.solo = (onRear || onFront) && press < 0.5 ? sim.solo + dt : 0;
  const stands = 1 - T.driftStand * bike.loose, asks = atan((v * v * curvature + slope) / down) * stands, far = max(abs(asks), T.leanMost);
  const leanTarget = clamp(asks + tips * stands, -far, far), hold = T.tipHold * (1 - smoothstep(sim.solo, 1, 3));
  // Steering into the fall alone hardly catches it: the push of the tire holds the bike up only with the rider's body on that side too.
  const thrown = (rearSide + frontSide) / g * cos(bike.lean), caught = thrown * bike.lean > 0 ? T.steerCatch + (1 - T.steerCatch) * max(smoothstep(bike.sway * sign(bike.lean), 0, 0.3), slow * smoothstep(steerIn, 0.1, 0.4)) : 1;
  const topple = T.tipSpeed ** 2 * (sin(bike.lean - atan(slope / down)) - thrown * caught) + T.bodyPull * (1 - (1 - T.slowBody) * slow) * bike.sway + (bike.scrape ? T.tailSteer * inp.steer : 0) + T.wobble * sin(lead.spin * 0.08)
    - flung - (T.tipDamping + T.gyro * smoothstep(flat, T.gyroFrom, T.gyroFull) + T.slowTip * slow) * rates.lean - clamp(60 * bike.lean + 14 * rates.lean, -hold, hold);
  const lift = T.leanSpeed * (sim.foot > 0 ? 0.4 : 1); // pushed up with a foot it rises slower than ridden up
  rates.lean -= sign(bike.lean) * snap * dt;
  rates.lean += ((1 - tilted) * (lift ** 2 * (leanTarget - bike.lean) - 2 * lift * rates.lean) + tilted * topple) * dt;
  pos.addScaledVector(tmp.crossVectors(lead.arm, way), tilted * rates.lean * dt); // it tips over about the tire, not about its middle
  if (tilted > 0.5 && abs(bike.lean) > T.tipFall) return crash(bike, 'tipped over');
  const bars = speed > 0.5 ? atan(WHEELBASE * wanted / max(speed, 1)) * sign(v) - slide : inp.steer * T.steerLock;
  bike.steerAngle += (clamp(bars, -T.steerLock, T.steerLock) - bike.steerAngle) * min(1, 15 * dt);

  // ---- pitch ----
  // On a ramp the wheels hold what a throw of the body would turn: it stays in the arms for a moment, and turns the bike once it is in the air.
  const steep = rear.grounded && rear.n.y < 0.97, lip = (front.grounded ? front : rear).n.y < 0.97;
  if (!lip) rates.pitch -= T.riderPull * riderMove;
  sim.pull *= 1 - dt / T.pullTime;
  sim.fore = max(bike.rider, sim.fore * (1 - dt / T.pullTime)); // how far forward the body was a moment ago
  if (lip) sim.pull -= (riderMove < 0 ? T.lipPull : T.lipPush) * riderMove;
  // Weight forward winds up the front, for a moment. Thrown back out of that, the rider pulls it up for as long as they stay back, the faster the bike the slower.
  // Not in a wheelie or a stoppie, where the player balances with the body, nor on a ramp, where it would speed up a flip.
  sim.wound = rear.grounded && rear.n.y > 0.97 ? max(0, front.grounded ? bike.rider : 0, sim.wound - dt / T.heaveTime) : 0;
  if (pitch > 0.45) sim.wound = sim.heave = 0; // from here on body and throttle carry it
  sim.heave = bike.rider < -0.25 && rear.grounded && rear.n.y > 0.97 ? max(sim.heave, min(1, 3 * sim.wound) * smoothstep(v, 1, 2)) : 0; // a standing bike only rocks
  sim.heaved = sim.heave > 0 || (sim.heaved && onRear);
  const rise = T.heave / (1 + speed / T.heaveSpeed);
  if (sim.heave > 0) { // about the rear tire, which rolls on under the bike: it costs no speed
    const by = max(0, rise * sim.heave * min(1, -1.5 * bike.rider) - rates.pitch);
    rates.pitch += by;
    vel.addScaledVector(rear.n, by * tmp2.crossVectors(rear.arm, S).dot(rear.n));
  }
  // In a slow wheelie the same throw the other way, from all the way back to forward, springs the bike off its rear wheel, once. The rear brake
  // has to hold that wheel, or it would only roll away under the bike.
  // Well past the middle: quick moves of the body that only balance the wheelie do not count.
  sim.cocked = onRear && rear.n.y > 0.97 ? max(bike.rider < -0.8 && pitch > 0.3 ? 1 : 0, sim.cocked - dt / T.hopTime) : 0;
  if (sim.cocked > 0 && bike.rider > 0.4 && inp.rear > 0.4) {
    vel.addScaledVector(rear.n, T.hop * min(1, 2 * sim.cocked) * (1 - smoothstep(flat, T.hopFrom, T.hopTo)));
    sim.cocked = 0;
  }
  if (onRear || onFront) rates.pitch -= press * (T.wallPress * pitch + T.wallCalm * rates.pitch) * dt;
  if (rear.grounded && !steep) rates.pitch += T.clutchTwist * sim.kick * dt;
  const pulls = 1 - inp.clutch * (1 - smoothstep(speed, 0, 1)); // standing still with the clutch in, the throttle lifts nothing
  if (rear.grounded) swing(bike, rear, T.noseLift * pulls * bike.throttle * max(0, -bike.rider) * (1 - smoothstep(pitch, 0.25, 0.5)) * (1 - smoothstep(speed, 4, 7)) * dt);
  if (front.grounded && speed > 0.8) rates.pitch -= T.tailLift * inp.front * max(0, bike.rider) * (1 - smoothstep(-pitch, 0.25, 0.5)) * (1 - smoothstep(speed, 4, 7)) * dt;
  if (onRear || onFront) {
    // Near the balance point part of the tipping torque is cancelled, so there is time to react. The body moves that point.
    // Past it with the throttle shut, at speed, or at a standstill, the rider pushes the front back down. At walking pace the rear brake has to do that.
    const calm = onRear ? 1 - smoothstep(flat, 4, 7) : 0, near = smoothstep(abs(pitch), 0.35, 0.8), shut = max(1 - smoothstep(flat, 0.6, 1.2), (1 - smoothstep(bike.throttle, 0, 0.12)) * smoothstep(flat, 5, 9));
    const along = vel.dot(lead.t);
    swing(bike, lead, -(T.balanceAssist * near * tipping(lead, g) + (T.balanceDamping + T.slowDamping * calm) * (0.3 + 0.7 * near) * rates.pitch + (onFront ? T.noseBody : T.bodyPitch) * tilted * bike.rider + T.pushDown * shut * smoothstep(pitch, 0.85, 1.2)) * dt);
    if (bike.scrape) vel.addScaledVector(lead.t, along - vel.dot(lead.t)); // propped up on its tail, the rider's weight does not roll it along
    if (onFront) swing(bike, lead, rates.turn ** 2 * front.arm.dot(way) * -front.arm.dot(n) / (PITCH_INERTIA + front.arm.lengthSq()) * dt); // the turn throws the rear wheel out and down
    const over = 2.2 - 0.9 * smoothstep(abs(pitch), 0.7, 1.1); // past the balance point it goes over slowly enough to catch
    if (!sim.packed) rates.pitch = clamp(rates.pitch, onRear ? -2.8 : -over, onRear ? (sim.heaved ? min(over, rise) : over) : 2.2);
  } else rates.pitch -= T.pitchDamping * rates.pitch * dt;
  bike.scrape = onRear && pitch > 0.9 && scrapeTail(bike, T, v, dt);
  sim.folded = onRear ? clamp(sim.folded + (bike.scrape ? clamp(6 * (bike.throttle - 0.15 - 1.4 * max(0, bike.rider)), -1, 1) : -1) * dt / T.tailFold, 0, 1) : 0;

  // ---- wheels ----
  const lockedFront = front.grounded && front.slip > 0.1 && inp.front > 0.3, top = redline(bike.gear, T);
  const locks = v < 0 && -rearForce > drive ? sim.overDrive > 1 : sim.overDrive < -1; // rolling back, the brake pushes the way the throttle does
  const spin = locks ? -v : sim.overDrive > 1 && !(v < 0 && -rearForce > drive) ? min((sim.overDrive - 1) * 12, max(0, top - v)) : 0;
  sim.wheelSpeed += (v + spin - sim.wheelSpeed) * min(1, (spin > 0 && v + spin > sim.wheelSpeed ? T.spinUp : 20) * dt);
  rear.speed = sim.wheelSpeed;
  front.speed = lockedFront ? 0 : v;
  spinWheels(bike, dt);
  bike.speed = v;
  bike.wheelie = onRear && pitch > 0.12 && flat > 0.5;
  bike.stoppie = onFront && pitch < -0.08 && (flat > 0.3 || abs(rates.turn) > 1);
  // Each warning looks a little ahead (sideways at what the body is about to do, too), so there is time to react, earliest in a stoppie, which falls fastest, and it goes once the bike is on its way back.
  const ahead = pitch + 0.3 * rates.pitch;
  warn(bike, tilted * clamp((bike.lean - T.circleCalm * slow * smoothstep(steerIn, 0.1, 0.4) * smoothstep(leaned, 0.1, 0.4) * sign(stick) + 0.5 * rates.lean + (onFront ? 0.08 : 0.04) * T.bodyPull * bike.sway) / T.tipFall, -1, 1), onRear ? max(min(1, 1.6 * sim.folded), bike.scrape ? 0 : clamp((ahead - 1.1) / (LOOP_OUT - 1.1), 0, 1)) : 0, // the fender carries it until it folds
    onFront ? clamp((-ahead - 0.6) / (OVER_BARS - 0.6), 0, 1) : 0, smoothstep(leaned, 0.12, 0.2) * clamp((min(settles, bike.loose + 0.5 * (bike.loose - before) / dt) - 0.7) / 0.6, 0, 1), dt); // a slide that no longer grows is a drift, and nearly upright it cannot fall
  if (pitch > LOOP_OUT) crash(bike, 'looped out');
  else if (pitch < -OVER_BARS) crash(bike, 'over the bars');
}

/** How much the rider helps, 0..1: on the high wall, and until the bike is down from it. Not with the body thrown all the way forward or back: that is a flip. */
function helped({ sim, rider, wheels: { front, rear } }, T) {
  if (front.grounded || rear.grounded) sim.wall = (rear.on ?? front.on)?.name === 'wall' ? smoothstep(-n.y, -T.wallFrom, -T.wallFull) : 0;
  if (!sim.wall) sim.round = 0; else if (abs(inp.steer) > 0.35) sim.round = sign(inp.steer); else if (abs(inp.sway) > 0.5) sim.round = sign(inp.sway);
  return sim.wall * (1 - smoothstep(abs(rider), 0.6, 0.85));
}

/** The rider puts a foot down: seen, told, and paid for with the speed. */
function dab({ sim, events }, { footTime }) {
  if (!sim.foot) events.push({ type: 'dab' });
  sim.foot = footTime;
}

/** Eases `bike.risk` towards how close each fall is. */
function warn({ risk }, tip, loop, bars, slide, dt) {
  const ease = min(1, 20 * dt);
  risk.tip += (tip - risk.tip) * ease;
  risk.loop += (loop - risk.loop) * ease;
  risk.bars += (bars - risk.bars) * ease;
  risk.slide += (slide - risk.slide) * ease;
}

function spinWheels({ wheels: { front, rear } }, dt) {
  front.spin += front.speed / WHEEL_RADIUS * dt;
  rear.spin += rear.speed / WHEEL_RADIUS * dt;
}

/** Centre of mass including the shifted rider, relative to bike.pos. */
const shifted = (bike, T) => com.copy(bike.F).multiplyScalar(T.weightShift * bike.rider);

/** The rear fender touches down in a steep wheelie: it holds the bike up and drags. Hard throttle still folds it under. */
function scrapeTail(bike, T, v, dt) {
  const { vel, rates, sim } = bike, arm = tmp.copy(bike.U).multiplyScalar(TAIL.y).addScaledVector(bike.F, TAIL.z);
  contact(bike.pos.x + arm.x, bike.pos.y + arm.y, bike.pos.z + arm.z, c);
  if (c.d >= 0) return false;
  // It turns the bike over the rear tire, which stays on the ground and rolls: the push holds the bike up and back, never on.
  const tire = bike.wheels.rear, lever = tmp2.crossVectors(arm.sub(tire.arm), n).dot(S), closing = -rates.pitch * lever, level = tire.arm.dot(tire.t);
  const load = clamp(-T.tailSpring * c.d + T.tailDamping * closing, 0, T.tailLimit * (1 - sim.folded ** 2)), turns = load * lever / (PITCH_INERTIA + level * level) * dt;
  rates.pitch += turns;
  vel.addScaledVector(tire.n, turns * tmp2.crossVectors(tire.arm, S).dot(tire.n)).addScaledVector(tire.t, -(T.tailDrag + T.tailBite * abs(v)) * load * clamp(10 * v, -1, 1) * dt);
  return true;
}

/** Pitch acceleration by gravity about the one wheel the bike stands on. Rider weight stays out: the player steers with it. */
const tipping = (wheel, g) => g * tmp.crossVectors(wheel.arm, wheel.n).dot(S) / (PITCH_INERTIA + wheel.arm.lengthSq());

/** Pitches the bike about that wheel, so the push does not lift it off the ground. The front wheel rolls on under it: that costs no speed. On the rear wheel it can stop the bike, never roll it backwards: there is nothing to push against. */
function swing(bike, wheel, by) {
  bike.rates.pitch += by;
  tmp2.crossVectors(wheel.arm, S);
  if (wheel !== bike.wheels.rear) return void bike.vel.addScaledVector(wheel.n, by * tmp2.dot(wheel.n));
  bike.vel.addScaledVector(tmp2, by);
  const v = bike.vel.dot(wheel.t), push = by * tmp2.dot(wheel.t);
  if (v < 0 && push < 0) bike.vel.addScaledVector(wheel.t, min(-v, -push));
}

/** Applies one contact's load, lengthways and sideways force, and the pitch torque of the first two. */
function push(bike, wheel, along, across, T, dt) {
  tmp2.copy(wheel.n).multiplyScalar(wheel.N).addScaledVector(wheel.t, along);
  bike.vel.addScaledVector(tmp2, dt).addScaledVector(S, across * dt);
  tmp.copy(wheel.arm).sub(shifted(bike, T)).cross(tmp2);
  bike.rates.pitch += tmp.dot(S) / PITCH_INERTIA * dt * (wheel === bike.wheels.rear && !bike.wheels.front.grounded && wheel.n.y < 0.97 ? 1 - T.lipLegs : 1);
}

function land(bike, T) {
  const { vel, w, rates, wheels: { front, rear } } = bike;
  rates.lean = w.dot(way);
  rates.pitch = w.dot(S);
  rates.turn = -w.dot(n);
  const { airTime } = bike, turned = bike.air?.turned ?? 0;
  bike.airTime = 0;
  bike.sim.wheelSpeed = max(bike.sim.wheelSpeed, 0);
  if (airTime < 0.25) return;
  const impact = max(front.grounded ? front.impact : 0, rear.grounded ? rear.impact : 0);
  tmp.copy(vel).addScaledVector(n, -vel.dot(n));
  bike.sim.packed = T.packTime * smoothstep(impact, T.packFrom, T.packFull);
  const along = tmp.dot(tmp2.crossVectors(n, S)), drift = tmp.dot(S), fall = 2 * impact * sin(bike.lean), ahead = bike.pitch + T.landAhead * rates.pitch; // drift, fall: what throws it over, the way across a turned bike, and the drop onto a leaned one, which has twice the leverage
  if (bike.U.dot(n) < 0.2) crash(bike, bike.pitch > 0 ? 'under-rotated' : 'over the bars');
  else if (max(abs(drift), abs(fall)) > T.crooked * (bike.sim.wall ? T.wallCrooked : 1) || abs(bike.lean) > T.tipFall) crash(bike, abs(fall) > abs(drift) ? 'lowside' : 'highside');
  else if (along < -3 && !front.on && !rear.on) crash(bike, 'highside'); // down the walls of the stunt park one may come tail first, the way one went up
  else if (impact > T.noseFrom && abs(ahead) > T.noseMost) crash(bike, ahead > 0 ? 'looped out' : 'over the bars');
  else {
    rates.lean += T.twitch * (drift + fall);
    bike.events.push({ type: 'land', airTime, impact, turned });
  }
}

const flies = V(), nose = V(), turn = V(), upward = V();
/** The spin, in its own axes, that brings the wheels round to where the bike comes down from the high wall: nose first if the rider steered, or else back down the way it came. */
function homeward({ pos, vel, sim }, a, T, dt) {
  const { ref, home } = a;
  home.t = max(0, home.t - dt);
  if ((home.look -= dt) <= 0) { // where that is changes little from step to step
    home.look = 0.05; home.t = 0.02;
    while (contact(pos.x + vel.x * home.t, pos.y + (vel.y - T.gravity * home.t / 2) * home.t, pos.z + vel.z * home.t, c).d > COM_HEIGHT && home.t < 4) home.t += 0.06;
    home.n.set(c.x, c.y, c.z); home.wall = c.on?.name === 'wall';
    if (home.wall) home.t = max(home.t, (vel.y + 3) / T.gravity); // still on the way up there is time
  }
  flies.copy(vel).y -= T.gravity * home.t; flies.addScaledVector(home.n, -flies.dot(home.n));
  upward.set(0, 1, 0).applyQuaternion(ref); nose.set(0, 0, 1).applyQuaternion(ref).addScaledVector(home.n, -nose.dot(home.n));
  let yaw = atan2(tmp.crossVectors(nose, flies).dot(home.n), nose.dot(flies)); // > 0 is to the left
  if (sim.round && yaw * sim.round > 0 && abs(yaw) > 2) yaw -= sign(yaw) * 2 * PI; // round the way the rider steers
  if (home.wall && abs(yaw) > PI / 2 && !(sim.round && abs(yaw) < 0.8 * T.wallRound * home.t)) yaw -= sign(yaw) * PI; // no time for that, or not asked: tail first
  turn.crossVectors(upward, home.n).normalize().multiplyScalar(acos(clamp(upward.dot(home.n), -1, 1))).addScaledVector(home.n, yaw).divideScalar(max(0.7 * home.t, 0.1));
  return turn.multiplyScalar(min(1, T.wallRound / max(turn.length(), 1e-6))).applyQuaternion(dq.copy(ref).invert());
}

function air(bike, T, riderMove, dt) {
  const { quat, vel, sim, wheels: { front, rear } } = bike;
  bike.grounded = bike.wheelie = bike.stoppie = bike.scrape = sim.heaved = false;
  sim.wound = sim.heave = 0;
  if (!bike.air) { // `ref` is the bike without its whip, `w` its spin in its own axes, `spin` what it left the ground with, nose up > 0, with the rider in the middle: from here on only the wheels change that. `held`: how far the body was held on a low ramp without a throw, which turns nothing in the air until it is let go; `thrown`: whether it swung from front to back
    const ref = quat.clone();
    bike.air = { ref, w: bike.w.clone().applyQuaternion(ref.clone().invert()), whip: 0, whipRate: 0, whipMax: 0, turned: 0, spin: 0, trim: 0, thrown: smoothstep(sim.pull, 0.5, 1.5) * smoothstep(sim.fore, 0.1, 0.4), home: { n: V(0, 1, 0), t: 0, look: 0, wall: false }, held: bike.rider * (1 - smoothstep(abs(sim.pull), 0.5, 1.5)) * (1 - smoothstep(vel.y, T.steepFrom, T.steepFull)) };
    const rate = -bike.air.w.x, thrown = rate + sim.pull; bike.air.spin = sim.pull > 0 ? max(rate, min(thrown, T.fastest)) : min(rate, max(thrown, -T.fastest)); sim.pull = 0; // what the ramp itself gives is not limited
  }
  const a = bike.air;
  bike.airTime += dt;
  const control = smoothstep(bike.airTime, 0.04, 0.25), flat = hypot(vel.x, vel.z);
  const F = tmp.set(0, 0, 1).applyQuaternion(a.ref), upY = 1 - 2 * (a.ref.x ** 2 + a.ref.z ** 2);
  const rightY = -2 * (a.ref.x * a.ref.y + a.ref.z * a.ref.w);
  const upright = upY > 0.25 && abs(F.y) < 0.85;
  const path = clamp(0.6 * atan2(vel.y, max(flat, 3)), -0.45, 0.45);
  // Small errors only, hands off or with the body where the nose has to go: what a rider holds with it and a touch of gas or brake.
  const level = upright && abs(a.turned) < FLIPPED ? clamp(T.airSettle * (path - asin(clamp(F.y, -1, 1))) - a.spin, -T.airTrim, T.airTrim) : 0, helps = level * bike.rider < 0 ? 1 : 1 - min(1, abs(bike.rider) * 3);
  a.held = a.held < 0 ? clamp(bike.rider, a.held, 0) : clamp(bike.rider, 0, a.held);
  const help = sim.wall && helped(bike, T), body = bike.rider - a.held, push = (1 - help) * ((body < 0 ? T.airBack + (T.airThrown - T.airBack) * a.thrown : T.airFront) - T.spent * abs(a.spin)) * body * abs(body) * smoothstep(bike.airTime, T.airFrom, T.airFull); // half the stick is for small corrections
  const twist = upright && flat > 3 && vel.x * F.x + vel.z * F.z > 0 ? atan2(vel.z * F.x - vel.x * F.z, vel.x * F.x + vel.z * F.z) : 0;
  const ease = min(1, T.airHold * control * dt);
  a.trim += (level * helps - a.trim) * ease;
  const spin = a.spin + a.trim - push;
  a.w.x = (abs(a.turned) > FLIPPED && spin * a.turned < 0 ? 0 : -spin) + T.airLean * riderMove / dt; // local +X points left, so nose up is negative. The body can stop a flip, but not turn it round
  if (upright) a.w.y += (-T.airSettle * twist - a.w.y) * ease; // else, on its side off a wall, it goes on turning as it left the ground
  a.w.z += ((upright ? T.airSettle * asin(clamp(rightY, -1, 1)) : 0) - a.w.z) * ease;
  if (help) { const hands = min(1, T.wallHands * help * dt); a.w.lerp(homeward(bike, a, T, dt), hands); a.spin -= (turn.x + a.spin) * hands; }
  a.turned -= a.w.x * dt;
  rotate(a.ref, bike.w.copy(a.w).applyQuaternion(a.ref), dt);

  a.whipRate += (T.whipSpeed * bike.sway * (1 - help) * control - T.whipReturn * a.whip - a.whipRate) * min(1, 10 * dt);
  a.whip += a.whipRate * dt;
  if (abs(a.whip) > 1) { a.whip = sign(a.whip); a.whipRate = 0; }
  if (abs(a.whip) > abs(a.whipMax)) a.whipMax = a.whip;
  quat.copy(a.ref).multiply(dq.setFromAxisAngle(WHIP_AXIS, a.whip * T.whipAngle));
  bike.w.addScaledVector(tmp2.copy(WHIP_AXIS).applyQuaternion(quat), a.whipRate * T.whipAngle);

  bike.loose = max(0, bike.loose - 3 * dt); // as fast as with that wheel off the ground: a hop does not mend a slide
  bike.tuck = max(0, bike.tuck - 3 * dt);
  bike.slide = 0;
  warn(bike, 0, 0, 0, 0, dt);
  bike.speed = vel.dot(bike.F);
  bike.pitch = asin(clamp(help ? bike.F.dot(a.home.n) : bike.F.y, -1, 1));
  bike.lean = help ? asin(clamp(-bike.R.dot(a.home.n), -1, 1)) : atan2(-bike.R.y, max(abs(bike.U.y), 1e-3)); // against the wall, as while it rolls there
  bike.steerAngle += (inp.steer * 0.35 - bike.steerAngle) * min(1, 8 * dt);
  engine(bike, T, bike.speed, dt);
  const top = redline(bike.gear, T);
  const coasts = inp.clutch > 0.5 ? sim.wheelSpeed : min(sim.wheelSpeed, bike.vel.length()), spinTo = inp.rear > 0.3 ? 0 : coasts + (top - coasts) * bike.throttle * (1 - inp.clutch); // off the gas the engine slows it, to the speed the bike flies at
  sim.wheelSpeed += (spinTo - sim.wheelSpeed) * min(1, 6 * dt);
  a.spin += T.rearReel * (sim.wheelSpeed - rear.speed);
  rear.speed = sim.wheelSpeed;
  if (inp.front > 0.3) { const slower = front.speed * min(1, 8 * dt); front.speed -= slower; a.spin -= T.frontReel * slower; }
  spinWheels(bike, dt);
}

// relative to the centre of mass
const HARD_POINTS = [{ up: 0.8, forward: -0.1, reason: 'landed on your head' }, { up: 0.42, forward: 0.42, reason: 'over the bars' }, { up: 0.25, forward: -0.905, reason: 'looped out' }];
const BUMPERS = [{ up: -0.34, forward: HALF, radius: 0.3 }, { up: -0.34, forward: -HALF, radius: 0.3 }, { up: 0.15, forward: 0, radius: 0.28 }, { up: 0.8, forward: -0.1, radius: 0.16 }, { up: 0.42, forward: 0.42, radius: 0.1 }];
const at = (bike, up, forward, out) => out.copy(bike.U).multiplyScalar(up).addScaledVector(bike.F, forward);
const arm = V(), wall = V();
let bumped; // the bike `bump` is about

/** Everything but the tires: head, bars and tail on the ground, belly on an edge, and walls. */
function bodyContacts(bike) {
  const { pos, vel } = bike;
  for (const { up, forward, reason } of HARD_POINTS) {
    const p = at(bike, up, forward, tmp).add(pos);
    if (contact(p.x, p.y, p.z, c).d < 0 && !(c.on?.thin && vel.x * c.x + vel.y * c.y + vel.z * c.z >= 0)) return crash(bike, reason); // through a shell from its outside, `bump` holds the bike
  }
  const belly = at(bike, -0.27, 0, tmp).add(pos);
  if (contact(belly.x, belly.y, belly.z, c).d < 0) {
    tmp.set(c.x, c.y, c.z);
    pos.addScaledVector(tmp, -c.d);
    vel.addScaledVector(tmp, max(0, -vel.dot(tmp)));
  }
  bumped = bike;
  for (const { up, forward, radius } of BUMPERS) {
    at(bike, up, forward, arm);
    walls(pos.x + arm.x, pos.y + arm.y, pos.z + arm.z, radius, bump);
  }
}

/** One bumper, `arm` from the centre of mass, against one wall. */
function bump(x, y, z, depth) {
  const { pos, vel, w, rates, crashed } = bumped;
  if (crashed) return;
  const into = -vel.dot(wall.set(x, y, z));
  pos.addScaledVector(wall, depth);
  if (into <= 0) return;
  if (into > 5) { // hits hard: the rider flies on, the bike bounces back off it and goes down
    crash(bumped, 'hit a wall');
    vel.addScaledVector(wall, into * 1.25);
    w.add(tmp.crossVectors(arm, wall).multiplyScalar(into / 0.8));
    return;
  }
  vel.addScaledVector(wall, into);
  rates.turn -= clamp(tmp.crossVectors(arm, wall).y * into * 1.5, -2, 2); // scraping along turns the bike away
}

// ---- free bodies: the crashed bike, the thrown rider, loose cones ----
const points = (...list) => list.map(([x, y, z, r, tire = false]) => ({ x, y, z, r, tire }));
const RIM = [[0, 0], [0, 0.61], [0.3, 0.31], [-0.3, 0.31]]; // forward, up from the bottom of the wheel
const BIKE_BODY = {
  inertia: 0.24, friction: 0.55, rubber: 1.3, bounce: 0.15,
  points: points(
    ...[HALF, -HALF].flatMap((z) => RIM.map(([f, u]) => [0, u - COM_HEIGHT + 0.02, z + f, 0.05, true])),
    [0.4, 0.5, 0.35, 0.03], [-0.4, 0.5, 0.35, 0.03], [0.24, -0.24, -0.1, 0.03], [-0.24, -0.24, -0.1, 0.03],
    [0, 0.35, -0.95, 0.05], [0.14, 0.28, 0.25, 0.06], [-0.14, 0.28, 0.25, 0.06],
  ),
};
export const BELLY = 0.22; // the thrown rider turns about this point of the back, up from the hips
const RIDER_BODY = { // helmet and trunk, up from the hips: rider.js hangs the arms and legs on it
  inertia: 0.16, friction: 0.7, bounce: 0.1,
  points: points([0, 0.73, 0.04, 0.14], [0.2, 0.45, 0, 0.09], [-0.2, 0.45, 0, 0.09], [0, 0.35, 0.02, 0.13], [0, 0.18, 0, 0.12], [0.1, 0, 0, 0.12], [-0.1, 0, 0, 0.12]).map((p) => ({ ...p, y: p.y - BELLY })),
};
const CONE_BODY = {
  inertia: 0.02, friction: 0.6, bounce: 0.25,
  points: points([0.15, -0.12, 0.15, 0.01], [-0.15, -0.12, 0.15, 0.01], [0.15, -0.12, -0.15, 0.01], [-0.15, -0.12, -0.15, 0.01], [0, 0.35, 0, 0.03]),
};
const fa = V(), fr = V(), fp = V(), fn = V(), ft = V(), fv = V(), fw = V();

/** Impulse at contact arm `fr` along unit `dir`; returns the velocity change per unit impulse. */
const yieldAt = (dir, inertia) => 1 + fw.crossVectors(fr, dir).lengthSq() / inertia;
function impulse(b, dir, j, inertia) {
  addTo(b.vel, dir, j);
  addTo(b.w, fw.crossVectors(fr, dir), j / inertia);
}
const addTo = (a, d, k) => { a.x += d.x * k; a.y += d.y * k; a.z += d.z * k; };

let body, shape; // what `touch` is about
function freeBody(b, kind, dt, T = TUNING) {
  b.vel.y -= TUNING.gravity * dt;
  addTo(b.pos, b.vel, dt);
  dq.set(b.quat.x, b.quat.y, b.quat.z, b.quat.w);
  const spin = fw.set(b.w.x, b.w.y, b.w.z), fastest = 14;
  if (spin.length() > fastest) spin.setLength(fastest);
  b.w.x = spin.x; b.w.y = spin.y; b.w.z = spin.z;
  const a = spin.length() * dt, q = tumbleQuat.copy(dq);
  if (a > 1e-9) q.premultiply(dq.setFromAxisAngle(spin.normalize(), a)).normalize();
  b.quat.x = q.x; b.quat.y = q.y; b.quat.z = q.z; b.quat.w = q.w;

  fa.set(0, 0, 1).applyQuaternion(q);
  body = b; shape = kind;
  let film = 0, deep = 0;
  for (const { x, y, z, r, tire } of kind.points) {
    fr.set(x, y, z).applyQuaternion(q);
    fp.set(b.pos.x, b.pos.y, b.pos.z).add(fr);
    contact(fp.x, fp.y, fp.z, c);
    if (c.d < r && c.d > -DEEPEST) {
      const level = c.y === 1 && lowest(fp) ? wetness(fp.x, fp.z) : -1, wet = smoothstep(level, -0.5, 0.05), under = smoothstep(level, -0.05, 0.6), hit = touch(c.x, c.y, c.z, r - c.d, tire, 1 - (1 - T.wetSlide) * wet);
      film = max(film, wet); deep = max(deep, under);
      if (hit > 1) b.plunge += hit * under;
    }
    walls(fp.x, fp.y, fp.z, r, touch);
  }
  const calm = 1 - 0.6 * dt;
  b.w.x *= calm; b.w.y *= calm; b.w.z *= calm;
  b.deep = deep; b.wet = max(film, b.wet * (1 - min(1, dt / T.dripTime)));
  const held = 1 / (1 + T.plough * deep * hypot(b.vel.x, b.vel.z) * dt);
  b.vel.x *= held; b.vel.z *= held;
}
const tumbleQuat = new Quaternion();

/** The point `fr` of the body, `depth` inside something with this normal. share: of the friction. Returns how fast it came. */
function touch(x, y, z, depth, tire = false, share = 1) {
  const b = body, { inertia, friction, bounce, rubber } = shape;
  fn.set(x, y, z);
  addTo(b.pos, fn, depth * 0.5);
  fv.set(b.w.x, b.w.y, b.w.z).cross(fr);
  addTo(fv, b.vel, 1);
  const vn = fv.dot(fn);
  if (vn >= 0) return 0;
  const j = -(1 + (vn < -1 ? bounce : 0)) * vn / yieldAt(fn, inertia);
  ft.copy(fv).addScaledVector(fn, -vn);
  const slip = ft.length();
  impulse(b, fn, j, inertia);
  const grip = tire && slip > 1e-4 ? rubber + (friction - rubber) * (ft.dot(fa) / slip) ** 2 : friction; // a tire bites across, and rolls along
  if (slip > 1e-4) impulse(b, ft.divideScalar(-slip), min(share * grip * j, slip / yieldAt(ft, inertia)), inertia);
  return -vn;
}

const SLAB = { x: 0.1, low: -0.62, high: 0.3, z: 1 }; // the bike without its bars, for the rider to hit
const slabQuat = new Quaternion(), slabAt = V();
/** The wreck against a sphere: calls hit(nx, ny, nz, depth) if they overlap. */
export function wreck({ pos, quat }, x, y, z, r, hit) {
  const p = slabAt.set(x, y, z).sub(pos).applyQuaternion(slabQuat.copy(quat).invert());
  const side = SLAB.x - abs(p.x), top = SLAB.high - p.y, way = sign(p.x) || 1;
  p.set(p.x - clamp(p.x, -SLAB.x, SLAB.x), p.y - clamp(p.y, SLAB.low, SLAB.high), p.z - clamp(p.z, -SLAB.z, SLAB.z));
  const far = p.length();
  if (far >= r) return;
  if (far > 1e-4) p.divideScalar(far); else if (top < side) p.set(0, 1, 0); else p.set(way, 0, 0); // inside it: out of the nearest face
  p.applyQuaternion(quat);
  hit(p.x, p.y, p.z, r - far + (far > 1e-4 ? 0 : min(side, top)));
}

const BIKE_YIELD = 0.6; // the rider's weight against the bike's
let falling, pinned; // the bike `shove` is about, and whether the rider is on the ground
/** The rider's point `fr` against the wreck. In the air the rider alone gives way, on the ground the bike comes to lie on the body. */
function shove(x, y, z, depth) {
  const { ragdoll, pos, vel, w } = falling, gives = pinned ? BIKE_YIELD : 0;
  fn.set(x, y, z);
  addTo(ragdoll.pos, fn, 0.3 * depth); if (pinned) addTo(pos, fn, -0.2 * depth);
  const from = slabAt.copy(ragdoll.pos).add(fr).sub(pos);
  const vn = fv.crossVectors(ragdoll.w, fr).add(ragdoll.vel).sub(fw.crossVectors(w, from)).sub(vel).dot(fn);
  if (vn >= 0) return;
  const j = -1.1 * vn / (yieldAt(fn, RIDER_BODY.inertia) + gives * (1 + fw.crossVectors(from, fn).lengthSq() / BIKE_BODY.inertia));
  impulse(ragdoll, fn, j, RIDER_BODY.inertia);
  fr.copy(from);
  if (pinned) impulse(falling, fn, -j * gives, BIKE_BODY.inertia);
}

function tumbling(bike, T, dt, last) {
  bike.crashTime += dt;
  freeBody(bike, BIKE_BODY, dt, T);
  freeBody(bike.ragdoll, RIDER_BODY, dt, T);
  falling = bike; pinned = contact(bike.ragdoll.pos.x, bike.ragdoll.pos.y, bike.ragdoll.pos.z, c).d < 0.35;
  for (const { x, y, z, r } of RIDER_BODY.points) {
    fr.set(x, y, z).applyQuaternion(bike.ragdoll.quat);
    const { pos } = bike.ragdoll;
    wreck(bike, pos.x + fr.x, pos.y + fr.y, pos.z + fr.z, r, shove);
  }
  limp(bike.wheels.front, dt);
  limp(bike.wheels.rear, dt);
  spinWheels(bike, dt);
  bike.rpm += (0 - bike.rpm) * min(1, 2 * dt);
  axes(bike);
  if (last) placeHubs(bike, TUNING);
  bike.speed = hypot(bike.vel.x, bike.vel.z);
  bike.pitch = asin(clamp(bike.F.y, -1, 1));
  bike.lean = atan2(-bike.R.y, bike.U.y);
}

function limp(wheel, dt) {
  wheel.speed *= 1 - dt;
  wheel.compression = max(0.02, wheel.compression - dt);
  wheel.grounded = false;
  wheel.slip = wheel.deep = wheel.soil = wheel.turf = 0; // or a wreck out of a puddle would splash on
}

/** Knocks cones over and moves the awake ones. */
export function stepCones(cones, bike, dt) {
  const steps = Math.ceil(dt / (1 / 240) - 1e-6), { front, rear } = bike.wheels;
  for (const k of cones) {
    knock(k, front.pos, bike); knock(k, rear.pos, bike); knock(k, bike.pos, bike);
    if (!k.awake) continue;
    for (let i = 0; i < steps; i++) freeBody(k, CONE_BODY, dt / steps);
    if (Math.hypot(k.vel.x, k.vel.y, k.vel.z) < 0.06 && Math.hypot(k.w.x, k.w.y, k.w.z) < 0.3) k.awake = false;
  }
}

/** One cone against one point of the bike. */
function knock(k, p, bike) {
  const dx = k.pos.x - p.x, dz = k.pos.z - p.z, l = hypot(dx, dz);
  if (l > 0.36 || abs(k.pos.y - p.y) > 0.6) return;
  const out = l > 1e-3 ? 1 / l : 0, hit = 1.5 + 0.25 * abs(bike.speed);
  k.awake = true;
  k.pos.x = p.x + dx * out * 0.37; k.pos.z = p.z + dz * out * 0.37;
  k.vel.x = bike.vel.x * 0.8 + dx * out * hit; k.vel.z = bike.vel.z * 0.8 + dz * out * hit; k.vel.y = max(k.vel.y, 1 + 0.12 * abs(bike.speed));
  k.w.x = bike.vel.z * 1.2; k.w.z = -bike.vel.x * 1.2;
}
