// What the trees of photo/tree.js and horizon.js are made of: twigs, tall grass, three kinds of bark, and a row of whole trees for the distance. All but the bark lie on holes.
/** Where each piece lies on the sheet, in its 2048 texels: left, top, width, height. Twigs grow from the middle of their upper edge downwards, grass from its upper edge too; the bark's left to right is up the trunk; the far trees stand upright, side by side: FAR says how many of each kind. */
export const SHEET = { birch: [0, 0, 448, 768], broad: [448, 0, 768, 768], small: [1216, 0, 448, 768], grass: [1664, 0, 384, 768], spruce: [0, 768, 512, 896], pine: [512, 768, 640, 640], birchBark: [1152, 768, 896, 192], pineBark: [1152, 960, 896, 256], bark: [1152, 1216, 896, 192], turf: [512, 1408, 1536, 256], far: [0, 1664, 2048, 384] };
export const FAR = { spruce: [0, 5], pine: [5, 3], broad: [8, 4] }, WIDE = 170; // the first of them and how many; texels one of them takes

const inside = ([x, y, w, h]) => `(at.x >= ${x}. && at.x < ${x + w}. && at.y >= ${y}. && at.y < ${y + h}.)`, from = ([x, y, w], middle = 0) => `at - vec2(${x + (middle ? w / 2 : 0)}, ${y})`;

