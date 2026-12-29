// Draws the two meshes: once from the sun into the shadow map, once from the camera; then the sky, then the sparks.
import { BLOCK, FRAME_FLOATS, UNIT, VERTEX_SIZE, linear, program } from './gl.js';
import { bones } from './bones.js';
import { ENV_POWER, EXPOSURE, FOG, FOG_DENSITY, SUN, SUN_COLOR, SUN_POWER, surfaceData } from './look.js';
import { Vector3 } from './math.js';
import { SHADOW_FS, SHADOW_VS, SURFACE_FS, SURFACE_VS } from './shaders.js';
import { createSky } from './sky.js';

const SHADOW_MAP = 2048, SHADOW_BOX = 52, TEXEL = SHADOW_BOX / SHADOW_MAP; // the box is square, metres
const NEAR = 1, FAR = 160, BACK = 80; // the sun's camera stands 80 m from the middle of its box
const sunRight = new Vector3(0, 1, 0).cross(SUN).normalize(), sunUp = new Vector3().crossVectors(SUN, sunRight);

/** world, movers: Builder meshes. detail: createDetail(). art: the canvas from createArt(). */
export function createRenderer(canvas, { world, movers, detail, art }) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('the browser offers no WebGL 2');
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault()); // without this it never comes back
  canvas.addEventListener('webglcontextrestored', () => location.reload());

  // ---- meshes ----
  function upload({ vertices, indices, casters }, { vao, points, corners } = { vao: gl.createVertexArray(), points: gl.createBuffer(), corners: gl.createBuffer() }) {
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
    return { vao, points, corners, casters, count: indices.length };
  }
  const still = upload(world);
  let moving = upload(movers);
  gl.bindVertexArray(null);

  // ---- uniform blocks ----
  function block(name, data, usage) {
    const buffer = gl.createBuffer();
    gl.bindBufferBase(gl.UNIFORM_BUFFER, BLOCK[name], buffer);
    gl.bufferData(gl.UNIFORM_BUFFER, data, usage);
    return buffer;
  }
  const frame = new Float32Array(FRAME_FLOATS), toSun = [sunRight, sunUp, SUN], perMetre = [1 / SHADOW_BOX, 1 / SHADOW_BOX, -1 / (FAR - NEAR)];
  toSun.forEach((axis, row) => axis.toArray().forEach((v, column) => { frame[16 + column * 4 + row] = v * perMetre[row]; }));
  frame[31] = 1;
  frame.set([0, 0, 0, FOG_DENSITY, ...SUN.toArray(), TEXEL, ...linear(SUN_COLOR).map((v) => v * SUN_POWER), EXPOSURE, ...linear(FOG), ENV_POWER], 32);
  const frameBuffer = block('Frame', frame, gl.DYNAMIC_DRAW), boneBuffer = block('Bones', bones, gl.DYNAMIC_DRAW);
  block('Surfaces', surfaceData(), gl.STATIC_DRAW);

  // ---- textures: each stays on its own unit for good ----
  const fine = gl.getExtension('EXT_texture_filter_anisotropic'), anisotropy = fine && Math.min(8, gl.getParameter(fine.MAX_TEXTURE_MAX_ANISOTROPY_EXT));
  function texture(unit, target) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(target, t);
    return t;
  }
  function smooth(target) { // mipmaps, and sharp at a grazing angle
    gl.generateMipmap(target);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (fine) gl.texParameterf(target, fine.TEXTURE_MAX_ANISOTROPY_EXT, anisotropy);
  }
  const levels = (size) => Math.log2(size) + 1;
  texture(UNIT.uDetail, gl.TEXTURE_2D_ARRAY);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels(detail.size), gl.RGBA8, detail.size, detail.size, detail.layers);
  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, detail.size, detail.size, detail.layers, gl.RGBA, gl.UNSIGNED_BYTE, detail.data);
  smooth(gl.TEXTURE_2D_ARRAY);
  texture(UNIT.uArt, gl.TEXTURE_2D);
  gl.texStorage2D(gl.TEXTURE_2D, levels(art.width), gl.RGBA8, art.width, art.height);
  const paint = (picture) => { gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, picture); smooth(gl.TEXTURE_2D); };
  paint(art);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  // ---- shadow map ----
  const depth = texture(UNIT.uShadow, gl.TEXTURE_2D), shadowTarget = gl.createFramebuffer();
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT16, SHADOW_MAP, SHADOW_MAP); // steps of 2.4 mm: looks the same as 24 bits, for half the memory traffic
  for (const [name, value] of [['MIN_FILTER', gl.LINEAR], ['MAG_FILTER', gl.LINEAR], ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE], ['COMPARE_MODE', gl.COMPARE_REF_TO_TEXTURE]]) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${name}`], value);
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  const sky = createSky(gl), surface = program(gl, SURFACE_VS, SURFACE_FS).program, shadow = program(gl, SHADOW_VS, SHADOW_FS).program;

  // Flat shader inputs from a triangle's first corner, as Direct3D has it; the default, its last, takes a geometry shader there.
  const corner = gl.getExtension('WEBGL_provoking_vertex');
  if (corner) corner.provokingVertexWEBGL(corner.FIRST_VERTEX_CONVENTION_WEBGL);
  // What every pass finds and leaves behind: depth tested and written, back faces culled, no blending.
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  gl.polygonOffset(1.5, 4); // shadow pass only: 1.5 texels of slope and 1 cm
  let width = 1, height = 1;

  return {
    gl,
    /** The moving parts in other colours: the same as movers and art above. */
    repaint(mesh, picture) {
      moving = upload(mesh, moving);
      gl.bindVertexArray(null);
      gl.activeTexture(gl.TEXTURE0 + UNIT.uArt);
      paint(picture);
    },
    /** Sets the drawing buffer from the canvas' size on the page; ratio: its pixels per CSS pixel. */
    resize(ratio) {
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      width = gl.drawingBufferWidth; height = gl.drawingBufferHeight;
    },
    /** camera: { viewProj, position }. focus: the middle of the shadow box. sparks: null or { draw() }. */
    draw(camera, focus, sparks) {
      frame.set(camera.viewProj.elements);
      frame[32] = camera.position.x; frame[33] = camera.position.y; frame[34] = camera.position.z;
      // the box moves in whole texels and whole steps of the map's 16 bits, so shadows do not crawl or flicker
      frame[28] = 0.5 - Math.round(focus.dot(sunRight) / TEXEL) / SHADOW_MAP;
      frame[29] = 0.5 - Math.round(focus.dot(sunUp) / TEXEL) / SHADOW_MAP;
      frame[30] = Math.round((focus.dot(SUN) + BACK - NEAR) / (FAR - NEAR) * 65535) / 65535;
      gl.bindBuffer(gl.UNIFORM_BUFFER, frameBuffer);
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, frame);
      gl.bindBuffer(gl.UNIFORM_BUFFER, boneBuffer);
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, bones);

      gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget);
      gl.viewport(0, 0, SHADOW_MAP, SHADOW_MAP);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.useProgram(shadow);
      gl.bindVertexArray(still.vao);
      gl.drawElements(gl.TRIANGLES, still.casters, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(moving.vao);
      gl.drawElements(gl.TRIANGLES, moving.casters, gl.UNSIGNED_INT, 0);
      gl.disable(gl.POLYGON_OFFSET_FILL);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(surface);
      // the movers first: they are bound already, and the ground behind them then costs nothing
      gl.drawElements(gl.TRIANGLES, moving.count, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(still.vao);
      gl.drawElements(gl.TRIANGLES, still.count, gl.UNSIGNED_INT, 0);
      sky.draw();
      if (sparks) sparks.draw();
    },
  };
}
