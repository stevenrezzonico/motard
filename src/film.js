// The replay on the page: its bar, and what the gamepad and the keyboard do while it runs.
import { called } from './keys.js';
import { drags } from './drag.js';

const TURN = 0.0047, WIND = 6, SLOW = 0.25; // of the camera per pixel dragged; seconds wound per second with the stick all the way over; while the front brake is held

/** camera(name): says which one it is now. leave(): called when the player has seen enough. */
export function createFilm(replay, scene, sound, cones, camera, leave) {
  const $ = (id) => document.getElementById(id), box = $('film'), place = $('filmAt'), play = $('filmPlay'), speed = $('filmSpeed'), hint = $('filmHint');
  let held = false, shown = '';
  const toggle = () => { if (replay.still && replay.at >= replay.end) replay.seek(0); replay.still = !replay.still; };
  const adjust = (x, y, zoom) => camera(scene.adjustCamera({ x, y, zoom }, 1));
  drags(box, (e) => e.target === box, (dx, dy) => adjust(dx * TURN, dy * 2 * TURN, 0), (by) => adjust(0, 0, Math.log(by) / 1.2));
  for (const [el, press] of [[play, toggle], [speed, replay.slower], [$('filmCamera'), () => camera(scene.cycleCamera())], [$('filmDone'), leave]]) {
    el.addEventListener('pointerdown', (e) => e.preventDefault()); // or it gets the focus, and then the keys
    el.addEventListener('click', press);
  }
  place.addEventListener('input', () => replay.seek(+place.value));
  place.addEventListener('change', () => place.blur());

  return {
    start(binds, device) {
      const c = called(binds, device);
      hint.textContent = device === 'touch' ? 'Drag to look round, two fingers zoom' : `${c.rearBrake}: stop or go on. ${c.frontBrake}: slow. ${c.steer}: wind. ${c.camera}: next camera. ${c.reset}: back.`;
      box.hidden = false; held = true;
      replay.start(); scene.snapCamera();
    },
    stop() { box.hidden = true; replay.stop(); },
    /** One picture, dt seconds after the last one. */
    update(controls, dt) {
      if (controls.pause || controls.reset) return leave();
      const press = controls.rearBrake > 0.05; // a key's brake comes on over some pictures
      if (press && !held) toggle();
      held = press;
      if (controls.steer) replay.seek(replay.at + controls.steer * WIND * dt);
      camera(controls.camera ? scene.cycleCamera() : scene.adjustCamera(controls.view, dt));
      const { events, jumped, dt: went } = replay.step(controls.frontBrake > 0.3 ? dt * SLOW : dt);
      if (jumped) scene.snapCamera();
      if (replay.still) sound.rest(); else sound.update(replay.bike, cones, events, dt);
      if (document.activeElement !== place) place.value = replay.at;
      const now = `${replay.end}${replay.still}${replay.speed}`;
      if (now !== shown) { shown = now; place.max = replay.end; play.className = replay.still ? 'still' : ''; play.ariaLabel = replay.still ? 'Go on' : 'Stop'; speed.textContent = { 1: '1×', 0.5: '½×', 0.25: '¼×' }[replay.speed]; }
      scene.render(replay.bike, replay.model.head, went, null, true);
    },
  };
}
