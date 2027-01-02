import test from 'node:test';
import assert from 'node:assert/strict';
import { Builder } from '../src/builder.js';
import { createRider } from '../src/rider.js';
import { addRider, THIGH, UPPER_ARM } from '../src/rider-shape.js';
import { createBike, stepBike, TUNING, RAKE, BELLY } from '../src/physics.js';
import { GRIP, HEAD, PEG } from '../src/fit.js';
import { BONE, bones } from '../src/bones.js';
import { BOTTOMS, FEET, HANDS, HELMETS, TOPS } from '../src/clothes.js';
import { LIVERY, PARTS, RIDER, worn } from '../src/livery.js';
import { SURFACE, mat } from '../src/look.js';
import { PROFILES } from '../src/quality.js';
import { BACK, FRONT, folds, panel } from '../src/rider-skin.js';
import { Matrix4, Quaternion, Vector3 } from '../src/math.js';

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const origin = (name) => { const o = BONE[name] * 12; return new Vector3(bones[o + 3], bones[o + 7], bones[o + 11]); };
/** The knee as the shin's bone has it: the skin of a leg starts at the hip, and both its bones with it. */
const knee = (side) => { const o = BONE[`shin${side}`] * 12; return new Vector3(bones[o + 1], bones[o + 5], bones[o + 9]).multiplyScalar(THIGH).add(origin(`shin${side}`)); };
/** How far a hand is from its grip and an ankle from its peg, in metres, in the world. */
function misses(bike, chassis) {
  const off = (name, at) => origin(name).distanceTo(at.applyMatrix4(chassis));
  return ['L', 'R'].flatMap((side, i) => {
    const s = i ? -1 : 1;
    return [off(`hand${side}`, new Vector3(s * GRIP.x, GRIP.y, GRIP.z).applyAxisAngle(Y, -bike.steerAngle).applyAxisAngle(X, -RAKE).add(HEAD)), off(`foot${side}`, new Vector3(s * PEG.x, PEG.y + 0.1, PEG.z - 0.05))];
  });
}
/** Holds one state until the pose has settled. */
function hold(state) {
  const bike = createBike(), rider = createRider(), chassis = new Matrix4();
  bike.quat.setFromAxisAngle(Y, 0.7).multiply(new Quaternion().setFromAxisAngle(Z, state.lean ?? 0)).multiply(new Quaternion().setFromAxisAngle(X, -(state.pitch ?? 0)));
  const { compression = TUNING.suspensionSag, foot = 0, ...rest } = state;
  Object.assign(bike, { speed: 3 }, rest); bike.sim.foot = foot;
  bike.wheels.front.compression = bike.wheels.rear.compression = compression;
  const radius = 0.24 * Math.cos(bike.lean) + 0.07, hub = new Vector3(0, -0.34, -0.74).applyQuaternion(bike.quat);
  bike.pos.set(5, radius - hub.y, -3); bike.wheels.rear.pos.copy(hub).add(bike.pos); // standing on flat ground
  chassis.compose(bike.pos, bike.quat);
  for (let i = 0; i < 90; i++) rider.update(bike, 1 / 60, -bike.steerAngle, chassis);
  return { bike, rider, chassis };
}

/** Twelve outfits in which every top meets every helmet, and every two of tops, trousers, gloves and shoes meet; the race suit comes first. */
const OUTFITS = Array.from({ length: 12 }, (_, i) => { const row = Math.floor(i / 3), one = (shapes, k) => Object.keys(shapes)[k % 3]; return { helmet: Object.keys(HELMETS)[row], top: one(TOPS, i), legs: one(BOTTOMS, row), hands: one(HANDS, i + row), feet: one(FEET, i + 2 * row) }; });
test.afterEach(() => { LIVERY.shape = {}; });

test('the rider stays within its triangle budget, on its own bones, whatever the clothes', () => {
  for (const [i, shape] of OUTFITS.entries()) for (const [quality, most, cast] of [[PROFILES.fast, ...(i ? [36400, 18400] : [35600, 14802])], [PROFILES.high, ...(i ? [66000, 36200] : [60358, 28600])], [PROFILES.ultra, 200000, 110000]]) {
    LIVERY.shape = shape;
    const g = Builder(); addRider(g, quality);
    const { vertices, indices, casters } = g.mesh(), ids = new Uint8Array(vertices), used = new Set();
    assert.ok(indices.length / 3 <= most && casters / 3 <= cast, `${indices.length / 3} triangles, ${casters / 3} cast`);
    for (let i = 0; i < ids.length; i += 28) used.add(ids[i + 25]).add(ids[i + 26]);
    assert.deepEqual([...used].sort((a, b) => a - b), Array.from({ length: 15 }, (_, i) => BONE.pelvis + i));
    assert.ok(new Float32Array(vertices).every((v, i) => i % 7 > 2 || Math.abs(v) < 0.95));
  }
});

