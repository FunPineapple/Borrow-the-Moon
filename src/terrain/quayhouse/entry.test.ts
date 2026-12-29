import assert from 'node:assert/strict'
import test from 'node:test'
import { DataTexture, Group, Mesh, Raycaster, Vector3 } from 'three'
import { createSim } from '../../sim'
import { addDoor } from '../door'

for (const quality of ['high', 'low'] as const) {
  test(`No. 12 keeps its worn treads, creel seat and raised fittings on ${quality}`, () => {
    const root = new Group(), grit = new DataTexture()
    addDoor({ quality, sim: createSim() }, root, grit)
    root.updateMatrixWorld()
    const part = (name: string) => {
      const mesh = root.getObjectByName(name)
      assert(mesh instanceof Mesh, name)
      return mesh
    }
    const stone = part('Granite threshold and cut voussoirs')
    const boards = part('The net loft | painted boards')
    const plate = part('The net loft | no. 12 and oak stop')
    const iron = part('The net loft | forged ironwork')
    const entry = stone.parent!.matrixWorld
    const surfaces = (mesh: Mesh, from: Vector3, direction: Vector3) => {
      const ray = new Raycaster(from.applyMatrix4(entry), direction.transformDirection(entry))
      const hits = ray.intersectObject(mesh, false)
      assert(hits.length > 0, 'Missing surface on ' + mesh.name)
      return hits
    }
    const height = (x: number, z: number) =>
      2.65 - surfaces(stone, new Vector3(x, 2.65, z), new Vector3(0, -1, 0))[0].distance

    // Wear is deepest on the walk line. Check the more fragile outside
    // corner too, where two chips can accidentally remove the same stone.
    let wear = 0
    for (let i = 0; i < 4; i++) {
      const lip = .344 + .244 * i, top = 2.52 - .205 * i
      const front = height(0, lip - .05), rear = height(0, lip - .21)
      wear += rear - front
      for (const y of [front, rear, height(.95, lip - .05)]) {
        assert(y >= top - .045 && y <= top + .012, 'Broken tread ' + i)
      }
    }
    assert(wear / 4 > .006, 'Lost the hollow on the tread noses')
    // Look into the diagonal breaks, below the walk surface. Measure
    // against the two shoulders of the same stone to cancel its pitch.
    let loss = 0
    for (const [i, x] of [-.197, .316, -.268, .544].entries()) {
      const y = 2.52 - .205 * i - .081, z = .464 + .244 * i
      const face = (offset: number) =>
        surfaces(stone, new Vector3(x + offset, y, z), new Vector3(0, 0, -1))
      const [front, backing] = face(0)
      const cut = front.distance - .5 * (face(-.145)[0].distance + face(.145)[0].distance)
      assert(cut > .008 && cut < .065, 'Lost a shoulder of tread ' + i)
      assert(backing && backing.distance - front.distance > .017, 'Exposed mortar at tread ' + i)
      loss += cut
    }
    assert(loss / 4 > .018, 'Lost the broken faces beneath the lips')
    for (const [x, z] of [[1.34, .28], [1.226, .794], [1.461, .755]]) {
      assert(Math.abs(height(x, z) - 1.921) < .001, 'Uneven creel or cork seat')
    }

    // The deepest notch on the right once exposed a black sliver of
    // mortar. A ray out of the opening must cross stone well before the bed.
    const [jamb, bed] = surfaces(stone, new Vector3(0, 3.4, -.01), new Vector3(1, 0, 0))
    assert(jamb.distance > .57 && jamb.distance < .61, 'Jamb fouls the door or leaves a gap')
    assert(bed && bed.distance - jamb.distance > .012, 'Mortar too close to the chipped jamb')

    // Sight directly through the number, lower strap and ring pull.
    const relief = (mesh: Mesh, x: number, y: number) => {
      const depth = (m: Mesh) => surfaces(m, new Vector3(x, y, .3), new Vector3(0, 0, -1))[0].distance
      return depth(boards) - depth(mesh)
    }
    assert(relief(plate, -.026, 4.705) > .012)
    assert(relief(iron, -.252, 2.945) > .01)
    assert(relief(iron, .191, 3.618) > .05)
    grit.dispose()
  })
}
