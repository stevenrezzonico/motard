// Gamepad (standard mapping) and keyboard, merged into one InputState per frame.
import { KEYS, PAD, trigger } from './keys.js';
import { clamp } from './math.js';

const STEER_DEADZONE = 0.12, STEER_CURVE = 1.4;
const BODY_DEADZONE = 0.15, BODY_CURVE = 1.3; // right stick: the rider's body
const BODY_GUARD = 0.27; // tan 15°: a thumb pushing straight drifts sideways by up to this much
const TRIGGER_DEADZONE = 0.04, THROTTLE_CURVE = 1.5, BRAKE_CURVE = 1.4;
const CLUTCH_TAP = 0.14; // s; a quick tap still builds some revs
const A = 0, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15, USUAL = { keys: KEYS, pad: PAD, swap: false }; // A and the D-pad: what moves in the menu, whatever else they do
// Units per second [press, release]. Buttons and keys are on/off, so ramps make them progressive.
const RAMP = { steer: [3.5, 7], weight: [5, 7], sway: [5, 7], throttle: [2.2, 7], frontBrake: [1.5, 8], rearBrake: [3, 10] };

const deadzone = (v, zone) => (Math.abs(v) <= zone ? 0 : Math.sign(v) * Math.min(1, (Math.abs(v) - zone) / (1 - zone)));
const curve = (v, power) => Math.sign(v) * Math.abs(v) ** power;
const larger = (a, b) => (Math.abs(b) > Math.abs(a) ? b : a);

function approach(value, target, [press, release], dt) {
  const step = (Math.abs(target) > Math.abs(value) && value * target >= 0 ? press : release) * dt;
  return value < target ? Math.min(target, value + step) : Math.max(target, value - step);
}

/** Right stick -> [sway, weight]. The deadzone, the curve and full travel work on the distance from the centre, the guard only turns the direction towards the nearest axis. */
function bodyStick(x, y) {
  const push = curve(deadzone(Math.hypot(x, y), BODY_DEADZONE), BODY_CURVE);
  if (!push) return [0, 0];
  const major = Math.max(Math.abs(x), Math.abs(y)), right = deadzone(x / major, BODY_GUARD), forward = deadzone(y / major, BODY_GUARD);
  const scale = push / Math.hypot(right, forward);
  return [right * scale, forward * scale];
}

export const createInputState = () => ({ ramp: { steer: 0, weight: 0, sway: 0, throttle: 0, frontBrake: 0, rearBrake: 0 }, held: {}, tap: 0 });

const pressed = (button) => !!button && (button.pressed || button.value > 0.5);
/** Pure: pressed key codes + gamepad (or null) + memory + which key and button does what -> InputState. `reset`, `camera`, `mute` and `pause` are true for one call per press. `nav` and `ok` are the gamepad in the menu; `ok` comes when A is let go, so that A does not pull the clutch right after it. */
export function mapInput(keys, pad, memory, dt, binds = USUAL) {
  const { ramp, held } = memory, key = (name) => keys.has(binds.keys[name]), button = (name) => pad?.buttons[binds.pad[name]], on = (name) => key(name) || pressed(button(name)), down = (i) => pressed(pad?.buttons[i]);
  const full = (name) => +(key(name) || (!trigger(binds.pad[name]) && pressed(button(name)))), [side, across, along] = binds.swap ? [2, 0, 1] : [0, 2, 3];
  const digital = {
    steer: key('steerRight') - key('steerLeft'), weight: key('forward') - key('back'), sway: key('bodyRight') - key('bodyLeft'),
    throttle: full('throttle'), frontBrake: full('frontBrake'), rearBrake: full('rearBrake'),
  };
  for (const k in ramp) ramp[k] = approach(ramp[k], digital[k], RAMP[k], dt);
  const [sway, weight] = bodyStick(pad?.axes[across] ?? 0, -(pad?.axes[along] ?? 0)); // browsers report stick up as negative
  const pulled = (name, power) => (trigger(binds.pad[name]) ? clamp(deadzone(button(name)?.value ?? 0, TRIGGER_DEADZONE), 0, 1) ** power : 0);
  // With the D-pad, RB turns up/down into zoom. It stays out of the clutch until released, or letting go of the D-pad first would kick the clutch.
  const vertical = on('up') - on('down'), sideways = on('right') - on('left'), ok = down(A), rb = on('clutchOrZoom'), zooming = rb && (held.zooming || ['up', 'down', 'left', 'right'].some(on));
  const clutch = on('clutch') || (rb && !zooming);
  if (zooming && !held.zooming) memory.tap = 0;
  memory.tap = clutch && !held.clutch ? CLUTCH_TAP : Math.max(0, memory.tap - dt);
  const pause = on('pause') || keys.has('Escape');
  const state = {
    steer: larger(ramp.steer, curve(deadzone(pad?.axes[side] ?? 0, STEER_DEADZONE), STEER_CURVE)),
    weight: larger(ramp.weight, weight), sway: larger(ramp.sway, sway),
    throttle: Math.max(ramp.throttle, pulled('throttle', THROTTLE_CURVE)),
    frontBrake: Math.max(ramp.frontBrake, pulled('frontBrake', BRAKE_CURVE)),
    rearBrake: Math.max(ramp.rearBrake, pulled('rearBrake', BRAKE_CURVE)),
    clutch: clutch || memory.tap > 0 ? 1 : 0,
    reset: on('reset') && !held.reset, camera: on('camera') && !held.camera, mute: on('mute') && !held.mute, pause: pause && !held.pause,
    nav: { x: down(RIGHT) - down(LEFT) || Math.round(pad?.axes[0] ?? 0), y: down(UP) - down(DOWN) || -Math.round(pad?.axes[1] ?? 0) }, ok: !!held.ok && !ok && !!pad,
    view: { x: sideways, y: zooming ? 0 : vertical, zoom: (zooming ? vertical : 0) + key('nearer') - key('further') }, // moves the custom camera
    connected: !!pad,
  };
  Object.assign(held, { clutch, zooming, reset: on('reset'), camera: on('camera'), mute: on('mute'), pause, ok });
  return state;
}

