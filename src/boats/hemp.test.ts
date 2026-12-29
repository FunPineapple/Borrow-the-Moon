import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Mesh, Scene, Vector3 } from 'three'
import { STEP } from '../api'
import { haulPose } from '../keeper/haul'
import { bed, BOATS } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import * as hull from './hulls'
import fleet from './index'
import { landingEye, mooringLines } from './moorings'
import { Dinghy } from './physics'
import { TOW } from './wear'

const palm=new Vector3(10.9,2.58,-25.7), axis=new Vector3(.96,-.23,.16).normalize()

for(const low of [false,true]) {
  const sides=low?10:13, span=low?36:56, rings=span+15, reach=low?24:32
  test('short taps rewet only after the last grip opens '+low,()=>{
    const sim=createSim(), story=opening(), origin=BOATS[2]
    const boat=new Dinghy(origin,2,hull,landingEye(),sim,hull.sternEye(origin.length))
    const lines=mooringLines([boat],bed,low)
    const {stock}=lines.mesh.geometry.attributes
    const keeper={x:11.4,y:1.69,z:-26,yaw:1.46,speed:0,stride:0,raise:.79,
      home:false,waiting:false,lantern:new Vector3()}
    story.stop='skiff'
    try {
      for(const taps of ['11100111100111','1'.repeat(30),'grounded']) {
        const haul=haulPose()
        story.afloat=taps!=='grounded'
        story.hauled=story.haul=0
        lines.soak(story,-1,0,true)
        let released=-1, damp=-1
        for(let i=0;i<taps.length+34;i++) {
          const now=(i+1)*STEP
          story.haul=taps[i]==='1' || !story.afloat ? .1 : 0
          haul.update(keeper,story,STEP,now)
          const {target,contact,seated,cast,gather}=haul.sample(1,1,1)
          lines.soak(story,.68,now)
          lines.update(0,boat.position,boat.rotation,.68,now)
          lines.belay!(target,axis,contact.reach,seated,cast,gather)
          if(gather===0 && released<0)released=i
          for(let j=0;j<=reach;j++)if(stock.getX((rings+j)*sides)<7.8)damp=i
          if(damp>=0)break
        }
        assert.ok(released>=0 && damp>=released && damp<=released+3,
          `grip opened on tick ${released}, first wet fibres on ${damp} for ${taps}`)
      }
    } finally {
      lines.mesh.geometry.dispose()
      lines.mesh.material.dispose()
    }
  })

  test('the stored wet length matches the rendered dip before and after a haul '+low,t=>{
    let eyeError=0, entryError=0, exitError=0, dips=0
    for(const haul of [0,.47,.78]) {
      const sim=createSim(), story=opening(), origin=BOATS[2]
      const boat=new Dinghy(origin,2,hull,landingEye(),sim,hull.sternEye(origin.length))
      const lines=mooringLines([boat],bed,low)
      const {position,stock,uv}=lines.mesh.geometry.attributes
      const ring=(j:number)=>(rings+j)*sides
      const run=(j:number)=>uv.getX(ring(j))*.173
      // Exclude the duplicate UV column when finding the actual centre.
      function depth(j:number,surface:number) {
        let y=0
        for(let k=0;k<sides-1;k++)y+=position.getY(ring(j)+k)
        return surface-.015-y/(sides-1)
      }
      function crossing(read:(j:number)=>number,sign:number) {
        let a=sign*read(1)
        for(let j=2;j<reach-1;j++) {
          const b=sign*read(j)
          if(a<0 && b>=0)return run(j-1)+(run(j)-run(j-1))*a/(a-b)
          a=b
        }
      }
      try {
        const levels=[1.06,.96,.83,.71,.58,.47]
        story.haul=haul
        for(let i=0;i<700 && levels.length;i++) {
          if(i===280)sim.moon=1
          sim.step(STEP)
          boat.step(sim,STEP,story)
          const water=sim.sample(boat.position.x,boat.position.z).surface
          if(water>levels[0])continue
          levels.shift()
          // Isolate a single immersion, without the earlier high-water mark.
          lines.soak(story,-1,sim.time-.6,true)
          lines.soak(story,water,sim.time)
          lines.update(0,boat.position,boat.rotation,water,sim.time)
          lines.belay!(palm,axis,0,0,0,0)
          const stern=boat.eye.clone().applyQuaternion(boat.rotation).add(boat.position)
          const paid=uv.getX((7+span-4)*sides)*.238
          assert.ok(Math.abs(paid-run(0))<.00001)
          eyeError=Math.max(eyeError,Math.abs(stern.distanceTo(lines.guide)+.06-paid))
          for(const sign of [1,-1]) {
            const cut=crossing(j=>depth(j,water),sign)
            if(cut===undefined)continue
            const film=crossing(j=>7.8-stock.getX(ring(j)),sign)
            assert.ok(film!==undefined)
            if(sign===1){entryError=Math.max(entryError,Math.abs(cut-film));dips++}
            else exitError=Math.max(exitError,Math.abs(cut-film))
          }
        }
        assert.deepEqual(levels,[])
      } finally {
        lines.mesh.geometry.dispose()
        lines.mesh.material.dispose()
      }
    }
    t.diagnostic(JSON.stringify({dips,eyeError,entryError,exitError}))
    assert.equal(dips,18)
    assert.ok(eyeError<.023 && entryError<.08 && exitError<.18)
  })

  test('a submerged length reaches the grip after a skipped flood and clears on reset '+low,()=>{
    const scene=new Scene(), sim=createSim(), story=opening()
    const boats=fleet({scene,sim,story,quality:low?'low':'high'})
    try {
      const mesh=scene.getObjectByName('Hemp moorings')
      assert.ok(mesh instanceof Mesh)
      const {stock,uv}=mesh.geometry.attributes
      const start=rings*3*sides, hand=start+reach*sides
      function tick(n:number) {
        for(let j=0;j<n;j++){sim.step(STEP);boats.update!(STEP)}
      }
      function draw(grip:number) {
        boats.render!(STEP,1)
        scene.userData.belay(palm,axis,grip,grip,grip,grip)
      }
      // No intermediate draws, including while the bight lies under water.
      sim.moon=1
      tick(600)
      sim.moon=0
      tick(540)
      draw(0)
      const wet=(j:number)=>stock.getX(start+j*sides)<7.83
      assert.ok(Array.from({length:reach},(_,j)=>j).filter(wet).length>4)
      assert.ok(!wet(reach))
      const paid=uv.getX(hand)*.173
      story.haul=.47
      // Compare wet fibres at the same length paid through the eye.
      for(let i=0;i<90 && story.hauled<.34;i++)tick(1)
      draw(1)
      assert.ok(story.hauled>.2 && paid-uv.getX(hand)*.173>1)
      assert.ok(wet(reach),'lifted fibres must travel to the palm')
      const saved=stock.getX(hand)
      draw(1)
      assert.equal(stock.getX(hand),saved)
      sim.reset()
      story.haul=0
      boats.reset!()
      draw(0)
      for(let j=0;j<=reach;j++)assert.equal(stock.getX(start+j*sides),TOW)
    } finally {boats.dispose!()}
  })

  test('partial grabs and reverse payout preserve separate wet lengths '+low,()=>{
    const sim=createSim(), story=opening(), end=landingEye(), origin=BOATS[2]
    const boat=new Dinghy(origin,2,hull,end,sim,hull.sternEye(origin.length))
    const lines=mooringLines([boat],()=>-2,low)
    const {uv,stock}=lines.mesh.geometry.attributes
    boat.rotation.identity()
    function set(span:number,water:number,t:number,reset=false) {
      boat.position.copy(end).sub(boat.eye)
      boat.position.y+=.202
      boat.position.x-=span
      story.hauled=story.haul=(6-span)/6
      lines.soak(story,water,t,reset)
    }
    function draw(t:number) {
      lines.update(0,boat.position,boat.rotation,.1,t)
      lines.belay!(palm,axis,0,0,0,0)
    }
    function stockAt(metres:number) {
      let nearest=Infinity, kind=0
      for(let j=7;j<rings+reach;j++) {
        if(j>=7+span-4 && j<rings)continue
        const gap=Math.abs(metres-uv.getX(j*sides)*(j<rings?.238:.173))
        if(gap<nearest){nearest=gap;kind=stock.getX(j*sides)}
      }
      assert.ok(nearest<.25)
      return kind
    }
    try {
      for(const order of [[1.35,5.7],[5.7,1.35]]) {
        for(const [j,paid] of order.entries()) {
          set(paid,.48,j,j===0)
          set(paid,.48,j+.6)
          lines.update(0,boat.position,boat.rotation,.48,j+.6,false)
        }
        set(5.7,.1,2)
        draw(2)
        assert.ok(stockAt(3.95)<7.7 && stockAt(8.3)<7.7)
        assert.equal(stockAt(5.7),TOW,'no bridging the dry gap at the eye')
        assert.equal(stock.getX((7+span/2)*sides),TOW+1,'sleeve retains its paint')
        // An unchanged guide and identical paid length still have to dry.
        set(5.7,.1,30)
        draw(30)
        assert.equal(stockAt(3.95),TOW)
        assert.equal(stockAt(8.3),TOW)
      }
    } finally {
      lines.mesh.geometry.dispose()
      lines.mesh.material.dispose()
    }
  })
}
