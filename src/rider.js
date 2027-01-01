// The rider's pose: fifteen bones, placed every frame from what the bike is doing. The shapes they carry are in rider-shape.js.
// All posing happens in bike space (origin at the centre of mass, +Z forward, the rider's right is -X).
import { Vector3, Quaternion, Matrix4, clamp, smoothstep } from './math.js';
import { TUNING, COM_HEIGHT, RAKE, WHEEL_RADIUS, BELLY, wreck } from './physics.js';
import { HEAD, GRIP, PEG } from './fit.js';
import { BONE, setBone } from './bones.js';
import { contact, walls } from './world.js';
import { DEEPEST } from './park.js';
import { THIGH, SHIN, UPPER_ARM, FOREARM } from './rider-shape.js';

const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const { sin, cos, min, max, abs, exp, sqrt, sign, hypot, PI } = Math;

// ---- the body, in metres ----
const TORSO = 0.5, SHOULDER_X = 0.18, HIP_X = 0.1;
const WAIST = 0.183; // from the hip joints up to where the back bends
const WRIST = { back: 0.07, up: 0.016 }; // from the middle of the grip
const SOLE = 0.1; // under the ankle

// ---- where it goes on the bike ----
const ANKLE = V(PEG.x, PEG.y + SOLE, PEG.z - 0.05); // left, with the boot on the peg
const SWEEP = V(-0.942, -0.035, 0.33); // the left grip's direction, inwards, steering frame
// hips: middle of the hip joints, chest: base of the neck
const HIPS = { sit: V(0, 0.38, -0.23), sitForward: V(0, 0.435, -0.05), stand: V(0, 0.62, -0.36), standForward: V(0, 0.66, -0.12), back: V(0, 0.415, -0.46), standBack: V(0, 0.48, -0.64) };
const CHEST = { sit: V(0, 0.84, -0.05), sitForward: V(0, 0.87, 0.16), stand: V(0, 0.95, 0.0), standForward: V(0, 0.98, 0.24), back: V(0, 0.8, -0.23), standBack: V(0, 0.76, -0.23) };
// Hanging off: added at full sway, x to the side the body goes. Low and close to the bars, or the far arm and leg would not reach.
const HIPS_OUT = { sit: V(0.137, 0.07, -0.01), stand: V(0.15, -0.045, 0.045) }, CHEST_OUT = { sit: V(0.29, -0.03, 0.04), stand: V(0.3, -0.12, 0.02) };
const LEG_OUT = V(0.42, -0.2, 0.34), FOOT_DOWN = V(0.27, SOLE + 0.088 - COM_HEIGHT, -0.23); // left ankle; the second on tiptoe, behind the peg

// ---- posing ----
const X_AXIS = V(1), Y_AXIS = V(0, 1), GRIP_AT = V(GRIP.x, GRIP.y, GRIP.z);
const ARM_REACH = UPPER_ARM + FOREARM - 0.004, LEG_REACH = THIGH + SHIN - 0.004;
const PAIRS = ['upperArm', 'foreArm', 'hand', 'thigh', 'shin', 'foot'], LIMB = Object.fromEntries(PAIRS.map((name) => [name, [BONE[name + 'L'], BONE[name + 'R']]]));

// ---- a fall: physics.js throws the trunk, arms and legs hang from it ----
// Of the left one, in the trunk's space (hips at 0, up the back, Z to the front). a, b: lengths. r: how thick it is. mid, end: elbow and wrist, knee and ankle, where a rider in the air holds them. low, high: the box the middle joint can move in.
const LIMP_ARM = { a: UPPER_ARM, b: FOREARM, r: 0.05, root: V(SHOULDER_X, TORSO - 0.05, 0.02), mid: V(0.4, 0.32, 0.12), end: V(0.36, 0.46, 0.33), low: V(0.1, 0.18, -0.16), high: V(0.47, 0.74, 0.31) };
const LIMP_LEG = { a: THIGH, b: SHIN, r: 0.07, root: V(HIP_X), mid: V(0.2, -0.27, 0.31), end: V(0.2, -0.6, 0.06), low: V(0.05, -0.43, -0.12), high: V(0.4, 0.28, 0.43) };
const STEP = 1 / 240, GIVE = 0.01, FLING = 6; // s; how far a joint bent the wrong way comes back at once, m; the fastest an arm or a leg swings about the body, m/s

