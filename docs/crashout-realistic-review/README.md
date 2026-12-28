# Realistic Crashout review
These are captured from the actual shipped Three.js renderer, not generated concept images.
The test uses the actual static entrypoint and host's selected style, stops the local solo clock, runs the authoritative engine at fixed timesteps, then renders the same launch/collision/Crashbreaker snapshots. Camera framing during the crash intentionally differs between styles; the rules/score are identical. The masonry fixture places a wreck next to a shared lot and calls the actual wall contact solver, which produces the real damage event. The vehicle and city studio frames use the same in-game models at close inspection angles, not a separate movie-render asset.

![Matched Classic and Realistic game output](comparison.jpg)

- [Classic start](voxel-ready.jpg) · [Realistic start](realistic-ready.jpg)
- [Classic first impact](voxel-impact.jpg) · [Realistic first impact](realistic-impact.jpg)
- [Classic Crashbreaker](voxel-wreck.jpg) · [Realistic Crashbreaker](realistic-wreck.jpg)
- [Classic masonry hit](voxel-masonry.jpg) · [Realistic masonry hit](realistic-masonry.jpg)
- [Vehicle studio, intact](vehicle-studio-clean.jpg) · [Same vehicle after local crush](vehicle-studio-crumpled.jpg) · [City studio, collapsed structure](city-studio-collapse.jpg)

Run `CRASHOUT_SHOTS=/tmp/review CHROMIUM_PATH=/path/to/chromium node test/browser/crashoutRealReview.mjs` with Playwright installed. [Recorded deterministic checkpoints](review.json): initial collision event and frame equal, $37,604 at collision, $88,896 after Crashbreaker, 6 wrecked/damaged cars, masonry damage 1. No claims about hardware frame rate; software browser captures are not a physical phone AR test. The final rendering quality should be reviewed on a real phone. The Realistic static-host synthetic QR check preserved a 0.75 m city span, centered junction, table normal, placement, confirmation and launch; this is not a real-world AR measurement.
