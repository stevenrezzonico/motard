// Squares of ground round the camera on which something grows or lies. Each picture takes those it shows; the graphics card finds the places in them, keeps them in a buffer and draws a mesh at each.
import { rise } from '../terrain.js';
import { LOT } from '../world.js';

const { ceil, floor, hypot, max, abs, PI } = Math, FLOATS = 12;
const planes = new Float32Array(16); // the four sides of the picture: way in, and how far from the middle of the world
/** Call it before the first pick() of a picture. */
export function look({ viewProj: { elements: e } }) {
  for (let i = 0; i < 4; i++) {
    const s = i & 1 ? -1 : 1, k = i >> 1, x = e[3] + s * e[k], y = e[7] + s * e[4 + k], z = e[11] + s * e[8 + k], l = hypot(x, y, z);
    planes[i * 4] = x / l; planes[i * 4 + 1] = y / l; planes[i * 4 + 2] = z / l; planes[i * 4 + 3] = (e[15] + s * e[12 + k]) / l;
  }
}

/** The mesh of a tuft: blades with corners at these shares of their length, and a tip. */
export function blades(count, rows) {
  const one = rows.flatMap((t) => [[-1, t], [1, t]]).concat([[0, 1]]), turns = rows.flatMap((_, i) => (i < rows.length - 1 ? [0, 1, 2, 1, 3, 2] : [0, 1, 2]).map((k) => i * 2 + k)), all = Array.from({ length: count }, (_, k) => k);
  return [all.flatMap((k) => one.map(([x, t]) => [x, t, k])), all.flatMap((k) => turns.map((i) => k * one.length + i))];
}

/**
 * One kind of thing. gap: metres between places; side: how many of them a square has each way; from, reach: metres from the camera between which they stand. mesh: [corners, three numbers each, triangles]. there(x, z, half): whether anything can be in a square with this middle; asked once for each.
 * The program of find() gets `in vec2 aTile` at location 0, the number of the square, and gl_VertexID, the place in it; it keeps three vec4, which that of draw() gets at locations 1 to 3, beside the corner at 0.
 */
export function createTiles(gl, { gap, side, from = 0, reach, mesh: [corners, turns], there }) {
  const wide = gap * side, across = ceil(LOT / wide), most = ceil(PI * (reach / wide + 1.5) ** 2), tiles = new Float32Array(most * 2), known = new Uint8Array((2 * across) ** 2);
  const buffer = (data, use = gl.STATIC_DRAW, to = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(to, b); gl.bufferData(to, data, use); return b; };
  const squares = gl.createVertexArray(), things = gl.createVertexArray();
  let n = 0;
  gl.bindVertexArray(squares);
  const list = buffer(tiles, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(0, 1);
  gl.bindVertexArray(things);
  buffer(new Float32Array(corners.flat())); buffer(new Uint8Array(turns), gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  const places = buffer(most * side * side * FLOATS * 4, gl.DYNAMIC_COPY);
  for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, FLOATS * 4, i * 16); gl.vertexAttribDivisor(i + 1, 1); }
  gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null);

  /** Whether the square (i, j) can be seen. */
  function shown(i, j, { x: ex, y: ey, z: ez }) {
    const x = (i + 0.5) * wide, z = (j + 0.5) * wide, r = wide * 0.71 + 0.4, flat = hypot(x - ex, z - ez);
    if (flat > reach + r) return false;
    const k = (j + across) * 2 * across + i + across;
    if (!(known[k] ||= there(x, z, wide / 2) ? 1 : 2) || known[k] > 1) return false;
    const y = rise(x, z), far = hypot(flat, y - ey);
    if (far > reach + r || far < from - r) return false;
    for (let p = 0; p < 16; p += 4) if (planes[p] * x + planes[p + 1] * y + planes[p + 2] * z + planes[p + 3] < -r) return false;
    return true;
  }
  return {
    pick(eye) {
      n = 0;
      for (let j = max(-across, floor((eye.z - reach) / wide)); j < across && j * wide < eye.z + reach; j++) for (let i = max(-across, floor((eye.x - reach) / wide)); i < across && i * wide < eye.x + reach; i++) if (n < most && shown(i, j, eye)) { tiles[n * 2] = i; tiles[n++ * 2 + 1] = j; }
      gl.bindBuffer(gl.ARRAY_BUFFER, list); gl.bufferSubData(gl.ARRAY_BUFFER, 0, tiles, 0, n * 2); gl.bindBuffer(gl.ARRAY_BUFFER, null);
    },
    find() {
      if (!n) return;
      gl.bindVertexArray(squares);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, places);
      gl.beginTransformFeedback(gl.POINTS); gl.drawArraysInstanced(gl.POINTS, 0, side * side, n); gl.endTransformFeedback();
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
    },
    draw() { if (n) { gl.bindVertexArray(things); gl.drawElementsInstanced(gl.TRIANGLES, turns.length, gl.UNSIGNED_BYTE, 0, n * side * side); } },
  };
}
