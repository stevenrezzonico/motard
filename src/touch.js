// Fingers on a screen, read as a gamepad for input.js: the left stick rides, the right one moves the body, and a few buttons.
import { PAD } from './keys.js';
import { clamp } from './math.js';

const REACH = 52; // CSS pixels, about 8 mm: from the middle of a stick to its end
const GUARD = 0.27; // tan 15°, as for the body on the gamepad: a thumb that steers strays this much up or down, which must be no gas and no brake
const REST = 8; // CSS pixels up or down in which the bike rolls
const FAINT = 0.2, BUZZ = 60; // what is weaker than that is not worth the battery; ms the strongest shake lasts, a little longer than rumble.js waits before the next
const PULL = 24; // CSS pixels: from here on a finger in the middle moves the camera

/** Pure: fingers -> a gamepad in the standard order. A finger: { on: the stick 'ride' or 'body', 'view', or the button's name in PAD, dx, dy: how far it is from where it came down, in CSS pixels }. */
export function toPad(fingers) {
  const axes = [0, 0, 0, 0], buttons = Array.from({ length: 16 }, () => ({ value: 0 }));
  const press = (name, by = 1) => { const button = buttons[PAD[name]]; button.value = Math.max(button.value, by); }, part = (d) => clamp(d / REACH, -1, 1);
  for (const { on, dx, dy } of fingers) {
    if (on === 'ride') {
      const free = Math.max(REST, GUARD * Math.min(Math.abs(dx), REACH)), by = clamp((Math.abs(dy) - free) / (REACH - free), 0, 1);
      axes[0] = part(dx); // the rest of input.js keeps a thumb that goes straight up from steering
      press(dy < 0 ? 'throttle' : 'frontBrake', by);
    } else if (on === 'body') { axes[2] = part(dx); axes[3] = part(dy); } else if (on === 'view') {
      if (Math.abs(dy) > PULL) { press(dy < 0 ? 'up' : 'down'); if (fingers.filter((f) => f.on === 'view').length > 1) press('clutchOrZoom'); } else if (Math.abs(dx) > PULL) press(dx < 0 ? 'left' : 'right');
    } else press(on);
  }
  return { axes, buttons };
}

/** The motor of a phone as input.js and rumble.js know it from a gamepad. It is only on or off, so a weaker shake is a shorter one; undefined where there is none, as on an iPhone. */
export const motorOf = (nav) => (nav?.vibrate ? { playEffect(_, { strongMagnitude, weakMagnitude }) {
  const by = Math.max(strongMagnitude, 0.6 * weakMagnitude);
  if (by > FAINT && nav.userActivation?.hasBeenActive !== false) nav.vibrate(Math.round(by * BUZZ)); // before the first tap the browser would only complain
}, reset() { nav.vibrate(0); } } : undefined);

/** The controls on the page. They are there on a device that is made for fingers, or once a finger is used, and go when a key or a gamepad is. */
export function createTouch() {
  const $ = (id) => document.getElementById(id), box = $('touch'), bases = { ride: $('rideStick'), body: $('bodyStick') }, vibrationActuator = motorOf(globalThis.navigator), full = $('wide'), fingers = new Map(); // by pointerId
  const show = (on) => { if (box.hidden !== on) return; box.hidden = !on; clear(); };
  function draw({ on, el, up, x0, y0, dx, dy }) {
    const base = bases[on];
    el?.classList.toggle('on', !up);
    if (!base) return;
    Object.assign(base.style, { left: up ? '' : `${x0}px`, top: up ? '' : `${y0}px` });
    base.firstElementChild.style.transform = up ? '' : `translate(${dx}px, ${dy}px)`;
  }
  const lift = (f) => draw(Object.assign(f, { up: true }));
  function clear() { fingers.forEach(lift); fingers.clear(); }
  function move(f, { clientX: x, clientY: y }) {
    if (bases[f.on]) { f.x0 = clamp(f.x0, x - REACH, x + REACH); f.y0 = clamp(f.y0, y - REACH, y + REACH); } // it follows a thumb that goes too far, so the way back is never long
    draw(Object.assign(f, { dx: x - f.x0, dy: y - f.y0 }));
  }
  box.addEventListener('pointerdown', (e) => {
    e.preventDefault(); // or the button gets the focus
    const el = e.target.closest('button'), { clientX: x, clientY: y } = e, side = x / innerWidth;
    const on = el ? el.dataset.on : y < 0.3 * innerHeight || (side > 0.42 && side < 0.58) ? 'view' : side < 0.5 ? 'ride' : 'body';
    if (!on || (bases[on] && [...fingers.values()].some((f) => f.on === on && !f.up))) return; // one thumb for each stick
    const f = { on, el, x0: x, y0: y };
    fingers.set(e.pointerId, f);
    move(f, e);
  });
  box.addEventListener('pointermove', (e) => { const f = fingers.get(e.pointerId); if (f && !f.up) move(f, e); });
  for (const type of ['pointerup', 'pointercancel']) box.addEventListener(type, (e) => { const f = fingers.get(e.pointerId); if (f) lift(f); });
  box.addEventListener('contextmenu', (e) => e.preventDefault()); // a long press
  for (const type of ['blur', 'resize']) addEventListener(type, clear);
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') show(true); });
  full.hidden = !document.fullscreenEnabled; // not on an iPhone: there it takes the home screen
  full.addEventListener('click', () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation.lock('landscape')).catch(() => {}); }); // not every browser turns the picture
  show(!!globalThis.matchMedia?.('(pointer: coarse)').matches);

  return {
    get on() { return !box.hidden; },
    /** The gamepad they make, once per frame: a tap shorter than that still counts. */
    get pad() { const pad = { ...toPad([...fingers.values()]), vibrationActuator }; for (const [id, f] of fingers) if (f.up) fingers.delete(id); return pad; },
    /** The fingers that are down now mean nothing any more: the menu has opened, and nobody tells when they go up. */
    clear,
    hide() { show(false); },
  };
}