test('a piece of ultra lies on its surface with a round border, and says in its UVs what it is', () => {
  const on = ([x, y]) => [[x, y, 0], [0, 0, 1]], rows = [[[0, 0], [0.1, 0]], [[0, 0.2], [0.1, 0.2]]];
  for (const [sewn, kind] of [[{}, 0], [{ ribs: 20 }, 1], [{ holes: true }, 2]]) {
    const g = Builder(); g.fine = 2; g.set(mat('leather', 0)); panel(g, on, rows, 1, 1, 0.005, { sewn });
    const { vertices } = g.mesh(), at = new Float32Array(vertices), uv = new Uint16Array(vertices), points = Array.from({ length: at.length / 7 }, (_, i) => [at[i * 7], at[i * 7 + 1], at[i * 7 + 2], uv[i * 14 + 8] / 65535]);
    for (const [x, y, z] of points) {
      const mx = Math.min(x, 0.1 - x), my = Math.min(y, 0.2 - y);
      assert.ok(mx > -1e-4 && my > -1e-4 && z < 0.0053 && Math.hypot(0.01 - Math.min(mx, 0.01), 0.01 - Math.min(my, 0.01)) < 0.0101, `${x} ${y} ${z}`);
      assert.ok(Math.min(mx, my) < 0.0099 || Math.abs(z - 0.005) < 1e-4);
    }
    assert.deepEqual([...new Set(points.map(([, , , u]) => Math.floor(u * 8)))].sort(), [...new Set([0, kind])]); // the border is sewn whatever lies inside
  }
});

test('an outfit has the parts it says, and no others', () => {
  const all = Object.values(RIDER).flatMap(Object.keys);
  for (const shape of OUTFITS) {
    LIVERY.shape = shape;
    const g = Builder(); addRider(g, PROFILES.high);
    const there = new Set(Array.from(new Set(g.mesh().owners), (owner) => PARTS[owner - 1]));
    assert.deepEqual(all.filter((part) => there.has(part)), all.filter(worn), JSON.stringify(shape));
  }
});

test('a fold is deepest along its line, which slants, and is gone where it ends', () => {
  const fold = folds([[0.2, FRONT, 0.01, 0.01, 0.5, 0.1]]);
  assert.equal(fold(0.2, FRONT), -0.01);
  assert.ok(fold(0.22, FRONT + 0.2) < fold(0.2, FRONT + 0.2), 'no slant');
  assert.ok(Math.abs(fold(0.2, FRONT + 0.3) - fold(0.2, FRONT + 0.3 - Math.PI * 2)) < 1e-9, 'not the same all the way round');
  assert.equal(Math.abs(fold(0.3, FRONT)) + Math.abs(fold(0.2, BACK)), 0);
});

test('arms and legs bend as one skin: at knee and elbow both bones agree on the joint', () => {
  hold({ rider: 0.5, steerAngle: 0.3 });
  for (const side of ['L', 'R']) for (const [inner, outer, length] of [['thigh', 'shin', THIGH], ['upperArm', 'foreArm', UPPER_ARM]]) {
    const [a, b] = [inner, outer].map((name) => { const o = BONE[name + side] * 12; return [0, 1, 2].map((r) => bones[o + r * 4 + 1] * length + bones[o + r * 4 + 3]); });
    a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-5, `${inner}${side}`));
  }
});

test('hands stay on the grips and boots on the pegs in every riding pose', () => {
  for (const rider of [-1, 0, 1]) for (const sway of [-1, 0, 1]) for (const grounded of [true, false]) for (const steerAngle of [-TUNING.steerLock, 0, TUNING.steerLock]) for (const compression of [0, 0.25]) for (const accel of [-8, 8]) {
    const state = { rider, sway, grounded, steerAngle, compression, accel, pitch: 0.4 }, { bike, chassis } = hold(state);
    const worst = Math.max(...misses(bike, chassis));
    assert.ok(worst < 0.005, `${(worst * 1000).toFixed(1)} mm off in ${JSON.stringify(state)}`);
  }
});

