# Motard maps, version 3

A map is one JSON file. It says where you start, what stands on the lot and what is painted on it. The game's own maps are such files too: [`maps/lot.json`](../maps/lot.json), [`maps/circuit.json`](../maps/circuit.json), a race track with hills and dirt, and [`maps/airport.json`](../maps/airport.json), a runway on the largest lot. [`maps/small-park.json`](../maps/small-park.json) is a short one to begin with. **Map editor** in the pause menu makes such files for you; this page is for writing one by hand. Load a map in the settings of the game, or drop its file on the page; **Save** there gives you the file of the map in play. `src/map.js` checks every file against this page and says where one is wrong, for example `objects[12].width: must be a number from 1 to 40`.

## A small map

```json
{
  "format": "motard-map",
  "version": 1,
  "name": "My park",
  "start": { "at": [0, -40], "yaw": 0 },
  "materials": { "red ply": { "surface": "film", "color": "#8a3324" } },
  "shapes": { "table": [{ "bend": 12, "angle": 30 }, { "flat": 9 }, { "down": 6 }] },
  "objects": [
    { "type": "ramp", "shape": "table", "at": [0, 0], "width": 6, "look": { "deck": "red ply", "number": "1" } },
    { "type": "barrier", "at": [12, 0], "paint": ["red", "white"], "repeat": { "count": 5, "step": [0, 3.05] } },
    { "type": "bowl", "at": [-50, 20], "yaw": 30 }
  ],
  "paint": [{ "type": "line", "from": [0, -38], "to": [0, -4], "color": "yellow" }]
}
```

## Rules

- **Units.** Metres and degrees. The ground is at height 0, but for hills and mounds.
- **Places.** `at` is `[x, z]`. The middle of the lot is `[0, 0]`; +z is north, +x is east.
- **Turns.** `yaw` 0 looks north, 90 east, 180 south, -90 west. It is 0 if left out.
- **Size.** The lot is 320 by 320 m, so both numbers go from -160 to 160. All that stands on it stays within 158 m of the middle. With `size` it can be 640 or 960 m a side; then all these numbers grow with it, and there are no stands. Its corners are further apart than its sides are long: a runway from corner to corner of the largest lot has room for 1,300 m. Fence, buildings around it and sky are the same for every map.
- **Order.** Things are built in the order of the list. Of paint, the later lies over the earlier.
- **Nothing unknown.** A type or a field that is not on this page is an error, so that a typing mistake shows at once.
- **Notes.** Every `{ ... }` may have a `note`, a text for people. The game skips it.
- **Only data.** A map holds no code, no addresses and no pictures.
- **Colours** are `"#rrggbb"`. Where a table gives names, those are paints that have aged outside.
- **Painted texts** may have A to Z, 0 to 9, space, `/` and `-`.

## The file

| Field | What it is | If left out |
|---|---|---|
| `format` | always `"motard-map"` | needed |
| `version` | `3`; `2` is enough for a map of 320 m without hangars, towers, planes and windsocks, `1` if it has no `ground`, hills, mounds, areas and dirt either | needed |
| `name` | up to 40 letters | needed |
| `author` | up to 40 letters | empty |
| `size` | metres a side: `320`, `640` or `960` | 320 |
| `start` | `{ "at": [x, z], "yaw": 0 }` | needed |
| `ground` | what lies where nothing else does: `asphalt` or `grass` | `asphalt` |
| `materials` | names for materials, see below | none |
| `shapes` | names for shapes, see below | none |
| `objects` | what stands on the lot | none |
| `paint` | what is painted on it | none |
| `fence` | where the barriers along the fence are red and white: `{ "side": "east", "from": 14, "to": 78 }`; sides `north`, `east`, `south`, `west` | plain all round |
| `puddles` | hollows that hold water after rain: `[x, z, radius]`, radius 2 to 20, up to 60 of them | dry |

## Shapes

A shape is the side view of something to ride on: a list of 1 to 12 parts. It starts level, on the ground.

| Part | Meaning |
|---|---|
| `{ "bend": 6.5, "angle": 36 }` | a bend with a radius of 6.5 m, by 36 degrees; upwards if > 0 |
| `{ "straight": 3 }` | 3 m straight on, the way the last part ended |
| `{ "flat": 9 }` | 9 m level |
| `{ "down": 6 }` | down to the ground within 6 m |
| `{ "to": [5, 1.1] }` | straight to a place 5 m further on and 1.1 m above the ground |

