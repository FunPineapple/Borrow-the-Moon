import assert from 'node:assert/strict'
import { test } from 'node:test'
import { InstancedBufferGeometry, Mesh, Scene, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import { bed } from '../layout'
import { heelStrike } from '../keeper/stance'
import { createSim } from '../sim'
import { shoreMemory, wetMap } from '../terrain/wetMap'
import { coastWidth, elevations, waveChart } from './fields'
import { makeSurf } from './surf'
import { lastWater, shoreSill, waveAccess } from './transmission'

test('a winding inlet transmits the lowest saddle, even behind a deeper pool',()=>{
  // A single wet corner does not open a path through two dry banks.
  const floor=Uint8Array.from([
    70, 70, 70, 70, 70, 70, 70,
    70, 70,114,114,100,114, 70,
    70,114, 81, 81, 94,114, 70,
    70,105, 81, 81, 81,114, 70,
    70,114,114,114,114,114, 70,
    70, 70, 70, 70, 70, 70, 70,
  ])
  const at=2*(7*2+2)
  const coast=waveChart(floor,7,6)
  assert.equal(coast[at],81)
  assert.equal(coast[at+1],100)
  floor[11]=111
  assert.equal(waveChart(floor,7,6)[at+1],105)
})

const chart=elevations()
const pools=[[-.24,-24.91],[.81,-29.19],[6.73,-26.5],[.89,-15.31],[-1.81,-3.99],[-4.96,-8.49]]

test('the stranded boats lose sea waves, retain the wet trace and recover on reflood',()=>{
  const sim=createSim(), crests=shoreMemory(sim)
  const [x,z]=pools[0]
  let previous=1,changes=0
  for(const moon of [1,.975,1,.37]){
    sim.moon=moon
    for(let i=0;i<600;i++){
      sim.step(STEP)
      const next=waveAccess(chart,x,z,sim.sample(x,z).surface)
      assert.ok(Math.abs(next-previous)<.06,'no hard step at the outlet')
      if(next>0&&next<1)changes++
      previous=next
    }
    for(const [u,v] of pools){
      const w=sim.sample(u,v)
      const row=Math.floor((v+74)/.075), col=Math.floor((u+14)/.075)
      assert.ok(Math.abs(chart[2*(row*coastWidth+col)]/51-2.8-bed(u,v))<.05)
      assert.ok(w.depth>0)
      const gain=waveAccess(chart,u,v,w.surface)
      if(moon===1)assert.equal(gain,0)
      if(moon===.37)assert.equal(gain,1)
    }
    assert.equal(waveAccess(chart,13,-12,sim.sea),1)
    assert.equal(waveAccess(chart,5.45,-5.62,sim.sea),1)
    wetMap(sim)
    for(let i=0;i<8;i++){
      const access=waveAccess(chart,x,z,crests[4*i+1])
      assert.equal(access,moon===.37?1:0)
    }
  }
  assert.ok(changes>40)
})

test('local contacts ride the retained surface after free foam has stopped',()=>{
  const sim=createSim(), scene=new Scene()
  const [x,z]=pools[1]
  // Place an isolated heel-strike fixture at the seaward end of the skiff.
  const keeper={x:x-.105,y:0,z:z+.365,yaw:0,stride:0,speed:0,lantern:new Vector3(),
    waiting:false,home:false,raise:0}
  const ctx:Partial<Context>={sim,scene,keeper,quality:'high',canvas:{height:720} as HTMLCanvasElement}
  const surf=makeSurf(ctx as Context,chart)
  try{
    sim.moon=1
    for(let i=0;i<600;i++){sim.step(STEP);surf.update!(STEP)}
    keeper.speed=1
    keeper.stride=Math.PI
    sim.step(STEP)
    surf.update!(STEP)
    keeper.x=pools[0][0]+.105
    keeper.z=pools[0][1]+.365
    keeper.stride=2*Math.PI
    const near=heelStrike(keeper,2,new Vector3())
    sim.step(STEP)
    surf.update!(STEP)
    surf.render!(STEP,1)
    const wash=surf.group.getObjectByName('Wash')
    assert.ok(wash instanceof Mesh && wash.geometry instanceof InstancedBufferGeometry)
    const g=wash.geometry, origin=g.getAttribute('origin'), form=g.getAttribute('form')
    let contact=0,sea=0
    for(let i=0;i<g.instanceCount;i++){
      const u=origin.getX(i), v=origin.getZ(i)
      if(form.getX(i)===2){
        const rear=Math.hypot(u-x,v-z)<.001
        assert.ok(rear || Math.hypot(u-near.x,v-near.z)<.001)
        const w=sim.sample(u,v)
        const level=origin.getY(i)
        assert.ok(Math.abs(level-(rear?-.87882:-.849))<.001)
        assert.ok(level>w.surface+.05,'contact must clear the hydraulic plane')
        assert.ok(Math.abs(form.getZ(i)-(level-w.bed))<.0001)
        assert.equal(form.getW(i),-1,'no ambient displacement at the contact')
        contact++
      }else if(form.getX(i)<2 && !form.getW(i)){
        assert.ok(waveAccess(chart,u,v,origin.getY(i))>0)
        sea++
      }
    }
    assert.equal(contact,2)
    assert.ok(sea>0)
  }finally{surf.dispose!()}
})

test('the landing holds hydraulic depth and a sheltered surface rejoins without a jump',()=>{
  const [x,z]=pools[0], sill=shoreSill(chart,x,z)
  let previous=-.849
  for(let i=0;i<=280;i++){
    const stage=-.94+i/1000
    const surface=lastWater(stage,sill,x,z)
    assert.ok(surface>=previous-1e-9 && surface-previous<=.001001)
    if(stage>=sill)assert.equal(surface,stage)
    assert.equal(lastWater(stage,sill,6.73,-26.5),stage)
    previous=surface
  }
})
