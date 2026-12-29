# Studio dispatches

These selections trace the first two days of work and a later release round. Most are directions from managers to their teams. We grouped them by production wave and omitted some sentences for length, privacy and clarity. The notes between quotes describe outcomes. Read the [opening prompt and manager instructions](PROCESS.md) alongside the [full commission](COMMISSION.md).

## First playable build

**Runtime → project setup**

> Bootstrap borrow-the-moon/ with npm, Vite, TypeScript, Three.js and matching types, tsx tests, lockfile, build, typecheck, test and preview scripts, base './' static subpath compatibility.

The first browser build used blocks for the village and keeper. This let us try the moon, gate and return gesture before the final art arrived.

**Hydraulics → storage and flow**

> Build and test conservative 1D basin graph flow implementation in borrow-the-moon/src/sim/flow.ts ONLY for Borrow the Moon.

> Budget <0.1ms per 60Hz step. Tune to reveal continuous road within 4–7s, court drains in ~3s, avoid overshoot and chatter.

The crossing clears before the deepest gutter drains. The keeper tests water over the route. A separate volume calculation tracks the remaining pool.

**Hydraulics → independent simulation checks**

> Test closed-gate retained vs drained at same moon, reversal during partially open, refill, wet history, rapid oscillation, nonnegative depth/wall isolation, reset, cross-frame-rate fixed replay with numerical tolerances, bounded conservation and stability.

## Art and motion

**Sky → lunar surface**

> Build a beautifully detailed luminous warm-ivory cratered full moon with rich maria, ray craters, visible spherical depth, edge detail and subtle outer soft bloom like the reference. Use original procedural textures generated locally as needed, 1-2 draws, minimal CPU/GPU startup.

**Keeper → hurricane lantern**

> Must show warm visible flicker, highlights, brass weathered frame and glass, luminous controlled halo and cast dynamic point light onto wearer, nearest ground and wall, depth appropriate. No expensive shadows.

**Harbor sound → foley**

> Author boots on wet/dry stone, oilskin fabric, gate chain and winch, hull creaks, and single distant home bell from game state.

## Reassignments and refinement

Several early threads stalled before producing assets. The lead built water optics directly. The hydraulics team took on the layout, road and court, and the terrain team added ruins and the foreground door. Browser QA took over the camera. The interrupted dispatches and routine status messages are omitted.

**Hydraulics → gate construction**

> Own full court masonry and working sluice with weathered bronze wheel geared to sim.gate, aged iron tracks, stone supporting posts, rich stone blocks, cracks, salt and barnacles.

**Hydraulics → road construction**

> Make each stone catch angled light on rounded edges, grounded joints, irregular stone shapes/contours and cool blue grey/slate weathered colors incl warm accents. Be ambitious on first few meters, then scale LOD with distance.

The first refuge steps hid parts of the winding road. The director asked for a gentler approach, lower glare and narrower silhouettes. Revising the ramps also changed how quickly the keeper could reach safety.

**Journey → reversal tests**

> Implemented diagonal ramp approach at ±.58m, tightened hysteresis to .022, please rerun release sweep with .590 target and let me know. Add a regression for the worst case new or old if feasible.

The [journey tests](../tests/journey.test.ts) include a longer optional sweep over flood timings and seeded input sequences. The [simulation tests](../tests/sim.test.ts) cover retention, exchange and wetting history.

## Second production wave · December 25, 2026

These verbatim excerpts from worker assignments are grouped by what a player encounters. The notes describe changes made after review.

**Quayhouse → fishing gear**

> Please avoid large straight angular ribbons, arrange naturally seated on stone.

In the first close view, a strand of kelp crossed two steps in midair. The [seaweed and shell placement code](../src/terrain/quayhouse/gear-wrack.ts) now samples the chipped stone, including the tops of the steps.

**Interaction → handwheel testing**

> Test discovery around used physical wheel across spokes/rim at 1280x720 and portrait 390x844, tap and vertical, lateral and clockwise/anticlockwise drags, limb hit, reversal, partial gate stops, resize/blur/cancel, performance and errors, closed/open endpoints.

The old control ignored a horizontal pull. The [revised wheel](../src/interaction/gestures.ts) accepts a straight slide from any spoke or a quarter turn around the rim. The browser team checked both directions with a mouse and emulated touch.

**Surf → sluice discharge**

> Improve jet realism and eliminate sharp angular sheet edge, ensure player orbits see convincing foaming natural motion.

The [jet](../src/water/jet.ts) gained a rounded edge and droplets that rise where the stream strikes the lower water. Reversing the pressure moves the spray to the other side.

**Keeper → terrier sculpture**

> Floppy folded triangle ears with root pivots for perking up, optional blinking. Must evoke strong empathy from ~8m.

The [head](../src/terrier/head.ts) has separate pivots for each ear and the jaw. During a review of the leap from the skiff, a mooring fitting appeared behind the dog. The boat team moved it clear of the silhouette.

**Audio → rescue sounds**

> Trigger hemp tightening and cargo tugging from story.haul vs hauled, boat secured, little dog's collar/quick paws/shake and response from story.pet position, rescued, etc.

