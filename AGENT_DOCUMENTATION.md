# Agent documentation

A log of work done on this project by AI agents. Every entry sits under a date header
(`DD/MM/YYYY`). New work goes under a new date header at the bottom, or is appended to the
existing header when it happens on the same day.

---

## 26/12/2026

### Summary

Turned the standard Vite + React (JavaScript, no TypeScript) template into an interactive
3D Rubik's cube built with three.js. It has:

- Buttons for every face turn (`R R' R2`, `L L' L2`, `U U' U2`, `D D' D2`, `F F' F2`, `B B' B2`),
  following standard notation with the **white center as down**.
- Rotating the whole cube by dragging the background (mouse or one finger), and zooming with
  the scroll wheel or a pinch.
- Turning a single side by grabbing a sticker and dragging. It works in both directions with
  mouse and touch.
- Scramble, Undo, Reset and Reset view buttons, a move history and a "Solved" indicator.
- Keyboard shortcuts: `R L U D F B` turn faces, `Shift` + letter gives the prime turn, and
  `Ctrl+Z` undoes.

### Starting point

The project began as the stock template from:

```bash
npm create vite@latest cube-solver -- --template react
```

That gives React 19, Vite 8, `@vitejs/plugin-react` and `oxlint`, all in plain JavaScript
(`.jsx`). Nothing in `vite.config.js` or `.oxlintrc.json` needed changing.

### What was changed

| File | Change |
| --- | --- |
| `package.json` | Added the `three` dependency (`npm install three`, version `^0.188.0`). |
| `index.html` | Changed the title to "Rubik's Cube" and added `user-scalable=no` to the viewport meta tag so pinching zooms the cube instead of the page. |
| `src/main.jsx` | Unchanged. |
| `src/App.jsx` | Replaced the template's content with the cube UI (see below). |
| `src/App.css` | Replaced with the layout and button styles for the cube UI. |
| `src/index.css` | Replaced with a small dark theme and full-height `html`/`body`/`#root`. |
| `src/cube/RubiksCube.js` | **New.** All the three.js code: scene, cube, turn animation and pointer handling. |
| `src/assets/*`, `public/icons.svg` | Deleted (template images that are no longer used). `public/favicon.svg` was kept. |

### Design choices

#### React handles the UI, a plain class handles the 3D

- `RubiksCube` (in `src/cube/RubiksCube.js`) is a normal JavaScript class with no React
  dependency. It creates the renderer, attaches its canvas to a container element and runs
  its own render loop (`renderer.setAnimationLoop`).
- `App.jsx` creates one instance in a `useEffect` and calls `cube.dispose()` in the cleanup.
  That cleanup makes React StrictMode's double mount in development safe: the first instance
  is fully torn down, with its canvas, listeners, GPU resources and resize observer.
- The class reports state changes through an `onChange({ history, solved })` callback. React
  only stores that in `useState` to render the move counter, history and "Solved" badge. The
  cube state is never kept in React, so React never re-renders anything every frame.
- Buttons and keyboard shortcuts call the public methods `move(notation)`, `scramble()`,
  `undo()`, `reset()` and `resetView()`.

I chose this split over a library like `@react-three/fiber` to keep dependencies small. Also,
layer turns (re-parenting cubies and animating) are easier to write imperatively.

#### Cube model

- There are 26 "cubies" (the hidden center piece is skipped). Each one is a `THREE.Group`
  holding a dark `RoundedBoxGeometry` body plus one colored sticker (a rounded-square
  `ShapeGeometry`) on each outward-facing side. Geometries and materials are shared between
  all cubies.
- The cube's own frame is x = right, y = up, z = front. Each face is defined by an axis and
  a sign, for example `R = { axis: 'x', sign: +1 }` and `D = { axis: 'y', sign: -1 }`.
- Each cubie's position is always the integer grid position (-1, 0 or 1 on each axis). That
  position is the only state there is: to find a layer, select the cubies whose coordinate
  on that axis equals the layer.
