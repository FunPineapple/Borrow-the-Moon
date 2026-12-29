import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Mesh, Scene, Vector3 } from 'three'
import { BOATS } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import { shelfGeometry } from '../terrain/shelf'
import boats from './index'
import { deckContact } from './deck'
import { beam, createHull, sternEye } from './hulls'
import { landingEye, towPath } from './moorings'
import { hullFrames, skiffFootprint } from './footprint'

test('a stranded skiff leaves no contact shadow in the empty berth', () => {
  for (const quality of ['high','low'] as const) {
    const bed = shelfGeometry(quality === 'low')
    const p = bed.getAttribute('position')
    const weight = bed.getAttribute('mooring')
    // Keep the near and intermediate boats' contact, but the moving
    // skiff must have no permanent contribution baked into the beach.
    const peak = BOATS.map(b => {
      let max = 0
      for (let i = 0; i < p.count; i++) {
        if (Math.hypot(p.getX(i) - b.x,p.getZ(i) - b.z) < 1) max = Math.max(max, weight.getX(i))
      }
      return max
    })
    assert(peak[0] > .75 && peak[1] > .75)
    assert.equal(peak[2], 0)
    bed.dispose()

    const scene = new Scene(), story = opening(), sim = createSim()
    const footprint = skiffFootprint(scene)
    const frames = hullFrames(scene)
    const fleet = boats({ scene, story, sim, quality })
    const skiff = scene.getObjectByName('Ferry 3')!
    const cable = towPath(scene), anchor = landingEye(), eye = sternEye(BOATS[2].length)
    assert(cable.length>=3)
    const z = new Vector3()
    const cork = cable[cable.length >> 1]
    let low = Infinity, high = -Infinity
    for (let i=0; i<150; i++) {
      sim.step(1/60)
      fleet.update!(1/60)
      fleet.render!(0,1)
      low = Math.min(low,cork.y)
      high = Math.max(high,cork.y)
    }
    assert(high-low>.025, 'the line rides the swell')
    assert(low>sim.sea-.05 && high<sim.sea+.09, 'the float stays visible at spring tide')
    story.haul = 1
    for (let i=0; i<800; i++) {
      if (i===180) sim.moon=1
      sim.step(1/60)
      fleet.update!(1/60)
      if (i%9===0) {
        for (const weight of [0,.4,1]) {
          fleet.render!(0, weight)
          for (let j=0; j<BOATS.length; j++) {
            const hull = scene.getObjectByName('Ferry '+(j+1))!
            hull.updateMatrixWorld(true)
            z.set(.33,-.12,-.91).applyMatrix4(hull.matrixWorld).applyMatrix4(frames[j])
            assert(Math.hypot(z.x-.33,z.y+.12,z.z+.91)<1e-8,'contact frame follows position, pitch and heel')
          }
          assert.equal(footprint.x, skiff.position.x)
          assert.equal(footprint.y, skiff.position.z)
          z.copy(eye).applyQuaternion(skiff.quaternion).add(skiff.position)
          assert(z.distanceTo(cable[0])<1e-6, 'grab points must follow the stern')
          assert(anchor.distanceTo(cable[cable.length-1])<1e-6)
          z.set(0,0,1).applyQuaternion(skiff.quaternion)
          assert(Math.abs(z.x*footprint.w-z.z*footprint.z)<1e-9)
          assert(z.x*footprint.z+z.z*footprint.w>.95)
        }
      }
    }
    assert(story.secured && !story.afloat)
    assert.equal(footprint.x, 5.35)
    sim.reset()
    fleet.reset!()
    assert.equal(footprint.x, BOATS[2].x)
    assert.equal(footprint.y, BOATS[2].z)
    assert.equal(towPath(scene),cable)
    assert(cable[0].distanceTo(anchor)>5, 'the line must pay out on restart')
    fleet.dispose!()
  }
})

test('baked contact follows the oars and raised bench without blackening open boards', () => {
  for (const low of [false,true]) {
    const length = BOATS[0].length, width = beam(length)
    const hull = createHull(0,length,false,low)
    const ship = hull.children[0]
    assert(ship instanceof Mesh && !ship.geometry.index)
    const texture = deckContact(ship.geometry,width,length,low)
    const {width:w,height:h,data} = texture.image
    const sample = (x: number,z: number,c: number) => {
      const i = Math.floor(w*(.5 + x/width)), j = Math.floor(h*(.5 + z/length))
      return data[2*(i+j*w)+c]
    }
    assert(sample(0,-.15,0) > 60, 'shade under the thwart')
    assert(sample(0,.65,0) < 8, 'open sole')
    assert(sample(.34,-.15,1) > 90, 'shade of the oar on the thwart')
    assert(sample(.09,-.15,1) < 50, 'light in the centre of the coil')
    assert(data.byteLength <= (low ? 12288 : 49152))
    texture.dispose()
    ship.geometry.dispose()
    ship.material.dispose()
  }
})
