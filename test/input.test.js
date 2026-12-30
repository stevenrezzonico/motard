import test from 'node:test';
import assert from 'node:assert/strict';
import { mapInput, createInput, createInputState, toStandard } from '../src/input.js';

const pad = ({ axes = [0, 0, 0, 0], ...values } = {}) => ({
  axes, buttons: Array.from({ length: 17 }, (_, i) => ({ value: values[i] ?? 0, pressed: (values[i] ?? 0) > 0.5 })),
});
const once = (p, keys = [], memory = createInputState(), dt = 1 / 60) => mapInput(new Set(keys), p, memory, dt);
const hold = (seconds, p, keys, memory = createInputState()) => { let s; for (let t = 0; t < seconds; t += 1 / 60) s = once(p, keys, memory); return s; };
const body = (x, y, p = {}) => { const s = once(pad({ axes: [0, 0, x, -y], ...p })); return [s.sway, s.weight]; }; // right stick, y > 0 is up
const at = (angle, r = 1) => body(r * Math.sin(angle / 57.3), r * Math.cos(angle / 57.3)); // degrees to the right of straight up
const raw = ({ lt = -1, rt = -1, rx = 0, ry = 0, ...values } = {}) => ({ ...pad({ axes: [0, 0, rx, lt, rt, ry, 0, 0, 0, 1.3], ...values }), id: 'XBOX Controller (Vendor: 045e Product: 0b4e)', mapping: '' });

test('gamepad mapping: RT, LT, LB, left stick, A, B, Y', () => {
  const s = hold(0.5, pad({ axes: [1, 0, 0, 0], 7: 1, 6: 1, 4: 1, 0: 1 }), []);
  assert.deepEqual([s.throttle, s.frontBrake, s.rearBrake, s.steer, s.clutch, s.connected], [1, 1, 1, 1, 1, true]);
  assert.deepEqual([body(0, 1), body(0, -1), body(1, 0), body(-1, 0)], [[0, 1], [0, -1], [1, 0], [-1, 0]]); // right stick up is weight forward
  assert.equal(once(pad({ 1: 1 })).reset, true);
  assert.equal(once(pad({ 3: 1 })).camera, true);
  assert.equal(once(pad({ 8: 1 })).mute, true); // View
});

test('an Xbox controller without a browser mapping: triggers are axes 3 and 4, LB is button 6, Y is button 4', () => {
  const read = (p) => { const s = hold(0.5, toStandard(p), []); return [s.throttle, s.frontBrake, s.rearBrake, s.clutch]; };
  assert.deepEqual(read(raw()), [0, 0, 0, 0]);
  assert.deepEqual(read(raw({ rt: 1 })), [1, 0, 0, 0]);
  assert.deepEqual(read(raw({ lt: 1 })), [0, 1, 0, 0]);
  assert.deepEqual(read(raw({ 6: 1 })), [0, 0, 1, 0]); // LB
  assert.deepEqual(read(raw({ 7: 1 })), [0, 0, 0, 1]); // RB is the clutch
  assert.deepEqual(read(raw({ 0: 1 })), [0, 0, 0, 1]);
  assert.deepEqual(read(raw({ lt: 0, rt: 0 })), [0, 0, 0, 0]); // before the first report
  assert.equal(once(toStandard(raw({ 4: 1 }))).camera, true);
  assert.equal(once(toStandard(raw({ 10: 1 }))).mute, true);
  assert.equal(once(toStandard(raw({ 1: 1 }))).reset, true);
  // the D-pad: eight steps clockwise from up on axis 9; -1.29 or 1.29 when released, 0 before the first report
  const dpad = (hat, extra) => { const p = raw(extra); p.axes[9] = hat; const { x, y, zoom } = once(toStandard(p)).view; return [x, y, zoom]; };
  const right = [-5 / 7, -3 / 7, -1 / 7], left = [3 / 7, 5 / 7, 1];
  assert.deepEqual([-1, 1 / 7, ...right, ...left].map((h) => dpad(h)), [[0, 1, 0], [0, -1, 0], [1, 1, 0], [1, 0, 0], [1, -1, 0], [-1, -1, 0], [-1, 0, 0], [-1, 1, 0]]);
  assert.deepEqual([-9 / 7, 9 / 7, 0].map((h) => dpad(h)), [[0, 0, 0], [0, 0, 0], [0, 0, 0]]);
  assert.deepEqual(dpad(-1, { 7: 1 }), [0, 0, 1]); // RB + up zooms in
  const known = { ...pad({ 7: 1 }), id: 'Xbox 360 Controller', mapping: 'standard' };
  assert.equal(toStandard(known), known);
});

