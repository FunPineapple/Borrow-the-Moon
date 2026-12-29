# Replaying the performance check

Install Node.js 22.13 or newer and desktop Google Chrome. For a fresh checkout, put the [matching art pack](../docs/ART.md#set-up-a-working-copy) beside `package.json` or [generate the maps](../docs/ART.md#generate-all-12-maps-locally) after `npm ci`. Run these commands from the project directory. The script opens a temporary loopback server and a fresh headless Chrome instance, then closes both.

```sh
npm ci
npm run build
node tools/perf.mjs --smoke --out=private/story-smoke.json
node tools/perf.mjs --out=private/desktop.json
node tools/perf.mjs --touch --cycles=1 --out=private/portrait.json
node tools/perf.mjs --quick --cycles=1 --profile --out=private/passes.json
node tools/perf.mjs --quick --cycles=1 --profile --noMirror --out=private/without-mirrors.json
```

Use `--dist=path` to benchmark a previously built directory. The report includes SHA-256 hashes for the input files. Close GPU-intensive programs for repeatability. Leave the display refresh rate and power plan unchanged between tests. The `--noMirror` comparison disables the reflection renders for diagnosis only. Use the default run for reported gameplay performance.

## Which route runs

The default run covers ten complete ebb and flood cycles, including a full story in the first. A real browser drag starts the ebb. The harness sweeps the orbit through the camera controls and presses G to open the sluice after the keeper reaches the trapped water. At the stranded skiff, six downward keypresses let the boat refloat. The harness holds Space to haul it, then raises the moon with End and waits for the terrier to land.

When both lamp cues appear, the harness holds Space to aim the first beam. A fresh Space press on the bend sends Pip to pull the cord. At the next lamp a separate hold signals the lighthouse. The harness checks both short replies and the final long flash before the motor starts. One more hold rings the bell. The keeper and dog must reach home before the final closure and flood. Each milestone comes from the live game state. Nine subsequent tides use End, G, G and Home with the keeper already home. Set `--cycles=1` for a single full crossing.

The report records the first visible controls at `signalCue`, then the call position at `bend`, the keeper waiting at `tug` and the released cord at `cord`. The fields `pipLine` and `signals` track cord travel and confirmed replies. The lamp milestones `reply1`, `reply2` and `secondLamp` cover each successive flash under one uninterrupted hold. Their frame summaries cover consecutive intervals. The first lamp still has eight seconds including the wait for its controls. The walk, call and pull share the original 30 seconds to reach the next lamp. All three flashes share eight seconds.

The `--quick` switch runs the hydraulic cycle alone, returning the tide before reaching the rescue station. Use `--smoke` to exercise the full story on the manual clock, advancing 12 fixed ticks per rendered frame. Smoke reports omit RAF timing because manual stepping cannot measure real playback speed. This option cannot be combined with profiling or a shortened route.

## Repeating the entire journey

For a separate durability check, choose one of these commands after building.

```sh
node tools/perf.mjs --journeys=manual --out=private/crossings-fast.json
node tools/perf.mjs --journeys=live --out=private/crossings-live.json
node tools/perf.mjs --journeys=live --touch --cycles=2 --out=private/crossings-portrait.json
```

Both modes load the local build once at loopback speed. Each defaults to ten complete trips in one fresh tab. Completing the first trip unlocks checkpoints in Help. **R** keeps them available, but the test plays every trip from the shore. Pass `--cycles=N` to change the count. Use `--dist=path` for a saved build. Leave `--quick`, `--smoke`, `--profile` and `--noMirror` off. The usual ten-tide run remains the startup and gameplay benchmark.

Every trip starts with a mouse drag on the projected moon, or an emulated touch drag with `--touch`. Keyboard controls orbit the scene, restore the view, open the sluice, refloat and haul the skiff, land Pip, align the lamp, call Pip to the cord, send three flashes, ring the bell, greet the pair at home, close the gate and return the moon.

At `arrival` Pip has received a pat and the keeper has planted both feet at the door. The test waits another 1.2 seconds of simulation time and checks the closing title at `refilled`. **End** takes both characters down to the quay at `ebb`. **Home** brings them back for `secondArrival` and the same wait at `reunited`, this time without a title.

The report records Pip's intermediate strides at `approach`, `retreat` and `reapproach`. The corresponding keeper observations are `keeperApproach`, `keeperRetreat` and `keeperReapproach`. Each snapshot includes both rendered positions along the road (`keeperZ` and `pipZ`) and the keeper's walking state (`keeperWalk`). With the browser's reduced motion preference the pair stay on the quay. The test skips the walks and checks that the door opens, closes and reopens, with a title only on the first flood.

After the second flood the test presses **R** and verifies the flooded opening, all three boats, the story, camera, prompt and clock. The last trip also resets. A second navigation, lost WebGL context, hidden tab, missed checkpoint, failed request or browser error fails the run.

**Manual** uses the game's `?manual=1` clock. Every 1/60-second simulation tick still runs. Draws occur in batches of 12 to 90 ticks, allowing closer observation during short events. The test records calls and triangles for those draws. Frame intervals and event latencies are null. In each trip, `elapsed` is simulation time in seconds and `wallMs` is the elapsed browser time from the opening check through the ending. Manual speed does not measure animation, audio playback or thermal performance.

**Live** lets the game advance normally. The observer samples successive animation timestamps from the moon grab through the ending. It records frame intervals, calls, triangles, drawing buffer changes and intervals above 20 and 50 ms. The first confirmed movement, both G presses, End and Home each record the interval from the trusted event timestamp to the state change and the next observed animation callback. These timings exclude physical display latency. The milestone frame counter also covers positioning the pointer before the grab, so its span can differ from the interval count.

The report updates after each reset. Check `complete`, `requested`, `cycles` and `errors` before comparing runs. Each cycle contains station snapshots under `milestones`, the ending renderer state under `end`, device-wide NVIDIA readings when available, the verified `reset`, a memory `checkpoint` and per-cycle browser event counts. `afterReset` compares equivalent openings starting with the first restart. The cold opening in `initial` precedes the first audio unlock and some scene allocations. Heap collection runs outside the measured crossing. Temporary audio callbacks can affect listener counts. A rising memory series warrants investigation, and a flat one cannot exclude driver or native leaks.

## What is measured

- **Startup** uses a new browser profile with the HTTP cache disabled, precompressed gzip level 9 files, and Chrome network emulation at 25 Mbps with a 20 ms latency setting. The origin is localhost, so Internet DNS, TLS and server delays are outside this measurement. Browser Resource Timing reports compressed response bodies and transferred bytes including estimated headers. Static files that were never requested do not count toward initial transfer.
- **Readiness** records the first 3D draw submitted by the application, the first contentful paint when available and the first confirmed change of lunar state after a real drag. The last measurement includes automation overhead. Event-to-callback intervals measure scheduling in the browser, short of physical display scanout.
- **Full detail** records a separate time after the load event, font and image readiness, scene startup, the window atlas when streamed, and two animation callbacks. This extra wait runs independently of the first drag. The atlas field is null on earlier builds. Body counts at the first draw and first drag include completed responses only. The full total includes any responses still in flight at those earlier milestones.
- **Playback** uses real simulation time except in smoke mode. Each cycle checks retention, drainage, closure and refilling against the live water levels. Station checks observe the actual story signals after each keyboard action. Portrait tests begin with touch input and use the same keyboard controls for the rest of the route.
- **Frame intervals** are differences between consecutive browser animation timestamps. Median, p95 and p99 use nearest ranks. The aggregate is weighted by observed frames. Each cycle records the number of intervals over 20 ms and the scene state for the first 100 such intervals. Cycle boundaries exclude memory inspection, hardware queries and writing results. The frame statistics include neither the startup draw nor the separate draw-group probe.
- **Stalls** over 50 ms also capture the preceding and current draw counts, geometry and program totals, cumulative dropped simulation seconds, and overlapping Long Task and Long Animation Frame entries when supported. Up to 100 such intervals and 400 browser entries are retained per cycle. A matching entry indicates overlapping work, not a root cause. GPU waits and external activity may produce no corresponding browser event.
- **Memory and heat** use post-collection Chrome JavaScript heap readings and Three.js geometry, texture and program counts. If available, NVIDIA's system utility samples device temperature, clock, utilization and total GPU memory in use after each cycle. Other applications can affect those readings. A short run cannot rule out long-duration thermal throttling or driver allocations.
- **Portrait** uses touch emulation with a 390 × 844 CSS viewport and device scale factor 3. The actual drawing buffer and WebGL renderer are reported. This still runs on the host GPU and cannot validate a physical phone's frame budget.
- **Optional profiling** enables CPU timers and counts WebGL resource creation, deletion and buffer uploads during playback. Buffer byte counts include allocations requested by size and exclude textures. After the timed run it resets to the opening view, then samples draw groups over 120 extra high-tide frames and 120 low-tide frames with the court retained. The report separates shadow, offscreen, fullscreen, opaque and transparent draw submissions when present. Disjoint or unavailable GPU timer queries yield null values. These costs are indicative. Draw groups omit some clears, framebuffer copies and driver work, and instrumenting the groups adds overhead.

The script exits with an error for a failed state transition or unexpected application error. Review the JSON to compare p95 frame intervals against the 20 ms desktop target, confirmed first input against five seconds, and initial transfer against 8 MB. A physically tested mobile or integrated GPU is needed for the separate 40 ms target.
