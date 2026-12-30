// Puts the picture together: what stands still and what moves as two meshes, the textures, the camera and the effects.
import { createCamera } from './camera.js';
import { poseCones } from './cones.js';
import { createLines } from './lines.js';
import { createLitter } from './litter.js';
import { createArt } from './livery.js';
import { Vector3 } from './math.js';
import { fitParts, startParts } from './parts.js';
import { PROFILES } from './quality.js';
import { createRenderer } from './renderer.js';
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
  let parts, whole, renderer, effects, quality, ratio, density, lost = null, jumped = true, room = 1;

  function resize() {
    renderer.resize(ratio);
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
  }
  function fullResolution() { density = devicePixelRatio; ratio = Math.min(density || 1, quality.ratio); resize(); }
  const draw = (at, dt, inHead) => { if (density !== devicePixelRatio) fullResolution(); renderer.draw(camera, at, effects, dt, jumped, inHead); jumped = false; };
  const faulty = () => { draw(bikeAt, 0); return quality.hdr && failed(renderer.gl); }; // the simplest profile has none below it: better a picture with faults than none
  /** name: of quality.js; more: numbers to try in place of the profile's own, for scripts. Throws, and leaves the picture as it was, when this card cannot draw it; if that shows only once the parts are there, at the start, `lost` tells it. */
  function setProfile(name, more) {
    const old = { canvas, renderer, effects, quality, ratio }, next = canvas.cloneNode(); // a new canvas with a new context: nothing of the old profile can stay behind
    next.addEventListener('webglcontextlost', () => { if (next === canvas) lost = { hidden: document.hidden }; });
    canvas.before(next); // it needs a place on the page to have a size; the old one covers it
    canvas = next;
    quality = { ...PROFILES[name], ...more };
    if (parts) fitParts(parts, model, cones, quality);
    else {
      parts = startParts(quality);
      canvas.style.visibility = 'hidden'; // it is black until something is drawn
      whole = parts.whole.then(() => { canvas.style.visibility = ''; jumped = true; if (faulty()) lost = { hidden: false }; }); // the test below came too early
    }
    try {
      renderer = createRenderer(canvas, { ...parts, art: createArt() }, quality);
      effects = [createLines, createSkids, createWetTracks, ...(quality.fine > 1 ? [createLitter] : []), createSmoke, createSparks].map((create) => create(renderer.gl, quality));
      fullResolution();
      renderer.ready();
      jumped = true;
      if (faulty()) throw new Error('the graphics card cannot draw it');
    } catch (error) {
      next.remove(); free(next.getContext('webgl2'));
      ({ canvas, renderer, effects, quality, ratio } = old);
      throw error;
    }
    old.canvas.remove(); free(old.renderer?.gl);
    lost = null; jumped = true;
  }
  addEventListener('resize', () => { resize(); if (!lost && faulty()) lost = { hidden: false }; }); // a larger window can be too much for a card

  return {
    get gl() { return renderer.gl; }, /** null, or { hidden } when the graphics card gave the picture up, hidden: while nobody looked; setProfile() makes a new one. */ get lost() { return lost; }, camera, cycleCamera: view.cycle, adjustCamera: view.adjust, setSwing: view.setSwing, setProfile, fullResolution,
    /** A promise, kept when all is there for the first picture. */
    get whole() { return whole; },
    /** Triangles of all that stands still, once `whole` is kept. Those of the paint count five times: they lie over others and are mixed with them. */
    get weight() { return parts.world.indices.length / 3 + 5 * effects[0].triangles; },
    /** The bike was put elsewhere. */
    snapCamera: view.snap,
    /** After LIVERY changed. */
    repaint() { fitParts(parts, model, cones, quality); renderer.repaint(parts.movers, createArt()); },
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
    render(bike, head, dt) {
      const seen = head.visible;
      poseCones(cones);
      for (const effect of effects) effect.update(bike, dt);
      if (view.update(bike, head, dt)) jumped = true;
      if (head.visible !== seen) jumped = true; // the helmet camera came or went
      draw(bikeAt.copy(bike.pos), dt, !head.visible);
    },
    /** Shows the bike from all sides, for the settings. angle: rad; covers: the part of the width on the left that something else needs. */
    showcase(bike, head, angle, covers) {
      const far = 3.4, fov = 40, s = Math.sin(angle), c = Math.cos(angle), aside = Math.min(covers, 0.5) * far * Math.tan(fov * Math.PI / 360) * camera.aspect, { x, y, z } = bike.pos;
      bikeAt.copy(bike.pos);
      const across = s * far - c * aside, along = c * far + s * aside;
      room = Math.min(room + 0.01, view.sight(bike.pos, x + across, y + 0.55, z + along)); // closer and from higher up where a container stands in the way
      const eye = [x + across * room, y + 0.55 + 1.3 * (1 - room), z + along * room];
      eye[1] = Math.max(eye[1], heightAt(eye[0], eye[2]) + 0.3);
      this.shot(eye, [x - c * aside * room, y + 0.12, z + s * aside * room], fov);
    },
    /** One sharp picture from any place, for scripts: eye and target as [x, y, z], fov in degrees. The next render() goes back to the game's camera. */
    shot(eye, target, fov) {
      camera.position.set(...eye);
      camera.lookAt(focus.set(...target));
      camera.fov = fov;
      camera.update();
      jumped = true;
      draw(bikeAt, 0);
      jumped = true;
    },
  };
}
