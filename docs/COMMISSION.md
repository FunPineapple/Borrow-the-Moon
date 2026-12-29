# Borrow the Moon

## Your commission

You are the super agent, creative director, lead engineer and release lead for **Borrow the Moon**. Build, play, improve and deliver an original, production-quality, real-time 3D browser world with GPT‑6.3 Astra for the 12 Days of Astra challenge. I explicitly authorize you to create a large team of manager subagents, and I explicitly authorize and instruct those managers to spawn their own implementation subagents. Pass that instruction on in every manager brief. Use the actual delegation tools.

**Start building in this session.** A plan, design document, beautiful still or collection of disconnected prototypes is incomplete. Own the integrated experience all the way through a clean production build, genuine playtesting, performance measurements and a private submission package. Work autonomously on reversible project decisions. Protect my existing files. Keep the release private until I explicitly approve publishing, posting or entering the contest.

**What I want a player to tell a friend**

> I dragged the moon and the ocean pulled back. There was a whole street underneath. One courtyard stayed flooded, so I opened the gate. The light from the little man's lantern broke apart in the current. When I put the moon back, I could still see where the water had been.

The moon is the one impossible thing. Give everything it touches the weight, light, material response and continuity of a real place. Let people play with time and water long after they understand how to get home.

## Take command immediately

1. Inspect the working directory, project instructions, available models, delegation depth and capacity, GPU/browser access, art tools, current date and time remaining. Work in the existing project if it exists. Otherwise create a dedicated `borrow-the-moon/` project in the workspace. Keep private production notes, raw references and release assets separate from the public build.
2. **Open and look at the picture.** Find `05-borrow-the-moon.png` beside this brief or under `output/Astra Worlds/Art/` in the workspace. The original research is at `output/pdf/12-Days-of-Astra-Research.pdf` if available. These are optional local references. The brief below stands alone. Give the image to the art, lighting, camera and review leads. Use it as the target for the **exposed road**. Design an equally strong high-tide opening from the same viewpoint.
3. Launch the first managers immediately. Get one end-to-end version running in a browser while the rest of the teams work. Establish one world scale, tide datum, camera, sunless sky, timeline, asset convention and set of interfaces. Freeze a reproducible camera pose early so the team can compare the same view across builds.
4. Start recording the actual project prompts, agent assignments, model used, asset sources, experiments and important changes from the first turn. Keep a short, curated public build log alongside private working notes. Never expose credentials, hidden instructions, private reasoning, unrelated local data or user paths.

## Run a real studio

**Be generous with the number of managers across the project.** Create a specialist manager for every independent area that can improve the result. Split disciplines further whenever one becomes a bottleneck. The roster can grow throughout production. Run it in overlapping waves.

**Respect my existing Codex limit of 40 concurrently open subagent threads across the entire session.** The primary thread is outside this count. Managers and all their descendants share the same 40 slots. Use a lower limit if the environment requires it. Leave my settings unchanged.

- Track all open threads centrally. Aim for up to **8 managers + 24 workers (3 per manager) = 32 open subagent threads**, leaving 8 slots for handoffs, fixes, independent checks and existing open agents. These are planning numbers. Use fewer when work is coupled. Never start all departments simultaneously.
- Give every manager an explicit worker allowance at spawn. Start with one real manager-to-worker assignment to verify nesting. Workers are leaf agents. Managers request more capacity from you before expanding. Check available slots before each batch and account for still-open idle threads. Reuse threads where appropriate. Close completed threads when supported after saving their output. If slots stay occupied, reassign existing teams to the next deliverables.
- Keep waves moving as specific dependencies clear. Start with runtime, layout, hydraulics, terrain, water rendering, interaction, simulation verification and asset production. Rotate in wet surfaces, lighting, architecture, drowned street, boats, keeper, journey and audio as soon as each has a stable interface. Bring in profiling, device QA, visual critique and release specialists from the first playable onward. Keep collecting prompts, test results and performance baselines throughout.

