import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMERAS, createCamera } from '../src/camera.js';
import { Quaternion, Vector3 } from '../src/math.js';
import { PARK } from '../src/park.js';
import { createBike, stepBike } from '../src/physics.js';
import { CONTAINERS, contact, heightAt, hidden, walls } from '../src/world.js';

const store = { value: null, saved: null };
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => store.value, setItem: (key, value) => { store.saved = [key, value]; } } });

/** A ride by formula, so nobody's physics can change it: a wheelie, over the ramp, a jump, a stoppie and a crash. */
function ride(seconds, update) {
  const turn = new Quaternion(), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
  const bike = { pos: V(24, 0.65, -40), vel: V(), R: V(), F: V(), quat: new Quaternion(), rates: {}, wheels: { front: { on: null }, rear: { on: null } }, ragdoll: { pos: V() } }, head = { position: V(), visible: true, chest: V() };
  for (let i = 1; i <= seconds * 60; i++) {
    const t = i / 60, yaw = 0.35 * Math.sin(t), speed = 6 + 2 * t, crashed = t > 6;
    bike.wheelie = t > 1 && t < 2.5; bike.stoppie = t > 4 && t < 5.5; bike.grounded = t < 2.8 || t > 3.6; bike.crashed = crashed ? 'lowside' : null;
    bike.pitch = bike.wheelie ? 0.9 : bike.stoppie ? -0.6 : 0; bike.speed = speed; bike.accel = 6 * Math.cos(t * 2); bike.rates.turn = -0.35 * Math.cos(t);
    bike.vel.set(Math.sin(yaw) * speed, 0, Math.cos(yaw) * speed);
    bike.pos.addScaledVector(bike.vel, 1 / 60); bike.pos.y = heightAt(bike.pos.x, bike.pos.z) + (bike.grounded ? 0.65 : 1.8);
    bike.quat.setFromAxisAngle(Y, yaw).multiply(turn.setFromAxisAngle(X, -bike.pitch));
    bike.R.set(-1, 0, 0).applyQuaternion(bike.quat);
    bike.ragdoll.pos.copy(bike.pos).add(V(1, 0.5, 2)); head.position.copy(bike.pos).add(V(0, 0.9, 0.1)); head.chest.copy(bike.pos).add(V(0, 0.6, 0.3));
    update(bike, head, 1 / 60);
  }
}

