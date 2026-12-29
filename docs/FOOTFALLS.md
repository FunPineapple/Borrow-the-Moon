# What the keeper hears

## A flick of the moon

Raise the moon quickly, then hold it. The first sound follows your hand. Underneath, a low strain lingers while the sea catches up. After a few seconds the keeper puts a boot into a puddle. Now lower the moon. Listen for the same weight on the return.

[Inrush](../src/audio/voices.ts) pairs a stereo rush of air with [pressure in the stone](../src/audio/tidePull.ts). The rush enters 570 milliseconds into the clip, early enough to catch a short movement. A deliberate reversal brings that attack back over a 140-millisecond crossfade. The pressure continues through the turn. Let the moon sit still and both sounds die away. The [wash on the rocks](../src/audio/coast.ts) carries on.

A touch browser can wait until the first finger lifts before starting its audio clock. The [mixer](../src/audio/index.ts) remembers one recent pull during that wait. It forgets old movements so you don’t hear them all at once.

## A splash and two gulls

At the edge of the court, listen for the heel first. [Spray](../src/audio/boots.ts) follows 18 milliseconds later, cycling through three splashes. The [mixer](../src/audio/foley.ts) sets their strength from the depth under the boot. Further along the road, shallower landings have a different set of six water sounds.

When the keeper reaches the bell, pull until the clapper strikes. The first bird starts to call just before it leaves the stone coping. Listen for the rush of air underneath the bell and the lighter shuffle of feathers on the way back up. The other bird is a fraction late.

To hear it again after you’ve brought the pair home and returned the moon, open **? → Play from a checkpoint → Bell**.

## Two kinds of weight

In an early mix the wingbeats sounded like the keeper’s boots. Both made a short, hard tap. We gave each [wing](../src/audio/quill.ts) a broad pulse of air which drops in pitch as it passes. The two birds have different feathers and a different rhythm. The [first](../src/audio/gulls.ts) has two strong beats and the second has three diminishing ones. We timed the pulses to the fastest part of the [animated strokes](../src/sky/air/roost.ts) and added the sound travel time to the camera. The two calls fade into the distance. Reduced motion leaves out the takeoff and its sound.

Now try the **Sluice**. Open the gate and listen as the keeper steps onto the newly exposed paving. We [sample the water](../src/audio/ground.ts) at each heel when it lands. Wet granite softens the impact. Standing water deeper than four millimetres can add a splash. The damp mark that survives the last film of water no longer makes the boot splash. Listen again on a wooden stair. The tread catches differently there.

The keeper’s [whistle](../src/audio/call.ts) starts with a breath. Air pushed through a narrowing gap forms a single short note. The pitch wavers with the air pressure, then the tone breaks off and a little breath escapes. The keeper uses the same call to send Pip to the rope and to invite him over for a scratch.

## Listening from the shore

One set of boots sounded fine on the quiet quay. In the game, the player could barely hear the keeper by Pip’s red cord. Our listening copies had been turned up. Repeating the walk in Chrome at the ordinary game level told a different story. We measured all fourteen impacts on the way to the cord. Their median level had fallen by about 7 dB between builds 25 and 26. The surrounding sound barely changed.

The [mix](../src/audio/foley.ts) now gives the boots more weight out on the exposed road and eases them back on the approach to the houses. The [stone footsteps](../src/audio/boots.ts) vary by foot and pace. They skip the last three takes when picking the next one. A thin film of water dulls the grit under the heel. We listened to the full scene in stereo and then in a restricted mono range to check what survives without deep bass. That second listen approximates a small speaker.

## Inside the mix

Try it again with the sluice open. The open sea continues to move while the [sluice](../src/audio/outfall.ts) runs dry. The harbor wash comes from the simulation. The sluice adds the sound of water falling through an opening. At the last step, the wind softens into the air of the village. When the door opens, you may catch the quiet tap of a cup inside.

The [source index](SOUND-SOURCES.md) pairs every embedded clip with the prompt or prompts that supplied it. It also identifies the sounds we synthesize directly. Use the [editing guide](../tools/foley.md) to extract a WAV, try a different sound and check your changes.

In the hosted game, Inrush and Spray travel with the first download. The [loader](../src/audio/layers.ts) requests the remaining clips once the ordinary crossing starts. Synthesized contacts can play while the extra sounds are on their way. A footfall already in progress keeps its sound through the end of the step. The next one can use the new detail. The standalone edition contains the whole set.
