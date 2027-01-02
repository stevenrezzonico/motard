// Noise that is another one in every picture, for passes with few samples: steady.js puts some twenty pictures together and it is gone.

/**
 * GLSL to paste after PHOTO_BLOCK. float turned(ivec2 pixel), vec2 turned2(ivec2 pixel): 0 to 1, spread as evenly as can be over the pixels of each 3 x 3, over the pictures that follow each other, and, of turned2, over the square.
 * Turn a pattern of samples by it, or shift steps along a ray. A pass of half the size gives its own pixels. Use the one or the other in a pass: turned() is no independent third number.
 */
export const TURN_GLSL = `
float scattering(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); } // interleaved gradient noise (Jimenez, 2014)
float turned(ivec2 pixel) { return fract(scattering(vec2(pixel)) + uTurn.x * .61803399); }
vec2 turned2(ivec2 pixel) { return fract(vec2(scattering(vec2(pixel)), scattering(vec2(pixel.yx) + 31.)) + uTurn.x * vec2(.75487767, .56984029)); }`;
