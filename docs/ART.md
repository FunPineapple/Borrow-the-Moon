# A walk through the art

Follow the [crossing](../README.md) from the shore on your first visit. Once you bring the keeper and Pip home and return the moon, **? → Play from a checkpoint** lets you revisit each view. Press **H** for a clear frame and **H** again to restore the controls. The [credits](CREDITS.md) list asset origins and permissions.

## What to look for

### Shore · A door by the sea

Raise the moon slowly. Thin clouds cross its rim, then the dark plains and bright crater edges come into view. The [lunar shader](../src/sky/moon.ts) uses measured brightness and relief. [Cloud scattering](../src/sky/veil.ts) softens its outline. The [lighting rig](../src/sky/index.ts) moves the shadows with the moon and keeps the detailed part of the shadow map near the keeper.

At the starting steps, orbit a little to see the underside of the arch. Each [masonry block](../src/terrain/quayhouse/masonry.ts) begins as a rounded solid. The builder chips the corners before bending the stone to fit its place in the arch. The damaged edge continues around the underside.

The [blue door](../src/terrain/quayhouse/hungDoor.ts) has eight unequal boards. The wood recipe uses the same measurements so the grain changes at the joints and the paint wears thin by the ring pull. Look for two generations of iron repairs and lighter twine mending the [fishing creel](../src/terrain/quayhouse/gear.ts). To place [kelp and shells](../src/terrain/quayhouse/gear-wrack.ts), the builder samples the chipped steps on an 8 mm grid. This corrected a strand that hung in midair over two steps.

### Sluice · Brass above two waterlines

Take the wheel at the edge, turn halfway through its travel and let go. The [control](../src/interaction/wheel.ts) projects the hand onto the plane of the rim or the protruding crank. It tracks changes in angle and can switch to a straight pull as the pointer leaves the rim. At either stop it discards excess travel, so reversing starts on the next movement.

The [wheel, pinion and gate](../src/street/gatePose.ts) share the same stroke. Grab the rim while it is turning and the blade stops with it. [Water exchange](../src/sim/flow.ts) follows the actual opening and the difference in water levels. Lower the moon while the court is still emptying to see the [jet and spray](../src/water/jet.ts) change sides. The [water renderer](../src/water/) can reflect the sky in the court at a different height from the open sea. The [wetness history](../src/sim/history.ts) persists on exposed stone.

Try a short lift followed by a quick closure. Watch the reflection of the lantern near the gate, then look across to the opposite wall. The [surface current](../src/water/court.ts) develops at the opening first. A row of thirteen samples half a metre apart carries the response back into the court. Each sample tracks the local motion of the ripples and foam. Shallower water responds more slowly. When the blade seats, the slot closes while the far ripples settle and spray already in the air keeps falling. The court has one stored water level. This extra motion changes the surface appearance without moving the same volume of water twice.

### Skiff · A pull on the line

Once the skiff floats, pull on the line and listen. The [hemp](../src/audio/rescue.ts) strains as the keeper [plants his boots](../src/keeper/haul.ts). His weight shifts before the [skiff](../src/boats/physics.ts) gathers speed. Ease up halfway through a slow pull and watch the line go slack as the hull coasts. Pip can jump from the tied boat as soon as the landing is clear. Sometimes it’s already dry.

After the jump, listen for the collar and watch Pip shake. [Pip’s movement](../src/terrier/follow.ts) uses the same [refuge choice](../src/journey/safety.ts) as the keeper. A reversal test caught the dog cutting across a steep stair. He now lines up for the climb. The [regression cases](../tests/story-journey-dog.test.ts) exercise both the stair and the choice of shelter during a flood.

### Lamp to Home · A light in the window

Compare the village from the first lamp and the bell. The [windows](../src/village/windows.ts) have shallow rooms with jambs, curtains, glazing and lights at different depths. An off-center lamp changes the falloff across the panes. Sill objects interrupt some of those pools of light. The planes slide past one another as the camera passes. [Slate courses](../src/village/domestic.ts) overlap down the roof pitch and leave uneven lower edges.

