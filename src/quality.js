// The graphics profiles, as plain numbers. Shaders are put together from them, so what a profile leaves out costs nothing.

/**
 * hdr: draw light into a float picture and finish it in passes; without it the surfaces go straight to the page and every pass below is off.
 * samples: anti-aliasing of the hdr picture; with photo the pictures before add theirs, see photo/steady.js. ratio: at most so many pixels per CSS pixel. aniso: sharpness of textures at a grazing angle.
 * shadow: pixels a side of one shadow cascade; cascades: how many, the last two for the world that stands still; soft: samples per shadow lookup: 4, 9, or more for shadows that soften with the distance. photo: shadows.js and photo/sun.js have more cascades and samples of their own.
 * ao: samples of the ambient occlusion; mirror: size of the picture in the puddles, as a share of the screen; fog: steps through the light shafts;
 * blur: samples of the motion blur; bloom: how often the glow is halved; smoke: puffs at most; fine: how much small stuff the world is built with, 0 to 2; 2 also has what grows and lies on the lot (litter.js); turf: how thick blades of grass stand round the camera, 0 to 3, where a map has any.
 * photo: everything in photo/, for cards that are several times as fast as those the other profiles are made for: surfaces made in four times the sharpness, light that bounces, real reflections, a steady picture.
 */
export const PROFILES = {
  fast: { hdr: false, samples: 4, ratio: 1, aniso: 4, shadow: 1536, cascades: 3, soft: 4, ao: 0, mirror: 0, fog: 0, blur: 0, bloom: 0, smoke: 60, fine: 0, turf: 0, photo: false },
  normal: { hdr: true, samples: 4, ratio: 1, aniso: 8, shadow: 1536, cascades: 4, soft: 9, ao: 6, mirror: 0, fog: 0, blur: 0, bloom: 4, smoke: 120, fine: 1, turf: 1, photo: false },
  high: { hdr: true, samples: 4, ratio: 1.5, aniso: 8, shadow: 2048, cascades: 4, soft: 12, ao: 10, mirror: 0.5, fog: 8, blur: 14, bloom: 5, smoke: 240, fine: 1, turf: 2, photo: false },
  ultra: { hdr: true, samples: 4, ratio: 2, aniso: 16, shadow: 3072, cascades: 4, soft: 16, ao: 14, mirror: 1, fog: 14, blur: 20, bloom: 6, smoke: 480, fine: 2, turf: 3, photo: true },
};
