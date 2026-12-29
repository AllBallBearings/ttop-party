# Tabletop AR Multiplayer Game Suite

A QR-anchored mobile web AR tabletop multiplayer mini-game suite.
The landing page lets players explicitly **Host a game**, **Join a game**, or **Play solo**. The host runs the engine in their browser. An invite QR sets the multiplayer room; the separate printed anchor QR sets physical position.

## Guided lobby

1. **Players**: create a table or open an invite, enter your name, invite friends, and check the roster. Every phone should use the same Wi-Fi for local play. A cloud relay also supports cross-network invites; web browsers cannot expose the Wi-Fi name, so the host can optionally share a manual network label in the room.
2. **Game**: host chooses a playable title and configures applicable options; guests get a read-only view. The four games are Stickman Showdown, Crashout, Pixel Hoops, and Trademarked Basketball League Live Jam Dos Mil Veintisiete.
3. **Table**: each player scans the same printed tabletop anchor (AR), or chooses camera-free 3D. Choose board scale; lock physical placement before launching or finish in-game.
4. **Play**: review match settings, roster and group readiness. Host starts the match; guests wait for automatic launch.

**Session options** allows hosting a new room, playing solo, or returning home. A new table gets a random invite URL and does not transfer the old group's players. Explicit invite links and solo URLs continue to work. The shared-network lobby remains an optional legacy path grouped by public IP on the Worker, not a verified Wi-Fi match. Different networks may share a public IP, and phones on the same Wi-Fi may have different addresses. The browser never opens a room merely by visiting the home page.

The Pages workflow publishes only `public/`. Both recovery options work with the previous relay. The relay lifecycle fixes require a separate Worker update. The updated relay gives disconnected players seven seconds to reconnect, then promotes the longest-connected available guest if the host left. Updated clients also answer liveness probes every 20 seconds. Two consecutive missed replies trigger disconnect handling on the next check. A lost host engine returns the table to the lobby.

## Architecture
- **Frontend (`public/`)** — Static HTML/CSS/JS ready for **GitHub Pages** (auto-deployed via `.github/workflows/pages.yml` on push to `main`). Includes vendored Three.js, `jsQR`, and browser QR generator (`public/vendor/`).
- **Host Game Engine (`public/js/shared/`, `public/js/hostController.js`)** — Runs inside the 1st player's phone browser (`StickmanShowdownEngine`), handling drop-in, gun drops & pickup, camera-relative movement (stick "up" = away from you, wherever you stand), jump dodging, shooting, and win tracking.
- **Cloud Relay (`cloudflare-worker/`)** — Lightweight Cloudflare Worker + SQLite-backed Durable Object (`TabletopRoom`). Uses a hash of `CF-Connecting-IP` for default discovery. An explicit `?room=...` from Invite QR takes priority. The Worker and local server share the room logic in `cloudflare-worker/src/relayRoom.cjs`.
- **Local Dev/LAN Server (`server/`)** — Runs the exact same relay protocol locally over HTTPS/WSS (`npm start`) for offline testing on your own machine or LAN.

- **Games** — *Stickman Showdown* (arena shooter) and *Pixel Hoops 1-on-1* (`public/js/shared/pixelHoopsEngine.js` + `public/js/games/pixelHoopsClient.js`): original half-court streetball in a chunky voxel/pixel-art style. First to 11 (2s and 3s), loser of each point checks the ball, winner stays on and extra players wait on the bench. Offense: stick to dribble, **JUKE** for a burst, hold **SHOOT** to rise and release at the top of the jump (drive in close to dunk). Defense: **BLOCK** and **STEAL**. Bots fill in for missing players.

- **AR Engine (`public/lib/plinth/`)**: **Plinth**, a reusable web AR library modelled on how 8th Wall's engine works. It provides frame-synchronized camera rendering, IMU-seeded visual tracking that keeps the board fixed when the QR leaves view or you walk around the table, automatic metric scale from the printed QR, tap-to-place on the table for solo play, and gestures. See [`public/lib/plinth/README.md`](public/lib/plinth/README.md) and the research notes in [`docs/RESEARCH.md`](public/lib/plinth/docs/RESEARCH.md). Try the standalone demo at `/lib/plinth/examples/place.html`.

## Trademarked Basketball League Live Jam Dos Mil Veintisiete — 3D basketball (development)

A separate full-court tabletop game, letting you mix **2-on-2 or 5-on-5**, **Arcade or Simulation rules**, **Arcade or Realistic presentation**, and **normal or big heads**. Choose original fictional home and away teams and individual starters. Open positions are automatically filled by AI; up to eight connected humans can participate under the current room limit. Extra humans beyond the active slots can observe.

