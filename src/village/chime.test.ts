import assert from 'node:assert/strict'
import test from 'node:test'
import {
  BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Scene, ShaderLib, type WebGLRenderer,
} from 'three'
import { STEP, type Context } from '../api'
import { warningBell } from '../story/bell'
import { advanceStory, opening, pressLamp, releaseLamp } from '../story/state'
import { chimeLight, chimeStart, signalLight, signalStart } from './chime'
import { bellSpill } from './bellSpill'
import village from './index'
import { roomPlates } from './roomPlates'

test('the neighbouring lamp waits for clapper contact even when no frame is drawn',()=>{
  const story=opening(), root=new Group(), metal=new MeshStandardMaterial()
  const bell=warningBell(root,metal,true,story)
  let now=62, start:number|undefined, light=0
  function step(ticks:number) {
    for(let i=0;i<ticks;i++){
      now+=STEP
      // Same order as harbor: village, then crossing. Manual stepping and
      // chapter replay can both run the whole stroke before a single draw.
      start=chimeStart(start,story,now,STEP)
      light=chimeLight(start,now,false,light)
      bell.update!(STEP)
    }
    return light
  }
  try{
    story.pull=.77
    assert.equal(step(120),0)
    story.pull=story.bell=1
    for(let i=0;i<60 && !story.bellStruck;i++)step(1)
    assert.equal(story.bellStruck,true)
    assert.equal(start,undefined)
    const contact=now
    assert.equal(step(189),0)
    assert.ok(Math.abs((start??Infinity)-contact)<1e-8)
    assert.ok(Math.abs(step(15)-.5)<1e-8)
    assert.equal(step(15),1)
    assert.equal(step(480),1)
    Object.assign(story,opening(story))
    bell.reset!()
    now=0
    assert.equal(step(54),0)
    assert.equal(start,undefined)
  }finally{
    root.traverse(o=>{if(o instanceof Mesh)o.geometry.dispose()})
    metal.dispose()
  }
})

test('only recordings without a contact flag fall back to the committed stroke',()=>{
  assert.equal(chimeStart(undefined,undefined,10,STEP),undefined)
  assert.equal(chimeStart(undefined,{bell:.99},10,STEP),undefined)
  assert.equal(chimeStart(undefined,{bell:1,bellStruck:false},10,STEP),undefined)
  assert.equal(chimeStart(undefined,{bell:1},10,STEP),10)
  assert.equal(chimeStart(10,{bell:1},19,STEP),10)
  assert.equal(chimeLight(undefined,0,false,1),0)
})

test('reduced motion changes once at the midpoint and toggling never dims the lamp',()=>{
  const at=82
  assert.equal(chimeLight(at,at+3.4-STEP,true),0)
  assert.equal(chimeLight(at,at+3.4,true),1)
  const partial=chimeLight(at,at+3.275,false)
  assert.ok(Math.abs(partial-.15625)<1e-8)
  assert.equal(chimeLight(at,at+3.35,true,partial),partial)
  assert.equal(chimeLight(at,at+3.4,true,partial),1)
  assert.equal(chimeLight(at,at+3.4+STEP,false,1),1)
})

test('a separate lamp answers only the completed lighthouse signal, before the bell',()=>{
  const story=opening()
  story.stop='beacon'
  story.lit[0]=true
  const ctx={story,keeper:{z:-51},sim:{time:48}} as unknown as Context
  let ignition:number|undefined, light=0, reduced=0
  function step(ticks:number) {
    for(let i=0;i<ticks;i++){
      ctx.sim.time+=STEP
      advanceStory(ctx,STEP)
      ignition=signalStart(ignition,story,ctx.sim.time)
      light=signalLight(ignition,ctx.sim.time,false,light)
      reduced=signalLight(ignition,ctx.sim.time,true,reduced)
    }
    return light
  }
  pressLamp(story)
  pressLamp(story)
  pressLamp(story,true)
  assert.equal(step(300),0)
  assert.equal(story.shutter.sent,2)
  assert.equal(ignition,undefined)
  releaseLamp(story,true)
  step(38)
  assert.equal(ignition,undefined)
  step(1)
  assert.equal(story.lit[1],true)
  assert.equal(ignition,ctx.sim.time)
  assert.equal(step(75),0)
  assert.equal(story.beacon,1)
  step(14)
  assert.equal(reduced,0)
  assert.ok(Math.abs(step(1)-.5)<1e-8)
  assert.equal(reduced,1)
  assert.equal(step(15),1)
  assert.equal(chimeStart(undefined,story,ctx.sim.time,STEP),undefined)
  story.bell=1
  assert.equal(step(240),1)
  Object.assign(story,opening(story))
  assert.equal(step(1),0)
  assert.equal(reduced,0)
  assert.equal(ignition,undefined)
})