// Scratch objects: update() allocates nothing.
const m4 = new Matrix4(), bx = V(), by = V(), bz = V(), t1 = V(), t2 = V(), t3 = V(), dir = V(), bend = V(), rootAt = V(), toTrunk = new Quaternion(), under = {};
let pushed; // the joint `push` moves
function push(x, y, z, depth) { const { at, n } = pushed; at.x += x * depth; at.y += y * depth; at.z += z * depth; n.set(x, y, z); pushed.touches = true; }

/** Two-bone reach: writes the middle joint and `bend`, the way it points, and, when the target is out of reach, pulls `end` to the reachable point. */
function solveLimb(root, end, l1, l2, pole, mid) {
  dir.subVectors(end, root);
  const dist = dir.length();
  if (dist < 1e-6) dir.set(0, -1, 0); else dir.divideScalar(dist);
  const d = min(max(dist, abs(l1 - l2) + 0.02), l1 + l2 - 0.002);
  end.copy(root).addScaledVector(dir, d);
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  bend.copy(pole).addScaledVector(dir, -pole.dot(dir));
  if (bend.lengthSq() < 1e-8) bend.crossVectors(dir, abs(dir.x) < 0.9 ? X_AXIS : Y_AXIS);
  bend.normalize();
  mid.copy(root).addScaledVector(dir, along).addScaledVector(bend, sqrt(max(l1 * l1 - along * along, 0)));
}
/** Moves `body` so that the joint `offset` away from it is within `reach` of `target`. */
function pullWithin(body, offset, target, reach) {
  t1.copy(body).add(offset);
  t2.subVectors(target, t1);
  const d = t2.length();
  if (d > reach) body.addScaledVector(t2, 1 - reach / d);
}
/** Turns bx, by, bz so that +Y follows yDir and +Z leans towards zRef. */
function orient(yDir, zRef) {
  by.copy(yDir).normalize();
  bx.crossVectors(by, zRef);
  if (bx.lengthSq() < 1e-8) bx.crossVectors(by, abs(by.x) < 0.9 ? X_AXIS : Y_AXIS);
  bx.normalize();
  bz.crossVectors(bx, by);
}