When the second beam reaches the lighthouse, the [Fresnel lens](../src/village/lighthouse/fresnel.ts) warms up and begins turning. The glass, [beam in the haze](../src/village/lighthouse/beam.ts) and its reflection share one [direction and clock](../src/village/lighthouse/phase.ts). Reduced motion holds the beam steady.

At the bell, draw the ring down partway and ease it back. The [keeper’s hand](../src/keeper/ring.ts) follows the brass. A longer pull lets the bell swing until the [clapper strikes](../src/story/bell.ts). Look up toward the tower as the lighthouse sweeps around. The slate roof interrupts the light beyond it, even where you can still see illuminated mist in front of the clock.

At Home, [someone behind the curtain](../src/village/answer.ts) answers the keeper’s arrival. Leave the moon high and press **P**. The [keeper](../src/keeper/index.ts) turns to stroke [Pip](../src/terrier/index.ts), who offers a paw. Their movements and the [whistle and reply](../src/audio/call.ts) use the same call time.

Watch the upstairs figure wave and disappear. Light spills across the doorstep, then the [kitchen windows](../src/village/kitchen.ts) light up and the figure reappears downstairs. Another whistle gets a wave. The lamps stay lit through later tides. Reduced motion cuts straight to the downstairs pose.

### The returning tide

Lower the moon all the way. For a few seconds, a broken blue glow traces both edges of the submerged street. This stylized hint of bioluminescence uses the [rise in water level](../src/water/plankton.ts) along the route. The [water shader](../src/water/glsl.ts) places the light against the lip of the paving. It fades as the water settles and returns with another flood.

In normal motion, Pip sets off for the open door and [the keeper follows](../src/keeper/follow.ts). His first eight steps take him to the top of the flight. Follow the light from his lantern across the paving as he steps aside for Pip. A nod from the doorway acknowledges his arrival.

Raise the moon again and release it. The [follow camera](../src/camera/index.ts) waits for the last step to emerge before returning to the quay. The [second ebb tests](../src/camera/second-ebb.test.ts) cover the timing, manual camera adjustments and reduced motion.

## Rebuilding the artwork

The browser builds and animates the meshes. Git carries the recipes, the two [survey-derived Moon maps](../public/sky/) and their credit. The 12 maps made entirely from code live in a separate release file. Keep those outputs out of Git.

### Set up a working copy

In the matching game release, open **Help → Source & license → Download prepared art pack**. This works from the shore in both the website and the single-file edition. Put `Borrow-the-Moon-art.bin` beside `package.json` and run these commands from the project root.

```sh
npm ci
npm run art
npm run art:check
npm run dev
```

Setup uses Node alone. It fills missing or empty files under `public/` and leaves existing edits intact. The check compares all 12 maps with the [release manifest](../tools/artwork.mjs). To restore the release art, choose **one** of the following commands. Both replace local edits. The second reads a directory like an unpacked website or another checkout’s `public/` containing the matching files.

```sh
npm run art -- --from ./Borrow-the-Moon-art.bin
npm run art -- --from ../matching-site
```

The [importer](../tools/art.mjs) validates every input before replacing files. The pack is 3,732,370 bytes of image and lighting data concatenated in manifest order. Its SHA-256 is `3532eb036c4a21aec1e72d742c86c918b28e5c98091d024b2fcd185b38ed3d09`. Run `npm run art:pack` on an exact set to reconstruct this file. The website fetches the pack only when someone requests it. The single-file edition assembles it from the embedded maps.

### Generate all 12 maps locally

After `npm ci`, run `npm run art:bake` to build all three groups in sequence. This takes several minutes and uses the tools below. Each group also has its own command. Set `PYTHON` and `BLENDER` to executable paths if the defaults `python` and `blender` are unavailable on your path.

| Group | Tools used for the release | Outputs |
| --- | --- | --- |
| `npm run art:bake -- cpu` | Node.js 24.22.3, Python 3.12, Pillow 13.0.0 with libwebp 1.6.0 | Three textures, two skylight maps and two lamp maps |
| `npm run art:bake -- sky` | Playwright 1.66.1 from the lockfile, Google Chrome 159.0.8154.113 with WebGL 2 and floating-point color buffers | Two cloud textures and one [dusk reflection map](../tools/sky/dusk.md) |
| `npm run art:bake -- rooms` | Blender 5.3.1 with Cycles on the CPU and the same Python and Pillow as above | Two [window atlases](../tools/rooms/README.md) with 14 interiors and three attic surfaces |

