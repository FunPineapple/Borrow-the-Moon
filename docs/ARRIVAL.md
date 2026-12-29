# Before the first drag

Open the game with a slow connection. The illustration, title and tiny glint of lamplight are part of [the HTML](../index.html). The first live frame takes over in place. Put a finger on the moon as soon as it appears. Even while the drawing dissolves, the gesture belongs to the game.

## What arrives first

An early experiment placed an actual view of the water underneath the title. The moon looked ready to move. It took another 23 KB and the picture lost detail on large displays. The harbor drawing scales to the window and has its own silhouette. It also leaves the opening view of the real moon to the game.

Moving the control styles into the harbor module kept the drawing visible while the stylesheet was still in flight. Game buttons, pointer handling and audio all wait for a complete frame. The waiting page needs no click. With reduced motion, the lantern holds steady and the game takes over without a dissolve.

A stalled entry script leaves a **Reload the harbor** link twelve seconds in. The link also works without the game code. If the entry point loads but the scene fails, a separate retry button receives focus. A disabled JavaScript setting gets its own explanation.

## What can wait

From the first step, the player can move the moon, turn to face the old house or expose the whole road. The sea floor, tide charts, reflections, nearby masonry and working boats all have to agree. The far windows are smaller than a fingertip. We can put the village in place and let the last room details arrive on the way.

The game requests one of two [room sheets](../src/village/roomAtlas.ts). On a normal visit the separate download starts after the opening frame. The High sheet takes 151,252 bytes. The Low sheet takes 53,670. Someone who has finished the crossing can jump straight to Home from Help while the image is in flight. If it arrives while the player is close enough to see inside, the detail fades in. If it never arrives, the modeled walls, furnishings, window glass and light still work.

The game [checks a chapter link](../src/story/checkpoints.ts) before loading the coast. On a first visit, even a link to Home opens at the shore. The room sheet and [recorded sounds](../src/audio/layers.ts) can still wait until after the first frame on the website. A valid link with a saved completion loads both during scene assembly, as do fixed captures.

Three more images always have to be there. We tried lossless WebP for the granite, paint on the fishing house and village stone. Those maps went from 1,277,194 bytes to 1,043,768. We compared the texture pixels down to the last level of the mip chains in Chrome, Firefox and WebKit. All 29 levels matched. The [offline encoder](../tools/surface.py) also checks the original channels every time a map is made.

A phone-sized trial exposed a cost we had missed. Asking for a graphics context at the same time as painting the detailed drawing could take another quarter of a second. The title and a pale disc now get the first turn. Painting the harbor around that disc can begin as soon as the renderer is there. After 220 milliseconds the page can do it on its own even if the script is still on the way. The moon and type hold their positions throughout.

We tried making the game wait for a full list of shader programs to report ready. The first movement took longer. In the retained version, the browser can continue to work on shaders while the coast takes shape. When a distant room sheet has loaded, the game allows a few draws for a gesture before uploading the image. Walking up to a window or jumping straight to the house takes priority.

## How sharp is sharp enough

The game makes two decisions. The first chooses a scene at startup. A phone starts with the lighter mesh and texture set. So does a device reporting at most four gigabytes of memory, at most two logical processors or a request to save data. A touch device with a short edge of at least 700 CSS pixels, eight logical processors and eight gigabytes of reported memory can take the full scene.

During play, the [resolution controller](../src/clarity.ts) watches the actual spacing between frames. It can raise the resolution on a fast display. When slow frames persist it steps down, waits for several smooth seconds before recovering, and waits longer if a recovery made things worse. A steady 30 Hz screen has a different rhythm from a stuttering one. Grabs, pauses and orientation changes need separate handling. The controller changes how finely the scene is drawn. The moon hit area, horizon and water solver stay put.

For a repeatable view, request `?quality=high` or `?quality=low`. Both fix the resolution policy. The lighter setting also requests a single sample per pixel to save graphics memory. See the [controls](../README.md) for the other options.

## Timing the visit

Run the [browser measurement](../tools/perf.md) with a fresh profile. The first contentful paint may be the illustration. The first world draw measures CPU submission. First drag is a change in the moon observed under a real browser gesture. The final reading waits for the room request to finish and two more animation callbacks. Those readings can move in different directions. In the early trials a warm desktop visit benefited from fewer bytes, while a cold visit still spent much of the wait preparing shaders. In tests with a delayed room sheet, the controls became usable while the last image was in flight.

All phone-sized timing trials in this study used touch emulation on a desktop. A physical phone can have different memory limits, thermal behavior and frame pacing.

## When Pip barks

[One of the first visitors](SHORE-LIGHTS.md) looked for Pip in two empty boats. The little boat beyond them was just slipping into the edge of the frame. On tall screens the camera now approaches the bend a little lower. It lets those boats pass and waits for his bark before naming the skiff. The automatic shot keeps the lighthouse and the keeper in view.

A closer first trial cost a second view of the world in the water. It also left the lighthouse outside the frame. We backed up the camera until the extra reflection pass was gone. At the bark, Pip gained about two CSS pixels in height on a 390 × 844 view. In 570 frames through the approach, the mean number of calls to the graphics driver went from 176.83 to 175.84 on High and 128.78 to 128.34 on Low. We kept the old view for the haul so both ends of the line stay in sight.

## Holding the view

Wind the sluice open. Keep a finger on the wheel until the last of the rush goes quiet. A visitor could watch the outflow this way and miss the rest of the crossing. The camera stayed with the wheel while the keeper walked to Pip.

The simplest fix seemed to be letting the camera travel. That moved the grip under a stationary finger, enough to turn the wheel again. Now the keeper lowers his lantern and waits. Releasing the wheel lets him take a step whenever the water allows. If you catch the rim mid-stride, he brakes at the same rate as he does on the steps. He still makes for a refuge if the water threatens the road.

## Where the sea meets the sky

At the west end of the harbor, a wedge of mist seemed to cut through an island. We tried removing the layers of haze. The wedge stayed. In a view with the sea removed we could make out a long shelf of rock below the waterline. The blend between the sea and sky was picking up its color.

We kept the actual sea and excluded the sunken faces of the distant rocks from that blend. The base of the farther ridge softens into the light above the horizon. Try the view again at low tide. A second outcrop emerges closer to shore.
