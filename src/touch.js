// Fingers on a screen, read as a gamepad for input.js: a stick for the left thumb, pedals for the right one, and a few buttons.
import { PAD } from './keys.js';
import { clamp } from './math.js';

const REACH = 52; // CSS pixels, about 8 mm: from the middle of the stick to its end
const GUARD = 0.27; // tan 15°, as on the gamepad: a thumb that pushes straight strays this much to the side
const STRAY = 14, LEAN = 46; // CSS pixels: a thumb that goes up a pedal strays this far sideways; with so much more the body hangs out all the way
const REAR = 0.3, FULL = 0.85; // shares of a pedal's height: below REAR the gas pedal is the rear brake, and from FULL on any pedal is all the way down
const PULL = 24; // CSS pixels: from here on a finger in the middle moves the camera

const beyond = (v, free) => Math.sign(v) * Math.max(0, Math.abs(v) - free);
/** How far the thumb is from the middle of the stick -> [right, up]. Each goes to 1 by itself, so that a corner is both in full. */
export function stick(dx, dy) {
  const most = Math.max(Math.abs(dx), Math.abs(dy)), own = (d) => clamp(beyond(d, GUARD * most) / (1 - GUARD) / REACH, -1, 1);
  return [own(dx), own(-dy)];
}

/** Pure: fingers -> a gamepad in the standard order. A finger: { on: what it is on, dx, dy: how far it went since it came down, in CSS pixels, high: 0 at the foot of its pedal, 1 at the top }. */
export function toPad(fingers) {
  const axes = [0, 0, 0, 0], buttons = Array.from({ length: 16 }, () => ({ value: 0 }));
  const press = (name, by = 1) => { const button = buttons[PAD[name]]; button.value = Math.max(button.value, clamp(by, 0, 1)); };
  for (const { on, dx, dy, high } of fingers) {
    if (on === 'stick') { const [right, up] = stick(dx, dy); axes[0] = right; axes[3] = -up; }
    else if (on === 'view') {
      if (Math.abs(dy) > PULL) { press(dy < 0 ? 'up' : 'down'); if (fingers.filter((f) => f.on === 'view').length > 1) press('clutchOrZoom'); } else if (Math.abs(dx) > PULL) press(dx < 0 ? 'left' : 'right');
    } else if (on === 'gas' || on === 'brake' || on === 'both') {
      if (on !== 'gas') press('frontBrake', on === 'both' ? 1 : high / FULL);
      if (on === 'gas' && high < REAR) press('rearBrake'); else if (on !== 'brake') press('throttle', (high - REAR) / (FULL - REAR));
      axes[2] = clamp(axes[2] + beyond(dx, STRAY) / LEAN, -1, 1);
    } else press(on);
  }
  return { axes, buttons };
}

/** The controls on the page. They are there on a device that is made for fingers, or once a finger is used, and go when a key or a gamepad is. */
export function createTouch() {
  const $ = (id) => document.getElementById(id), box = $('touch'), base = $('stick'), pedals = $('pedals'), full = $('wide'), fingers = new Map(); // by pointerId
  const show = (on) => { if (box.hidden !== on) return; box.hidden = !on; clear(); };
  function draw(f) {
    if (f.on === 'stick') {
      const at = f.up ? null : f;
      Object.assign(base.style, { left: at ? `${at.x0}px` : '', top: at ? `${at.y0}px` : '' });
      base.firstElementChild.style.transform = at ? `translate(${clamp(at.dx, -REACH, REACH)}px, ${clamp(at.dy, -REACH, REACH)}px)` : '';
    } else if (f.el) { f.el.classList.toggle('on', !f.up); f.el.firstElementChild.style.bottom = `${clamp(f.high, 0, 1) * 100}%`; }
  }
  function clear() { for (const f of fingers.values()) draw(Object.assign(f, { up: true })); fingers.clear(); }
  function move(f, { clientX: x, clientY: y }) {
    if (f.on === 'stick') { f.x0 = clamp(f.x0, x - REACH, x + REACH); f.y0 = clamp(f.y0, y - REACH, y + REACH); } // it follows a thumb that goes too far, so the way back is never long
    Object.assign(f, { dx: x - f.x0, dy: y - f.y0, high: (f.foot - y) / f.tall });
    draw(f);
  }
  box.addEventListener('pointerdown', (e) => {
    e.preventDefault(); // or the button gets the focus
    const el = e.target.closest('[data-on]'), { clientX: x, clientY: y } = e, { left, top } = pedals.getBoundingClientRect(), rect = el?.getBoundingClientRect();
    const on = el ? el.dataset.on : x < 0.42 * innerWidth && y > 0.3 * innerHeight ? 'stick' : x < left - 24 || y < top - 40 ? 'view' : ''; // beside the pedals: a thumb that missed them
    if (!on || (on === 'stick' && [...fingers.values()].some((f) => f.on === on && !f.up))) return;
    const f = { on, el, x0: x, y0: y, foot: rect?.bottom ?? 0, tall: rect?.height || 1 };
    fingers.set(e.pointerId, f);
    move(f, e);
  });
  box.addEventListener('pointermove', (e) => { const f = fingers.get(e.pointerId); if (f && !f.up) move(f, e); });
  for (const type of ['pointerup', 'pointercancel']) box.addEventListener(type, (e) => { const f = fingers.get(e.pointerId); if (f) draw(Object.assign(f, { up: true })); });
  box.addEventListener('contextmenu', (e) => e.preventDefault()); // a long press
  for (const type of ['blur', 'resize']) addEventListener(type, clear);
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') show(true); });
  full.hidden = !document.fullscreenEnabled; // not on an iPhone: there it takes the home screen
  full.addEventListener('click', () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation.lock('landscape')).catch(() => {}); }); // not every browser turns the picture
  show(!!globalThis.matchMedia?.('(pointer: coarse)').matches);

  return {
    get on() { return !box.hidden; },
    /** The gamepad they make, once per frame: a tap shorter than that still counts. */
    get pad() { const pad = toPad([...fingers.values()]); for (const [id, f] of fingers) if (f.up) fingers.delete(id); return pad; },
    /** The fingers that are down now mean nothing any more: the menu has opened, and nobody tells when they go up. */
    clear,
    hide() { show(false); },
  };
}
