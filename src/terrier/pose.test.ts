import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, MathUtils, Mesh, Quaternion, Scene, Vector3 } from 'three'
import { STEP, type Context, type Keeper } from '../api'
import { callPip } from '../interaction/whistle'
import journey from '../journey'
import { getShelter } from '../journey/safety'
import createKeeper from '../keeper'
import { roadY } from '../layout'
import { createSim } from '../sim'
import { peg } from '../story/cord'
import { lineAtTheBend } from '../story/lead'
import { pilotLights } from '../story/pilots'
import { throwAt } from '../story/pull'
import { opening } from '../story/state'
import { finish } from '../story/workshop'
import terrier from './index'

// Follow the real whistle from the wait at the loop. The short route supplies
// only a tied skiff and the solved first signal. No camera or WebGL required.
for(const quality of ['high','low'] as const)
test('Pip bears the pull through the first light and clears the eye '+quality,t=>{
  const scene=new Scene(), sim=createSim(), story=opening()
  const keeper:Keeper={x:0,y:0,z:0,yaw:0,speed:0,stride:0,raise:0,
    home:false,waiting:false,lantern:new Vector3()}
  const retry=quality==='low'
  const ctx={scene,sim,story,keeper,quality,moonPosition:new Vector3(),controls:{reduced:retry}} as unknown as Context
  const route=journey(ctx), handler=createKeeper(ctx), dog=terrier(ctx)
  const root=new Group(), lights=pilotLights(story), metal=finish(lights)
  const line=lineAtTheBend(ctx,story,root,metal)
  const eye=root.getObjectByName('A braided eye in the line') as Mesh
  const rope=root.getObjectByName('Red lanyard')!
  const head=scene.getObjectByName('Lookout')!, jaw=head.getObjectByName('Jaw')!
  const body=scene.getObjectByName('The terrier')!
  const shoulder=new Quaternion(), look=new Quaternion(), sample=new Quaternion()
  let lastTick=-2, maxShoulder=0, maxHead=0
  function checkTurn(){
    const consecutive=sim.tick===lastTick+1
    body.getWorldQuaternion(sample)
    const moved=consecutive?MathUtils.radToDeg(shoulder.angleTo(sample)):0
    maxShoulder=Math.max(maxShoulder,moved)
    shoulder.copy(sample)
    head.getWorldQuaternion(sample)
    if(consecutive)maxHead=Math.max(maxHead,MathUtils.radToDeg(look.angleTo(sample)))
    look.copy(sample)
    lastTick=sim.tick
    return moved
  }
  const boots=scene.getObjectsByProperty('name','Ankle').filter(o=>o.type==='Group')
  const paws=[0,1,2,3].map(i=>scene.getObjectByName('Paw '+i)!)
  const mouth=new Vector3(), lip=new Vector3(), point=new Vector3(), local=new Vector3()
  // Read the actual middle cross-section of the lower braid, before any
  // stopper geometry. The three plies meet at the middle row on both tiers.
  const pos=eye.geometry.getAttribute('position')
  const sides=retry?9:12, row=(retry?20:28)*sides
  const strand=new Vector3()
  for(let j=0;j<sides;j++)strand.add(point.fromBufferAttribute(pos,row+j))
  strand.divideScalar(sides)
  const mm=(x:number)=>Math.round(1e4*x)/10
  function step(){
    sim.step(STEP)
    route.update!(STEP)
    handler.update!(STEP)
    dog.update!(STEP)
  }
  function pose(alpha:number){
    handler.render!(STEP,alpha)
    dog.render!(STEP,alpha)
    line.render()
    head.localToWorld(mouth.set(0,.016,-.17))
    jaw.localToWorld(lip.set(0,0,-.084))
    mouth.lerp(lip,.46)
    eye.localToWorld(point.copy(strand))
    return point.distanceTo(mouth)
  }
  try{
    assert.equal(boots.length,2)
    story.skiff.set(7,.17,-26)
    story.secured=true
    story.haul=story.hauled=1
    sim.gateTarget=1
    sim.moon=.6
    for(let i=0;i<5400&&!scene.userData.terrier.b.atCord;i++){
      if(story.stop==='signal')story.lit[0]=true
      step()
    }
    assert.ok(keeper.z===-46 && scene.userData.terrier.b.atCord)
    for(let i=0;i<45;i++)step()
    pose(1)
    checkTurn()
    assert.ok(story.pipLine===-1 && lights.every(l=>l.w===0) && callPip(ctx))
    let notch=0
    for(let attempt=0;attempt<=(retry?1:0);attempt++){
      const interrupt=retry && !attempt
      const prints=paws.map(()=>({start:new Vector3(),count:0,longest:0,drift:0}))
      let held=0, relatch=0, firstLight=0, gap=0, boot=Infinity, released=0
      let reach=0, lateral=0, last=0, lit=lights[0].w, worstTick=0
      for(let i=0;i<900;i++){
        step()
        const p=throwAt(ctx,story)
        if(p<=0)continue
        assert.ok(p>=last && story.pipLine>=notch,'pull or latch ran backwards')
        last=p
        for(const alpha of [.5,1]){
          const d=pose(alpha)
          if(alpha===1)checkTurn()
          assert.ok(eye.visible && rope.visible && lights[0].w>=lit)
          lit=lights[0].w
          if(p===1)released=d
          if(p<.22 || p>.796)continue
          held++
          if(p<notch)relatch++
          if(lit>0 && lit<1)firstLight++
          gap=Math.max(gap,d)
          reach=Math.max(reach,mouth.distanceTo(peg))
          lateral=Math.max(lateral,Math.abs(mouth.x-peg.x))
          for(const [j,paw] of paws.entries()){
            paw.localToWorld(point.set(0,-.034,-.017))
            // Horizontal clearance proxy. The welt reaches 79 mm either
            // side of the foot, the splayed toes 35 mm either side.
            for(const foot of boots){
              foot.worldToLocal(local.copy(point))
              const dz=local.z-MathUtils.clamp(local.z,-.127,.032)
              boot=Math.min(boot,Math.hypot(local.x,dz)-.114)
            }
            // Track the same foot for its whole flat stance. Checking the
            // least mobile paw each tick alone can hide sliding front toes.
            const print=prints[j]
            if(p<.35 || Math.abs(point.y-roadY(point.z))>.002){print.count=0;continue}
            if(!print.count++)print.start.copy(point)
            print.longest=Math.max(print.longest,print.count)
            const slip=Math.hypot(point.x-print.start.x,point.z-print.start.z)
            if(print.count>=5 && slip>print.drift){
              if(prints.every(q=>q.drift<slip))worstTick=sim.tick
              print.drift=slip
            }
          }
        }
        if(p>=(interrupt?.66:1))break
      }
      t.diagnostic(JSON.stringify({quality,attempt:attempt+1,held,relatch,firstLight,
        biteMm:mm(gap),reachMm:mm(reach),lateralMm:mm(lateral),bootMarginMm:mm(boot),
        stance:prints.map(q=>q.longest),slipMm:prints.map(q=>mm(q.drift)),worstTick,releaseMm:mm(released)}))
      assert.ok(held>=80 && (attempt ? relatch>=80 : firstLight>=20),'missing loaded stroke')
      assert.ok(gap<.001,'lower strand left jaw by '+mm(gap)+' mm')
      assert.ok(boot>0,'paw inside boot proxy')
      assert.ok(prints.every(q=>q.longest>=5 && q.drift<.012),'short stance or skid')
      if(interrupt){
        notch=story.pipLine
        assert.ok(notch>=.66 && notch<.68 && lights[0].w===1)
        sim.moon=0
        let escapeBody=0, escapeHead=0
        for(let i=0;i<240;i++){
          step()
          pose(1)
          if(i<22){
            body.getWorldQuaternion(sample)
            escapeBody=Math.max(escapeBody,MathUtils.radToDeg(shoulder.angleTo(sample)))
            shoulder.copy(sample)
            head.getWorldQuaternion(sample)
            escapeHead=Math.max(escapeHead,MathUtils.radToDeg(look.angleTo(sample)))
            look.copy(sample)
          }
        }
        t.diagnostic(JSON.stringify({escapeBody,escapeHead}))
        assert.ok(escapeBody<12 && escapeHead<21,'snap on the first stone of the escape')
        assert.ok(getShelter(keeper)===-46 && throwAt(ctx,story)===0)
        assert.ok(story.pipLine===notch && lights[0].w===1 && eye.position.distanceTo(peg)<.016)
        sim.moon=.6
      }else{
        assert.ok(last===1 && lights.every(l=>l.w===1))
        assert.ok(released>.1 && eye.position.distanceTo(peg)<.016,'eye followed the departing muzzle')
        // The mark behind the keeper crosses Pip's flank. A direct turn
        // to the lane should not follow it backwards and then double back.
        let travel=0, slowest=Infinity, largestChange=0, previous=0
        const before=story.pet.clone()
        for(let i=0;i<52;i++){
          step()
          pose(1)
          travel+=checkTurn()
          const speed=Math.hypot(story.pet.x-before.x,story.pet.z-before.z)/STEP
          if(i>=29){
            slowest=Math.min(slowest,speed)
            largestChange=Math.max(largestChange,Math.abs(speed-previous))
            assert.ok(story.pet.z<before.z,'stalled or stepped back after turning')
          }
          previous=speed
          before.copy(story.pet)
        }
        t.diagnostic(JSON.stringify({maxShoulder,maxHead,travel,slowest,largestChange}))
        assert.ok(travel>75 && travel<150,'rejoining turn length in degrees '+travel)
        assert.ok(maxShoulder<8 && maxHead<16,'one-tick turn in degrees '+maxShoulder+' / '+maxHead)
        assert.ok(slowest>.4 && largestChange<.18,'speed discontinuity as he straightened')
      }
    }
  }finally{
    line.dispose()
    root.traverse(o=>{
      if(o instanceof Mesh){
        o.geometry.dispose()
        if(!Array.isArray(o.material) && o.material!==metal)o.material.dispose()
      }
    })
    metal.dispose()
    dog.dispose!()
    handler.dispose!()
  }
})
