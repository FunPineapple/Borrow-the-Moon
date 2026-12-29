import assert from 'node:assert/strict'
import test from 'node:test'
import { STEP } from '../api'
import { CUTS, DZ, NX, NZ, Runlet, Z0 } from './runlet'

const row=Math.round((-5-Z0)/DZ), start=row*NX

// One course of paving surrounded by a higher step. Specify the
// actual clear width at either end in thirty-seconds of a face.
function course(left:number,right:number){
  const bed=new Float32Array(NX*NZ).fill(1.36)
  bed.fill(.91,start,start+NX)
  const edge=(n:number)=>new Float32Array(NZ*CUTS).fill(1.21)
    .fill(.916,row*CUTS,row*CUTS+n)
  const flow=new Runlet({bed,west:edge(left),east:edge(right)})
  flow.reset(.80)
  return flow
}

function balance(flow:Runlet){
  const {error}=flow.diagnostics()
  assert.ok(Math.abs(error)<1e-10,'unbalanced exchange '+error)
  assert.ok(flow.depth.every(d=>d>=0&&Number.isFinite(d)),'negative depth')
}

test('neither the mean tide nor a closed joint can flood the dish',()=>{
  const flow=course(0,0)
  for(let i=0;i<60;i++)flow.step(STEP,1.02,1.03,1.01)
  assert.equal(flow.weight,1)
  assert.equal(flow.diagnostics().volume,0)
  assert.ok(flow.depth.every(d=>d===0))
  balance(flow)
})

test('joint width controls the first discharge, then a front crosses the stones',()=>{
  const gap=course(3,0), open=course(CUTS,0)
  for(const f of [gap,open])f.step(STEP,.99,.99,.99)
  assert.ok(gap.depth[start]>0)
  assert.ok(gap.diagnostics().west<open.diagnostics().west)
  assert.ok(open.vx[start]>0)
  assert.equal(open.depth[start+NX/2],0)
  for(let i=0;i<90;i++)open.step(STEP,.99,.99,.99)
  assert.ok(open.depth[start+NX/2]>.01)
  assert.equal(open.diagnostics().east,0)
  assert.equal(open.diagnostics().merged,0)
  assert.equal(open.depth[start-NX/2],0)
  balance(open)
  const held=open.diagnostics().west
  for(let i=0;i<180;i++)open.step(STEP,.76,.76,.76)
  assert.ok(open.diagnostics().west<held)
  assert.ok(open.diagnostics().seepage>0)
  assert.equal(open.diagnostics().volume,0)
  assert.equal(open.active,false)
  balance(open)
})

test('opposing streams meet at midspan and cannot pass a raised step',()=>{
  const flow=course(CUTS,CUTS)
  flow.step(STEP,1,1,1)
  assert.ok(flow.vx[start]>0&&flow.vx[start+NX-1]<0)
  for(let t=0;t<60;t++){
    flow.step(STEP,1,1,1)
    for(let c=0;c<NX/2;c++){
      const a=start+c,b=start+NX-1-c
      assert.ok(Math.abs(flow.depth[a]-flow.depth[b])<1e-10)
    }
  }
  assert.ok(flow.depth[start+NX/2]>.01)
  balance(flow)
  const barrier=course(CUTS,0)
  barrier.survey.bed[start+NX/2]=1.36
  for(let t=0;t<60;t++)barrier.step(STEP,1,1,1)
  assert.ok(barrier.depth[start+NX/2-1]>.01)
  assert.equal(barrier.depth[start+NX/2+1],0)
  balance(barrier)
})

test('drowned paving rejoins the tide exactly and a restart clears momentum',()=>{
  const flow=course(3,8)
  for(let i=0;i<=120;i++){
    const sea=.86+.005*i
    flow.step(STEP,sea,sea-.015,sea+.015)
    balance(flow)
  }
  assert.equal(flow.active,false)
  assert.equal(flow.weight,0)
  assert.ok(Math.abs(flow.depth[start]+flow.survey.bed[start]-1.46)<1e-10)
  flow.step(STEP,.98,1.02,.95)
  balance(flow)
  flow.reset(.70)
  assert.equal(flow.diagnostics().volume,0)
  assert.ok(flow.vx.every(v=>v===0)&&flow.vz.every(v=>v===0))
  balance(flow)
})
