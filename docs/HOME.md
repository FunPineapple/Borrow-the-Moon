# The light upstairs

When you reach No. 13, wait for Pip to look back. Tap the ring on the blue door or press **K**. Watch the upper left window until the figure leaves it. You should be able to tell where she went.

## The stairs behind the hand

We tried leaving the upstairs room bare, furnishing it with the curtains open and setting a fold of linen just inside the sash. The first version left a rail hanging in the light with no obvious destination. In the open room, the clock lined up with the waving hand. From one angle the dial looked like a loop around her fingers.

In the chosen version a [sloping handrail](../src/village/upperRoom.ts) suggests stairs leading down to the kitchen. The clock hangs lower, clear of her wave. Its brass bezel catches lamplight and the case casts a small shadow onto the plaster. Look across at the clock tower. They tell the same time. On High, the shelf, the half-open door and the rail slide past each other when you look in from the steps. [Gathered linen](../src/village/sashLinen.ts) catches the light beside her. She crosses through a bright gap, then carries the lantern past another curtain below.

The [watcher](../src/village/answer.ts) is a moving figure in the window. A little reflected light on her sleeve, cheek and fingertips gives her depth even while the lamp behind her is bright. The change in light across the cloth follows her position. It approximates the soft occlusion of a nearby lamp.

## Under the eaves

A small telescope faces the bay from the left dormer. The brass tube sits on its own tripod. The [instrument, books and lamp](../src/village/dormerRoom.ts) have depth so you can look past them on the way up the steps.

[Three small renders](../tools/rooms/eaves.py) fill the plaster behind the objects. An early version put a dark shape directly behind the tripod. We moved it aside and checked the view through the second window too. Turn the camera until the instrument crosses the decoration on the far wall. The lamp, the shelf and the books are separate pieces of the room.

The maps fit in one empty cell in the existing WebP. The side wall uses color and the two back walls share the alpha channel. Across the same 60 camera positions the trial kept the same draw count. It added 3,332 bytes to the High image and 1,008 bytes to Low. The browser loads one of the two files. If the transfer fails, the attic still has its solid walls and furniture.

## One last light

After the knock, lower the moon with **Home** or drag it back to the horizon. Let the keeper and Pip meet. As the camera draws out, watch the gap between the moon and the lighthouse.

A meteor crosses that gap in just under eight tenths of a second. The [sky shader](../src/sky/stars.ts) measures each view direction against a short arc on the celestial sphere. Every point of the flight has its own time of ignition. The head flares and goes dark. Light from each point in its wake fades in place. The same clouds that hide the stars dim the meteor.

The [cue](../src/sky/starTime.ts) waits for the camera to travel about four fifths of the way back. Holding the moon delays the retreat. Once the meteor appears it runs on the simulation clock, so a second drag can’t freeze it overhead. It happens once per homecoming. A deliberate look elsewhere can miss it. Reduced motion leaves the sky quiet.

The effect adds one time value to the existing sky pass. It needs no extra image, draw call or particle system.

## A test at the waterline

Beside the red loop, turn toward the striped gauge. One close look used to reveal two boulders merging, a dark notch in the paving and weed sticking out of the wrong rock. We set each stone against the sloping shelf, turned the smaller fragment along the pier and let the weed bend over the new edges.

The bright streaks on the old rocks came from a texture projected almost edge-on. [The new material](../src/terrain/rockpool.ts) weights each projection by the area it covers on the actual stone. Fine silt reaches higher into the hollows, and when the wet film thins, salt shows above the darker line of contact.

## What stays in the build

A flat end on a piece of the gate might only be visible when a reflection cuts through the seat underneath. We kept those surfaces. We removed buried faces from the dry hardware, unused vertices from the masonry and collapsed triangles from the turned fittings. We checked the resulting shadows on the road and in the reflected image.

The two lamps over the market only light surfaces below their own height. Both used to reserve an entire cube of shadow samples. Their [packer](../tools/village/lamps/pack.ts) fits the useful parts of those cubes together, including a margin for soft shadow edges. This frees one fifth of the storage for all five lights. We compared every retained depth value with the old layout before rebaking the final geometry.

When a browser can’t supply the preferred depth buffer, the water and final color pass can [share one temporary image](../src/fallbackColor.ts). Each still copies the scene at the moment it needs to. With both fallbacks active at 1920 × 1080, the saved image would occupy 7.91 MiB of RGBA8 storage.

## Two places where movement broke

At the first gate, white flecks already reached the top of the waterfall with the current. The reflections around them hurried ahead on a faster clock. We carried the pool’s [moving folds](../src/water/jet/torrent.ts) across the stone lip, then let the falling sheet gather speed. We measured how long a pattern took to cross a 14 cm strip there. In the earlier version our best match stayed one frame apart at 30 Hz. After the change it took two frames as the flow weakened. The foam at the foot of the fall still breaks up quickly. This measures motion in an image, separate from the water volume the simulation moves.

Pip had a similar problem of his own. After dropping the red loop he tried to reach a point behind him. He spun one way, then the other. We rounded the path and shortened the turn. A player spotted the next flaw in the comparison film. At the join with his ordinary walk, Pip came to a complete stop for three frames.

The [turn](../src/terrier/follow.ts) now carries him into his first stride. At the join one diagonal pair of feet is already supporting him as the other swings forward. A [regression test](../src/terrier/pose.test.ts) checks his speed, the turn of his head, how well his feet hold the stone and whether the rope stays in his mouth. It includes a second attempt after a flood.

## The pause beside the skiff

The sea had just risen high enough to lift the skiff. A delay of about a tenth of a second appeared on the first visit in Chrome on Windows. It survived a late pull, no pull, muted audio and a run with the mirrors switched off. Holding the hull with the pointer moved the delay all the way to the release.

That last clue led us to the [small pulse](../src/interaction/guide.css) around the boat. The cue appears just over a quarter second after flotation, or as soon as the hand lets go if it was held longer. The browser had to combine a conic mask and a soft shadow the first time they appeared together. Removing just one still left a visible pause. We tried two linear masks and a vector gradient. Both still hitched here.

We drew [two short arcs](../src/interaction/glint.svg) instead. The ends grow fainter in small steps. The line stays one pixel wide before it pulses. The site carries the drawing in the stylesheet and makes no further request. The signal target keeps its full circle and reduced motion stops the pulse. The boat, camera and tide run exactly as before.

In our local Chrome trials substituting the drawing in the earlier build, the longest interval between animation callbacks around the first cue was 6.1 ms with keyboard, mouse, emulated touch or no pull. The original mouse release reached 121.2 ms. These are short observations on one RTX 5070 Ti. To check a new device, use a fresh page for each trial. Compare a visit that leaves the skiff alone with one that grabs the hull as soon as it floats and holds it for two seconds. Restarting inside a page can miss this kind of delay.