test('the right stick never reads a trigger', () => {
  const read = (p) => { const s = once(toStandard(p)); return [s.sway, s.weight]; };
  for (const v of [-1, -0.5, 0.5, 1]) for (const p of [raw({ lt: v }), raw({ rt: v }), raw({ lt: v, rt: v }), raw({ lt: 0, rt: 0 })]) assert.deepEqual(read(p), [0, 0]);
  assert.deepEqual([read(raw({ rx: 1, lt: 1 })), read(raw({ ry: -1, rt: 1 }))], [[1, 0], [0, 1]]);
  for (const n of [2, 3, 5]) { const p = raw(); p.axes.length = n; assert.deepEqual(read(p), [0, 0], `${n} axes`); }
  assert.deepEqual(read({ ...raw(), id: 'Unknown pad' }), [0, 0]); // LT rests at -1 on axis 3 here too
});

test('custom camera: D-pad on a standard pad, or keys', () => {
  assert.deepEqual(once(pad({ 15: 1, 13: 1 })).view, { x: 1, y: -1, zoom: 0 });
  assert.deepEqual(once(pad({ 5: 1, 13: 1 })).view, { x: 0, y: 0, zoom: -1 });
  assert.deepEqual(once(null, ['KeyJ', 'KeyI', 'KeyU']).view, { x: -1, y: 1, zoom: 1 });
});

test('drift inside the deadzones is ignored and there is no jump at their edge', () => {
  const s = once(pad({ axes: [0.1, 0, 0, -0.15], 7: 0.03 }));
  assert.deepEqual([s.steer, s.weight, s.throttle], [0, 0, 0]);
  assert.ok(once(pad({ axes: [0.13, 0, 0, 0] })).steer < 0.01);
  for (let angle = 0; angle < 360; angle += 5) {
    assert.deepEqual(at(angle, 0.149), [0, 0], `${angle}°`);
    const edge = Math.hypot(...at(angle, 0.16));
    assert.ok(edge > 0 && edge < 0.01, `${angle}°: ${edge}`); // round: the same in every direction
  }
});

test('right stick: fine near the centre, full at the end, strong on the diagonal', () => {
  const push = [0.2, 0.4, 0.7, 1].map((v) => body(0, v)[1]);
  assert.ok(push[0] > 0 && push[0] < 0.06 && push[1] < 0.3 && push[2] > 0.5 && push[3] === 1, `${push}`);
  for (const [x, y] of [[0.71, 0.71], [-0.71, 0.71], [0.71, -0.71], [-0.71, -0.71]]) {
    const [sway, weight] = body(x, y);
    assert.ok(sway * Math.sign(x) > 0.7 && weight * Math.sign(y) > 0.7, `${sway}, ${weight}`);
  }
  assert.deepEqual([body(1.02, 0), body(0, -1.02)], [[1, 0], [0, -1]]);
  assert.ok(body(1.02, 1.02).every((v) => v > 0.7 && v <= 1));
});

test('a nearly straight push stays on its axis, and leaving it is smooth', () => {
  for (const off of [-15, -10, 10, 15]) for (const r of [0.3, 0.6, 1]) {
    assert.equal(at(off, r)[0], 0); assert.equal(at(180 + off, r)[0], 0); // forward, back
    assert.equal(at(90 + off, r)[1], 0); assert.equal(at(270 + off, r)[1], 0); // right, left
    assert.ok(at(off, r)[1] >= body(0, r)[1] - 1e-9); // and loses no strength
  }
  for (let angle = 0, last = at(0); angle < 360; angle += 0.5) {
    const now = at(angle + 0.5);
    assert.ok(Math.hypot(now[0] - last[0], now[1] - last[1]) < 0.03, `jump at ${angle}°`);
    last = now;
  }
});

test('triggers are progressive', () => {
  const at = (v) => once(pad({ 7: v })).throttle;
  assert.ok(at(0.25) < 0.15 && at(0.5) > at(0.25) && at(0.5) < 0.5 && at(1) === 1);
});

