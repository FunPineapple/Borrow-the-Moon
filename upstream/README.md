# Source supplied with a release

Run `npm ci` from the project root. Then run `node tools/source-archive.mjs` to create `Borrow-the-Moon-source.zip` or `node tools/source-archive.mjs --check` to compare an existing copy byte for byte. A different ZIP name may follow either command. The writer never replaces an existing file. Both commands work in an extracted source archive without Git.

The repository carries the original helper sources below and their license notices. The download also carries the 383 editable modules needed by Three.js's WebGL and core entries, the three example modules used in the game, the unminified core and module builds, and the Three.js and Vite package metadata. The archive tool reads these 390 additional files from the locked installation each time. It ignores any earlier copies under this folder. Generated art is supplied separately. Follow the [project instructions](../README.md) to import or rebuild it.

## Origins

- [Three.js r180 build configuration](https://github.com/mrdoob/three.js/blob/r180/utils/build/rollup.config.js) is unmodified. [Three.js license](three/LICENSE) comes from the published `three@0.180.0` package.
- Vite 7.3.8 provides the unmodified [import analysis](https://github.com/vitejs/vite/blob/v7.3.8/packages/vite/src/node/plugins/importAnalysisBuild.ts), [module preload](https://github.com/vitejs/vite/blob/v7.3.8/packages/vite/src/node/plugins/modulePreloadPolyfill.ts) and [worker](https://github.com/vitejs/vite/blob/v7.3.8/packages/vite/src/node/plugins/worker.ts) plugins. The [Vite license](vite/LICENSE) is its core MIT notice from the [release license file](https://github.com/vitejs/vite/blob/v7.3.8/packages/vite/LICENSE.md). See the [third-party notices](../THIRD-PARTY-NOTICES.md) for additional credits.

## Rebuild the WebGL modules

The release ZIP carries the 383 source modules that the two Three.js WebGL entries reference. The WebGPU and TSL entries are outside this build. The regular game build uses the installed packages.

To rebuild the pair independently, run `npm ci` in the extracted source root. Save this script as `.cache/build-webgl.mjs` in a new `.cache/` folder and run `node .cache/build-webgl.mjs` from the root. It uses Rollup from the lockfile and adapts the shader processing and license banner from [Three.js r180](three/utils/build/rollup.config.js) under its [MIT license](three/LICENSE). It writes a new `upstream/three/webgl/` directory and stops if it already exists.

```js
// From the release source ZIP root after npm ci.
import { rollup } from 'rollup'
import { mkdir, writeFile } from 'node:fs/promises'

const folder = 'upstream/three'
const bundle = await rollup({
  input: {
    'three.core.js': folder + '/src/Three.Core.js',
    'three.module.js': folder + '/src/Three.js'
  },
  preserveEntrySignatures: 'allow-extension',
  plugins: [{
    name: 'three-glsl',
    transform(code, id) {
      if (!id.endsWith('.glsl.js')) return
      return code.replace(/\/\* glsl \*\/`(.*?)`/gs, (_, shader) =>
        JSON.stringify(shader.trim().replace(/\r/g, '')
          .replace(/[ \t]*\/\/.*\n/g, '').replace(/[ \t]*\/\*[\s\S]*?\*\//g, '')
          .replace(/\n{2,}/g, '\n')))
    }
  }]
})
try {
  const { output } = await bundle.generate({
    format: 'esm', minifyInternalExports: false, entryFileNames: '[name]',
    banner: '/**\n * @license\n * Copyright 2010-2025 Three.js Authors\n * SPDX-License-Identifier: MIT\n */'
  })
  await mkdir(folder + '/webgl')
  for (const item of output) {
    if (!['three.core.js', 'three.module.js'].includes(item.fileName)) throw Error('Review changed module graph')
    await writeFile(folder + '/webgl/' + item.fileName, item.code, {flag:'wx'})
  }
} finally {
  await bundle.close()
}
```

For the unmodified release, compare both outputs byte for byte against the same files in `upstream/three/build/`. When editing the library, keep the source and rebuilt modules together and update the package inputs and checks described below. The archive tool reads its library files from the installed packages.

## Maintaining the archive

When adding, renaming or removing a project source file, update [the inventory](../tools/source-files.json). Each key is a folder relative to the project root. The empty key holds root files. Keep the basenames in each array sorted. Include only editable inputs, tests, build tools, documentation, notices and configuration. Never list generated art or installed packages there.

For a dependency update, inspect the new build inputs, refresh the corresponding original sources and licenses and update the version, npm integrity and SHA-256 values in [the archive tool](../tools/source-archive.mjs). The installed-source digest covers the selected package files in sorted archive path order. Hash each UTF-8 path followed by a zero byte and the file's 32-byte binary SHA-256. Use a clean installation from the new lockfile to verify those inputs before changing a pin. Rebuild both editions from the new archive and check them against the original build.
