# Tern Head lighting transfer

The village receives skylight through its own irregular roofs, jambs, chimneys and outcrops. Static occlusion is computed before distribution. The two packed binary files under `public/village/ambient` are generated output. A player fetches only the profile being used.

The [release art pack](../../../docs/ART.md#set-up-a-working-copy) includes both maps. Run `npm run art:bake -- cpu` for a full CPU rebuild, including the surface textures and quay lamps. To regenerate only the skylight with Node, run the following commands from the project directory after `npm ci`.

```sh
node --import tsx tools/village/ambient/bake.ts
node --import tsx tools/village/ambient/bake.ts --verify
```

The first command rebuilds both profiles. The second computes the same amounts independently and checks for identical bytes without changing the stored output. Run the bake after changing the world geometry or the order of the vertices in the village. For a fast preview, add `--quick` to the bake. It replaces the two files with a 24-direction approximation, so run the full build again before distribution.

## How the bake works

1. Construct both actual village meshes from the same source as the game. Include the waterfront and the granite shelf. Ignore moving actors and emissive or transparent details.
2. Rasterize that static geometry 112 times on the CPU with an orthographic view at 3072 × 3072, looking down from a Fibonacci distribution of directions across the upper hemisphere. Keep the closest depth in metres along each ray.
3. For every surface vertex, estimate the fraction of diffuse sky energy blocked by surrounding geometry. Weigh by incidence angle and a sky slightly brighter toward the zenith. Taper the influence of distant occluders. Pull samples slightly into the face, and allow a grazing-angle depth tolerance to avoid false self-shadowing from a coarse raster.
4. Store the result as four bits per vertex, with a separate range and geometry identifier per material. Decoding restores a normalized byte per receiving vertex. A single varying modulates indirect lighting and gently reduces hard reflections in deep recesses. The moon, flood surface, window emission, quay lamps and story lighting stay dynamic.

Each binary begins with a little-endian 32-bit format tag and 32-bit channel count. Each range has a 32-bit sampled geometry identifier and a 32-bit vertex count. Coverage values follow without inter-range padding, lower nibble first. A channel with an unmatched identifier or count retains neutral lighting. If the file is absent or truncated, the original materials still render.

For a matched-camera comparison, open the game with `?no-village-ao` to omit the transfer. The result is an approximation at vertex resolution, especially under small overhangs on the lower-detail profile. A hidden second occluder along a ray can be missed by the distance weighting. Closed roofs and broad steps therefore use soft contact shading rather than hard directional shadow boundaries.
