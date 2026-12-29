import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Mesh, Raycaster, Scene, Vector3 } from 'three'
import type { Context } from '../api'
import { bed, COURT, REFUGES, refugeX, roadX, roadY, seabed } from '../layout'
import { createSim } from '../sim'
import street from './index'

test('survey has a continuous crest, dry refuges and a submerged offshore bar', () => {
  for(const z of REFUGES) {
    assert.equal(bed(refugeX(z),z),1.69)
    let last = roadY(z)
    for(let i=0;i<=40;i++) {
      const y=bed(roadX(z)+(refugeX(z)-roadX(z))*i/40,z)
      assert.ok(y>=last-1e-9 && y-last<.06)
      last=y
    }
  }
  for(const z of [COURT.near,COURT.far]) assert.ok(Math.abs(bed(roadX(z),z)-1.14)<1e-8)
  for(let i=1;i<=6800;i++){
    const z=-i/100
    assert.equal(bed(roadX(z),z),roadY(z))
    assert.ok(Math.abs(roadY(z)-roadY(z+.01))<.01)
    assert.ok(Math.abs(roadX(z)-roadX(z+.01))<.016)
  }
  for(let z=-55;z<=-10;z+=.5){
    const center=9-.35*z+2*Math.sin(.19*z)
    const bar=seabed(center,z)
    assert.ok(bar<=-1.089 && bar>=-1.191)
    assert.ok(bar>seabed(center+3,z))
  }
})

test('rendered setts support feet, and gate follows the hydraulic lift including reset', () => {
  const scene=new Scene(), sim=createSim()
  const keeper={x:0,y:roadY(0),z:0,speed:0,stride:0,lantern:new Vector3(),waiting:false}
  const ctx={scene,sim,keeper,controls:{reduced:false},camera:{position:new Vector3(0,4.8,10)},
    moonPosition:new Vector3(-50,27,-110), quality:'high'} as unknown as Context
  const system=street(ctx)
  try {
    scene.updateMatrixWorld(true)
    const road=scene.getObjectByName('Harbor setts')
    const far=scene.getObjectByName('Quay causeway')
    const blade=scene.getObjectByName('Drop gate')
    assert.ok(road instanceof Mesh && far instanceof Mesh && blade instanceof Mesh)
    const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
    for(const z of [6.5,3,0,-3,-5,-7,-8.5,-10,-13,-16,-23,-38,-51,-58,-64]){
      ray.ray.origin.set(roadX(z),4,z)
      const hit=ray.intersectObjects([road,far])[0]
      assert.ok(hit && Math.abs(hit.point.y-roadY(z))<.05, 'bad support height at z='+z)
    }
    for(const z of REFUGES) {
      ray.ray.origin.set(refugeX(z),4,z)
      const hit=ray.intersectObjects(scene.children)[0]
      assert.ok(hit && Math.abs(hit.point.y-bed(refugeX(z),z))<.02,'bad shelter at z='+z)
    }
    sim.gateTarget=1
    for(let i=0;i<48;i++) {
      sim.step(1/60)
      system.update?.(1/60)
      system.render?.(1/60,1)
      assert.ok(Math.abs(blade.position.y-(-.52+sim.gate*1.5))<1e-8)
    }
    sim.reset()
    system.reset?.()
    assert.equal(blade.position.y,-.52)
  } finally {
    system.dispose?.()
  }
  assert.equal(scene.children.length,0)
})