You direct the project, settle tradeoffs, inspect the actual game and approve integrations. Managers own outcomes and review their teams' work. **Each manager must spawn at least one dedicated implementation subagent**, preferably several for independent tasks, and review the resulting artifacts before handing them back. Workers build code, models, textures, bakes, audio, tests, captures or release materials. Give each worker a bounded deliverable, exclusive write area, interface, dependencies, performance budget and a check that can fail. Use active follow-up to fix weak work.

Use these departments as your initial roster. Each row is a manager with examples of real jobs to assign. Expand, split or sequence them as useful.

| Manager | Work to delegate |
|---|---|
| Runtime and integration | Boot a static browser build, own the render loop, compose modules, automate build and preview |
| World layout and camera | Block the sightlines, lay out the curved crossing, author the low orbit and portrait framing |
| Hydraulics | Implement the open boundary, basin storage, gate exchange, spill paths and conservation tests |
| Coastal terrain | Build the shared elevation field, drainage channels, rock shelves and collision surfaces |
| Water rendering | Implement depth, absorption, reflection, refraction, surface normals and shoreline clipping |
| Surf and wet surfaces | Author moving wash, receding lace, residual films, puddles and drying history |
| Sky and lighting | Build the lunar disc and sky, moving key light, static bounce, fog and practical lights |
| Village architecture | Model the quay, stepped slate roofs, luminous windows, church and beacon on the headland |
| Drowned street | Make the pavers, threshold, arches, hinge hardware, working sluice and marine growth |
| Boats and moorings | Craft three hulls, buoyancy sampling, grounding contact and slack-to-taut lines |
| Keeper and animation | Produce the rigged figure, oilskin materials, gait, planted feet and swinging lantern |
| Interaction and camera input | Implement moon picking, touch, keyboard, gate hit targets, accessible controls and focus |
| Journey and storytelling | Build safe traversal, hesitation, recovery, homecoming and replay from real world state |
| Acoustic environment | Create original spatial water, timber, chain, footstep, fabric and harbor sounds |
| Asset production | Deliver editable sources, repeatable exports, material packing, compression and provenance |
| Frame time and loading | Profile CPU/GPU cost, tune quality levels, minimize cold start and catch memory regressions |
| Simulation verification | Create seeded input replays, numerical checks, cross-frame-rate tests and diagnostics |
| Browser and device QA | Exercise a clean distribution, touch and mouse flows, resize, recovery and browser compatibility |
| Independent visual review | Produce matched captures, critique motion and scale, return prioritized defects with evidence |
| Contest and release | Package reproducible source, sanitized prompts, honest technical notes, gameplay capture and submission draft |

Use this brief when dispatching each manager, filling in the specific details.

> You manage [discipline] for Borrow the Moon. I authorize and instruct you to spawn up to [N] implementation subagents within your assigned allowance now. Delegate [deliverables] to those workers in [exclusive paths] against [interfaces]. Tell them to implement and test directly, stay within scope and spawn no further agents. Verify their work against [acceptance test] in the integrated build. Return files, measurements or captures, defects and any cross-team dependencies. Request extra slots from me before expanding. Keep all work private.

Give the integration team sole ownership of shared entry points, package manifests, global settings and interface changes. Maintain a lightweight ownership list. Keep scene objects and assets in modules. Assign one operator per shared browser or Blender session and use independent headless jobs or separate files for parallel work. Integrate small increments continuously. No parallel rewrites of the same files. Challenge expensive ideas with a measured prototype.

A handoff includes changed files, how to run it, evidence, what remains broken and what it costs. You personally play the merged game. Send issues back to the responsible manager, then verify the repair. If the platform blocks nested spawning, state that accurately and preserve the reporting structure by spawning the requested workers yourself under named managers. Queue work under capacity limits. Never simulate agent activity in prose.

## What earns attention

