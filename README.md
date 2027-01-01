# OPTIMUS // Anchor Yard

A 3D humanoid robot balancing and reverse-Tetris building game built with Three.js (vendored locally in `vendor/three.module.min.js` — zero install or build step required). Works on both **desktop** and **iPhone / mobile** touch screens!

## Run Locally

```bash
npm start
# or
node server.js
```

Then open http://127.0.0.1:3000 in your browser.

## Tests & Coverage

Zero-dependency unit tests using Node.js's built-in test runner and V8 coverage:

```bash
npm test
npm run test:coverage
```

## Deploy to AWS Amplify

This repo includes [amplify.yml](amplify.yml) so AWS Amplify Hosting deploys cleanly in seconds with no `npm install` or bundler required:

1. Open the **AWS Amplify Console** → **Create new app** → **GitHub**.
2. Select **`rkulavik/robotgame`** and branch **`main`**.
3. Amplify automatically detects `amplify.yml` (publishes `index.html`, `src/`, and `vendor/` into `dist/`). Click **Save and deploy**.
4. Open the generated `https://*.amplifyapp.com` URL on your iPhone (Safari → Share → **Add to Home Screen** for full-screen play!).

## Controls

### Desktop
- **WASD / Arrow Keys** — Move & turn robot (horizontal movement locks while anchored)
- **L** — Lock / Unlock boot-sole anchor pins & expanding rubber inserts into the perforated metal floor holes (×5.2 stability limit)
- **P** — Pick up nearest block from a rack (or build pad) / Place held block onto the build pad
- **R** — Rotate held block 90° horizontally
- **T** — Tilt / flip held block 90° vertically
- **Q / E** — Lower / raise hold height
- **F** — Climb onto perforated **Walls** & hang upside-down from the **Ceiling** when beside a glowing seam (real rubber-grommet `μ = 1.05` friction fit!)
- **C** — Cycle camera (*Follow* / *Pin Close-Up* / *Build View*)
- **Mouse Drag / Wheel** — Orbit & zoom
- **H** — Toggle compact controls legend

### iPhone / Mobile
- **Left Virtual Thumbstick** — Walk & turn (pivots aim while anchored)
- **ANCHOR** button — Lock / Unlock floor anchor pins & expanding rubber inserts
- **PICK / PLACE / DROP** button — Grab or place blocks
- **ROT / FLIP / LOW / HIGH / CLIMB** buttons — Orient blocks & climb onto Walls / Ceiling
- **1-Finger Drag / 2-Finger Pinch** — Orbit & zoom camera
- **🎥** button — Cycle camera (*Follow* / *Pin Close-Up* / *Build View*)
- **🎮** button — Show / hide touch controls overlay anytime on desktop too