test('packed spill restores both endpoints and keeps pending uploads from other lamps',()=>{
  const data=new Uint8Array(3*24000).fill(17)
  const attr=new BufferAttribute(data,3,true)
  const samples:number[]=[]
  for(let j=0;j<=72000-3;j+=300)samples.push(j,17,255)
  const update=bellSpill(attr,samples)
  attr.addUpdateRange(3,1)
  update(0)
  assert.equal(attr.version,0)
  update(.5)
  assert.equal(attr.updateRanges.length,3)
  assert.equal(attr.updateRanges[0].start,3)
  assert.equal(data[65700],136)
  update(1)
  assert.equal(attr.updateRanges.length,3)
  assert.ok(data.every((v,i)=>v===(i%300===0?255:17)))
  update(0)
  assert.ok(data.every(v=>v===17))
})

for(const quality of ['high','low'] as const)test(quality+' counter and loft share their own haze and local spill without an atlas',()=>{
  const scene=new Scene(),story=opening()
  const ctx={scene,story,controls:{reduced:false},sim:{time:0,sea:1.46},keeper:{home:false},quality} as Context
  const system=village(ctx)
  const mesh=(name:string)=>scene.getObjectByName('Headland · '+name) as Mesh
  const shader=(name:string)=>{
    const {material}=mesh(name)
    assert.ok(material instanceof MeshBasicMaterial)
    const program={...ShaderLib.basic,uniforms:{}} as Parameters<typeof material.onBeforeCompile>[0]
    material.onBeforeCompile(program,{} as WebGLRenderer)
    return program.uniforms
  }
  const draw=(time:number)=>{
    ctx.sim.time=time
    system.update?.(STEP)
    system.render?.(0,1)
  }
  try{
    const lit=shader('lit'),halo=shader('halo')
    assert.equal(lit.roomReady.value,0)
    assert.ok(lit.shopLight===halo.shopLight && lit.loftLight===halo.loftLight)
    assert.ok(!shader('home').shopLight && !shader('reply').loftLight)
    const ids=mesh('lit').geometry.getAttribute('roomIndex')
    const haze=mesh('halo').geometry.getAttribute('burner')
    const [a,b,c,d]=lit.shopRange.value
    assert.ok(a<b && b<c && c<d && d<=ids.count)
    for(const [first,last,tag,seed] of [[a,b,-1,13],[c,d,-2,3]]){
      const plate=roomPlates[ids.getX(first)-1]
      assert.ok(plate.seed===seed && (tag===-1 ? plate.x>0 : plate.west))
      assert.equal(ids.getX(last-1),0,'physical stock follows each rear wall')
      let n=0
      for(let j=0;j<haze.count;j++)if(haze.getW(j)===tag)n++
      assert.equal(n,4)
    }
    const walls=['stone','joinery','schist','lime','roof'].map(name=>{
      const attr=mesh(name).geometry.getAttribute('harborLamps') as BufferAttribute
      return {attr,warm:attr.array.slice()}
    })
    draw(0)
    const changed=()=>walls.reduce((count,{attr,warm})=>{
      for(let j=0;j<warm.length;j++)if(attr.array[j]!==warm[j]){
        if(j%3 || attr.array[j]>warm[j])assert.fail('nonlocal lighting mask changed')
        count++
      }
      return count
    },0)
    const unlit=changed()
    assert.ok(unlit>0)
    story.lit[1]=true
    draw(1);draw(3)
    assert.equal(lit.loftLight.value,1)
    assert.equal(lit.shopLight.value,0)
    const waiting=changed()
    assert.ok(waiting>0 && waiting<unlit)
    story.bell=1
    story.bellStruck=true
    draw(4);draw(9)
    assert.equal(lit.shopLight.value,1)
    assert.equal(changed(),0)
    const versions=walls.map(w=>w.attr.version)
    draw(10)
    assert.ok(walls.every((w,i)=>w.attr.version===versions[i]))
    system.reset?.()
    assert.equal(lit.shopLight.value,0)
    assert.equal(lit.loftLight.value,0)
    assert.equal(changed(),unlit)
  }finally{system.dispose?.()}
})
