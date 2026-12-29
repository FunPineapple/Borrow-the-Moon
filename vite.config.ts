import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, version } from 'vite'
import { packedMaps } from './tools/packMaps'
import { download, DOWNLOADS, LICENSES, SOURCE } from './tools/downloads.mjs'

// The generated license table counts packages imported by the application.
// The two Vite preload helpers enter through virtual modules. Include their
// core license in the same file, including in-memory and subpath builds.
const licenses = 'THIRD-PARTY-LICENSES.md'
const root = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  base: './',
  plugins: [{
    name: 'source-downloads',
    apply: 'serve',
    configureServer(server) {
      // These are generated only on request. Never expose the working tree
      // or accept a filename from a request as a filesystem path.
      server.middlewares.use((req, res, next) => {
        const name = DOWNLOADS.find(file => req.url?.split('?')[0] === '/' + file)
        if (!name || !['GET', 'HEAD'].includes(req.method || '')) return next()
        const bytes = download(root, name)
        res.setHeader('Content-Type', name === LICENSES ? 'text/plain; charset=utf-8'
          : name === SOURCE ? 'application/zip' : 'application/octet-stream')
        res.setHeader('Content-Length', bytes.length)
        res.setHeader('Cache-Control', 'no-store')
        res.end(req.method === 'HEAD' ? undefined : bytes)
      })
    },
  }, {
    name: 'coastal-fields',
    apply: 'build',
    config(config) {
      return { define: { __PACK_MAPS__: config.publicDir !== false } }
    },
    generateBundle() {
      // The standalone build sets publicDir to false and reads its
      // original maps from inside the document.
      const folder = this.environment.config.publicDir
      if (folder) {
        for (const asset of packedMaps(folder)) this.emitFile({ type: 'asset', ...asset })
      }
    },
  }, {
    name: 'preload-notice',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const list = bundle[licenses]
        if (list?.type !== 'asset' || typeof list.source !== 'string') {
          this.error('Missing browser dependency notices')
        }
        const file = new URL('./node_modules/vite/LICENSE.md', import.meta.url)
        const core = readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
          .split('\n# Licenses of bundled dependencies')[0].trim()
        if (!core.startsWith('# Vite core license') || !/THE\s+SOFTWARE\.$/.test(core)) {
          this.error('Review the Vite core license before packaging')
        }
        list.source += '\n\n## Vite ' + version + ' preload helpers\n\n' + core.slice(core.indexOf('\n')).trim() + '\n'
        // The one-file builder embeds the source and builds the art pack
        // from the maps it already carries. Only the website needs sidecars.
        if (this.environment.config.publicDir) {
          for (const name of DOWNLOADS) {
            this.emitFile({ type: 'asset', fileName: name, source: download(root, name, list.source) })
          }
        }
      },
    },
  }],
  build: {
    target: 'es2022',
    license: { fileName: licenses },
    rollupOptions: {
      output: {
        // Follow Three's own split so core math and rendering can be
        // fetched and parsed in parallel and cached apart from scene edits.
        manualChunks(id) {
          if (id.endsWith('/three/build/three.core.js')) return 'three-core'
          if (id.includes('/node_modules/three/')) return 'three-webgl'
          // Keep Vite's page entry and module preload support alongside
          // the first shader submission. The rest loads on import('./harbor').
          if (id.endsWith('/index.html') || id.endsWith('/src/main.ts')) return 'index'
          // The working quay is built from shore-side tools. These helpers
          // use Three and a type-only Batch, keeping shore upstream of village.
          if (/\/src\/village\/cliffs\/(awningGear|dryingGear|fishCrates|marketCart|rope|derrick|windlass|stores)\.ts$/.test(id)) return 'shore'
          // Landfall stays with its terrain importer in harbor. The
          // village already supplies its shared cliff geometry.
          if (id.includes('/src/village/')) return 'village'
          if (id.includes('/src/terrain/quayhouse/') || id.endsWith('/terrain/rockpool.ts') ||
              id.endsWith('/src/water/pane.ts')) return 'shore'
          // The water already depends on the companions. The village
          // depends on shore and must stay upstream of both.
          if (id.endsWith('/src/water/index.ts') || id.includes('/src/keeper/') ||
              id.includes('/src/terrier/')) return 'water'
          if (id.includes('/src/audio/') && !id.endsWith('/cuts.ts')) return 'soundings'
        }
      }
    }
  }
})
