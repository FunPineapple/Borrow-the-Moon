# Capture a crossing

Use a recent Chrome with WebGL 2 and an AVC High 4.2 WebCodecs encoder. The mixer runs the game's synthesis and [embedded foley clips](foley.md) through Chrome’s Web Audio engine offline. Packaging uses FFmpeg with AAC, the `setts` bitstream filter, `showinfo`, `ashowinfo` and `ebur128`. Put `ffmpeg` on PATH or set `FFMPEG` to the executable path. These development tools never ship in the site.

For a fresh checkout, put the [matching art pack](../docs/ART.md#set-up-a-working-copy) beside `package.json` or [generate the maps](../docs/ART.md#generate-all-12-maps-locally) after installing dependencies. From the project root, build and serve a private copy.

```sh
npm ci
npm run check
npm run preview -- --port 4180 --strictPort
```

Use another terminal in the same directory. Choose an empty output folder outside the site. Recording and packaging replace files of the same name in that folder. Use `probe` for a two-second encoder and mixer check.

On a build with mapped shop interiors, add `--require-rooms` to the still and movie commands to require the room shader even when the scene has no tagged windows. Capture waits for the selected atlas before stepping. The tool checks the binding for each picture and each frame. The still and movie reports list the decoded texture path and dimensions under `roomAtlas`. Earlier builds without room maps continue to work with the commands below.

```sh
node tools/record.mjs http://127.0.0.1:4180/ probe ../captures
node tools/mix.mjs ../captures probe
node tools/takes-mux.mjs ../captures probe
```

The three recording commands below produce four clips. Use the game’s base URL with a trailing slash, including any deployment subpath. Leave off chapter queries. The recorder opens a fresh browser context and plays from the shore.

```sh
node tools/record.mjs http://127.0.0.1:4180/ short ../captures
node tools/record.mjs http://127.0.0.1:4180/ portrait ../captures
node tools/record.mjs http://127.0.0.1:4180/ full ../captures
node tools/mix.mjs ../captures short portrait full rescue
node tools/takes-mux.mjs ../captures short portrait full rescue
```

- `short` keeps the first reversal in one continuous 24-second shot. Wait for the first boat to settle and the keeper to signal. The handwheel opens and the trapped reflection breaks. The tide overtakes the crossing on the far side of the gate.
- `portrait` replays those actions through the game's tall camera at 1080 × 1920.
- `full` follows the crossing through the reunion at the door. A partial tide floats Pip’s skiff while keeping the rescue line above the water. The keeper whistles at the skiff, hauls the line, then calls Pip to release the red cord after the first signal. The second lamp sends two short flashes and a long one before the lighthouse turns. After the bell and the whistle at the house, the watcher has 398 ticks (6.63 seconds) to come downstairs and wave before the tide returns. The keeper and Pip climb four steps together. Pip runs on to the door. The recording marks his first stride as `sprint` and the start of contact as `reunion`. It follows the camera back over the harbor and ends on a whole second at least eleven seconds after contact begins.
- `rescue` copies consecutive video packets from the full take, starting on a forced keyframe shortly before the whistle. Its separate stereo mix runs through the same pre-roll, retaining the spatial positions, tides and room tails.

For matching images, run `node tools/stills.mjs http://127.0.0.1:4180/ ../captures 1920`. The story pass includes the loaded line, the leap over the float, the third flash and the watcher moving from the upstairs window to the kitchen. Only the separate `inspection.png` still includes the in-game gauge. The complete run writes `evidence.json`. Append `--pass=story`, `--pass=cover`, `--pass=proof` or `--pass=portrait` for one sequence and its own evidence file.

The story pass saves `reunion.png` 156 ticks (2.6 seconds) after `marks.reunion` when the keeper follows Pip to the door. The keeper must have planted the sixteenth stride. The tool checks the four steps, Pip’s seated greeting, the three figures and the projected centres of both lamps. Earlier builds where only Pip runs use the original 48-tick (0.8-second) hold. The mark always names the first contact frame in the full crossing.

To save just this view at native resolution, run `node tools/stills.mjs http://127.0.0.1:4180/ ../captures 1920 --pass=reunion`. This replays the full crossing once with the ordinary follow camera and writes `evidence-reunion.json`. Use a separate output directory if keeping both versions.

For a faster preview, append `--draft` to each recording command to draw at half width and height on the high tier. Normal landscape recording uses 1920 × 1080 with the game's capture tier. On a capable GPU, `--supersample` renders twice that resolution per axis at the same CSS viewport and downsamples each frame in Chrome before encoding. The default stills command uses this higher sampling rate. Append `--native` to match normal recording or use `--draft` without a width to match a draft video. Each mode keeps the same physics step.

## How the files fit together

Chrome opens the game with the manual clock, hidden controls and muted live output. Playwright moves a mouse along the projected moon and the brass handle, hauls the skiff and pulls the bell rope. It moves between targets with the button up and uses P and Space for the whistles and lamp drives. No outcome flags are written. Each frame advances exactly one 1/60-second step, then reads that actual canvas before yielding to the compositor. Capture can run slower or faster than playback. It does not measure the device’s live frame rate.

The recorder writes an Annex B `.h264` stream, per-second observations in `.json` and a complete `-ticks.json` trace. Keep the latter two beside the stream and use the same source revision to render sound. Each trace includes Pip’s progress on the line and an independent copy of the shutter state at every tick. The outer drive takes 192 ticks. The three flashes finish 54, 108 and 192 ticks after the drive starts. Check the take’s JSON file for the actual total duration.

The mixer checks the trace digest and reconstructs water from the recorded moon and gate inputs. It checks the opening, both water levels and flow every tick, then feeds the recorded camera and character poses into the game's original voices. Each frame spans 800 stereo samples at 48 kHz. A constant gain and short edge fades precede the 24-bit WAV and `-mix.json` sync report. Both the mix and the packager check cues such as the wheel striking its stop, the terrier launching and landing, the three lighthouse replies the bell and the calls of two startled gulls. The expected arrival of each bird’s voice includes the travel time from its perch to the camera.

The final command verifies the raw video and WAV digests, preserves video packets, assigns exact container timestamps, encodes stereo AAC and moves the index to the front. It decodes the picture and sound separately to check every frame timestamp and every audio block. Each `-delivery.json` lists the frame count, timestamp results, AAC padding, audio levels, sync error and MP4 checksum. The event sequence and simulation inputs are reproducible. Browser audio arithmetic, GPU sampling and encoder choices can vary at the byte level across runs.
