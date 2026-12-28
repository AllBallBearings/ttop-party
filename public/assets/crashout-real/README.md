# Crashout Realistic vehicles (RCV1)
 
Ten standalone, compressed, metre-scale, physically lit production meshes for the alternate realistic presentation. The previous COV2-derived `public/assets/crashout/*.bin` assets/renderer are untouched.
 
## Source and authored improvements
 
- The body contours, source panel surfaces, cabin interiors and source color-role assignments come only from the game owner's existing repository asset pack. The original conversion tool is `tools/crashout_vehicles.py`. No third-party vehicle model, photography, brand logo or texture was obtained or added.
- `tools/crashout_real_vehicles.py` is the reproducible original asset compiler. It normalizes the previous body geometry to nominal collision width/length, corrects suspension ride height, reconstructs each source panel island from indexed connectivity, and authors new forged-alloy/steel wheels independently of the existing stylized tires. Tire profiles, alternating tread slots, shoulder ribs, brake disks, calipers, wheel hubs, bevelled spokes, lug nuts, engine rails, radiator, truck steps, grille, reflectors, generic rear/front plates and all text are modeled geometry.
- Each RCV1 stores quantized positions (millimetres), normals, indexed triangles, physical finish roles and panel/axle pivots. All ten assets are independently loadable. Gzip reduces the complete ten-vehicle pack to about 2.0 MB; only models needed by the current course and selected vehicle need be fetched.
- `crashoutRealVehicles.js` expands each loaded asset into two draw calls: opaque physically based multi-finish body and a single-pass transparent safety glaze over actual cabin geometry. The venue's own HDR environment drives paint, glass, wheel and metal reflections; original game lighting remains outside this renderer. Geometry and material instances are disposable without affecting other vehicles.
- Damage uses the existing authoritative crush and local-dent-direction state. Struck sections compress and buckle locally; recovered hood, trunk, bumper, door and fender components can hinge, bend, and visually displace. Under-hood structure and actual inner cabin geometry become exposed, safety glass cracks/frosts, paint scuffs, and wheels/casters tilt. Normals follow deformation. Healthy-state seeks restore the exact initial mesh; this presentation does not change collision or damage scoring. Roll/steering use optional per-frame speed and steering input. Detached panel placement is a deterministic visual approximation, not an additional rigidbody or finite-element soft-body simulation.
 
## Rebuild and verify
 
From repository root:
 
`python tools/crashout_real_vehicles.py`
 
`node --test test/games/crashoutRealVehicles.test.mjs`
 
`CHROMIUM_PATH=/path/to/chromium CRASHOUT_CAR_SHOTS=/tmp/vehicle-review node test/browser/crashoutRealVehicles.mjs`
 
The browser studio imports exactly the production asset loader and shaders, displays all ten models, captures the same hero before/after directional impact and after replay restoration, and checks WebGL errors. It is not a performance measurement on a real mobile phone and does not substitute for gameplay/physical AR validation. Source component anatomy retains the previous authored vehicle shape; production mesh assets, materials, running gear, detail and damage presentation are distinct. No claim of automotive photogrammetry or full soft-body physics.