// Position, rotation and field of view the three.js version gave on that ride, at these seconds.
const TIMES = [2.4, 3.5, 5.4, 8];
const EXPECTED = {
  chase: [
    [26.745138, 1.496223, -22.929082, 0.021713, 0.943258, 0.062958, -0.325315, 61.99503],
    [29.835257, 3.098827, -12.598875, 0.000293, 0.997285, 0.073525, -0.00398, 62.914419],
    [24.054487, 1.612728, 16.691353, -0.01876, 0.961122, 0.06751, 0.267087, 64.509857],
    [26.520392, 2.437949, 65.070831, 0.02582, 0.971952, 0.128534, -0.195247, 66.693845]],
  far: [
    [24.45094, 2.546223, -25.159923, 0.035145, 0.933471, 0.095382, -0.343946, 61.99503],
    [29.696397, 4.148827, -15.795861, 0.000788, 0.995304, 0.096456, -0.008127, 62.914419],
    [25.965738, 2.662728, 14.124814, -0.028258, 0.954852, 0.096523, 0.27954, 64.509857],
    [25.28385, 3.487949, 62.119397, 0.027854, 0.970554, 0.138617, -0.195023, 66.693845]],
  low: [
    [26.994441, 0.457412, -22.307342, -0.018866, 0.928617, -0.047674, -0.367479, 61.99503],
    [28.669367, 1.985238, -11.764069, -0.000129, 0.993561, -0.001132, -0.113292, 62.914419],
    [22.142188, 0.54163, 16.550218, 0.002976, 0.996067, -0.036812, 0.080537, 64.509857],
    [25.372879, 1.308778, 66.514068, 0.009428, 0.925709, 0.023124, -0.377412, 66.693845]],
  side: [
    [24.027036, 1.0786, -18.86565, -0.016288, -0.611981, -0.012608, 0.790604, 52.853593],
    [23.520529, 2.531649, -8.308059, -0.026187, -0.762442, -0.030918, 0.645787, 53.510299],
    [16.242758, 1.130532, 18.068866, -0.014304, -0.808215, -0.019648, 0.588386, 54.649898],
    [21.950228, 1.839607, 72.749961, -0.044009, -0.5298, -0.027543, 0.846532, 56.209889]],
  front: [
    [28.781774, 1.0786, -15.68, -0.02309, -0.052463, -0.001213, 0.998355, 52.853593],
    [27.544392, 2.531649, -2.826682, -0.048208, -0.237258, -0.011789, 0.970178, 53.510299],
    [18.532795, 1.130532, 23.579259, -0.025187, -0.333958, -0.008927, 0.942209, 54.649898],
    [28.571165, 1.839607, 76.325715, -0.055409, 0.011715, 0.00065, 0.998395, 56.209889]],
  trackside: [
    [19.084842, 1.5, -25.440526, -0.020045, -0.844627, -0.031703, 0.534039, 28.1118],
    [27.53302, 1.5, 5.551513, 0.011175, -0.093304, 0.001047, 0.995574, 19.777976],
    [27.53302, 1.5, 5.551513, -0.005425, 0.980884, 0.027635, 0.192545, 24.766788],
    [10.025176, 1.5, 41.516357, 0.002555, 0.958231, 0.008565, -0.285856, 14.063652]],
  drone: [
    [27.751993, 9.7286, -26.007784, 0.053983, 0.912261, 0.385406, -0.127778, 61.99503],
    [30.379467, 11.181649, -14.794575, -0.009009, 0.933523, 0.357631, 0.023517, 62.914419],
    [23.558333, 9.780532, 14.003275, -0.058497, 0.9115, 0.382512, 0.139394, 64.509857],
    [25.637608, 10.489607, 63.055495, 0.088119, 0.879037, 0.433053, -0.178869, 66.693845]],
  helmet: [
    [29.326951, 1.632864, -20.383603, -0.004329, 0.991712, -0.034724, -0.123627, 84],
    [30.001732, 2.75, -7.347785, -0.005333, 0.993584, 0.099691, 0.053149, 84],
    [21.79701, 1.575174, 19.73791, -0.026757, 0.971864, 0.189648, 0.137104, 84],
    [26.520392, 2.437949, 65.070831, 0.02582, 0.971952, 0.128534, -0.195247, 66.693961]],
  torso: [
    [29.299466, 1.25, -20.29213, -0.004329, 0.991712, -0.034724, -0.123627, 84],
    [30.0156, 2.4, -7.277043, -0.005333, 0.993584, 0.099691, 0.053149, 84],
    [21.834907, 1.25, 19.806266, -0.026757, 0.971864, 0.189648, 0.137104, 84],
    [26.520392, 2.437949, 65.070831, 0.02582, 0.971952, 0.128534, -0.195247, 66.693961]],
  custom: [
    [25.938197, 1.795164, -23.225169, 0.032932, 0.923373, 0.081364, -0.373734, 61.99503],
    [27.203389, 3.248214, -12.603381, 0.018539, 0.974684, 0.088333, -0.204559, 62.914419],
    [20.382414, 1.847097, 15.330801, 0.008968, 0.990987, 0.089661, -0.099125, 64.509857],
    [23.43952, 2.556171, 66.664918, 0.060894, 0.862796, 0.107158, -0.490297, 66.693845]],
};

for (const name of CAMERAS) test(`the ${name} camera stands where the owner tuned it`, () => {
  store.value = null;
  const view = createCamera(), { position: p, quaternion: q } = view.camera, at = [];
  while (at.length < CAMERAS.indexOf(name)) at.push(view.cycle());
  let i = 0;
  ride(TIMES.at(-1), (bike, head, dt) => {
    view.update(bike, head, dt);
    const n = TIMES.indexOf(++i / 60);
    if (n < 0) return;
    assert.equal(head.visible, name !== 'helmet' || !!bike.crashed);
    [p.x, p.y, p.z, q.x, q.y, q.z, q.w, view.camera.fov].forEach((v, k) => assert.ok(Math.abs(v - EXPECTED[name][n][k]) < 2e-6, `${TIMES[n]} s, value ${k}: ${v} is not ${EXPECTED[name][n][k]}`));
  });
});

test('the picture is centred on what the camera looks at, straight down too', () => {
  // Straight down has no 'up', so there it tilts by a ten-thousandth.
  const { camera } = createCamera(), target = new Vector3(3, 1, -7);
  for (const from of [[8, 2, 5], [3, 40, -7]]) {
    camera.position.set(...from); camera.aspect = 16 / 9;
    camera.lookAt(target); camera.update();
    const e = camera.viewProj.elements, [x, y, , w] = [0, 1, 2, 3].map((r) => e[r] * target.x + e[r + 4] * target.y + e[r + 8] * target.z + e[r + 12]);
    const far = camera.position.distanceTo(target);
    assert.ok(Math.hypot(x, y) < 2e-4 * w && Math.abs(w - far) < 1e-6, `${x} ${y} ${w}`);
    assert.ok(camera.forward.distanceTo(target.clone().sub(camera.position).divideScalar(far)) < 2e-4);
  }
});