test('the left stick only steers and the right stick only moves the rider', () => {
  const left = once(pad({ axes: [0.9, 1, 0, 0] })), right = once(pad({ axes: [0, 0, 0.7, 0.7] }));
  assert.ok(left.steer > 0.8 && right.sway > 0.5 && right.weight < -0.5);
  assert.deepEqual([left.sway, left.weight, right.steer], [0, 0, 0]);
  const twoAxes = once(pad({ axes: [0.9, 1] }));
  assert.deepEqual([twoAxes.steer, twoAxes.sway, twoAxes.weight], [left.steer, 0, 0]);
});

test('LB ramps up, so the rear brake is progressive', () => {
  const memory = createInputState(), p = pad({ 4: 1 });
  const first = once(p, [], memory).rearBrake;
  assert.ok(first > 0 && first < 0.2);
  assert.equal(hold(0.5, p, [], memory).rearBrake, 1);
});

test('reset and camera fire once per press', () => {
  const memory = createInputState(), p = pad({ 1: 1 });
  assert.deepEqual([once(p, [], memory).reset, once(p, [], memory).reset], [true, false]);
  once(pad(), [], memory);
  assert.equal(once(p, [], memory).reset, true);
});

test('the menu: Menu or Esc once per press, D-pad or left stick to move, A when it is let go', () => {
  const memory = createInputState(), press = pad({ 9: 1 });
  assert.deepEqual([once(press, [], memory).pause, once(press, [], memory).pause, once(null, ['Escape']).pause], [true, false, true]);
  assert.equal(once(toStandard(raw({ 11: 1 }))).pause, true); // without a browser mapping
  for (const p of [pad({ 13: 1, 15: 1 }), pad({ axes: [0.8, 0.8, 0, 0] })]) assert.deepEqual(once(p).nav, { x: 1, y: -1 });
  assert.deepEqual(Object.values(once(pad({ axes: [0.3, -0.3, 0, 0] })).nav).map(Math.abs), [0, 0]);
  assert.deepEqual([pad({ 0: 1 }), pad({ 0: 1 }), pad(), pad()].map((p) => once(p, [], memory).ok), [false, false, true, false]);
});

test('while the menu is open the keys belong to it', () => {
  const listeners = {};
  globalThis.addEventListener = (type, listener) => { listeners[type] = listener; };
  const read = createInput(() => true);
  delete globalThis.addEventListener;
  listeners.keydown({ code: 'KeyW', preventDefault: () => assert.fail('the letter must reach the name field') });
  assert.equal(read(0.5).throttle, 0);
});

test('A closes the menu and stays out of the clutch, and a clutch pulled before the menu does not close it', () => {
  let shown = true, now = pad();
  const before = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => [now && { ...now, connected: true, mapping: 'standard' }] } });
  globalThis.addEventListener = () => {};
  const read = createInput(() => shown), next = (p) => { now = p; return read(1 / 60); };
  next(pad()); next(pad({ 0: 1 }));
  assert.equal(next(pad()).ok, true, 'a quick A chooses');
  shown = false;
  for (let i = 0; i < 12; i++) assert.equal(next(pad({ 7: 1 })).clutch, 0, 'and is no tap of the clutch');
  assert.equal(next(pad({ 0: 1 })).clutch, 1);
  shown = true;
  next(pad({ 0: 1 }));
  assert.equal(next(pad()).ok, false, 'letting go of the clutch chooses nothing');
  next(pad({ 0: 1 }));
  assert.equal(next(pad()).ok, true);
  next(pad({ 0: 1 }));
  assert.equal(next(null).ok, false, 'nor does a pad that is unplugged');
  delete globalThis.addEventListener;
  Object.defineProperty(globalThis, 'navigator', before);
});

test('a one-frame clutch tap is held long enough to kick', () => {
  for (const button of [0, 5]) { // A, RB
    const memory = createInputState();
    once(pad({ [button]: 1 }), [], memory);
    assert.equal(once(pad(), [], memory).clutch, 1);
    assert.equal(hold(0.2, pad(), [], memory).clutch, 0);
    assert.equal(hold(0.5, pad({ [button]: 1 }), [], memory).clutch, 1);
    assert.equal(once(pad(), [], memory).clutch, 0); // after a long pull it lets go at once
  }
});

