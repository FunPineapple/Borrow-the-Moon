import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Mesh, MeshLambertMaterial, MeshStandardMaterial } from 'three'
import { dressQuay } from './quayLight'
import { faceSize } from './practicalMap'
import { comparePractical } from './practical'

test('Quay shadow programs follow the atlas face size before a map arrives', () => {
  for(const low of [true,false]){
    const group = new Group()
    const receivers = ['stone','lime','schist','joinery'].map(part => {
      const material = Object.assign(new MeshLambertMaterial(),{defines:{PRESERVED:1} as Record<string,number>})
      const mesh = new Mesh(undefined,material)
      mesh.name='Headland · '+part
      group.add(mesh)
      return material
    })
    const other = Object.assign(new MeshStandardMaterial(),{defines:{UNRELATED:1} as Record<string,number>})
    group.add(new Mesh(undefined,other))
    const dispose = dressQuay(group,{value:1.46},low)
    try {
      assert.equal(group.userData.lamps,'disabled')
      for(const material of receivers){
        assert.equal(material.defines.PRESERVED,1)
        assert.equal(material.defines.QUAY_FACE_SIZE,faceSize(low))
        assert.equal(material.defines.QUAY_FACE_SIZE>160,!low)
        material.dispose()
        assert.equal(material.defines.QUAY_FACE_SIZE,faceSize(low))
      }
      assert.equal(other.defines.QUAY_FACE_SIZE,undefined)
    } finally { dispose() }
  }
  const guard=comparePractical.indexOf('#if QUAY_FACE_SIZE > 160')
  const ring=comparePractical.indexOf('for(int i=0;i<6;i++)')
  const close=comparePractical.indexOf('#endif',guard)
  assert.ok(guard>0&&guard<ring&&ring<close&&close<comparePractical.indexOf('return 1.-.88*shade;'))
})
