import assert from 'node:assert/strict'
import test from 'node:test'
import {createSim,writeWetness} from '../src/sim'
import {STEP} from '../src/api'

test('wave contacts use the levels of each reach at the actual time of a crest',()=>{
  const tide=createSim(), film=new Uint8Array(4*256*65), levels=new Float32Array(32)
  const log:number[][]=[]
  function record(){
    const {outer,mid,near}=tide.diagnostics()
    log.push([outer,mid,near,tide.time].map(Math.fround))
    if(tide.tick%23!==0)return
    writeWetness(tide,film,levels)
    for(let k=0;k<8;k++)assert.deepEqual(Array.from(levels.slice(k*4,k*4+4)),log[Math.max(0,log.length-1-k*15)])
  }
  record()
  for(const v of [1,.79,1,0,.3,.8]){
    tide.moon=v
    for(let i=0;i<167;++i){tide.step(STEP);record()}
  }
  tide.reset()
  log.length=0
  record()
})
