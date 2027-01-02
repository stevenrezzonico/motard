// Puts the picture together: what stands still and what moves as two meshes, the textures, the camera and the effects.
import { createCamera } from './camera.js';
import { poseCones } from './cones.js';
import { createLines } from './lines.js';
import { lawn } from './ground-look.js';
import { createLitter } from './litter.js';
import { createArt } from './livery.js';
import { Vector3 } from './math.js';
import { fitParts, startParts } from './parts.js';
import { PROFILES } from './quality.js';
import { createRenderer } from './renderer.js';
import { stir } from './rings.js';
import { createSkids, createWetTracks } from './skids.js';
import { createSmoke } from './smoke.js';
import { createSparks } from './sparks.js';
import { heightAt } from './world.js';

const free = (gl) => gl?.getExtension('WEBGL_lose_context')?.loseContext();
/** Whether what was drawn came to nothing. Other errors of WebGL may be harmless. */
function failed(gl) {
  for (let e; (e = gl.getError());) if (e === gl.INVALID_FRAMEBUFFER_OPERATION || e === gl.OUT_OF_MEMORY) return true;
  return gl.isContextLost();
}

/** canvas: the one on the page; a profile puts another in its place. model: from createBikeModel(). Call setProfile() before anything else. */
export function createScene(canvas, cones, model) {
  const view = createCamera(), { camera } = view, focus = new Vector3(), bikeAt = new Vector3();
  let parts, whole, renderer, effects, quality, ratio, density, standing = false, lost = null, plain, loading = false, jumped = true, finest = 0, room = 1, sharp = 0, bare = false; // plain: the shaders that take longest are still on their way, and simpler ones draw; loading: the parts are, at the start

  function resize() {
    renderer.resize(ratio);
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
  }
  function fullResolution() { density = devicePixelRatio; ratio = Math.min(density || 1, Math.max(quality.ratio, finest)); resize(); }
  const draw = (at, dt, inHead, ghost) => { if (density !== devicePixelRatio) fullResolution(); renderer.draw(camera, at, effects, dt, jumped, inHead, sharp, ghost); jumped = false; };
  const faulty = () => { draw(bikeAt, 0); return quality.hdr && failed(renderer.gl); }; // the simplest profile has none below it: better a picture with faults than none
  /** Waits for the shaders the first picture needs and draws one. Throws if this card cannot. */
  function prove() {
    renderer.ready();
    plain = !renderer.complete();
    jumped = true;
    if (faulty()) throw new Error('the graphics card cannot draw it');
  }
  /** Takes the real shaders over as soon as they are ready. If this card cannot draw with them, `lost` tells it; the simplest profile then keeps the simpler ones. */
  function settle() {
    if (!plain || lost) return;
    try { plain = !renderer.complete(); if (!plain) { jumped = true; if (faulty()) lost = { hidden: false }; } } catch (error) {
      console.error(error);
      plain = false; if (quality.hdr) lost = { hidden: false };
    }
  }
  /** name: of quality.js; more: numbers to try in place of the profile's own, for scripts. Throws, and leaves the picture as it was, when this card cannot draw it; if that shows only later, once the parts are there at the start or the last shaders, `lost` tells it. */
  function setProfile(name, more) {
    const old = { canvas, renderer, effects, quality, ratio, plain }, next = canvas.cloneNode(); // a new canvas with a new context: nothing of the old profile can stay behind
    next.addEventListener('webglcontextlost', () => { if (next === canvas) lost = { hidden: document.hidden }; });
    canvas.before(next); // it needs a place on the page to have a size; the old one covers it
    canvas = next;
    quality = { ...PROFILES[name], ...more };
    if (parts) fitParts(parts, model, cones, quality, bare);
    else {
      parts = startParts(quality);
      canvas.style.visibility = 'hidden'; // it is black until something is drawn
      loading = true;
      whole = parts.whole.then(() => { // only now, so that the card gets on with the shaders while the page is busy with the parts
        loading = false;
        try { prove(); } catch (error) {
          if (!quality.hdr) throw error;
          console.error(error); lost = { hidden: false };
        }
        canvas.style.visibility = '';
      });
    }
    try {
      renderer = createRenderer(canvas, { ...parts, art: createArt(quality.fine) }, quality);
      effects = [createLines, createSkids, createWetTracks, ...(quality.fine > 1 || lawn(quality).length ? [createLitter] : []), createSmoke, createSparks].map((create) => create(renderer.gl, quality));
      fullResolution();
      renderer.begin();
      if (!loading) prove();
    } catch (error) {
      next.remove(); free(next.getContext('webgl2'));
      ({ canvas, renderer, effects, quality, ratio, plain } = old);
      throw error;
    }
    old.canvas.remove(); free(old.renderer?.gl);
    lost = null; jumped = true;
  }
  function look(eye, target, fov) {
    settle();
    camera.position.set(...eye);
    camera.lookAt(focus.set(...target));
    camera.fov = fov;
    camera.update();
    sharp = camera.position.distanceTo(focus);
  }
  function repaint() { if (fitParts(parts, model, cones, quality, bare)) renderer.repaint(parts.movers, createArt(quality.fine)); }
  addEventListener('resize', () => { resize(); if (!lost && faulty()) lost = { hidden: false }; }); // a larger window can be too much for a card

  return {
    get gl() { return renderer.gl; }, /** Whether simpler shaders still draw in place of those that take longest. */ get plain() { return plain; }, /** null, or { hidden } when the graphics card gave the picture up, hidden: while nobody looked; setProfile() makes a new one. */ get lost() { return lost; }, camera, cycleCamera: view.cycle, adjustCamera: view.adjust, setSwing: view.setSwing, setProfile, fullResolution,
    /** A promise, kept when all is there for the first picture. */
    get whole() { return whole; },
    /** Triangles of all that stands still, once `whole` is kept. Those of the paint count five times: they lie over others and are mixed with them. */
    get weight() { return parts.world.indices.length / 3 + 5 * effects[0].triangles; },
    /** The bike was put elsewhere. */
    snapCamera: view.snap,
    /** After LIVERY changed. */
    repaint,
    /** The bike without its rider, or with. */
    bare(on) { bare = on; repaint(); },
    /** The mesh of all that moves, as Builder made it. */
    get movers() { return parts.movers; },
    /** At least so many pixels per CSS pixel, if the screen has them; 0: as the profile says. */
    sharpen(least) { finest = least; fullResolution(); },
    /** Lowers the resolution one step, fullResolution() takes that back; returns false at the lower limit. */
    lowerResolution() {
      if (ratio <= 0.7) return false;
      ratio = Math.max(0.7, ratio * 0.8);
      resize();
      return true;
    },
    /** Milliseconds a picture takes the graphics card, as nothing waits for the screen here. Takes about seven of them. */
    speed() {
      const { gl } = renderer, pixel = new Uint8Array(4), draws = (n) => { while (n--) draw(bikeAt, 0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); }; // reading waits until all is drawn
      draws(2);
      const began = performance.now();
      draws(5);
      return (performance.now() - began) / 5;
    },
    /** ghost: of ghost.js, or null. again: a replay, whose tracks are on the ground already. */
    render(bike, head, dt, ghost, again) {
      settle();
      poseCones(cones);
      for (const effect of effects) if (!again || !effect.tracks) effect.update(bike, dt);
      stir(bike, dt);
      if (view.update(bike, head, dt) || standing) jumped = true;
      standing = false;
      sharp = bikeAt.copy(bike.pos).sub(camera.position).dot(camera.forward); // below 0 for the cameras the rider wears
      draw(bikeAt.copy(bike.pos), dt, !head.visible, ghost);
    },
    /** Shows a bike at `at` from a point `far` from the middle of the picture. turn: rad, from the world's z towards its x; up: rad; covers: the part of the width on the left that something else needs. */
    stand(at, middle, turn, up, far, fov, covers) {
      const [mx, my, mz] = middle, s = Math.sin(turn), c = Math.cos(turn), aside = Math.min(covers, 0.5) * far * Math.tan(fov * Math.PI / 360) * camera.aspect, flat = far * Math.cos(up), rise = far * Math.sin(up);
      bikeAt.copy(at);
      const across = s * flat - c * aside, along = c * flat + s * aside;
      room = Math.min(room + 0.01, view.sight(at, mx + across, my + rise, mz + along)); // closer and from higher up where a container stands in the way
      const eye = [mx + across * room, my + rise + 1.3 * (1 - room), mz + along * room];
      eye[1] = Math.max(eye[1], heightAt(eye[0], eye[2]) + 0.25);
      jumped ||= !standing; standing = true; // from one picture to the next only the eye moves
      look(eye, [mx - c * aside * room, my, mz + s * aside * room], fov);
      draw(bikeAt, 0);
    },
    /** The bike with its rider wherever it is, from all sides, for the settings. */
    showcase(bike, angle, covers) { const { x, y, z } = bike.pos; this.stand(bike.pos, [x, y + 0.12, z], angle, 0.13, 3.4, 40, covers); },
    /** One sharp picture from any place, for scripts: eye and target as [x, y, z], fov in degrees. The next render() goes back to the game's camera. */
    shot(eye, target, fov) {
      look(eye, target, fov);
      for (let n = quality.photo ? 36 : 1; n--;) { jumped = n > 15 || !quality.photo; draw(bikeAt, 0); } // what photo/ gathers over several pictures needs as many, and the light of photo/around.js as many jumps before them
      jumped = true;
    },
  };
}
