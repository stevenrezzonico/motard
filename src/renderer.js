// The conductor: holds the meshes and textures, and runs the passes of a picture in order. What a pass does is in a file of its own.
import { BONE, bones } from './bones.js';
import { createShade } from './ao.js';
import { createBloom } from './bloom.js';
import { createBlur, straighten } from './blur.js';
import { CASTING, ROUGH, createCells } from './cells.js';
import { createEarly } from './early.js';
import { createShafts } from './fog.js';
import { BLOCK, FRAME_FLOATS, UNIT, VERTEX_SIZE, begin, complete, finish, linear, program, target } from './gl.js';
import { createGrade } from './grade.js';
import { ENV_POWER, EXPOSURE, FOG, SUN, SUN_COLOR, SUN_POWER, surfaceData } from './look.js';
import { prepared } from './movers.js';
import { rings } from './rings.js';
import { SHARES, earlyShaders, ghostShaders, shadowShaders, surfaceShaders } from './shaders.js';
import { createShadows } from './shadows.js';
import { createSky } from './sky.js';
import { rise } from './terrain.js';
import { createMirror } from './water.js';
import { startBake } from './photo/bake.js';
import { photo } from './photo/block.js';
import { createBounce } from './photo/bounce.js';
import { createLens, focusOn } from './photo/lens.js';
import { createProbe } from './photo/probe.js';
import { createSteady } from './photo/steady.js';
import { createSun } from './photo/sun.js';

const GRACE = 100; // ms the first picture waits for the late shaders