test('only the inside foot leaves its peg, and neither boot goes into the ground', () => {
  for (const [state, free] of [[{ lean: 0.85, speed: 9 }, 'R'], [{ lean: -0.85, speed: 9 }, 'L'], [{ speed: 0 }, 'L'], [{ speed: 0, sway: 1 }, 'R'], [{ speed: 2, lean: 0.35, sway: -1, foot: 0.6 }, 'R'], [{ speed: 2, lean: -0.35, foot: 0.6 }, 'L']]) {
    const { bike, chassis } = hold(state), [handL, footL, handR, footR] = misses(bike, chassis);
    assert.ok(Math.max(handL, handR, free === 'L' ? footR : footL) < 0.005);
    assert.ok((free === 'L' ? footL : footR) > 0.2);
    const height = origin(`foot${free}`).y;
    assert.ok(height > 0.099 && height < 0.2, `ankle ${height.toFixed(3)} m up`);
  }
});

test('the head is a world pose, and stays there for the helmet camera: renderer.js leaves it out', () => {
  const { bike, rider, chassis } = hold({ pitch: 0.3 }), { position, quaternion } = rider.head, o = BONE.head * 12;
  assert.ok(position.distanceTo(origin('head')) < 1e-5);
  const up = new Vector3(0, 1, 0).applyQuaternion(quaternion);
  assert.ok(up.distanceTo(new Vector3(bones[o + 1], bones[o + 5], bones[o + 9])) < 1e-5);
  rider.head.visible = false;
  rider.update(bike, 1 / 60, 0, chassis);
  assert.ok(Math.hypot(...bones.subarray(o, o + 3)) > 0.9);
});

test('the camera on the chest sits in front of it, in the middle, whatever the rider does', () => {
  for (const pitch of [-0.5, 0, 0.9]) for (const rider of [-1, 0, 1]) for (const sway of [-1, 0, 1]) {
    const at = hold({ pitch, rider, sway, grounded: true }).rider.head.chest.clone().sub(origin('torso')), o = BONE.torso * 12, along = (k) => at.x * bones[o + k] + at.y * bones[o + 4 + k] + at.z * bones[o + 8 + k];
    assert.ok(Math.abs(along(0)) < 0.01 && along(1) > 0.3 && along(1) < 0.5 && along(2) > 0.15 && along(2) < 0.2, `bike at ${pitch}, body at ${rider}, ${sway}: ${[0, 1, 2].map(along)}`);
  }
});

test('in a wheelie and a stoppie the rider looks where the bike goes, not at the sky or the ground', () => {
  for (const pitch of [-0.8, -0.4, 0, 0.4, 0.8, 1.2]) for (const rider of [-1, 0, 1]) {
    const { head } = hold({ pitch, rider, grounded: true, wheelie: pitch > 0, stoppie: pitch < 0 }).rider, up = Math.asin(new Vector3(0, 0, 1).applyQuaternion(head.quaternion).y);
    assert.ok(up > -0.35 && up < 0.1, `bike at ${pitch}, eyes at ${up} rad`);
  }
});

test('no elbow and no look jumps from one picture to the next: a burnout with the body in and out, a kicker, crashes', () => {
  for (const [name, start, speed, controls, seconds] of [
    ['burnout', {}, 0, (t) => ({ frontBrake: 1, throttle: 1, steer: 1, sway: t % 2 > 1 ? 1 : 0 }), 6],
    ['kicker', { x: -98, z: -120 }, 11, () => ({ throttle: 0.3 }), 1.6],
    ['over the bars', {}, 12, () => ({ frontBrake: 1, weight: 1 }), 4],
    ['lowside', {}, 16, (t) => ({ frontBrake: t > 1 ? 1 : 0, steer: 1, sway: -1 }), 4],
  ]) {
    const bike = createBike({ x: 0, z: 0, yaw: 0, ...start }), rider = createRider(), chassis = new Matrix4();
    let before;
    bike.vel.set(0, 0, speed); bike.speed = bike.sim.wheelSpeed = speed;
    for (let t = 0; t < seconds; t += 1 / 60) {
      const was = bike.crashed;
      stepBike(bike, controls(t), 1 / 60);
      chassis.compose(bike.pos, bike.quat);
      rider.update(bike, 1 / 60, -bike.steerAngle, chassis);
      const { pos, quat } = bike.crashed ? bike.ragdoll : bike, back = quat.clone().invert();
      const elbows = ['L', 'R'].map((s) => { const o = BONE[`upperArm${s}`] * 12; return new Vector3(bones[o + 1], bones[o + 5], bones[o + 9]).multiplyScalar(UPPER_ARM).add(origin(`upperArm${s}`)).sub(pos).applyQuaternion(back); });
      const eyes = new Vector3(0, 0, 1).applyQuaternion(rider.head.quaternion).applyQuaternion(back);
      if (before && was === bike.crashed && !(bike.crashTime < 0.2 && was)) { // for that long the crash carries the rider from the bike into the air
        const far = Math.max(...elbows.map((e, i) => e.distanceTo(before.elbows[i]))), turn = eyes.distanceTo(before.eyes);
        assert.ok(far < 0.12 && turn < 0.3, `${name} at ${t.toFixed(2)} s: an elbow moves ${far} m, the look ${turn} rad`);
      }
      before = { elbows, eyes };
    }
    assert.equal(!!bike.crashed, seconds === 4, name);
  }
});

