// The cameras: where each one stands, how it follows the bike, and the matrix the renderer draws with.
import { WIDER } from './map.js';
import { LOT, contact, heightAt, hidden, walls } from './world.js';
import { Vector3, Quaternion, Matrix4, clamp, lerp, smoothstep } from './math.js';

const { sin, cos, acos, PI, min, max, abs, hypot, atan2, exp } = Math;
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);

// orbit: angle round the bike from straight behind, > 0 to the rider's right. up: height above it. ahead: how far in front
// of the bike the camera looks. live: how much it swings out in wheelies and stoppies.
const VIEWS = {
  chase: { dist: 3.3, up: 0.95, ahead: 2.6, live: 1 },
  far: { dist: 6.5, up: 2, ahead: 3, live: 1 },
  low: { orbit: 0.35, dist: 2.7, up: -0.18, ahead: 1.4, live: 0.5 },
  side: { orbit: PI / 2, dist: 5.2, up: 0.35, ahead: 0.35, fov: 50 },
  front: { orbit: PI - 0.4, dist: 4.4, up: 0.35, ahead: 0, fov: 50 },
  trackside: {}, // stands beside the lot and films the bike going past
  drone: { dist: 5.5, up: 9, ahead: 3, live: 0 },
  helmet: {},
  torso: {}, // strapped to the chest
  custom: {}, // placed by the player
};
export const CAMERAS = Object.keys(VIEWS);
const CUSTOM = { orbit: 0.6, tilt: 0.22, dist: 4.2 }, SAVED = 'motard-camera';

function loadCustom() {
  try { // storage can be blocked, and what it holds may be damaged
    const saved = JSON.parse(localStorage.getItem(SAVED));
    if (Object.keys(CUSTOM).every((k) => Number.isFinite(saved[k]))) return limitCustom({ ...saved });
  } catch { /* use the default */ }
  return { ...CUSTOM };
}
function limitCustom(c) {
  c.orbit = atan2(sin(c.orbit), cos(c.orbit));
  c.tilt = clamp(c.tilt, -0.1, 1.45);
  c.dist = clamp(c.dist, 1.6, 18);
  return c;
}

/** Looks down its own -Z. Call update() after changing anything. */
function createLens() {
  const x = new Vector3(), y = new Vector3(), z = new Vector3(), m = new Matrix4();
  return {
    position: new Vector3(), quaternion: new Quaternion(), fov: 60, aspect: 1, near: 0.12, far: 900 * WIDER, // fov: vertical, degrees
    viewProj: new Matrix4(), forward: new Vector3(0, 0, -1),
    lookAt(target, up = Y) {
      z.subVectors(this.position, target).normalize();
      if (x.crossVectors(up, z).lengthSq() === 0) { z.z += 0.0001; x.crossVectors(up, z.normalize()); } // straight up or down
      this.quaternion.setFromRotationMatrix(m.makeBasis(x.normalize(), y.crossVectors(z, x), z));
    },
    update() {
      m.compose(this.position, this.quaternion).invert();
      this.viewProj.makePerspective(this.fov, this.aspect, this.near, this.far).multiply(m);
      this.forward.set(0, 0, -1).applyQuaternion(this.quaternion);
    },
  };
}