Give a shape right where it is used, or once in `shapes` under a name. A `ramp` may bend in its first part only, by 5 to 75 degrees, and stays 0.03 to 15 m high; only its last part may come down to the ground. A `bank` may bend anywhere, up to 85 degrees. A `board` may hang over.

## Materials

Every map has `concrete`, `wood` and `film` (plywood with a brown skin). Your own are one of these surfaces in another colour:

```json
"materials": { "red ply": { "surface": "film", "color": "#8a3324" } }
```

Dirt, wear and the marks of tyres come by themselves. A material changes only the look, never the grip. The ground does: see below.

## The ground

Asphalt, dirt and grass look different and ride different. Dirt has three quarters of the grip of dry asphalt: a wheel slides sooner, but steps out more slowly. Grass has 60 % and holds the bike back. A tyre carries dirt with it and has a little less grip on the first metres of asphalt after it.

`ground` says what the whole lot is made of. A `track` lays its asphalt and dirt over that, an `area` a patch of its own, and `mound` and banked corners are always dirt. Where things overlap, the track lies on top of the areas, and mounds on top of the track.

Hills and mounds may lie on and under anything that is flat: tracks, areas, paint, grids. Cones and stacks of tyres may stand on them. Everything else needs level ground.

## Objects

Every object has `type` and `at`, and may have `yaw`, `name`, `note` and `repeat`. "Needed" means that there is no value of its own.

### To ride on

**`ramp`**: solid. `at` is the middle of its foot, `yaw` the way up.

| Field | Values | If left out |
|---|---|---|
| `shape` | a shape or its name | needed |
| `width` | 1 to 40 | needed |
| `marks` | `run-up`: a lane in front of it. `landing`: none, it is there to land on. `scale`: a line every 5 m along its flat part. `stoppie`: a line every 5 m on its way down | `run-up` |
| `look` | see below | plain concrete |

| `look` | Values | If left out |
|---|---|---|
| `deck` | a material: what one rides on | `concrete` |
| `body` | what carries the deck: `cast`, `steel`, `timber`, `boards`, or `pad` for a low one with a steel edge | `cast` under concrete, else `steel` |
| `boards` | the two colours of the `boards` | `["#d6d2c6", "#a8402f"]` |
| `number` | one or two letters on its side; needs a bend at its foot | none |
| `wheels` | `true`: it stands on wheels | `false` |
| `ruler` | `true`: its height is painted on its sides | `false` |

**`bank`**: a solid curved wall with an upright back. With `width` it is straight: `at` is the middle of its foot, `yaw` the way up. With `radius` it is round and ridden from inside: `at` is the middle of the circle, `yaw` points from there to the middle of the bank.

| Field | Values | If left out |
|---|---|---|
| `shape` | a shape or its name | needed |
| `width` | 2 to 100 | either this or `radius` |
| `radius` | 3 to 60 | either this or `width` |
| `angle` | 10 to 360, how far round it goes | 180 |

**`board`**: a thin shell of any shape on ribs. `at` is the middle of its foot, `yaw` the way up. Standing at the edge of a pit it hangs out over it.

| Field | Values | If left out |
|---|---|---|
| `shape` | a shape or its name | needed |
| `width` | 1 to 20 | needed |
| `color` | of its frame | `"#d9a01f"` |
| `stripes` | black and yellow edges | `true` |

**`wall`**: a ramp that bends up into a high wall of concrete, 6 degrees short of upright, on which the rider gets some help. `at` is the middle of its foot, `yaw` the way up.

| Field | Values | If left out |
|---|---|---|
| `width` | 4 to 100 | 22 |
| `upright` | 1 to 60, metres of wall above the bend, which ends at 5.4 m; from about 50 on nobody gets over it. It goes 7 m back from its foot, and the higher, the further: 15 m with 60 | 5.6 |

**`loop`**: `at` is where one rides in, `yaw` the way in. It drifts to the left, so that one leaves it beside the way in.

| Field | Values | If left out |
|---|---|---|
| `radius` | 4 to 8 | 5 |
| `width` | 3 to 8 | 4 |
| `color` | of its frame | `"#b5452a"` |

**`corkscrew`**: once round over 44 m, 5 m in radius. `at` is the start of its axis, `yaw` runs along it. One rides in at 35 degrees to the axis.

| Field | Values | If left out |
|---|---|---|
| `color` | of its hoops | `"#2f6292"` |

**`pipe`**: a full pipe, 4.2 m in radius. `at` is its middle, `yaw` runs along it.

