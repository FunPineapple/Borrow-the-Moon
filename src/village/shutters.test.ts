import assert from 'node:assert/strict'
import test from 'node:test'
import { isDeepStrictEqual } from 'node:util'
import {Box3,BufferAttribute,Mesh,MeshBasicMaterial,Scene,Vector3} from 'three'
import {STEP,type Context} from '../api'
import {advanceStory, opening} from '../story/state'
import {answeringWindow} from './answer'
import village from './index'

for(const quality of ['high','low'] as const)test('a committed strike opens the shutters before the room lights / '+quality,()=>{
  const story=opening(),scene=new Scene()
  const ctx={scene,controls:{reduced:false},sim:{time:0,sea:1.46},keeper:{home:false,z:-61},story,quality} as Context
  const villageSystem=village(ctx)
  try {
    const lit=scene.getObjectByName('Headland · lit') as Mesh
    const glass=scene.getObjectByName('Headland · home') as Mesh
    const p=lit.geometry.getAttribute('position') as BufferAttribute
    const c=lit.geometry.getAttribute('color') as BufferAttribute
    const night=c.array.slice(),shut=p.array.slice()
    const frame=(ticks:number)=>{
      for(let i=0;i<ticks;i++){
        ctx.sim.time+=STEP
        advanceStory(ctx,STEP)
        villageSystem.update!(STEP)
      }
      villageSystem.render!(0,0)
    }
    story.stop='bell'
    story.pull=.779
    frame(120)
    assert.equal(story.bell,0)
    assert.equal(p.version,0)
    const v=new Vector3()
    const {bounds,first,end}=lit.geometry.userData.swing
    assert.ok(bounds instanceof Box3 && first>0 && first<end && end===p.count)
    story.pull=.78
    frame(1)
    assert.equal(story.bell,1)
    frame(28)
    assert.equal(p.version,0)
    for(let i=0;i<220;i++){
      frame(1)
      for(const range of p.updateRanges){
        assert.ok(range.start>=first*3 && range.start+range.count<=end*3)
        for(let j=range.start/3;j<(range.start+range.count)/3;j++){
          assert.ok(bounds.containsPoint(v.fromBufferAttribute(p,j)))
        }
      }
      if(i===64)assert.equal(p.updateRanges.length,1,'the nearer side opens first')
    }
    assert.equal(p.updateRanges.length,2)
    assert.equal(p.updateRanges[0].start,first*3)
    assert.equal(p.updateRanges[1].start+p.updateRanges[1].count,end*3)
    // Keep full buffer validation without formatting a large array diff on failure.
    assert(!isDeepStrictEqual(p.array,shut))
    const open=p.array.slice(), stopped=p.version
    frame(90)
    assert.equal(p.version,stopped)
    assert(isDeepStrictEqual(c.array,night))
    assert.ok(glass.material instanceof MeshBasicMaterial && glass.material.color.r<.01)
    assert.equal(answeringWindow(ctx),undefined)
    ctx.keeper.home=true
    frame(60)
    assert.ok(glass.material.color.r>2)
    assert(!isDeepStrictEqual(c.array,night))
    assert.ok(answeringWindow(ctx))
    Object.assign(story,opening(story))
    ctx.keeper.home=false
    villageSystem.reset!()
    assert(isDeepStrictEqual(p.array,shut))
    assert(isDeepStrictEqual(c.array,night))
    assert.equal(answeringWindow(ctx),undefined)
    ctx.controls.reduced=true
    story.bell=1
    frame(1)
    assert(isDeepStrictEqual(p.array,open))
    ctx.controls.reduced=false
    frame(1)
    assert(isDeepStrictEqual(p.array,open))
  } finally { villageSystem.dispose!() }
  assert.equal(scene.children.length,0)
})
