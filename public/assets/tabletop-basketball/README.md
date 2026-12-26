# Trademarked Basketball League Live Jam Dos Mil Veintisiete realistic athlete asset
Only the **fully clothed derivative** `athlete.glb` is bundled. The raw source body, original morph data, weights and unclothed helper files are not distributed in this project.

## Source and license

The anatomical base, the three averaged adult male morphs, the male athletic muscle morph, the stock game-engine rig and weights, and garment helper geometry are from the official MakeHuman Community MPFB2 repository at commit `30c159e4632ce72a6c0c6ec9650987cf432608cc`:
- https://github.com/makehumancommunity/mpfb2/tree/30c159e4632ce72a6c0c6ec9650987cf432608cc/src/mpfb/data
- https://github.com/makehumancommunity/mpfb2/blob/30c159e4632ce72a6c0c6ec9650987cf432608cc/LICENSE.ASSETS.md — CC0 1.0 Universal (copy in CC0.txt).
- `3dobjs/base.obj` explicitly identifies its 2020 CC0 release. `rigs/standard/weights.game_engine.json` explicitly says CC0. Stock rig: `rigs/standard/rig.game_engine.json`; morphs under `targets/macrodetails`.

The original athletic jersey/shorts overlays, material assignments, team numbers, hair geometry and runtime poses were produced for Trademarked Basketball League Live Jam Dos Mil Veintisiete and do not depict real players or use official NBA branding. The original source materials retain their CC0 dedication; project-created modifications follow the repository's license.

The Blender 4.3.2 export retains the stock 53-bone skin and four normalized weight influences per vertex; geometry was decimated to ~17.7K triangles. The binary SHA-256 is `737d9a1aa9cb5f6a90837be1615c3e33b3f3dcde19aa78433689626902b60f55`. It is approximately 543 KiB. Original colors are material slots; the browser applies fictional team/skin colors and jersey numbers. Foot/shoe modeling, clothing deformation, detailed hair variants, facial variety and authored animation clips remain improvement tasks.

## Rebuild (optional)
Use Blender 4.3.2 with the official MPFB2 checkout at the exact commit above:
```bash
MPFB_DATA_DIR=/path/to/mpfb2/src/mpfb/data ATHLETE_OUTPUT=public/assets/tabletop-basketball/athlete.glb blender -b --python tools/build-basketball-athlete.py
```
The dedicated runtime importer supports only this uncompressed GLB layout (one skin, tightly packed accessors); it intentionally does not attempt to load arbitrary GLTF files. If fetching or parsing fails, the existing articulated procedural model continues to provide a playable fallback.