| Field | Values | If left out |
|---|---|---|
| `length` | 6 to 100 | 28 |

**`bowl`**: 3.3 m deep, two round ends with a waist. `at` is its middle, `yaw` runs from end to end; the straight side lies to the right.

| Field | Values | If left out |
|---|---|---|
| `radius` | 10 to 30, of the round ends | 14 |
| `length` | 6 to 40, from the middle of one end to that of the other | 22 |

**`pool`**: a skate pool like a keyhole, 37 by 24 m. `at` is the middle of its deep round end, `yaw` the way to the shallow one.

| Field | Values | If left out |
|---|---|---|
| `deep` | 1.5 to 5.5 | 5 |
| `shallow` | 1.2 to 5.5, not more than `deep` | 2.4 |

**`pit`**: a hole to jump over; who falls in is gone. `at` is its middle.

| Field | Values | If left out |
|---|---|---|
| `size` | `[across, along yaw]`, 3 to 200 each | needed |
| `depth` | 10 to 60 | 40 |

### Hills and earth

**`hill`**: a round, smooth one, oval if its two sizes differ. `at` is its top. Hills that overlap add up.

| Field | Values | If left out |
|---|---|---|
| `size` | `[across, along yaw]`, 10 to 300 each | needed |
| `height` | 0.2 to 12, and no slope steeper than 30 degrees: 0.19 of the shorter size at most | needed |

**`mound`**: a jump of earth with sloping sides. `at` is the middle of its foot, `yaw` the way over it. All its corners are rounded a little.

| Field | Values | If left out |
|---|---|---|
| `shape` | a shape or its name. It comes down to the ground again and is nowhere steeper than 45 degrees | needed |
| `width` | 2 to 40, of its top; the sides come on top of that | needed |

**`area`**: a patch of ground. `at` is its middle.

| Field | Values | If left out |
|---|---|---|
| `size` | `[across, along yaw]`, 2 to 1300 each | needed |
| `ground` | `asphalt` or `dirt` | needed |

### Low things to ride over

`at` is the middle; one rides over them along `yaw`.

| Type | Fields | If left out |
|---|---|---|
| `log` | `height` 0.03 to 0.31, `width` 1 to 20 | 0.2, 4.8 |
| `kerb` | `height`, `width` as above, `depth` 0.05 to 3 | 0.12, 4.8, 0.3 |
| `sleepers` | the same | 0.16, 4.8, 0.52 |
| `tyres` | `width` as above: a row of them, lying | 4.8 |

### In the way

`at` is the middle; long things lie along `yaw`.

| Type | Fields | If left out |
|---|---|---|
| `barrier` | 3 m of concrete, 0.82 m high. `paint`: `plain`, `red`, `white` or `orange` | `plain` |
| `stack` | three tyres on top of each other | |
| `cone` | falls over when you hit it | |
| `container` | `size`: `long` (12.2 m) or `short` (6.1 m); `floor`: 0 to 3, how many containers it stands on; `color`: `red`, `blue`, `green`, `grey`, `sand` or `#rrggbb`; `text` on its sides, up to 12 letters | `long`, 0, `grey`, none |
| `post` | `height` 0.5 to 12; `color` | 3, `"#b5452a"` |
| `block` | of concrete. `size`: `[across, along yaw]`, 0.2 to 20 each; `height` 0.2 to 10 | needed, 1 |

### Airfield

`at` is the middle, and `yaw` the way the nose or the doors point.

| Type | Fields | If left out |
|---|---|---|
| `plane` | `size`: `light`, 8 m long, or `jet`, 36 m long, with room to ride under its wings; `color` of its tail and stripe: `#rrggbb` | `light`, `"#a8402f"` |
| `hangar` | `size`: `[across, along yaw]`, 8 to 80 each; `height` 4 to 20; `color`; `text` over its doors, up to 12 letters | `[32, 24]`, 9, `"#7f9099"`, none |
| `tower` | a control tower. `height` 10 to 50 | 24 |
| `windsock` | on a mast of 6.5 m | |

### Marked places

They bring their paint with them, and some the things that belong there.

