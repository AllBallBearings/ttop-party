# Trademarked Basketball League Live Jam Dos Mil Veintisiete athlete asset: realistic and arcade
Only the **fully clothed derivative** `athlete.glb` is bundled. The raw source body, original morph data, weights and unclothed helper files are not distributed in this project.

## Source and license

The anatomical base, the three averaged adult male morphs, the male athletic muscle morph, the stock game-engine rig and weights are from the official MakeHuman Community MPFB2 repository at commit `30c159e4632ce72a6c0c6ec9650987cf432608cc`:
- https://github.com/makehumancommunity/mpfb2/tree/30c159e4632ce72a6c0c6ec9650987cf432608cc/src/mpfb/data
- https://github.com/makehumancommunity/mpfb2/blob/30c159e4632ce72a6c0c6ec9650987cf432608cc/LICENSE.ASSETS.md — CC0 1.0 Universal (copy in CC0.txt).
- `3dobjs/base.obj` explicitly identifies its 2020 CC0 release. `rigs/standard/weights.game_engine.json` explicitly says CC0. Stock rig: `rigs/standard/rig.game_engine.json`; morphs under `targets/macrodetails`.

The original tailored continuous clothing silhouette, shoe loft, material assignments, projected team name/number atlas, hair geometry and runtime poses were produced for Trademarked Basketball League Live Jam Dos Mil Veintisiete and do not depict real players or use official NBA branding. The original source materials retain their CC0 dedication; project-created modifications follow the repository's license.

The Blender 4.3.2 export retains the stock 53-bone skin and four normalized weight influences per vertex; geometry has 20,124 triangles. The binary SHA-256 is `1b0c4fcb089bbdc10a712140f7e081e5c99f25740e058a9638de0e75c1ac5ac4`. It is approximately 595 KiB. Original colors are material slots; the browser applies fictional team/skin colors, smooth bind-space jersey collars and armholes, knit detail, name/number print, contrast away kit, a shaded realistic skin surface, and a five-band arcade toon ramp, while both modes retain the anatomical mesh. The mesh includes original enclosed sneakers replacing painted toes. Runtime pose envelopes add defensive stance, charge, release, dunk, and continuous running. These are procedural assets; bespoke facial scans, hand-authored sneaker/cloth models and motion-captured animations are not included. The visual fidelity is not equivalent to a contemporary commercial basketball title.

## Rebuild (optional)
Use Blender 4.3.2 with the official MPFB2 checkout at the exact commit above:
```bash
MPFB_DATA_DIR=/path/to/mpfb2/src/mpfb/data ATHLETE_OUTPUT=public/assets/tabletop-basketball/athlete.glb blender -b --python tools/build-basketball-athlete.py
```
The dedicated runtime importer supports only this uncompressed GLB layout (one skin, tightly packed accessors); it intentionally does not attempt to load arbitrary GLTF files. If fetching or parsing fails, the existing articulated procedural model continues to provide a playable fallback.

## Arena crowd artwork

`arena-spectators.webp` (1024×256 transparent WebP) is an original generated
eight-spectator atlas, not a game screenshot, real player photograph or licensed
league asset. The source was generated with the integrated image-generation
tool using this prompt:

> Photorealistic game texture asset, a single horizontal row of exactly EIGHT original fictional adult basketball arena spectators, seated front-facing in separate invisible chairs, knees bent, shoes visible, relaxed poses watching a game, full bodies from head to shoes, natural diverse skin tones and ages, plain varied casual clothes in subdued jewel tones, 1990s basketball spectator vibe, no players, no team logos, no text, no brand marks, no court or stadium or floor, neutral even studio lighting, perspective almost orthographic centered straight on, tightly composed wide landscape strip. Each person's silhouette distinct with a small transparent gap between each, all seated on the same baseline, no overlapping or cropping. This is a transparent alpha crowd strip for 3D stadium seat rows, real photographic detail not cartoon, no gray/white background. Do not imitate any real person.

The eight cutouts were packed into eight equal tiles and exported as WebP.
The court's seats, reverse silhouettes, arena, maple floor, signage, glass hoops
and ball texture are original procedural geometry and maps. Spectator fronts
are alpha-tested single-sided cards over lightweight 3D seat silhouettes;
viewing them from behind never reveals mirrored faces. The larger far
grandstand appears only in the non-AR TV camera.
