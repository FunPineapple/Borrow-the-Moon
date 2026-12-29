# Dusk reflections

The [dusk gradient](../../src/sky/bounce.ts) supplies the cool sky and warm horizon reflected in wet stone, oilskin and brass. The game varies its intensity throughout the crossing. Its shape stays fixed, so the normal build uses a prefiltered map at `public/sky/dusk.bin` that Three.js can sample at different surface roughnesses.

## Reproduce the map

Install the project dependencies with `npm ci`. [Import the artwork](../../docs/ART.md#set-up-a-working-copy) or run `npm run art:bake -- sky` to generate all three sky outputs. The bake uses the installed Three.js r180, Playwright and a local Chrome with WebGL 2 and floating-point color buffers. All inputs are local. From the project root, run the verification command to regenerate the lighting in memory and compare every half-float word with the local file.

```sh
node tools/sky/bakeDusk.mjs --verify
```

To save a fresh candidate, give the tool a new filename. It leaves the original gradient and existing files untouched.

```sh
node tools/sky/bakeDusk.mjs --output dusk-next.bin
```

The [bake](bakeDusk.mjs) runs Three's prefilter twice. It checks that both passes agree and every value survives the half-float round trip. Five moving views compare the uploaded result with the live filter across seven polished and matte materials. The final report includes the graphics device, Chrome version, input hash and both output hashes.

GPU arithmetic can vary across drivers. The supplied map was made on an NVIDIA RTX 5070 Ti with Chrome 159.0.8154.113 using ANGLE D3D11. Verification compares decompressed words, so differences in gzip packaging do not affect the result. Inspect any differences on another device with the moving camera and water reflections before adopting a new bake.

## Updating the supplied asset

The 128 × 64 input becomes a 336 × 128 CubeUV texture. The file stores gzip-compressed, little-endian RGBA16F samples in linear sRGB, including the gutters. Its decoded length is 344,064 bytes. Serve the file as an ordinary binary asset. The browser must still receive a gzip stream after any HTTP content decoding.

For an approved replacement, put the candidate at `public/sky/dusk.bin` and use the reported `raw` SHA-256 for `signature` in the [loader](../../src/sky/prefilter.ts). Review the binary and update the compressed and raw SHA-256 values in [the distribution audit](../audit.mjs) and the affected [art pack hashes](../artwork.mjs). If the gradient changed, update the `sourceRGBA` expectation in [its test](../../src/sky/prefilter.test.ts). Run the verification command again and then `npm run check`. A Three.js upgrade calls for a review of its CubeUV layout and sampler settings.

If the file is missing, invalid or late, or the browser lacks the decoder or digest API, the original gradient is filtered on the device. This decision happens before the first reflection and remains in effect for the scene.
