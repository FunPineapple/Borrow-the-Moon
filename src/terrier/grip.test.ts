import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, MathUtils, Scene, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import journey from '../journey'
import { getShelter } from '../journey/safety'
import { createSim } from '../sim'
import { peg } from '../story/cord'
import { makePull, throwAt } from '../story/pull'
import { opening } from '../story/state'
import { finish } from '../story/workshop'
import terrier from './index'

test('Pip releases the cloth once and bites it again below a remembered notch',()=>{
  const story=opening(), scene=new Scene(), sim=createSim()
  const keeper={x:0,y:0,z:0,yaw:0,speed:0,stride:0,raise:0,waiting:false,home:false,lantern:new Vector3()}
  const ctx={scene,keeper,sim,story,quality:'low',controls:{reduced:false}} as unknown as Context
  const path=journey(ctx),dog=terrier(ctx)
  const head=scene.getObjectByName('Lookout')!,jaw=scene.getObjectByName('Jaw')!
  const root=new Group(),metal=finish()
  const pull=makePull(ctx,story,root,metal,peg.clone().add(new Vector3(-.037,.471,-.10)))
  const loop=root.getObjectByName('A braided eye in the line')!
  const frames=scene.userData.terrier, lip=new Vector3(), tooth=new Vector3()
  const {lerp,smoothstep}=MathUtils
  // Remove the ordinary pant so a moving mouth can be compared across strides.
  function bite(alpha:number){
    const {a,b}=frames
    dog.render!(STEP,alpha)
    const t=lerp(a.time,b.time,alpha), wag=lerp(a.wag,b.wag,alpha)
    const open=-.034-.26*wag-.043*wag*Math.sin(13*t)
    return (jaw.rotation.x-open)/(-.054-open)
  }
  let loaded=0, reloaded=0, held=0
  function tick(){
    if(story.stop==='signal'){
      story.lit[0]=true
      story.pipLine=0
    }
    sim.step(STEP)
    path.update!(STEP)
    dog.update!(STEP)
    if(keeper.z> -42)return
    const p=throwAt(ctx,story)
    if(p<frames.a.pull){
      for(const alpha of [0,.5,1]){
        const now=bite(alpha)
        assert.ok(now>=-1e-8 && now<=held+1e-8,'bit again during release')
        held=now
      }
    }else{
      held=bite(1)
      const expected=smoothstep(p,.09,.29)*(1-smoothstep(p,.79,.94))
      assert.ok(Math.abs(held-expected)<1e-8,'jaw followed the latch at '+p)
    }
    pull()
    if(!p)assert.ok(Math.abs(held)<1e-8,'clenched jaw on a loose line')
    if(p>frames.a.pull && p>.22 && p<.796){
      head.localToWorld(tooth.set(0,.016,-.17))
      jaw.localToWorld(lip.set(0,0,-.084))
      assert.ok(loop.position.distanceTo(tooth.lerp(lip,.46))<.001,'lost the rag')
      if(story.pipLine>p)reloaded++
      else loaded++
    }
  }
  story.skiff.set(7,.17,-26)
  story.haul=story.hauled=1
  story.secured=true
  sim.gateTarget=1
  sim.moon=.6
  for(const mark of [.94,.50,1]){
    for(let i=0;i<4500 && frames.b.pull<mark;i++)tick()
    assert.ok(frames.b.pull>=mark)
    if(mark===1)break
    const notch=story.pipLine
    sim.moon=0
    for(let i=0;i<240;i++)tick()
    assert.equal(getShelter(keeper),-46)
    assert.equal(story.pipLine,notch)
    assert.equal(throwAt(ctx,story),0)
    sim.moon=.6
  }
  assert.ok(loaded>40 && reloaded>60)
  dog.dispose!()
  metal.dispose()
})