test('wheelies and stoppies swing the camera to the side, unless the player does not want that', () => {
  const aside = (on) => { // how far round the bike it stands from straight behind, at the end of the wheelie and of the stoppie
    const view = createCamera(), seen = [];
    let frame = 0;
    view.setSwing(on);
    ride(5.4, (bike, head, dt) => {
      view.update(bike, head, dt);
      const { x, z } = view.camera.position, turn = Math.atan2(bike.pos.x - x, bike.pos.z - z) - Math.atan2(bike.vel.x, bike.vel.z);
      if (++frame === 144 || frame === 323) seen.push(Math.abs(turn));
    });
    return seen;
  };
  const on = aside(true), off = aside(false);
  assert.ok(on.length === 2 && on.every((a) => a > 0.25) && off.every((a) => a < 0.12), `${on} against ${off}`);
});

test('the custom camera is saved when let go, limited, and survives damaged storage', () => {
  const push = { x: 1, y: 0, zoom: 0 }, still = { x: 0, y: 0, zoom: 0 }, load = (value) => {
    store.value = value; store.saved = null;
    const view = createCamera();
    assert.equal(view.adjust(push, 0.1), 'custom');
    assert.equal(view.adjust(push, 0.1), null);
    assert.equal(store.saved, null); // not while it moves
    view.adjust(still, 0.1);
    assert.equal(store.saved[0], 'motard-camera');
    return JSON.parse(store.saved[1]);
  };
  for (const bad of [null, '{', '{"orbit":1,"tilt":"x","dist":3}']) assert.deepEqual(load(bad), { orbit: 0.94, tilt: 0.22, dist: 4.2 });
  assert.deepEqual(load('{"orbit":0,"tilt":9,"dist":99}'), { orbit: 0.34, tilt: 1.45, dist: 18 });
});

test('in the loop the camera turns over with the bike, stays inside and keeps it in the picture', () => {
  const view = createCamera(), bike = { ...createBike({ x: -82.2, z: -34, yaw: 0.16 }) }, head = { position: new Vector3(), visible: true };
  bike.speed = bike.sim.wheelSpeed = 16; bike.gear = 2; bike.vel.set(16 * Math.sin(0.16), 0, 16 * Math.cos(0.16));
  let low = 1, most = 0;
  for (let i = 0; i < 200; i++) {
    stepBike(bike, { throttle: 0.5 }, 1 / 60);
    head.position.copy(bike.pos).addScaledVector(bike.U, 0.9);
    view.update(bike, head, 1 / 60);
    const { position: eye, quaternion } = view.camera, m = view.camera.viewProj.elements, { x, y, z } = bike.pos, w = m[3] * x + m[7] * y + m[11] * z + m[15];
    low = Math.min(low, new Vector3(0, 1, 0).applyQuaternion(quaternion).y);
    if (i > 10) most = Math.max(most, w > 0 ? Math.hypot(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13]) / w : 9);
    if (y > 4) assert.ok(Math.hypot(eye.y - 6.87, eye.z + 14.86) < 4.9, `the eye is outside at ${eye.y}, ${eye.z}`);
  }
  assert.ok(bike.crashed === null && low < -0.95 && most < 0.5, `${bike.crashed}, up ${low}, ${most} off the middle`);
});

test('back down the high wall the camera stays behind the bike and keeps it in the picture, however slanted it came in', () => {
  for (const off of [0, 0.02, 0.1]) for (const v of [18, 24, 33]) {
    const p = PARK.find((q) => q.name === 'wall'), yaw = p.yaw + off, view = createCamera(), bike = createBike({ x: p.x - 14 * p.sin, z: p.z - 14 * p.cos, yaw }), head = { position: bike.pos, visible: true };
    bike.speed = bike.sim.wheelSpeed = v; bike.gear = 3; bike.vel.set(v * Math.sin(yaw), 0, v * Math.cos(yaw));
    let down = 0;
    for (let i = 0; i < 420 && !bike.crashed; i++) {
      stepBike(bike, {}, 1 / 60); view.update(bike, head, 1 / 60);
      if (bike.vel.y > -4 || bike.pos.y < 6) continue;
      const to = bike.pos.clone().sub(view.camera.position), far = to.length();
      down++; assert.ok(to.x * p.sin + to.z * p.cos > 1.3 && far < 9, `${off}, ${v} m/s: the eye is not out from the wall, ${far} m away`);
      assert.ok(to.divideScalar(far).dot(new Vector3(0, 0, -1).applyQuaternion(view.camera.quaternion)) > 0.9, `${off}, ${v} m/s: the bike leaves the picture at ${bike.pos.y} m`);
    }
    assert.ok(down > 20);
  }
});

