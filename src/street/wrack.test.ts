import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BufferAttribute, BufferGeometry } from 'three'
import { STEP, type Context } from '../api'
import { wrack } from './wrack'

for(const packed of [false,true])test('Two hooked blades lift, drain at different heights and return to their seeded folds with '+(packed?'packed':'float')+' normals',()=>{
  const sim={sea:1}, controls={reduced:false}
  const p=new Float32Array(39*3), n=packed?new Int16Array(p.length):new Float32Array(p.length)
  const position=new BufferAttribute(p,3), normal=new BufferAttribute(n,3,packed)
  const geometry=new BufferGeometry().setAttribute('position',position).setAttribute('normal',normal)
  // Opposite sides of the curb, four hanging rows each, spare vertices
  // between them. The first row of each strip is the pinned shoulder.
  const ends=[{first:3,side:1,rows:4,length:.33},{first:21,side:-1,rows:4,length:.11}]
  for(const {first,side,rows,length} of ends) {
    for(let j=0;j<=rows;j++)for(let k=0;k<3;k++) {
      const i=3*(first+3*j+k)
      p.set([side*1.5,.88-length*j/rows,-4.5+.02*(k-1)],i)
      n.set([side*(packed?32767:1),0,0],i)
    }
  }
  const sys=wrack({sim,controls} as Context,geometry,ends)
  const step=(t:number)=>{sim.sea=1-.007*t;sys.update!(STEP)}
  const draw=(alpha=1)=>sys.render!(STEP,alpha)
  const snapshot=()=>[p.slice(),n.slice()]
  const rest=snapshot(), long=16*3, short=34*3
  const outward=(i:number)=>Math.abs(p[i])-1.5
  step(0);draw()
  assert.equal(position.version,0)
  for(let t=1;t<15;t++){step(t);draw()}
  const previous=snapshot()
  step(15);draw(0)
  assert.deepEqual(snapshot(),previous)
  draw(.5)
  const half=snapshot()
  draw()
  const loaded=snapshot()
  assert(previous[0][long]<half[0][long]&&half[0][long]<p[long])
  assert(outward(long)>.01&&outward(short)>0&&n[long+1]>0&&p[long+2]<-4.5)
  for(let j=0;j<p.length/3;j++) {
    const i=3*j
    if(rest[1][i]){
      const length=Math.hypot(normal.getX(j),normal.getY(j),normal.getZ(j))
      assert(Math.abs(length-1)<.00003,'bent direction lost its scale')
    }
    if(j<6||(j>=18&&j<24)||j>=36) {
      assert.deepEqual(p.slice(i,i+3),rest[0].slice(i,i+3))
      assert.deepEqual(n.slice(i,i+3),rest[1].slice(i,i+3))
    }
    assert(Math.hypot(p[i]-rest[0][i],p[i+1]-rest[0][i+1],p[i+2]-rest[0][i+2])<.02)
  }
  for(const a of [position,normal])assert.deepEqual(a.updateRanges,[{start:18,count:90}])
  const changed=position.version
  draw()
  assert.equal(position.version,changed)
  draw(.5)
  assert.deepEqual(snapshot(),half)
  for(let t=16;t<=55;t++){step(t);draw()}
  assert(outward(long)>.01&&outward(short)<outward(long)*.5)
  for(let t=56;t<=200;t++){step(t);draw()}
  assert.deepEqual(snapshot(),rest)
  const dry=position.version
  step(201);draw()
  assert.equal(position.version,dry)
  for(let t=200;t>=45;t--)step(t)
  draw()
  assert(p[long+2]>-4.5&&outward(long)>.005)
  sim.sea=1
  sys.reset!()
  assert.deepEqual(snapshot(),rest)
  for(let t=1;t<=15;t++)step(t)
  draw()
  assert.deepEqual(snapshot(),loaded)
  controls.reduced=true
  draw(.5)
  assert.deepEqual(snapshot(),rest)
  const quiet=position.version
  for(let t=16;t<=45;t++){step(t);draw()}
  controls.reduced=false
  step(45);draw()
  assert.deepEqual(snapshot(),rest)
  assert.equal(position.version,quiet)
  assert.equal(normal.version,quiet)
})
