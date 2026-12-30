# Motard

A 3D supermoto stunt game in one HTML file: wheelies, tail scrapes, stoppies, burnouts, slides, 360s, ramps and crashes on a 320 m lot.

![The Motard 450 on the lot](docs/motard.jpg)

**Play:** download [`index.html`](index.html) and open it in a current browser. No server, no downloads, no network. An Xbox controller is best; the keyboard works too.

| | Controller | Keyboard |
|---|---|---|
| Throttle | RT | W |
| Front brake | LT | S |
| Rear brake | LB | Space |
| Steer | Left stick | A D |
| Rider's body (in the air: flip, whip) | Right stick | ↑ ↓ ← → |
| Clutch pop | A or RB, release | Shift |
| Reset (twice: back to the start) | B | R |
| Next camera | Y | C |
| Custom camera | D-pad, RB + D-pad | I J K L, U O |
| Sound on or off | View | M |
| Pause, settings | Menu | Esc |

The rider's body matters as much as the bars: weight back lifts the front, weight forward saves a wheelie or starts a stoppie, and moving to the side holds a slide or a crooked wheelie. Hanging fully into a turn at full lean, the throttle sets the slide: it starts at about 40 %, and beyond about 80 % the bike goes down.

A slow wheelie in small circles: roll at walking pace, pop the clutch with the weight back, and slow down on the balance point with the rear brake. Then lean the body into the turn, steer the same way, and bring the body back before the bike leans too far. Too much lean, or too little speed while leaned, and it falls over.

The settings change the colours of bike and rider, the number, the name on them, the volume, whether the camera swings to the side in wheelies and stoppies, and the graphics: Fast, Normal, High or Ultra. Auto picks one by the graphics card and by how fluid the game runs. The browser remembers them.

## The lot

You start in the middle, with the first ramps, the slalom and a skid pad. Around it:

- **East:** a 500 m supermoto track with kerbs and tyre walls.
- **West:** three jump lines: kickers that grow, two gaps with a landing ramp, a step-up and a big tabletop.
- **North-west:** the plaza, with a funbox, two quarter-pipes and two narrow pads.
- **North:** two drift circles that touch, with cone gates.
- **North-east:** a container yard to ride through.
- **South:** a 150 m wheelie strip with distance marks, and a box to end a stoppie in.

Browsers keep a page silent until you press a key or a button; then the engine starts.

## How it is made

Plain JavaScript and WebGL 2, without an engine or any library. Bike, rider, playground, textures, sky and every sound are generated in code, and each pass draws only the pieces of the world that can be seen. The colours of bike and rider are one table, `LIVERY` in `livery.js`; `settings.js` puts the player's own choice into it.

| `src/` | |
|---|---|
| `physics.js`, `world.js`, `stunts.js`, `input.js` | the ride: tyres, suspension, balance, crashes, scoring, controls |
| `motard-body.js`, `motard-parts.js`, `motard-rolling.js`, `chain.js`, `bike.js`, `rider.js`, `rider-shape.js`, `rider-skin.js`, `rider-body.js`, `rider-helmet.js`, `rider-limbs.js` | the Motard 450, its rider and how they move |
| `playground.js`, `ground.js`, `ramps.js`, `containers.js`, `barriers.js`, `cones.js`, `lines.js`, `stands.js`, `buildings.js`, `trees.js`, `horizon.js` | the lot and what stands around it |
| `sound.js` | engine, tyres, wind and impacts |
| `builder.js`, `bones.js`, `fit.js`, `math.js` | shapes, joints, vectors |
| `renderer.js`, `gl.js`, `cells.js`, `movers.js`, `shaders.js`, `look.js`, `ground-look.js`, `livery.js` | drawing: surfaces, materials, colours |
| `sky.js`, `clouds.js`, `fog.js`, `shadows.js`, `early.js`, `ao.js`, `water.js`, `blur.js`, `bloom.js`, `grade.js` | light: sky, sun shadows, ambient occlusion, puddles, light shafts, motion blur, glow, colour |
| `textures.js`, `noise.js`, `detail/` | the textures, made at the start |
| `skids.js`, `marks.js`, `tyre-wear.js`, `smoke.js`, `sparks.js` | what tyres and steel leave behind |
| `litter.js` | weeds, leaves and stones on the lot, in `ultra` |
| `parts.js`, `crew.js` | the start: helpers on other cores make the meshes and the textures while the page compiles the shaders |
| `scene.js`, `camera.js`, `main.js`, `template.html` | the page and the frame loop |
| `menu.js`, `settings.js` | the pause menu and what the player chose |
| `quality.js`, `auto.js` | the graphics profiles, and which one fits this computer |

```
npm install     # esbuild, the only development dependency
npm run build   # src/ -> index.html
npm test        # build, then all tests
```
