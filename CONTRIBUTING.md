# Working on the harbor

Start with a [first crossing](README.md#play). A change near the sluice can affect the dog’s landing, the route home and the sound of a boot touching stone.

## Set up

Install Node.js 22.13 or newer with npm. Use the locked versions with `npm ci`. Run `npm run check:source` before preparing any images. This checks TypeScript, the source archive and every suite that works without the generated maps. The same check runs on Linux and Windows in GitHub Actions.

For a playable build, put the matching `Borrow-the-Moon-art.bin` from the game’s **Source & license** menu beside `package.json`. Run `npm run art` and `npm run art:check`. The [art guide](docs/ART.md) explains how to render your own copy and how to change materials. The two lunar survey maps are already present.

Use `npm run dev` for live editing. Run `npm run check` before sharing a change. It includes map checks, the complete test suite and a production build. If your change affects play, [try it in a browser](tools/qa.md) with standard and reduced motion. Try a narrow screen, a keyboard and a first visit without a saved completion.

## Send a change

- Describe what the player sees, the route to reproduce it and the checks you ran. For a visual change, include comparable views at the same tide and camera angle. For performance work, give the browser, viewport, quality and frame timings.
- Keep builds, screenshots, source downloads and generated maps out of Git. Update the recipe and its expected digests when changing prepared art.
- Add new game source files to the matching directory in [the download inventory](tools/source-files.json). Remove or rename entries when their files change. Inspect the list before sharing a build. The game offers these files to anyone who opens Help. The separate presentation in `website/` has its own inventory and stays outside the game ZIP.
- Use relative paths and local assets. Keep credentials, machine paths, account details and private production notes out of the project.
- Credit work you use, retain its terms and explain its origin. Review the [source for bundled libraries](upstream/README.md), [dependency inventory](DEPENDENCIES.md) and [notices](THIRD-PARTY-NOTICES.md) when updating a dependency.

Only contribute material you have permission to share under the [project license](LICENSE). Third-party material keeps its own terms. If you distribute a modified game, identify your changes and their dates and follow the [delivery guide](docs/DELIVERY.md) to provide the corresponding source with the build.
