# Borrow the Moon

A keeper waits by a blue door. A little dog is stranded in the last boat. Across the water, a lighthouse sweeps the bay. Lift the moon to uncover a drowned street. To get them both home, you’ll have to flood it again.

**Drag the moon up or right to start.** Press **?** for controls. Checkpoint selection unlocks after your first homecoming. Play in a browser with WebGL 2 and graphics acceleration. All game assets load locally without an account, API key or model service.

[Play](#play) · [Checkpoints](#checkpoints) · [Art guide](docs/ART.md) · [Sound guide](docs/FOOTFALLS.md) · [Production log](docs/PROCESS.md) · [Credits](docs/CREDITS.md)

## Open the game

**Playing from a download?** Extract `Borrow-the-Moon.html` and open it in a browser. Everything needed to play is inside that one file. The split site has a separate `index.html` for static hosting.

**Hosting the game?** The [delivery guide](docs/DELIVERY.md) covers both editions and the optional Cloudflare Pages package. The game opens directly at the site root.

**Editing the introduction?** The Git repository also includes a separate `website/` directory with the editable time-lapse, captions and presentation. Its guide explains how to restore the historical images from the web release. The introduction works independently of the game’s source ZIP.

## Run from source

Use Node.js 22.13 or newer with npm. Node 24 is recommended. The repository includes the game, tests, tools, recipes and two compact lunar survey maps. You can check the source before preparing any artwork.

```sh
npm ci
npm run check:source
```

To play, open **? → Source & license** in the matching game and download the prepared art pack. Save it as `Borrow-the-Moon-art.bin` beside `package.json`. The build checks the pack and installs the twelve maps. If you have an extracted website, `npm run art -- --from path/to/site` can read the maps directly. To render them from scratch, follow the [art guide](docs/ART.md) and run `npm run art:bake`.

```sh
npm run art
npm run art:check
npm run check
npm run preview -- --port 4180 --strictPort
```

Open [the local preview](http://127.0.0.1:4180/). Stop with Ctrl+C. For live editing, use `npm run dev` and [the development server](http://127.0.0.1:5173/).

**Previewing a split site ZIP?** Extract it and run `python -m http.server 4180 --bind 127.0.0.1` in the directory containing `index.html`, then open the same preview link. Serve the whole directory over HTTP.

## Play

At the first bend, the sea falls away but the court stays flooded. Give the brass rim a quarter turn in either direction or pull straight from the hub. Hold the wheel to watch the water drain, then let go to walk on.

The keeper walks on his own. A whistle on a clear stretch quickens his step. After the first lamp catches, whistle to send Pip ahead. If the tide cuts them off, raise the moon and wait for the stones to clear.

| Action | Mouse or touch | Keyboard |
| --- | --- | --- |
| Raise or lower the moon | Up or right to raise, down or left to lower | ↑ or → to raise, ↓ or ← to lower |
| Reach low or high water | Drag all the way up or down | End for low water, Home for high |
| Open or close the gate | Tap the wheel, or use **Lift the sluice** when offered | G, or Enter when prompted |
| Adjust the gate partway | Draw a circle from the hub or rim, or slide a spoke. Reverse to back up. | ] to raise, [ to lower |
| Haul the skiff, aim the first lamp or ring the bell | Drag the boat or towline, beam or bell rope | Hold Space separately at each stop |
| Send Pip to the cord | Tap Pip, the keeper or the red cord | P or a fresh press of Space |
| Signal the lighthouse | Tap the second lamp twice, then hold and release it | Hold Space for all three flashes |
| Knock | Tap a blue door while its ring is above water. Zoom out at the shore to see both. At Home, try No. 13 before it opens. | K |
| Whistle | Tap the keeper, Pip or the person at the house at Home | P |
| Scratch Pip’s ears at Home | Hold Pip or the keeper, or press again as Pip offers a paw | Hold P |
| Orbit and tilt | Drag the scenery | A / D and W / S |
| Zoom | Scroll or pinch | + / − |
| Switch between opening view and follow view | Crosshair. After a manual camera move, the first press restores framing. | C |
| Resume following | **Find the keeper** when offered | F |
| Restart at the shore | Curved arrow | R |
| Inspect the tide | Waves | I |
| Toggle sound | Speaker | M |
| Help, credits and unlocked checkpoints | Question mark | ? or / |
| Hide or restore controls | **Hide controls** in help, then tap open water | H |

After the third reply from the lighthouse, look for a light in the roof across the water. Pull the bell. Watch the keeper and Pip walk clear of the bell frame. A lamp comes on behind the bottles, just to the left of No. 13.

At the shore, look at the numbers on the doors. Listen for a reply from across the water. At Home, try calling Pip again once the downstairs window lights. Watch for a familiar signal.

Sound starts with a gesture. Some touch browsers wake the audio device when you lift your finger. Give the moon a quick flick, then listen for the change from granite to a splash as the keeper reaches the court. **M** toggles the sound.

**Reduced motion** in help starts from your system preference and holds the camera still between landmarks. Use Tab and Enter for buttons. Escape closes help, leaves inspection or restores the controls.

## Checkpoints

Finish the crossing and return the moon. When the ending appears, **? → Play from a checkpoint** unlocks seven places to revisit. Choosing one replaces your current crossing and replays the simulation up to that point.

On a first visit even a checkpoint link starts at the shore. The game remembers completion in this browser for this site. It saves no position or personal details. If storage is unavailable, you can still replay locations until you close or reload the page. **R** returns to shore and keeps replay unlocked. Standalone files may have separate storage.

<details>
<summary>Show the route, checkpoint URLs and solutions</summary>

After completing the game, append the query to the game URL. Remove the query to begin at the shore.

| Checkpoint | URL query | What to do |
| --- | --- | --- |
| Shore | — | Raise the moon. Let the water fall. For a detour, zoom out at the start and knock at the net loft. When the water clears the ring on the eastern arch, try the other door. K chooses an untried door in view first. |
| Sluice | `?chapter=gate` | Open the gate and watch the court empty. |
| Skiff | `?chapter=skiff` | Lower the moon until Pip’s boat floats. Pull it or its line toward the keeper. A few short pulls work too. Watch the red float as the line comes tight. If the landing is still underwater after the boat ties up, raise the moon so Pip can jump. |
| Lamp | `?chapter=signal` | Drag the beam to the next lens and hold it steady until the light catches. |
| Pip | `?chapter=cord` | Tap Pip to pull the red cord. Three lamps light up along the road. You can also send him ahead while the keeper walks. |
| Beacon | `?chapter=beacon` | Tap the lamp twice for two short flashes. Hold and release for the long one. The lighthouse answers each flash before its beam starts turning. Three taps work too. |
| Bell | `?chapter=bell` | Pull the bell rope down. |
| Home | `?chapter=return` | You can whistle to the person upstairs or knock at No. 13. Lower the moon all the way. Watch for a blue glow on the road. Pip runs ahead and the keeper follows him up the steps to the open door. |

**Keyboard route.** Press **End**, then **G** at the wheel. At the skiff press **Home**, wait for it to float, hold **Space** until it’s tied up, then press **End**. Hold **Space** to aim the first lamp. Release it, then press **P** or tap **Space** to send Pip to the cord. Hold **Space** at the second lamp until the lighthouse answers all three flashes. Release it and hold it again at the bell. At the steps, press **Home** to return the moon. A final whistle with **P** is optional.

**One more ebb.** Try raising the moon while Pip is still running. Watch him and the keeper turn and meet on the fourth step before they come down the rest of the way. Press **F** to resume following if you moved the camera. If you called at Home, the kitchen lights stay on. Whistle again and watch the left kitchen window for a familiar signal. With reduced motion, Pip stays with the keeper at the quay.

</details>

Append `?classic` for the shorter crossing with the original tide and sluice puzzle.

## Try the same moon twice

1. Press **R**, **C**, **I**, then **End**. Wait about ten seconds with the gate shut. The sea settles near −0.94 m. Water behind the wall stays near +1.14 m.
2. Press **G**, let the court drain for twelve seconds, then press **G** again. Give the sea four more seconds to settle. The moon, sea, gate and camera match the first view. The court now sits near −0.39 m, below the crossing, with water left in the deeper gutter.
3. Press **Home**. After the sea spills over the sill and both levels settle, press **End** to restore the first state. To see flow reverse, open the sluice on the retained pool, wait one second and press **Home** while it is draining.

**Harbor** measures the water outside the gate. **Pool** measures the water held in the court. The gauge also shows the gate lift, stone moisture and flow through the opening. Arrows show local currents. The white tick follows the keeper on the graph.

**Follow one stone.** Slide across the graph or Tab to it and use the arrows. The gold ring marks the sample. The distance is measured from the doorstep along the road. Read its water depth, then its time in air and the moisture left in the stone. Try the approach at 5 m and the middle of the pool at 11 m. With the gate closed you can watch one dry while the other stays underwater. Press Enter to return the arrows to the moon. Press **I** again to restore story cues.

## Rendering and testing

Automatic quality starts with lighter assets on phones, on most touch devices, and when the browser reports limited memory, very few CPU cores or a preference to save data. Large tablets with enough reported memory and cores can start with full detail. During play, sustained slow frames lower the drawing resolution. Smooth play can bring it back. The scene, controls and simulation stay the same.

Use `?quality=low` to save memory, `?quality=high` for full detail, or `?quality=capture&hidden&mute` for a clean, high-resolution view. These settings, `?manual` and `?profile` keep the resolution policy fixed. Combine options like `?chapter=skiff&quality=low`. All settings simulate in 1/60 s steps.

`npm run check` runs `npm run typecheck`, `npm test` and `npm run build` with the prepared artwork. See [Contributing](CONTRIBUTING.md) for the checks you can run on a fresh clone.

On Windows the browser tools apply [Chromium’s test workaround](https://github.com/chromium/chromium/commit/6ee1626275778a5ce47b4d4dea84f90a680848e4) to temporary Chrome and Edge profiles. When adding a test, pass the complete Chromium launch options through [windowsChromeQA](tools/windowsChromeQA.mjs). Check its switch list when updating Playwright. Firefox, WebKit and the playable site use their usual settings.

| Check | Command or guide |
| --- | --- |
| Check the submerged walls and blade travel on both tiers | Run `node --import tsx tools/wallcheck.mjs`, then repeat with `--quality=low` |
| Check the ebb, returning swell, trapped pool and grounded boats in Chrome | Run `node tools/swell.mjs` after building. See [what it measures](tools/qa.md#measure-a-passing-swell) |
| Extended reversal and refuge tests | Set `MOON_SWEEP=1` in the environment, then run `npm test` |
| Compare the current build with a fresh build and inspect local asset references | `node tools/audit.mjs --brotli` |
| Play the built site with mouse, emulated touch and keyboard in Chrome | `node tools/qa.mjs` with Chrome installed |
| Test browser engines, interrupted actions, checkpoint links and graphics recovery | [Browser test guide](tools/qa.md) |
| Measure loading, frame intervals and repeated cycles | [Performance guide](tools/perf.md) |
| Reproduce gameplay recordings and comparison stills | [Capture guide](docs/CAPTURE.md) |

Browser checks use Playwright. WebKit and touch emulation cannot establish performance on an actual phone.

## Publish a static build

Use `npm run build:pages` for a Cloudflare Pages folder with cache rules and a custom 404 page. For other static hosts, deploy the **contents of `dist/`** over HTTPS. Keep the complete build together, including `LICENSES.txt`, `Borrow-the-Moon-source.zip`, `Borrow-the-Moon-art.bin`, `THIRD-PARTY-LICENSES.md` and the [lunar data notice](public/sky/NOTICE.txt). Use normal JavaScript, CSS, ZIP and WebP content types and `application/octet-stream` for `.bin` files. Relative paths work at the root or in a subdirectory with a trailing slash.

Revalidate `index.html` and unversioned files on each visit. Cache the hashed files inside `assets/` longer. Use gzip or Brotli for the page, scripts, styles and binary fields. Serve missing files as errors so the game can recover. The game loads one set of maps for the chosen quality. Publish both sets together when replacing the site.

Test a fresh load, a wheel drag, a direct chapter link, a restart and a refresh. Check that you can drag the moon even if `village/rooms/` is still loading. The [opening study](docs/ARRIVAL.md) explains the loading screen, recovery links and frame measurements.

## Explore the source

Borrow the Moon uses TypeScript, Three.js and Vite. The lunar surface draws on [NASA’s LOLA survey data](public/sky/NOTICE.txt).

- [Water storage and exchange](src/sim/flow.ts), [wetness history](src/sim/history.ts) and [shared elevations](src/layout/index.ts) drive the crossing. The accelerated tide uses three connected harbor reaches and a separate courtyard. Local wave shapes and current streaks are visual approximations.
- [Where the waterfall begins](docs/THE-CURRENT.md) follows the light on a patch of water from the moment the gate moves. It also shows how player feedback changed the camera, the sky and the submerged road.
- [From the curb to the kitchen](docs/AT-THE-DOOR.md) follows the water across the first curb, under the raised blade and up to a door where the keeper can finally see inside.
- [Behind the glass](docs/BEHIND-THE-GLASS.md) looks into the six rooms of No. 13 and follows two first visits from an aiming puzzle to the knock on the door.
- [The other cup](docs/THE-OTHER-CUP.md) follows 17 original Blender scenes from the workshop to a handful of lit panes. The [room recipes](tools/rooms/README.md) are included.
- [Working quay](docs/QUAYSIDE.md) follows the oilcloth, the catches on ice and the last few centimetres between the cart and the stair rail.
- [After the bell](docs/AFTER-THE-BELL.md) shows which rooms made it into this version and how two lamps answer events in the street.
- [Boat contacts](src/boats/), [journey decisions](src/journey/), [keeper animation](src/keeper/), [Pip](src/terrier/) and [harbor audio](src/audio/) respond to the same world state.
- [What the keeper hears](docs/FOOTFALLS.md) follows a flick of the moon, the keeper’s first wet footstep and two startled gulls. The [sound sources](docs/SOUND-SOURCES.md) trace 104 clips to 30 original OpenAI Sound effects. The [WAV editor](tools/foley.md) lets you change them individually.
- [Story and checkpoints](src/story/state.ts), [controls](src/interaction/) and [camera](src/camera/) connect physical events to the player’s view.
- The [commission](docs/COMMISSION.md), [production log](docs/PROCESS.md) and [studio dispatches](docs/STUDIO.md) document how GPT-6.3 Astra in Codex helped build the game.

## License

Borrow the Moon is offered under the [GNU General Public License version 3 only](LICENSE) (`GPL-3.0-only`), without warranty. The [project notice](NOTICE) explains the scope of the grant. Third-party works retain their own terms. See [credits](docs/CREDITS.md), [third-party notices](THIRD-PARTY-NOTICES.md) and the [dependency inventory](DEPENDENCIES.md).

Both editions offer the matching source, art and notices under **? → Source & license** from the first visit. The source ZIP includes the [upstream sources](upstream/README.md) for the libraries shipped in the game. Keep these downloads available with every distributed build.