const TOOLS = `
vec3 best = vec3(.5, .6, 0); // of the topmost thing so far: height, tone, whether it is there
vec3 luck(int a, int b) { return vec3(stir(uvec3(a + 99, b + 99, 7)) >> 8u) / 16777215.; }
vec2 turned(float a) { return vec2(sin(a), cos(a)); } // 0 points down the sheet
void over(float high, float tone, float there) { best = vec3(mix(best.xy, vec2(high, tone), there), max(best.z, there)); }
// a leaf. q: the place, seen from its foot; wide: half its width; blunt: 1 widest near the foot, 0 in the middle
void leaf(vec2 q, vec2 way, float run, float wide, float blunt, vec3 r, float tone) {
  float u = dot(q, way) / run, v = dot(q, vec2(way.y, -way.x));
  if (u <= 0. || u >= 1.) return;
  float side = abs(v), there = clamp(wide * (1. - u) * mix(4. * u, 2.6 * sqrt(u), blunt) * (1. + .05 * sin(u * 60.)) - side + .5, 0., 1.);
  float vein = max(1. - side * .8, 0.) + .35 * smoothstep(.8, 1., sin((u * run - side * .8) * .9));
  over(.5 + .014 * ((r.x - .5) * u * run + (r.y - .5) * v * 1.6 + side * .35), tone * (.82 + .36 * r.z) * (1. + .16 * vein) * (1.06 - .12 * u), there);
}
void twig(vec2 q, vec2 way, float run, float wide, float tone) {
  float s = dot(q, way);
  over(.5, tone, clamp(wide - abs(dot(q, vec2(way.y, -way.x))) + .5, 0., 1.) * step(0., s) * step(s, run));
}
// a spray: shoots to both sides of a stem that bends, with leaves on all of them. size: its width and length
void spray(vec2 q, vec2 size, float gap, float run, float wide, float blunt, int seed) {
  for (int i = 0; i < 19; i++) {
    vec3 r = luck(i, seed), t = luck(i, seed + 50);
    float up = (float(i) + .6) / 19., side = i % 2 == 0 ? 1. : -1., bend = .07 * size.x * sin(up * 4. + float(seed));
    bool last = i == 18;
    vec2 foot = vec2(bend, up * size.y * .84), way = turned(last ? 0. : side * (.55 + .5 * r.x)), p = q - foot;
    float reach = last ? size.y * .1 : size.x * (.24 + .26 * r.y) * min(1., .5 + 2. * up) * (1.25 - .6 * up), tone = .5 + .3 * t.x, s = dot(p, way);
    twig(q - vec2(.07 * size.x * sin((up - 1. / 19.) * 4. + float(seed)), (up - 1. / 19.) * size.y * .84), normalize(vec2(bend - .07 * size.x * sin((up - 1. / 19.) * 4. + float(seed)), size.y * .84 / 19.)), size.y * .84 / 19., 2.6 - 1.4 * up, .38);
    twig(p, way, reach, 1.1, .42);
    for (int k = 0; k < 4; k++) {
      int j = int(floor(s / gap)) + k - 2;
      float on = float(j) * gap;
      if (on < 0. || on > reach) continue;
      vec3 w = luck(i * 64 + j, seed + 9), n = luck(i * 64 + j, seed + 23);
      float a = atan(way.x, way.y) + ((j + i) % 2 == 0 ? 1. : -1.) * (on + gap > reach ? .1 : .5 + .7 * w.x);
      leaf(p - way * on, turned(a), run * (.72 + .45 * w.y), wide * (.75 + .5 * w.z), blunt, n, tone);
    }
  }
}
// a shoot thick with needles, its tip a brush
void hairy(vec2 q, vec2 way, float run, float needle, float gap, float tone, int seed) {
  float s = dot(q, way), d = dot(q, vec2(way.y, -way.x)), side = abs(d);
  if (s < 0. || s > run + needle || side > needle) return;
  over(.5, tone * .55, clamp(1.8 - side, 0., 1.) * step(s, run));
  for (int k = 0; k < 2; k++) {
    float c = (s - side * .85 * (k == 0 ? 1. : .55)) / gap, id = floor(c);
    vec3 r = luck(int(id) * 2 + (d > 0. ? 1 : 0), seed + k * 7);
    float far = needle * (.35 + .75 * r.x) * step(0., c) * step(c * gap, run), there = clamp(1.15 - abs(c - id - .5 + .3 * (r.y - .5)) * gap, 0., 1.) * clamp(far - length(vec2(side, side * .85)) * .8, 0., 1.);
    over(.5 + .006 * d, tone * (.7 + .6 * r.z), there);
  }
  vec2 tip = q - way * run;
  float a = atan(dot(tip, vec2(way.y, -way.x)), dot(tip, way)) * needle / (gap * 1.4), id = floor(a);
  vec3 r = luck(int(id), seed + 31);
  if (dot(tip, way) > 0.) over(.5, tone * (.75 + .6 * r.z), clamp(1.3 - abs(a - id - .5) * gap * length(tip) / needle * 1.4, 0., 1.) * step(length(tip), needle * (.4 + .6 * r.x)));
}
void blade(vec2 q, float high, float lean, float wide, float tone, float ear) { // of grass; ear: how thick its seeds
  float u = q.y / high;
  if (u > 1.) return;
  float v = abs(q.x - lean * u * u * high), seeds = ear * smoothstep(.72, .8, u) * (1. - u) * 4. * (.6 + .4 * sin(q.y * .9 + q.x));
  over(.5 + .006 * (q.x - lean * u * u * high), tone * (.55 + .55 * u) * (seeds > wide ? 1.25 : 1.), clamp(max(wide * sqrt(1. - u), seeds) - v + .5, 0., 1.));
}
// a whole tree of kind 0 spruce, 1 pine, 2 with round clumps. p: metres from its foot if it were 10 high
void tree(vec2 p, int kind, int n) {
  float leafy = soft(p * .05 + .5, ivec2(150), n + 40), rough = soft(p * .05 + .5, ivec2(46), n + 60), side = p.x < 0. ? -1. : 1., x = abs(p.x);
  if (kind == 0) {
    vec3 own = luck(n, 3);
    float y = p.y + x * (.32 + .1 * own.x) + .5 * rough, whorls = 1.35 + .35 * own.y, c = y * whorls, id = floor(c), f = c - id;
    vec3 r = luck(int(id) * 2 + int(side), n + 11);
    float reach = (1.25 + .55 * own.z) * pow(max(1. - y / 10.1, 0.), .8) * (.62 + .55 * r.x) * (1. - .42 * f) * min(1., .55 + p.y * .6);
    over(.5 - .1 * f, (.38 + .5 * min(x / max(reach, .1), 1.) * (1. - .5 * f) + .1 * r.z) * (.55 + .8 * leafy), smoothstep(-.5, .5, (reach - x) * 4.5 + (leafy - .5) * 2.6 + .1) * step(.1, p.y));
    over(.5, .5, smoothstep(.06, .0, x - .05 * (1. - p.y * .1)) * step(p.y, 9.9));
    return;
  }
  bool pine = kind == 1;
  vec3 own = luck(n, 5);
  over(.5, pine ? .8 : .5, smoothstep(.05, .0, abs(p.x - .25 * (own.x - .5) * sin(p.y * .5)) - (pine ? .11 : .13) * (1. - p.y * .07)) * step(p.y, 8.) * step(0., p.y));
  float front = -9.;
  for (int k = 0; k < 26; k++) {
    vec3 r = luck(k, n + 21), q = luck(k, n + 31);
    float up = (float(k) + r.x) / 26., turn = float(k) * 2.4 + r.y, belly = sin(3.14 * pow(up, pine ? 1. : .75)), far = (pine ? 1.25 : 1.75) * (.25 + .75 * belly) * (.8 + .5 * own.y) * sqrt(r.z);
    vec3 c = vec3(sin(turn) * far, mix(pine ? 4.7 : 1.5, 9.2, up), cos(turn) * far);
    float wide = (pine ? .75 : .95) * (.65 + .6 * q.x) * (.6 + .4 * belly);
    vec2 d = (p - c.xy) / (wide * vec2(1, pine ? .55 : .8));
    float inner = 1. - length(d) + (rough - .5) * .7 + (leafy - .5) * .9, there = smoothstep(.0, .22, inner);
    if (there > 0. && c.z + inner * .7 > front) {
      front = c.z + inner * .7;
      over(.5 + .02 * front + .03 * d.y, (.52 + .2 * clamp(d.y, -1., 1.) + .05 * c.z + .12 * (q.y - .5)) * (.55 + .9 * leafy), there);
    }
  }
}
`;
/** The program for some pieces. The first one also leaves holes everywhere else, where the others draw afterwards. A hole counts a quarter: in the smaller pictures of the sheet leaves and holes run together, and a place stays above a half wherever a third of it is leaves. */
const part = (pieces, code, first) => `${TOOLS}
vec4 recipe(vec2 uv) {
  vec2 at = uv * 2048., q;
  if (!(${pieces.map((name) => inside(SHEET[name])).join(' || ')})) ${first ? 'return vec4(.5, .6, 1, .25)' : 'discard'};
${code}  return vec4(best.xy, 1, .25 + .75 * best.z);
}`;

