# Motard

A 3D supermoto stunt game in one HTML file: wheelies, tail scrapes, stoppies, burnouts, slides, 360s, ramps and crashes on an empty lot.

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

The rider's body matters as much as the bars: weight back lifts the front, weight forward saves a wheelie or starts a stoppie, and moving to the side holds a slide or a crooked wheelie.

## How it is made

Plain JavaScript and WebGL 2, without an engine or any library. Bike, rider, playground, textures and sky are all generated in code when the page opens, and a frame takes five or six draw calls.

| `src/` | |
|---|---|
| `physics.js`, `world.js`, `stunts.js`, `input.js` | the ride: tyres, suspension, balance, crashes, scoring, controls |
| `motard-body.js`, `motard-rolling.js`, `chain.js`, `rider.js`, `bike.js` | the Motard 450, its rider and how they move |
| `playground.js`, `props.js` | the lot, ramps, barriers, cones |
| `builder.js`, `bones.js`, `fit.js`, `math.js` | shapes, joints, vectors |
| `renderer.js`, `shaders.js`, `sky.js`, `look.js`, `textures.js`, `livery.js`, `sparks.js`, `gl.js` | drawing |
| `scene.js`, `camera.js`, `main.js`, `template.html` | the page and the frame loop |

```
npm install     # esbuild, the only development dependency
npm run build   # src/ -> index.html
npm test        # build, then all tests
```