test('RB with the D-pad zooms and never pulls the clutch', () => {
  for (const way of [12, 13, 14, 15]) {
    assert.equal(once(pad({ 5: 1, [way]: 1 })).clutch, 0);
    assert.equal(once(pad({ 5: 1, [way]: 1, 0: 1 })).clutch, 1); // A still does
    const memory = createInputState();
    assert.equal(once(pad({ 5: 1 }), [], memory).clutch, 1);
    assert.equal(once(pad({ 5: 1, [way]: 1 }), [], memory).clutch, 0); // RB came first
    assert.equal(once(pad({ 5: 1 }), [], memory).clutch, 0); // the D-pad is let go first
    once(pad(), [], memory);
    assert.equal(once(pad({ 5: 1 }), [], memory).clutch, 1);
  }
});

test('keyboard works without a gamepad', () => {
  const s = hold(1, null, ['KeyW', 'KeyS', 'Space', 'KeyA', 'ArrowDown', 'ShiftLeft']);
  assert.deepEqual([s.throttle, s.frontBrake, s.rearBrake, s.steer, s.weight, s.clutch, s.connected], [1, 1, 1, -1, -1, 1, false]);
  for (const [key, sway, weight] of [['ArrowLeft', -1, 0], ['ArrowRight', 1, 0], ['ArrowUp', 0, 1], ['ArrowDown', 0, -1]]) {
    const memory = createInputState(), read = (s) => [s.sway, s.weight], small = (v) => Math.abs(v) < 0.3;
    const tap = read(hold(0.05, null, [key], memory));
    assert.ok(tap.every(small) && tap[0] * sway + tap[1] * weight > 0, `${key}: ${tap}`);
    assert.deepEqual(read(hold(1, null, [key], memory)), [sway, weight]);
    assert.deepEqual(read(hold(1, null, [], memory)), [0, 0]);
  }
});

test('the arrow keys move the rider and do not scroll the page', () => {
  const listeners = {};
  globalThis.addEventListener = (type, listener) => { listeners[type] = listener; };
  const read = createInput();
  delete globalThis.addEventListener;
  for (const [code, axis, sign] of [['ArrowLeft', 'sway', -1], ['ArrowRight', 'sway', 1], ['ArrowUp', 'weight', 1], ['ArrowDown', 'weight', -1]]) {
    let stopped = false;
    listeners.keydown({ code, preventDefault: () => { stopped = true; } });
    assert.ok(stopped && read(0.1)[axis] * sign > 0, code);
    listeners.keyup({ code });
    read(1);
  }
});

test('Escape that is still held from closing the menu does not open it again; a new press does', () => {
  const listeners = {}, press = (code, repeat = false) => listeners.keydown({ code, repeat, preventDefault() {} });
  let shown = true;
  globalThis.addEventListener = (type, listener) => { listeners[type] = listener; };
  const read = createInput(() => shown);
  delete globalThis.addEventListener;
  press('Escape'); press('KeyW');
  shown = false;
  press('Escape', true); press('KeyW', true);
  const { pause, throttle } = read(0.1);
  assert.ok(!pause && throttle > 0, 'the throttle goes on');
  listeners.keyup({ code: 'Escape' }); press('Escape');
  assert.ok(read(0.1).pause && !read(0.1).pause);
});

test('of two gamepads the one in use counts, and it may be the second', () => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'navigator'), pads = [pad(), pad()];
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => pads.map((p, index) => ({ ...p, index, connected: true, mapping: 'standard' })) } });
  globalThis.addEventListener = () => {};
  const read = createInput(), steer = (first, second) => { pads[0] = first; pads[1] = second; return Math.sign(read(1 / 60).steer); }, left = { axes: [-1, 0, 0, 0] }, right = { axes: [1, 0, 0, 0] };
  assert.deepEqual([steer(pad(left), pad(right)), steer(pad(left), pad({ ...right, 0: 1 })), steer(pad(left), pad(right)), steer(pad({ ...left, 7: 1 }), pad(right))], [-1, 1, 1, -1]);
  delete globalThis.addEventListener;
  Object.defineProperty(globalThis, 'navigator', before);
});

test('keys let go while Cmd was down on a Mac are forgotten with it', () => {
  const listeners = {};
  globalThis.addEventListener = (type, listener) => { listeners[type] = listener; };
  const read = createInput();
  delete globalThis.addEventListener;
  listeners.keydown({ code: 'KeyW', key: 'w', preventDefault() {} });
  assert.ok(read(0.5).throttle > 0);
  listeners.keyup({ code: 'MetaLeft', key: 'Meta' });
  assert.equal(read(0.5).throttle, 0);
});
