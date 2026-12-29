import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createSim, wetnessAt, writeWetness } from '../src/sim'
import { WetField } from '../src/sim/history'
import { STEP } from '../src/api'
import { roadX } from '../src/layout'

const W=256, H=65
const elapsed=(data: Uint8Array,i: number)=>(256*data[4*i+2]+data[4*i+3])/510

test('timed film preserves every moisture byte through ebb, flood and reset',()=>{
  const s=createSim()
  const r=new Uint8Array(W*H), rg=new Uint8Array(W*H*4)
  for(const [moon,gate,ticks] of [[0,0,0],[1,0,264],[1,0,260],[1,.42,149],[0,1,94],[.8,1,600],[1,1,4000],[0,0,490]]){
    s.moon=moon
    s.gateTarget=gate
    for(let i=0;i<ticks;i++)s.step(STEP)
    writeWetness(s,r)
    writeWetness(s,rg)
    for(let i=0;i<r.length;i++){
      assert.equal(rg[4*i],r[i])
      const row=i>>8, z=-55+48*row/63, y=-1+(i&255)/100
      const moisture=(rg[i*4]+(rg[i*4+1]-128)/254)/255
      const expected=wetnessAt(s,z,y,row===64)
      assert.ok(Math.abs(moisture-expected)<.00001)
    }
    for (const z of [-3,-5,-10,-62]) {
      const sample=s.sample(roadX(z),z)
      if(sample.bed>1.55||sample.bed< -1)continue
      const row=sample.basin==='court'?64:z< -55?0:63
      const col=Math.ceil((sample.bed+1)*100-1e-7)
      const age=elapsed(rg,row*W+col)
      assert.ok(Math.abs(age-Math.min(120,sample.exposure))<.00099)
    }
  }
  s.reset()
  writeWetness(s,rg)
  assert.equal(elapsed(rg,246),0)
  assert.equal(elapsed(rg,247),120)
})

test('a held court stays wet as a film drains at the identical sea height',()=>{
  const f=new WetField(), wet={outer:1,mid:1,near:1,court:1}, low={outer:0,mid:0,near:0,court:1}
  const rg=new Uint8Array(W*H*4)
  f.reset(wet)
  f.advance(low,1,1)
  for(const t of [1,2,8,20,64,80]){
    f.write(rg,t)
    for(let i=0;i<100;i++){
      const age=elapsed(rg,101+i)
      const target=Math.min(120,t-1+.01*(i+1))
      assert.ok(Math.abs(age-target)<.00099)
      assert.equal(elapsed(rg,W*64+101+i),0)
    }
    assert.equal(elapsed(rg,0),0)
    assert.equal(elapsed(rg,201),120)
  }
  f.advance(wet,81,1)
  f.write(rg,81)
  assert.equal(elapsed(rg,176),0)
})