1. Host or join, enter a display name in **Players**, and invite friends using the invite QR.
2. The host selects **Trademarked Basketball League Live Jam Dos Mil Veintisiete** in **Game**, sets team size, rules, art style, head size, teams, lineup, match duration and score cap. Guests see the host's settings and can place their board while waiting.
3. In **Table**, each phone scans the printed tabletop anchor or chooses 3D view. Review and start in **Play**. Use the camera-relative stick to move; on offense hold/release **SHOOT** for shot timing, **JUKE** to change direction, **PASS**, **TURBO** and **SWITCH**. Near the rim shots can become dunks; turbo passes into the lane can become alley-oops. On defense use **BLOCK**, **STEAL**, turbo and switch. 5-on-5 supports substitutions at dead ball. Keyboard: WASD/arrows, Space for juke/block, F for shoot/steal, E pass, Shift turbo, Q switch, R substitute.

The production redesign deliberately separates the styles. **Arcade** now
has a separate 3D coin-op court and saturated arena artwork, a smooth-pixel
virtual framebuffer (supersampled cells, soft cell joins) and palette, pixel-font individual turbo
meters, fire trails, strong impact flashes and conditional glass bursts.
The AR camera background remains full resolution. **Realistic** uses PBR
surface shading, a consistent home-court identity and courtside equipment,
normal broadcast HUD, and restrained rim/net movement. Both use genuine
recorded basketball motion retargeted to the clothed 53-bone CC0-derived
anatomical athlete. All 24 fictional players have their own height, build, face,
hair, facial hair, tattoos and gear, defined in
`public/js/shared/basketballLooks.js`; none is based on a real athlete.
Realistic players are true to the court's scale, Arcade players are oversized.
Dunks solve jump height from each player's reach. Weak devices start with
smaller textures, and `basketballQuality.js` steps detail down if frames run
slow. Dribbles change hands on jukes, spins and under pressure
(`basketballHandle.js`); layups, fadeaways, follow-through, momentum and
celebrations layer over the recorded clips (`basketballMoves.js`); faces react
through `basketballExpression.js`. Brows, facial hair, lips and creases are drawn
hair by hair in `faceSheet()`, eyelids are real geometry, and the eyes track play. The crowd (`basketballCrowd.js`) is animated
on the GPU, follows the ball and responds to each team's plays; camera flashes
are skipped when the device asks for reduced motion. Moves, celebrations and
crowd moods can be viewed with `?act=juke`, `?cel=flex,clap` and
`/test/browser/crowdStudio.html?home=1`. Preview every player at `/test/browser/athleteStudio.html` when serving the
repository root (`?team=waves&view=face&mode=arcade`). The
engine implements timed gather/release, dribble and foot/hand contact
approximation independently of presentation. Audio uses real CC0 court
recordings, separate crowd beds and mixes, original PA speech and event
transients (no music or gameplay audio from third-party titles).
Court geometry lives in `public/js/shared/basketballCourtSpec.js` (94 × 50 ft
layout at one scale) and is read by the engine, both floors and the goals.
Logos face the main TV sideline. `basketballFloor.js` paints the hardwood and
adds a planar reflection that switches itself off on slow devices. Touch
controls use a gamepad layout: stick left, a four-button diamond right, turbo
on the right shoulder.
The **TV CAM** / **TABLE** button toggles a ball-tracking camera in camera-free
3D View only; AR still tracks the physical tabletop.

[Matched-play production review](docs/basketball-production-review/README.md),
[asset provenance](public/assets/tabletop-basketball/README.md),
[motion provenance](public/assets/tabletop-basketball/MOTION_PROVENANCE.md),
[audio provenance](public/assets/tabletop-basketball/audio/README.md), and the
[living development plan](docs/TABLETOP_BASKETBALL_PLAN.md) document concrete
changes, source assets and remaining art/animation/device tuning. This is
not a claim of parity with contemporary AAA sports games or a physical
AR validation.

### New browser smoke tests

Run these with Playwright and Chromium installed, optionally setting `CHROMIUM_PATH` to an available executable. The scripts start isolated local servers.

