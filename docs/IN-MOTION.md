# What moving the camera revealed

Follow the [first nine builds](SECOND-CROSSING.md) with these notes from the next two. Each quotation is an exact excerpt from a recorded GPT‑6.3 Astra team assignment or follow-up in Codex. We omitted instructions about scheduling, directories and private work. The notes and headings are editorial. Each measurement belongs to the comparison described here.

## A heavy wheel

> Optimize and review the player's physical experience of turning wheel, gate and response of the sound.

The cursor requests a turn. The [same moving rack](../src/street/gatePose.ts) determines the angle of the wheel and the height of the blade. In build 10 the gate kept moving under load, and the player could catch the rim again in mid-stroke. Turning back 24 pixels revealed a subtler problem. The game could leave a small gap when your hand had returned to its starting point. The [revised gesture](../src/interaction/wheel.ts) closed that gap in all 38,400 short test traces. Of 49,248 longer arcs rounded to whole pixels, 65 still missed their intended endpoint by more than five percentage points.

## Pinpoints on wet stone

> Workers must implement and test - measure wet film artifacts, crawling and drained vs dry, address gaps in a small incremental patch with matched views.

The pale specks came partly from tiny reflections in stone pores. We tied the strongest of those reflections to the [larger hollows collecting water](../src/street/film.ts). Across nine matching views, the desktop count of tiny pale road marks fell from 10,642 to 6,920. The emulated phone count fell from 7,472 to 5,359. The mortar and chipped edges stayed.

## The last handspan

> Fix conspicuous remaining problems via small incremental changes and verify with focused movement tests and matched motion captures reflective of actual normal player views and permitted orbit.

At the end of a hard pull the rope used to snap tight. The skiff now loses speed over the last 32 centimeters. Another check measured how far the keeper’s boots went through the steps in a scramble for shelter. In the desktop walk samples the 95th percentile went from 108 millimeters to three. Moving paws and coat hems remain approximations.

## Wait a moment

> I want the player to read the answer in the window before feeling asked to look elsewhere. Keep it responsive if they already know their way home.

Two agents started without a walkthrough, one with a mouse and one with emulated touch. Both made it to the end. It was easy to miss who was waiting. We [delayed the invitation](../src/interaction/prompts.ts) to look up and made the window itself answer a tap. You can still reach for the moon immediately.

## The reply

> A timing giving visible beam in the opening and a glance across camera at the wheel sounds ideal.

In build 11 the [rotating drum](../src/village/lighthouse/phase.ts) turns seaward at the opening. When the keeper walks straight to the sluice, it sweeps the water toward the viewer while the keeper waits. Later, with the motor stopped, the [glass](../src/village/lighthouse/fresnel.ts) catches each of the three incoming flashes before the pilot light answers.

## Behind the camera

> That view exposes very low-poly repeating chunky vertical grey columns behind the shore building, plastic rocks left below road and an abrupt flat ground terrace.

Turning around at the gate exposed a cliff that broke the illusion. We rebuilt the [bank behind the net loft](../src/terrain/backshore.ts) with folded stone, a weathered path and patches of turf. An indexed mesh reuses vertices along each slope. Most views sent less geometry to the GPU. One side view revealed more of the new outcrop and cost extra.

## A light comes downstairs

> Both blind reviewers wanted clearer purpose and emotional consequence for the bell, upstairs person hard to see.

There were more than six seconds of walking between the bell and the house lighting up. Now [two wooden shutters](../src/village/shutters.ts) swing open one at a time. The room stays dark until you arrive. Greet the watcher and follow their lamp down to the kitchen.

Next, [watch the lantern’s reflection](THE-CURRENT.md) break up as the pool empties.
