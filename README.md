# OPTIMUS // Anchor Yard

A 3D humanoid robot balancing and reverse-Tetris building game built with Three.js (vendored locally in `vendor/three.module.min.js` — zero install or build step required).

## Run Locally

```bash
npm start
# or
node server.js
```

Then open http://127.0.0.1:3000 in your browser.

## Controls

- **WASD / Arrow Keys** — Move & turn robot (horizontal movement locks while anchored)
- **L** — Lock / Unlock boot-sole anchor pins & expanding rubber inserts into the perforated metal floor holes (×5.2 stability limit)
- **P** — Pick up nearest block from a rack (or build pad) / Place held block onto the build pad
- **R** — Rotate held block 90° horizontally
- **T** — Tilt / flip held block 90° vertically
- **Q / E** — Lower / raise hold height
- **C** — Cycle camera (*Follow* / *Pin Close-Up* / *Build View*)
- **Mouse Drag / Wheel** — Orbit & zoom
- **H** — Toggle compact controls legend
