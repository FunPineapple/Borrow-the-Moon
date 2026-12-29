// Build-time downloads for Help. No application code imports this module.
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { ART_PACK, packArt } from './artwork.mjs'
import { sourceZip } from './source-archive.mjs'

export const SOURCE = 'Borrow-the-Moon-source.zip'
export const LICENSES = 'LICENSES.txt'
export const ART_FILE = ART_PACK.path
export const DOWNLOADS = [SOURCE, ART_FILE, LICENSES]

export function notices(root, dependencies) {
  const read = name => readFileSync(join(root, name), 'utf8')
  // During development there is no Rollup license report. Include the same
  // upstream grants using the checked-in copies.
  const software = dependencies ?? [read('upstream/three/LICENSE'), read('upstream/vite/LICENSE')].join('\n\n')
  const license = read('LICENSE')
  if (createHash('sha256').update(license).digest('hex') !==
      '3972dc9744f6499f0f9b2dbf76696f2ae7ad8af9b23dde66d6af86c9dfb36986') {
    throw new Error('Expected the complete GPL version 3 license with LF line endings')
  }
  const text = [
    read('NOTICE'), license, software,
    read('THIRD-PARTY-NOTICES.md'), read('public/sky/NOTICE.txt'),
  ].map(part => part.replaceAll('\r\n', '\n').trimEnd()).join('\n\n') + '\n'
  for (const line of [
    'GPL-3.0-only', 'END OF TERMS AND CONDITIONS', 'three.js authors',
    'VoidZero Inc. and Vite contributors', 'LRO-L-LOLA-4-GDR-V1.0',
    'Earcut 3.0.1', 'Apache-licensed shader adaptations', 'Geometric Tools',
  ]) {
    if (!text.includes(line)) throw new Error('Missing license or credit for ' + line)
  }
  return text
}

export function download(root, name, dependencies) {
  switch (name) {
    case SOURCE: return sourceZip(root)
    case ART_FILE: return packArt(join(root, 'public'))
    case LICENSES: return Buffer.from(notices(root, dependencies))
    default: throw new Error('Unknown download')
  }
}
