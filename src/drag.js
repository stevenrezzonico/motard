// A mouse or fingers on a picture: one turns it, two or the wheel zoom, and one that stays where it is clicks.
const CLICK = 5, CLOSER = 1 / 0.9; // px a click may wander; zoom per notch of the wheel

/** el: what hears them. starts(event): whether one that comes down there is meant. turn(dx, dy): by so many pixels. zoom(by): more than 1 is closer. */
export function drags(el, starts, turn, zoom, click = () => {}) {
  const held = new Map(); // where each is, by pointerId
  let far = 0;
  const gap = () => { const [a, b] = held.values(); return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  el.addEventListener('pointerdown', (e) => {
    if (!starts(e)) return;
    far = held.size ? Infinity : 0;
    held.set(e.pointerId, { x: e.clientX, y: e.clientY }); el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    const p = held.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y, before = held.size > 1 && gap();
    p.x = e.clientX; p.y = e.clientY; far += Math.abs(dx) + Math.abs(dy);
    if (before) zoom(gap() / before); else if (far > CLICK) turn(dx, dy);
  });
  el.addEventListener('pointerup', (e) => { if (held.delete(e.pointerId) && far <= CLICK) click(e); });
  el.addEventListener('pointercancel', (e) => { held.delete(e.pointerId); });
  el.addEventListener('wheel', (e) => { if (starts(e)) { e.preventDefault(); zoom(e.deltaY > 0 ? 1 / CLOSER : CLOSER); } }, { passive: false });
}
