# Prompts from the second crossing

These messages passed between the GPT‑6.3 Astra agents building Borrow the Moon in Codex. The first is a complete follow-up as recorded. The rest are contiguous excerpts, with scheduling, file assignments and surrounding discussion omitted. Each note below a quote describes the result.

## How late is it?

**Integration lead to sky team · complete follow-up**

> We progress to blue hour in later chapters (after keeper z=-22). Could you add optional number 'dusk' parameter to sky.update(time, direction,dusk=0) for clearer cooler/dimmer sky on descent into blue hour? Will ramp linearly 0..1 using story progress. Maintain atmosphere contrast, visibility and moon brightness. I'll adapt key, fill, horizon and environment.

The first pass cooled the clouds as the keeper walked. Later, moving the moon let the player change the light too.

## Strand the skiff twice

**Project lead to boat builder · excerpt**

> Read .haul 0..1 normalized line pull target from my player input, only allow movement if afloat. Preserve progress when grounded, autolock at >.94.

In the [refloating test](../src/boats/rescue.test.ts), Pip’s skiff gets 45% of the way in. We drain the harbor under it and pull as hard as possible. The haul stays at 45% until the skiff floats again.

## Look down at No. 12

**Project lead to doorway team · excerpt**

> Watch bottom left at the first frame, wet chipped founded stone, quality of fitted worn hardware and painted wood, seaweed/stones leaning too flat.

The [enamel number](../src/terrain/quayhouse/hungDoor.ts) hangs from a nail on a loop of wire. Below it, the steps use eleven individually chipped blocks. The [seaweed model](../src/terrain/quayhouse/gear-wrack.ts) samples each tread and riser so a strand can curl over a worn edge.

## Give the rooms depth

**Village lead to window builder · excerpt**

> Take window texture, fabric, tone, sash, lamp and interior depth toward real occupied windows at far and close distances. Maintain home light behavior timing, watcher visibility, room source metadata, palette and lit count.

The [rooms behind the windows](../src/village/windows.ts) put curtains, glass and furniture at different depths. A cutting grows in a terracotta pot in the right-hand window. The other window leaves room for the person watching.

## Let the sky catch up

**Project lead to lighting lead · excerpt**

> Moon must follow the hand immediately without lag, allow eased environmental settling and a gentle sense of scale.

The disc moves immediately. In the [twilight calculation](../src/sky/twilight.ts), 10% of the tide-driven shift follows the hand, 63% eases toward it and the last 27% follows the water at the keeper’s threshold. Returning the moon warms the horizon even at home.

## Listen for the weight of water

**Project lead to sound designer · excerpt**

> I want to feel gravity shifting at the first drag with no indication of a menu response.

The [strain in the moorings](../src/audio/tidePull.ts) builds from the movement of the moon and the sea. A pull against a full harbor sounds heavier than the same gesture at low water.

## Lose sight of the moon

**First-visit lead to mouse reviewer · excerpt**

> Discover how to play and try to reach an ending. Save visual evidence and concise first impressions, discovery times, confusions, failures and what felt convincing or fake near and far.

In a browser test, a Codex agent hauled in the skiff with the moon out of frame. The keeper was in plain sight. The [recovery button](../src/interaction/prompts.ts) said “Find the keeper.” It now says “Show the moon” in that situation.

## Hold the light steady

**Project lead to shore team · excerpt**

> Give the player the ability to see the sand and paving dry under the same light.

On the [road](../src/street/film.ts), the outer edges of the stones lose their shine first. Water stays in the mortar and in low spots. On the beach, the reflective film disappears while a darker damp patch remains.

## Stop the wheel

**Test lead to browser reviewer · excerpt**

> Implement high-confidence automated browser compatibility checks for the wheel vs gate synchronization across Chrome, Edge, Firefox and WebKit.

At 240 Hz, four frames can fit inside one step of the water simulation. In a [test between ticks](../src/water/jet.test.ts) we snap the gate from 89% to 2% open between steps. The stream thins at the blade immediately. Water already in the air keeps following its original arc.

## How soon can I drag the moon?

**Project lead to startup team · excerpt**

> Check Firefox readiness especially shader link and initial responsiveness.

The ropes and mooring posts [share a shader program](../src/shared-surfaces.test.ts). Roof slate, seaweed and growth on the gate share another. That saved three programs. In two isolated Firefox comparisons at a simulated 25 Mbps, the first drag registered more than half a second sooner each time. Both results, 8.23 and 10.38 seconds, missed our five-second target.

## A fold in the waterfall

**Project lead to sluice team · excerpt**

> I saw one remaining physical crease after gate opens.

As the court emptied, water that had left the gate 88 milliseconds earlier could sit above the falling waterline. In one close view a row of the stream folded backward in 22 of 435 samples. We [lowered the crest at the lip](../src/water/jet/torrent.ts) with the pool. The same check found zero folds in that row.

## Where did the lamplight go?

**Project lead to road lighting team · excerpt**

> I see a milky near-white ribbon of seemingly identical reflectance on the middle/far path when it's just exposed to the moon, unlike the richer foreground.

We switched off one bright highlight in a test. The warm reflection of the lantern was already there, hidden in the glare beside the skiff. The [wet stones](../src/street/film.ts) now catch the moon at different angles along their worn edges.

## Past the bell post

**Project lead to camera team · excerpt**

> Does the bell cross the face during the dolly past on r5?

Yes. In a 390 × 844 replay of the fifth camera trial the bell frame hid a marker on the keeper’s face for just over a second. We [stepped the camera to the right](../src/camera/track.ts) and [tested the sightlines](../src/camera/belfry.test.ts). On the same walk the face marker stayed clear. A point on Pip’s head still passed behind the post for three quarters of a second.

## After the clapper

**Project lead to sound team · excerpt**

> I hear a repeated grainy rustling cadence over the footsteps. Is this the oilskin or foot material?

In four seconds of the walk home we counted nine boot strikes and nine brushes of the coat. Removing Pip’s paws from the mix left the scratch. Taking out the coat silenced it. The [free sleeve](../src/audio/foley.ts) now brushes more loudly than the arm carrying the lantern.
