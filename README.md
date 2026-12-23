# AVL Tree Visualizer

An interactive, step-by-step AVL tree visualizer for students. Every comparison, height
update, balance-factor check and rotation (LL, RR, LR, RL) is animated and explained.

## Features

- **Insert, delete, search**: one value or many at once (`10, 20, 30`)
- **Animated rotations**: nodes slide into their new positions; the unbalanced node, pivot and
  re-attached subtree are color-coded, and a rotation arrow shows the direction
- **Step-by-step playback**: play/pause, step forward/back, scrub the whole timeline, change speed
- **Live pseudocode**: the line being executed is highlighted
- **Heights and balance factors** on every node (toggleable)
- **Traversals**: in-order, pre-order, post-order, level-order
- **Demos** for each rotation case, a 1–15 ascending insert, and a deletion that triggers a rotation
- **Operation history**: click an entry to jump back to it
- Light/dark theme, keyboard shortcuts (`Space`, `←`, `→`, `Home`, `End`)

### Shareable links

- `?demo=LL` | `RR` | `LR` | `RL` | `asc` | `del` runs a demo on load
- `?keys=50,30,70,20,10` inserts those keys on load
- add `&speed=0.5|1|2|4` to set the playback speed

## Run locally

It's a static site with no build step, but it uses ES modules, so serve it over HTTP:

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Deploy to Vercel

Import the repository in Vercel. Choose the **Other** framework preset, leave the build command
empty, and keep the output directory as the project root. Or from the CLI:

```bash
npx vercel        # preview
npx vercel --prod # production
```

## Project structure

```
index.html       page layout
styles.css       styling (light + dark themes)
js/avl.js        AVL tree model; records a frame for every algorithm step
js/renderer.js   SVG renderer that tweens between frames
js/app.js        UI, playback timeline, demos
```