export function createCamera() {
  const camera = createLens(), look = new Vector3(), v = new Vector3(), q = new Quaternion(), headQuat = new Quaternion(), post = new Vector3(), nod = new Quaternion();
  // On the walls of the stunt park the world tilts for the camera: which way is up there, which way the bike goes, and how much that counts.
  const up = new Vector3(0, 1, 0), way = new Vector3(), to = new Vector3(), side = new Vector3(), spot = new Vector3(), top = new Vector3(), ground = { d: 0, x: 0, y: 1, z: 0, on: null };
  let wall = 0;
  // Cameras look down -Z and the bike faces +Z; the rider's own cameras look a little down, at the road.
  const FACE = new Quaternion(0, 1, 0, 0).multiply(new Quaternion().setFromAxisAngle(X, -0.2));
  const custom = loadCustom();
  let swings = true, worn = false;
  let mode = 'chase', snap = true, time = 0, yaw = 0, spun = 0, pull = 0, swing = 0, air = 0, pace = 0, focusY = 0, lift = 0, crash = 0, fov = 60, near = 1, unsaved = false;
  /** How far to go towards a goal in this frame; all the way after a change of camera. */
  const k = (rate) => (snap ? 1 : 1 - exp(-rate * time));

  /** How much of the way from the bike to a point is free of containers, of the high wall and of the rock round the void: 1 for all of it. */
  function sight(pos, x, y, z) {
    for (let i = 0.15; i < 1.01; i += 0.05) { // up to the camera itself: the steps do not add up to 1 exactly
      const px = lerp(pos.x, x, i), py = lerp(pos.y, y, i), pz = lerp(pos.z, z, i);
      const over = heightAt(px, pz) - py;
      if (hidden(px, py, pz) || over > 8 || (py < -4 && over > 0)) return i - 0.1;
    }
    return 1;
  }

  /** Moves the camera out of whatever it stands in or too near to, if that is as steep as this: the upward part of its normal. */
  function keepOut(steep) {
    contact(camera.position.x, camera.position.y, camera.position.z, ground);
    if (ground.d < 0.4 && ground.y <= steep) camera.position.addScaledVector(spot.set(ground.x, ground.y, ground.z), 0.4 - ground.d);
  }

  /** Puts the trackside camera ahead of the bike, on whichever side is free. */
  function standAhead(pos) {
    const far = 9 + pace * 0.9;
    for (const [ahead, side] of [[far, 5], [far, -5], [far, 9], [far, -9], [5, 3], [5, -3], [0, 6], [0, -6], [-5, 0]]) { // among containers only a near place sees the bike
      const x = clamp(pos.x + sin(yaw) * ahead - cos(yaw) * side, 3 - LOT, LOT - 3), z = clamp(pos.z + cos(yaw) * ahead + sin(yaw) * side, 3 - LOT, LOT - 3);
      let free = hypot(x - pos.x, z - pos.z) > 4 && heightAt(x, z) > -9; // not down in the void
      walls(x, 0.5, z, 0.6, () => { free = false; });
      post.set(x, heightAt(x, z) + 1.5, z);
      if (free && sight(pos, post.x, post.y, post.z) === 1) return;
    }
  }

  /** Turns `up` and `way` with the wall the bike rides on, and back again once it has left it. */
  function tilt({ wheels: { front, rear }, vel, F, speed, crashed }, dt) {
    const on = !crashed && (front.on || rear.on);
    to.set(0, 0.3, 0); // a little less than the wall itself
    if (on) { if (front.on) to.add(front.n); if (rear.on) to.add(rear.n); }
    to.normalize();
    const steep = (on && to.y < 0.97) || (up.y < 0.995 && !snap);
    if (wall === 0 || snap) { up.copy(Y); way.set(sin(yaw), 0, cos(yaw)); if (snap) wall = 0; }
    if (!steep && wall < 0.01) { wall = 0; return; }
    wall += ((steep ? 1 : 0) - wall) * k(steep ? 7 : 3);
    const far = acos(clamp(up.dot(to), -1, 1)), part = on ? far * k(9) : min(far * k(2.5), 3 * dt); // by the angle: after a fall from a ceiling the straight way there would leave the picture on its head for seconds
    if (far > 1e-3) up.multiplyScalar(sin(far - part)).addScaledVector(to, sin(part)).normalize();
    const v = vel.length();
    to.copy(F).lerp(side.copy(vel).divideScalar(v || 1), speed < 0 && !crashed ? 0 : smoothstep(v, 3, 9)); // rolling back down must not turn the view round
    way.lerp(to, k(8)).addScaledVector(up, -way.dot(up)).normalize();
  }

  /** Follows the bike for dt seconds. Returns whether the camera was put elsewhere instead of moving there. */
  function update(bike, head, dt) {
    let jumped = snap;
    time = dt;
    const { pos, vel, R, F } = bike, flat = hypot(vel.x, vel.z);
    const onRider = (mode === 'helmet' || mode === 'torso') && !bike.crashed, name = onRider || (mode !== 'helmet' && mode !== 'torso') ? mode : 'chase', view = VIEWS[name];
    if (onRider !== worn) jumped = true; // a fall throws the view off the rider
    worn = onRider;
    head.visible = name !== 'helmet';
    // Follow the bike's heading, and the travel direction only at speed, so a fast drift shows its angle; rolling back must not turn the view round.
    const dive = !bike.grounded && bike.speed > 0 ? smoothstep(-F.y, 0, 0.3) * smoothstep(flat, 1, 4) : 0; // nose down beside a wall the axle would put the camera into the wall
    const follow = bike.crashed ? 1 : bike.speed < 0 && bike.grounded ? 0 : max(dive, smoothstep(flat, 4, 12)), rl = hypot(R.x, R.z) || 1; // the axle gives the heading: the nose has none in a vertical wheelie
    const hx = lerp(R.z / rl, vel.x / (flat || 1), follow), hz = lerp(-R.x / rl, vel.z / (flat || 1), follow);
    crash += ((bike.crashed ? 1 : 0) - crash) * k(1.6);
    tilt(bike, dt);
    if (bike.crashed && !snap) yaw += 0.4 * crash * dt; // drift round the wreck
    else if (wall > 0.5) { if (up.y > 0.3) yaw = atan2(way.x, way.z); } // upside down the way over the ground says nothing
    else if (hypot(hx, hz) > 0.2) {
      // A burnout turn takes the camera along. Only a donut that keeps going, or a spin on one wheel, leaves it on its side, and it swings back behind without whipping.
      const rate = abs(bike.rates.turn), turn = atan2(hx, hz) - yaw;
      spun = rate > 1.2 ? spun + rate * dt : 0;
      const spinning = (1 - follow) * smoothstep(rate, 1.8, 3.5) * (bike.wheelie || bike.stoppie ? 1 : smoothstep(spun, 2.6, 3.8));
      const step = atan2(sin(turn), cos(turn)) * k(4.5);
      yaw += snap ? step : clamp(step * (1 - spinning), -2.4 * dt, 2.4 * dt);
    }
    // Hard acceleration leaves the camera behind, braking brings it close. Wheelies and stoppies swing it to the side.
    pull += (clamp(bike.accel * 0.085, -0.75, 1.1) - pull) * k(2.6);
    const lean = swings && bike.grounded && !bike.crashed && (bike.wheelie || bike.stoppie) ? smoothstep(abs(bike.pitch), 0.2, 1) * (bike.stoppie ? -0.75 : 0.6) : 0;
    swing += (lean - swing) * k(1.7);
    air += ((bike.grounded ? 0 : 1) - air) * k(2.4);
    pace += (min(flat, 35) - pace) * k(2);
    focusY = clamp(focusY + (pos.y - focusY) * k(9), pos.y - 1.2, pos.y + 1.2); // in a long fall the bike would leave the picture

    let want = view.fov ? view.fov + pace * 0.3 : 58 + pace * 0.42;
    if (onRider) {
      // The rider's eyes stay near the horizon in wheelies and stoppies, and turn with the bike in flips.
      q.copy(bike.quat).multiply(nod.setFromAxisAngle(X, bike.pitch * 0.7 * (1 - air)));
      headQuat.slerp(q, k(18));
      if (name === 'torso') camera.position.copy(head.chest); else camera.position.set(0, 0.05, 0.13).applyQuaternion(headQuat).add(head.position);
      camera.quaternion.copy(headQuat).multiply(FACE);
      want = 84;
    } else {
      headQuat.copy(bike.quat);
      const target = v.copy(pos), s = sin(yaw), c = cos(yaw);
      if (bike.crashed) target.lerp(bike.ragdoll.pos, 0.5);
      if (name === 'trackside') {
        const far = hypot(post.x - pos.x, post.z - pos.z), passed = (post.x - pos.x) * s + (post.z - pos.z) * c < 0;
        if (snap || far > 45 || (passed && far > 16 && !bike.crashed)) { standAhead(pos); jumped = true; }
        camera.position.copy(post);
        look.copy(target);
        want = clamp(2 * atan2(2.6, camera.position.distanceTo(target)) * (180 / PI), 14, 62);
      } else {
        let { orbit = 0, dist, up: high, ahead, live = 0 } = view;
        if (name === 'custom') {
          orbit = custom.orbit;
          dist = custom.dist * cos(custom.tilt);
          high = 0.15 + custom.dist * sin(custom.tilt);
          ahead = 1.5 * max(0, cos(orbit));
        }
        const swung = swing * live, a = yaw + orbit + swung;
        dist += pace * 0.035 + air * 1.1 + crash * 1.3;
        camera.position.set(target.x - sin(a) * dist - s * pull, focusY + high + pace * 0.008 + air * 0.35 + crash * 0.7 - abs(swung) * 0.35, target.z - cos(a) * dist - c * pull);
        ahead *= (1 - crash) * (1 - abs(swung) * 0.8);
        look.set(target.x + s * ahead, lerp(focusY, target.y, crash) + 0.2, target.z + c * ahead);
        if (wall) { // the same place, but seen from the wall
          const near = 0.85 * dist + pull;
          side.crossVectors(up, way);
          spot.copy(target).addScaledVector(way, -cos(orbit) * near).addScaledVector(side, -sin(orbit) * near).addScaledVector(up, min(high, 2.6) + pace * 0.008);
          camera.position.lerp(spot, wall);
          look.lerp(spot.copy(target).addScaledVector(way, ahead).addScaledVector(up, 0.2), wall);
        }
      }
      if (name !== 'trackside') { // a container in between brings the camera closer
        const free = sight(target, camera.position.x, camera.position.y, camera.position.z);
        near += (free - near) * k(free < near ? 25 : 3);
        if (near < 0.999) { camera.position.lerp(target, 1 - near); camera.position.y += 1.3 * (1 - near); } // and higher, or it would end up inside the bike
      }
      if (name !== 'trackside') keepOut(0.7); // out of an upright wall first, or it would be lifted onto the top of it
      // Lift the camera until its line to the bike clears the ramps.
      let need = 0;
      for (let i = 0.25; i <= 1; i += 0.25) {
        const g = heightAt(lerp(pos.x, camera.position.x, i), lerp(pos.z, camera.position.z, i)) + 0.4;
        need = max(need, focusY + (g - focusY) / i - camera.position.y);
      }
      lift += (min(need, 5) - lift) * k(need > lift ? 14 : 3);
      camera.position.y = max(camera.position.y + lift * (1 - wall), heightAt(camera.position.x, camera.position.z) + 0.3);
      if (wall) keepOut(1);
      camera.lookAt(look, name === 'trackside' ? Y : top.copy(Y).lerp(up, wall));
    }
    camera.fov = fov += (want - fov) * k(6);
    camera.update();
    snap = false;
    return jumped;
  }

  /** Moves the custom camera; from any other view it switches to it first. Returns 'custom' on that switch. */
  function adjust({ x, y, zoom }, dt) {
    if (!x && !y && !zoom) {
      if (unsaved) try { localStorage.setItem(SAVED, JSON.stringify(custom)); } catch { /* it still works until the page closes */ }
      unsaved = false;
      return null;
    }
    custom.orbit += x * 1.7 * dt;
    custom.tilt += y * 0.9 * dt;
    custom.dist *= exp(-zoom * 1.2 * dt);
    limitCustom(custom);
    unsaved = true;
    if (mode === 'custom') return null;
    mode = 'custom'; snap = true;
    return mode;
  }

  return { camera, update, adjust, sight, /** Whether wheelies and stoppies swing it to the side. */ setSwing(on) { swings = on; }, cycle() { mode = CAMERAS[(CAMERAS.indexOf(mode) + 1) % CAMERAS.length]; snap = true; return mode; }, snap() { snap = true; } };
}
