import test from 'node:test'
import assert from 'node:assert/strict'
import { MeshStandardMaterial, Scene } from 'three'
import { STEP, type Context, type Sample } from '../api'
import { createPavers } from '../street/pavers'
import { createPosts } from '../street/posts'
import { apron, makeApron } from '../water/apron'
import { createSim } from '../sim'
import { centerline, lastStone, reading } from './survey'
import { apronReading } from './apronReading'

test('the guide reads the two advancing fronts and the pool left after ebb', () => {
  const scene = new Scene()
  const sim = createSim()
  const ctx = {scene, sim, quality:'low'} as unknown as Context
  const mat = new MeshStandardMaterial()
  const paving=createPavers(ctx,mat), posts=createPosts(ctx,mat)
  const original = sim.sample(centerline[5],-5)
  assert.ok(apronReading(scene,5,original) === original)
  const sheet=makeApron(ctx)
  const look=(i:number,s:Sample=sim.sample(centerline[i],-i))=>apronReading(scene,i,s)
  const inspect=()=>{
    const t=sim.tick, map=apron(scene).uApron.value!
    const version=map.version
    const sample=sim.sample(centerline[5],-5)
    const probe=look(5,sample)
    assert.ok(probe.depth>=0 && probe.wetness>=0 && probe.wetness<=1)
    assert.ok(probe.exposure>=0 && probe.exposure<=120)
    assert.ok(Math.abs(probe.depth-Math.max(0,probe.surface-sample.bed))<1e-10)
    assert.equal(sim.tick,t)
    assert.equal(version,map.version)
    for(let i=0;i<=lastStone;i++){
      if(i>=3&&i<=6)continue
      const other=sim.sample(centerline[i],-i)
      assert.ok(look(i,other)===other,'changed mark '+i)
    }
    return [sample,probe]
  }
  const move=(moon:number,n:number)=>{
    sim.moon=moon
    for(let i=0;i<n;i++){sim.step(STEP);sheet.update(STEP)}
    sheet.render(1)
  }
  try{
    move(.305,598)
    move(.245,300)
    move(.188,60)
    const [outside,center]=inspect()
    assert.ok(outside.depth>.01 && center.depth===0,'the sea rises first')
    assert.ok(!reading(5,center).state.includes('deep'))
    move(.188,270)
    assert.ok(look(5).depth>.06)
    move(.29,65)
    const [low,held]=inspect()
    assert.ok(low.depth===0 && held.depth>.008,'the joint still holds water')
    assert.ok(reading(5,held).state.includes('deep'))
    move(.29,240)
    assert.equal(look(5).depth,0)
    move(0,440)
    const [high,full]=inspect()
    assert.ok(high===full)
  }finally{
    sheet.dispose()
    paving.dispose?.()
    posts.dispose?.()
    mat.dispose()
  }
})