test('a real crash throws the rider off without breaking a joint', () => {
  const bike = createBike(), rider = createRider(), chassis = new Matrix4();
  for (let i = 0, after = 0; after < 120; i++) {
    assert.ok(i < 900, 'never crashed');
    stepBike(bike, { throttle: 1, weight: -1, clutch: i < 40 ? 1 : 0 }, 1 / 60);
    if (bike.crashed) after++;
    chassis.compose(bike.pos, bike.quat);
    rider.update(bike, 1 / 60, -bike.steerAngle, chassis);
    assert.ok(bones.every(Number.isFinite));
    for (const s of ['L', 'R']) {
      assert.ok(Math.abs(origin(`thigh${s}`).distanceTo(knee(s)) - 0.43) < 1e-4);
      assert.ok(Math.abs(knee(s).distanceTo(origin(`foot${s}`)) - 0.43) < 1e-4);
    }
  }
  assert.ok(origin('pelvis').distanceTo(new Vector3(0, -BELLY, 0).applyQuaternion(bike.ragdoll.quat).add(bike.ragdoll.pos)) < 0.01);
  assert.ok(Math.max(...misses(bike, chassis)) > 0.3);
});

test('the neck goes with the head, so that no open end of it shows beside the helmet when the head tilts back', () => {
  for (const quality of [PROFILES.fast, PROFILES.high]) {
    const g = Builder(); addRider(g, quality);
    const { vertices } = g.mesh(), ids = new Uint8Array(vertices), floats = new Float32Array(vertices), top = {};
    for (let i = 0; i < ids.length; i += 28) if (ids[i + 25] === BONE.pelvis && ids[i + 26] === BONE.torso) top.torso = Math.max(top.torso ?? 0, floats[i / 4 + 1]);
    assert.ok(top.torso > 0.5 && top.torso < 0.59, `the torso ends at ${top.torso} m, its collar at 0.57`);
  }
});

