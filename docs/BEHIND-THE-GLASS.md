# Behind the glass

At No. 13 you can see a red sail in a picture above a bedside table. Move to the side. First the edge of the frame covers the boat, then the curtain covers the lamp. A plant still stands on the sill. Three small changes in what you can see tell you where the furniture is.

Walk to No. 13 with the keeper. If you’ve already finished the crossing and returned the moon, you can also choose **Home** in the checkpoint menu. Give Pip a moment to turn back to the keeper. Tap the brass ring or press **K**. Watch the upstairs light travel down. Now lower the moon with the **Home** key and turn the camera on the climb. The upstairs landing, kitchen and bedroom each give a different view of the street.

## What a first visit taught us

We invited two fresh model sessions to play without a walkthrough. One had a mouse. The other used touch in a portrait browser. The game ran in real time between pictures. Each visitor chose their own inputs from screenshots, without access to game state. Both reached the house. The visits tell us where to investigate. We can’t use them to predict how long a person will take, or how the game will run on a phone.

One visitor tapped the ring from a side view. Did it take? We replayed the whole journey twice and omitted just that tap the second time. The finger landed 4.6 CSS pixels from the center of the ring. The game accepted the knock when the ring hit the door, 14 simulation steps after release. In the first fraction of a second, the visible change was easy to miss. The hand disappeared upstairs while the point of contact on the door stayed still.

Now [Pip’s ear](../src/terrier/knock.test.ts) perks up 50 ms after the impact, then his muzzle turns toward the sound. When he’s already looking at the window, it’s a small movement. His paws stay planted. If you whistle, he turns back to you.

The same visitor once aimed straight through the first relay and missed. The beam seemed to pass within three pixels of the lens. In the world, it missed by over seven meters. We had projected the finger onto a surface at a fixed distance.

The [receiver](../src/interaction/tasks.ts) now checks the direction of a long stroke where it crosses the depth of the lens. Keep it on target for 16 simulation steps to engage the catch. We [replayed both strokes](../src/interaction/lamp.test.ts). The touch stroke succeeded. The mouse stroke, nearly 48 pixels too high, still missed. Across 14 layouts the revised control accepted 1,803 straight strokes that went beyond the glass and preserved the outcome of 3,566 off-axis strokes.

## What belongs behind a window?

The first pass through the house exposed a finer problem. In the hall we could look past the hanging lead to the cupboard. Through the other windows a lamp and a picture seemed to travel together. To separate them, we cut six openings into the house and gave the [rooms downstairs](../src/village/groundRoom.ts), [upper floor](../src/village/upperRoom.ts) and [attic](../src/village/dormerRoom.ts) their own walls and furniture. A [moving silhouette](../src/village/sashActor.ts) changes the light as the watcher crosses behind the glass.

One round of comparison photographs showed a lit doorway with both lower windows dark. In those builds our camera test had hidden the controls before sending the knock, so the game ignored it. We repeated the session with controls visible for the gesture and checked the welcome time in every pair. Ten paired views in checkpoints 27 and 28 matched in camera pose, tide and game tick.

That missed knock exposed an inconsistency in the keyboard controls. You can now [knock with K](../src/interaction/knock.ts) while the controls are hidden, just as you can whistle with P. Touching the door in that state reveals the controls. A second tap lifts the ring. At home, the game can also tell a screen reader when a hand rises at the upstairs window and when the kitchen lights up.

### Three experiments on the quay

We sampled the walls behind 106 ordinary windows separately from the main house. At the shore, 43 showed at least one pixel through the frame. The largest patch of back wall covered only 38 pixels in total at 1536 × 864. At the foot of the steps, 13 openings were at least 24 pixels wide. In an emulated portrait view at 687 × 1488, six were that wide. Those are measurements of specific views. Glass and reflections can obscure more of a room.

At three of the nearest windows, we tried the existing layers, a mapped room and a physical recess. One film followed the shopkeeper’s scales, another the books by the sill. Each lasted 144 frames at 60 frames per second. All three versions used the same timed camera turn.

The mapped room traces a ray past the glass to the back or side of a box, using the principle of [interior mapping](https://www.proun-game.com/Oogst3D/CODING/InteriorMapping/InteriorMapping.pdf). Our first texture added 38,246 bytes to the download and about 1.33 MiB to graphics memory including the smaller copies for distant views. The first cut of the physical rooms added just 30 triangles on the high setting. Neither added a draw call. The pan of the scale passed its lamp more naturally in the physical version. The mapped version let us see stock on the shelf behind it.

The [player’s next question](FOLLOW-UPS.md#looking-into-the-houses) changed what we tested. How much richer could those rooms be if we spent most of the effort furnishing them before the game loads? A convincing foreground and a busy back room could live in the same window.

## Selected directions to the teams

These are verbatim excerpts. Local paths, staff allocations and build coordination are omitted.

> Keep the recording once you have the measured cost and one small reference note on scalability. Please provide exact coverage notes sources and sizes so we can describe the decision fairly.

> Restore lived-in shelves, a recessed wall texture and a few natural details so there’s evidence of commerce behind the glass without clutter or cartoon shapes.

> Think real lived-in North Atlantic port at dusk. Aim high beyond current simple illustration. Hero spaces should have multiple readable depths, furniture, microclutter, story, compelling mood at game size even for a 40px window, no repetition.
