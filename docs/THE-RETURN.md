# Until the rope goes taut

*Studio journal, builds 19–24. Selected exchanges from production appear in quotation blocks. We shortened the record, left the wording of the quoted passages intact and omitted scheduling, private file locations and working photographs. The [original commission](COMMISSION.md) and [player feedback](FOLLOW-UPS.md) are included separately.*

## A hand on the moon

**Player**

> Similarly, when the moon shifts the water level begins to change instantly.

A hand moving the moon has to move the light straight away. That same gesture can ask for a change in water level of 2.4 meters. The harbor mouth used to reach its maximum rate with just eleven centimeters of difference. One hard pull could take 18 cubic meters out of the outer water in the first sixtieth of a second.

**Direction to the water team**

> Keep moon, precursor sky/reflection/audio/incipient slope responsive; ease acceleration of actual body of water under changed gravity to give a perceptible onset ~0.2–0.45 s.

Try pulling all the way up and immediately pulling back down. There is very little time for the water at the keeper’s feet to move. The water farther out should already be responding.

The [flow model](../src/sim/flow.ts) keeps two extra numbers, the level just outside the mouth and its rate of change. It takes time to reach full speed. We also limit how far the outside level can run ahead of the harbor. Otherwise a quick reversal after a long drag has to undo several meters of invisible pressure before the boats react.

We played the same 350 ms mouse drag into build 22 and a copy with just the new offshore response. We recorded every simulation step in Chrome, starting at high tide with the gate shut. Both runs reached the same moon positions on the same frames. Here is what happened at the first crossing, measured from the press.

| Elapsed | Drop in build 22 | Drop with the new response |
|---|---:|---:|
| 0.20 s | 14.1 mm | 1.9 mm |
| 1.00 s | 31.6 cm | 23.0 cm |
| Time to fall 2 m | 4.82 s | 5.02 s |

The little waves on top continue to move. These figures describe the level underneath. A slower hand gives a different result. [Reversal tests](../src/sim/inertia.test.ts) exercise abrupt changes without relying on the playback of a movie.

We first spotted the change in a boot print. A test expected the keeper’s toe to leave a wet mark at tick 198. With the slower ebb the boot was still in the air. The heel came down a tick later. We now [watch the planted sole](../src/street/tread.test.ts), with a deadline for getting there. We still check that the heel stays clean and that the stairs do not pick up phantom prints from a boot walking above the road.

## The stone that vanished

The project owner stopped the moon partway and found an iron ring apparently floating on the waves. We lined up the ring, the keeper and the turn in the wall, then held the water within a few centimeters of the top of the stone. A passing wave could hide a slice of the wall even at a point where it should still be dry.

Tracking the height of the coping fixed the missing strip. Looking back from the opposite side on a narrow screen exposed a second problem. A thin black wedge appeared behind the brick. The shallow film of water was borrowing the color of the gap beyond it. We now [check how far the ray travelled](../src/water/glsl.ts) before accepting that color. Without a depth image, the fallback checks where the view ray passes the shoulder of the wall.

A useful reference was the bit of paving the player already liked. Six samples of that earlier crossing, covering both quality settings, survived the last change pixel for pixel.

## What holds a boat back

**Player**

> The boat should have some heft to it and take some time to kick into motion. We still want it to feel like it responds to the cursor though.

Watch the red float between the keeper and Pip. A hand can take up slack and lift a length of wet rope before a wooden boat has gathered much speed. The keeper braces, leans back and finds a fresh grip. The line can take a new order part way through.

For a close comparison we began each stroke over the projected center of the floating boat and dragged to the same point in 350 ms. The two starting points were six tenths of a screen pixel apart. After 200 ms the hull in build 22 had travelled 35.8 cm. In the working trial it had travelled 2.5 cm. Both measurements include a little sideways sway. The earlier version tied up after 1.87 seconds, the second after 2.97. Turning on the spot as he watched the boat made the keeper’s boots slide by a couple of centimeters. Planting them during the pull gave the rest of the movement something to work against.

**Sound direction**

> Check rapid reversals and reduced motion as well as avoiding noise at the critical first cue, and verify the mix in mono too.

When the rope went taut at the landing we heard the wood twice. The abrupt increase in tension triggered a creak at exactly the moment the boat met the berth. We kept the knock at contact and let the earlier creaks belong to the haul.

## The last few steps

**First-visit brief**

> Try the game on your own, using only the pictures and ordinary controls. See how far you get, and try to finish once. Feel free to follow your curiosity.

Two fresh GPT‑6.3 Astra sessions tried build 22 in Chrome. One used a mouse. The other used touch emulation. They saw screenshots from the running game and had no access to puzzle states or solutions. Both finished without opening Help. They could report what they inferred from the pictures. They could not judge continuous animation, sound or performance on a real handset.

**Mouse visit**

> I clicked door 13 as the house lit up (33–35), unsure if I’d caused that.

**Touch visit**

> The warm light spilling out to meet Pip at number 13 made the trip feel worthwhile (47–48). The keeper was still on the steps in the wide view (49–52).

The numbers refer to the pictures in each visit. The first report sent us back to the knocker. Nine millimeters of lift projected to less than half a pixel in the desktop view. We let the ring swing through 49 millimeters while keeping the strike on the same beat. Even now the movement is tiny in the narrowest view.

Both visitors noticed where the keeper stopped. Pip had reached the house. The keeper had only reached the fourth step. We followed the dog the rest of the way, put the keeper a pace to one side and checked the view through his moving sleeve. For a few frames his coat hid the light in the doorway. The last adjustments came down to the position of a wrist and which paving stone he stood on.

There are two ways to watch the ending. Stay with them at the door, or take the moon back out over the water and watch the street disappear.

## Work that stays out of the picture

**Engine brief**

> Seek rigorous exact culling (permanent back faces, per-pass camera cuts, structural occlusion incl roof and side closures) preserving all poses and shadows, reflection, all camera orbits, zoom and inspection.

A slate behind a roof in the main view can still put a shadow on a visible wall. A hidden shutter can still show up in a mirror. We checked the separate views before cutting away work. A simpler saving was behind the camera. Across 89 test views, stopping the water grid after its last potentially visible row cut the number of water triangles submitted by about 39% at high quality and 34% with emulated touch. Those percentages count triangles in that grid. Overall frame time also includes shading, reflections, the rest of the village and the browser.

**Finishing brief**

> Consider an ambitious but restrained optical pass that would make this image feel more like a real lens.

A still picture favored bright pinpoints on the far windows. In motion some winked out and came back as the camera turned. We played the same short turn against a higher-resolution rendering and checked the reflections separately. At a distance a little light now reaches the neighboring pixels. Close to the door we wanted the opposite, the small differences that let the brass stand out against the paint.