export function createRider() {
  const head = { position: V(), quaternion: new Quaternion(), visible: true, chest: V() }; // chest: where a camera strapped to it sits
  let stand = 0, planted = 1, squat = 0, legOut = 0, footDown = 0, rightDown = 0, loose = 0, nod = 0, thrown = false, limp = 0, turn = 0, aside = 1, chassis;
  const pair = () => [V(), V()];
  const hips = V(), chest = V(), front = V(), waist = V(), up = V(), lat = V(), headUp = V(), headFwd = V(), mid = V(), bodyAt = V(), hipsAt = V(), ground = V();
  const hands = pair(), bars = pair(), wrists = pair(), palms = pair(), feet = pair(), toes = pair(), soles = pair(), shoulders = pair(), hipJoints = pair(), poles = pair(), legPoles = pair(), elbows = pair(), knees = pair();
  const bodyQuat = new Quaternion(), toBike = new Quaternion(), from = { pos: V(), quat: new Quaternion() }, trunk = { pos: V(), quat: new Quaternion() }, upright = new Quaternion();
  const joint = () => ({ at: V(), was: V(), vel: V(), goal: V(), n: V(), touches: false });
  const limbs = [LIMP_ARM, LIMP_ARM, LIMP_LEG, LIMP_LEG].map((kind, i) => ({ kind, i: i % 2, s: i % 2 ? -1 : 1, root: V(), mid: joint(), end: joint() }));

  /** Hands bone i the frame in bx, by, bz at a point in bike space. */
  const place = (i, at) => setBone(i, m4.makeBasis(bx, by, bz, at).premultiply(chassis));
  function placeLimb(i, a, b, zRef) { orient(dir.subVectors(b, a), zRef); place(i, a); }
  /** The outer half of a limb. Its skin starts at the root of the inner one, `inner` metres before the joint, so that is where its bone lies. */
  function placeOuter(i, joint, end, inner) { orient(dir.subVectors(end, joint), bend); place(i, t3.copy(joint).addScaledVector(by, -inner)); }

  function frame() { // shoulder and hip offsets from the current body line
    up.subVectors(chest, hips).normalize();
    lat.crossVectors(up, front);
    if (lat.lengthSq() < 1e-6) lat.copy(X_AXIS); else lat.normalize();
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1;
      shoulders[i].copy(lat).multiplyScalar(s * SHOULDER_X).addScaledVector(up, -0.05);
      hipJoints[i].copy(lat).multiplyScalar(s * HIP_X);
    }
  }

  /** The fist closes round its bar whatever the arm does; it only turns about the bar to point away from the shoulder. */
  function grasp(i) {
    bx.copy(bars[i]).normalize();
    by.subVectors(hands[i], t1.copy(chest).add(shoulders[i]));
    by.addScaledVector(bx, -by.dot(bx)).normalize();
    bz.crossVectors(bx, by);
    palms[i].copy(by);
    wrists[i].copy(hands[i]).addScaledVector(by, -WRIST.back).addScaledVector(bz, WRIST.up);
  }

  function lean(out, pose, off, side, hang, f, b) {
    out.copy(pose.sit).lerp(pose.stand, stand);
    out.lerp(t1.copy(pose.sitForward).lerp(pose.standForward, stand), f);
    out.lerp(t1.copy(pose.back).lerp(pose.standBack, stand), b);
    t1.copy(off.sit).lerp(off.stand, stand);
    out.x += t1.x * side; out.y += t1.y * hang; out.z += t1.z * hang;
  }

  function ridingPose(bike, dt, steer) {
    const ease = 1 - exp(-dt / 0.12), { wheels: { front: wf, rear: wr }, lean: tilt, rider: weight, sway } = bike;
    stand += ((bike.grounded && !bike.stoppie ? 0 : 1) - stand) * ease;
    planted += ((bike.grounded ? 1 : 0) - planted) * ease;
    squat += (clamp(((wf.compression + wr.compression) / 2 - TUNING.suspensionSag) / 0.15, 0, 1) - squat) * ease;
    const level = bike.grounded && abs(bike.pitch) < 0.3;
    legOut += ((level && abs(bike.speed) > 4 ? clamp((abs(tilt) - 0.45) / 0.25, 0, 1) * sign(tilt) : 0) - legOut) * ease; // motard style: inside leg out, > 0 the right one
    footDown += ((level && (abs(bike.speed) < 0.6 || bike.sim.foot) ? 1 : 0) - footDown) * (bike.sim.foot ? 1 - exp(-dt / 0.05) : ease); // to catch a falling bike it has to be quick
    rightDown += (((bike.sim.foot ? tilt > 0 : sway > 0.3) ? 1 : 0) - rightDown) * (footDown < 0.05 ? 1 : ease); // the left foot, unless the bike falls to the right or the body is there

    const side = -sway, hang = sway * sway, f = max(weight, 0), b = max(-weight, 0) * (1 - 0.4 * hang) * (1 - 0.6 * footDown); // as far back as the far arm and a foot on the ground allow
    const seated = 1 - 0.7 * max(footDown, -sway * legOut); // with a foot on the ground, or out on the other side, only the upper body hangs off
    lean(hips, HIPS, HIPS_OUT, side * seated, hang * seated, f, b);
    lean(chest, CHEST, CHEST_OUT, side, hang, f, b);
    hips.y -= squat * 0.1 * stand; chest.y -= squat * 0.12 * (0.3 + stand);
    chest.z -= clamp(bike.accel, -8, 8) * 0.006; // thrown back by throttle, forward by the brakes
    // The rider stays more upright than the bike, which is pushed down into the turn, unless the player places the body.
    const counter = planted * sin(tilt) * (1 - hang), off = footDown * (1 - 2 * rightDown);
    hips.x += counter * 0.03 + off * 0.05; chest.x += counter * 0.13 + off * 0.12;
    hips.y += abs(legOut) * 0.015; hips.z += abs(legOut) * 0.07; chest.z += abs(legOut) * 0.04; // up to the tank, to reach out with the leg
    const crowded = abs(steer) * f * 0.15; // bars at full lock come back at a rider leaning over them
    hips.z -= crowded; chest.z -= crowded;
    front.set(side * 0.35, 0, 1); // the far shoulder and hip turn towards the bike

    toBike.copy(bike.quat).invert();
    ground.copy(wr.n).applyQuaternion(toBike);
    const height = t1.copy(bike.pos).sub(wr.pos).dot(wr.n) + WHEEL_RADIUS - 0.24 * (1 - cos(tilt)); // of the centre of mass; a leaned tyre stands on its shoulder
    frame();
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, inside = max(-s * legOut, 0), down = footDown * (i ? rightDown : 1 - rightDown);
      hands[i].copy(GRIP_AT); hands[i].x *= s;
      hands[i].applyAxisAngle(Y_AXIS, steer).applyAxisAngle(X_AXIS, -RAKE).add(HEAD);
      bars[i].set(SWEEP.x, SWEEP.y * s, SWEEP.z * s).applyAxisAngle(Y_AXIS, steer).applyAxisAngle(X_AXIS, -RAKE);
      feet[i].set(s * ANKLE.x, ANKLE.y, ANKLE.z).lerp(t1.set(s * LEG_OUT.x, LEG_OUT.y, LEG_OUT.z), inside).lerp(t1.set(s * FOOT_DOWN.x, FOOT_DOWN.y, FOOT_DOWN.z), down);
      t2.copy(hips).add(hipJoints[i]).sub(feet[i]); // a foot off its peg comes to the body, not the body to it
      feet[i].addScaledVector(t2, max(1 - LEG_REACH / t2.length(), 0) * max(inside, down));
      const under = height + feet[i].dot(ground) - SOLE;
      if (under < 0) feet[i].addScaledVector(ground, -under * max(inside, down)); // and stays above the ground
      soles[i].set(0, 1, 0).lerp(ground, inside);
      toes[i].set(s * 0.12, -0.6 * down, 1); toes[i].addScaledVector(ground, -toes[i].dot(ground) * inside);
      const over = max(s * side, 0); // the elbow on the side the body hangs to comes up, off the end of the bar
      poles[i].set(s, 0.1 + 0.4 * stand + 0.4 * over, -0.35 + 0.65 * over);
      const open = max(inside, s * side), far = max(-s * side, footDown - down, abs(legOut) - inside, 0); // the knee on the side the body hangs to opens, the other comes up to lay its thigh across the seat
      legPoles[i].set(s * (0.5 + 0.3 * open + 1.4 * far * stand), 0.25 + 0.4 * open + 2.3 * far, 1 - 0.9 * b * stand);
      grasp(i);
    }
    for (let n = 0; n < 6; n++) { // keep the body where the arms and legs reach their targets
      up.subVectors(chest, hips);
      const err = (up.length() - TORSO) / 2;
      up.normalize();
      hips.addScaledVector(up, err); chest.addScaledVector(up, -err);
      frame();
      for (let i = 0; i < 2; i++) pullWithin(hips, hipJoints[i], feet[i], LEG_REACH);
      for (let i = 0; i < 2; i++) pullWithin(chest, shoulders[i], wrists[i], ARM_REACH);
    }
    frame();
    nod += (planted * clamp(bike.pitch, -1, 1.25) - nod) * ease; // eyes on the road in a wheelie or a stoppie too, as far as a neck goes
    headFwd.set(steer * 0.5 - tilt * 0.25, -0.12, 1).applyAxisAngle(X_AXIS, nod);
    headUp.set(counter * 0.45, 1, 0).lerp(up, 0.3).applyAxisAngle(X_AXIS, nod);
  }

  const hipsOf = (out, { pos, quat }) => out.set(0, -BELLY, 0).applyQuaternion(quat).add(pos);
  const mirrored = (out, p, s) => out.set(p.x * s, p.y, p.z).applyQuaternion(trunk.quat).add(trunk.pos);
  /** Out of the bike, the ground and the walls. */
  function keepOut(p, r, bike) {
    pushed = p;
    wreck(bike, p.at.x, p.at.y, p.at.z, r, push);
    contact(p.at.x, p.at.y, p.at.z, under);
    if (under.d < r && under.d > -DEEPEST) push(under.x, under.y, under.z, r - under.d);
    walls(p.at.x, p.at.y, p.at.z, r, push);
  }
  /** Moves two joints so that they are between `least` and `most` apart; `share` of it falls to the second. */
  function apart(p, q, least, most, share) {
    const d = t1.subVectors(q, p).length(), miss = d < least ? least - d : d > most ? most - d : 0;
    if (!miss || d < 1e-6) return;
    p.addScaledVector(t1, -miss * (1 - share) / d); q.addScaledVector(t1, miss * share / d);
  }

  /** One small step of an arm or a leg. The rider still holds it as he likes in the air, and goes limp on the ground. */
  function hang({ kind, i, s, root, mid, end }, dt, bike) {
    const { a, b, r, low, high } = kind, hold = 1 - limp, flail = 0.09 * hold;
    mirrored(root, kind.root, s);
    for (const p of [mid, end]) {
      t2.copy(p === mid ? kind.mid : kind.end);
      t2.y += flail * sin(bike.crashTime * 9 + i * 2.4 + a * 20); t2.z += flail * cos(bike.crashTime * 7 + i * 2 + a * 20);
      mirrored(t1, t2, s);
      p.vel.y -= TUNING.gravity * dt;
      t2.subVectors(t1, p.goal).divideScalar(dt).sub(p.vel);
      p.vel.addScaledVector(t2, max((3 + 11 * hold) * dt, 1 - FLING / t2.length())); // the muscles
      p.vel.addScaledVector(t2.subVectors(t1, p.at), 110 * hold * dt);
      p.goal.copy(t1); p.was.copy(p.at); p.touches = false;
      p.at.addScaledVector(p.vel, dt);
    }
    toTrunk.copy(trunk.quat).invert();
    for (let n = 0; n < 3; n++) {
      // what the shoulder and the hip allow
      t2.copy(mid.at).sub(trunk.pos).applyQuaternion(toTrunk);
      mirrored(t1, t2.set(clamp(t2.x * s, low.x, high.x), clamp(t2.y, low.y, high.y), clamp(t2.z, low.z, high.z)), s);
      apart(t1, mid.at, 0, max(0, t2.copy(t1).distanceTo(mid.at) - GIVE), 1);
      apart(root, mid.at, a, a, 1);
      // a knee bends forward only, an elbow only out and back
      if (kind === LIMP_LEG) t3.crossVectors(t2.subVectors(mid.at, root), t1.set(1, 0, 0).applyQuaternion(trunk.quat)).normalize();
      else t3.set(0.5 * s, -0.6, -0.6).applyQuaternion(trunk.quat);
      const wrong = min(GIVE, t2.copy(root).add(end.at).multiplyScalar(0.5).sub(mid.at).dot(t3));
      if (wrong > 0) { mid.at.addScaledVector(t3, wrong * 0.6); end.at.addScaledVector(t3, -wrong * 0.8); }
      // hands and feet stay out of the body
      t2.copy(end.at).sub(trunk.pos).applyQuaternion(toTrunk);
      const y = clamp(t2.y, 0, 0.72), far = hypot(t2.x, t2.y - y, t2.z), clear = 0.15 + r;
      if (far < clear && far > 1e-4) { t2.set(t2.x * clear / far, y + (t2.y - y) * clear / far, t2.z * clear / far); end.at.copy(t2.applyQuaternion(trunk.quat).add(trunk.pos)); }
      apart(root, end.at, 0.4 * (a + b), 0.98 * (a + b), 1);
      apart(mid.at, end.at, b, b, 0.6);
      keepOut(mid, r, bike); keepOut(end, r, bike);
    }
    for (const p of [mid, end]) {
      p.vel.subVectors(p.at, p.was).divideScalar(dt);
      if (!p.touches) continue;
      p.vel.addScaledVector(p.n, -p.vel.dot(p.n)).multiplyScalar(1 - 9 * dt); // it slides along what it hit
    }
  }

  /** Follows the thrown rider's trunk, with loose arms and legs. */
  function crashPose(bike, dt) {
    const body = bike.ragdoll;
    if (!thrown) { // from where the riding pose has them
      thrown = true; limp = turn = 0;
      hipsOf(from.pos, body); from.quat.copy(body.quat); trunk.pos.copy(from.pos); trunk.quat.copy(from.quat);
      for (const { kind, i, s, mid, end } of limbs) {
        const leg = kind === LIMP_LEG;
        mid.at.copy(leg ? knees[i] : elbows[i]).applyMatrix4(chassis); end.at.copy(leg ? feet[i] : wrists[i]).applyMatrix4(chassis);
        for (const p of [mid, end]) { p.vel.copy(body.vel); mirrored(p.goal, p === mid ? kind.mid : kind.end, s); }
      }
    }
    const steps = Math.ceil(dt / STEP - 1e-6);
    hipsOf(hipsAt, body);
    for (let n = 1; n <= steps; n++) {
      trunk.pos.copy(from.pos).lerp(hipsAt, n / steps); trunk.quat.copy(from.quat).slerp(body.quat, n / steps);
      if (contact(trunk.pos.x, trunk.pos.y, trunk.pos.z, under).d < 0.4) limp = min(1, limp + dt / steps / 0.9);
      for (const l of limbs) hang(l, dt / steps, bike);
    }
    from.pos.copy(hipsAt); from.quat.copy(body.quat);

    toBike.copy(bike.quat).invert();
    const here = (out, p) => out.copy(p).sub(bike.pos).applyQuaternion(toBike);
    bodyQuat.copy(toBike).multiply(body.quat);
    here(bodyAt, hipsAt);
    const to = (out, x, y, z) => out.lerp(t1.set(x, y, z).applyQuaternion(bodyQuat), loose);
    hips.lerp(bodyAt, loose); chest.lerp(t1.set(0, TORSO, 0.02).applyQuaternion(bodyQuat).add(bodyAt), loose);
    to(front, 0, 0, 1);
    // The head turns just as far as the ground makes it, or the peak of the helmet would dig in.
    contact(t1.set(0, 0.73, 0.04).applyQuaternion(body.quat).add(hipsAt).x, t1.y, t1.z, under);
    const facing = (x, y, z) => { t2.set(x, y, z).applyQuaternion(body.quat); return t2.x * under.x + t2.y * under.y + t2.z * under.z; };
    const left = facing(1, 0, 0), ahead = facing(0, 0, 1), least = max(-under.d - 0.13 * facing(0, 1, 0), -1.7 * under.d) / 0.24, most = hypot(left, ahead);
    if (abs(left) > 0.3) aside = sign(left); // not to and fro when he lies flat
    const free = most > 0.05 ? Math.acos(clamp(least / most, -1, 1)) : PI, way = abs(Math.atan2(left, ahead)), round = aside * (left * aside < 0 ? 2 * PI - way : way);
    turn += clamp(clamp(under.d > -DEEPEST && abs(round) > free ? round - aside * free : 0, -1.4, 1.4) - turn, -15 * dt, 15 * dt);
    to(headFwd, sin(turn + 0.1), 0.1, cos(turn + 0.1)); to(headUp, 0, 1, 0.1);
    frame();
    for (const { kind, i, s, root, mid, end } of limbs) {
      const leg = kind === LIMP_LEG;
      here(t2, mid.at); here(t3, end.at);
      (leg ? feet : wrists)[i].lerp(t3, loose);
      dir.subVectors(t3, t2).normalize(); // down the forearm or the shin
      const pole = t1.copy(t2).addScaledVector(t3, -0.5).addScaledVector(here(bend, root), -0.5).normalize();
      (leg ? legPoles : poles)[i].lerp(pole, loose);
      if (leg) { // the toes hang down, and lie along the ground
        t1.addScaledVector(dir, 0.35);
        if (end.touches) { ground.copy(end.n).applyQuaternion(toBike); t1.addScaledVector(ground, max(0, -t1.dot(ground))).addScaledVector(dir, 0.1); }
        toes[i].lerp(t1, loose);
      } else {
        to(bars[i], -0.7, -0.7 * s, 0);
        palms[i].lerp(dir, loose);
        bx.copy(bars[i]); palms[i].normalize(); bx.addScaledVector(palms[i], -bx.dot(palms[i])).normalize(); bars[i].copy(bx);
        bz.crossVectors(bx, palms[i]);
        hands[i].copy(wrists[i]).addScaledVector(palms[i], WRIST.back).addScaledVector(bz, -WRIST.up);
      }
    }
  }

  function placeRider(bike) {
    waist.copy(hips).lerp(chest, 0.36).addScaledVector(t3.crossVectors(lat, up), -0.055); // rounded back
    placeLimb(BONE.pelvis, hips, waist, front);
    orient(dir.subVectors(chest, waist), front);
    head.chest.copy(chest).addScaledVector(by, -0.08).addScaledVector(bz, 0.17).applyMatrix4(chassis);
    by.multiplyScalar(waist.distanceTo(chest) / (TORSO - WAIST)); // the skin starts at the hips: its bone lies below the waist
    place(BONE.torso, t3.copy(waist).addScaledVector(by, -WAIST));

    orient(headUp, headFwd);
    head.position.copy(chest).addScaledVector(up, 0.05 + 0.05 * max(0, -nod)).addScaledVector(by, 0.12).addScaledVector(bz, 0.038);
    head.quaternion.setFromRotationMatrix(m4.makeBasis(bx, by, bz)).premultiply(bike.quat);
    place(BONE.head, head.position);
    head.position.applyMatrix4(chassis);

    for (let i = 0; i < 2; i++) {
      rootAt.copy(chest).add(shoulders[i]);
      t3.copy(wrists[i]);
      solveLimb(rootAt, wrists[i], UPPER_ARM, FOREARM, poles[i], mid);
      hands[i].add(wrists[i]).sub(t3); // follows a wrist that could not reach
      elbows[i].copy(mid);
      placeLimb(LIMB.upperArm[i], rootAt, mid, bend);
      placeOuter(LIMB.foreArm[i], mid, wrists[i], UPPER_ARM);
      bx.copy(bars[i]).normalize(); by.copy(palms[i]); bz.crossVectors(bx, by);
      place(LIMB.hand[i], hands[i]);

      rootAt.copy(hips).add(hipJoints[i]);
      solveLimb(rootAt, feet[i], THIGH, SHIN, legPoles[i], mid);
      knees[i].copy(mid);
      placeLimb(LIMB.thigh[i], rootAt, mid, bend);
      placeOuter(LIMB.shin[i], mid, feet[i], THIGH);
      // flat on the peg, square to the shin when loose
      soles[i].lerp(t2.subVectors(mid, feet[i]).normalize(), loose);
      orient(bx.copy(toes[i]), soles[i]); // the toe leads, so that the sole stays level
      t1.copy(by); by.copy(bz); bz.copy(t1); bx.multiplyScalar(-1);
      place(LIMB.foot[i], feet[i]);
    }
  }

  /** steerAngle: the turn about the steering axis, to the left; chassis: the bike's own matrix. */
  function update(bike, dt, steerAngle, matrix) {
    chassis = matrix;
    ridingPose(bike, dt, steerAngle);
    loose = bike.crashed ? smoothstep(bike.crashTime, 0, 0.15) : 0;
    if (loose) crashPose(bike, dt); else thrown = false;
    placeRider(bike);
  }
  return { head, update };
}