Only the sky group opens headless Chrome. The batch runner stages each invocation under `.cache/`. It installs the selected maps only if every byte matches the release. GPU, encoder, denoiser and processor differences can change the output. If a check fails, the runner prints the candidate folder and keeps the results for inspection. Copy the maps you want to preview into the same paths under `public/` and run `npm run dev`. A custom set will fail the strict release check. The [dusk loader](../tools/sky/dusk.md) also checks the map at runtime. Follow its replacement instructions to see an altered reflection.

The individual recipes below are useful during editing. Their `--verify` modes compare a regeneration against your working files, while `npm run art:check` compares against the release. After approving an intentional change, update the affected tests, any dependent maps and the per-file and complete pack digests in the manifest.

### Lunar surface

The [survey data notice](../public/sky/NOTICE.txt) credits David E. Smith and the Lunar Orbiter Laser Altimeter team at NASA’s Goddard Space Flight Center. The [albedo](https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/cylindrical/float_img/ldam_10_float.lbl) and [height](https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/cylindrical/img/ldem_16.lbl) grids come from the Planetary Data System archive, data set `LRO-L-LOLA-4-GDR-V1.0`.

To reproduce the lunar material, put [ldam_10_float.img](https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/cylindrical/float_img/ldam_10_float.img) and [ldem_16.img](https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/cylindrical/img/ldem_16.img) in one directory outside the site. These original arrays are only needed for regeneration. On a little-endian machine, replace `DIR` with that directory and run from the project root.

```sh
node tools/sky/lunar.mjs DIR --verify
```

The [Node.js recipe](../tools/sky/lunar.mjs) works offline with those inputs. It checks both SHA-256 digests and grid dimensions, projects the visible hemisphere and combines four samples per output pixel. One byte stores rescaled albedo and one stores relief derived from local changes in height. The shader adds contrast, tint and lighting. A procedural surface remains available while the data loads.

The command compares both maps byte for byte. To replace `public/sky/lunar.bin` (576 × 576) and `public/sky/lunar-low.bin` (288 × 288), omit `--verify`. Keep `public/sky/NOTICE.txt` with the derived maps.

### Texture maps

The fishing house and village recipes use Node.js and a [lossless WebP encoder](../tools/surface.py). Run these checks after importing or generating the files.

```sh
node tools/quayhouse/bake.mjs --verify
node tools/village/bake.mjs --verify
```

Each command checks every decoded RGBA byte against the recipe, then compares the encoded bytes with the local WebPs. Omit `--verify` to replace the corresponding maps.

The [cloud recipe](../tools/sky/stratus.mjs) uses the sky tools listed above. The second command checks the smaller opacity table used by the game.

```sh
node tools/sky/stratus.mjs --verify
node tools/sky/transmission.mjs --verify
```

To **replace** both maps and the opacity table, run both commands in order without the flag. The recipe constructs a three-dimensional noise field from seed 41791 and traces light through a cloud layer. It checks mean opacity and the join at the horizon wrap before WebP encoding. Browser encoders and GPU arithmetic can vary across systems. A byte mismatch means the local output differs, even if the sky looks similar.

All three texture recipes can run offline once their tools are installed. They require no input images or external services. All five images reproduced byte for byte in a local regeneration check.

| File under `public/` | Size | Data stored |
| --- | ---: | --- |
| `quayhouse/granite.webp` | 416 × 416 | Red and green hold surface slopes, blue holds brightness, alpha stores iron staining. |
| `quayhouse/blue-pine.webp` | 400 × 896 | The same slope and brightness layout, with peeling paint in alpha. |
| `village/saltwork.webp` | 512 × 512 | Red holds stone relief, green mineral tone and blue a seamless grain shared by plaster, slate and wood. |
| `sky/stratus.webp` | 8192 × 896 | Red and blue hold the square roots of direct and ambient light. Green records opacity. |
| `sky/stratus-low.webp` | 4096 × 448 | A half-size version of the cloud lighting in both dimensions. |

