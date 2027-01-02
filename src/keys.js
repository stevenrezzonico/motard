// Which key and which button of the gamepad does what, as the player wants it. Two things never share one: whatever had it gets the one that is given up, so nothing is ever out of reach.
const STICKS = [6, 7]; // the triggers: how far they are pulled counts
/** What can be done: [what it is called, its key, its button in the standard order]. The sticks steer and move the body; Escape always opens the menu. */
export const ACTIONS = {
  throttle: ['Throttle', 'KeyW', 7], frontBrake: ['Front brake', 'KeyS', 6], rearBrake: ['Rear brake', 'Space', 4], clutch: ['Clutch', 'ShiftLeft', 0], clutchOrZoom: ['Clutch, or zoom', , 5],
  steerLeft: ['Steer left', 'KeyA'], steerRight: ['Steer right', 'KeyD'], forward: ['Body forward', 'ArrowUp'], back: ['Body back', 'ArrowDown'], bodyLeft: ['Body left', 'ArrowLeft'], bodyRight: ['Body right', 'ArrowRight'],
  reset: ['Reset', 'KeyR', 1], camera: ['Next camera', 'KeyC', 3], up: ['Camera up', 'KeyI', 12], down: ['Camera down', 'KeyK', 13], left: ['Camera left', 'KeyJ', 14], right: ['Camera right', 'KeyL', 15], nearer: ['Camera nearer', 'KeyU'], further: ['Camera further', 'KeyO'],
  mute: ['Sound on or off', 'KeyM', 8], pause: ['Pause', , 9],
};
const usual = (i) => Object.fromEntries(Object.entries(ACTIONS).filter(([, a]) => a[i] !== undefined).map(([name, a]) => [name, a[i]]));
export const KEYS = usual(1), PAD = usual(2), trigger = (button) => STICKS.includes(button);

const BUTTONS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right'];
const NAMES = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', NumpadEnter: 'Num Enter', Escape: 'Esc' };
let printed; // what is printed on the keys of this keyboard, where the browser tells: a W is a Z on a French one
export const layout = globalThis.navigator?.keyboard?.getLayoutMap?.().then((map) => { printed = map; }, () => {});
export const buttonName = (button) => BUTTONS[button] ?? '';
export const keyName = (code = '') => NAMES[code] ?? (/^(Key|Digit|[A-Z][a-z]+$)/.test(code) && printed?.get(code)?.trim().toUpperCase() || code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ').replace(/([a-z])([A-Z])/g, '$1 $2'));
/** Whether a key can be given to something: not those that the browser or the menu needs. */
export const free = (code) => /^[A-Za-z0-9]{1,20}$/.test(code) && !/^(Escape|Tab|Control|Alt|Meta|OS|Context|F\d|Unidentified)/.test(code);

/** Gives a key or a button to something. binds: { throttle: 'KeyW', ... }, all of one kind. */
export function bind(binds, name, to) { const had = Object.keys(binds).find((other) => binds[other] === to); return { ...binds, ...(had && { [had]: binds[name] }), [name]: to }; }
/** Anything in, a full set out: what was stored, if it makes sense, or else the usual ones. */
function sound(raw, first, right) {
  const binds = Object.fromEntries(Object.entries(first).map(([name, was]) => [name, right(raw?.[name]) ? raw[name] : was]));
  return new Set(Object.values(binds)).size === Object.keys(binds).length ? binds : { ...first };
}
export const cleanKeys = (raw) => sound(raw, KEYS, (v) => typeof v === 'string' && free(v)), cleanPad = (raw) => sound(raw, PAD, (v) => Number.isInteger(v) && v >= 0 && v < BUTTONS.length);

/** What the controls are called in a sentence. device: 'touch', 'pad' or 'keys'. */
export function called({ keys, pad, swap }, device) {
  if (device === 'touch') return { throttle: 'left thumb up', frontBrake: 'left thumb down', rearBrake: 'its button', clutch: 'its button', steer: 'left thumb', body: 'right thumb', reset: 'the round arrow' };
  const on = device === 'pad', k = (...names) => names.map((name) => keyName(keys[name])).join(' '), sticks = ['left stick', 'right stick'], [steer, body] = on ? (swap ? sticks.reverse() : sticks) : [k('steerLeft', 'steerRight'), k('forward', 'back', 'bodyLeft', 'bodyRight')];
  return { ...Object.fromEntries(['throttle', 'frontBrake', 'rearBrake', 'clutch', 'reset', 'camera'].map((name) => [name, on ? buttonName(pad[name]) : k(name)])), steer, body };
}

/** The table at the edge of the picture: [what, on the gamepad, on the keyboard]. */
export function guide({ keys, pad, swap }) {
  const k = (...names) => names.map((name) => keyName(keys[name])).join(' '), b = (name) => buttonName(pad[name]), views = ['up', 'down', 'left', 'right'], own = views.some((name) => pad[name] !== PAD[name]), short = (...names) => names.map((name) => b(name).replace(/D-pad (\w+)/, (_, way) => ({ up: '↑', down: '↓', left: '←', right: '→' })[way])).join(' '); // short: or the table would reach the gauges
  return [
    ['Throttle', b('throttle'), k('throttle')], ['Front brake', b('frontBrake'), k('frontBrake')], ['Rear brake', b('rearBrake'), k('rearBrake')], ['Steer', swap ? 'Right stick' : 'Left stick', k('steerLeft', 'steerRight')],
    ['Body (air: flip, whip)', swap ? 'Left stick' : 'Right stick', k('forward', 'back', 'bodyLeft', 'bodyRight')], ['Clutch pop', `${b('clutch')} or ${b('clutchOrZoom')}, release`, k('clutch')], ['Walk backwards', `Stand, ${b('frontBrake')} again`, `${k('frontBrake')} again`],
    ['Reset (twice: start)', b('reset'), k('reset')], ['Next camera', b('camera'), k('camera')], ['Custom camera', own ? `${short(...views)}, ${b('clutchOrZoom')} + ${short('up', 'down')}` : `D-pad, ${b('clutchOrZoom')} + D-pad`, `${k(...views)}, ${k('nearer', 'further')}`], ['Sound on or off', b('mute'), k('mute')], ['Pause, settings', b('pause'), 'Esc'],
  ];
}