/** world, movers: Builder meshes. detail: createDetail(). These three may also be promises: until the last one is kept, draw() leaves the page as it is. art: the canvas from createArt(). quality: a row of quality.js. */
export function createRenderer(canvas, { world, movers, detail, art }, quality) {
  const gl = canvas.getContext('webgl2', { antialias: !quality.hdr, depth: !quality.hdr, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('the browser offers no WebGL 2');
  if (quality.hdr && !gl.getExtension('EXT_color_buffer_float')) throw new Error('the graphics card cannot draw float pictures');

  let missing = 0; // parts that are still being made
  const once = (part, use) => { if (!part.then) return use(part); missing++; part.then((it) => { missing--; use(it); }); };

  // ---- meshes ----
  function upload({ vertices, indices, solids, cutCasters, cuts = indices.length - solids, ahead, plain }, { vao, points, corners } = { vao: gl.createVertexArray(), points: gl.createBuffer(), corners: gl.createBuffer() }) {
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, points);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, corners);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    // the normal is read as four bytes: Direct3D has no three-byte format and would keep a converted copy
    [[3, gl.FLOAT, 0], [4, gl.BYTE, 12], [2, gl.UNSIGNED_SHORT, 16], [4, gl.UNSIGNED_BYTE, 20]].forEach(([size, type, offset], i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, type, true, VERTEX_SIZE, offset);
    });
    gl.enableVertexAttribArray(4);
    gl.vertexAttribIPointer(4, 4, gl.UNSIGNED_BYTE, VERTEX_SIZE, 24);
    gl.bindVertexArray(null);
    return { vao, points, corners, solids, cutCasters, cuts, ahead, plain };
  }
  const several = gl.getExtension('WEBGL_multi_draw');
  let cells, inPicture, inOther, still, moving, ahead = false; // whether the camera looks at the bike from ahead
  const part = (mesh, count, from = 0) => { if (count) { gl.bindVertexArray(mesh.vao); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, from * 4); } };
  const pieces = ({ offsets, counts, n }) => { // of the world, as cells.js picked them
    if (!n) return;
    gl.bindVertexArray(still.vao);
    if (several) several.multiDrawElementsWEBGL(gl.TRIANGLES, counts, 0, gl.UNSIGNED_INT, offsets, 0, n);
    else for (let i = 0; i < n; i++) gl.drawElements(gl.TRIANGLES, counts[i], gl.UNSIGNED_INT, offsets[i]);
  };
  const holes = (cut, seen, draw) => { // both sides of a sheet show
    if (!seen.cut.n && !moving.cuts) return;
    cut.use();
    gl.disable(gl.CULL_FACE);
    draw();
    gl.enable(gl.CULL_FACE);
  };
  /** programs: [solid, with holes], or [ride, with holes, stone, yard, ground], see SHARES in shaders.js. seen: what of the world can be in the picture. main: for the picture itself, with every corner and soft edges. bike: whether bike and rider can be in it. whole: with every corner of theirs. The movers first: what is behind them then costs nothing. */
  const everything = ([solid, cut, stone, ...more], seen, main, bike = true, whole = main) => {
    const { from, cones, casters, solids } = moving.plain;
    solid.use();
    if (whole) part(moving, moving.solids, ahead ? moving.ahead : 0); else if (bike) part(moving, solids, from); else part(moving, casters - cones, from + cones);
    if (stone) { stone.use(); part(moving, moving.solids); } // the cones. shortcut: bike and rider go through once more for them, which costs a strong card nothing
    pieces(seen.solid);
    for (const own of more) { own.use(); pieces(seen.solid); }
    if (main) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); // for the holes alone: over the whole picture it costs 1 ms
    holes(cut, seen, () => { if (bike) part(moving, moving.cuts, moving.solids); pieces(seen.cut); });
    if (main) gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  };
  const standing = () => part(still, still.solids); // in one go: nearly all of it is in each of these pictures
  /** box: the matrix of what goes with the bike; without one it is the world alone, all of it. close: every part of the bike counts, as thin as it is. */
  const casters = ([solid, cut], box, close) => {
    const seen = cells.pick(inOther, box, CASTING);
    solid.use();
    pieces(seen.solid); if (close) part(moving, moving.solids); else if (box) part(moving, moving.plain.casters, moving.plain.from);
    holes(cut, seen, () => { pieces(seen.cut); if (box) part(moving, moving.cutCasters, moving.solids); });
  };

  // ---- uniform blocks ----
  function block(name, data, usage) {
    const buffer = gl.createBuffer();
    gl.bindBufferBase(gl.UNIFORM_BUFFER, BLOCK[name], buffer);
    gl.bufferData(gl.UNIFORM_BUFFER, data, usage);
    return buffer;
  }
  const frame = new Float32Array(FRAME_FLOATS), lastBones = new Float32Array(bones), NOWHERE = new Float32Array(12);
  frame.set([...SUN.toArray(), 0, ...linear(SUN_COLOR).map((v) => v * SUN_POWER), EXPOSURE, ...linear(FOG), ENV_POWER], 48);
  const frameBuffer = block('Frame', frame, gl.DYNAMIC_DRAW), boneBuffer = block('Bones', bones, gl.DYNAMIC_DRAW), lastBoneBuffer = block('LastBones', lastBones, gl.DYNAMIC_DRAW); // every shader names all of them, so all must be there
  const ringBuffer = block('Rings', rings, gl.DYNAMIC_DRAW);
  const photoBuffer = quality.photo && block('Photo', photo, gl.DYNAMIC_DRAW);
  block('Surfaces', surfaceData(), gl.STATIC_DRAW);

  // ---- textures: each stays on its own unit for good ----
  const fine = gl.getExtension('EXT_texture_filter_anisotropic'), anisotropy = fine && Math.min(quality.aniso, gl.getParameter(fine.MAX_TEXTURE_MAX_ANISOTROPY_EXT));
  function texture(unit, target) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(target, t);
    return t;
  }
  function smooth(target, made) { // mipmaps, unless they are made already, and sharp at a grazing angle
    if (!made) gl.generateMipmap(target);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (fine) gl.texParameterf(target, fine.TEXTURE_MAX_ANISOTROPY_EXT, anisotropy);
  }
  const levels = (size) => Math.log2(size) + 1;
  texture(UNIT.uDetail, gl.TEXTURE_2D_ARRAY);
  texture(UNIT.uArt, gl.TEXTURE_2D);
  gl.texStorage2D(gl.TEXTURE_2D, levels(art.width), gl.RGBA8, art.width, art.height);
  const paint = (picture) => { gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, picture); smooth(gl.TEXTURE_2D); };
  paint(art);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  // ---- passes ----
  const both = (shaders, options) => [false, true].map((cut) => program(gl, ...shaders(quality, { ...options, cut }), { late: options?.late }));
  const [ride, ...others] = Object.keys(SHARES).map((share) => quality.photo && program(gl, ...surfaceShaders(quality, { share }), { late: true }));
  const surface = quality.photo ? [ride, program(gl, ...surfaceShaders(quality, { cut: true }), { late: true }), ...others] : both(surfaceShaders, { late: true }), plain = both(surfaceShaders, { plain: true }), shadow = both(shadowShaders), early = quality.hdr && both(earlyShaders), mirrored = quality.mirror && both(surfaceShaders, { mirrored: true });
  const passes = {
    shadows: createShadows(gl, quality),
    ...(quality.hdr && {
      early: createEarly(gl, quality),
      ...(quality.ao && !quality.photo && { shade: createShade(gl, quality) }),
      ...(quality.mirror && { mirror: createMirror(gl, quality) }),
      ...(quality.fog && { shafts: createShafts(gl, quality) }),
      ...(quality.blur && { blur: createBlur(gl, quality) }),
      ...(quality.bloom && { bloom: createBloom(gl, quality) }),
      ...(quality.photo && { probe: createProbe(gl, quality), bounce: createBounce(gl, quality), sun: createSun(gl, quality), steady: createSteady(gl, quality), lens: createLens(gl, quality) }),
      grade: createGrade(gl, quality),
      picture: target(gl, [[UNIT.uScene, gl.R11F_G11F_B10F]]),
    }),
  };
  const spirit = program(gl, ...ghostShaders(quality)), sky = createSky(gl, quality), bake = quality.photo && startBake(gl, smooth);

  // ---- what the parts bring, now or later ----
  once(world, (mesh) => { cells = createCells(mesh); inPicture = cells.list(); inOther = cells.list(); still = upload({ ...mesh, indices: cells.indices }); });
  once(movers, (mesh) => { moving ??= upload(prepared(mesh)); }); // unless repaint() was quicker
  once(detail, ({ size, layers, data }) => {
    gl.activeTexture(gl.TEXTURE0 + UNIT.uDetail);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels(size), gl.RGBA8, size, size, layers);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, size, size, layers, gl.RGBA, gl.UNSIGNED_BYTE, data);
    smooth(gl.TEXTURE_2D_ARRAY);
  });

  // the float picture is drawn with several samples a pixel, then joined into passes.picture
  const many = quality.hdr && gl.createFramebuffer();
  let stores = [];
  function resizeMany() {
    stores.forEach((s) => gl.deleteRenderbuffer(s));
    gl.bindFramebuffer(gl.FRAMEBUFFER, many);
    const samples = Math.min(quality.samples, ...[gl.R11F_G11F_B10F, gl.DEPTH_COMPONENT24].map((format) => gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES)?.[0] ?? 0)); // the same for both, though a card may offer more for one: others make no picture
    stores = [[gl.R11F_G11F_B10F, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].map(([format, place]) => {
      const s = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, s);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, width, height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, place, gl.RENDERBUFFER, s);
      return s;
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // Flat shader inputs from a triangle's first corner, as Direct3D has it; the default, its last, takes a geometry shader there.
  const corner = gl.getExtension('WEBGL_provoking_vertex');
  if (corner) corner.provokingVertexWEBGL(corner.FIRST_VERTEX_CONVENTION_WEBGL);
  // What every pass finds and leaves behind: depth tested and written, back faces culled, no blending, black to clear with.
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  gl.clearColor(0, 0, 0, 1);
  let width = 0, height = 0, first = true, count = 0, baked = !bake;
  const began = performance.now();

  return {
    gl,
    /** Lets the card go on with the late shaders; call it once after everything that draws is made. */
    begin: () => begin(gl),
    /** Bakes the sky and waits until every shader the first picture needs is ready; once, after begin() and before the first draw(). The late ones get a moment more: the browser may have kept them from last time; not where surfaces are to be baked, which takes longer. */
    ready() {
      finish(gl); sky.bake();
      if (bake) { bake(); bake(); } // the leaves and the wire: the simple shaders show those too
      if (!bake) for (const began = performance.now(); !complete(gl) && performance.now() - began < GRACE;);
    },
    /** Whether the late shaders are in too, and the baked surfaces, of which each call makes one; until then simpler ones draw the surfaces. Throws if one is broken. */
    complete: () => complete(gl) && (baked ||= bake()),
    /** The moving parts in other colours: the same as movers and art above. */
    repaint(mesh, picture) {
      moving = upload(prepared(mesh), moving);
      gl.activeTexture(gl.TEXTURE0 + UNIT.uArt);
      paint(picture);
    },
    /** Sets the drawing buffer from the canvas' size on the page; ratio: its pixels per CSS pixel. */
    resize(ratio) {
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (width === gl.drawingBufferWidth && height === gl.drawingBufferHeight) return;
      width = gl.drawingBufferWidth; height = gl.drawingBufferHeight;
      for (const pass of Object.values(passes)) pass.resize?.(width, height);
      if (many) resizeMany();
      first = true;
    },
    /** camera: { viewProj, position, near, far }. focus: the middle of the shadows. effects: drawn over the solid things, in order; late() of those that have it comes after the motion blur. dt: seconds since the last picture. jump: the camera or the bike was put elsewhere, so nothing moved. sharp: metres to what the lens is focused on, for `photo`; 0: everything is sharp. ghost: { bones, share } of a second bike and rider. */
    draw(camera, focus, effects = [], dt = 0, jump = false, inHead = false, sharp = 0, ghost = null) {
      if (missing) return;
      const e = camera.viewProj.elements;
      jump ||= first; first = false;
      if (!jump) frame.copyWithin(16, 0, 16);
      frame.set(e);
      if (jump) frame.copyWithin(16, 0, 16);
      const speed = jump || !dt ? 0 : Math.hypot(camera.position.x - frame[32], camera.position.y - frame[33], camera.position.z - frame[34]) / dt;
      frame[32] = camera.position.x; frame[33] = camera.position.y; frame[34] = camera.position.z; frame[35] = (performance.now() - began) / 1000;
      for (let row = 0; row < 2; row++) { // the rows of the matrix are the camera's axes, so nothing needs inverting
        const x = e[row], y = e[4 + row], z = e[8 + row], k = 1 / (x * x + y * y + z * z), o = 36 + row * 4;
        frame[o] = x * k; frame[o + 1] = y * k; frame[o + 2] = z * k;
      }
      frame[39] = dt; frame[43] = camera.near; frame[51] = rise(focus.x, focus.z);
      frame[44] = e[3]; frame[45] = e[7]; frame[46] = e[11]; frame[47] = camera.far;
      frame[60] = width; frame[61] = height; frame[62] = 1 / width; frame[63] = 1 / height;
      const real = baked && surface.every((s) => s.done), rich = real && quality.photo; // rich: the passes of photo/ work with the real shaders only
      if (rich) passes.steady.move(frame, jump);
      const send = (buffer, data) => { gl.bindBuffer(gl.UNIFORM_BUFFER, buffer); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, data); };
      send(frameBuffer, frame);
      send(boneBuffer, bones);
      send(ringBuffer, rings);
      if (rich) { photo[8] = count = (count + 1) % 1024; focusOn(frame, sharp); send(photoBuffer, photo); }
      if (quality.hdr) { send(lastBoneBuffer, jump ? bones : straighten(lastBones)); lastBones.set(bones); }

      const at = BONE.chassis * 12;
      ahead = (camera.position.x - bones[at + 3]) * bones[at + 2] + (camera.position.y - bones[at + 7]) * bones[at + 6] + (camera.position.z - bones[at + 11]) * bones[at + 10] > 0;
      cells.sort(camera.position);
      passes.shadows.draw(focus, { x: e[3], z: e[11] }, shadow, casters);
      if (rich) passes.probe.draw(frame, frameBuffer, (matrix) => everything(plain, cells.pick(inOther, matrix, ROUGH), false, false), sky.draw, jump);
      passes.mirror?.draw(frame, frameBuffer, (matrix, bike) => everything(mirrored, cells.pick(inOther, matrix, ROUGH), false, bike), sky.draw);
      if (inHead) { gl.bindBuffer(gl.UNIFORM_BUFFER, boneBuffer); gl.bufferSubData(gl.UNIFORM_BUFFER, BONE.head * 48, NOWHERE); } // its shadow and its mirror image are there, but nobody sees the inside of the own helmet
      cells.pick(inPicture, e);
      if (quality.hdr) {
        passes.early.draw(() => everything(early, cells.pick(inOther, e, ROUGH), false, true, quality.photo));
        if (rich) passes.sun.draw();
        passes.shade?.draw();
        if (rich) passes.bounce.draw(jump, standing);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, many || null);
      gl.viewport(0, 0, width, height);
      gl.clear(quality.hdr ? gl.DEPTH_BUFFER_BIT : gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); // the sky covers all that is left
      everything(real ? surface : plain, inPicture, true);
      sky.draw();
      for (const effect of effects) effect.draw(camera, many || null);
      if (ghost?.share) { // first how far away it is, then its colour once: nothing of its inside shows
        const { from, cones } = moving.plain, body = () => part(moving, cones, from); // the cones come after bike and rider
        send(boneBuffer, ghost.bones); spirit.use(); gl.uniform1f(spirit.at.uShare, ghost.share);
        gl.colorMask(false, false, false, false); body(); gl.colorMask(true, true, true, true);
        gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthFunc(gl.LEQUAL);
        body();
        gl.disable(gl.BLEND); gl.depthFunc(gl.LESS);
      }
      if (!quality.hdr) return;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, many);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, passes.picture.buffer);
      gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      if (rich) passes.steady.draw(passes.picture, jump);
      passes.shafts?.draw();
      if (passes.blur) { passes.blur.draw(speed); passes.picture.bind(); for (const effect of effects) effect.late?.(); }
      passes.lens?.draw();
      passes.bloom?.draw(dt, jump);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, width, height);
      passes.grade.draw();
    },
  };
}
