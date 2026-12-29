# Making Borrow the Moon

The first crossing ended at the upstairs window. [Read the follow-up prompts](FOLLOW-UPS.md) to see why the keeper went back for Pip and how the physical details changed. [The second crossing](SECOND-CROSSING.md) traces the first nine playable builds. [Studio messages](DISPATCHES.md) pair the requests for those changes with the resulting work. [What moving the camera revealed](IN-MOTION.md) follows the wheel, the rocks behind the starting house and the last light on the island. [Where the waterfall begins](THE-CURRENT.md) traces a current by the light of the keeper’s lantern. [How a stone dries](AFTERGLOW.md) uses that same light to track down a backwards-looking reflection. [The Thirteenth Door](THRESHOLD.md) follows a first visitor’s choices from a wrong turn at the sluice to a light in the kitchen.

[Until the rope goes taut](THE-RETURN.md) follows two first visits to the island, a ring that appeared to float and the last few steps to the blue door.

[From the curb to the kitchen](AT-THE-DOOR.md) follows a trickle through a joint in the paving, a bright line in the sea and a sightline through the blue door. [What the keeper hears](FOOTFALLS.md) pairs the gulls’ takeoff with the bell and revisits the sound of a step after an in-game listening test.

[Behind the glass](BEHIND-THE-GLASS.md) follows a knock in a first visit, an apparent miss with a signal lamp and a question about the rooms above the quay. [The other cup](THE-OTHER-CUP.md) shows how a team built 17 workshops and domestic rooms and how we weighed the detail against its cost.

[Working quay](QUAYSIDE.md) follows the rope from a corner of the awning down to the wood. The outdoor crew rebuilt the fishing gear on both sides of the stairs and tracked a floating wheel to a reflection on the stone.

[After the bell](AFTER-THE-BELL.md) tells how a piece of wood hid a light coming on, and how the team found a better place for the teapot. It includes selected directions for the room artists.

[The edge of the harbor](SHORE-LIGHTS.md) follows the lights and the rocks at the far end of the crossing. Two visitors try the journey without a walkthrough.

[Before the first drag](ARRIVAL.md) describes how we measured startup, protected the first gesture and decided what an arriving player could see.

[The light upstairs](HOME.md) follows the clock, the telescope and the last light in the sky. It also looks at Pip’s turn and the current above the waterfall.

