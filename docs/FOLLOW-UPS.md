# After the first crossing

These selected messages from the owner follow the [opening prompt](PROCESS.md#opening-prompt) in project order. The fenced blocks reproduce the recorded text, including the spelling and a trailing space entity. Some blocks are excerpts. The headings and notes between them are editorial. We omitted private details, footage, screenshots, review links and parts of the conversation.

## More to do on the way home

```text
It definitely looks awesome and the walking animation is really good! I don't think it's where it needs to be for it to win yet though. We need it to look as realistic as possible while still making sure it plays at a decent framerate. The buildings in the distance don't quite look realistic enough, even from a distance. I suspect the windows are part of that issue. The leftmost building at the start of the path also needs extra work. The experience also ends quite early, with only a couple clicks ever required. The wheel challenge doesn't respond well to click-dragging. After the wheel challenge, the player walks a long way before the final text appears asking the player to return the moon.

Continue until it becomes unambiguous from real life or until we reach the limits of what we can possibly achieve without a modified web browser or an unplayable experience, and add more meaning to this experience even though it'll likely mean deviating from the concept art. Create playable checkpoints along the way if you can.

We must push through and ensure every piece is immaculate.
```

## The production team

```text
I see that you're doing a lot of work yourself. Don't forget to use your managers (or create more as needed) to help you with tasks that can be done in parallel whenever you need.
```

```text
You don't need to limit the total subagent count to 40; just the number of active subagents.
```

## The moon and the lighthouse

```text
I notice in checkpoint 4 that the moon seems to kind of stick to the screen. It's worth integrating it into the sky some more to get it to look as realistic as possible.
```

```text
Some other things to look at are the lighthouse beam and if we can get anything else out of the moonlight. Don't interrupt any in-progress work for it though.
```

## The edges of the frame

```text
I love seeing these improvements! One thing worth noting in that video is there is a lot of geometry that looks low-detail / low-poly, mainly on the sides of the screen, to the left and right of those stairs, but especially on the bototm-left quadrant of that first frame. In either this checkpoint or the next make sure anything close to the camera looks detailed and realistic. Avoid compromising on other details to achieve this.
```

## Light, sky and the strand

```text
I spotted one bug which is that on the first light aiming mission, if you aim the beam in the water on the right side of the screen the beam can cut off rigidly and look weird. I also recommend looking at some potential enhancements:

- I don't feel like the moon has enough cosmic weight when moved. I feel like moving the moon should also affect the sky and the day/night cycle at least a little bit.&#x20;
- When the water level goes down, surfaces it touched don't necessarily look wetter than areas that the water never touched. We should investigate if we can give the appearance of extra water in those areas which could eventually dry out. Kind of like how waves at a beach make the sand wet.

Like before, don't interrupt any work for these extra improvements.
```

## The pool

```text
On the first challenge where you raise the moon and need to turn the wheel, the surrounding pool walls still uses low-poly masonry. Are we able to rough out those edges and add more texture to the tops of those bricks? I also notice that when dragging the wheel, the door can move independently while the wheel is being held by the cursor, which doesn't quite feel right. Continue with the other in-progress improvements too.
```

## Weight and wet stone

```text
I see a lot of light specks in the bricks and I think the intention was for those to be dry spots. It may help to make those fewer and larger so they don't look so ambiguous.

The wheel doesn't necessarily need to move precisely with the cursor. I just need the door to move with the wheel. What we have right now makes it feel too snappy and light. Try to make this more immersive while also keeping a good experience for the mobile users.
```

## Review and optimization

This excerpt omits an account update and the pause and resume logistics.

```text
To make sure work throughput translates to actual productivity, instruct team managers to use GPT-6.3 on **Extra High** when resuming or creating its workers. I've learned that Persistent mode applies to subagents and this may cause them to commit to very long-lasting tasks. Team managers should be the ones finding gaps and creating workers to fill them, so they should continue running in Persistent mode. Each team should also now recruit one optimization worker whose entire task is to look through its team's last submission and find ways to optimize it with very little regression. As long as a team is active, there should always be an optimization worker in Persistent mode finding ways to optimize the team's work. The team manager will be responsible for confirming the optimization and applying it through its workers, making sure its future work output is also optimized.
```

## The skiff at low water and the approach to the bell

```text
I notice that when the water's down on the part with the boat, the puddle seems to still have waves. It may be worth looking at these puddles in isolation of the rest of the water mechanics so it doesn't look like we simply clipped the water through the terrain to get the effect.

On the way to the bell, the moon appears to move in the sky to stay in frame. That's okay, but we need to make it feel more natural so no one notices the moon just slide over like that.

Don't work on these yourself directly, especially now that we have optimization workers; identify the managers responsible and instruct them to put it on their list.
```

## Phone camera

```text
The path looks very stretched in many of the portrait shots I've seen. Is this expected?
```

The later discussion about the production workstation and staffing is omitted.

## Road, sluice and light

Two private gameplay screenshots accompanied this report. The player indicated the seaward edge of the flooded first bend at two viewing angles.

```text
There's a little bit of a graphical issue with the water by the first crossing. I placed red shapes around it to make it easier to spot.

The water pouring out of the pool does look good but the water inside doesn't appear to rush out to form the waterfall; rather it appears like the waterfall just appears out of nowhere. We should investigate if we can adjust the fluid inside the pool to make it more clear how it's moving.

Lastly, as the lighthouse passes the clock tower, we see the light make a similar jagged transition that we saw with the first light puzzle a while back. It's okay for the lighthouse beam to pass the clock tower but if we do that, we should make it look more realistic.
```

## A current takes time

After comparing simultaneous browser captures from the old and revised pool, the player added this observation.

```text
It definitely looks good! I notice that the transitions in and out of the flow kind of change the entire pool at once, and if possible I'd like to have the gradual propagation you tend to see as flow stats transition.
```

## The bell and the flooded paving

A later screenshot showed two more places on the flooded road, beside the submerged curb and close to the wall by the wheel.

```text
It looks like the striker inside the bell doesn't move back and forth on its own. Instead, it stays rigid. This used to function on an earlier checkpoint. I'm also still seeing the bug with the underwater path.
```

## Seeing the road again

```text
That underwater path is looking much better! I noticed we've been at about half the usual subagent count for a while. Can you confirm that all relevant teams are running and that they each have an optimizer? I still think there's a lot we can do and I'm certainly not ready to wrap up just yet.
```

## The color of drying stone

```text
I like the effect of the wet spots on the path leading up to the pool, but it feels like it might be a little backwards. As it dries up, it seems like the darker spots grow, which seems odd to me. By the time it fully dries, it looks wetter than how it looked right when the water dropped below it. We are low on active subagent slots at the moment but this is something for the relevant team to look at as soon as their current work finishes.
```

## Water at the walls

A screenshot from Checkpoint 15 marked the corner of the quay just beside the bell.

```text
Here's a project for the water team (when they're ready). Waves can appear to originate from walls and other solid objects. I want to see if we can make these transitions look more natural and remove the appearance that the water just goes through solid matter.

It affects the other side of the path too, and the rocks in front of the wall on the right side. That screenshot is just the example I found right away
```

## Turning the wheel

```text
Worth mentioning that the wheel by the pool doesn't take circular cursor movements. I suspect a lot of players might try that
```

## A moving tide

```text
Once the water team finishes with all that, I want to have the moon position changes also create large waves / ripples in the water as the level rises and falls, kind of like an earthquake. It feels weird to have the water level change so dramatically very quickly and it moves exactly the same. Of course, this is a big task and it needs to look really good and realistic.
```

## A closer look at the village

The next two extracts cover the change in production teams. Discussion of the account and scheduling is omitted.

```text
Now that the various areas are looking really good, we may not need a dedicated team for the boats, etc. I want to merge a few teams that manage areas that oversee very specific areas and aren't really being challenged. Then, I want to fill that room with new teams focused on late-development tasks, like a post-processing team. I've increased the active subagent count to 64; confirm this is reflected on your end.
```

```text
I like this structure. Let's go ahead and resume development with the 12 teams and 7 optimizers. Feel free to scale up to 64 active subagents as needed. Let's keep pushing the limits and making playable checkpoints along the way. Continue to ensure we don't run out of RAM and end up crashing.

Some teams may have notes and works-in-progress from earlier. The inheriting teams should be given access if possible. Some teams like windows and ropes appear to have adopted an art direction that doesn't meet the realism standards we need. I hope that these larger teams will enable a more uniform style across the experience and allow managers to allocate their work in areas that are falling behind.

Optimizers should be encouraged to look into ambitious and creative optimizations. For example, we should look into culling away the entire backside of the village and other areas the camera won't see, now that we know the shape of the environment is pretty much set in place.
```

## When the tide changes twice

```text
The water in the pool can behave strangely during moon transitions, especially when transition happens during transitions. And when the pool water is at a higher level than the rest of the water, you can see underneath the water in a way that doesn't make physical sense. It's difficult to grab a screenshot of this, but it needs a lot of attention. It would also be acceptable to poke holes at the higher parts of the pool structure to explain water being drained out. I'm also beginning to suspect that water is not yet ready to be merged into environment and we should make it its own team again. Thoughts?
```

## Lantern light and the worn corner

Two screenshots showed the full pool beside a dry harbor and the stack of stones immediately to the left of the wheel.

```text
Looks much better! I do see some jagged lighting when the pool is filled. This issue is not apparent when the tide is high. I also see some opportunities to improve brick edges to give a more realistic and less low-poly feel, which I highlighted in the second screenshot
```

## The finish and the treads

```text
Loving these changes! How is post-processing doing? I haven't heard about their progress yet and figured I'd check up. We also have room for more workers (18 running right now) in case we have more tasks that can be parallelized
```

A blue rectangle in the next screenshot framed the three upper stones between the lantern and the left wheel post.

```text
I'm not a huge fan of the pattern on the top of these steps. Let's have masonry look at a more visually appealing alternative
```

## The weight of water

One pair of frames showed foam passing over the road and a wave cutting across the side wall by the wheel.

```text
The top ledge (pictured right) doesn't borrow the water physics improvements that the path has (pictured left / first). We should make sure that the waves interact realistically with these bricks as the tide rises or falls, and make sure waves don't clip through the bricks when the moon is set at an in-between.
```

```text
The animation of the keeper pulling the boat doesn't feel quite right. The boat should have some heft to it and take some time to kick into motion. We still want it to feel like it responds to the cursor though.
```

```text
Similarly, when the moon shifts the water level begins to change instantly. We did make improvements to the appearance of the water level's changes and they're great, but I do want there to be a little bit of a buffer while the whole body of water adjusts to the new gravitational forces at play while still keeping it responsive

I'm not a huge fan of the new brick texture. It still looks too much like a repeating pattern and it doesn't integrate well with the rest of the brick or the surrounding masonry. Let's keep that one out of the checkpoints and continue working on that
```

## The way in

A close view from the shore showed a patch of water spreading across the dry road. Another pair showed the outside of the sluice, first with the blade lifted, then with the blade down.

```text
Instead of this puddle forming from beneath the ground, I wonder if we can make the flow more clear that it's coming in from the sides
```

```text
There is a bit of a seam / height mismatch when the moon is at a halfway point and the gate is up. This doesn't appear to be just a shadow. On the right, I notice an issue similar to earlier by the island that we fixed where the waves appear to originate through the walls. Feel free to allow the water team more agents to help with all these tasks.
```

## The welcome

```text
The birds that fly away when we sound the bell should be given some sound effects, like the tweeting they might give when they're startled and the sound of wings flapping. Ensure the volume is proportionate and not disruptive
```

```text
The interior of the dog owner's house near the front door appears to terminate too early. Make sure it's set up to look convincing and realistic with the door open.
```

After comparing the five individual step blocks against the earlier flight at the wheel, the player chose the new stonework.

```text
That masonry looks awesome!
```

## Wings and steps

The player heard a mix of the bell, the birds and the keeper walking on the quay.

```text
Those wing beats sound a lot like the footsteps we have now. I think we should give the wing beats some more bass and a little more force. We should also separately revise the sounds that the keeper makes; the sounds he makes now sound a little too cartoony
```

The water comparison had four synchronized views. They showed a slow flood, six reversals, an open sluice and a closed one.

```text
I was able to view your water comparison. Looks good!
```

In the next playable build the keeper stood at the wheel, facing the pool. The marked image showed a line just outside the left wall and a patch by the steps on the far side. The second observation came from the boat landing.

```text
Some seam issues have re-emerged. Notice the turquois coloring at the highlighted areas. I also notice that as the tide lowers when the keeper has pulled the boat in, the rope will fully touch the ground before the tide actually finishes lowering, meaning that the rope falls faster than the tide
```

## What was audible on the crossing

The next build introduced the gulls’ calls and a new sound for the keeper’s boots. The water team was checking the marked views separately.

```text
I can't hear the keeper's footsteps at all in this checkpoint
```

```text
Hmm, I heard it on the way to the dog's red rope task but it was very faint
```

```text
The birds sound good. I think the #13 house needs more depth in its windows. The water depth bug is still in this checkpoint, but I assume it wasn't supposed to be fixed in this one yet
```

## Looking into the houses

The player asked how much detail we could bring to the other houses along the quay.

```text
Would cube mapping allow us to put much more detail in windows of all the buildings, or should we stick with what we're doing now?
```

We tested three shop windows with simple interior maps. The player asked us to take the idea further.

```text
Are you recommending that we don't pursue interior mapping? My thinking was that we could make highly decorative interiors using a swarm of workers and incur little cost at runtime, since we still have a considerable amount of resources. What are your thoughts?
```

The player also asked us to measure what the player pays for that detail and to give the outdoor workbenches the same attention as the hulls.

```text
Make sure to also measure the cost of these interiors compared to what we had previously
```

```text
Let's separately have a team running to add realism to all the props and stands outside in the village. The boat team did a really good job with the boats and I'd like to do the same thing to the props out in the village.
```

The owner played the first version with the new rooms and suggested a way for people along the quay to answer the keeper.

```text
I'll bet we can make some of these interiors look even more lifelike by picking a few to turn their lights on / off for specific events. For example, we should take an interior that is currently lit, have it turn off from the start, and then turn it on a second or two after the bell rings.

I notice that a few of the interiors are too dark to see. They may be worth replacing and excluding the respective image.
```

[After the bell](AFTER-THE-BELL.md) follows one light from the clapper to the counter and explains why three studies stayed out of the final sheets.

The player watched the first timed comparison and caught an obstruction early in the fade.

```text
It looks like part of the bell covers the light transition. We should add another second or two to wait for the keeper to walk past it some more and put the camera in a better spot
```

The owner noticed two things at the edges of the scene. The first was right beside the steps.

```text
The street lamps look a little out of place. Are those supposed to be light bulbs or a flame? What do you recommend doing about them, if anything?
```

The second came with a screenshot of the coast beyond the bell. The image is omitted.

```text
Some of the out-of-bounds terrain looks extremely out of place. They don't need to have a disproportionate level of detail but we should work on the boundaries a little more. Go ahead and spin up a team to work on that.
```

```text
You can also build a team to work on the lamps and any other props that still need work
```

The owner asked for a broader review. These two excerpts omit a sentence about usage and planning.

```text
I want to make sure that this project is the best it can be and worthy of the challenge prize. Anything that can be made to look better without much performance regression should be improved.
```

```text
Should we spin up some auditors? What do you recommend?
```

Two visitors played from the shore without a walkthrough. A separate group watched the same moments at different sizes. [The edge of the harbor](SHORE-LIGHTS.md) follows their observations into the next trials.

The next request concerned the seconds before the first drag.

```text
It also may be time to start thinking about how to present this project on a webpage to end users and how we can reduce latency by streaming late-game assets during gameplay etc. Maybe we can add a loading screen to replace the blank background that shows up during loading currently. We should also make sure that the quality settings are truly proportionate to the user's device.
```

The next two reports came from close inspection during the crossing. The reference image is omitted.

```text
Fog is clipping through the terrain on the left side
```

```text
It's possible for the camera movement animation to fall behind if you hold onto the wheel after the water finishes draining
```

[Before the first drag](ARRIVAL.md) covers the loading study, the wheel hold and the distant waterline.

The player also inspected the red cord landing. The marked screenshot is omitted.

```text
terrain on the right side of the red cord area clip around rocks and don't transition well. I circled a few examples
```

The next request concerned the view into the house and the last few seconds of the crossing.

```text
The shadows in the final house made more sense when the curtains were closed. I also noticed that on the top level, there is a railing in what looks like an empty room. Should we flesh out the interior and find another solution to explain the shadow (or even leave it as is) or should we bring back the curtains to the left side windows of the house?

Also add a shooting star in the sky to the zoom-out at the end. Make sure it looks realistic.
```

```text
Sounds like a plan. Make sure that all geometry and textures that can't be seen is removed
```

```text
It may still be worth keeping old interiors, textures or models for archival purposes, just make sure they're left out of the build if not in use
```

```text
Should we use rendered interior maps for the attic? We might be able to get more detail that way
```

A player noticed a change in the speed of the falling water and a sharp turn by the red cord. The annotated image is omitted.

```text
The top of this waterfall (see arrow) moves much faster than the rest of the pool. We have a really good animation inside the pool but it doesn't quite sync up perfectly yet.
```

```text
Pip makes a few unnatural turns during the red rope. We should try to make these turns look more realistic
```

```text
See if we can add more realism to the curtain and the clock
```

The player viewed an intermediate revision of Pip’s turn.

```text
It looks like after his last turn, he pauses before he starts walking again. We should smooth this out
```

[The light upstairs](HOME.md) covers the choices at No. 13, the ending, the rock shelf and the final turns at the cord.

## From a download to a first crossing

The player tried to open the extracted website directly from disk.

```text
It looks like the playable zip isn't loading in my browser when extracted. Does it still require a server? Are we able to compile it statically? Don't spin up any teams yet.
```

The following excerpt from the next brief omits the opening and closing lines about scheduling and team capacity.

```text
**New teams**

- Lighting: Focus on lighting, shadows, and the streetlamps for ultra photorealism. Needs an optimizer
- Packaging: Focus on a release build that doesn't require a server (can run on Cloudflare Pages) and maximize the benefits of deferring assets after load. Needs an optimizer; have them determine if compiling the project into WebAssembly could be any help too.
- Frontend: Build landing page concepts for the submission; no optimizer.
```

The [delivery guide](DELIVERY.md) covers the game. The remaining messages concern the separate web introduction. The Git checkout includes its editable files under `website/`. The game source ZIP omits them.

The maker compared the proposed title screens.

```text
I like how Lantern keeps the render full-screen, but I like how Folio shows some of the best key points. See if we can combine the best of both worlds. I also want to experiment with a timelapse lower down on the page that will show the progression of the graphics throughout the various checkpoints with an indicator showing total token usage at each checkpoint.
```

```text
I want the highlights to be immediately visible and cycle through automatically. Can we do that and make it look amazing?
```

A later version of the opening paired the harbor with a close view of the brass wheel and a picture of Pip in his boat. The maker wanted the earlier views from farther back.

```text
I liked the highlights that Folio used, like the ones that showed the low tide and the village. Can we put those in instead?
```

```text
For the part lower in the page with the sluice, replace that slider with a gif showing how it drains and refills since that's way more visually interesting. Keep the camera in that angle and trigger those events externally.
```
