# Third review: matched actual game play

These are actual screenshots from the playable browser game using the
[`basketballProductionReview.mjs`](../../test/browser/basketballProductionReview.mjs)
test. Identical engine seed, two-on-two, Chicago Toros vs Houston Quasars,
normal head sizes, same arcade rules, initial positions, controls and fixed
TV-camera framing. The renderer is the only intentional style variation.
The engine drives the same turbo drive, gather, release and score; the test
asserts identical authority state in both styles and motion data active on
all four players. The hot arcade dunk triggers a visible glass burst and
matching sound in the live game; the realistic rim and net react without
shattering. The review frame is paused locally to prevent the clocks from
drifting during capture.

- [Realistic](realistic-dunk.jpg) — realistic surface/court and smooth recorded
  timing.
- [Arcade](arcade-dunk.jpg) — separate coin-op arena, reduced virtual pixel grid,
  sampled arcade timing, different HUD and heat/dunk effects.

The matching script also exports 72 fixed-step rendered frames per mode,
suitable for a silent comparison clip. This is rendered gameplay, not a
concept, mobile FPS measurement or real-phone AR tracking validation.

Historical [second review](../basketball-review/README.md) is retained to show
the progression from the previous branch.

## Phone-scale default tabletop view

Captured using `basketballArt.mjs` at a 390×844 browser viewport, not a physical
phone. The game is in normal 3D tabletop preview (not TV camera and not an AR
camera). The two captures are independent live matches, so only the scripted
dunk above is a same-state comparison.

- [Realistic tabletop](realistic-phone-tabletop.jpg)
- [Arcade tabletop](arcade-phone-tabletop.jpg) (big heads enabled on this test)

The tabletop scene remains fully 3D. For Arcade only, the virtual scene uses
a 244×528 grid at this viewport, supersampled 2× and joined with a narrow
ramp so edges are pixelated without hard staircases.
The actual camera background is kept full-resolution in AR mode.

## Athlete pass

- [Line-up](athletes.jpg): Toros and Quasars in Realistic, Spectres in Arcade,
  rendered in the athlete studio page.
- [Realistic 5-on-5](realistic-5v5.jpg), live TV view with players true to scale.
- Dunk sequences: [Realistic](realistic-dunk-sequence.jpg),
  [Arcade](arcade-dunk-sequence.jpg).

Captured in desktop Chromium with a software renderer, not on a phone.

## Movement, faces and crowd pass

- [Crossover, layup and jump shot](moves.jpg), each strip one move over time.
- [Expressions](expressions.jpg) and [crowd](crowd.jpg): calm, then after a home dunk.
- [After a dunk in the live game](after-dunk.jpg), Realistic and Arcade.

## Face and jersey pass

Eyes, brows, lids, lips and expressions were rebuilt around measured adult face
proportions, and jerseys recut as tank tops with real straps and armholes. The
line-up, expressions, moves, 5-on-5, dunk and phone images above were recaptured;
`after-dunk.jpg` and `crowd.jpg` still show the previous faces and jerseys.
