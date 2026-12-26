# Trademarked Basketball League Live Jam Dos Mil Veintisiete athlete asset: realistic and arcade
Only the **fully clothed derivative** `athlete.glb` is bundled. The raw source body, original morph data, weights and unclothed helper files are not distributed in this project.

## Source and license

The anatomical base, the three averaged adult male morphs, the male athletic muscle morph, the stock game-engine rig and weights are from the official MakeHuman Community MPFB2 repository at commit `30c159e4632ce72a6c0c6ec9650987cf432608cc`:
- https://github.com/makehumancommunity/mpfb2/tree/30c159e4632ce72a6c0c6ec9650987cf432608cc/src/mpfb/data
- https://github.com/makehumancommunity/mpfb2/blob/30c159e4632ce72a6c0c6ec9650987cf432608cc/LICENSE.ASSETS.md — CC0 1.0 Universal (copy in CC0.txt).
- `3dobjs/base.obj` explicitly identifies its 2020 CC0 release. `rigs/standard/weights.game_engine.json` explicitly says CC0. Stock rig: `rigs/standard/rig.game_engine.json`; morphs under `targets/macrodetails`.

The original tailored continuous clothing silhouette, shoe loft, material assignments, projected team name/number atlas, hair geometry and runtime poses were produced for Trademarked Basketball League Live Jam Dos Mil Veintisiete and do not depict real players or use official NBA branding. The original source materials retain their CC0 dedication; project-created modifications follow the repository's license.

The Blender 4.3.2 export retains the stock 53-bone skin and four normalized weight influences per vertex; geometry has 20,124 triangles and three artist-sculpted, CC0 MakeHuman head morph composites (angular, rounded, long). The morphs combine official head, chin, nose and mouth targets, and are transferred onto the optimized mesh with stable scalp/neck boundaries. Runtime uses deterministic per-player blend weights. The binary SHA-256 is `01ca7c1ef069cc11acf4b7e51207d2c48302fbc509315e2fb588467297480d84`. It is approximately 825 KiB. Original colors are material slots; the browser applies fictional team/skin colors, bind-space jersey collars and armholes, knitted cloth and subtle physically based micro-surface variation, name/number print, contrast away kit, original high-top shoes, and textured hair variations. Both modes use anatomical geometry; realistic uses smooth PBR and interpolated recorded motion, while arcade uses graphic shading and stepped poses. See [MOTION_PROVENANCE.md](MOTION_PROVENANCE.md) for the actual licensed recording sources, release timing, and limitations. These are not comparable to the full body/face scanning, cloth simulation and bespoke motion libraries of a commercial AAA sports title.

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
