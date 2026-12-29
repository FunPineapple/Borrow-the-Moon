import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'

// Fresh Blender processes keep memory bounded while rendering the 14 packed rooms.
const batches = [
  ['weigh', 'cord', 'wash'],
  ['thread', 'supper', 'reader', 'loft'],
  ['botany', 'attic', 'cradle', 'viol'],
  ['boots', 'bread', 'settle'],
]

// Called from the project root with a synchronous runner that throws on failure.
export function renderRooms(targetPublicDirectory, run) {
  if (!isAbsolute(targetPublicDirectory)) throw Error('Expected an absolute public directory')
  // Blender interprets braces in some system temp paths as template fields.
  if (/[{}]/.test(targetPublicDirectory)) throw Error('Blender needs a project path without braces')
  mkdirSync(targetPublicDirectory, { recursive: true })
  const work = mkdtempSync(join(targetPublicDirectory, 'render-'))
  try {
    const output = join(work, 'room-output')
    const eaves = join(work, 'room-eaves')
    const atlas = join(work, 'room-packed')
    for (const directory of [output, eaves, atlas]) mkdirSync(directory)
    // The layout reads ../../room-output relative to its own location.
    const layout = join(work, 'tools', 'rooms', 'assets.json')
    mkdirSync(join(work, 'tools', 'rooms'), { recursive: true })
    copyFileSync('tools/rooms/assets.json', layout)

    function render(script, out, args) {
      run(process.env.BLENDER || 'blender', [
        '--background', '--factory-startup', '--disable-autoexec', '-t', '4',
        '--python-exit-code', '1', '--python', 'tools/rooms/' + script, '--', '--out', out, ...args,
      ])
    }
    for (const rooms of batches) {
      render('bake.py', output, ['--size', '896', '--samples', '32', '--rooms', ...rooms])
    }
    render('eaves.py', eaves, ['--size', '448', '--samples', '12', '--rooms', 'cheek', 'east', 'west'])
    run(process.env.PYTHON || 'python', [
      '-B', 'tools/rooms/pack.py', layout, atlas, '--crop-front', '--dense', '--eaves', eaves,
    ])

    // Read both tiers before touching the destination. Leave PNGs and reports in scratch.
    const high = readFileSync(join(atlas, 'high.webp'))
    const low = readFileSync(join(atlas, 'low.webp'))
    const destination = join(targetPublicDirectory, 'village', 'rooms')
    mkdirSync(destination, { recursive: true })
    writeFileSync(join(destination, 'high.webp'), high)
    writeFileSync(join(destination, 'low.webp'), low)
  } finally {
    rmSync(work, { recursive: true, force: true, maxRetries: 3 })
  }
}