Keep the channel layout intact when editing the [fishing house](../tools/quayhouse/bake.mjs) or [village](../tools/village/bake.mjs) recipes. Color correction and premultiplying alpha would alter the surface data.

### Village skylight

After changing island geometry, rebuild `public/village/ambient/` from the project root. The [skylight recipe](../tools/village/ambient/README.md) needs the development dependencies installed by `npm ci` and runs offline on the CPU.

```sh
node --import tsx tools/village/ambient/bake.ts
```

The [recipe](../tools/village/ambient/bake.ts) generates both `high.bin` and `low.bin`. It views the village from 112 directions across a hemisphere. For each direction it rasterizes a 3072 × 3072 depth image, then estimates how much of that light reaches each vertex. A nearby lintel shades a window more than a far cliff. Each result fits in four bits. The [renderer](../src/village/ambient/) checks the geometry before applying that shading. Window light and the moving moon stay dynamic.

Append `--verify` to compare a full regeneration with both local files without changing them. For a 24-direction preview use `--quick`. This preview overwrites the same files, so run the full recipe again before release. After changing any recipe, check the site with `npm run check` and `node tools/audit.mjs --brotli`.

### Light on the quay

Five fixed lamps pick out steps, rails and the faces of the houses. The [lamp recipe](../tools/village/lamps/bake.ts) finds the first surface in each direction from each lamp. The result fits in two files under `public/village/lamps/`, one for each geometry tier. Rebuild both after changing the village geometry or the [lamp positions](../src/village/cliffs/practicalMap.ts).

```sh
node --import tsx tools/village/lamps/bake.ts
node --import tsx tools/village/lamps/bake.ts --verify
```

The verification reads the packed maps and checks every depth sample. The moving lantern and the moon stay independent of these five fixed lights.

## Rendering budgets

The [renderer](../src/renderer.ts) caps the total number of pixels it draws. The dimensions below express that budget. Actual dimensions depend on the viewport, device pixel ratio and WebGL texture limit. Pointer coordinates stay in CSS pixels and the same crossing is playable at every quality setting.

| URL query | Pixel budget | Visible differences |
| --- | ---: | --- |
| `?quality=low` | 1280 × 800 | Smaller cloud and lunar maps, simpler roofs and windows, 1024-pixel shadow map and smaller reflections. A still camera can reuse the sea reflection every other frame. |
| `?quality=high` | 2048 × 1152 | Finer geometry, 2048-pixel shadow map, requested antialiasing, light bloom and contact shading where supported. |
| `?quality=capture` | 4096 × 2304 | High settings with larger reflection targets and room for high-resolution stills. |

Automatic low quality still requests antialiasing. Explicit `?quality=low` skips that request. The [finish pass](../src/finish.ts) works from the completed frame. [Contact shading](../src/occlusion/) reads depth when the browser supplies a compatible 24-bit depth and 8-bit stencil buffer. Low quality skips this finishing pass by default.

In automatic mode the game starts with a [device assessment](../src/renderer.ts). A data saver preference, two or fewer reported cores or up to 4 GB of reported memory selects Low. Touch devices also start on Low unless the shorter side is at least 700 CSS pixels and the browser reports at least eight cores and 8 GB of memory.

The [sampling controller](../src/clarity.ts) tracks the pace of the rendered frames. Where GPU timing is available, a fast desktop can draw 1.5 or 2 times as many samples along each axis up to 3840 × 2160 pixels. Other eligible devices can earn a smaller increase after sustained smooth play. If frames slow down, the game can reduce the main image to 84% and then 70% along each axis. It waits for six good seconds before trying to recover a lost step. The maps, meshes and simulation stay on the original tier. Explicit quality, profile and manual runs keep fixed sampling.

In a browser that remembers your completed crossing on this site, compare `?chapter=bell&quality=low` and `?chapter=bell&quality=high` at the same viewport size. A fresh browser starts at the shore for both links. Use the [performance guide](../tools/perf.md) to measure the difference on a target device.
