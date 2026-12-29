import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Mesh} from 'three'
import {Batch} from '../src/village/batch'
import {atlasRows, border, faceSize, horizon, meters, practicals, recoverDepth} from '../src/village/cliffs/practicalMap'
import {packLamp} from '../tools/village/lamps/pack'
import {lightView} from '../tools/village/lamps/raster'

test('the quay depth baker handles both windings, seams, the lamp housing and its near plane',()=>{
  const size=64
  const xyz:number[]=[], faces:number[]=[]
  function panel(z:number) {
    const i=xyz.length/3
    xyz.push(-2,-2,z,2,-2,z,2,2,z,-2,2,z)
    faces.push(i,i+1,i+2, i+3,i+2,i)
  }
  panel(.075)
  panel(1)
  panel(2)
  panel(-2)
  const lamp:[number,number,number,number]=[0,0,0,.26]
  const view=()=>lightView(Float32Array.from(xyz),Uint32Array.from(faces),lamp,size)
  const depth=view()
  const sample=(face:number,x:number,y:number)=>depth[size*6*y+face*size+x]
  const center=size/2
  for(const y of [center-1,center]) for(const x of [center-1,center]) {
    assert(Math.abs(sample(4,x,y)-1)<1e-6)
    assert(Math.abs(sample(5,x,y)-.5)<1e-6)
    assert.equal(sample(0,x,y),1/horizon)
    assert.equal(sample(1,x,y),1/horizon)
    assert.equal(sample(2,x,y),1/horizon)
    assert.equal(sample(3,x,y),1/horizon)
  }
  // A broad wall straddling the light's z plane must remain continuous.
  faces.length=0
  const i=xyz.length/3
  xyz.push(1,-2,-3,1,2,-3,1,2,3,1,-2,3)
  faces.push(i,i+1,i+2,i,i+2,i+3)
  const cut=view()
  for(let k=5;k<size-5;k++){
    assert(Math.abs(cut[size*6*center+k]-1)<1e-6)
    assert(Math.abs(cut[size*6*k+center]-1)<1e-6)
  }
})

// Project the shader's integer offsets independently of the baker's row copies.
function visitLamp(side:number,lamp:number,visit:(original:number,packed:number)=>void){
  const stride=side*6
  for(let face=0;face<6;face++){
    if(lamp>=3 && face===2)continue
    const width=lamp>=3 && face<2?side/2:side
    const height=lamp>=3 && face>=4?side/2:side
    const dx=lamp<4?0:face<2?side/2:face===3?-side:0
    const dy=lamp<4?0:face>=4?-side/2:-side
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const src=y*stride+face*side+x
      visit(src,src+(lamp*side+dy)*stride+dx)
    }
  }
}

test('both market lamps fit below the equator with every shadow tap and no overlap',()=>{
  const shader=readFileSync(new URL('../src/village/cliffs/quayLight.ts',import.meta.url),'utf8')
  assert.match(shader,/P\.y<5\.72\s*\?/)
  assert.match(shader,/centre=vec3\(lamp\.x,5\.97,lamp\.y\)/)
  assert.match(shader,/if\(r2>32\./)
  for(const low of [false,true]){
    const side=faceSize(low),f=side/2-border, reach=Math.sqrt(32)
    const bias=.003+.75*reach/f
    for(const light of practicals.slice(3)){
      const displacement=(light[1]-5.72-bias)*f/(reach+bias)
      assert(displacement>(low?.5:1.735),'filter crosses the market face midpoint')
    }
    const count=side*side*6
    const depth=new Uint16Array(count*atlasRows),seen=new Uint8Array(depth.length)
    const samples=practicals.map((_,lamp)=>{
      const values=Uint16Array.from({length:count},(_,i)=>(i*37+(i>>>10)*17+lamp*827)&65535)
      packLamp(depth,values,lamp,side)
      return values
    })
    for(const [lamp,values] of samples.entries())visitLamp(side,lamp,(i,j)=>{
      if(seen[j]!==0 || depth[j]!==values[i])assert.fail('mispacked lamp '+lamp+' at '+i)
      seen[j]=1
    })
    assert(!seen.includes(0),'unwritten pixels')
  }
})

test('the five lamp views decode safely and contain lit and blocked directions',()=>{
  for(const low of [false,true]){
    const side=faceSize(low)
    const name=low?'low':'high'
    const data=readFileSync(new URL('../public/village/lamps/'+name+'.bin',import.meta.url))
    const raw=gunzipSync(data)
    assert.throws(()=>recoverDepth(raw,side*2))
    assert.throws(()=>recoverDepth(raw.subarray(0,raw.length-1),side))
    const invalid=Uint8Array.from(raw)
    invalid[0]=0
    assert.throws(()=>recoverDepth(invalid,side))
    const stale=Uint8Array.from(raw)
    new DataView(stale.buffer).setUint32(0,0x31504d4c,true)
    assert.throws(()=>recoverDepth(stale,side),/Invalid quay/)
    const px=recoverDepth(raw,side)
    assert.equal(px.length,side*side*6*atlasRows*2)
    for(let j=0;j<practicals.length;j++){
      let nearby=0,sky=0,count=0
      visitLamp(side,j,(i,packed)=>{
        const k=packed*2
        count++
        const d=(px[k]+256*px[k+1])*meters
        if(d<.075 || d>horizon)assert.fail('out-of-range depth at '+j+' / '+i)
        if(d<2.4)nearby++
        if(d===horizon)sky++
      })
      assert.equal(count,side*side*(j<3?6:3))
      assert(nearby>count*.035 && sky>count*.01,'empty or occluded lamp '+j+' / '+name)
    }
  }
})

test('joinery uses the spare channel for hardware only and leaves the wall glow still',()=>{
  const b=new Batch(false)
  const surface=()=>b.quad([0,0,0],[1,0,0],[1,1,0],[0,1,0],0x856735,'joinery')
  surface()
  b.markMetal(surface)
  surface()
  b.glow(0,1,2,1,0xffffff)
  b.push(2,1,4,Math.PI/2)
  b.glow(0,1,.125,1,0xff6828,false,.125)
  b.pop()
  const scene=b.finish()
  const g=(scene.group.getObjectByName('Headland · joinery') as Mesh).geometry
  const masks=g.getAttribute('harborLamps')
  for(let i=0;i<12;i++)assert.equal(masks.getZ(i),i>=4&&i<8?1:0)
  const h=(scene.group.getObjectByName('Headland · halo') as Mesh).geometry
  const centers=h.getAttribute('burner')
  for(let i=0;i<4;i++)assert.equal(centers.getW(i),0)
  for(let i=4;i<8;i++) {
    assert.equal(centers.getX(i),2)
    assert.equal(centers.getY(i),2)
    assert.equal(centers.getZ(i),4)
    assert.equal(centers.getW(i),.125)
  }
  scene.dispose()
})