| Type | Fields | If left out |
|---|---|---|
| `track` | a closed lap. `points`: 4 to 100 places it goes through, 4 m apart or more; `width` 5 to 16. It gets kerbs, which grip like asphalt, and walls of tyres outside its tight corners. `at` may be left out: then the points are places on the lot. `dirt`: up to 4 stretches of dirt as `[from, to]`, both the number of a point, the first being 0; `banks`: 0 to 2.5, how high the outside of tight corners on dirt is, which then get no tyres | needed, 8, none, 0 |
| `grid` | the start of a race: `at` is the middle of its line, `yaw` the way they go. The first one that lies on a track takes the lap times; `width` 5 to 16 | 8 |
| `strip` | for wheelies. `at` is its start, `yaw` the way; `length` 20 to 300, `width` 3 to 16, `box` 5 to 40: the box behind it to end a stoppie in | 150, 7, 14 |
| `circles` | for drifting. `radii`: the inner and the outer one, 2 to 60; `cones`: 0 to 24 between them; `gates`: 0 to 12 pairs of cones | needed, 0, 0 |
| `lane` | where one rides into something. `at` is its end, `yaw` the way; `width` 1 to 40; `text`, up to 12 letters | needed, none |

## Paint

Every item has `type` and may have `at`, `yaw`, `name`, `note` and `repeat`. For `line`, `curve` and `group`, `at` is `[0, 0]` if left out, so that their points are places on the lot.

`color` is `white`, `grey`, `yellow`, `orange`, `red`, `black` or `#rrggbb`; white if left out. `fresh` says how much of the paint is left, 0 to 1; `[0.2, 0.7]` means something between, different for each copy; 0.7 if left out. `width` is that of the brush, 0.05 to 3, 0.12 if left out.

| Type | Fields | If left out |
|---|---|---|
| `line` | `from`, `to`: `[x, z]`; `renewed`: how likely it was painted a second time, a bit beside the old line, 0 to 1; `width`, `color`, `fresh` | needed, needed, 0 |
| `curve` | `points`: 3 to 100 places it goes through; `width`, `color`, `fresh` | needed |
| `word` | `text`, up to 20 letters, read by a rider who comes along `yaw`; `size` 0.3 to 10: the height of its letters; `color`, `fresh` | needed, 1.5 |
| `arrow` | its tip is at `at`; `color`, `fresh` | |
| `box` | `size`: `[across, along yaw]`, 0.5 to 300 each; `width`, `color`, `fresh` | needed |
| `crosses` | small white ones to set cones by. `at` is the first; `count`: `[to the east, to the north]`, 1 to 60 each; `step`: metres between them, 1 to 50; `share`: how many of them are there, 0 to 1; `fresh` | needed, 10, 1 |
| `doughnuts` | black rings of tyre rubber about `at`; `count` 1 to 6 | 3 |

## Many of a kind

`repeat` sets copies of any object, paint or group:

```json
{ "type": "barrier", "at": [34, 30], "paint": ["white", "red"], "repeat": { "count": 5, "step": [0, 3.05], "turn": 0 } }
```

Each copy stands `step` metres, `[x, z]`, further on than the one before it and is turned by `turn` degrees more. `count` is 1 to 500 and counts the first one too. Where a list of values stands for one (`paint` of a barrier, `color` of a container or of paint, `text` of a word), the copies take them in turn.

A `group` holds several things that move and turn together. Their places are measured from the group's `at`, in the direction of its `yaw`:

```json
{ "type": "group", "at": [40, 0], "yaw": 90, "repeat": { "count": 2, "step": [0, 30] }, "items": [
  { "type": "cone", "at": [-3, 0] }, { "type": "cone", "at": [3, 0] }
] }
```

There are groups in `objects` and in `paint`, up to 4 inside each other.

## Limits

| What | At most |
|---|---|
| the file | 1 MB |
| objects, counting each copy | 1000 |
| paint, counting each copy, cross, letter and point of a curve | 1500 |
| ramps and pieces to ride on (a bowl counts as 4) | 100 |
| containers | 48 |
| hangars, towers, planes and windsocks | 40 |
| cones, with those of the circles | 44 |
| holes: bowls, pools and pits | 12 |
| tracks | 2 |
| hills, mounds and areas | 100 |
| grids, strips, circles and lanes | 50 |
| logs, kerbs, sleepers and rows of tyres | 100 |

A map that takes long to draw is played with a warning: 85 full pipes of 100 m do, for example. Holes may not touch each other, and nothing may stand over one but a `board`; paint, tracks, grids, strips, circles and lanes stop at its edge. Nothing solid may stand within 2 m of the start, and it may not lie in a hole.

## Later versions

A file of version 1, 2 or 3 will work in every later game. What is on this page keeps its meaning. New types and fields come with a new version number, and an older game says that a map is too new for it instead of guessing.