```bash
node test/browser/sessionLobby.mjs     # two browser contexts, invite, options, input, rematch
node test/browser/basketballAnchor.mjs # synthetic QR placement, shared board retained\nnode test/browser/basketballAthlete.mjs # realistic and arcade modes, asset failure fallback
node test/browser/basketballArt.mjs     # TV/tabletop cameras, portrait and landscape
node test/browser/basketballMotion.mjs  # recorded rig/morph/IK and fallback
node test/browser/basketballSound.mjs   # sampled audio playback + both mixes
node test/browser/basketballProductionReview.mjs # fixed-step matched engine drive/dunk
node test/browser/gameLaunches.mjs     # existing + new game launch regression
node test/browser/hostRecovery.mjs    # session recovery and synthetic camera
```

## Crashout on mobile

Open [Crashout on GitHub Pages](https://allballbearings.github.io/ttop-party/crashout.html) after the Pages workflow has deployed this branch from main. No installation or printed QR is required.

- **Play Crashout** opens a solo game directly at [the surface scanner](https://allballbearings.github.io/ttop-party/?crashout=surface). Allow the camera and tap **Enable 360° Motion** when prompted. Aim down at a well-lit surface with visible detail, about 45 cm away. Move sideways slowly, tap the green ring, then tap **Start Game**. This route only accepts horizontal planes supported by camera motion and mapped features. Scale is approximate. Reflective or plain surfaces can prevent detection. The menu offers **Switch to 3D View**.
- **AR Quick Look** opens a static Cross Traffic model on iPhone. Its city spans 75 cm at 1× and the launch road extends farther right. Pinch to fit the preview. Tap the image and select AR. If Chrome downloads the USDZ, open the file in Files or try the page in Safari.
- **Shared games** use the [normal room lobby](https://allballbearings.github.io/ttop-party/). Invite friends with **Invite QR**, then choose Crashout. The printed board marker provides a common physical origin. Players can also place independently or use 3D View. Shared play needs the existing WebSocket relay. The direct scanner and static preview do not.

**Fit the city to the table.** At 1× the 52 m city square spans 75 cm in AR. The crossroads sits on the center of the marker or placement tap. With the QR upright, the start is about 1.7–1.86 m to its right and can extend beyond the table. The host can adjust **City size** during placement or **AR Board Scale** in Setup. Guests follow the host's scale. The 3D chase camera keeps its usual framing.

The size label assumes the QR's black square measures 9.67 cm across (11 cm including its white margin). On an iPad, resize the code to that width or set the scale to about 9.67 divided by the measured black width in cm. A 16 cm code needs about 0.6×. Keep the display size fixed for everyone.

The first driver picks the junction. Each player chooses a car and taps **Launch** in the green band. Steer with the stick, hold **Boost**, or use **Brake**. Push the wreck with the stick after impact, then tap **Break** once the charge reaches 12%. The marked vehicle is worth $25,000. Each driver gets one turn, with a 30-second automatic launch in multiplayer. Replay a turn before passing to the next driver, or replay the final run on the results screen. The host can start another round. Keyboard controls are arrows, Space for brake and F for the main action.

**Replay** follows the host and the driver of the recorded run. Either can drag the timeline to pause on a frame, use the arrow keys or Home/End, jump one second, restart, or play at 0.25×, 0.5×, 1× or 2×. Spectators see the shared time and status. The last frame stays up until you choose **Play again** or **Results**. The recording stores dents, damaged lots and short-lived collision effects at 30 Hz. Seeking restores the scene without changing the final scores. Wrecks bounce off building footprints and can damage them without earning extra points.

The host simulates simplified vehicle collisions at 60 Hz and sends snapshots at the existing room cadence. This version uses the Unity course data and vehicle meshes, with simplified damage and scenery. The converted assets are included under `public/assets/crashout`. To regenerate, run `python3 tools/crashout_vehicles.py PATH_TO_UNITY_RESOURCES/Vehicles`, then `node tools/crashout-usdz.mjs` on macOS with USD utilities installed.

### Tests
```bash
npm test                  # game engine + Plinth unit + tracking-accuracy tests (Node)
npm run test:ar:browser   # full WebGL/worker pipeline in headless Chromium (needs Playwright)
node test/browser/crashout.mjs        # Playwright, Chromium and npm start
node test/browser/crashoutSurface.mjs # Playwright and Chromium, synthetic camera on static subpath
node test/browser/crashoutSurface.mjs --qr  # add --portrait for a closer QR view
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
2. Open the GitHub Pages URL. If another table appears, tap **Host a New Table**.
3. Have friends scan **Invite QR** to join your table.

---

## Option B: Run Locally (`npm start`)
```bash
npm start
```
- Desktop Preview: `http://localhost:3000/`
- Print Anchor Sheet: `http://localhost:3000/anchor`
- Mobile LAN AR: `https://<your-lan-ip>:3443/`