/**
 * Some Xbox controllers reach the browser as a plain HID gamepad with no known mapping. Their raw order differs from the
 * standard one: LB and RB sit where LT and RT belong, the triggers are axes running from -1 (released) to 1, and the D-pad is one axis.
 */
export function toStandard(pad) {
  if (!pad || pad.mapping === 'standard') return pad;
  // On an unknown layout axis 3 is often a trigger resting at -1, which would hold the rider fully forward: use only the left stick.
  if (pad.buttons.length < 15 || !/xbox|045e/i.test(pad.id)) return { axes: pad.axes.slice(0, 2), buttons: pad.buttons, vibrationActuator: pad.vibrationActuator };
  const { axes, buttons: raw } = pad, buttons = [];
  const trigger = (v = 0) => ({ value: v === 0 ? 0 : (v + 1) / 2 }); // exactly 0 means nothing reported yet
  for (const [standard, hid] of [[PAD.clutch, 0], [PAD.reset, 1], [PAD.camera, 4], [PAD.rearBrake, 6], [PAD.clutchOrZoom, 7], [PAD.mute, 10], [PAD.pause, 11], [2, 3], [10, 13], [11, 14]]) buttons[standard] = raw[hid]; // the last three: X and the sticks pressed down
  buttons[PAD.frontBrake] = trigger(axes[3]);
  buttons[PAD.throttle] = trigger(axes[4]);
  // The D-pad axis turns clockwise from -1 (up) in eight steps; released it lies outside -1..1.
  const hat = axes[9] ?? 0, step = hat !== 0 && Math.abs(hat) < 1.01 ? Math.round((hat + 1) * 3.5) : -1;
  for (const [name, middle] of [['up', 0], ['right', 2], ['down', 4], ['left', 6]]) buttons[PAD[name]] = { pressed: step >= 0 && [0, 1, 7].includes((step - middle + 8) % 8) };
  return { axes: [axes[0], axes[1], axes[2] ?? 0, axes[5] ?? 0], buttons, vibrationActuator: pad.vibrationActuator }; // the right stick is axes 2 and 5
}

let mine = 0; // index of the pad that was used last
const used = (p) => p.buttons.some((b) => b.pressed);
function findPad() {
  const all = Array.from(navigator.getGamepads?.() ?? []).filter((p) => p?.connected), known = all.filter((p) => p.mapping === 'standard'), pads = known.length ? known : all;
  const last = pads.find((p) => p.index === mine), pad = last && used(last) ? last : pads.find(used) ?? last ?? pads[0] ?? null;
  if (pad) mine = pad.index;
  return toStandard(pad);
}

/** busy(): true while the keys belong to something else, the menu, in which the gamepad's buttons do what they usually do. binds(): { keys, pad, swap }, which key and button does what, and whether the sticks change places. The state also has `button`, the number of the one that was just pressed, or -1, and `motors`, what shakes the gamepad, unless the keys were used last: then it lies on the table. touch: of touch.js, the fingers on the screen, which stand in for a gamepad until a key or a real one is used. */
export function createInput(busy = () => false, binds = () => USUAL, touch = null) {
  const down = new Set(), tapped = new Set(), memory = createInputState();
  let typed = false, fresh = false; // typed: the keys were used last; whether A was up since the menu opened: letting go of a clutch pulled before that chooses nothing
  let was = false, held = []; // whether the menu had the keys; the buttons that were pressed
  const known = (code) => code === 'Escape' || Object.values(binds().keys).includes(code);
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !known(e.code) || busy()) return; // leave browser shortcuts and the menu alone
    e.preventDefault();
    if (e.repeat && e.code === 'Escape') return; // still held from closing the menu, which it would open again
    down.add(e.code);
    if (!e.repeat) tapped.add(e.code);
  });
  addEventListener('keyup', (e) => { if (e.key === 'Meta') down.clear(); else down.delete(e.code); }); // a Mac does not tell which keys were let go while Cmd was down
  addEventListener('blur', () => down.clear());
  return (dt) => {
    const keys = new Set([...down, ...tapped]); // a press shorter than one frame still counts
    tapped.clear();
    const real = findPad(), menu = !!busy();
    if (keys.size || (real && used(real))) touch?.hide();
    if (menu !== was) touch?.clear();
    const pad = touch?.on ? touch.pad : real, now = menu ? USUAL : touch?.on ? { ...binds(), pad: PAD, swap: false } : binds();
    if (menu !== was) { const { tap } = memory; mapInput(keys, pad, memory, 0, now); memory.tap = tap; } // what is still held from before means nothing under another name
    was = menu;
    const state = mapInput(keys, pad, memory, dt, now), buttons = [...pad?.buttons ?? []].map(pressed);
    state.button = buttons.findIndex((on, i) => on && !held[i]); held = buttons;
    if (keys.size) typed = true; else if (pad && used(pad)) typed = false;
    state.motors = typed ? null : pad?.vibrationActuator;
    if (menu) memory.tap = 0; // a quick A that closes the menu must not go on as a tap of the clutch
    state.ok &&= fresh;
    fresh = menu && (fresh || !memory.held.ok);
    return state;
  };
}
