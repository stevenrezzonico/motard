// What the passes of `photo` share beside the Frame block of gl.js.

/** GLSL to paste after BLOCKS, in shaders of `photo` only. */
export const PHOTO_BLOCK = `
layout(std140) uniform Photo {
  vec4 uJitter;  // xy: how far this picture is moved for steady.js, in widths and heights of it (0..1); zw: the same of the picture before
  vec4 uFree;    // nobody's
  vec4 uTurn;    // x: number of the picture, 0 to 1023, to turn samples by; the rest is free
  vec4 uFilm;    // what is sharp, see unsharp() of lens.js: x: how soft the rest gets, 0: not at all; y, z: 1 / the distances between which all is sharp, the nearer first
};`;
/** The same numbers; who owns a row writes it, the renderer sends them before the first pass. */
export const photo = new Float32Array(16);
