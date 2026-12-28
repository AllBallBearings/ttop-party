# Realistic Crashout city art

Original runtime-authored PBR model kit, building sections, infrastructure and textures. The source geometry is in `public/js/games/crashoutRealCity.js`; it creates indexed, UV-mapped assets with authored roof, wall, glass, foundation, interior columns, slab, industrial silo and cargo geometries for all sixteen shared physics lots. The same kit builds the existing course grades and approach from `crashoutScene.js` and `crashoutCourses.js`. All geometry and raster assets here are original, non-branded works for this repository (MIT), not copied from a commercial game. The only bitmap font used in textures is DejaVu Sans / DejaVu Sans Bold from the local system, covered by the permissive Bitstream Vera and DejaVu license; the glyphs are baked into original sign art, not distributed as font files.

## Game asset textures

- `city-color.jpg`: atlas of original asphalt aggregate, cast concrete, running-bond masonry, limestone, reflective architectural glass, storefront glass, aluminum, roof bitumen, galvanized steel, container enamel, fractured concrete, worn road paint, vegetation and original fictional signs.
- `city-normal.jpg`: matched tangent-space normal atlas derived from authored relief profiles, aggregate, mortar, joints, seams, ribs and cracks.
- `city-surface.jpg`: packed roughness (green) / metalness (blue) atlas.
- `city-leaves.png`: original individual leaf/twig silhouette spray texture; alpha-tested, separately batched foliage billboards with 3D branch/trunk geometry. No spherical crown proxy.

Rebuild the authored texture files with `python tools/build-crashout-city-textures.py` (Pillow, NumPy; system DejaVu fonts). The procedural kit is deterministic; no runtime network services, screenshots or stock image dependencies.

## Four course variants

- Cross Traffic: original neighborhood shops, commercial facades, storefront glazing, shallow roof, balcony rail, cornices, recessed doors, realistic sidewalks, light poles, pedestrian lanes and street trees.
- Rush Hour: taller offices with mullioned curtain walls, varied traditional buildings, rooftop mechanicals and denser skyline.
- Tanker Run: industrial masonry, shuttered loading doors, metal tanks, vertical seams, ladders and related fittings.
- Harbor Run: corrugated cargo containers with corner supports, seams, locking hardware, stacked sections and dockside infrastructure.

The playable board shares exactly the sixteen authoritative lot positions/dimensions and road elevations. The finer-tiled preview-only terrain uses graded highway embankments, gravel shoulders, scrub vegetation, service buildings, and a varied skyline; the port uses water and quayside stacks. The far scenery and atmosphere are preview-only, and do not create collisions or obscure the AR camera. Draws are batched: ground/infrastructure plus one mesh per lot, optional separately alpha-tested foliage, and rubble only for struck lots. Separate sections are rotated and displaced from pristine arrays according to authoritative damage. Window panes separate into irregular triangles; roof, awnings, facades, columns/slabs and container/tank bodies can tilt and fall independently, exposing the interior and persistent debris. Zero-damage replay seeks restore exact positions, normals and colors.

## Limits and verification

This material/model kit is handcrafted and uses physically based shading, not a 3D scan of a real city or a claim of offline cinematic realism. The simulation's scalar damage can drive plausible visual structure deformation, not a finite-element building collapse model. The original contact solver remains authoritative. Unit coverage checks all four layouts and replay restoration; the actual Three.js studio browser harness renders overview/street/approach/damaged variants and checks render status. No physical mobile AR or FPS verification.