test('through the 180 on the high wall the camera stays out of the concrete, clear of the bike, and keeps it in the picture', () => {
  for (const side of [1, -1]) for (const [slant, v, steer, sway] of [[0, 13.5, 0.9, 0.9], [0.1, 12.5, 0.9, 0.9], [0.2, 14.5, 0.9, 0.9], [0.3, 13.5, 0.9, 0.9]]) {
    const p = PARK.find((q) => q.name === 'wall'), yaw = p.yaw + slant * side, across = -15 * side, view = createCamera();
    const bike = createBike({ x: p.x + across * p.cos - 14 * Math.sin(yaw), z: p.z - across * p.sin - 14 * Math.cos(yaw), yaw }), head = { position: bike.pos, visible: true };
    bike.speed = bike.sim.wheelSpeed = v; bike.gear = 2; bike.vel.set(v * Math.sin(yaw), 0, v * Math.cos(yaw));
    let dive = 0;
    for (let i = 0; i < 300 && !bike.crashed; i++) {
      const wall = bike.pos.y > 1 && (bike.pos.x - p.x) * p.sin + (bike.pos.z - p.z) * p.cos > 3;
      stepBike(bike, { throttle: bike.pos.y < 1.5 ? 0.4 : 0, steer: wall && bike.grounded ? -steer * side : 0, sway: wall ? -sway * side : 0 }, 1 / 60); view.update(bike, head, 1 / 60);
      const eye = view.camera.position, to = bike.pos.clone().sub(eye), far = to.length(), at = `${slant * side}, ${v} m/s, ${i}, ${bike.pos.y.toFixed(1)} m up`;
      if (bike.F.y < -0.3) dive++;
      if (bike.pos.y < 4) continue;
      assert.ok(!hidden(eye.x, eye.y, eye.z) && far > 1.8 && far < 8, `${at}: the eye at ${eye.toArray()}, ${far} m from the bike`);
      assert.ok(to.divideScalar(far).dot(new Vector3(0, 0, -1).applyQuaternion(view.camera.quaternion)) > 0.85, `${at}: the bike leaves the picture`);
    }
    assert.ok(!bike.crashed && dive > 10, `${bike.crashed}, ${dive}`);
  }
});

test('no camera is lifted onto the top of the high wall, whichever way the bike stands in its bend', () => {
  const p = PARK.find((q) => q.name === 'wall');
  for (const mode of CAMERAS.filter((name) => name !== 'trackside')) for (const [out, turn] of [[2, 0], [4, 0], [4, 1.6], [4, -1.6], [5, 3.1]]) {
    const view = createCamera(), bike = createBike({ x: p.x + out * p.sin, z: p.z + out * p.cos, yaw: p.yaw + turn }), head = { position: bike.pos, visible: true, chest: bike.pos };
    while (mode !== 'chase' && view.cycle() !== mode);
    for (let i = 0; i < 40; i++) { stepBike(bike, {}, 1 / 60); view.update(bike, head, 1 / 60); }
    assert.ok(view.camera.position.y < bike.pos.y + 11, `${mode}, ${out} m in, turned ${turn}: the eye is ${view.camera.position.y} m up`);
  }
});

test('a camera that keeps its distance does not go through the track of the loop', () => {
  for (const mode of ['far', 'side']) {
    const view = createCamera(), bike = createBike({ x: -82.2, z: -34, yaw: 0.16 }), head = { position: bike.pos, visible: true };
    while (view.cycle() !== mode);
    bike.speed = bike.sim.wheelSpeed = 16; bike.gear = 2; bike.vel.set(16 * Math.sin(0.16), 0, 16 * Math.cos(0.16));
    for (let i = 0; i < 200; i++) {
      stepBike(bike, { throttle: 0.5 }, 1 / 60); view.update(bike, head, 1 / 60);
      const { x, y, z } = view.camera.position, { d } = contact(x, y, z, {});
      assert.ok(d > 0.39, `${mode}: ${d} m from it at ${y}`);
    }
  }
});

