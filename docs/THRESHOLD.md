# The Thirteenth Door

The playtest started at the water’s edge. The visitor slid the moon toward the town, saw the first few steps emerge and opened the sluice before the keeper got there. Then came a wrong turn. The visitor flooded the road again, closed the gate and drew off the sea. That left a full blue pool above a dry beach. Watching the two levels part made the gate make sense.

That wrong turn is still in the game.

## What the visitor tried next

These are excerpts from an independent GPT‑6.3 Astra playtest in Codex and the subsequent studio work. We left out logistics and shortened the exchanges. This was one mouse playthrough of build 13 using browser screenshots, with the clock paused between observations. The visitor had no walkthrough or access to the source. It was a useful test of discovery. It could tell us little about natural timing or sound.

**Review lead to first player**

> Experience it cold, using only what is visible in screenshots and ordinary mouse actions. Try to reach the end within the available time and follow anything you discover naturally afterward.

**Visitor, walking away from the sluice**

> Two numbered doors and another ruined doorway had me looking for a missing 13 or a secret.

Look at the net loft at the start. It’s number 12. There’s a second enamel plate on the opposite side of the pool, and an [empty spot with a rusty nail](../src/terrain/derelict/enamel.ts) on a house farther out. We put the missing number where the light comes on at the end.

At the shore, try the [forged ring](../src/terrain/pull.ts) at the loft. You can lift each ring as soon as it clears the water. Each lifts, then strikes the wood 14 ticks later. The [wooden knock](../src/audio/doors.ts) at each door has a different pitch. The quieter answer comes from across the bay in two beats.

On phones, pinch your fingers together to see both doors. Our first attempt at [pulling the camera away](../src/camera/index.ts) left the close end of the old orbit in place. While the finger kept moving, the keeper slid to one side and back again. We moved the start of the orbit with the lens and [tested the same slow drag](../src/camera/portrait.test.ts) in both directions.

## Catching a rope

**Visitor, approaching the bell**

> I started at the visible brass ring as the keeper arrived, before the prompt. The camera shifted and the keeper grasped the ring. The bell stayed upright and “Pull the bell rope.” persisted.

The visitor was 27 cm early. The new grip remembers that first pull through the last bit of the approach. The clapper still waits for the keeper’s hand. The first signal lamp can also catch an early drag toward the second lamp. A flood alarm cancels either grip so the keeper can reach the refuge. The ordinary orbit is still available away from the handles.

**Review lead to the implementation worker**

> Projected optic center within physical housing and deliberate movement toward next relay in 2D can transfer

When the sound comes, look across at the market. [The gulls](../src/sky/air/roost.ts) take off separately, 16 and 29 ticks after contact with the bronze. They share one draw. They receive light and shade but cast no reflections or shadows. We leave them out in reduced motion.

## Somebody upstairs

**Visitor, back from the crossing**

> I hoped to see the door open or the pair take a few steps toward the waiting person.

At Home, try tapping the figure upstairs. The keeper crouches to greet Pip. As the kitchen lights up, look for the person crossing the window. Return the moon. Listen for the hinge and watch the gap between the opening door and the street.

The figure [comes to the sill](../src/village/homecoming.ts) even if you skip the greeting. In that case, allow a little longer for the walk downstairs. Movement of the left and right feet, the keeper’s answering step and the sounds on the stone take their timing from the same crossing. Reverse the tide in the middle of the step and the figure can retreat. A whistle can interrupt the keeper. The first manual camera adjustment takes over from the pullback.

**Project lead to the homecoming team**

> Investigate physically plausible contact, broken light and grounded shadows extending from the actual figure at the door.

Even a built scene needs repeated visits. We found a sleeve changing color as it went through a narrow opening and a dark triangle of shin poking through the apron. One needed a [different calculation for the light](../src/village/answer.ts). The other needed an adjustment to the shape inside the dress.

When the water has taken the street back, try the crosshair. The first stretch of wet paving is empty. The moon is still yours.
