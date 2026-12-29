# Capturing the harbor

All footage comes from the interactive scene. The scripts start at the shore and replay the inputs, so you can capture the whole journey without a previous playthrough.

Use Chrome and FFmpeg, then [set up the artwork](ART.md#set-up-a-working-copy) and install dependencies with `npm ci`. Open two terminals in the source root. In the first, run `npm run build` and then `npm run preview -- --port 4180 --strictPort`. In the second, run the following commands.

```sh
node tools/stills.mjs http://127.0.0.1:4180/ captures 1920
node tools/record.mjs http://127.0.0.1:4180/ short captures
node tools/record.mjs http://127.0.0.1:4180/ full captures
node tools/mix.mjs captures short full
node tools/takes-mux.mjs captures short full
```

Use a current Chrome build with an AVC High Profile 4.2 WebCodecs encoder. The recorder submits a 1920 × 1080 picture from the game canvas once per simulation tick, waits for the encoder and rejects a frame-count mismatch. For the release setting, add `--supersample` to the recording commands. Chrome renders twice the width and height and filters each frame down to the delivery size. The capture uses the same game clock and scene as play. A capture can take longer than playback. The [recording guide](../tools/capture.md) covers the two-second probe, portrait and rescue clips.

Both replays start by raising the moon. The handwheel turns at 9.4 seconds. The short take begins the reversal at 16.75 seconds and ends at 24 seconds. In the full take the keeper rescues Pip, aims the first lens, whistles for help at the red line, sends three flashes and rings the bell. At home the watcher offers a light. The keeper whistles in reply before returning the moon. The recorder follows the physical state of the crossing. Check `full.json` for the frame count and action times.

The audio recipe runs the game’s Web Audio graph in an OfflineAudioContext using the same inputs at 60 Hz, with a fixed delivery gain and short end fade. The stereo master is 48 kHz, 24 bit. The short clip omits the bell because the keeper has yet to get home. The mix uses the game’s procedural sounds and [eight short edits](FOOTFALLS.md) included with the source.

The stills script records two closed-gate views and a second refill from exactly the same camera matrix. It fails if the offshore levels differ by 0.1 mm or more or the storage history changes the water level by less than one metre. See `evidence.json` for inputs, levels and camera matrices.

## A hand on the bell

The character can finish ringing before the person playing has let go. The [input replay](../tools/takes.mjs) checks that the pointer stays engaged until the bell commits. After the bell task has retired, the rest of the real pointer path and release still run. A missing grab before commitment, or a change to a different active grip, fails the take. This distinction matters when replaying older recordings with the current controls.
