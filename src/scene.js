// Puts the picture together: what stands still and what moves as two meshes, the textures, the camera and the sparks.
import { Builder } from './builder.js';
import { createCamera } from './camera.js';
import { createArt } from './livery.js';
import { Vector3 } from './math.js';
import { addPlayground } from './playground.js';
import { addCones, addProps, poseCones } from './props.js';
import { createRenderer } from './renderer.js';
import { createSparks } from './sparks.js';
import { createDetail } from './textures.js';

function shape(...parts) {
  const g = Builder();
  for (const add of parts) add(g);
  return g.mesh();
}

/** model: from createBikeModel(). */
export function createScene(canvas, cones, model) {
  const renderer = createRenderer(canvas, { world: shape(addPlayground, addProps), movers: shape(model.add, (g) => addCones(g, cones)), detail: createDetail(), art: createArt() });
  const sparks = createSparks(renderer.gl), view = createCamera(), { camera } = view, focus = new Vector3(), bikeAt = new Vector3();

  let ratio = Math.min(devicePixelRatio || 1, 2);
  function resize() {
    renderer.resize(ratio);
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
  }
  resize();
  addEventListener('resize', resize);

  return {
    gl: renderer.gl, camera, cycleCamera: view.cycle, adjustCamera: view.adjust, snapCamera: view.snap,
    /** Lowers the resolution one step; returns false at the lower limit. */
    lowerResolution() {
      if (ratio <= 0.7) return false;
      ratio = Math.max(0.7, ratio * 0.8);
      resize();
      return true;
    },
    render(bike, head, dt) {
      const seen = head.visible;
      poseCones(cones);
      sparks.update(bike, dt);
      view.update(bike, head, dt);
      if (head.visible !== seen) model.update(bike, 0); // the helmet camera came or went: its head must do so in this same picture
      bikeAt.copy(bike.pos);
      const { x, z } = camera.forward;
      renderer.draw(camera, focus.set(x, 0, z).setLength(12).add(bikeAt), sparks); // the shadows reach further ahead than behind
    },
    /** One picture from any place, for scripts: eye and target as [x, y, z], fov in degrees. The next render() goes back to the game's camera. */
    shot(eye, target, fov) {
      camera.position.set(...eye);
      camera.lookAt(focus.set(...target));
      camera.fov = fov;
      camera.update();
      renderer.draw(camera, bikeAt, sparks);
    },
  };
}
