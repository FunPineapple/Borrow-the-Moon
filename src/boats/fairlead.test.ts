import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { BufferAttribute, Scene, Vector3 } from 'three'
import { BOATS, bed } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import * as hull from './hulls'
import { landingEye, mooringLines, tiePoint, towPath } from './moorings'
import { Dinghy } from './physics'

test('the skiff line follows its floating fairlead through reversals, grounding and reflood', () => {
  for (const low of [false,true]) {
    const sim = createSim(), story = opening(), scene = new Scene()
    const end = landingEye(), berth = BOATS[2]
    const skiff = new Dinghy(berth,2,hull,end,sim,hull.sternEye(berth.length))
    const lines = mooringLines([skiff],bed,low)
    scene.add(lines.mesh)
    const path = towPath(scene), guide = lines.guide
    const p = lines.mesh.geometry.getAttribute('position')
    const stern = new Vector3()
    let previous = 0
    function run(moon:number, haul:number, ticks:number) {
      sim.moon = moon
      story.haul = haul
      for (let i=0;i<ticks;i++) {
        sim.step(1/60)
        skiff.step(sim,1/60,story)
        const level = sim.sample(skiff.position.x,skiff.position.z).surface
        lines.update(0,skiff.position,skiff.rotation,level,sim.time,i%4!==0)
        stern.copy(skiff.eye).applyQuaternion(skiff.rotation).add(skiff.position)
        assert.equal(path.length,9)
        assert(stern.distanceTo(path[0])<1e-6 && end.distanceTo(path[8])<1e-6)
        assert(guide.x===end.x && guide.z===end.z && guide.y>end.y)
        if (previous) assert(Math.abs(guide.y-previous)<.025, 'the eye should slide continuously')
        previous = guide.y
        // Use the same swell at each sample, including the slack stretch
        // between the cork and the landing where the line used to vanish.
        for (let j=1;j<8;j++) {
          const {x,y,z} = path[j]
          const phase = z*2.6+x*.88+Math.sin(x*1.18+z*.25)*.68-sim.time*2.55
          const gust = Math.sin(z*1.84-x*.44-sim.time*1.9)
          const wave = .028*(Math.sin(phase)+.55*gust+.29*Math.sin(phase*1.77+gust))
          assert(y>level+wave+.014, 'the free span remains above the swell')
        }
      }
    }
    run(0,1,90)
    const peak = story.hauled
    assert(peak>.4 && guide.y>1.5)
    run(0,0,64)
    assert(story.hauled<peak)
    run(.38,.47,320)
    run(1,.47,530)
    assert(skiff.grounded && guide.y<1)
    run(0,.47,520)
    assert(story.afloat && guide.y>1.5)
    run(0,1,150)
    assert(story.secured)
    assert.equal(towPath(scene),path)
    assert.ok(lines.mesh.geometry.getAttribute('position')===p)
    assert(p.array.every(Number.isFinite))
    lines.mesh.geometry.dispose()
    lines.mesh.material.dispose()
  }
})

test('the return line meets the palm in the rendered frame on both quality tiers', () => {
  const palm=new Vector3(), axis=new Vector3(.958,-.247,.146).normalize()
  const center=new Vector3(), v=new Vector3()
  for(const low of [false,true]) {
    const sim=createSim(), berth=BOATS[2]
    const skiff=new Dinghy(berth,2,hull,landingEye(),sim,hull.sternEye(berth.length))
    const lines=mooringLines([skiff],bed,low), points=lines.mesh.geometry.getAttribute('position')
    assert.ok(lines.belay)
    const sides=low ? 10 : 13
    function locate() {
      // The last column is the UV seam. Count it only once per ring.
      for(let j=0;j+sides<=points.count;j+=sides) {
        center.set(0,0,0)
        for(let n=0;n<sides-1;n++)center.add(v.fromBufferAttribute(points,j+n))
        if(center.multiplyScalar(1/(sides-1)).distanceTo(palm)<1e-5)return j
      }
      return -1
    }
    let first=-1
    for(let i=0;i<=48;i++) {
      const t=.5-.5*Math.cos(i*Math.PI/8)
      palm.set(10.78+.39*t,2.49+.18*t,-25.79+.12*t)
      lines.update(0,skiff.position,skiff.rotation,i<24 ? 1.46 : .55,sim.time+i/60)
      lines.belay(palm,axis,1,1,1,1)
      const ring=locate()
      assert.ok(ring>=0)
      if(!i) first=ring
      assert.equal(ring,first)
      for(let n=0;n<sides;n++) {
        v.fromBufferAttribute(points,ring+n).sub(palm)
        assert.ok(Math.abs(v.length()-.01)<2e-6)
        assert.ok(Math.abs(v.dot(axis))<2e-6)
      }
    }
    lines.belay(palm,axis,0,0,0,0)
    assert.equal(locate(),-1)
    assert.ok(points===lines.mesh.geometry.getAttribute('position'))
    assert.ok(points.array.every(Number.isFinite))
    lines.mesh.geometry.dispose()
    lines.mesh.material.dispose()
  }
})

