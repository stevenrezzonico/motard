// Everything that moves is one mesh. Each vertex names the bone that carries it, and a bone is a 3x4 matrix in `bones`.
const NAMES = [
  'world', // never moves
  'chassis', 'swing', 'rear', 'steer', 'lower', 'front', 'counter', 'shockA', 'shockB', 'spring', // the bike
  'pelvis', 'torso', 'head', 'upperArmL', 'upperArmR', 'foreArmL', 'foreArmR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', // the rider
];
export const BONE = Object.fromEntries(NAMES.map((name, i) => [name, i]));
export const FIRST_CONE = 26, MAX_CONES = 44, FIRST_LINK = 70, MAX_LINKS = 124; // one bone per cone and per chain link
export const BONE_COUNT = FIRST_LINK + MAX_LINKS; // 194: a uniform block of 9312 bytes; a vertex can name 256

/** Three rows of four per bone: world = row . (position, 1). The renderer uploads it as it is once per frame. */
export const bones = new Float32Array(BONE_COUNT * 12);
export function setBone(i, { elements: e }) {
  const o = i * 12;
  bones[o] = e[0]; bones[o + 1] = e[4]; bones[o + 2] = e[8]; bones[o + 3] = e[12];
  bones[o + 4] = e[1]; bones[o + 5] = e[5]; bones[o + 6] = e[9]; bones[o + 7] = e[13];
  bones[o + 8] = e[2]; bones[o + 9] = e[6]; bones[o + 10] = e[10]; bones[o + 11] = e[14];
}
for (let i = 0; i < BONE_COUNT; i++) bones[i * 12] = bones[i * 12 + 5] = bones[i * 12 + 10] = 1;
