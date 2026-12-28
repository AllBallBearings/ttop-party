# Crashout realistic-mode audio
The original voxel sound synthesis remains the default; the explicit
`CrashoutAudio#setStyle('realistic')` selector activates this separate bank.
No changes to the physics or other games, no copied game sounds, no music.
All source pages explicitly licensed the material CC0, verified when fetching
their high-quality public previews. These are edited field recordings/foley,
not recordings of actual collisions or dangerous incidents.

| Source name | Author / source |
|---|---|
| motor0 | [AndrewAlexander, car idle exterior loop](https://freesound.org/people/AndrewAlexander/sounds/369054/) |
| motor1 | [Nox_Sound, Peugeot exterior idle](https://freesound.org/people/Nox_Sound/sounds/522225/) |
| motor2 | [microman502, Elantra idle and rev](https://freesound.org/people/microman502/sounds/865228/) |
| motor3 | [mhad, engine idle](https://freesound.org/people/mhad/sounds/390788/) |
| rev | [Beetlemuse, car revving in parking lot](https://freesound.org/people/Beetlemuse/sounds/678961/) |
| metal | [squareal, layered car crash Foley](https://freesound.org/people/squareal/sounds/237375/) |
| metal2 | [SamsterBirdies, dropping scrap metal](https://freesound.org/people/SamsterBirdies/sounds/587443/) |
| metal3 | [RyanKingArt, metal impact](https://freesound.org/people/RyanKingArt/sounds/620077/) |
| road | [peridactyloptrix, distant motorway traffic](https://freesound.org/people/peridactyloptrix/sounds/197706/) |
| scrape | [Rvgerxini, metal scrape on rough concrete](https://freesound.org/people/Rvgerxini/sounds/488901/) |
| stone | [loganzsound, concrete dropped on asphalt](https://freesound.org/people/loganzsound/sounds/843339/) |
| skid | [loganzsound, tire sliding across concrete](https://freesound.org/people/loganzsound/sounds/774264/) |
| glass | [Kneeling, break window](https://freesound.org/people/Kneeling/sounds/448004/) |
| fire | [felix.blume, wood fire near flames](https://freesound.org/people/felix.blume/sounds/779877/) |

Realistic bank: four individually recorded engine loops, asphalt passing
traffic, distinct pitch/level changes by gear and slip, actual tire,
three recorded metal collisions and two stone variants,
spatial glass/debris and scrape, recorded rev rush, and an original low
pressure/recorded debris blast. Stereo distant roadway city bed and
recorded flame crackle persist only when appropriate. The realism mode
removes the voxel scoring bells. City sound is muted with the rest of
the game and the original replay semantics are preserved (silent replay).
All assets are 32 kHz stereo MP3, ~1 MiB combined, decoded on demand and
cached by AudioContext. If loading fails, original synthesized bank remains
available. Source engine loops represent generic vehicles, not the exact
in-game car models; tire recording is a bicycle tire Foley stand-in.

Rebuild with Python + NumPy + SciPy + FFmpeg:
`python tools/build-crashout-real-audio.py /path/to/source-mp3s public/assets/crashout/audio`.
Files in source folder use names from the table. Optional city recording
is not required; delivered bed uses distant motorway source.
The physical phone and subjective auditory review are separate from the
automated tests; no claim of measured AAA fidelity.
