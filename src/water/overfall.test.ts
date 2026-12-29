import assert from 'node:assert/strict'
import test from 'node:test'
import { BufferGeometry, Mesh, Scene, ShaderMaterial, Vector4 } from 'three'
import { STEP, type Context, type Quality } from '../api'
import { COURT, roadWidth, roadX, roadY } from '../layout'
import { createSim } from '../sim'
import { overfall } from './overfall'

function setup(quality:Quality){
  const scene=new Scene()
  const base=new Mesh(new BufferGeometry(),new ShaderMaterial({uniforms:{floorColor:{value:null}}}))
  base.name='Tide and perched water'
  base.renderOrder=-10
  scene.add(base)
  const levels=new Vector4()
  const run=overfall({scene,quality} as Context,levels)
  const mesh=base.getObjectByName('Both road lips')
  assert.ok(mesh instanceof Mesh && mesh.material instanceof ShaderMaterial)
  const u=mesh.material.uniforms
  assert.ok(u.floorColor===base.material.uniforms.floorColor && mesh.renderOrder>base.renderOrder)
  function close(){
    run.dispose()
    assert.equal(base.children.length,0)
    base.geometry.dispose()
    base.material.dispose()
  }
  return {mesh,levels,run,close,near:u.landward.value as Vector4,far:u.seaward.value as Vector4}
}

test('both causeway streams follow the backing, curb, grade and first two treads',()=>{
  for(const quality of ['high','low'] as const){
    const {mesh,close}=setup(quality)
    try {
      const {position:p,course:c}=mesh.geometry.attributes
      const idx=mesh.geometry.index
      let troughs=0
      for(let i=0;i<p.count;i++){
        const z=p.getZ(i),s=c.getW(i)
        const centre=roadX(z),lip=s>0?COURT.near:COURT.far
        const lane=c.getX(i),at=(p.getX(i)-centre)*2.65/roadWidth(z)
        const clipped=Math.max(-1.278,Math.min(1.278,lane))
        assert.ok(Math.abs(p.getY(i)-roadY(z))<2e-6 && Math.abs(at-clipped)<2e-6)
        assert.ok(Math.abs(s*(z-lip)-c.getY(i))<2e-6 && Math.abs(lane)<1.85)
        if(Math.abs(lane)>1.28)assert.ok(Math.abs(z+10)<1.28)
        if(z===lip){
          const sill=lane< -1.06?1.208:lane<.1?1.14:lane<.55?1.20875:lane<1?1.34625:1.48375
          assert.ok(Math.abs(c.getZ(i)-sill)<1e-6)
        }
        if(z===-10)troughs++
      }
      assert.ok(troughs>=40 && idx && idx.count>0)
      for(let i=0;i<idx.count;i+=3){
        const a=idx.getX(i),b=idx.getX(i+1),d=idx.getX(i+2)
        assert.ok(c.getW(a)===c.getW(b) && c.getW(a)===c.getW(d))
        const up=(p.getZ(b)-p.getZ(a))*(p.getX(d)-p.getX(a))-(p.getX(b)-p.getX(a))*(p.getZ(d)-p.getZ(a))
        const tucked=Math.max(Math.abs(c.getX(a)),Math.abs(c.getX(b)),Math.abs(c.getX(d)))>1.28
        assert.ok(tucked ? up===0 : up>0,'facing up or tucked into the curb')
      }
    } finally {close()}
  }
})

test('reversing the tide can change the sign at one lip before the other',()=>{
  const {mesh,levels,run,near,far,close}=setup('low')
  try{
    levels.set(1.46,1.4,1.20,1.22)
    run.render(11)
    assert.ok(mesh.visible && near.z===1 && far.z===-1)
    levels.set(1.46,1.1,1.25,1.23)
    run.render(11+STEP)
    assert.equal(near.z,-1)
    assert.equal(far.z,1)
    levels.set(1.46,1.10,1.09,.53)
    run.render(12)
    assert.ok(!mesh.visible && !near.z && !far.z)
    levels.set(1.46,-.94,-.94,1.1439)
    run.render(13)
    assert.ok(!mesh.visible,'the last drainage is beneath the recessed bedding')
    levels.set(1.46,1.451,1.451,1.4516)
    run.render(14)
    assert.ok(!mesh.visible,'a drowned step is carried by the main water')
    levels.setScalar(1.46)
    run.render(0)
    assert.ok(!mesh.visible && !near.z && !far.z)
  }finally{close()}
})

test('a drained court receives both streams when the sea clears the two local sills',()=>{
  const {levels,run,near,far,close}=setup('high')
  const sim=createSim()
  let receive=0,drain=0
  try{
    for(const [moon,gate,ticks] of [[1,0,480],[1,1,540],[1,0,96],[0,0,620]]){
      sim.moon=moon
      sim.gateTarget=gate
      for(let i=0;i<ticks;i++){
        sim.step(STEP)
        const {outer,mid}=sim.diagnostics()
        levels.set(outer,mid,sim.sea,sim.court)
        run.render(sim.time)
        for(const [u,z] of [[near,COURT.near],[far,COURT.far]] as const){
          const sea=sim.sample(-9,z).surface
          assert.ok(Math.abs(u.x-Math.max(sea,sim.court))<1e-10)
          assert.ok(Math.abs(u.y-Math.min(sea,sim.court))<1e-10)
          if(u.z){
            assert.ok(u.x>1.14 && Math.sign(sim.court-sea)===u.z)
            if(u.z<0 && u.y<1.14)receive++
            if(u.z>0 && u.y<1.14)drain++
          }
        }
      }
    }
    assert.ok(receive>0 && drain>0)
  }finally{close()}
})
