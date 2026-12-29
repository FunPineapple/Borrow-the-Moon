# Testing the local distribution

Use Node 22.13 or newer, a clean checkout and a local installation of Chrome. Put the [matching art pack](../docs/ART.md#set-up-a-working-copy) beside `package.json` or [generate the maps](../docs/ART.md#generate-all-12-maps-locally) after `npm ci`. Run the commands from the project root.

On Windows, use [windowsChromeQA](windowsChromeQA.mjs) for temporary Chrome and Edge profiles. When adding a Chromium test, pass the complete launch options to `chromium.launch(windowsChromeQA(options))`. Keep Firefox and WebKit options unchanged. Recheck the [Chromium workaround](https://github.com/chromium/chromium/commit/6ee1626275778a5ce47b4d4dea84f90a680848e4) and Playwright's default switch list when updating Playwright.

```sh
npm ci
npm run check
node tools/qa.mjs
```

The default suite plays the story from a cold start using only the mouse. It also exercises touch emulation, keyboard controls, missed or interrupted actions, checkpoint recovery and graphics failures. Add Playwright's Firefox and WebKit builds and a locally installed Microsoft Edge for the full matrix.

```sh
npx playwright install firefox webkit
node tools/qa.mjs --browsers=chrome,phone,keyboard --out=private/qa-live
node tools/qa.mjs --fixed --browsers=edge,firefox,webkit,still,classic,touch,sizes,framing,adverse,links,background,recovery --out=private/qa-matrix
```

Each scenario opens its own headless browser. The harness serves a snapshot of the distribution over a temporary HTTP loopback port. Chrome desktop uses the domain root. The other scenarios run under `/studio/borrow-the-moon/` and reject requests outside that mount. The process exits with a nonzero code on a failed assertion or unexpected script, HTTP or console error.

All full playthroughs start with a fresh profile. To test replay controls separately, Playwright supplies a saved completion for the temporary origin in `touch`, `adverse`, `framing` and the second browser context in `links`. These disposable contexts share no progress with the first visit or your own browser. Smoke runs always start fresh.

## Crossing tests

`chrome`, `edge`, `firefox` and `webkit` play with a mouse at 1280 × 720. `phone` uses Chrome's touch emulation at 390 × 844 CSS pixels with a 3× device scale factor. `still` plays the same touch route with the OS reduced motion preference. `keyboard` uses End, Home, G, P to whistle for Pip and separate Space holds. Allow about two minutes per real-time crossing.

The real-time playthroughs start at the shore with no query parameters. The script reads the live simulation and on-screen cue positions, projects the moon, keeper, dog and wheel into screen coordinates, then sends browser input. It checks that the court retains and releases water, the skiff floats before the pull and Pip comes ashore after the tide drops. The first lamp has to lock before a tap or whistle sends Pip ahead. The keeper waits while Pip pulls the cord. Three shutter replies bring back the lighthouse. The bell and returning tide lead to the closing caption. No playthrough uses a chapter jump or sets game state. The optional `--fixed` flag advances simulation ticks between those same browser gestures.

Each playthrough checks that reaching the house leaves checkpoints locked and that returning the moon saves completion. The keyboard run also checks Help before and after the ending, after **R** and on a later visit in the same browser context.

The first `ending` screenshot records the greeting. Pip climbs the steps, sits and reaches the hand at the door. The keeper follows and takes a final step into the light. The closing words wait at least 1.2 seconds after the keeper stops and 3.1 seconds after the hand reaches Pip. The test checks this timing against the last moving and first standing samples and the last hidden and first visible title samples. It lets the browser finish the fade before recording the image.

Raising the moon again brings both figures down to the quay and closes the door. A second flood reunites them without repeating the title. With reduced motion, the door opens and closes while both figures stay on the quay and the first title appears immediately. The release check reads `homecoming` to verify both tide cycles, rendered positions and contact with Pip.

The interrupted route reverses the tide before the keeper reaches the door, again during the pause before the closing words and once more just after they appear. The first two reversals allow a later greeting. The final one must keep the title retired.

## Independent scenarios

| Scenario | What it checks |
| --- | --- |
| `classic` | Original crossing, partial gate, refill, Help without story checkpoints, interrupted drags and restart |
| `adverse` | Flood, interrupted hauls, rotation, follow camera, misdirected beam, fresh press for Pip, help during a hold, weak bell tug, restart and replay |
| `links` | A fresh Home link starts at the shore. Locked jumps leave the crossing and Help focus intact. A separate completed profile restores all seven chapter URLs, including Pip waiting at `?chapter=cord` and the expected shutter progress at each stop. |
| `touch` | Moon drag, gate tap, pinch, rotation, reduced motion, Pip’s paw checkpoint, the red cord, cancellation at the tower and bell, and release of a long flash |
| `sizes` | Starting and waiting views from 320 × 568 to 2560 × 1080 |
| `framing` | One-pixel resizes and hit testing at six chapter locations across eight viewport sizes, including Pip and the red cord |
| `background` | Chromium back/forward cache navigation, visibility and freeze events, time continuity and capture release |
| `recovery` | Missing WebGL 2, keyboard retry, loss during Help or a gauge drag, focus, paused shortcuts, preserved preferences and working tide input after restoration |

The recovery report separates the expected errors from the deliberately denied WebGL context. The background scenario requires Chromium to support the back/forward cache. The `links` scenario tries all seven calls to `restartAt` during the first ebb, checks a stale Help action and verifies that ordinary restart still works. The handwheel and framing checks use `restartAt` after loading a completed profile.

The JSON report and screenshots go to `private/qa-results/` by default. Set `--out=path` to keep multiple runs. Use `--dist=path` to check an unpacked static release. The `--smoke` flag omits longer crossing and control checks. Timing and GPU measurement use [the separate performance harness](perf.md).

Playwright WebKit and Firefox have their own builds. Run Safari and actual mobile hardware independently before making device-performance claims.

## Verify browser evidence

Use a separate output folder for each batch. Starting a run replaces its previous report with an incomplete one. The report records the requested scenarios and SHA-256 hashes of the complete site available to the browser, including textures and binary data. A browser may use only some of those resources.

After the two full matrix commands above, run Firefox once in real time too. Check the three reports against the reproducible build audit.

```sh
node tools/audit.mjs > private/distribution.json
node tools/qa.mjs --browsers=firefox --out=private/qa-firefox
node tools/qa-evidence.mjs --release private/distribution.json private/qa-live/qa.json private/qa-matrix/qa.json private/qa-firefox/qa.json
```

The release check requires all 16 scenario and timing combinations exactly once, across any number of batches. It rejects smoke checks, incomplete runs, errors and unrecognized warnings. It counts Firefox's known warning about reordered microtasks. For a smaller run, replace `--release` with an exact list such as `--expect=live:chrome,live:phone,live:keyboard` and supply only the matching reports. Background always uses `live:background`. Recovery uses `recovery`. Other independent checks use the `fixed:` prefix.

## Interrupt graphics startup

Run `node tools/startup.mjs` after a build. For a release check, use the audit above to verify the exact site before launching Chrome.

```sh
node tools/startup.mjs --dist=dist --audit=private/distribution.json --out=private/startup.json
```

This separate test interrupts a real WebGL 2 context just after the first tidal shader link is submitted and before the first draw. It checks the recovery controls, restoration of the water program, a mouse drag and restart. A second interruption after startup exercises ordinary recovery. The test waits at least 32 live frames after each restoration because the graphics sampler can begin querying the GPU several frames after the first successful draw.

The site runs on a temporary loopback port. Only the test page observes WebGL calls. The JSON report records both interruptions, browser warnings, file hashes and whether GPU timer testing was available. Missing timer support leaves the recovery checks active. This run measures correctness on desktop Chrome at 1280 × 720. Its timing includes instrumentation.

If the browser lacks `KHR_parallel_shader_compile` or `WEBGL_lose_context`, the report records `unsupported` and the command exits with an error. Use `--allow-unsupported` only when a skipped check is acceptable. The report still shows `pass: false`. A missing early link on a supported browser, failed startup or mismatched audit always fails.

## Measure a passing swell

Run `node tools/swell.mjs --dist=dist` after building. It opens Chrome at 1280 × 720 and at an emulated 390 × 844 with a device pixel ratio of 2. Both use the same keyboard inputs and fixed clock. End drives the ebb, Home brings back the flood and R interrupts a second ebb.

The test reads the rendered water surface through WebGL 2 transform feedback. `open` and `pond` are the largest absolute departures in metres from the local mean water level at the sampled offshore and courtyard vertices. The pool check runs only when the sea is more than 20 cm below it. `heave` measures the largest vertical offset between a rendered hull and its simulation body. The test also checks grounded keels, settling and restart. These samples include ordinary chop. They measure total displacement, so the difference from a previous version requires a separate matched replay.

The readback is for correctness. Use the [performance harness](perf.md) for timing.