export default { tile: 3.6, deep: 60, cut: true, glsl: [
part(['birch'], `  q = ${from(SHEET.birch, 1)}; // thin strands that hang, with small leaves
  for (int i = 0; i < 18; i++) {
    vec3 r = luck(i, 1), t = luck(i, 2);
    float side = fract(float(i) * .618 + .3) * 2. - 1. + .2 * (t.y - .5), end = 230. + 520. * r.x, tone = .5 + .3 * t.x, lean = side * 30. + 50. * (t.z - .5), wave = 8. + 14. * t.y;
    vec2 foot = vec2(side * 125., 14. + 80. * abs(side) + 150. * r.y * r.y);
    twig(q, normalize(foot), length(foot), 1.4, .35);
    float s = q.y - foot.y;
    #define HANG(s) (lean * sqrt(max(s, 0.) / 500.) + wave * (sin((s) * .013 + r.z * 6.) - sin(r.z * 6.)))
    over(.5, .4, clamp(1.3 - abs(q.x - foot.x - HANG(s)), 0., 1.) * step(0., s) * step(q.y, end));
    for (int k = 0; k < 4; k++) {
      int j = int(floor(s / 17.)) + k - 2;
      float on = float(j) * 17.;
      vec3 w = luck(i * 64 + j, 3), n = luck(i * 64 + j, 4);
      if (on < 0. || on + foot.y > end || n.x * n.y > .6) continue;
      leaf(q - foot - vec2(HANG(on), on), turned((j % 2 == 0 ? 1. : -1.) * (.3 + .9 * w.x)), 20. + 13. * w.y, 7. + 4. * w.z, 1., n, tone);
    }
  }
`, true),
part(['broad', 'small'], `  bool broad = at.x < ${SHEET.small[0]}.;
  spray(broad ? ${from(SHEET.broad, 1)} : ${from(SHEET.small, 1)}, vec2(broad ? 768 : 448, 760), broad ? 23. : 20., broad ? 52. : 46., broad ? 15. : 9., broad ? .8 : .3, broad ? 11 : 12);
`),
part(['grass'], `  q = ${from(SHEET.grass, 1)};
  for (int i = 0; i < 52; i++) { vec3 r = luck(i, 5), t = luck(i, 6); blade(q - vec2((r.x - .5) * 130., 0), 250. + 490. * r.y, (r.x + t.x - 1.) * .32, 2. + 2.4 * t.y, .5 + .45 * t.z, r.z > .6 ? 9. : 0.); }
`),
part(['turf'], `  q = ${from(SHEET.turf)};
  for (int i = 0; i < 48; i++) { int c = int(floor(q.x / 9.)) + i / 2 - 12; vec3 r = luck(c * 2 + i % 2, 15), t = luck(c * 2 + i % 2, 16); if (c > 9 && c < 160) blade(q - vec2((float(c) + r.x) * 9., 0), 60. + 185. * r.y * r.z, (t.x - .5) * .9, 1.8 + 1.8 * t.y, .5 + .45 * t.z, 0.); }
`),
part(['spruce', 'pine'], `  bool spruce = ${inside(SHEET.spruce)};
  q = spruce ? ${from(SHEET.spruce, 1)} : ${from(SHEET.pine, 1)};
  twig(q, vec2(0, 1), spruce ? 850. : 450., 3.5, .5);
  for (int i = 0; i < 39; i++) {
    vec3 r = luck(i, 7), t = luck(i, 8);
    float side = i % 2 == 0 ? 1. : -1., up = (float(i) + .5) / (spruce ? 38. : 15.);
    if (!spruce && i > 14) break;
    bool last = i == (spruce ? 38 : 14);
    vec2 way = turned(last ? 0. : side * (.55 + .5 * r.x)), foot = vec2(0, spruce ? last ? 0. : 14. + 800. * up : 30. + 420. * up);
    float run = spruce ? last ? 850. : 250. * min(1., .3 + 2.2 * up) * pow(1.03 - up, .75) * (.45 + .75 * r.y) : (last ? 90. : 215. * (.5 + .6 * r.y)) * (1.1 - .45 * up);
    if (!spruce) { twig(q - foot, way, run, 2., .5); foot += way * run * .45; run *= .55; }
    hairy(q - foot, way, run, spruce ? 17. : 58., spruce ? 3.6 : 5.6, .47 + .36 * t.x, i * 3 + 100);
  }
`),
part(['far'], `  q = ${from(SHEET.far)};
  int n = int(q.x / ${WIDE}.);
  q = vec2(mod(q.x, ${WIDE}.) - ${WIDE / 2}., 380. - q.y) / 37.;
  if (n < 12 && abs(q.x) < 2.2) tree(q, n < ${FAR.pine[0]} ? 0 : n < ${FAR.broad[0]} ? 1 : 2, n);
`),
part(['birchBark', 'bark'], `  if (at.y < ${SHEET.pineBark[1]}.) { // white, with fine lines and black scars across
    q = ${from(SHEET.birchBark)};
    float fine = soft(uv, ivec2(300, 40), 1) * soft(uv, ivec2(90, 24), 2), scar = smoothstep(.62, .72, soft(uv, ivec2(70, 26), 3) * (.6 + .6 * soft(uv, ivec2(22, 14), 4))), peel = cloudy(uv, 24, 4, 5);
    best = vec3(.5 - .012 * scar + .006 * peel, mix(.97 - .5 * smoothstep(.34, .6, fine) - .14 * peel, .16 + .1 * peel, scar), 1);
  } else { // furrows
    vec2 w = uv + vec2(0, .012) * soft(uv, ivec2(40, 60), 21);
    float ridge = 1. - abs(soft(w, ivec2(34, 240), 22) * 2. - 1.), small = soft(w, ivec2(160, 500), 23), lichen = cloudy(uv, 20, 4, 24);
    best = vec3(.5 + .035 * ridge + .008 * small, (.3 + .42 * ridge + .18 * small) * (.75 + .5 * lichen), 1);
  }
`),
part(['pineBark'], `  // plates with dark cracks between them
  vec2 off = vec2(soft(uv, ivec2(60), 6), soft(uv, ivec2(60), 7)) * .01;
  vec4 a = stones(uv + off, ivec2(34, 120), 8), b = stones(uv + off, ivec2(110, 260), 9);
  float plate = smoothstep(.02, .32, a.y - a.x), flake = smoothstep(0., .3, b.y - b.x);
  best = vec3(.48 + .05 * plate + .012 * flake, (.26 + .42 * plate + .1 * flake) * (.8 + .4 * a.z), 1);
`),
] };
