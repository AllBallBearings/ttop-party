# Recorded basketball movement and licensing

The data used in this project was obtained from mocap.cs.cmu.edu.
The database was created with funding from NSF EIA-0196217.

The [CMU Graphics Lab Motion Capture Database](https://mocap.cs.cmu.edu/) permits incorporation of its motion data into commercially sold products, but does not permit resale of the motion data itself, even in converted form. These compact retargeted clips are bundled **as part of the game**, not as a standalone motion library for resale; the source BVH/AMC/ASF files are not distributed with this repository. The lab asks users not to crawl the database.

The original CMU direct asset URL returned HTTP 503 during this work. Only specifically selected trials were acquired via the attributed [Shriinivas/cmubvh BVH conversion mirror](https://github.com/Shriinivas/cmubvh/tree/3bc9c75c481ac6e622f3c378369b293d8de9be45), pinned to revision `3bc9c75c481ac6e622f3c378369b293d8de9be45`. That mirror credits CMU. The motion descriptions below originate from the CMU trial catalog. Per-source SHA-256, exact original time windows, measured release marker estimates, and clip dimensions are embedded in `motions.json`.

| Runtime movement | Original source | Selection / interpretation |
| --- | --- | --- |
| idle | 140_06 | standing idle |
| run | 102_10 | RunningNoBall |
| drive | 102_05 | RunningStraight; with measured dribbling-arm blend |
| dribbleRun | 06_02 | basketball forward dribble |
| dribbleIdle | 06_13 | freestyle / low dribble, short near-stationary segment |
| defense | 102_27 | DefensiveMoveSideToSide |
| guard | 102_24 | DefensiveRightStopToStop, lower stance segment |
| pivot | 102_29 | Pivoting |
| juke | 102_20 | FakeShotBreakRight |
| shoot | 124_05 | Basketball Jump Shot, selected gather through landing |
| layup | 124_06 | Basketball Lay Up, selected approach through landing; used as a dunk base, not a captured dunk |
| pass | 15_12 | trial includes basketball dribble, lay-up, pass; measured two-handed chest-pass-like extension around 19 seconds |
| blockBase | 06_15 | basketball dribble/shoot, selected jumping reach adapted into block; not a captured block |

Catalog links: [subject 6](https://mocap.cs.cmu.edu/search.php?motion=%25&subjectnumber=6), [subject 102](https://mocap.cs.cmu.edu/search.php?motion=%25&subjectnumber=102), [subject 124](https://mocap.cs.cmu.edu/search.php?motion=%25&subjectnumber=124), [subject 15](https://mocap.cs.cmu.edu/search.php?motion=%25&subjectnumber=15).

## Runtime and reproducibility

`tools/build-basketball-motions.py` reads local BVH trials, reconstructs their original absolute skeleton orientations from the measured Euler channels, aligns segment bind axes to the target 53-bone athlete rig, and computes target parent-local quaternions. The export samples at 30Hz with 16-bit quaternion/clearance/contact values, preserves measured vertical floor clearance, selects looping locomotion windows by comparing source endpoint features and lightly blends end samples. Runtime crossfades and interpolates real-mode poses; arcade uses deliberate 12Hz pose quantization and exaggerated recorded jump clearance. The model's feet are corrected toward a source-contact-constrained court-space plant in realistic mode using two-bone IK. Hand guidance is **approximate** visual IK toward the host-authoritative ball during dribble peaks/gather. No marker-accurate basketball trajectories or finger motion are provided by the source clips. Dunk and block are adapted motions; contextual collision moves, diverse authored clips, hand grasp and higher tier skin/cloth remain future work. This is not a frame-perfect reconstruction of the original athletes or an NBA title.

Original athlete sculpt data are separate CC0 materials; see README.md. No real sports-brand artwork, athlete names or likeness assets are used.

To rebuild, acquire only the listed trial ZIPs from the pinned mirror; extract `trial.bvh` files in a local folder, then run:
```sh
python tools/build-basketball-motions.py --source /path/to/selected-bvh
```
Requires NumPy/SciPy for offline retargeting only; the browser downloads a single compact packed JSON asset. If the asset cannot load, both modes use the preexisting playable procedural fallback.
