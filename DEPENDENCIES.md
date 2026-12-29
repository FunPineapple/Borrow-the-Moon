# Borrow the Moon dependencies

The [manifest](package.json) names 9 direct npm dependencies. The [lockfile](package-lock.json) fixes 81 packages in all, including 53 optional platform packages. Each row below gives the license identifier recorded by npm for that package. The project itself is excluded from the count.

## What players receive

Both editions include Three.js. Vite supplies preload helpers for the website and a wrapper for the single-file game’s inline worker. The website carries software notices in `THIRD-PARTY-LICENSES.md`. The single-file game embeds the notices in its HTML. See the [third-party notices](THIRD-PARTY-NOTICES.md) for credits and the [asset guide](docs/CREDITS.md) for the art, audio and survey data.

The Git checkout excludes `node_modules`, browser binaries and video encoders. The release source archive also includes the relevant Three.js sources. Some tools bundle other libraries internally. Their package-level license entries below describe the tools themselves. The tools’ own notices cover those internal libraries.

## Direct dependencies

| Package | Version | License | Role |
| --- | --- | --- | --- |
| `three` | 0.180.0 | MIT | Game code for 3D scenes, geometry and WebGL rendering |
| `vite` | 7.3.8 | MIT | Development server, production builds, browser preload helpers and standalone worker wrapper |
| `typescript` | 5.9.3 | Apache-2.0 | Type checking with no JavaScript output |
| `tsx` | 4.21.0 | MIT | Runs TypeScript tests and tooling in Node.js |
| `playwright` | 1.66.1 | Apache-2.0 | Browser checks, asset preparation and recording |
| `esbuild` | 0.27.7 | MIT | Bundles replay code for audio mixing. Also used by Vite and tsx. |
| `fflate` | 0.8.4 | MIT | Creates the source ZIP archive in Node.js. Also required by `@types/three`. |
| `@types/node` | 24.10.1 | MIT | Node.js declarations |
| `@types/three` | 0.180.0 | MIT | Three.js declarations |

Only `three` is a direct runtime dependency. The other 8 are development dependencies. The manifest specifies `^7.3.1` for Vite. The table gives the version selected by the lockfile.

### Browser test helper