test('the return line keeps its markings when the eye stops before the skiff', () => {
  for (const low of [false,true]) {
    const sim=createSim(), berth=BOATS[2]
    const skiff=new Dinghy(berth,2,hull,landingEye(),sim,hull.sternEye(berth.length))
    const lines=mooringLines([skiff],bed,low)
    const {uv,stock}=lines.mesh.geometry.attributes
    const span=low ? 36 : 56, sides=low ? 10 : 13
    const eyeRing=(7+span-9+5)*sides, returnRing=(span+15)*sides
    const pos=skiff.position.clone(), palm=new Vector3(), axis=new Vector3(1,0,0)
    let guideY=0, previous=0
    for(let i=0;i<3;i++) {
      pos.x+=.24
      lines.update(0,pos,skiff.rotation,-.8,i/60)
      lines.belay!(palm,axis,0,0,0,0)
      const paid=uv.getX(eyeRing)*.238
      if(i) {
        assert.equal(lines.guide.y,guideY)
        assert.ok(Math.abs(paid-previous)>.1)
      }
      assert.ok(Math.abs(uv.getX(returnRing)*.173-paid)<2e-6)
      const whipping=.052+.36*Math.min(Math.abs(paid-1.25),Math.abs(paid-3.8))
      assert.ok(Math.abs(stock.getY(returnRing)-whipping)<2e-6)
      previous=paid
      guideY=lines.guide.y
    }
    lines.mesh.geometry.dispose()
    lines.mesh.material.dispose()
  }
})

test('pending mooring uploads cover missed draws, redressing and a moving slider', () => {
  for (const low of [false,true]) {
    const sim=createSim(), berth=BOATS[2]
    const bow=new Dinghy(BOATS[0],0,hull,tiePoint(0,bed),sim)
    const skiff=new Dinghy(berth,2,hull,landingEye(),sim,hull.sternEye(berth.length))
    const lines=mooringLines([bow,skiff],bed,low)
    const palm=new Vector3(), axis=new Vector3(1,0,0)
    const size=(low?51:71)*(low?10:13), end=2*size+(low?31*10:41*13)
    const {position,normal,uv,stock}=lines.mesh.geometry.attributes
    const streams=[position,normal,uv,stock]
    function pending(first:number,ends:number[],version:number) {
      streams.forEach((a,i)=>{
        assert.ok(a instanceof BufferAttribute)
        assert.equal(a.version,version)
        assert.deepEqual(a.updateRanges,[{start:first*a.itemSize,count:(ends[i]-first)*a.itemSize}])
      })
    }
    function uploaded() {
      for(const a of streams) {
        assert.ok(a instanceof BufferAttribute)
        a.onUploadCallback()
        assert.equal(a.updateRanges.length,0)
      }
    }
    lines.update(0,bow.position,bow.rotation)
    lines.update(1,skiff.position,skiff.rotation,-.8)
    lines.belay!(palm,axis,0,0,0,0)
    pending(0,[position.count,end,end,end],1)
    uploaded()
    skiff.position.x+=.24
    lines.update(0,bow.position,bow.rotation)
    lines.update(1,skiff.position,skiff.rotation,-.8,1/60)
    lines.belay!(palm,axis,0,0,0,0)
    pending(size,[2*size,2*size,end,end],2)
    // The renderer misses the tow. A fixed painter moves while the slider
    // rises offscreen. Its new height must reach the next visible draw.
    bow.position.x+=.12
    lines.update(0,bow.position,bow.rotation)
    for(let j=2;j<20;j++)lines.update(1,skiff.position,skiff.rotation,1.45,j/60,false)
    pending(0,[2*size,2*size,end,end],2)
    lines.update(1,skiff.position,skiff.rotation,1.45,19/60)
    lines.belay!(palm,axis,0,0,0,0)
    pending(0,[position.count,end,end,end],2)
    uploaded()
    lines.belay!(palm,axis,1,1,1,1)
    pending(2*size,[end,end,end,end],3)
    lines.mesh.geometry.dispose()
    lines.mesh.material.dispose()
  }
})
