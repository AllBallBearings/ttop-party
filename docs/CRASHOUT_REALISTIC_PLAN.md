# Crashout — Realistic alternate presentation
Dec. 28, 2026 · Feature checkpoint. The first integrated PR is ready for review. Keep Classic Voxel as the default; the same game and all other TTOP titles remain playable. This is a true second renderer and soundtrack, not just a recolor, targeting a believable miniature city and vehicle crash game. Art quality is subject to Jared's review; browser hardware and AR scale constrain detail.

## Contract
- Host configures the shared Crashout style before launch. All guests receive the same immutable match presentation through the relay's existing cached game-start message, including late join/reconnect. Style IDs live in a registry for future looks. Unknown/old clients default to Classic.
- No change to the authoritative physics, score, run, course, controls or replay. Match styles are deterministic for the same actions. The new style reconstructs damage and effects from authoritative snapshots; backward scrubs restore intact visuals. The voxel route and static Quick Look preview remain available.
- Render in 3D preview or AR with the same anchoring, placement, scale and city collision envelope. Keep the native real-world camera; do not add screen filters/overlays.

## Checklist
- [x] Host-only pre-launch style control; guests read the same setting.
- [x] Immutable match configuration and compatibility default; seeded equivalence test.
- [x] Separate photometric city environment lighting, renderer state restored on exit.
- [x] Deterministic textured fire/smoke/dust, separate stone/metal/glass fragments, sparks and scorch, persistent smoke/flame on severe damage.
- [x] Realistic audio bank and event mixer, original voxel bank untouched, provenance and rebuild recipe.
- [x] Integrate all ten detailed physically shaded vehicle models, wheels, transparent glazing and localized deformation rules.
- [x] Integrate all four road/city kits, destructible lots, atlas materials, foliage, sky, terrain and skyline.
- [x] Integrated actual app: host + guest style sync, guest reload, queued next style, Classic relaunch, switch to Pixel Hoops and restore renderer. Verified all city variants and all ten vehicle assets in browser studios, exact damage rewind in unit and asset-studio checks.
- [x] [Actual matched engine frames](crashout-realistic-review/README.md), including a computed masonry collision, plus close-up asset inspection. Matched score and collision snapshot; 113 automated tests (6 relay, 83 games, 24 AR). Actual picker-selected realistic audio browser test triggers engine, tires, friction, metal, glass, concrete, blast and fire. Software browser render cost is not a mobile FPS measurement.
- [x] Synthetic printed QR, 75 cm projected city span, placement/confirmation and launch on static GitHub Pages-style subpath (Realistic); preview-only scenery hidden and native camera path retained. All five existing game entrypoints launch in Chromium.
- [ ] Physical iPhone/Android performance, speaker/headphones mix, real two-phone AR and anchor drift checks.
- [ ] Final art direction acceptance and optimization based on user/device feedback.

## Boundaries
No game source or recordings ripped from commercial games. Use only authorized/original or verified permissively licensed assets; record all origins. We aim for photorealistic materials, models, effects and dynamics, but this web renderer's snapshots use bounded chassis contacts and damage envelopes, not a cinematic soft-body structural simulation. Keep deterministic visual deformation separate from changing score/physics. A true AAA physics simulation would be a distinct future engineering effort, not something to claim on the strength of these changes.