test('the finished rider: faces outwards, one skin round the waist, number on the back and name on top of the chest panel', () => {
  for (const quality of [PROFILES.fast, PROFILES.high]) {
    const g = Builder(); addRider(g, quality);
    const { vertices, indices } = g.mesh(), bytes = new Uint8Array(vertices), floats = new Float32Array(vertices), normals = new Int8Array(vertices), at = (i) => new Vector3(...floats.subarray(i * 7, i * 7 + 3));
    const normal = (i) => new Vector3(normals[i * 28 + 12], normals[i * 28 + 13], normals[i * 28 + 14]).normalize(), info = (i, k) => bytes[i * 28 + k], print = [], panel = [];
    let faces = 0, wrong = 0, trunk = 0, inwards = 0, blended = 0;
    for (let i = 0; i < bytes.length / 28; i++) if (info(i, 25) === BONE.pelvis && info(i, 26) === BONE.torso && info(i, 27) > 25 && info(i, 27) < 230) blended++;
    for (let t = 0; t < indices.length; t += 3) {
      const ids = [...indices.subarray(t, t + 3)], [a, b, c] = ids.map(at), n = b.clone().sub(a).cross(c.clone().sub(a)), mean = ids.reduce((sum, i) => sum.add(normal(i)), new Vector3()), surface = info(ids[0], 24);
      if (n.length() < 1e-9) continue;
      faces++; if (n.dot(mean) <= 0) wrong++;
      if (info(ids[0], 25) !== BONE.torso && info(ids[0], 26) !== BONE.torso) continue;
      if (surface === SURFACE.cloth || surface === SURFACE.leather) { trunk++; if (n.x * a.x + n.z * a.z < 0 && Math.abs(n.y) < n.length() * 0.5) inwards++; }
      if (surface === SURFACE.print) print.push(...ids.map((i) => [at(i), normal(i)])); else if (surface === SURFACE.leather && a.z > 0) panel.push([a, b, c, n.normalize()]);
    }
    assert.ok(wrong / faces < 0.01, `${wrong} of ${faces} faces show their back`);
    assert.ok(trunk > 100 && inwards / trunk < 0.15, `${inwards} of ${trunk} faces of the trunk look inwards`);
    assert.ok(blended > 40, `${blended} points between hip and chest`);
    const back = print.filter(([p]) => p.z < 0).map(([p]) => p.y), chest = print.filter(([p]) => p.z > 0);
    assert.ok(Math.min(...back) > 0.24 && Math.max(...back) > 0.41 && Math.max(...back) < 0.45, `back: ${Math.min(...back)} to ${Math.max(...back)} m`);
    let over = 0;
    for (const [p, up] of chest) for (const [a, b, c, n] of panel) { // how far below the name the panel lies
      const s = a.clone().sub(p).dot(n) / up.dot(n), hit = p.clone().addScaledVector(up, s);
      if (Math.abs(s) > 0.01 || [[a, b], [b, c], [c, a]].some(([u, v]) => v.clone().sub(u).cross(hit.clone().sub(u)).dot(n) < 0)) continue;
      over++; assert.ok(s < 0, `the panel covers the name by ${s} m at ${p.x}, ${p.y}`);
    }
    assert.ok(over > 50, `${over} points of the name over the panel`);
  }
});

test('after a fall the rider lies on the ground: nothing hangs in the air or sinks in, on the way down neither, at any picture rate', () => {
  for (const hz of [25, 60, 144]) for (const [name, speed, controls] of [
    ['over the bars', 14, () => ({ frontBrake: 1, weight: 1 })],
    ['looped out', 4, (t) => ({ throttle: 1, weight: -1, clutch: t < 0.3 ? 1 : 0 })],
    ['lowside', 18, (t) => ({ steer: 0.9, frontBrake: t > 0.6 ? 1 : 0, sway: 1 })],
    ['lowside', 18, (t) => ({ steer: -0.9, frontBrake: t > 0.6 ? 1 : 0, sway: -1 })],
  ]) {
    const bike = createBike({ x: 0, z: -60, yaw: 0 }), rider = createRider(), chassis = new Matrix4(), parts = {};
    bike.vel.set(0, 0, speed); bike.speed = bike.sim.wheelSpeed = speed; bike.gear = 2;
    for (let t = 0; bike.crashTime < 6; t += 1 / hz) {
      assert.ok(t < 20, 'never crashed');
      stepBike(bike, bike.crashed ? {} : controls(t), 1 / hz);
      chassis.compose(bike.pos, bike.quat);
      rider.update(bike, 1 / hz, -bike.steerAngle, chassis);
      if (bike.crashTime < 0.2) continue;
      for (const s of ['L', 'R']) { parts[`hand${s}`] = origin(`hand${s}`); parts[`ankle${s}`] = origin(`foot${s}`); parts[`knee${s}`] = knee(s); }
      for (const [part, up, out] of [['chin', 0, 0.14], ['peak', 0.13, 0.24]]) parts[part] = new Vector3(0, up, out).applyQuaternion(rider.head.quaternion).add(rider.head.position);
      for (const [part, { y }] of Object.entries(parts)) assert.ok(y > (part === 'peak' ? -0.16 : -0.07), // in a roll the head takes a moment to turn over
        `${name}, ${bike.crashTime.toFixed(2)} s: the ${part} is ${y} m deep`);
    }
    assert.equal(bike.crashed, name);
    for (const part of ['handL', 'handR', 'ankleL', 'ankleR']) assert.ok(parts[part].y < 0.15, `${name} at ${hz} Hz: ${part} ${parts[part].y} m up`);
    assert.ok(origin('pelvis').y < 0.2 && origin('torso').y < 0.25 && Math.min(parts.chin.y, parts.peak.y) > -0.04, name);
  }
});