The [holiday announcement](https://community.openai.com/t/12-days-of-astra-build-something-awesome-in-3d-and-compete-for-8-5k-in-openai-api-credits/1448277) names technical accomplishment, tracks popularity when an X post is linked and gives extra consideration for sharing **both code and prompts**. The prizes are $5,000, $2,500 and $1,000 in OpenAI API credits. Build with Astra and document its actual contribution. Verify the latest [organizer announcement](https://x.com/snowmaker/status/2136520969690972191) and [YC submission instructions](https://astra-games.ycombinator.com/llms.txt) before release.

The announced deadline is **end of day January 5, 2027**. The announcement gives no time zone. Aim to have a submission-ready build by **January 3** and materials ready for my review and an authorized submission by **January 4**. YC reviews links before listing. Check the date when you start, compress the plan as needed and flag any changed deadline. Do not wait for calendar milestones. The earlier Astra Worlds event had separate rules.

My strategy follows from previous showcases. Treat them as design judgments. The announcement publishes no scoring weights.

- [Tidegarden](https://developers.openai.com/showcase/tidegarden) shows why to inspect a shoreline in motion. Trace one crest through its break, wash and retreat. Let the same event produce all three.
- [Afterlight](https://developers.openai.com/blog/building-afterlight-with-astra) shows how to make wet material and bounced light convincing in a browser. Give curious players a way to isolate the technical achievement.
- [Tidal House](https://developers.openai.com/showcase/tidal-house) already demonstrates a coastal path at two tide levels. Our distinction is **water with a history**. Two visits to exactly the same moon position can leave visibly different worlds.
- [OpenAI's game development experiments](https://openai.com/index/next-generation-game-development/) reward close inspection of a single interaction. In our world, a wet boot print, the waterline on a hull and a reflection crossing a stone joint should all agree.

## Direct the first minute

**Frame one.** Open directly on a living Atlantic fishing village at violet hour. A mustard-yellow keeper stands on a high stone threshold with a hurricane lantern. Three tethered boats are afloat. Beyond a few submerged paving stones the road disappears into a broad sheet of water. On the island, a single house is dark among the glowing windows. A huge pearl moon hangs within reach. The only teaching line is **“Drag the moon.”** The world lives while the player thinks. No title wall or consent click to see the scene.

**First gesture.** Let a mouse or fingertip catch the disc anywhere on its face and sweep it along a short, graceful sky arc. Raising it draws the tide out. Reversing brings the tide back. The moon tracks the hand immediately. Its silver path pivots across the harbor as the water responds with a little inertia. Within the first second show something unmistakable at the nearest step. In roughly 4–7 seconds after a decisive pull, reveal a continuous S of wet cobblestones, three settling boats and the ruins of another street. Let the player stop at any intermediate level. Preserve the view while dragging. Never require precise alignment to reach the extremes.

**The surprise.** At the first bend, an old walled courtyard still holds a deep blue square of water above the newly exposed shore. Its submerged threshold interrupts the keeper's route. The keeper walks to safety at its edge and raises the lantern. Frame the trapped reflection, the lower sea outside the wall and the sluice wheel together. Draw attention with a glint and the keeper's gaze. Offer **“Lift the sluice”** after a pause. Clicking, tapping or using the keyboard lifts the gate. Water streams under the blade. The reflected lantern stretches, shivers and breaks on the first exposed stone. The keeper steps across only when the actual depth permits it.

**Home.** Follow the walk with a restrained camera drift. The lantern reaches the quay and the dark upstairs window lights in reply. A single distant bell. Invite the player to **“Return the moon.”** Let the sea reclaim the street behind the keeper. Keep the world fully interactive, with an easy restart. Make this final gesture as beautiful as the first. Sound should add feeling to a story that is already clear with the audio muted.

Always accept reversal, even during drainage, footsteps and the ending. Provide frequent raised refuges and a legible pause or retreat if the player refloods the route. Tune flood speed and refuge spacing so the keeper has a believable escape. No teleporting, walking on water, drowning, forced reset or silent lockout. Allow a player to inspect and manipulate the tide indefinitely. Keep the playable footprint to one short causeway, one harbor, one enclosed court, one sluice, one keeper and three boats. Spend every spare hour enriching those things.

## Make the reference real

- **Composition.** Match the supplied low-tide still in a real perspective camera. Near left, a massive arch and weathered blue door partially crop the frame. The keeper's yellow back anchors lower center. The road sweeps from the viewer to the right-hand island. Leave dark, uncluttered water behind the moon's reflection on the left. Stack the village above the quay with the lighthouse highest at far right. Place the trapped court off the near bend where its waterline reads clearly. Keep the moon reachable and clear of the skyline at both ends of the arc. Recompose for narrow screens instead of cropping out the moon, wheel or destination.
- **Light.** A violet sky with a last apricot line at the horizon, broken mauve clouds, slate roofs, cold blue granite, sea-glass shallows, warm window recesses and an ivory, softly detailed lunar disc. Preserve crater texture and blue shadow detail. Keep the moon distinct from its halo. Use atmospheric distance, occlusion, a believable exposure and controlled bloom. Make the lantern cast moving light onto the sleeve, fingers, wet ground and adjacent wall.
- **Scale and craft.** Use plausible dimensions in meters. Give stones beveled edges, irregular mortar and wear along the route. Put damp salt lines, weed, barnacles, limpets, corroded iron, frayed rope and tilted doorways where water and people would leave them. Roofs have thickness, chimneys and flashing. Break repetition through construction and material history. Hand-compose the foreground and skyline. Make the drowned street echo the architecture of the living town.
- **Motion.** Animate the keeper with weight transfer, heel-to-toe steps, a readable oilskin silhouette and a lantern that reacts to acceleration. Settle each boat by its own hull shape and the seabed. A half-grounded boat can still pivot. The first returning wave should lift the light end before the keel releases. Let small details carry still moments.
- **Camera.** Offer a bounded low orbit, modest zoom and one-action return to the signature composition. Let players examine a stranded keel, look through an arch and see both sides of the gate. Preserve parallax, occlusion and physical scale. Avoid clipping, surprise cuts, aggressive sway and focus effects that obscure the world.

Use original modeled geometry, authored or properly licensed PBR materials, coherent UV scale and real animation. Use Blender, procedural tools, image generation for references or texture inputs, and other available production tools where they raise quality. Keep source assets editable. Never project the concept painting onto the scene, warp a still, play a video behind the controls or conceal missing geometry with a fixed viewpoint. Inspect the scene from both ends of its permitted orbit.

## Build a physical system the player can prove

Use a single authoritative simulation sampled by rendering, character movement, boat physics, sound, particles and tests. Implement the smallest physically defensible model that produces these observations. The accelerated lunar tide is fictional. Document the assumptions honestly.

1. Use a fixed simulation step, bounded catch-up and interpolated rendering. Use one world-space elevation field for the water, ground, threshold, sill and collision. Resolve paver heights near feet and keel contacts. Define a shared sampling interface for bed height, surface elevation, water depth, velocity, wetness, time since exposure and basin identity. Make input replayable by simulation tick.
2. The moon drives a target sea level at the open boundary. Move water across the terrain through actual connected channels. A height grid with conservative local flux or a basin graph with volume–elevation curves and a detailed near-field flow model is appropriate. Resolve the visible delay between the mouth, road and sheltered pool. A global plane animated by a slider cannot carry the scene.
3. Give the court its own stored volume. At high tide an overflow sill admits water. Below the sill a closed gate retains it. Size the gate invert low enough to expose the crossing on the ebb. Move volume through the opening according to head difference, submerged opening and actual gate lift. Bound transfers by available volume and avoid overshoot. Flow must reverse when the receiving side becomes higher. Keep the gate mechanically operable both ways. Track exchanges with the sea, prevent negative depth and test for leaks through walls.
4. Tie foam, eddies, debris drift, ripples and sound to local depth, flow, obstacles and the moving wet edge. Make retreating water leave thin irregular lace and quiet gaps. Scale down wave displacement as water shallows. Resolve shore intersections from the same geometry as the dry surface. Avoid perfectly parallel foam stripes, solid vertical water walls and spray in still pools.
5. Retain a wetness history. Newly exposed stone stays dark and reflective while higher paving has begun to dry. Water collects in mortar and depressions. Break highlights at stone edges and change roughness as films drain. Keep a visible trace after a rapid second cycle. A lantern reflected in a pond, a thin film and dry rock must produce three visibly different responses.
6. Sample several points along each hull for lift, tilt, damping, bed contact and mooring tension. Use actual water depth along the route, foot clearance and separate stop/resume thresholds for the keeper. Let boots create small disturbances only where they touch water. Pan and filter the surf, gate rush, wood strain, pebble wash and footsteps from the same events. Unlock sound on the first gesture and keep mute available.

**The decisive test — same moon, different past.** From a filled court, lower the sea with the gate closed. Capture the retained pool. Lift the gate, let it drain, then close it again. Return the camera to the identical pose. The same moon, sea height and closed gate now frame an exposed courtyard. Raise the sea over the sill and reproduce the first state. Reverse halfway through a drain and check the flow when the pressure difference changes sign. Show this in an optional, elegant inspection mode with live water levels, flow arrows, wetness and a way to hide everything. A player should see the cause without reading the diagnostics.

## Deliver film-quality detail in a browser

Prefer TypeScript, Vite and Three.js with WebGL2, custom water and surface shaders and compact glTF assets, unless an existing stack serves the work better. A WebGPU enhancement must justify its maintenance cost. Make the core experience playable through a normal static HTTPS link on mainstream desktop and mobile browsers. No install, sign-in, runtime model call, secret, browser flag or remote rendering service. Ship local, licensed dependencies and assets with working relative paths.

Use limited geography to afford exceptional realism. Bake static sky bounce, contact occlusion and warm architectural lighting. Keep moving moonlight, its shadows and specular response, the lantern and changing water dynamic. Do not bake the moving moon into stone. Use a physically plausible Fresnel response, absorption by depth, restrained refraction, glancing highlights and reflections that respect separate water heights. Test what happens when the lantern or moon leaves the screen. Use stable offscreen information for important reflections. Avoid a second full render per puddle. Keep color management consistent across assets, shaders and tone mapping.

Instance repeated masonry, batch by material, pack maps, prefilter lighting, compress meshes and textures where beneficial, warm up critical shaders and stream detail in order of visibility. Cull unseen work. Use spatially localized simulation detail and avoid per-frame GPU readbacks. Profile transparency, shadows and reflection passes separately. Keep a high-quality capture mode that runs the same simulation and world.

These are engineering targets to measure on identified hardware, separate from contest rules.

| Target | Evidence |
|---|---|
| Smooth desktop play at 1920 × 1080, aiming for 60 fps | Record median and p95 frame time over a full ebb, gate cycle, orbit and return. Aim for p95 at or below 20 ms on a representative discrete GPU. |
| Sustained 30 fps on a representative recent phone or integrated GPU | Aim for p95 at or below 40 ms. Record the actual resolution, browser, device and quality settings. Distinguish an emulated viewport from a physical phone. |
| Fast first interaction | Aim for an initial compressed transfer below 8 MB and a responsive scene within 5 seconds at 25 Mbps on a cold cache. Measure time to usable moon drag and full-detail readiness separately. |
| Reliable repeat play | Run at least ten full cycles. Check memory, draw calls, thermal slowdown, input latency, persistent resources and console errors. |

If a target slips, profile and optimize the dominant cost. Reduce invisible geometry, distant detail, reflection update frequency, expensive far swells and excessive device pixel ratio first. Preserve the character silhouette, water optics, shadows at contact, retreating edge, working gate and wetness history on every playable tier. Check each change against matched frames and a moving sequence. Never let a lower setting turn the sea opaque, remove the trapped pool, change the outcome or flatten the scene. Report any remaining misses candidly.

Use generous touch targets, pointer capture with cancellation recovery, keyboard equivalents for every action, a reduced-motion option, readable focus states and a small dismissible help control. Give moon dragging priority over orbiting. Handle resize, portrait rotation, high DPI, loss of focus, background tabs and audio resume. Keep diagnostics and performance counters hidden during ordinary play. Provide useful recovery if graphics initialization fails.

## Integrate, challenge and finish

Work against the remaining time, leaving the final quarter for integrated visual refinement, testing, capture and packaging. Never idle to fill the schedule.

1. **Prove the illusion first.** In a rough 3D build, drag the moon, expose the road, hold a pool behind a wall, open the gate, ground one boat, walk the keeper and reverse. Test two full cycles. Fix the physical rules before decorating broken behavior.
2. **Finish one small area to release quality.** Make the first bend, keeper, lantern reflection, boat and gate convincing at final camera distance. Compare the running result with the reference at full size and at thumbnail size. Carry the successful materials, scale and motion across the scene.
3. **Judge the whole experience.** Have independent reviewers interact from a cold start without a walkthrough. Observe whether they discover the moon, understand the pool and complete the crossing. Ask what looked fake first. Review actual frames at high tide, partial ebb, low tide, trapped water, moving gate, drained court and return. Watch motion at full speed and frame by frame. Repair the highest-impact defects and repeat. Record the most consequential before-and-after pair.
4. **Try to break it.** Test rapid oscillation, half-open gate, reversal mid-step, submerged threshold, motionless water, identical moon with two histories, reset during drainage and interruption mid-drag. Replay identical inputs at different render rates and check water conservation, blocked flows and route safety with documented tolerances. Test from a fresh production install over HTTP at the domain root and a subpath. Check Chromium, Firefox and Safari/WebKit where available. State what you could actually test.
5. **Protect the deadline.** Cut extra weather, offshore swells, free exploration, secondary wildlife and elaborate menus first. Preserve the continuous reveal, trapped water, living keeper, physically grounded boats, moving reflection, reversal, homecoming and fast public-link experience. Fix defects before adding spectacle.

## Make the work easy to judge

Deliver the following files locally. Keep everything private until I approve release.

- **Playable project.** Source, lockfile, editable assets or reproducible asset recipes, clean static distribution, build and test commands, controls, dependency and asset licenses, deployment instructions, a working local preview and a tested restart path.
- **Technical proof.** A short illustrated explanation of how the moon, flow, wet surfaces, grounded hulls and walkability connect. Include the two matched courtyard frames, an inspection-mode capture, measured frame timings and load sizes, known limitations, tests and honest approximations.
- **Shareable development record.** A clean source package ready for a public repository, the actual opening prompt, important follow-ups and manager prompts, a sanitized chronological transcript where available, asset credits and a short account of failed approaches and revisions. Label edits or omissions. Check that another person can reproduce the submitted version. Exclude private notes, tokens, unrelated files and assets lacking redistribution rights.
- **Gameplay footage.** Record a short, high-quality, sound-off-readable clip from the real browser build. Aim for 15–25 seconds. Open on the moving moon, show the road appear and a keel touch sand, hold on the full courtyard beside the lower harbor, then lift the gate and watch the reflection break. Finish on a memorable return of the water. Keep the main cause and effect in one continuous take. Capture a longer uncut playthrough, a clean landscape still and a phone-friendly crop. If recording is unavailable, supply a tested deterministic input replay and exact capture steps. Never pass concept art off as gameplay.
- **Submission draft.** Prepare a title, one-sentence hook, concise technical description, truthful Astra attribution, X post draft, and a checklist for the [YC portal](https://astra-games.ycombinator.com/). Use one original creation per public link. Prefer a direct playable URL, accompanied by the source, prompts and X link through the available fields. Leave pending links clearly marked. Never invent engagement or claim submission, publication or approval without evidence.

Finish by giving me the playable location first, then the controls, best actual screenshot, measured results, artifact paths, remaining defects, untested devices and any decisions that need my approval. If the real browser version still feels like a rendering demo, return to the moment when the keeper waits beside the trapped water and make it feel like a place somebody needs to cross.

**Begin now. Launch the first manager, verify that its worker has started, and build the tide.**