- **Colors** (white down, green front, standard color scheme): U yellow, D white, F green,
  B blue, R orange, L red. These are exported as `FACE_COLORS` so the buttons can use the
  same colors.

#### Turning a layer

1. `#beginTurn(axis, layer)` attaches the layer's cubies to a temporary `pivot` object
   (`Object3D.attach` keeps their position on screen while changing their parent).
2. The pivot is rotated about the axis, either by an animation or by following a drag.
3. `#endTurn()` moves the cubies back to the cube group and **snaps** them: positions are
   rounded to integers and rotation matrices to exact 0/±1 values, so small floating-point
   errors don't build up over many turns.

The notation uses this convention: a clockwise turn, seen from outside the face, is a
rotation of −90° about the face's outward axis. `parseMove('R')` gives
`{ axis: 'x', layer: 1, angle: -π/2 }`, a prime turn flips the sign, and `2` doubles the
angle. `moveFromTurns()` goes the other way: it turns a finished drag into a move name for
the history.

Button presses and keyboard moves go into a **queue** and play one at a time (220 ms each,
90 ms during a scramble). Undo plays the inverse of the last move without recording it.

#### Whole-cube rotation

`OrbitControls` moves the **camera**, not the cube. That keeps the cube's frame fixed, so the
face names always match the colors (`R` is always the orange center, and white is always
down). Panning is turned off and the zoom distance is limited. A directional light is attached
to the camera so whichever side you're looking at is lit.

#### Grabbing and turning a side with the mouse or a finger

This uses pointer events, which cover mouse, touch and pen with the same code:

1. **pointerdown:** a raycast checks whether the cube was hit.
   - If it missed, nothing happens and `OrbitControls` rotates the view instead.
   - If it hit, orbiting is turned off for this gesture. The grabbed face comes from the hit
     point: whichever axis it extends furthest along. Our listener is added **before**
     `OrbitControls` is created so it runs first and can turn orbiting off in time.
2. **pointermove:** once the pointer has moved more than 8 px, the code projects the two
   directions that lie along the grabbed face onto the screen. It picks the one that best
   matches the drag direction. The rotation axis is `faceNormal × dragDirection`, and the
   layer is the grabbed cubie's coordinate on that axis. After that, the layer rotates live
   with the pointer; dragging about 1.6 cubie-widths equals a quarter turn.
3. **pointerup:** the layer snaps to the nearest multiple of 90° with a short ease-out
   animation, and the result is added to the history as a move (`R`, `U'`, `F2`...).
   Releasing near the start cancels the turn.

The canvas has `touch-action: none` so the browser doesn't scroll or zoom the page during
gestures. Pinch zoom is still handled by `OrbitControls`.

**Known limitation:** middle slices (`M`, `E`, `S`) can't be dragged, because turning them
moves the center pieces and white would no longer be down. Starting a drag on one simply does
nothing.

#### Layout

- The canvas fills the space above a button panel (a flex column), so the panel never hides
  the cube. Resizing is handled by a `ResizeObserver` on the container.
- On portrait screens the camera's vertical field of view is widened so the cube fits
  horizontally.
- The title, help text and move counter sit on top of the canvas with
  `pointer-events: none`, so they don't block dragging.

### How it was checked

- `npm run lint` and `npm run build` both pass. The build warns about a chunk over 500 kB,
  which is just the size of three.js.