[Inrush](#inrush) follows a long swipe that made no sound and a short flick that ended before the rush reached its peak.

## How to read the record

Start with the [opening prompt](#opening-prompt) and its [commission](COMMISSION.md). The commission records the original goals, contest references and working arrangements. Later [requests from the owner](FOLLOW-UPS.md) changed the scope of the crossing and the size of the team. The [manager assignments](STUDIO.md) and [studio messages](DISPATCHES.md) show how the teams responded.

These are historical documents. Paths in the messages refer to the workspace at the time. The concept image, research, working notes, screenshots and repeated exchanges are omitted. For the current build steps and license, see the [repository guide](../README.md). The [credits](CREDITS.md) cover the art, survey data and sound. The [sound sources](SOUND-SOURCES.md) include the original prompts for the effects used in the crossing.

## Opening prompt

The opening message as recorded in the project log, including the trailing backslashes. Its reference to `BUILD.md` points to the brief preserved here as [COMMISSION.md](COMMISSION.md).

```text
Read "output/Borrow the Moon/BUILD.md" in its entirety\
and execute it as your governing project brief.\
\
I explicitly authorize you to spawn manager subagents,\
and authorize those managers to spawn their own\
implementation subagents.\
\
Respect my existing 40-subagent concurrency limit.\
Use overlapping production waves and maximize useful\
parallelism throughout development.\
\
You have creative and technical autonomy within the\
brief. Continue through implementation, visual refinement,\
testing and release preparation. Do not stop at planning\
or an initial prototype.\
\
Make this something worthy of winning.
```

## The first crossing · December 25, 2026

GPT-6.3 Astra in Codex directed the project, wrote the source, generated the geometry and materials, tested the browser build and prepared the local release. The project owner supplied the brief and a low-tide concept image. The image was studied for composition and omitted from redistribution. The harbor is a real-time 3D scene. The illustrated loading page uses original vector artwork. The team built the [window interiors](../tools/rooms/README.md) in Blender and rendered them into texture sheets. No generation service runs in the browser.

This account summarizes the work. Block quotes below reproduce selected production messages. We omitted local user paths, raw tool output, duplicate exchanges and private working notes.

1. We opened the concept and fixed a 44° vertical field of view, a camera 4.8 m above datum and a street running toward negative Z. We gave the court a 1.14 m overflow sill, with a lower gate at its near corner.
2. A runtime team proved nested delegation, then brought up a Three.js blockout with real inputs. The first two Chrome ebb cycles exposed a flaw in the temporary storage rule. Closing the gate made an empty court fill from nowhere. The volume model had to withstand that exact sequence.
3. Work overlapped across hydraulics, terrain, sky, water, village, masonry, boats, keeper, journey, controls and sound. Each manager reviewed a bounded implementation task. The test team prepared a second set of browser runs.

## Manager dispatches

Selected instructions from the project lead to the first managers. These describe assignments. Some work later changed hands, as the [playtest notes](#what-changed-after-playtesting) explain.

### Runtime

> You manage runtime and integration for Borrow the Moon. I authorize and instruct you to spawn up to 2 implementation subagents within your allowance now. First immediately spawn a leaf to bootstrap borrow-the-moon/ TypeScript Vite Three.js static project, npm lock, build/test/preview scripts, no absolute paths. Tell workers to implement and test directly, no further agents, exclusive files. Second leaf can own renderer/shadow/performance setup. Read output/Borrow the Moon/BUILD.md. You own all shared entry points, manifest and src/api.ts, main, composing our modules into live fixed-step experience. Verify artifacts and running build, return files, evidence, defects and cost. Request extra slots before expanding. Keep private. I will send coordinate/API contract in a moment. Log your worker assignments and actual prompts to private/runtime.md.

### Hydraulics

> You manage hydraulics and simulation verification. I authorize and instruct you to spawn up to 2 implementation subagents now. Delegate conservative flow and numerical test/replay suite to leaves in borrow-the-moon/src/sim/ and tests/sim* respectively, you integrate src/sim/index.ts. Tell workers implement & test directly, bounded exclusive files, no further agents. Read output/Borrow the Moon/BUILD.md. Contract in private/contract.md coming momentarily, src/api.ts from runtime. Verify closed-gate matched histories, reversal, leak bounds, fixed-step replays, report tests, files, limitations. Keep private, request capacity before expanding. Save worker prompts in private/hydraulics.md.

### Water

> Manage water rendering, surf and wet surfaces. I authorize and instruct you to spawn up to 3 implementation subagents now for optical shader/reflections, foam/wash/current, and wet road material. All work exclusive in borrow-the-moon/src/water/ including your index.ts. Read private/contract.md + BUILD.md and view reference PNG as directed there. Implement/test directly with leaf workers, bounded files per worker, no further agents. Target spectacular painterly realism, robust planar reflection or stable projected lights, avoid opaque water, moving mirrored moon/sparkle, reflected sky, glittering street lamps, shore, boats and lantern. Coordinate with street and sky and hydraulics. Verify merged result in real captures. Report evidence/defects/cost, ask before expanding, keep private, log assignments/prompts in private/water.md.

### Street

> Manage drowned street & foreground hero assets. I authorize and instruct you to spawn 3 implementation subagents now. Delegate foreground hero arch/door/chains/dressing, road paving with beveled individual stones and shader liaison to water, court gate/wheel, all exclusive files in borrow-the-moon/src/street/. You integrate index.ts and build shoreline ruins/arches. Read private/contract.md & BUILD.md and view PNG therein, high craft matched frame is essential. Workers implement and test directly, no further agents. Coordinate water, layout, journey. Verify against real captures including wheel legibility. Report evidence, defects, cost, keep private, request capacity before expanding, log worker prompts private/street.md.

### Lighting

> Manage sky and lighting. I authorize and instruct you to spawn up to 2 implementation subagents now, for spectacular physically detailed ivory cratered moon with glow and cinematic procedural broken mauve cloud sky. Own exclusive borrow-the-moon/src/sky/ including index.ts and scene lighting/fog. Read private/contract.md + BUILD.md and look closely at reference, match colors, size and dramatic composition of clouds. Ensure sky reflects, tone and brightness for other materials. Coordinate with camera, interaction, water. Workers implement/test directly, stick to files, no further agents. Verify merged build in captures. Keep private, report evidence/cost/defects, log prompts private/sky.md, request before expanding.

### Keeper

> Manage keeper and animation. I authorize and instruct you to spawn 2 implementation subagents now for (1) highly crafted rigged organic figure/hood/mustard folds, worn leather satchel, hand, boot, (2) detailed hurricane lantern and glow/light/spill. You own index.ts rig animation, gait, gaze and weight transfer in exclusive borrow-the-moon/src/keeper/. Read private/contract.md & BUILD.md, inspect PNG therein. Make silhouette human and gorgeous at 190px height. Workers implement/test directly exclusive files, stay in scope, no further agents. Coordinate journey. Verify merged actual captures. Return files, evidence, cost, defects. Ask before expanding. Keep private, log worker prompts in private/keeper.md.

### Journey

> Manage journey, storytelling and walkability. I authorize and instruct you to spawn 1 implementation subagent now, to build deterministic route and reversal/retreat tests in borrow-the-moon/tests/journey*; you own borrow-the-moon/src/journey/ index.ts walking, gait state and safety. Read private/contract.md, BUILD.md. Coordinate immediately with layout, hydraulics, keeper, camera. Ensure playable pacing, emotionally readable hesitation, prompt arrival, physical speed, real retreat, reset. Workers implement/test directly in scope, no descendants. Verify reversals and full journey, report evidence, cost, defects, keep private. Request before expanding. Log worker prompt private/journey.md.

## What changed after playtesting

- The provisional slider failed the closed-gate test. The completed solver now moves volume between the connected harbor reaches and the court. Incoming pressure can reverse the flow through a partly open gate.
- Several queued workers produced no artifacts. The hydraulics team took over the shared elevations and later the street, and the QA team took the camera. The lead authored the reflection, refraction and shoreline shaders. The surf team added the jet. We reused teams for masonry and a second pass on materials.
- The first grounding test let a transom clip through the bed. Testing rendered vertices revealed the miss. Adding two more stations brought each hull to 21. The first near-bank layout made all three boats appear stranded on one dry island. We opened tidal channels between the moorings.
- Early solid refuges hid the bend. We narrowed the supports and opened the space below the treads. The escape tests then caught a hanging heel on steep steps. Shortening the stance on steep ground brought the foot back onto the surface.
- A mirrored camera with a changing viewport allocated new textures as the keeper walked. The final court reflection updates its projection inside a fixed allocation. The rendering team also warmed both the screen and offscreen shader paths.
- In a cold browser review the tester found help, moved the moon and clicked the wheel without a walkthrough. The crossing after the gate felt long. We retained a walking pace and made a short reversal film and a separate uncut homecoming.

### Selected follow-ups

> See private/ocean-low.png and ocean-high.png from live with my water. Fore door reads flat and chalky, needs seaweed, pronounced masonry and hardware bevel, occlusion, barnacles and hand dressed rope/cargo or trap.

> Please enrich weathering and gunnels, add hand details on hull like iron bands, ropes, oarlocks, tangles and cargo, darker trim per reference.

> Yes, taper and recess steps to read as slim insubstantial broken mooring posts, boost route continuity.

> Need a quality pass on reverse orbit looking back at door. Ensure stepped shore backing arch extended to seabed, surrounding coastline extends toward horizon, believable dark crags and distant islands filling backdrop as needed for orbit +0.6.

The quoted follow-ups are excerpts. Working screenshots mentioned by internal relative names are omitted. See [studio dispatches](STUDIO.md) for worker assignments and [capture instructions](CAPTURE.md) to generate equivalent frames.

## Release review

An independent geometry check found a 25 mm gap at the joint between the wall and the sluice jamb at one sampled elevation. Lengthening the return wall by 50 mm overlapped the two pieces and closed the gap. Run `node --import tsx tools/wallcheck.mjs` to repeat the check over 85 elevations per side. It tests projected gaps, blade travel and the hydraulic limits. We also clamped reflection textures to at least one pixel along each axis to protect extremely narrow resize transitions.

With the finished lantern and automatic tracking enabled, the independent browser reviewer completed the walk, saw the upstairs reply and flooded the street again. At that stage a clean build from the source ZIP matched every emitted file. That archive included the generated maps. This repository keeps the [recipes](ART.md#rebuilding-the-artwork) for those maps.

## The light under the hood

Look at the quay lamp from the steps. A thin jet should be visible through the glass, with a dark iron rib crossing it. In an earlier version a pale cloud hung in front of the metal. Part of the trouble was in the material assignment. The finish was being selected before the color that marked each fitting was known. The [village renderer](../src/village/batch.ts) now puts the dense glow behind the iron and leaves just a little warm haze in front. The keeper’s [oil lantern](../src/keeper/lantern.ts) catches a second, much weaker reflection on its curved side.

At low tide, look at the patch of wet pavement at the keeper’s feet. The brightest line of moonlight used to run through his shadow. The [wet surface](../src/street/film.ts) now uses the same filtered shadow as the surrounding road. The reflection of the hand lantern can still reach that stone.

We compared 112 matching views across two graphics settings. Draw counts and triangle counts held steady. In two sweeps with the order reversed on a single desktop GPU, median paired GPU time shifted by less than 0.01 ms on either setting. In the costliest individual view the median rose by about 0.1 ms. The comparison isolated the lighting changes. The [performance guide](../tools/perf.md) describes how to measure the complete crossing.

## Making the first step cheaper

A visitor extracted the website ZIP, opened the first HTML file and got stuck. The split site relies on a browser loading separate modules and maps over HTTP. The [offline builder](../tools/build-offline.mjs) now wraps the same game in one file with both map sets, the worker, audio and notices. To build either edition, see [Two ways to play](DELIVERY.md).

We tried moving some of the work to WebAssembly. A small local prototype made the same visibility tables as the JavaScript version for 1,247,610 triangles on High and 591,919 on Low. In six paired first runs per setting on one desktop CPU it saved a median 4.34 ms on High and 5.94 ms on Low. It also needed up to 6.25 MiB of scratch space. A restart reuses those tables. We kept the JavaScript implementation.

The bigger gain came from the shape of the data. Adjacent lunar samples tend to agree. The [packer](../tools/packMaps.ts) records the differences from nearby values, compresses the two channels and checks every byte after decoding. It uses a separate predictor for the shadow values baked onto the village. The browser can still ask for the original map if it cannot unpack the stream. Keeping both representations adds about 794 kB to the hosted folder. Each normal visit requests only one form for one graphics setting.

For the ordinary crossing, [the sound layers](../src/audio/layers.ts) request extra recorded detail after the game appears. A direct link to the bell can begin with a wingbeat, so a bookmark asks for those sounds earlier. When a test held that request open forever, the first attempt left the page waiting. The request now shares the ordinary loading deadline. A synthesized sound can play while the extra recording is missing.

We compared this loading strategy against checkpoint 37 before integrating the lighting changes. With an empty browser cache, a simulated 8 Mbps downlink, 110 ms latency and a fresh Chrome process per visit, the mean time to play on High went from 5.69 to 5.22 seconds. This was a small trial with two runs per version, alternating which went first. The loopback server compressed text and sent binary assets as stored. The result depended on connection speed, shader compilation and compression. We saw no consistent advantage with a fast connection and a cold graphics cache.

## A street through time

The optional introduction borrows its full-window composition from one design and the three views from another. Each highlight shows a real view of the crossing. A comparison farther down the page began as two stills with a divider. To show the current at the gate we kept the same camera and drove the game from outside it. The [matched stills](CAPTURE.md) and their inspection view remain useful for comparing water levels at rest.

For the development time-lapse we opened the archived builds again. A single distant view made some of the most expensive changes to the village nearly invisible. So the film moves in sections, from the wide shore to the gate, the skiff, the quay and finally the house. Some adjacent checkpoints look identical in a particular view. A change in timing, sound or startup can leave the still picture untouched.

The token display counts input and output recorded by the game conversation and its linked teams up to each checkpoint. We used the recorded modification time of that checkpoint’s compiled entry page as the cutoff. We checked each cumulative figure by separately adding the token counts for individual responses. Repeated reports of the same running count contribute nothing. Cached input forms part of the input total. Reusing earlier context can make it a large share of the number on screen. Only the totals and their explanation go into the introduction.

The maker used Codex on Pro 500. Three global usage resets were issued during development. No API was used. To put the scale of the work in context, the time-lapse applies published API rates to the recorded usage. It separates cached input, uncached input and output. You can expand the estimate at any checkpoint to see the arithmetic.

The Git checkout keeps the editable introduction and its aggregate figures in `website/`. The game source ZIP omits that separate page and its historical images. The [delivery guide](DELIVERY.md) explains how the two fit together.

## Inrush

Try a short flick of the moon. When the keeper reaches the puddle, pull it back. Those two gestures became our listening test for checkpoint 41. The excerpts below reproduce the owner’s words in order.

> Spin up an agent or team of agents to create ambient sounds and improve sounds that might be weak / outdated. A lot of entries have good sound and it could really help us with immersion

> I actually prefer the procedural water sounds. The rest seem like good improvements, including the sound of the water exiting the sluice.

We kept the [shore wash](../src/audio/coast.ts) procedural. At the sluice, listen for two places where the water makes a sound. There’s a low rush under the blade and a brighter splash where the falling sheet hits the pool. Close the gate while the water is running. The last of the [water in flight](../src/audio/outfall.ts) still lands.

> I found a bug. Sometimes, the moon doesn't make a sound at all, like on the first movement or after the keeper reaches the puddle. The second movement seems to be quieter, but I could just be mistaken.

We caught a silent first swipe in Chrome with touch input emulated. The moon moved and the tide fell while the browser kept the audio clock stopped until release. The [mixer](../src/audio/index.ts) now remembers one recent pull while it waits. It also follows the pointer between frames, so it can catch a quick trip out and back even when the moon ends up where it started. [Gesture tests](../src/audio/moon-unlock.test.ts) cover the first touch, the first keypress and the return after a wet footstep.

> Add short flicks to your comparisons.

A flick could be over by the time the loudest part of the rush arrived. We started [Inrush](../src/audio/voices.ts) 570 milliseconds into the recording and brought its first breath forward in the mix. We also brought the two directions closer in level. On a deliberate reversal the rush crossfades over 140 milliseconds while the [low pressure sound](../src/audio/tidePull.ts) continues underneath.

> The revised Inrush is great. Let's implement these changes.

We kept the revised Inrush for the moon and Spray for the keeper’s boots at the puddle. The [footstep mixer](../src/audio/foley.ts) lets the heel land first. Eighteen milliseconds later you hear one of three splashes, with its strength set by the water under that foot.

## Homeward

> Hmm, look at the cover film starting at 17 seconds. The keeper's walk looks a little jagged like he's clipping through the ground. I never noticed that in-game but it's very noticeable here. Can we take a look at that?

Replaying the closing shot one frame at a time, we found two problems. The keeper slowed almost to a stop on every stair. At the top, the longest steps stretched a leg so far that straightening the knee pulled his whole body down. The movement was easiest to see in the yellow hood.

For checkpoint 42 we kept the [footprints](../src/keeper/follow.ts) and let his weight travel through them. His knees now bend ahead of the long steps, and his shoulder slows before the lantern swings back. The [movement tests](../src/keeper/followFit.test.ts) trace both legs on the way up and down, including the turns when a player changes the tide. The sound of each footfall still lands on the same beat.
