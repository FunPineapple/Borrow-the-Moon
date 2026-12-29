import test from 'node:test'
import assert from 'node:assert/strict'
import { opening } from '../story/state'
import { viewAction } from './view'

function frame(z: number) {
  return {story:opening(),canvas:{dataset:{follow:'on'}},keeper:{z},
    controls:{yaw:0,pitch:0,zoom:1}}
}

test('Recover the current shot after a manual move, then offer the harbor',()=>{
  for(const z of [-3.68,-7.28,-15,-26,-46,-61,-68.7]){
    const ctx=frame(z)
    assert.equal(viewAction(ctx),'shore')
    for(const offsets of [{zoom:1.45},{zoom:.82},{yaw:-.46},{pitch:.2}]){
      Object.assign(ctx.controls,{yaw:0,pitch:0,zoom:1},offsets)
      assert.equal(viewAction(ctx),'follow')
    }
    Object.assign(ctx.controls,{yaw:0,pitch:0,zoom:1})
    assert.equal(viewAction(ctx),'shore')
    ctx.canvas.dataset.follow='off'
    assert.equal(viewAction(ctx),'follow')
  }
})

test('Keep the signature view at the start and in classic mode',()=>{
  const ctx=frame(0)
  ctx.controls.yaw=.24
  assert.equal(viewAction(ctx),'restore')
  ctx.keeper.z=-3.67
  assert.equal(viewAction(ctx),'restore')
  ctx.canvas.dataset.follow='off'
  assert.equal(viewAction(ctx),'follow')
  ctx.keeper.z=-46
  assert.equal(viewAction({...ctx,story:undefined}),'restore')
})
