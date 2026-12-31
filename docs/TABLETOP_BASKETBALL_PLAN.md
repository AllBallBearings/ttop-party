# TTOP Party — Tabletop 3D Basketball & Lobby Modernization
Status: shipped playable game and subsequent visual/audio checkpoints; guided lobby PR #26 awaiting owner review · title **Trademarked Basketball League Live Jam Dos Mil Veintisiete** · updated 2026-12-30

## Current handoff — read this first

The historical milestone log below records earlier branches, decisions, tests and review states. This summary supersedes those dated instructions wherever they conflict. Start from current `main` or the specific open review branch, not the old basketball feature branches.

- [x] [PR #21](https://github.com/AllBallBearings/ttop-party/pull/21) merged: first playable independent 3D basketball, 2v2/5v5, independent rules and presentation, four fictional teams and session-first setup.
- [x] [PR #22](https://github.com/AllBallBearings/ttop-party/pull/22) merged: detailed clothed athletes, court art and preview TV camera.
- [x] [PR #23](https://github.com/AllBallBearings/ttop-party/pull/23) merged: distinct pixel-styled 3D Arcade and Realistic presentation, recorded motion, court effects and audio; final arena-scale crowd revision deployed, accepted court Foley preserved.
- [x] [PR #24](https://github.com/AllBallBearings/ttop-party/pull/24) merged: regulation court spec, 24 differentiated fictional players, clothing and facial detail, new basketball moves/crowd reactions, controller layout and adaptive rendering. Separate from #23's audio overhaul.
- [x] [PR #25](https://github.com/AllBallBearings/ttop-party/pull/25) merged: independent host-selected Crashout Classic Voxel/Realistic presentation; see [Crashout plan](CRASHOUT_REALISTIC_PLAN.md). Main at lobby review base `998cee71`.
- [ ] [PR #26](https://github.com/AllBallBearings/ttop-party/pull/26), branch `feature/guided-party-lobby`: owner review and merge/deploy pending as of 2026-12-30. **[Guided lobby plan](GUIDED_LOBBY_PLAN.md)** is authoritative for the new Players → Game → Table → Play flow, host/join/solo entry, Wi-Fi limitations, all game-specific options, placement, recovery and removal of Panda and unimplemented placeholders. The branch has four games; production still uses prior main until merge. The branch passed 109 automated tests (6 relay, 79 game/catalog, 24 AR), guided two-browser testing, all four launch-only smoke checks and synthetic QR placement. See the guided plan for exact limitations.
- [ ] Physical iPhone/Android sustained frame time, thermal/visibility and speaker/headphone review; real two-phone alignment across the same printed anchor and Wi-Fi. Software rendering and synthetic QR checks do not establish these.
- [ ] Final art, motion, gameplay and audio acceptance: the modern realism target is not yet AAA parity. Arcade may intentionally look pixelated while remaining fully 3D. Jared approved improved general sound and graphics before the final arena-scale revision; final subjective review remains pending.

Next action: Jared reviews PR #26's actual screenshots and flow; no production change without merge. Subsequent agents should use the current plans, inspect branch status and choose a new review branch for focused changes. Keep implementation evidence separate from physical-device and subjective acceptance.

## Purpose and decisions
Create a NEW game alongside Pixel Hoops 1-on-1, not a reskin or replacement. Recreate the couch-competitive delight of 1990s basketball games: short, exciting possessions, instant readable controls, arcade dunks, turbo, rivalries, spectacular finishes and an optional more faithful full-court simulation. The court and players are fully 3D on a shared physical tabletop/coffee table. Nostalgia and satisfying competition come first; parody is a layer of personality, not a gag-only game.

- Team size: 2-on-2 default, 5-on-5 option; team size independent of rules or presentation.
- Gameplay: Arcade (fast, forgiving, spectacular, heat streaks, turbo, trick moves) / Simulation (more grounded movement, stamina, defense, shooting, rules, spacing and substitutions).
- Presentation: Arcade (polished stylized 3D, cel/graphic shadows, rich colors, expressive animations, dramatic effects) / Realistic (believable proportions, textured uniforms and skin, physically based materials, hardwood, realistic animation and lighting). Both should be visually impressive and fully 3D; Arcade may intentionally use a retro pixel display, while Realistic targets native-resolution sports-broadcast art. Avoid primitive block art or simple scale-stretch effects. Big-head toggle independent of presentation; default off in realistic, selectable explicitly.
- Fictional teams loosely evoking 1990s basketball cities and eras, e.g. Chicago Toros as a working example. The player roster should evoke favorite player archetypes with playful, original names and visibly transformative cartoon exaggeration; avoid close recreation of actual likenesses, signature identities, official logos/jerseys, audio, artwork or endorsement claims. Parody names and likeness choices are a creative review item before public commercialization, not legal clearance. Use original or appropriately licensed assets only; no extracted commercial game assets, tracks or sound bites.
- Revamp the entire default landing/lobby page and interaction sequence, not just the game wheel. Session-first is deliberate: players join by name, host sets up game and bots/rules before launch, guests align their own AR view via printed tabletop anchor. Keep Invite QR (room membership) distinct from physical anchor QR (shared table placement).
- Keep the remaining games and routes functional: Pixel Hoops, Crashout and Stickman alongside the new basketball game. Panda and unimplemented placeholders are deliberately removed on the guided lobby review branch per Jared's Dec. 29 direction; do not restore them. Do not modify unrelated gameplay as part of basketball work. Maintain static GitHub Pages and local/relay architecture.

## User flow (suite)
The following records the original session-first design. The current review flow, including deliberate legacy-network discovery rather than automatic join, is specified in [GUIDED_LOBBY_PLAN.md](GUIDED_LOBBY_PLAN.md).
1. Landing shows a clean **Join or host a table** screen, remembered editable player name, Host a New Table / Join via invite or existing session / Play Solo. No camera prompt before needed. Invite link goes directly to join with name; do not force a guest through host setup.
2. Shared lobby has visible host, connected player roster, ready/placement states and invite link/QR. Keep host's game-setting authority. Host can choose game while guests arrive; guests see chosen game/rule summary, not a misleading editable game selector. Current public-IP default discovery and explicit room invite must remain compatible; obvious recovery if wrong table/host absent.
3. Game selection: responsive game cards with a compelling original cover/preview, clear name, play style and quick description; full selected-game setup below or next in a clear step. No horizontal wheel dependency; respect portrait/landscape, safe areas, keyboard and touch accessibility. Host game-specific setup: bot count and difficulty where supported; new basketball additionally team size, rules, presentation, big heads, match duration/score, roster/team selection, controller slots.
4. Place and ready: separate table anchor scan / manual solo surface placement / 3D preview; show joined, scanning, aligned, preview and ready states. Preserve camera/board pose and scale when changing lobby screens, returning from a match or switching games; include re-scan/re-center controls. Guests can join and scan before match starts; do not auto-launch on scanning. Host sees who is ready and can start once valid team assignment and placement exist, with explicit preview/spectator path for non-AR guests.
5. Play, results, rematch / change game / return to lobby, without forcing players to retype names or rejoin unnecessarily. Handle disconnects, host change and solo recovery.
6. Keep existing direct routes (`?solo=1`, `?room=...`, `?crashout=surface`, `crashout.html`, anchor sheet) working. Test with old relay before changing any protocol; version new optional fields and do not silently deploy a Worker change.

## Basketball experience
- Default 2v2 full-court with two hoops, quick arcade match (proposed target 3 minutes or score limit; tune in playtests). Select fictional team and two players; more than two humans on team or no active slot = spectator or substitute. 5v5 uses same movement, roles and possession model; current suite supports up to eight human participants, so bots fill remaining ten-player court spots. Keep lobby bot count separate from on-court AI auto-fill; never silently create more playable human seats than room permits.
- Match configuration locked at tip-off; local preferences only for sound/graphics where compatible, shared settings host authoritative. Quick presets Classic Arcade (2v2/Arcade/Arcade visuals), Classic Simulation (5v5/Simulation/Realistic visuals), Custom.
- Controls: screen/camera-relative virtual stick and contextual labeled buttons. Touch and keyboard parity; gamepad support desirable after core. On offense: shoot (hold/release timing, jump shot/layup/dunk by context), pass (direction/target, assist and lead options), turbo (hold / stamina), skill (crossover, spin, step-back, alley-oop as context). Defense: switch player, steal, contest/block, turbo; use AI to cover off-ball roles. Tap controls stay usable one-handed where practical and no hidden gestures required. Control one active player per human; bots own unassigned players, switch only among available players (never hijack another human). Feedback through clear badges, pass/shot timing, stamina gauge.
- Ball state: dribble/controlled, pass, shot, rebound, loose, inbound, dead. Simulate fixed-step with clear ownership, no duplicated ball, continuous hoop scoring detection, 2/3 scoring, clock/period, turnover, possession arrow or inbound, shot clock, restart and tie/overtime. Arcade forgiving contact/short boost/cinematic dunks/heat and optional exaggerated effects; Simulation more accurate shot arc, timing and player movement, contact, foul/violation and fatigue rules, substitutions; no physics mode tied to shader/heads choice.
- AI: lane spacing, ballhandler decisions, cuts, pass/shot selection, help defense, closeouts, screens, rebounding, boundary recovery, difficulty profiles, 2v2 to 5v5 scaling and fair seeded repeatable behavior.
- Roster: starter lineup at least four distinctive original teams, at least five unique playable characters per team plus useful substitutes as roster grows; distinct original jerseys/logos/court graphics. Ratings as data (speed, handling, shooting, finish, defense, rebound, stamina, strength); strengths and weaknesses, signature comedic animations when appropriate, original character rigs, shared state and animation system so no double development for visual modes. Roster extensible to fictionalized league. Do not promise all historic teams at initial prototype.
- AR: scaled full court fits typical coffee table, boardRoot transform applies to camera view only, players/ball live in court coordinates. Board center/anchors consistent for both sides. Placement scale adjustable, maintain camera-relative stick and view from any side, readable team colors/selected-player marker, scoreboard integrated in HUD, shot clock visible. Optional close-up/replay motion should not displace anchor or nauseate players. 3D preview is feature parity for controls and testing.
- Visual quality: smooth rigged or procedurally animated humanoids with readable joints, hands/feet, expressive heads/afros/hair etc., not voxel or floating geometric body pieces. Have a consistent silhouette and accurate ball-to-hand contact, planted feet, dribble at floor, shot release, dunk rim/hang, reactive body poses. Shared mesh assets and animation clips with realistic PBR or arcade shader/outline variants. Original net/rim, court line art, painted keys, materials and ambient occlusion/contact shadows. Arcade adds trails, celebratory particles, color emphasis; simulation restrained. Distinct original sound effects/mix for bounce, sneakers, rim/net, crowd, turbo and buzzer; mute and volume controls, avoid using copyrighted commercial game audio/music.
- Performance: mobile-first, aim stable 60 fps on representative recent phones (measure, not promise); graceful 30 fps fallback for lower-tier devices with dynamic shadows/effects, instancing/shared geometries/textures, skeletal LOD, capped draw calls, bounded snapshot sizes, no huge texture downloads. Test real iOS Safari and Android, as AR placement differs from desktop.

## Existing codebase and integration
Confirmed on main in initial repository inspection:
- `public/js/shared/gameCatalog.js`: playable/coming-soon entries, max eight room players.
- `public/js/games/registry.js`: createClientGame(gameId, boardRoot, config, selfPlayerId, context).
- `public/js/hostController.js`: owns host engine, roster, lifecycle, tick, getStaticConfig/getState and relay snapshots. `game_started` carries static config; `game_state` carries authoritative state; inputs handled by host.
- `public/js/app.js`, `public/index.html`, `public/js/gameRoller.js`, `public/css/styles.css`: lobby/selection, setup, controls, recovery, AR placement. Audit existing lifecycle before replacing UI.
- `public/js/controls.js`: camera-relative stick, jump & shoot. Add only game-specific actions/optional input fields; preserve existing control behavior.
- `public/js/shared/pixelHoopsEngine.js`, `public/js/games/pixelHoopsClient.js`: useful architecture and tests, NOT the new game renderer/engine. Avoid modifying their game rules.
- `public/js/arTracker.js`, `public/lib/plinth/`: existing marker and tracking pipeline, shared boardRoot.
- `cloudflare-worker/src/relayRoom.cjs` and `server/`: relay protocol and local HTTPS/WSS. New fields must be validated/compatible; don't change relay unless tests show need.
- `test/games/*.test.mjs`, `test/relay/*.test.mjs`, `test/plinth/`, `test/browser/`; `npm test` existing regression entry point. Pages publishes only `public/`.
Proposed new modules: `public/js/shared/tabletopBasketballEngine.js`, `tabletopBasketballRoster.js`, `tabletopBasketballRules.js`, `public/js/games/tabletopBasketballClient.js`, `public/assets/tabletop-basketball/`, `test/games/tabletopBasketball.test.mjs`, companion browser tests. Use a distinct game ID `tabletop-basketball` (display name can change). Keep pure deterministic engine independent of Three.js and DOM; normalized rule/config settings and common snapshot schema; host assigns human seats and AI roles, server relays without game-specific simulation. Add optional lobby config only to this game unless a common abstraction is needed.

## Milestones — check off only when verified and committed
- [x] M0: Capture user decisions, inspect repo integration points, create dedicated branch and commit this plan.
- [x] M1: Establish baseline from main, run current tests, document failing baseline if any, record branch/base SHA. No unrelated changes.
- [x] M2: Add pure engine with deterministic 2v2/5v5 roster construction, movement, ball ownership, pass/shoot/rebound, inbound, scoring and clock. Unit tests for both sizes, match lifecycle, validation and seeded bot finishes. Commit.
- [x] M3: Add playable 2v2 3D vertical slice with distinct catalog entry, shared controls, host/guest lifecycle, solo bots, full court and HUD, actual AR/3D preview. Add browser smoke test and regression tests; commit.
- [x] M4: Add team selection/config, five-on-five lineups and intelligent off-ball AI, scoring and substitutions, shared settings; test all team-size combinations and mixed humans/bots. Commit.
- [x] M5: Add distinct rulesets, turbo, skill moves, timed shots, defense, heat/rules/stamina, transition and possession pacing. Test arcade and sim independently; commit.
- [ ] M6: Upgrade original character rigs, believable basketball motion, visual style switch and separate big heads; original assets and polished court/lighting/animations. Add original sound effects/mix; test no visual option changes game state. Commit.
- [x] M7: Rebuild entire suite lobby and session flow (landing, player name, QR invite/join, host setup, bots, game cards and per-game options, placement ready, launch, recovery). Physical anchor QR distinct from invite QR. Preserve recovery and every existing game route, host permissions and ready states. User test on small portrait mobile and desktop; commit.
- [x] M8: Multiplayer QA through existing local relay: two independent browser sessions (host+guest), join by invite, setup/config sync, AR placement simulation and 3D preview, input/authority, team switches, disconnect/rejoin, rematch and cleanup; run full suite. Real-device QR test with two phones is separate pending user hardware validation unless available. Commit.
- [ ] M9: Performance and polish: measure desktop/mobile frame time/snapshot size, tune both modes, audit all assets, playtest with friends and adjust feel. Record actual measurements and limitations. Commit.
- [ ] M10: Submit tested feature PR for review. Verify Pages only after merge; do not claim real-device tests from deployment alone. Keep plan and test commands current for handoff.

## Acceptance criteria
- A brand-new visitor can join/host with name, see invite vs anchor distinction, enter a ready session and play without a routing dead end. Host sets game/bots/options before launch; guests cannot change host settings.
- Game visibly appears in catalog independently of Pixel Hoops. Game reaches a legitimate score or clock ending, rematch works, human controls respond consistently from different AR views. Two and five player slots per side, unfilled seats bots, no duplicated controllers/ball/score.
- Mix 2v2 and 5v5 with either ruleset, either presentation, either head scale. Visual changes do not affect rules, court coordinates, hitboxes, shot outcomes or host snapshots. Both presentations high-end fully 3D, with optional intentional coin-op pixel styling for Arcade; no primitive block art.
- Confirm proper possession, boundary, shooting/pass/rebound, steals/blocks/turbo, decisive winner and no deadlock across seeded bot matches and human inputs; test fair scores and plans for accidental disconnect/rejoin. Test stable AR (independent anchoring to same QR) and fallback preview.
- Existing tests remain green; test every old game launch and lobby routes. No changes to existing game rules or assets as collateral.
- New work on branch, reviewable small commits with milestone checks, no direct main merge. No external paid services or third-party asset licensing without approval.

## Handoff procedure and log
Dated entries below describe historical checkpoints; their branch, deployment, title and catalog states are not current instructions. Use the current handoff above.
For every milestone: read this file, inspect `git status` and `git log -5 --oneline`, run targeted tests then relevant regression tests; mark only completed checkboxes in the **same commit** (or immediately following documentation commit), add a dated log line with commit SHA/PR, tests/result, remaining limitations, and next exact file/action. If an agent must stop mid-milestone, leave the box unchecked and note uncommitted work/known failures. Never treat a placeholder, mock or simulation as tested gameplay or physical headset/phone validation. Prefer reversible changes, no unrelated reformatting. Collaborator handoff must be sufficient without conversation history.

- 2026-12-26 / M0 — User decisions captured and relevant files inspected. Created feature branch. Plan only; no implementation, tests or deployment claimed. **Next:** M1 baseline and M2 authoritative engine vertical slice. Open questions: final display title, roster names/graphic review, default match durations and exact camera framing can be chosen provisionally and tuned; no input needed to start.

- 2026-12-26 / M1 — Base `7d52de48343c09c119a48d66b79f7441e4e896c0`; baseline `npm test` passed 6 relay / 37 games / 24 AR tests. Cloud environment required a writable npm cache (`npm ci --cache /tmp/ttop-npm-cache`).
- 2026-12-26 / M2 — Initial pure engine and fictional roster on feature branch (`d40f9b72`, `5410092`, `10c9ebc`); deterministic 2v2/5v5 × rules bot matches, ownership/controls, independent presentation, roster and host authority checks pass. Full court 3D renderer and integration exist; higher-fidelity simulation and asset work remain.
- 2026-12-26 / M7 partial — `d73802d76eaf68f4f52af7e1a48d129223228cae`: session-first responsive lobby, accessible game cards, name/invite flow, host-only settings incl. basketball team/rule/style/heads, placement statuses and delayed camera start. Real Chromium two-context 3D test `test/browser/sessionLobby.mjs` passed; `test/browser/hostRecovery.mjs` passed synthetic QR, independent table invite, solo and guest host promotion. Actual two-phone anchor tracking remains unverified. More regression testing pending.

- 2026-12-26 / M3–M5 — Browser-playable Trademarked Basketball League Live Jam Dos Mil Veintisiete v1: 2v2 and 5v5 with independent arcade/simulation, realistic/arcade presentation and head sizing; selectable unique fictional starting players, on-court AI auto-fill, turbo, pass/steal, shot release, dunks, alley-oop, heat, rebound, visible made basket, inbound, boundaries, basic fouls, substitutions and overtime. Commits `b57d2a8`, `039ae7d`, `1faa23a`, `ea85fe9`, `6ab7ee5`, `480e0c6`, `ce811378`. This is a playable mechanics foundation; full five-on-five tactics/rules and nuanced basketball animation still require tuning under M9.
- 2026-12-26 / M7–M8 — `c38817c`, `e993e1d`, `ce811378` complete session/game setup and integration checkpoint. Chromium tests: `test/browser/gameLaunches.mjs` (all five games), `test/browser/basketballAnchor.mjs` (synthetic QR anchor remains pinned when Trademarked Basketball League Live Jam Dos Mil Veintisiete launches), `test/browser/hostRecovery.mjs` (join/host/solo/camera and promotion), `test/browser/sessionLobby.mjs` (two browser contexts: display names, invite QR, readiness, read-only guest config, independent options, chosen starter, remote movement, guest reconnect, rematch). Software-rendered browser tests use `CHROMIUM_PATH` if installed system browser absent. Physical phones not tested. Latest full suite at `c38817c`: 6 relay / 51 games / 24 AR passed. Latest lineup-specific test passed 15/15; rerun full suite after visual asset work.
- 2026-12-26 / M6 & M9 in progress — Procedural player models, venue variants, materials, jersey number/face details, animated limbs, court markings, original effects and geometry batching are committed (`a3e0dac`, `75ace03`, `3f3d0b6`). All four 2v2/5v5 × presentations rendered in Chromium without page errors. Measured desktop draw calls about 130 (2v2) / 280 (5v5), not a phone FPS benchmark. Current assets still read as stylized miniature figures; realistic basketball-player fidelity, natural motion, richer arena detail and on-device performance remain unchecked. Exploring official CC0 rigged model assets with source/license documentation before any higher-fidelity replacement. No copying commercial player likenesses or assets.
- Draft PR [#21](https://github.com/AllBallBearings/ttop-party/pull/21) tracks the branch. Keep it draft until a reviewable milestone; do not merge or change GitHub Pages deployment from this branch without the owner's direction. Next exact steps: improve realistic assets and test both presentations; run full suite, update log with any new measured results; ask Jared to test actual devices and provide gameplay/art direction feedback.

### M6 visual/audio subtasks
- [x] Original arcade player shapes and distinct cel-shaded/realistic options; normal-head and big-head modes.
- [x] Integrate fully clothed CC0-derived realistic athlete mesh, 53-bone skin and runtime joint animation; original fictional jersey colors/numbers; fallback if loading fails. `52a575e`. See [asset provenance and reproducible Blender export](../public/assets/tabletop-basketball/README.md). The GLB is 555,700 bytes, only clothed derivative distributed. The official MPFB2 source is pinned and CC0 asset license included.
- [x] Four original venue identities, distinctive hardwood/street surfaces and original center marks; spectator seats, instanced crowds, scorer's table, court markings and score/clock HUD. `e28fe4f`, `52a575e`, `198db3ff`.
- [x] Original non-music layered basketball audio: dribble, contact, rim/net, sneakers, skill, arena swell, buzzer; local effects volume, stereo compressed bus, test of duplicate suppression and disposal. `9d9fe8b`, `d45fc35`, `52a575e`.
- [ ] Improve realism of individual faces, hair and athletic clothing topology (proper jersey neck/armholes, hems, folds and distinct shoes); expand teams and parody review. Use `tools/build-basketball-athlete.py` and `public/js/games/basketballAthleteRig.js` rather than recreating source. Retain CC0 provenance and no actual athlete likenesses.
- [ ] Author/refine motion clips and IK for planted feet, hand/ball dribble, pass catch, jump-shot release, smooth dunk/rim contact and body reactions. Tune realistic pace, spacing, free throws/ref calls and richer arcade trick/heat effects. Distinguish art quality and rules from the first playable foundation.

### Review checkpoint verification
- 2026-12-26 — `52a575ef143ea06434a819d2867a95290b8e34f1` integrated rig/venues/audio, `198db3ff240fd76756105c9b646c51c165563b8f` added squad scoreboard, crowds and host-authoritative shared board scale. All original games remain catalog options. `npm test` at asset integration passed 6 relay, 54 game, 24 AR tests (84 total). Real Chromium tests passed: four athlete presentation/size/fallback cases; session lobby with host selected starting player, readiness, host authority, 5v5 launch, remote input, guest reconnect, rematch and shared scale; synthetic marker launch and five game launches. The rendered 2v2 arcade/realistic draw counts were about 135/91 and 5v5 realistic about 173 (~223K triangles including crowds) in software Chromium, not a device FPS measurement. Normal-head skinned figures display in both realistic team sizes; intentionally blocked GLB falls back to procedural figures without page errors. `test/browser/basketballAthlete.mjs` records these checks. PR #21 is the review checkpoint, no merge or production deploy performed.
- **Next human-dependent step:** review/playtest the branch on physical phones, ideally two friends at one actual table: join/name, Invite QR then printed anchor, 2v2 arcade, 5v5 realistic, switch controlled players and ball handlers, test turbo/pass/shot/defense, check board scale alignment and FPS/thermal/visibility. Iterate on feel and assets from that feedback. No real-phone results claimed. Use local `npm start` from branch for a private test, or merge intentionally only after review to deploy through existing Pages. The build is playable, not a finished NBA-quality game. Keep M6, M9 and final M10 unchecked until the remaining acceptance criteria are verified.

- 2026-12-26 — User selected the full title **Trademarked Basketball League Live Jam Dos Mil Veintisiete**. Updated the catalog, lobby presentation, documentation and browser test selectors; stable `tabletop-basketball` game ID unchanged.

## Visual overhaul follow-up — 2026-12-26

Jared tested the deployed first playable and rejected the toy / Roblox-like art.
The quality target is now explicit: realistic modern 3D sports-broadcast style
(reference supplied by Jared, NBA 2K27 screenshot) and a non-pixelated 3D
interpretation of classic NBA Jam, including substantial body silhouettes,
organic motion, bright arcade energy and original fictional jersey/arena
identities. Classic visual references reviewed: [1993 arcade footage/stills](https://bitvint.com/pages/nba-jam),
[modern arcade revival screenshots](https://www.jeuxvideo.com/news/2010/00046377-nba-jam-sortira-sur-disque-sur-ps3-et-xbox-360.htm).
References guide quality and composition only; no source logos, screenshots,
player scans or copyrighted audio are incorporated.

- [x] Both realistic and arcade modes use the rebuilt continuous clothed skinned
  athlete (53 bones, nine primitives; 20,124 triangles per model), including
  tailored kit trim and name/number atlas, contrasting away jerseys, original
  sneaker loft, distinct team appearance variations, skin/fabric shading and
  five-band arcade ramp. Player workstream checkpoint `f50e1348`.
- [x] Retain normal and optional big-head proportions; improve ready/crouch,
  running, dribble, pass, charge, shot and dunk pose envelopes. Four-pass body
  separation and stanchion clearance are deterministic and independent of art.
- [x] Rebuild arena art: narrow staggered maple grain, tournament court markings
  and original geometric team identities, selective specular reflections,
  padded stanchions, glass backboards, net strands, shot-clock faces, seating
  and an original spectator atlas combined with 3D silhouettes. Basketball-only
  lighting preset and real geometry/materials; no borrowed render assets.
- [x] 3D-only TV/tabletop camera toggle, optional upper arena bowl, following
  ball with closer landscape framing; physical QR anchor camera unaffected.
  Arcade score bug, warmer court, toon characters, ball heat/trail and dunk
  flare; realistic mode uses restrained PBR and broadcast panel.
- [ ] Individual production-quality faces/body/hairstyles, varied tailored
  jersey/shorts and shoe models, motion-captured or authored moves, hand/ball
  IK, contact and richer pose transitions. **Current art remains materially
  below NBA 2K production fidelity** even though the web scene is less toy-like.
- [ ] On-device iPhone performance, thermal load and two-person physical AR
  validation; compare visual feedback against the supplied reference. The
  higher-detail broadcast grandstand is hidden in AR/tabletop mode.
- [ ] Player approval of both visual directions and further quality iteration.

Validation for this checkpoint: test unit and browser entry points, including
`test/browser/basketballArt.mjs` for both styles, both player counts, 390 px
portrait and 1280 px landscape viewports, optional TV camera and return to
tabletop; `test/browser/basketballAthlete.mjs` for rig loading and both
mode fallbacks; `test/browser/basketballAnchor.mjs` and
`test/browser/sessionLobby.mjs` for AR/room regression. Browser tests run on
desktop software Chromium and do not establish physical-phone frame rate.
See `public/assets/tabletop-basketball/README.md` for source/provenance.

### Second visual checkpoint evidence

- PR [#22](https://github.com/AllBallBearings/ttop-party/pull/22), initial
  combined commit `46bb715` (based on merged first playable `d4a46f3`).
  [Actual browser screenshots](basketball-review/README.md), not concepts:
  [realistic 5v5](basketball-review/realistic-5v5.jpg) and
  [arcade 2v2 with big heads](basketball-review/arcade-2v2.jpg).
- `npm test`: 6 relay, 55 game, 24 AR = **85 passing**; after the final
  cosmetic refinements the 55-game suite also passed. All five existing/new
  games launch, two-context session lobby (including remote input, host control,
  shared scale and rematch) passes, and synthetic printed QR remains anchored
  during the basketball launch.
- `basketballArt.mjs`: realistic 5v5 landscape, arcade 2v2 landscape, realistic
  2v2 390px portrait; TV camera switches and returns to the original tabletop
  view in all three. Representative renderer snapshot counts: 5v5 realistic
  tabletop 164 calls / 368,092 triangles; TV camera 179 / 528,234.
  Arcade 2v2 tabletop 110 / 241,340; TV camera 124 / 401,480.
  Realistic 2v2 portrait tabletop 100 / 241,320; TV camera 100 / 397,826.
  These are software-Chromium counts, not FPS or mobile benchmark claims.
- The final review images are of a live match frame; the room clocks tick
  during capture. No user-supplied commercial screenshot was copied or
  distributed. Asset sources documented and no new paid dependencies.
- Next: Jared judges art on deployed branch, then dedicated high-quality
  character mesh/motion and actual mobile performance work. The full AAA
  visual goal and physical-device milestones remain unchecked.

## Production-quality redesign — 2026-12-26, after second live review

Jared rejected the look and movement of both styles as too similar / amateur,
and explicitly relaxed the no-pixelation preference for Arcade: it should
feel like an original **3D interpretation of 1993 coin-op basketball**, not a
cel-shaded toggle on a simulation. Realistic should aim for NBA Live / NBA 2K
sports broadcast quality. Audio and special effects need a separate production
pass. This is an art/animation/audio target, not a claim of AAA parity; an AAA
studio-quality player roster and animation library require substantially more
bespoke authored assets, contact animation and mobile profiling.

Reference research: The Strong's
[original 1993 screen capture](https://artsandculture.google.com/asset/nba-jam-screen-capture-midway/cAGClZmcUuq7YQ?hl=en),
[International Arcade Museum game record](https://www.arcade-museum.com/Videogame/nba-jam)
and [1993 longplay](https://www.youtube.com/watch?v=dAUUCY1gX84) (page and
description accessible; muted cloud playback stalled, so we used stills and
museum description rather than claim to have watched a complete video).
The actual reference has bright hardwood, blue/colored keys, high-contrast
digitized human silhouettes, side-court framing, low-pixel display, player
name/turbo bars, spectacular leaps and loud event-responsive announcements.
Jared's supplied realistic screenshot remains private; no commercial
reference asset is incorporated.

### Workstreams
- [x] Truly independent arcade arena geometry, saturated original court map,
  backboard/arena color, coin-op stat/score HUD and the OFL pixel font.
  Low-resolution nearest-sampled virtual rendering and palette quantization
  in preview **and** AR; the camera background stays full resolution.
- [x] Realistic court/home identity, PBR maple clearcoat and roughness, curved
  corner stands, original scorer desks/courtside equipment and dark distant
  concourse crowd from documented public-domain photograph; broadcast framing
  distinct from Arcade.
- [x] Movement workstream: genuine measured CMU recorded basketball clips
  (motion trials, retargeted 53-bone library, clip blend/contact/IK), with
  gather/release timing authoritative and visual modes independent. Realistic
  smooth interpolation; Arcade quantized pose cadence and exaggerated airtime.
- [x] Audio workstream: 87 edited recorded Foley/voice/impact regions in one
  small bank, separate stereo arena beds, separate mixes, positional sound,
  real foot contacts, original licensed PA voice, no music. Sampled audio
  plays with fallback if asset unavailable, and mute/volume remain local.
- [x] Arcade effect system: retro fireball trails, rim-rocker bursts, turbo
  dust and hit flashes, conditional glass shards with matching original sound;
  no shatter in realistic. Both modes have rim and net response rather than
  purely decorative particles. TV camera impact response stays preview-only.
- [ ] Quality review: verify matched actual engine play in both views (same
  normal heads, same teams, 2v2 size, rules and camera), one default portrait
  tabletop frame, compare movement and audio, obtain Jared's subjective review.
- [ ] Actual physical iPhone sound, sustained frame-time/thermal and two-phone
  QR validation. No software-Chromium renderer count proves this.
- [ ] Further production art: individual scans/rigs, tailored garment topology,
  full authored contact/defense and collision transitions and advanced rendering
  if the result is still below Jared's standard. Keep M6/M9/M10 open.

Work in branch `feature/basketball-production-overhaul` based on merged
visual checkpoint `cfa66ad7`. Existing games, including Pixel Hoops and Panda,
remain separate. Do not merge main automatically. Use the actual browser
entrypoint, not concept imagery, for all review captures.

### Third production checkpoint evidence

The player and motion workstream is published at `f9e2ef70`; 13 genuine
retargeted clips and three CC0 sculpted facial variations (20,124 triangles,
53 bones, morph deltas) plus realistic surface normal detail. The audio workstream
initial checkpoint `358ff9ab` includes recorded court sounds, two mode beds and
original voice. Jared heard the first audio demonstrations and judged them
too dull; **revision requested:** stronger, excited persistent audience
ambience and a sharper, more resonant authentic hardwood dribble sound, not
just uniform volume. The new visual comparison demonstrated via the actual
fixed-step engine includes same teams, rules, 2v2 normal heads, framing and
drive-to-dunk in both modes. Real recorded motion on all four athletes in
both; scores and ball trajectory identical; conditional hot arcade dunk
shattered visual backboard only in arcade. [Matched actual frames](basketball-production-review/README.md).

Initial combined `npm test` passed 6 relay, 62 games, 24 AR (**92**);
62 games reran after final engine/rig optimization. Previous synthetic AR
anchor test, now exercising the reduced-resolution virtual overlay over
native camera, passed; all five games launched. Final three-workstream
browser and audio tests must be recorded before review. The silent matched
play capture runs at fixed game-time 24Hz (not a claim of sustained frame
rate). Production-level character individuality, motion/contact polish and
real iPhone validation remain open. Do not conflate these improvements with
a complete AAA-quality game.

### Follow-up to listening review

Jared requested stronger, more excited ambience and a better hardwood
basketball bounce after listening to the initial two mixes. Revised audio
workstream `98dc1b9`: layered actual CC0 crowd-cheer/applause and staged
group-cheer recordings into wider 14.05-second stereo arena beds; recorded
parquet/wood-floor basketball contacts replace the softer old bounce, with
aligned transient and short resonant tail. Lower announcer prominence,
different arcade/realistic mix balance, clamped output headroom and no
duplicate cheer when a hot dunk also shatters glass. New stereo bank contains
91 regions; previous threshold of 87 was only the first audio candidate.
Source credits, licensing, rebuild and measured demo results are in
[the production audio README](../public/assets/tabletop-basketball/audio/README.md).
Subjective phone-speaker listening approval remains open.

### Final combined validation

- [x] Same actual seeded 2v2 drive/dunk passed in BOTH modes, all four actors
  verified with active recorded poses. Both state sequences and scores
  exactly equal; only Arcade has the visible heat trail and glass effect.
  [Matched game frames](basketball-production-review/README.md).
- [x] Actual 390×844 desktop Chromium preview in both modes switches TV view
  and back. Arcade virtual grid was 195×422 (realistic native resolution);
  representative tableau 2v2 scene triangles 110,272 arcade and 250,572
  realistic, before projection; not a frame-rate metric or phone result.
- [x] Synthetic printed QR run verified AR camera background and virtual
  overlay independent from each other, anchor retained; multiplayer relay
  test verified 5v5 setup, guest readiness, remote movement, reconnect,
  rematch and shared scale. All five suite games launch; arcade framebuffer,
  HUD and effects reset before launching Crashout in the same room.
- [x] Actual browser audio loads the revised 61.747-second stereo bank and
  14.05-second stereo bed in both modes, plays actual samples and disposes
  cleanly; targeted 7 audio tests and the 63-game suite passed.
- [ ] Jared's final art/audio/playability approval and physical device
  performance; actual sustained iPhone frame rate and two-person AR are
  not verified by these browser tests. Continue higher-end art and authored
  interaction work if needed; do not label it completed AAA fidelity.

Final integrated validation at production branch commit `4ed140e`:
`npm test` = 6 relay + 63 game + 24 AR = **93 passing**; final
`basketballSound.mjs` checked actual stereo sampled playback in both modes.
See PR [#23](https://github.com/AllBallBearings/ttop-party/pull/23) for review;
no direct main merge or physical-phone benchmark performed by the agent.


### Arena bowl follow-up to Jared's listening review

Jared approved the stronger court Foley and general mix, but noted that the
audience sounded like a large crowded room rather than an arena.

- [x] Preserve the exact accepted stereo court Foley bank. Replace the crowd
  atmosphere with six diffuse seating sectors from licensed real stadium
  recordings, independent pressure loop, distinct mode-specific scoring,
  dunk, missed-shot and defensive reactions, and venue-scale reflections.
- [x] Document provenance, reference design research, and reproducible offline
  generation in the [audio README](../public/assets/tabletop-basketball/audio/README.md).
- [ ] Final subjective comparison with reference video audio and physical
  phone speakers. Reference webpages and creator/design interviews were
  researched; video audio was not directly audibly auditioned by the agent.
