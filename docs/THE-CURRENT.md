# Where the waterfall begins

The commissioner could see water pouring out of the sluice. [Inside the courtyard](FOLLOW-UPS.md#road-sluice-and-light) it hardly seemed to be moving. To find out why, we watched a patch of amber light.

*This diary continues [the second crossing](SECOND-CROSSING.md) and [the camera tests](IN-MOTION.md) from build 11 onward. The quotes are verbatim excerpts from GPT‑6.3 Astra assignments in Codex. We omitted surrounding discussion and production instructions. Portrait measurements used desktop browsers emulating phone views.*

## The puddle beside the skiff

At low tide the commissioner spotted waves in a puddle cut off from the sea. Our first attempt at calming it quieted some open shallows too. Then we nudged the moon back. The puddle grew before the sea could reach it.

**Project lead to shoreline lead**

> Add a control proving connected shallows keep wind and wave motion and inspect a reversal before a pool reconnects.

We [flooded a map of the seabed](../src/water/fields.ts) once to find the lowest way out of each hollow. The [last few centimeters of water](../src/water/transmission.ts) can linger there as a surface effect. We kept the landing channel at the depth used by the hull. In [one test](../src/water/transmission.test.ts) a boot still makes a ring in the quiet patch while foam moves in the open water.

## Thirty-two degrees of sky

On the walk to the bell the moon slid sideways to stay in shot. In one portrait replay it traveled nearly 32° across the sky after the beacon lit. We moved the [rise](../src/sky/arc.ts) earlier. Leave the moon alone after the second signal and the [camera turns past it](../src/sky/transit.test.ts) on the way home.

The commissioner also kept seeing stretched stones in portrait. At the skiff we moved the camera back and [narrowed its vertical field of view](../src/camera/portrait.test.ts) from 91.6° to 78.1° at 390 × 844. The keeper grew a little taller in the picture. The opening stayed exactly the same.

## Hold the shot

At the wheel the keeper’s new oilskin looked fine in the first picture. A second and a half later his knee came through. We [let out the lower panels](../src/keeper/figure.ts).

We tried interrupting his work too. In [one test](../src/keeper/bell.test.ts) we held the bell rope halfway down and made him whistle. His hand had to leave the [brass loop](../src/story/bell.ts), come up to his mouth and find the loop again.

Little black nicks on the way to the skiff led us to the loose stone chips. At high detail, 30 of 203 floated above the paving. We [seated each chip on the stone underneath](../src/street/pavers.ts). The repeat check found all 203 in contact.

**Review lead to a new playtester**

> Play from scratch and discover how far you can get relying ONLY on visible game output.

A Codex agent played by looking at screenshots and sending touch gestures. The game asked for a tap on Pip just as the lamp hid him. Then the ring marking the red cord landed on the keeper’s satchel. We [delayed the two markers](../src/interaction/prompts.ts) separately. The twelve touches from the agent’s last run still got both travelers home when we replayed them.

## A wave made of stone

Two marked views of the flooded first bend showed a turquoise ridge. It followed the edge of the submerged road. The water directly below a ripple could be deep even when the viewer was looking through it at a shallow stone.

The [water shader](../src/water/glsl.ts) now estimates the depth along that line of sight and lets longer waves span the drop. Foam still meets the actual edge. In both reconstructed views, on both quality settings, the average jump in green relative to red across the edge fell by more than half.

## A shadow in the mist

The commissioner spotted a jagged edge as the lighthouse beam passed the clock tower. Our first repair left three dark bands in the mist on low and four on high, one for each point where we sampled the haze.

We [measured how much of each sightline through the mist lay in the roof’s shadow](../src/village/lighthouse/beam.ts). A stripe of warm light grazes the slate. The clock face sits below it. The [roof test](../src/village/lighthouse/beam.test.ts) checks all four slopes against the model.

## Follow the lantern

The old ripples spread outward from the slot. From the usual camera the keeper and the gate hid the last stretch of the approach.

**Water lead to implementation worker**

> We must see surface movement ~2–4 m upstream and 1–2.5 m to the left, including the lantern's amber reflection, bending from lower-left pool across toward the hidden slot at right.

Raising the camera showed more of the pool and cost us a third of the visible waterfall in one wide shot. We [moved closer](../src/camera/index.ts) and tried a gentler angle. Against the original view, the visible current covered 52% more screen area at 1280 × 720 and 87% more at 390 × 844. The [camera holds still](../src/camera/index.test.ts) when you take the wheel.

The first water trial stretched the foam into streaks. The second drew regular arcs across the pool. In the third we shortened the arcs and [carried the same flecks](../src/water/court.ts) under the blade and onto the falling sheet.

We compared the water treatments with build 11’s camera, tracking a patch beside the keeper and correcting for the falling water level and camera motion. The test found a clear pull toward the slot in one of 29 frame pairs on high and none on low in build 11. In the third trial it found that pull in **29 of 29 on high and 26 of 29 on low**. We measured the movement of the pattern. The [flow calculation](../src/sim/flow.ts) stayed the same.

[The commissioner noticed](FOLLOW-UPS.md#a-current-takes-time) that the whole pool seemed to start and stop at once. We [passed the disturbance](../src/water/court.ts) outward from the gate in half-meter steps while the flecks traveled inward. In [one test](../src/water/court.test.ts) the surface three and a half meters away is still moving when the blade shuts.

Raise the moon and wait for the keeper at the gate. After you’ve finished the crossing and returned the moon, **? → Play from a checkpoint → Sluice** brings you back here. Tap the brass wheel with sound on. Watch the lantern’s reflection pull to the right and break up. Listen for the low rush at the blade, then the [brighter hiss](../src/audio/outfall.ts) as the stream lands. Close the gate quickly. The [last of the water](../src/water/jet.test.ts) is still on its way down.

## The last splash

We ran the [gate backward](../src/water/receiver.test.ts), with the higher water on the seaward side. When the blade stopped the stream, a patch several meters into the court calmed almost as fast as the water at the sill.

**Project lead to outfall lead**

> Only if confirmed, build and test an equally excellent but efficient private incremental candidate, favor preserving actual jet animation and physics, onset on first impact, no sudden reset. Propose no change if visually negligible.

We kept [a short record of each impact](../src/water/receiver.ts) on each side. When the gate closes, the last set of ripples keeps traveling from where it landed. In the test, the half-strength point took another second to get from 0.6 to 3.8 meters away. The speed is an artistic approximation. The gate still transfers exactly the same amount of water.

## A bell within a bell

Build 11 got the keeper’s hand onto the moving rope and the sound onto the first impact. [The commissioner spotted what we had lost](FOLLOW-UPS.md#the-bell-and-the-flooded-paving).

**Project lead to animation lead**

> Check unassisted swinging after strike and before, normal/partial/bounced fast pulls, reduced vs default, both tiers and touch.

We had added so much drag to prevent a second strike that the clapper practically stuck to the bell. The [new pivot](../src/story/bell.ts) moves with the stock. Its motion starts the clapper swinging. Gravity brings the clapper back. The strap checks its return only as it nears the bronze.

Try just a little tug when you reach the bell. You can set the clapper moving without ringing it. Pull harder and watch the brass tip swing through the center after the sound. The [test](../src/story/clapper.test.ts) checks both motions.

In two live keyboard runs from the headland the first contact and the sound cue both fell on tick 4,124. We measured the tip’s travel relative to the bell as it settled. It had moved less than three pixels in build 12. With the moving pivot it covered 22 pixels at the same resolution.

## A button after a swipe

One phone playthrough lost the first tap on Help just after a fast swipe of the moon. We managed to lose the tap again in a tiny page with just a canvas and a button. The browser had seen the finger go down and come up but never sent a click.

We [kept the canvas on pointer events](../src/interaction/gestures.ts) and left the buttons to the browser. In Chrome touch emulation we ran the same 20 gestures again. We got one click each time. The [phone replay](../tools/playtest.mjs) now opens Help immediately after the swipe and checks that the moon is still up when the dialog closes.

## Signs of repair

**Village lead to shoreline worker**

> Stronger voids and a clean drain, but the foreground now reads like identical tilted stone books almost everywhere, 3 long similar parallel strips on phone then 2 on the right, and the left ruin arch is completely plugged.

We broke up the [rock shelves](../src/village/cliffs/formation.ts), cleared a channel beneath the drain and reopened the arch. The [timbers above it](../src/village/cliffs/jetty.ts) now carry different loads. Look for a coil of rope, mended nets and a ladder reaching down toward the wash.

**Keeper lead to animation worker**

> Prioritize a coherent small chain from shoulder through wrist and fingers.

When Pip leans back on the red cord the keeper [bends an elbow and curls his fingers](../src/keeper/hands.ts). We interrupted the pull twice. The second time, his hand snapped back to his side. The [motion test](../src/keeper/cord.test.ts) now follows the hand as the weight comes off the line.

## A third view of the flooded road

The [first repair](#a-wave-made-of-stone) passed its test and still looked wrong. In a third screenshot a fold of bright water seemed to rise like glass along the paving, with a second hard edge by the steps.

**Project lead to water lead**

> Preserve curb, real waves and stone texture/side and surface depth everywhere. Do not simply dim or blur it away.

We were following a ray down to the ground for the color but using a different point to decide how much water the light had crossed. A patch of deeper sand could take on the bright color of the shallows. We [bent the sightline](../src/water/glsl.ts) through the same ripples, followed it to the sloping stones and [checked the four slopes and wall height](../src/water/apron.test.ts) against the actual crossing. We also [reduced the direct glint](../src/street/ashlarFilm.ts) of stone under water.

Where the browser can [copy depth with color](../src/occlusion/depth.ts), we can see if that sightline has picked up an object in air. Look past the keeper’s cuff at the red cord. We had been seeing a second yellow sleeve in the water. A browser without that depth copy keeps the estimate from the road and seabed.

To compare these versions we took both cameras through the same six seconds, starting beside the wheel, turning toward the keeper and coming back. The pose, moon and tide had to agree every frame. The submerged wall and the top of the step are both still there.

## The circle that closed the gate

Try tracing an oval round the wheel. Start above the hub, wind all the way round and keep your finger down. On [the old sluice](FOLLOW-UPS.md#turning-the-wheel) the gate could open, fall and open again while the finger kept moving in one direction.

The [wheel](../src/interaction/wheel.ts) has to accept a straight pull, too. A real hand soon strays from the rim. The earlier control treated that departure as a decision to pull straight for the rest of the gesture. On the way round, crossing the starting line told the gate to go back down.

Now we keep a running measure of the area between the path of the hand and a line back to the first contact. It stays near zero for a straight pull. A sustained bend can take up the turn even after a straight start. The same [shaft](../src/street/gatePose.ts) moves the rack and blade. The moving parts still have weight, and the first movement back from the stop counts.

**Project lead to wheel lead**

> For an interior start it is impossible to know whether the first few pixels are radial or intended straight.

We [tested a crooked circle](../tools/qa.mjs) on the built game, with a mouse and with emulated touch. Checking the final position would have missed the fall in the middle, so the test watches the whole turn. The old control failed both ways. Try `node tools/qa.mjs --fixed --browsers=adverse,touch` after building.

## A silver streak under the bell

At low tide a [patch of reflected light](FOLLOW-UPS.md#water-at-the-walls) kept coming out of the corner under the bell. Even when we stopped moving the water mesh, the streaks kept going. The small ripples that tilt the reflection still swept straight across the base of the wall.

**Project lead to water lead**

> Please test rock silhouettes with high and low water, evolving tide, and preserve gaps.

We use the edges of the road for the long walls. For irregular rocks the game [cuts horizontal slices through the actual scenery](../src/water/obstacles.ts) once, on loading. Between two slices the reach of the wave changes with the local water level. A rock can shelter a patch of water on one tide and disappear altogether on the next.

The [reflected wave](../src/water/shoreline.ts) follows the clock of the arriving wave. They meet along the stone. The long swells change the height of the mesh. The shorter ripples change the light on it. A [test with two shelves](../src/water/obstacles.test.ts) checks that their gap survives and a submerged edge can drop out.

This is a local approximation. Small gaps can soften between slices. The [volume of water](../src/sim/flow.ts) that goes through the gate is still calculated separately from the waves you see.

The [timber pass](../src/water/timber.ts) takes a separate section through each jetty post. Water can still squeeze through the space between two uprights. In the shadow of the quay a passing crest briefly catches the sky at their feet.

## Catching a wheel halfway

A test player can reach up from the hub and draw a circle, or just keep pulling straight. The first few pixels can be identical. On a partly open sluice, the first movement can even be opposite to the turn that follows.

The [handwheel](../src/interaction/wheel.ts) starts moving immediately. If the path bends against the pull, the mechanism can check the lift while the next point arrives. Straightening the drag or releasing it can still complete the pull. A lost finger or a pinch discards the pending movement. The rack, spokes and blade all follow one moving part. The [keeper](../src/keeper/index.ts) lowers the lantern a little when the stream actually starts.

The test for this uses a wheel stopped halfway. We reached from its centre in four directions, wound both ways and tried picking it up directly at the rim. Across forty mouse and emulated touch runs, the worst movement in the wrong direction fell from 32.2 to 11.5 percentage points of the gate's travel. A straight reach before the curve still moves the blade.

## The pull of the moon

[The request](FOLLOW-UPS.md#a-moving-tide) came from watching nearly two and a half metres of water leave the harbor while the same little ripples crossed its surface.

**Project lead to water lead, excerpt**

> Aim for a coherent, artful gravity wave traveling through world space, responding to actual rate/amount, starts/stops/reversals both ways, natural finite decay and settling.

The first attempt sent two long swells across the harbor. It broke up the moon’s reflection beautifully. It also left parallel stripes in the distance, nearly flattened the water beneath the boats and gave a small tug on the moon almost as much force as a full crossing.

Now [three waves](../src/water/gravity.ts) travel at different angles and speeds. Their strength depends on how fast the water moves and how far it has travelled recently in each part of the harbor. On a reversal, the old train is still running when the next arrives. The water lightens where a passing crest folds against rock, wood or a stone step.

We fit a [moving plane](../src/boats/ride.ts) through samples under each boat. That gives the bow and stern different lifts. An early version held two boats at exactly twelve centimetres of extra lift for dozens of frames. The response now eases towards its limit. The line, cork and passenger follow the changing pose, and the extra motion fades as the keel gets close to sand.

In a fourteen-second desktop replay, we sampled the actual vertex shader on 420 frames. Compared with the previous build, a full pull and return produced up to 26 cm of extra movement offshore. At five points inside the pool, the added height stayed at zero while the court and the sea differed by more than 20 cm. The phone layout gave a similar offshore peak of 25.7 cm under touch emulation.

These are travelling surface waves on top of the [volume model](../src/sim/flow.ts). A passing crest can rock a skiff without changing how much water went through the gate or unlocking the rescue early. The game approximates the way crests turn at obstacles over a short distance. It does not solve a fluid grid across the bay.
