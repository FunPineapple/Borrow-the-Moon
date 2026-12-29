# After the bell

Stand by the rope. Find the brass number 13 across the water, then look one window to the left of the house. The bottles sit against a blue wall. Pull the rope and watch that wall as the keeper starts walking.

We wanted somebody to have heard the bell. We tried switching on the light 1.25 seconds after the strike. In a still taken from the steps, the bottles picked up just the right amount of amber. In the game the bell frame went straight across them.

Checkpoint 32 gave the keeper another four tenths of a second. That helped with the glow on the stone. The player noticed that the crossbar still covered the start of the change. We had been judging the end of the rise.

We tried adding one, one and a half and two seconds to the wait. We watched the opening throughout the change as the keeper and Pip walked on. In Checkpoint 33 the room starts warming 3.15 seconds after the clapper strikes. The bottles stand out against the lit wall half a second later. The walk and camera follow the same course as before.

## A signal from farther away

The earlier reply is smaller. One of the roof windows has a model ship. Finish sending the lighthouse signal. The loft lamp begins to rise 1.25 seconds after the lighthouse accepts the third flash. This one is already lit when you join at Bell. Both lamps stay on for the homecoming. The upstairs light at No. 13 still waits for a knock.

The [two timers](../src/village/chime.ts) run on simulation time. An unfinished pull leaves the room alone. In reduced motion the room changes once at the middle of the rise. The [tests](../src/village/chime.test.ts) include a strike without a rendered frame, a partial signal, a restart and a change of motion preference during the rise.

## One picture, two lights

We used the original models to render a reference with the lamplight and its bounce turned off. Cool skylight still reached the counter. We matched that appearance in the game by changing the colour and brightness of the existing picture and the stock in front of it. The glass halo follows the same control. For the glow on nearby stone, we [store two levels](../src/village/bellSpill.ts) for each affected vertex and update a single colour channel. Overlapping light from the rest of the street stays in place.

This is an approximation. The unlit room inherits its shadows from the warm picture, and no one walks into frame to light the lamp. Both changes fit inside the existing draws. They need no second picture of the dark room.

## Where did the other cup go?

The [original room studies](THE-OTHER-CUP.md) had matching porcelain on opposite sides of a door. The lantern in front of the tea table took up most of the difference between white china and cream wallpaper. In one of our best desktop views, removing the whole painting of that room changed the average brightness inside the opening by about three levels out of 255.

We put a cobalt pot next to the reader’s open book and pulled the little table forward. The willow pattern on the cup is blue on cream. On the pot those colours trade places. The handle can still disappear behind the sash from the end of the road.

We left the tea tray, spinning wheel and easel in the [art archive](../tools/rooms/README.md). Their windows still have real glazing and interior shapes. A larger tile now goes to the violin. We shifted its waist above the crossbar. We changed the view into the dormer to put the oilskin beside a boot, and let more blue light into the rooms with the pitcher and the rocking horse. From a phone-sized view some of the farther windows still read mainly as colour.

| Room artwork | Checkpoint 31 | Checkpoint 32 |
| --- | ---: | ---: |
| Furnished openings | 17 | 14 |
| With a separate nearer layer | 11 | 11 |
| High sheet, bytes | 153,560 | 151,252 |
| Low sheet, bytes | 54,244 | 53,670 |

Each visit loads one sheet. Its pixel dimensions and texture memory stay the same. These numbers cover the image alone. The game code for the lamps counts separately.

## Selected studio messages

The [player’s direction](FOLLOW-UPS.md) came after they tried the rooms. These are excerpts from the work that followed. File transfers and staffing instructions are omitted.

### Lead to the interior art team

> Identify which current images truly fail or are invisible desktop & touch, save strong cool tones, visibly replace or cut failed images, practical reprioritization without file bloat.

> If #40 cannot make the tea readable, remove #40 art as well and adapt #41 with a more visible profile against lamp (e.g., strong curved teapot and a cup). Try #56 replaced or staged for a readable silhouette, and #51 place near upper one-sided clear area above bar. Favor subtle realistic cool light with one familiar item in an otherwise mysterious room.

### Interior art directions

> Offer minimal atlas savings/reuse and how to cover 1 or 2 high-value switched scenes with a cold alternative at zero/low cost. Preserve all readable interiors.

> Find strongest and worst practical views and how much insert reads in them. Is a light/room change worthwhile for each?

> Investigate whether the projection center could simply move so the practical shows collar, draped chest silhouette etc or if the room is better retired. Compare ordinary and orbit, flag other considerations.

> Prepare an optional small code revision for a #41 study integrating the existing tea.py teapot and cup on a table or shelf supporting the armchair. Aim clearly familiar dark handle against lamp and tiny curved ceramic spout in or around projected u=.48–.58 v=.47–.57, at real-world scale.

The models, textures and room studies came from the game’s own sources. The lighting study suppressed the warm key and its reflected fill while preserving the cool sky, original models and lens. The final pot uses the same willow pattern as the cup with the glaze colors reversed. GPT‑6.3 Astra wrote the new placement code and added the pot and cup arrangement to the existing artwork.
