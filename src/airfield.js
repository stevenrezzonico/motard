// What stands on an airfield, as solid boxes: one runs into these, and a lot can be ridden under. Nothing here knows a map; airfield-look.js draws them.

/** Of a control tower: half the width of its shaft and of its cab, and how high the house at its foot is. */
export const TOWER = { shaft: 2.3, cab: 3.9, house: 4 };
const sides = (boxes) => boxes.flatMap(([u, v, ...box]) => [[u, v, ...box], [u, -v, ...box]]);
const PLANES = {
  // Jet: body, nose wheel, rudder; engines, main wheels, and the wings in two parts each
  jet: [[0.5, 0, 17, 1.8, 2.1, 5.8], [12.6, 0, 0.5, 0.3, 0, 2.2], [-16, 0, 2.4, 0.2, 5.5, 11.5], ...sides([[3.4, 5.7, 2, 1.05, 0.65, 2.8], [-1.6, 3.4, 0.6, 0.45, 0, 2.6], [0.5, 4.5, 2.6, 2.6, 2.75, 3.2], [-3, 11.5, 1.4, 4.6, 3.1, 3.6]])],
  // Light one, its wing on top: cabin, tail, rudder, wing, tailplane
  light: [[0.9, 0, 1.9, 0.55, 0, 2.2], [-3, 0, 2.1, 0.28, 0.85, 1.7], [-4.9, 0, 0.6, 0.1, 1.2, 2.7], [0.75, 0, 0.75, 5.4, 2.2, 2.4], [-4.9, 0, 0.5, 1.6, 1.3, 1.5]],
};
/** Per type the boxes of such an object of a map: [metres ahead of its place, metres to its left, half its length, half its width, from how high, to how high]. */
export const AIRFIELD = {
  hangar: ({ size: [wide, long], height }) => [[0, 0, long / 2, wide / 2, 0, height]],
  tower: ({ height }) => [[0, 0, TOWER.shaft, TOWER.shaft, 0, height], [0, 0, 4.5, 7, 0, TOWER.house]],
  plane: ({ size }) => PLANES[size],
  windsock: () => [[0, 0, 0.1, 0.1, 0, 6.5]],
};
