# Tabletop AR Multiplayer Game Suite

A QR-anchored mobile web AR tabletop multiplayer mini-game suite.
Designed so the **1st player to open the URL on their Wi-Fi becomes the Host** (running the game engine inside their phone's browser), while connecting over standard HTTPS/WSS (`443`) to **bypass strict hotel/corporate Wi-Fi client isolation**.

## Architecture
- **Frontend (`public/`)** — Static HTML/CSS/JS ready for **GitHub Pages** (auto-deployed via `.github/workflows/pages.yml` on push to `main`). Includes vendored Three.js, `jsQR`, and browser QR generator (`public/vendor/`).
- **Host Game Engine (`public/js/shared/`, `public/js/hostController.js`)** — Runs inside the 1st player's phone browser (`StickmanShowdownEngine`), handling drop-in, gun drops & pickup, camera-relative movement (stick "up" = away from you, wherever you stand), jump dodging, shooting, and win tracking.
- **Cloud Relay (`cloudflare-worker/`)** — Lightweight Cloudflare Worker + SQLite-backed Durable Object (`TabletopRoom`). Hashes `CF-Connecting-IP` so everyone on the same Wi-Fi automatically lands in the same room (and supports `?room=...` via Invite QR for friends on 5G). Zero game compute on the server; promotes the next player automatically if the Host leaves.
- **Local Dev/LAN Server (`server/`)** — Runs the exact same relay protocol locally over HTTPS/WSS (`npm start`) for offline testing on your own machine or LAN.

- **Games** — *Stickman Showdown* (arena shooter) and *Pixel Hoops 1-on-1* (`public/js/shared/pixelHoopsEngine.js` + `public/js/games/pixelHoopsClient.js`): original half-court streetball in a chunky voxel/pixel-art style. First to 11 (2s and 3s), loser of each point checks the ball, winner stays on and extra players wait on the bench. Offense: stick to dribble, **JUKE** for a burst, hold **SHOOT** to rise and release at the top of the jump (drive in close to dunk). Defense: **BLOCK** and **STEAL**. Bots fill in for missing players.

- **AR Engine (`public/lib/plinth/`)**: **Plinth**, a reusable web AR library modelled on how 8th Wall's engine works. It provides frame-synchronized camera rendering, IMU-seeded visual tracking that keeps the board fixed when the QR leaves view or you walk around the table, automatic metric scale from the printed QR, tap-to-place on the table for solo play, and gestures. See [`public/lib/plinth/README.md`](public/lib/plinth/README.md) and the research notes in [`docs/RESEARCH.md`](public/lib/plinth/docs/RESEARCH.md). Try the standalone demo at `/lib/plinth/examples/place.html`.

## Crashout on mobile

Open [Crashout on GitHub Pages](https://allballbearings.github.io/ttop-party/crashout.html) after the Pages workflow has deployed this branch from main. No installation or printed QR is required.

- **Play Crashout** opens a solo game directly at [the surface scanner](https://allballbearings.github.io/ttop-party/?crashout=surface). Allow the camera and tap **Enable 360° Motion** when prompted. Aim down at a well-lit surface with visible detail, about 45 cm away. Move sideways slowly, tap the green ring, then tap **Start Game**. This route only accepts horizontal planes supported by camera motion and mapped features. Scale is approximate. Reflective or plain surfaces can prevent detection. The menu offers **Switch to 3D View**.
- **AR Quick Look** opens a static, approximately 36 cm wide model of the Cross Traffic junction on iPhone. Tap the image and select AR. If Chrome downloads the USDZ, open the file in Files or try the page in Safari.
- **Shared games** use the [normal room lobby](https://allballbearings.github.io/ttop-party/). Invite friends with **Invite QR**, then choose Crashout. The printed board marker provides a common physical origin. Players can also place independently or use 3D View. Shared play needs the existing WebSocket relay. The direct scanner and static preview do not.

The first driver picks the junction. Each player chooses a car and taps **Launch** in the green band. Steer with the stick, hold **Boost**, or use **Brake**. Push the wreck with the stick after impact, then tap **Break** once the charge reaches 12%. The marked vehicle is worth $25,000. Each driver gets one turn, with a 30-second automatic launch in multiplayer. Replay a turn before passing to the next driver, or replay the final run on the results screen. The host can start another round. Keyboard controls are arrows, Space for brake and F for the main action.

The host simulates simplified vehicle collisions at 60 Hz and sends snapshots at the existing room cadence. This version uses the Unity course data and vehicle meshes, with simplified damage and scenery. The converted assets are included under `public/assets/crashout`. To regenerate, run `python3 tools/crashout_vehicles.py PATH_TO_UNITY_RESOURCES/Vehicles`, then `node tools/crashout-usdz.mjs` on macOS with USD utilities installed.

### Tests
```bash
npm test                  # game engine + Plinth unit + tracking-accuracy tests (Node)
npm run test:ar:browser   # full WebGL/worker pipeline in headless Chromium (needs Playwright)
node test/browser/crashout.mjs        # Playwright, Chromium and npm start
node test/browser/crashoutSurface.mjs # Playwright and Chromium, synthetic camera on static subpath
npm run bench:ar          # accuracy report on rendered camera trajectories
```

---

## Option A: Deploy to GitHub Pages + Cloudflare Worker (Bypasses Hotel/Corporate Wi-Fi)

### 1. Deploy the free Cloudflare Worker Relay
```bash
cd cloudflare-worker
npx wrangler login
npx wrangler deploy
```
Copy the printed `https://tabletop-ar-relay.<your-subdomain>.workers.dev` URL.

### 2. Configure the Relay URL & Push to GitHub Pages
Set `DEFAULT_RELAY_URL` in `public/js/config.js`:
```js
export const DEFAULT_RELAY_URL = 'wss://tabletop-ar-relay.<your-subdomain>.workers.dev/ws';
```
*(Or paste it directly into the **Cloud Relay URL** box in the Suite lobby!)*

Then push this repo to GitHub (`main` branch) and enable **Settings → Pages → Source: GitHub Actions**.

### 3. Play on Any Wi-Fi
1. Print `./anchor.html` and place the QR anchor flat on the table.
2. First player opens your GitHub Pages URL on their phone → automatically becomes **Host**.
3. Friends on the same Wi-Fi open the same URL (or scan **Invite QR** if on 5G/hotspot) → drop in and fight!

---

## Option B: Run Locally (`npm start`)
```bash
npm start
```
- Desktop Preview: `http://localhost:3000/`
- Print Anchor Sheet: `http://localhost:3000/anchor`
- Mobile LAN AR: `https://<your-lan-ip>:3443/`