test('after a fall from the top of the loop the picture is soon upright again', () => {
  const view = createCamera(), bike = createBike({ x: 0, z: -60, yaw: 0 }), head = { position: bike.pos, visible: true }, { front, rear } = bike.wheels;
  const after = (seconds) => { for (let i = 0; i < seconds * 60; i++) view.update(bike, head, 1 / 60); return new Vector3(0, 1, 0).applyQuaternion(view.camera.quaternion).y; };
  after(0.1);
  bike.pos.y = 9; bike.vel.set(0, 0, 12); front.on = rear.on = {};
  for (let a = 0; a < 3.13; a += 0.05) { for (const { n } of [front, rear]) n.set(0, Math.cos(a), -Math.sin(a)); bike.F.set(0, Math.sin(a), Math.cos(a)); bike.vel.copy(bike.F).multiplyScalar(12); after(0.02); }
  assert.ok(after(0.5) < -0.9, 'on its head with the bike');
  front.on = rear.on = null; bike.crashed = 'looped out'; bike.ragdoll = { pos: bike.pos.clone() }; bike.pos.y = 0.5; bike.vel.set(0, 0, 0);
  assert.ok(after(0.7) > 0, 'on its feet');
});

test('among the containers the camera comes closer instead of looking through steel', () => {
  const c = CONTAINERS.find((o) => o.x === 127), bike = createBike(), camera = createCamera();
  bike.pos.set(c.x, 0.65, c.z + c.halfU + 2); // just past its end, coming from it
  for (let i = 0; i < 120; i++) camera.update(bike, { visible: true, position: bike.pos }, 1 / 60);
  const { x, y, z } = camera.camera.position;
  assert.ok(!hidden(x, y, z) && z < bike.pos.z - 0.5, `${[x, y, z]}`);
});

test('turning round a wreck in the void the camera stays down there with it', () => {
  const bike = createBike(), head = { visible: true, position: bike.pos };
  bike.pos.set(3.5, -39.7, -90); bike.crashed = 'into the void'; bike.ragdoll = { pos: bike.pos.clone() }; // near a wall of the pit
  for (const mode of CAMERAS.filter((m) => !['trackside', 'helmet', 'torso'].includes(m))) {
    const view = createCamera(); while (view.cycle() !== mode);
    let high = -40; for (let i = 0; i < 16 * 60; i++) { view.update(bike, head, 1 / 60); high = Math.max(high, view.camera.position.y); }
    assert.ok(high < -15, `${mode}: up at ${high}`);
  }
});

test('the camera beside the lot sees the bike among the containers', () => {
  const free = (a, b) => { for (let i = 0.05; i < 0.95; i += 0.05) { const [x, y, z] = ['x', 'y', 'z'].map((k) => a[k] + (b[k] - a[k]) * i); if (hidden(x, y, z) || heightAt(x, z) > y) return false; } return true; };
  let n = 0, blind = 0;
  for (let x = 92; x < 154; x += 3) for (let z = 90; z < 151; z += 3) for (let yaw = 0.2; yaw < 6; yaw += 1.57) {
    let open = heightAt(x, z) === 0; walls(x, 0.5, z, 0.6, () => { open = false; });
    if (!open) continue;
    const view = createCamera(), bike = createBike({ x, z, yaw });
    bike.vel.set(Math.sin(yaw) * 10, 0, Math.cos(yaw) * 10); bike.speed = 10;
    while (view.cycle() !== 'trackside');
    view.update(bike, { position: bike.pos, visible: true }, 1 / 60);
    n++; if (!free(view.camera.position, bike.pos)) blind++;
  }
  assert.ok(n > 500 && blind / n < 0.05, `${blind} of ${n} places blind`);
});

test('along a container no camera sits inside the bike', () => {
  const c = CONTAINERS[0];
  for (const gap of [0.5, 0.7, 0.9, 1.2]) for (const mode of CAMERAS.filter((m) => !['trackside', 'helmet', 'torso', 'drone'].includes(m))) for (const side of [-1, 1]) for (const yaw of [0, Math.PI]) {
    const bike = createBike({ x: c.x + side * (c.halfV + gap), z: c.z - Math.cos(yaw) * 5, yaw }), view = createCamera();
    while (mode !== 'chase' && view.cycle() !== mode);
    bike.vel.set(0, 0, Math.cos(yaw) * 3); bike.speed = 3;
    for (let i = 0; i < 200; i++) { bike.pos.z += bike.vel.z / 60; view.update(bike, { position: bike.pos, visible: true }, 1 / 60); assert.ok(view.camera.position.distanceTo(bike.pos) > 0.6, `${mode}, ${gap} m from the steel: ${view.camera.position.distanceTo(bike.pos)}`); }
  }
});
