# Through the windows

These optional recipes build 17 miniature rooms for **Borrow the Moon**. Fourteen appear in the game. The other three remain available as full room studies. Use the [release artwork](../../docs/ART.md#set-up-a-working-copy) to build and play without installing Blender.

## Make the artwork

Run `npm run art:bake -- rooms` from the project root to regenerate both game sheets. The [batch runner](render.mjs) renders the 14 shipped interiors in four groups, paints three attic surfaces and packs the results. Set `BLENDER` and `PYTHON` if the programs are outside your path. Packing uses Pillow 13.0.0 with libwebp 1.6.0. Matching results replace both sheets under `public/village/rooms/`. Other results stay in the reported candidate folder for review. Use the manual commands below to keep intermediate renders or study individual rooms.

We used Blender 5.3.1, Cycles on the CPU, four threads and the bundled Open Image Denoise filter. The room bake uses Blender's own interpreter and the standard library. It requires no other packages, source images, models, fonts or downloads. Run from the repository root in a fresh background process. Give each run its own output directory.

~~~sh
blender --background --factory-startup --disable-autoexec -t 4 --python-exit-code 1 --python tools/rooms/bake.py -- --out room-output --size 896 --samples 32
~~~

For a quick look at the grocer and the clerk, add `--rooms weigh reader` and use `--size 384 --samples 8`. Add `--check` for a construction pass without rendering. Each window can be generated in a separate invocation. Expect slight pixel differences between Cycles versions, processors and denoisers.

The script builds and releases one room at a time. A full run writes 17 opaque `NAME-base.png` images and 11 straight-alpha `NAME-mid.png` images. These square, unpadded 8-bit sRGB images are intermediate art. Keep them outside the web distribution.

For a shorter rebuild of only the packed artwork, add `--rooms weigh cord thread supper reader loft botany wash attic cradle viol boots bread settle` to the command. Keep `tea.py` with the other modules because the reader’s table uses the same porcelain.

## Paint the attic at No. 13

The keeper's two dormers have real walls, moving light and a telescope. A separate orthographic render supplies the star chart, brass compass rose and cabinet with books for three of those surfaces. It uses the same Blender kit and writes `cheek.png`, `east.png` and `west.png` at 448 pixels square with 12 samples.

~~~sh
blender --background --factory-startup --disable-autoexec -t 4 --python-exit-code 1 --python tools/rooms/eaves.py -- --out room-eaves
~~~

## Pack the textures

The separate [packer](pack.py) describes its Python dependencies at the top of the file. The [layout](assets.json) reads images from `room-output`. Run the packing command from the repository root.

~~~sh
python tools/rooms/pack.py tools/rooms/assets.json room-packed --crop-front --dense --eaves room-eaves
~~~

One 64 × 64 cell on High carries all three attic surfaces. RGB holds the left cheek in colour. The top and bottom halves of the alpha channel store the brightness of the east and west rear walls. Each surface has four pixels of edge padding. Low halves these dimensions. The physical room shader uses those values to vary the paint under the existing room lights.

Compare `room-packed/atlas.json` to [the layout used in the game](../../src/village/roomPlates.ts) before changing the source artwork or the packing order. The two runtime images go in `public/village/rooms/` as `high.webp` and `low.webp`. Keep a copy of the originals if you are experimenting. The other files in `room-packed` are for checking the results. Run the game build again to include a new pair.

## How a room works

The construction uses Blender’s X axis for right, Y for depth and Z for up. The opening lies at Y = 0. The side walls stand at X = ±1, the floor and ceiling at Z = ±1, and the rear wall at Y = 1.5. The camera looks into the opening from (0, −1.5 / 0.74, 0). The model represents a normalized box that the game fits to an individual building.

For a point (x, y, z), let `d = y / 1.5`. Image coordinates measured from the upper left are

~~~text
u = 0.5 + 0.5 x / (1 + 0.74 d)
v = 0.5 − 0.5 z / (1 + 0.74 d)
~~~

The renderer traces an eye ray to the first wall of the box. A second lookup at d = 0.45 provides the nearer furniture where present. The Blender recipe changes only the visibility of a layer to camera rays for each pass. Both layers still cast shadows and contribute reflected light. The furnishings within a given layer move together in projection. The game can change the lighting while reusing both images. The window frame, glass, lamps, displays and the keeper's home retain their own geometry.

To inspect the art head-on, decode both images from sRGB to linear RGB. Blend the middle colour times its alpha with the base colour times one minus alpha, then encode the result in sRGB. The PNGs and the packed runtime atlas use different alpha conventions.

## Rooms

Numbers identify openings in the art inventory. They are independent of house numbers.

| Opening | Recipe | Interior | Layers |
| ---: | --- | --- | ---: |
| 23 | weigh | Grocer with hand mill and an unfinished order | 2 |
| 21 | cord | Chandlery with laid rope and net floats | 2 |
| 20 | thread | Sailmaker’s treadle and chalk pattern | 2 |
| 12 | supper | Enamel range and windfall apples | 2 |
| 13 | reader | Maritime clerk’s table, globe and octant | 2 |
| 31 | loft | Skipper’s model and lighthouse blueprint | 2 |
| 65 | botany | Begonia, cut asters and hanging herbs | 2 |
| 25 | wash | Enamel jug, linen and oval mirror | 2 |
| 30 | attic | Rocking horse and winter trunks | 2 |
| 19 | cradle | Shipwright’s cradle and whale mobile | 2 |
| 51 | viol | Luthier’s workbench | 2 |
| 26 | spin | Spinning wheel and fleece, study only | 1 |
| 56 | boots | Sailor’s drying oilskin | 1 |
| 49 | paint | Easel and an unfinished seascape, study only | 1 |
| 7 | bread | Baker’s last batch | 1 |
| 41 | settle | Armchair, open book and a cobalt teapot | 1 |
| 40 | tea | Willow-pattern porcelain and cut sponge, study only | 1 |

The upper street and the awning obscure several of these rooms from the player’s path. The packer leaves out three studies and gives the luthier’s instrument a 128-pixel tile on High. To see the earlier chair with a single cup, set `SERVE_TEA = False` in [settle.py](settle.py) and render `--rooms settle` to a separate folder.

## Original art and code

GPT‑6.3 Astra created the models, surface recipes, relief paintings and rendering code for this project. The contributions below identify the separate model-assisted assignments. The lighthouse drawing uses proportions from the village’s own beacon. The apparent writing in the book is a pattern of marks. The paintings, ceramics, maps and every other visible item in the rooms are generated directly from this source.

| Contribution | Source |
| --- | --- |
| Camera, lighting and compositing passes | bake.py |
| Curved and straight solids | shapes.py, boots.py |
| Grain, patina, cloth and enamel | pigments.py |
| Plaster, panelling and roof timbers | shell.py, attic.py |
| Turned vessels, books and painted canvas | vessels.py, paint.py |
| Joinery and furniture | furniture.py, wash.py |
| Folded textiles and laid cord | drapery.py, cradle.py |
| Wall art, clockwork and maritime chart | gallery.py, viol.py |
| Provisions and baking | weigh.py, bread.py |
| Rigging, floats and tools | cord.py |
| Sailmaking and spinning | thread.py, spin.py |
| Cooking, tea and upholstery | supper.py, tea.py, settle.py |
| Cartography and brass instruments | reader.py |
| Model ship and botanical shapes | loft.py, botany.py |
| Compass rose, star chart and attic walls | eaves.py |

The same model also reviewed sightlines and alpha coverage. Blender is an external authoring tool. No Blender binaries or third-party assets are included with these recipes.
