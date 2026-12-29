import assert from 'node:assert/strict'
import test from 'node:test'
import { InstancedMesh, Matrix4, Scene, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import { opening } from '../story/state'
import { homecoming } from './homecoming'
import { answer } from './answer'

test('the lantern stays in the same hand when the moon or a whistle interrupts the offer',()=>{
  for(const whistle of [false,true]){
    const story=opening(),scene=new Scene()
    const ctx={keeper:{home:true},story,scene,quality:'high',sim:{time:80,moon:0},controls:{reduced:false}} as Context
    const walk=homecoming(ctx)
    const room=new Matrix4().makeScale(.9,.86,.88).multiply(new Matrix4().makeRotationY(-.11))
    const watcher=answer(ctx,room)
    const rig=scene.getObjectByName('Someone at the window')
    assert.ok(rig instanceof InstancedMesh)
    const p=new Vector3(),last=new Vector3(),apex=new Vector3(),m=new Matrix4()
    let kept=false
    try{
      for(let i=1;i<=935;i++){
        ctx.sim.time+=STEP
        if(i===846){
          assert.ok(walk.offer>.98,'interrupt as the lamp reaches its peak')
          if(whistle)story.callAt=story.welcomeAt=ctx.sim.time
          else ctx.sim.moon=1
        }
        story.finish=ctx.sim.moon===1?0:Math.max(0,(i-341)*STEP)
        walk.update(STEP)
        if(i<805)continue
        watcher.render(i*STEP,walk)
        assert.equal(rig.count,24)
        rig.getMatrixAt(18,m)
        p.setFromMatrixPosition(m).applyMatrix4(rig.matrix)
        rig.getMatrixAt(21,m)
        apex.set(.115,1.91,0).applyMatrix4(m).applyMatrix4(rig.matrix)
        assert.ok(p.distanceTo(apex)<.0001,'wire left the fist at '+i)
        if(kept)assert.ok(p.distanceTo(last)<.047,'wrist jumped at '+i)
        kept=true
        last.copy(p)
      }
      assert.equal(walk.offer,0)
    }finally{watcher.dispose()}
  }
})
