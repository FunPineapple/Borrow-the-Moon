# Edit a sound

Use Node.js 22.13 or newer with the project dependencies installed. From the project root you can inspect every embedded clip and restore the individual WAVs without loading the game, rendering artwork or generating audio.

```sh
node --import tsx tools/foley.mjs --list
node --import tsx tools/foley.mjs --check
node --import tsx tools/foley.mjs --unpack inrush moon.wav
node --import tsx tools/foley.mjs --unpack spray1 splash.wav
node --import tsx tools/foley.mjs --unpack stepStone1 heel.wav
```

Choose a fresh output file. The [clip index](../docs/SOUND-SOURCES.md) lists the source effects and the [listening guide](../docs/FOOTFALLS.md) describes where to hear them.

## Replace a clip

Keep the onset, channel count, sample rate and exact frame count. Export an ordinary RIFF/WAVE with signed 16-bit little-endian PCM. Use a standard PCM header and at most 64 KiB of metadata and header data combined. Disable normalization and dithering for an unchanged round trip. Check loop seams and keep the original tapers at the beginning and end of a contact.

The editor prints the replacement Base64 string. Paste only the text between the existing quotes in the indicated source file. Both packing commands read the edited WAV and leave the project untouched.

| Names | WAV | Source to edit |
| --- | --- | --- |
| `inrush` | Stereo, 24 kHz | The [moon clip](../src/audio/voices.ts) starts playing at 0.57 s and loops from 1.39 s to 2.08 s. Keep channels interleaved. |
| `spray1`, `spray2`, `spray3` | Mono, 24 kHz | The same file holds the three puddle clips in array order. |
| `outerWing`, `innerWing`, `sniff`, `nuzzle`, `barkRun`, `yipRun`, `barkHome`, `yipHome`, `clapper` | Mono, 22,050 Hz | The [short effects](../src/audio/cuts.ts) store two 12-bit samples in three bytes. Edits quantize to this scale. |
| Entries marked `field` by `--list` | Mono, 24 kHz | Update the [playback data](../src/audio/field/cuts.ts) **and** the matching [master correction](foley-edits.json) as shown below. |

For a revised moon or first puddle sound, for example, run the matching command.

```sh
node --import tsx tools/foley.mjs --pack inrush edited-moon.wav
node --import tsx tools/foley.mjs --pack spray1 edited-splash.wav
```

## Preserve an edited field master

The game plays a compact version of each of the 91 clips in the field bank. To recover the exact edited WAV before compression, the tool adds a small correction to the decoded samples and verifies the resulting PCM against its SHA-256 digest. The corrections stay in the source archive. The audio engine reads only the playback data.

To update the first stone step, save the revised `heel.wav` as `edited-heel.wav`. Run both commands against the same edit.

```sh
node --import tsx tools/foley.mjs --pack stepStone1 edited-heel.wav
node --import tsx tools/foley.mjs --master stepStone1 edited-heel.wav
```

1. Put the first result between the quotes for `stepStone1` in `src/audio/field/cuts.ts`.
2. Replace the entire object after `"stepStone1":` in `tools/foley-edits.json` with the second result. Preserve the surrounding comma if present.
3. Run `node --import tsx tools/foley.mjs --check` to restore and repack every clip. Rebuild the game to distribute the new sound and its matching source.

The [encoder](foley-codec.mjs) analyzes groups of 512 samples in four stages. Each group of 32 coefficients has its own gain and precision. The two boundary samples are stored separately to preserve loop seams. The field corrections encode the differences as signed integers mapped to unsigned values, split into low and high bytes and compressed with Brotli. This preserves the original master samples even when the [playback decoder](../src/audio/field/cuts.ts) approximates them.
