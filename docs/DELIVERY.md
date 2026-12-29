# Two ways to play

The same WebGL 2 game runs from ordinary static files or from one self-contained HTML document. The controls, checkpoints, simulation and detail settings are shared. No backend, account, service worker or API key is required to play.

| Starting point | How to open it |
| --- | --- |
| `Borrow-the-Moon.html` | Extract the file first if it is in a ZIP. Double-click it or choose **Open file** in a browser. You may move or rename it. |
| `dist/` | Place the complete directory on an HTTP or HTTPS static host. Keep the trailing slash if you use a subdirectory. |
| `dist-pages/` | Put its contents at the root of a Cloudflare Pages site. By default the game opens at `/` and the optional introduction lives at `/about/`. |

## Build from source

Install Node.js 22.13 or newer. In a clean source directory, install the locked dependencies with `npm ci`. You can run `npm run check:source` immediately. For a playable build, save the matching `Borrow-the-Moon-art.bin` from **? → Source & license** beside `package.json` and run `npm run art`. You can also [rebuild the artwork](ART.md) from the included recipes. Run `npm run art:check`, then choose the output you need.

```sh
npm run build
npm run build:offline
npm run build:pages
```

The first command builds the split site. The second writes `Borrow-the-Moon.html` next to `package.json` without changing `dist/`. The third rebuilds the split site and prepares a separate `dist-pages/` folder. You can run any one of these commands independently.

The offline builder embeds both graphics tiers and the chart worker, styles, JavaScript, map data, notices and a corresponding source archive. The browser selects one tier when starting the game. For a second copy, use `npm run build:offline -- second.html`. The builder refuses to replace existing files.

### Provide the matching source

Ship the complete site with `LICENSES.txt`, `Borrow-the-Moon-source.zip` and `Borrow-the-Moon-art.bin` beside `index.html`. The game links to all three in Help. The standalone edition serves the same files from inside the document. The source ZIP includes the editable game, recipes, notices and [library sources](../upstream/README.md). You can make it separately with `npm run source` and compare an existing one with `npm run source -- --check`.

Check [the source list](../tools/source-files.json) and [GPL version 3](../LICENSE) before redistribution. Mark modifications and dates, keep the license and notices, and provide access to the corresponding source at no extra charge for as long as the game is offered. Rebuild the downloads with each change. If you supply a separate introduction, retain and offer its editable contents as well.

To stage an existing, tested `dist/` directly, run `node tools/stage-pages.mjs`. Pass a new folder as the first argument to preserve previous releases. For example, `node tools/stage-pages.mjs site-2 --about=welcome` includes an introduction from `welcome/index.html`. Its Play links must lead to `../`. Add `--landing-first` to open the introduction at `/` and route Play to `/play/`. Use the same arguments plus `--check` to verify an existing folder.

Keep the introduction's linked stylesheets and scripts beside its index. Place pictures and video under `media/`. Use quoted local paths, including for deferred sources and posters. The staging tool checks HTML references, CSS image URLs and literal asset paths in scripts. Leave out unused exports. The courtyard loop uses a silent MP4, a matching poster and a GIF fallback. The page loads these separately from the game.

### Including a development time-lapse

Include `history.json` beside the introduction's index and the 16:9 WebP stills under `history/`. Start at `history/01.webp` and number each checkpoint consecutively.

The JSON holds a `note` and a `frames` array. Each frame records its relative `file`, numeric `checkpoint`, visible `label`, descriptive `alt` and `cumulativeTokens`. The optional `cachedTokens` field counts input already served from cache within that total. Use `null` when a count is unavailable. Known counts must never decrease. The staging tool checks the sequence, labels, totals, file references and image dimensions. Play opens the game at the site root. Visiting the game directly skips the introduction and its images.

The time-lapse can include the hypothetical API equivalent in USD for a project made in Codex. Provide integer `estimateCents` and `sinceCents` on every frame for the cumulative and interval estimates. Independent rounding can introduce a one-cent difference. The expandable breakdown splits the count into `cachedTokens`, `uncachedInputTokens` and `outputTokens`. Their corresponding cumulative amounts are `cachedInputCents`, `uncachedInputCents` and `outputCents`. Every token belongs to one category.

The development figures use the [standard GPT-6.3 Astra prices](https://developers.openai.com/api/docs/models/gpt-6.3-astra) from December 28, 2026 and assume the same cache hits. The team built the game with Codex on Pro 500. Three global usage resets were issued during development. No API was used. The estimate excludes subscription costs, separate cache writes, tool charges, premium modes and discounts.

## Static hosting

The browser can cache the split JavaScript and CSS separately, skip assets for the other graphics tier, and load interior room plates once the crossing has begun. Keep the generated paths intact, including `THIRD-PARTY-LICENSES.md` and `sky/NOTICE.txt`. Serve `.bin` files as binary data. Some contain their own gzip stream. Leave that stream inside the response body after any automatic transport compression has been decoded.

For Cloudflare Pages, the staging tool writes [cache rules](https://developers.cloudflare.com/pages/configuration/headers/) only for content-hashed scripts and styles. The other files keep the host's normal revalidation. The [top-level error page](https://developers.cloudflare.com/pages/configuration/serving-pages/) gives missing assets a real 404 response. A manual Pages [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) accepts the folder or a ZIP with `index.html` at the archive root. Wrangler accepts a folder. The build commands only prepare local files.

## Verify a release

After building both formats in the same directory, run the following commands.

```sh
node tools/audit.mjs --brotli
npm run check:offline
node tools/build-offline.mjs --check --receipt
```

The site audit compares every file to a fresh build. The offline check rebuilds in memory, compares the full document and decodes each embedded map against its original. A receipt records the HTML's name, byte length and SHA-256 plus the SHA-256 of the site tree. The site hash uses the same path ordering as the [browser harness](../tools/qa-snapshot.mjs). Keep these reports outside the published folder.

To check play, disconnect the browser from the network and open the standalone file. Confirm that the first crossing starts at the shore and that Help offers source downloads. Complete the crossing, return the moon and choose a checkpoint in Help. Press R to restart. On the hosted site, try a direct link such as `?chapter=bell` before and after completion. The first visit starts at the shore. A returning player with stored completion starts at the bell. Both editions need WebGL 2 and a browser that allows scripts.
