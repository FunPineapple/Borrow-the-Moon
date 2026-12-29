# Credits and source materials

The project owner directed the game and tested successive versions. GPT‑6.3 Astra in Codex coordinated the teams that wrote the code, built the harbor, composed the scenes and tested the crossing. A low-tide illustration guided the viewpoint, palette and village layout. The browser builds and animates the scene from geometry, materials and simulation data.

The project licenses its contributions to the game, including the artwork, sound, source and asset recipes, under the [GNU General Public License, version 3 only](../LICENSE) (`GPL-3.0-only`), to the extent the contributors hold rights in them. The lunar measurements and third-party software retain their own terms. See the [project notice](../NOTICE), [third-party notices](../THIRD-PARTY-NOTICES.md) and [dependency list](../DEPENDENCIES.md).

## The harbor

| In the game | Where to make changes |
| --- | --- |
| Moon, cloud banks and light | [Sky](../src/sky/) combines survey data with a procedural fallback, moving clouds and a light rig. |
| Sea, wet shore, foam and marine growth | [Water](../src/water/) and [terrain](../src/terrain/) generate the meshes, reflections and blue glow on the returning tide. |
| Causeway, gate, arch and village | [Street](../src/street/), [fishing house](../src/terrain/quayhouse/) and [village](../src/village/) contain the masonry, ironwork, windows and lighthouse. |
| Market, handcart, lamps and wharf gear | [Quay and stair models](../src/village/cliffs/) build the stalls, goods, tackle and tools. |
| Gannet, Cormorant and Plover | [Boats](../src/boats/) contains the hulls, rigging, moorings and grounding contacts. |
| Keeper, lantern and Pip | [Keeper](../src/keeper/) and [terrier](../src/terrier/) contain the articulated figures, fabric, fur and movement. |
| Signal lamps and bell | [Story](../src/story/) builds the mechanisms and animates the optics. |

## Surfaces and rooms

The [art guide](ART.md) explains how to generate the maps. Paths below are relative to `public/`.

| Map files | Recipe and source material |
| --- | --- |
| `quayhouse/granite.webp`, `quayhouse/blue-pine.webp` | [Fishing house](../tools/quayhouse/bake.mjs) generates the granite, wood grain and worn paint. |
| `village/saltwork.webp` | [Village stone](../tools/village/bake.mjs) generates relief, mineral color and grit. |
| `village/ambient/high.bin`, `village/ambient/low.bin` | [Skylight](../tools/village/ambient/bake.ts) calculates how much sky each piece of the village blocks. |
| `village/lamps/high.bin`, `village/lamps/low.bin` | [Quay lighting](../tools/village/lamps/bake.ts) measures depth in six directions from each of five lamps. |
| `sky/stratus.webp`, `sky/stratus-low.webp` | [Clouds](../tools/sky/stratus.mjs) traces light through a simulated cloud bank. |
| `sky/lunar.bin`, `sky/lunar-low.bin` | [Moon](../tools/sky/lunar.mjs) projects the two survey grids below at 576 × 576 and 288 × 288. |
| `sky/dusk.bin` | [Dusk](../tools/sky/dusk.md) filters the [sky gradient](../src/sky/bounce.ts) for reflections in stone, oilskin and brass. |
| `village/rooms/high.webp`, `village/rooms/low.webp` | [Room recipes](../tools/rooms/README.md) and the [packer](../tools/rooms/pack.py) produce the window sheets. |

Blender 5.3.1, Cycles and Open Image Denoise rendered 17 furnished rooms. Fourteen appear behind the windows. The other three remain as editable studies. The recipes build the furnishings, paintings and charts from scripted shapes. A separate [attic recipe](../tools/rooms/eaves.py) renders three surfaces for the two dormers at No. 13. The packer uses Python and Pillow.

## Lunar survey data

David E. Smith and the Lunar Orbiter Laser Altimeter (LOLA) team at Goddard Space Flight Center produced two grids from observations aboard NASA’s Lunar Reconnaissance Orbiter. The Geosciences Node of NASA’s Planetary Data System archives both in data set `LRO-L-LOLA-4-GDR-V1.0`.

- [LDAM_10_FLOAT, version 1.0](https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/cylindrical/float_img/ldam_10_float.lbl) supplies the albedo.
- [LDEM_16, version 3.1](https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/cylindrical/img/ldem_16.lbl) supplies the height differences used to calculate relief.

[NASA’s science data policy](https://science.data.nasa.gov/about/license) applies [CC0](https://creativecommons.org/publicdomain/zero/1.0/) to NASA-led mission data unless a restrictive notice or license applies. The [survey notice](../public/sky/NOTICE.txt) identifies the source files. The game resamples the measurements and adds contrast, tint and lighting in its [lunar shader](../src/sky/moon.ts). NASA does not sponsor or endorse this game.

## Sound

The [Web Audio engine](../src/audio/) synthesizes the sea and shoreline, the pressure under the moon’s pull, the whistle, the gull calls and the ringing body of the bell. The game layers these sounds with **104 clips edited from 30 effects generated for this project with OpenAI Sound**. There is no music in the game.

[Inrush and Spray](../src/audio/voices.ts) play when the moon moves and a boot touches the puddle. The [nine short clips](../src/audio/cuts.ts) supply the sound of wings, Pip’s breath and voice, and the clapper. The [other 91 clips](../src/audio/field/cuts.ts) cover footsteps, the sluice, clothing, lines and metalwork, and the sounds of the village. The [clip index](SOUND-SOURCES.md) connects each edit to its prompt or combination of prompts.

The [listening notes](FOOTFALLS.md) describe how water depth and the player’s gestures shape the mix. The [editing tool](../tools/foley.md) restores individual WAVs from the game and the [source corrections](../tools/foley-edits.json), including the original edits before band compression. All effects play locally. Building and editing require no sound generation service.

## Illustration, type and game captures

The [opening](../index.html), [controls](../src/interaction/) and [glint](../src/interaction/glint.svg) use project artwork. The [interface recipe](../tools/ui/generate.mjs) makes the gate pointer and help panel gradients. The game and optional illustrated introduction use system typefaces. No font files are bundled.

The introduction’s stills, development timeline, silent film and GIF show captures of the game. The same scene credits apply to those images.
