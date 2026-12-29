# The optional introduction

By default the game plays at the site root and the introduction lives at `/about/`. The ChatGPT Site opens with the introduction at `/` and keeps the game under `/play/`. Both layouts include a gallery, a short film about the tide and a timeline of the game's development. The GitHub mark at the top opens the [project repository](https://github.com/FunPineapple/Borrow-The-Moon) in a new tab.

## Restore the media

Run the commands from the repository root with Node.js 22.13 or newer. Choose **one** of the following sources. Both produce `.cache/about/` with the same 57 files. If you edit the article or switch releases, move the old directory aside first.

### From the editing supplement

Extract `Borrow-the-Moon-article-source.zip` into a sibling folder named `article-source`. With Python 3.11 or newer, rebuild the article from the files in `website/` and the supplied media.

```sh
python ../article-source/make.py --article website .cache/about
node website/restore.mjs --check
```

### From an extracted web release

Point the command at the matching release's `about/` directory. If the release is in a sibling folder named `release`, run

```sh
node website/restore.mjs --from ../release/about
node website/restore.mjs --check
```

This command works locally without npm packages. It checks the media names, sizes and SHA-256 hashes against [media.json](media.json) before copying. It combines those files with the eight editable article files in this directory. It never runs the release's scripts. Running it again verifies the existing `.cache/about/` directory.

## Edit the timeline

Run `node website/restore.mjs --check-source` to check the inventory and timeline paths without the media. Use `--check` to verify restored bytes.

The summary above the film appears before the first frame loads. When adding a checkpoint, update the summary in `index.html` along with `history.json` and `media.json`. The source check compares the opening totals to the last checkpoint. Keep the distinction between recorded token usage and the hypothetical API equivalent visible.

## Stage a site

Follow the [game build instructions](../README.md) to prepare `dist/`. Then run

```sh
node tools/stage-pages.mjs dist-pages --about=.cache/about
```

This prepares a local `dist-pages/` folder. To reproduce the landing-first layout, run the following commands from the same repository root after restoring the media and building the game.

```sh
node tools/stage-pages.mjs .cache/landing --about=.cache/about --landing-first
node tools/stage-pages.mjs .cache/landing --about=.cache/about --landing-first --check
```

Serve the contents of `.cache/landing/` as the static site root. The staging tool updates the Play links and cache paths. Use a fresh destination for changed builds. The staged article contains the editable HTML, CSS, JavaScript and timeline data alongside its media. The standalone game runs independently.

## Credits

The photographs, film and timeline frames come from Borrow the Moon. The original photographs, silent take and export recipes are in the editing supplement. The project's own contributions are licensed under [GNU GPL version 3 only](../LICENSE) to the extent the contributors hold rights in them. See the [project notice](../NOTICE), [credits](../docs/CREDITS.md) and [third-party notices](../THIRD-PARTY-NOTICES.md).

The small repository link uses the white Invertocat with clear space from the [official GitHub logo files](https://brand.github.com/GitHub_Logos.zip). Its SVG path is inline in `index.html`, so the page can display it offline. GitHub and the Invertocat are trademarks of GitHub, Inc. The project's GPL grant does not cover GitHub's marks. See the [GitHub Brand Toolkit](https://brand.github.com/foundations/logo) for the permitted use of a project link.