Listen while pulling the skiff ashore after it floats. The [sound model](../src/audio/rescue.ts) lets the hemp strain under the player's hand. The cargo shifts only once the hull moves.

**Journey → flood reversals**

> Verify no skipping objectives under flood reversal before/during each chapter, safe retreat to z=-26 elevated refuge when refloating, proper resume, gate/reset and completion.

The terrier once cut a corner off a steep stair. In another run, a tide reversal during descent sent the dog to the wrong refuge. The dog now lines up with the stair before climbing and follows the keeper's [choice of shelter](../src/journey/safety.ts). Two [regression tests](../tests/story-journey-dog.test.ts) cover those failures.

**Journey → calling Pip between the lamps**

> Test repeated/isolated/no whistles, arrival timings and emergency safety at new signal stops -36 and -51, real journey/sim, owner inputs if needed.

A whistle can [quicken the keeper’s step](../tests/story-journey-whistle.test.ts) on a clear stretch of road. Each stop cancels the burst of speed. The player aims the first lamp at the next lens, then the second at the lighthouse. Its [rotating lens and beam](../src/village/lighthouse/phase.ts) start together when the second signal catches.

**Keeper → a greeting at home**

> Need measurement of keeper open hand to mouth, and greeting contact gap at home.

At the quay, press **P** or tap either traveler. The keeper whistles, Pip lifts a paw and the keeper bends to stroke him. The [animation test](../src/terrier/terrier.test.ts) checks the paw lift and measures how close the palm comes to the top of Pip’s head.

**Hearth study → the upstairs window**

> Consider using the existing whistle, lantern or window, with a subtle visible enduring consequence.

In a browser prototype, a whistle drew a wave from the upstairs window. The figure disappeared behind the stonework, light slipped under the door and two kitchen lamps came on in sequence. The team reversed the tide to check that the lamps stayed lit. The final [kitchen lighting](../src/village/kitchen.ts) shares a draw call with the glow from the answering window.

**Playtesting → a second ebb**

> Keep every interaction reversible. No extra mandatory tasks, labels, text, menus, scoring or walking.

An early prototype gave the drowned road two glowing rails. The team broke up the light into patches that fade as the water settles. The [final effect](../src/water/plankton.ts) responds to the rising sea once the pair are home. In follow view, raise the moon again after the closing line and release it. The [camera waits for the last step to clear](../src/camera/second-ebb.test.ts) before returning to the quay.

## December 26, 2026 · From the steps to the bell

These excerpts from the managers’ instructions to their workers follow the crossing in the order a player sees it.

**Doorway → the top step**

> Preserve visible end damage but pull it off this footing patch.

In one trial the chips near the fishing basket left a hollow more than six centimeters deep in the top step. The [tread test](../src/terrain/quayhouse/entry.test.ts) limits the depth at the outside corner to 45 millimeters and checks that the fronts of the steps still dip where boots have worn them down.

**Skiff → the bend in the rope**

> Include whether high corners at the curb warrant more samples.

Light slipped under the hemp where it lay on the curb. Six points along the rope missed a bend. The [rope model](../src/boats/moorings.ts) now sends nine to the [stone shader](../src/street/film.ts). Pull in the skiff and watch the light return to the curb as the rope lifts.

**Animation → the whistle**

> Check the study for ear/hem contact under whistles.

On the landing by the red cord, Pip’s ear could poke through the keeper’s coat. He now [turns his shoulders](../src/terrier/index.ts) as the hem swings by. At six moments across the two barks, the [whistle test](../src/terrier/footing.test.ts) checks the gap between the cloth and the highest tips of fur.

**Village → the seawall**

> Break up mechanically rectilinear blocks and too-pristine mortar with generation-to-generation variation, wear, stains and recessed joints.

The joints below the bell used to run in black stripes. Our first pass left triangular shadows across the stones. We kept the chips near the edges and [fitted a patch of newer stone](../src/village/cliffs/tideWall.ts) over the east outlet.

**Playtesting → switching to the keyboard**

> Clicking mute/Help/Inspect then holding Space keeps rope at zero and on release toggles the toolbar instead.

At the bell, a click on Mute followed by a long press of Space turned the sound back on. The rope stayed still. After the [focus change](../src/interaction/guide.ts), the same press rang the bell in silence. If you reach Mute with Tab, Space still activates the button.

## Preparing both editions

Selected directions from the later release round. The presentation and reproduction requests concerned a wider package that also included a separate introduction. The game source ZIP covers the playable game. File handoffs and coordination messages are omitted.

**Lighting**

> Use before/after visuals at actual playable poses, test on both quality settings, prove performance/memory.

> Keep the legibility of wick and flame.

**Delivery**

> Assess Wasm honestly against measured hotspots of the real game.

> Explicit fallback if late or unavailable, no errors, no permanently cached silence. Preserve critical sound from frame one.

**Presentation**

> First highlight visible at first paint incl no JS.

> Within groups keep the view constant as far as possible. Where prior editions have sound-only changes, captions can signal this.

**Reproduction**

> Make practical reusable tooling/adaptations so a fresh private V4 release with hosted, offline and source, evidence/media from other teams, can be assembled and verified without any stale hardcodes or misrepresented content.