The [Windows test helper](tools/windowsChromeQA.mjs) uses the ordered list of disabled features from [Playwright 1.66.1](https://github.com/microsoft/playwright/blob/v1.66.1/packages/playwright-core/src/server/chromium/chromiumSwitches.ts#L1-L55). The project reformatted the list and wrote a wrapper to merge additional features into a single launch option. See the [Apache 2.0 license](docs/licenses/playwright/LICENSE) and [Playwright notice](docs/licenses/playwright/NOTICE) for this source material. The helper stays in the test tools.

The [interface art generator](tools/ui/generate.mjs) calls the PNG encoder in Playwright Core’s utilities. The installed `playwright-core/lib/utilsBundle.js.LICENSE` identifies `pngjs` 7.0.0 (MIT) inside that bundle. The CSS contains generated image data. The encoder stays in the tool and has no separate lockfile entry.

## Transitive development dependencies

These 19 packages support the tools above. Players do not install them. Rollup generates module code for the browser build. Libraries installed through `@types/three` support type declarations, including declarations for features outside the game.

| Package | Version | License | Used by |
| --- | --- | --- | --- |
| `@dimforge/rapier3d-compat` | 0.12.0 | Apache-2.0 | @types/three |
| `@tweenjs/tween.js` | 23.1.3 | MIT | @types/three |
| `@types/estree` | 1.0.11 | MIT | Rollup |
| `@types/stats.js` | 0.17.4 | MIT | @types/three |
| `@types/webxr` | 0.5.24 | MIT | @types/three |
| `@webgpu/types` | 0.1.74 | BSD-3-Clause | @types/three |
| `fdir` | 6.5.0 | MIT | tinyglobby, Vite |
| `get-tsconfig` | 4.14.8 | MIT | tsx |
| `meshoptimizer` | 0.22.0 | MIT | @types/three |
| `nanoid` | 3.3.20 | MIT | PostCSS |
| `picocolors` | 1.1.1 | ISC | PostCSS |
| `picomatch` | 4.0.7 | MIT | tinyglobby, Vite, optional peer of fdir |
| `playwright-core` | 1.66.1 | Apache-2.0 | Playwright, interface art generator |
| `postcss` | 8.5.35 | MIT | Vite |
| `resolve-pkg-maps` | 1.0.0 | MIT | get-tsconfig |
| `rollup` | 4.71.1 | MIT | Vite |
| `source-map-js` | 1.3.0 | BSD-3-Clause | PostCSS |
| `tinyglobby` | 0.2.17 | MIT | Vite |
| `undici-types` | 7.16.0 | MIT | @types/node |

## Optional platform packages

These 53 transitive dependencies support local development. npm selects compatible packages for the host. The lockfile covers multiple systems. Optional peers without a resolved package entry are outside this inventory.

| Package | Version | License | Role |
| --- | --- | --- | --- |
| `fsevents` | 2.3.3 | MIT | macOS file watching for Rollup, tsx, Vite |

### Native esbuild executables

| Package | Version | License |
| --- | --- | --- |
| `@esbuild/aix-ppc64` | 0.27.7 | MIT |
| `@esbuild/android-arm` | 0.27.7 | MIT |
| `@esbuild/android-arm64` | 0.27.7 | MIT |
| `@esbuild/android-x64` | 0.27.7 | MIT |
| `@esbuild/darwin-arm64` | 0.27.7 | MIT |
| `@esbuild/darwin-x64` | 0.27.7 | MIT |
| `@esbuild/freebsd-arm64` | 0.27.7 | MIT |
| `@esbuild/freebsd-x64` | 0.27.7 | MIT |
| `@esbuild/linux-arm` | 0.27.7 | MIT |
| `@esbuild/linux-arm64` | 0.27.7 | MIT |
| `@esbuild/linux-ia32` | 0.27.7 | MIT |
| `@esbuild/linux-loong64` | 0.27.7 | MIT |
| `@esbuild/linux-mips64el` | 0.27.7 | MIT |
| `@esbuild/linux-ppc64` | 0.27.7 | MIT |
| `@esbuild/linux-riscv64` | 0.27.7 | MIT |
| `@esbuild/linux-s390x` | 0.27.7 | MIT |
| `@esbuild/linux-x64` | 0.27.7 | MIT |
| `@esbuild/netbsd-arm64` | 0.27.7 | MIT |
| `@esbuild/netbsd-x64` | 0.27.7 | MIT |
| `@esbuild/openbsd-arm64` | 0.27.7 | MIT |
| `@esbuild/openbsd-x64` | 0.27.7 | MIT |
| `@esbuild/openharmony-arm64` | 0.27.7 | MIT |
| `@esbuild/sunos-x64` | 0.27.7 | MIT |
| `@esbuild/win32-arm64` | 0.27.7 | MIT |
| `@esbuild/win32-ia32` | 0.27.7 | MIT |
| `@esbuild/win32-x64` | 0.27.7 | MIT |

### Native Rollup bindings

| Package | Version | License |
| --- | --- | --- |
| `@rollup/rollup-android-arm-eabi` | 4.71.1 | MIT |
| `@rollup/rollup-android-arm64` | 4.71.1 | MIT |
| `@rollup/rollup-android-x64` | 4.71.1 | MIT |
| `@rollup/rollup-darwin-arm64` | 4.71.1 | MIT |
| `@rollup/rollup-darwin-x64` | 4.71.1 | MIT |
| `@rollup/rollup-freebsd-arm64` | 4.71.1 | MIT |
| `@rollup/rollup-freebsd-x64` | 4.71.1 | MIT |
| `@rollup/rollup-linux-arm-gnueabihf` | 4.71.1 | MIT |
| `@rollup/rollup-linux-arm-musleabihf` | 4.71.1 | MIT |
| `@rollup/rollup-linux-arm64-gnu` | 4.71.1 | MIT |
| `@rollup/rollup-linux-arm64-musl` | 4.71.1 | MIT |
| `@rollup/rollup-linux-loong64-gnu` | 4.71.1 | MIT |
| `@rollup/rollup-linux-loong64-musl` | 4.71.1 | MIT |
| `@rollup/rollup-linux-ppc64-gnu` | 4.71.1 | MIT |
| `@rollup/rollup-linux-ppc64-musl` | 4.71.1 | MIT |
| `@rollup/rollup-linux-riscv64-gnu` | 4.71.1 | MIT |
| `@rollup/rollup-linux-riscv64-musl` | 4.71.1 | MIT |
| `@rollup/rollup-linux-s390x-gnu` | 4.71.1 | MIT |
| `@rollup/rollup-linux-x64-gnu` | 4.71.1 | MIT |
| `@rollup/rollup-linux-x64-musl` | 4.71.1 | MIT |
| `@rollup/rollup-openbsd-x64` | 4.71.1 | MIT |
| `@rollup/rollup-openharmony-arm64` | 4.71.1 | MIT |
| `@rollup/rollup-win32-arm64-msvc` | 4.71.1 | MIT |
| `@rollup/rollup-win32-ia32-msvc` | 4.71.1 | MIT |
| `@rollup/rollup-win32-x64-gnu` | 4.71.1 | MIT |
| `@rollup/rollup-win32-x64-msvc` | 4.71.1 | MIT |
