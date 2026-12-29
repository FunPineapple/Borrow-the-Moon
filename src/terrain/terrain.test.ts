import { strict as assert } from 'node:assert'
import test from 'node:test'
import { isDeepStrictEqual } from 'node:util'
import { Group, InstancedMesh, Matrix4 } from 'three'
import { BOATS, seabed } from '../layout'
import { createSim, wetnessAt, writeWetness } from '../sim'
import { wetMap, shoreMemory } from './wetMap'
import { shingleMap } from './grit'
import { addRockpools } from './rockpool'
import { shelfGeometry } from './shelf'

test('the intertidal grid samples the shared bed on both tiers', () => {
  for (const low of [true,false]) {
    const geometry = shelfGeometry(low)
    const p = geometry.getAttribute('position')
    const n = geometry.getAttribute('normal')
    assert(p.count < (low ? 24500 : 49000))
    assert(geometry.index && geometry.index.count > 10000)
    for (let i=0; i<p.count; ++i) {
      assert(Number.isFinite(p.getY(i)))
      assert(n.getY(i)>0)
      const x = p.getX(i), z = p.getZ(i)
      const err = Math.abs(p.getY(i) - seabed(x,z))
      assert(err < .003, 'bed mismatch at '+[x,z]+' by '+err)
    }
    // Check the actual triangles between samples at the shallowest lip
    // of the first mooring. A coarse chord produces a hard polygonal rim.
    const q = geometry.index.array
    let checked = 0
    for (let i=0; i<q.length; i+=3) {
      const a=q[i], b=q[i+1], c=q[i+2]
      const x=(p.getX(a)+p.getX(b)+p.getX(c))/3
      if (x< -3.28 || x> -2.38) continue
      const z=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3
      if (z< -4.77 || z> -3.45) continue
      const y=(p.getY(a)+p.getY(b)+p.getY(c))/3
      if (y< -.96 || y> -.81) continue
      assert(Math.abs(y-seabed(x,z)) < .0025, 'shore mismatch at '+[x,z])
      ++checked
    }
    assert(checked>0)
    geometry.dispose()
  }
})

test('settled exposure rows skip the upload but keep the crest clock live', () => {
  const sim = createSim(), map = wetMap(sim)
  const original = map.version
  const exact = new Uint8Array(4*65*256)
  for (let tick=0; tick<30; ++tick) {
    sim.step(1/60)
    wetMap(sim)
  }
  assert.equal(map.version, original)
  assert.equal(shoreMemory(sim)[3], Math.fround(sim.time))
  sim.moon = 1
  for (let tick=0; tick<120; ++tick) {
    sim.step(1/60)
    if (tick%7 !== 0) continue
    wetMap(sim)
    writeWetness(sim,exact)
    assert.ok(isDeepStrictEqual(map.image.data,exact), 'receding film mismatch at '+tick)
  }
  assert.ok(map.version>original)
  sim.reset()
  wetMap(sim,true)
  const resumed = map.version
  sim.step(1/60)
  wetMap(sim)
  assert.equal(map.version,resumed)
  writeWetness(sim,exact)
  assert.ok(isDeepStrictEqual(map.image.data,exact))
  map.dispose()
})

test('exposure texture is shared, read-only per tick, centimeter-accurate and resettable', () => {
  const sim = createSim(), map = wetMap(sim)
  const first = map.image.data.slice()
  sim.moon = 1
  for (let i=0; i<480; i++) sim.step(1/60)
  assert.strictEqual(map, wetMap(sim))
  const v = map.version
  wetMap(sim)
  assert.equal(v, map.version)
  for (const j of [0,24,63,64]) {
    for (const i of [20,70,150,200]) {
      const expected = wetnessAt(sim,-55+j*48/63,-1+i*.01,j===64)
      const actual = map.image.data[(j*256+i)*4]/255
      assert(Math.abs(actual-expected) <= .002)
    }
  }
  // Keep full buffer validation without formatting a large array diff on failure.
  assert(!isDeepStrictEqual(map.image.data, first))
  sim.reset()
  assert(isDeepStrictEqual(wetMap(sim,true).image.data, first))
  map.dispose()
})

test('rock recipes leave grounded hulls clear on both tiers', () => {
  const sim = createSim()
  const grit = shingleMap()
  for (const quality of ['high','low'] as const) {
    const group = new Group(), mat = new Matrix4()
    addRockpools({sim,quality},group,grit)
    let count = 0
    for (const obj of group.children) if (obj instanceof InstancedMesh) {
      count += obj.count
      for (let i=0; i<obj.count; ++i) {
        obj.getMatrixAt(i,mat)
        const m = mat.elements
        for (const boat of BOATS) {
          assert(Math.hypot(m[12]-boat.x,m[14]-boat.z) > 2.34)
        }
      }
    }
    assert(count > 140)
  }
  grit.dispose()
  wetMap(sim).dispose()
})