- Tested in the browser with real mouse input: the `R` button, dragging the front-right
  column upward (recorded as `R`), dragging the front top row left (recorded as `U`), dragging
  the background to rotate the view (the move count didn't change), and Scramble.

### How to recreate this from scratch

1. Create the template (React, JavaScript):
   ```bash
   npm create vite@latest cube-solver -- --template react
   cd cube-solver
   npm install
   ```
2. Install three.js:
   ```bash
   npm install three
   ```
3. Delete the template images: `src/assets/` and `public/icons.svg`.
4. Create `src/cube/RubiksCube.js` with a `RubiksCube` class that:
   - takes `(container, { onChange })`, creates a `WebGLRenderer`, `PerspectiveCamera`,
     lights and a cube group, and attaches the canvas to the container;
   - builds 26 cubies at integer positions in -1..1, with stickers only on outward faces;
   - adds its own `pointerdown`, `pointermove`, `pointerup` and `pointercancel` listeners to
     the canvas, **then** creates `OrbitControls`;
   - provides `move`, `scramble`, `undo`, `reset`, `resetView`, `isSolved` and `dispose`;
   - turns layers using a pivot (attach the layer, rotate, attach back, snap) and plays moves
     from a queue inside the `setAnimationLoop` callback.
5. Replace `src/App.jsx` with a component that creates the cube in a `useEffect` (and disposes
   it in the cleanup), renders a full-size container `div`, a grid of 6 faces × 3 buttons
   (`X`, `X'`, `X2`), the action buttons and the move history, and adds the keyboard handler.
6. Replace `src/App.css` and `src/index.css` with the full-screen flex layout and dark theme.
   Set the page title in `index.html` and add `user-scalable=no`.
7. Run and check:
   ```bash
   npm run dev
   npm run lint
   npm run build
   ```
   Then test in the browser: after pressing `R` from solved, the front's right column shows
   white (it came up from the bottom). After `U`, the orange side moves onto the front.

### Browser tab icon

Replaced the Vite logo in `public/favicon.svg` with a hand-written SVG of an isometric 3×3
cube in the app's default view (yellow top, green front, orange right). One 3×3 face is
defined once in `<defs>` and reused three times with `<use>`, each with its own fill color
and a `transform="matrix(...)"` that skews it onto the top, left or right side. `index.html`
already pointed to `/favicon.svg`, so it didn't need changing.

### Deploying to GitHub Pages

The site is at https://svantehenriksson.github.io/cube-solver/. It showed an empty page
because Pages was serving the repo's source `index.html`, which loads `/src/main.jsx`. Only
the Vite dev server can run that file. The fix:

- `vite.config.js`: `base: './'` so the built files use relative paths and work under the
  `/cube-solver/` subpath. The dev server is unaffected.
- `.github/workflows/deploy.yml`: on every push to `main`, run `npm ci` and `npm run build`,
  then deploy `dist/` with `actions/upload-pages-artifact` and `actions/deploy-pages`.
- In the repo settings, Pages → Build and deployment → Source must be **GitHub Actions**, not
  "Deploy from a branch". With the GitHub CLI:
  `gh api -X PUT repos/svantehenriksson/cube-solver/pages -f build_type=workflow`

### Algorithm Labs (version 1: Sexy Move)

An educational view that plays an algorithm on a solved cube and shows its net effect.
Route: `#/algorithms/sexy-move`.

**Navigation.** Added `react-router` with a `HashRouter`. URLs look like
`/cube-solver/#/algorithms/sexy-move`, because GitHub Pages can't serve a real
`/algorithms/...` path. `src/App.jsx` is now just a shell: a top bar whose button switches
between "Algorithm Labs" and "Back to Solving", plus the routes:
- `/`: solving page.
- `/algorithms`: the Labs menu.
- `/algorithms/:algorithmId`: one algorithm.

**Solving page moved.** The old `src/App.jsx` and `App.css` became
`src/solving/SolvingPage.jsx` and `.css`. The only changes are that its title moved into the
top bar and `.app` fills the page area instead of the whole window. The notation (`FACES`,
`parseMove`, `invertMove`) moved from `RubiksCube.js` into `src/cube/notation.js`, so both
features turn the same way for every move.

**Labs files (`src/labs/`).** They are kept independent of the solver on purpose, with some
duplicated three.js code:

| File | Role |
| --- | --- |
| `algorithms.js` | Registry: `{ id, name, description, moves }`. **Adding an algorithm = adding an entry here.** The route and menu button follow automatically. |
| `cubeModel.js` | Pure logical model (no three.js). Each cubelet has a permanent id (`URF`, `UB`, ...), position and orientation, stored as integer vectors. `netEffect(moves)` applies the moves to a solved cube and returns the affected cubelets and permutation cycles. Nothing about specific algorithms is hardcoded. |
| `cubeModel.test.js` | Run with `npm test` (Node's built-in test runner). Checks 4 corners + 3 edges affected, the cycles URF↔DRF, URB↔ULB, UR→UB→RF, order 6, and the legend order. |
| `stickerTexture.js` | Pastel palette (evenly spaced hues), grey for unaffected pieces, and canvas drawing: solid for U/D, stripes for L/R, dots for F/B, and a label on a plain patch. |
| `LabCube.js` | three.js renderer. Same cube size and camera as the solver. Each sticker has its own canvas texture, so colour, pattern and label move with it. Plays a script of start delay → move → pause → move …; orbiting is disabled while it plays. `replay()` rebuilds a solved cube. `setOptions()` repaints for labels, textures and highlight without touching cube state. |
| `LabsLayout.jsx`, `AlgorithmLabPage.jsx`, `Labs.css` | Menu, page UI (moves with the current one highlighted, Replay, two checkboxes, ID legend with "All"). All classes start with `lab-` so they can't clash with the solving page's global classes. |

Ids are ordered up/down, then right/left, then front/back (URF, UB, RF). Sticker ids add the
original face in lowercase (`DRF-f`).

---

## 27/12/2026

### Algorithm Labs: Apply instead of autoplay

- **No labels on grey pieces.** Cubelets the algorithm doesn't move (net) are drawn without
  text, whatever "Show labels" says. This is done in `LabCube.#paintStickers`, marked with a
  `NO-SHOW LABELS` comment. There's no UI to turn those labels on.
- **No autoplay.** The page opens on a solved cube. **Apply ▶** queues one more application
  of the algorithm from the current state, so pressing it repeatedly queues several in a row.
  **↺** (`LabCube.reset()`) clears the queue and goes back to solved. `replay()` is gone.
- **Counter.** "Applied N×" counts finished applications. LabCube now reports
  `onChange({ index, running, applied })`.
- **Back to initial.** Shown when N is a multiple of the algorithm's order and no move is
  playing. The order comes from the new `algorithmOrder(moves)` in `cubeModel.js` (6 for the
  Sexy Move, which is tested), so it's never hardcoded.

### Algorithm Labs: Rightward Edge Insertion

Route `#/algorithms/rightward-edge-insertion`, moves `U R U' R' U' F' U F`.

- **Registry only.** Added one entry to `src/labs/algorithms.js`. The menu, route, colours,
  cycles and order all come from the existing model, with no other algorithm-specific code.
- **New optional field `focus`.** The id of the cubelet the algorithm is about (`'UF'` here).
  `LabCube` gives that cubelet a light cream body, and the legend shows it as `★ UF`. While a
  different cubelet is highlighted, the focus cubelet's body turns dark again. Sexy Move has no
  `focus`, so it's unchanged.
- **Model helper `stickerFacing(cubie, sticker)`** returns the face letter a sticker currently
  faces (used by tests).
- **Tests** (`npm test`, 13 in total) check the user's specification: 8 quarter turns, 3 corners
  + 5 edges affected, 12 movable cubelets unchanged, the cycles URB→ULF→ULB and
  UF→RF→UB→UR→UL, unchanged bottom layer and middle edges except RF, every sticker's final
  facing, the UF edge's 9-step trajectory, and order 15. All passed without any model changes.

### Sexy Move renamed to Easy Move

The user renamed the algorithm in the registry (`id: 'easy-move'`, `focus: 'URF'`). The route
is now `#/algorithms/easy-move`; the old `#/algorithms/sexy-move` link falls back to the
Labs menu. Only the test lookup needed updating. Earlier entries above still use the old name.
