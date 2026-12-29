import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene, Vector3 } from 'three'
import { STEP, type Context, type Keeper } from '../api'
import { beginScratch, callPip } from '../interaction/whistle'
import journey from '../journey'
import { getShelter } from '../journey/safety'
import createKeeper from '../keeper'
import { createSim } from '../sim'
import { opening } from '../story/state'
import { berth, follow, landing } from './follow'
import terrier from './index'

test('the hind paws finish the skiff jump after the forepaws take his weight',()=>{
  const sim=createSim(),story=opening(),scene=new Scene()
  const keeper:Keeper={x:0,y:0,z:0,yaw:0,speed:0,stride:0,raise:0,waiting:false,home:false,lantern:new Vector3()}
  const ctx={scene,sim,keeper,story,quality:'low',controls:{reduced:false}} as unknown as Context
  const route=journey(ctx),dog=terrier(ctx)
  const root=scene.getObjectByName('The terrier')!
  const paws=[0,1,2,3].map(i=>scene.getObjectByName('Paw '+i)!)
  sim.moon=sim.gateTarget=1
  story.skiff.set(7,.17,-26)
  story.haul=story.hauled=1
  story.secured=true
  function step(){sim.step(STEP);route.update!(STEP);dog.update!(STEP)}
  for(let i=0;i<2400&&!story.rescued;i++)step()
  assert.ok(story.rescued)
  for(let i=0;i<=7;i++){
    dog.render!(STEP,1)
    for(const [j,paw] of paws.entries()){
      const h=root.worldToLocal(paw.localToWorld(new Vector3(0,-.034,-.017))).y
      if(j<2||i===7)assert.ok(Math.abs(h)<.001,'plant '+j+' at '+i)
      else if(i<=2)assert.ok(h>.02,'hind paw down early at '+i)
    }
    step()
  }
  dog.dispose!()
})

test('Pip lets the keeper open a gap without doubling back, unless the tide sends them to shelter',()=>{
  for(const flood of [false,true]){
    const sim=createSim(),story=opening(),scene=new Scene()
    const keeper:Keeper={x:0,y:0,z:0,yaw:0,speed:0,stride:0,raise:0,waiting:false,home:false,lantern:new Vector3()}
    const ctx={scene,sim,keeper,story} as unknown as Context
    const route=journey(ctx),dog=follow(ctx,story)
    sim.gateTarget=1
    sim.moon=.60
    story.skiff.set(7,.17,berth)
    story.haul=story.hauled=1
    story.secured=true
    function step(){sim.step(STEP);route.update!(STEP);dog.update(STEP)}
    for(let i=0;i<2400&&!story.rescued;i++)step()
    assert.ok(story.rescued)
    for(let i=1;i<=240;i++){
      step()
      const {a,b}=dog.frames
      if(keeper.z===berth)assert.ok(Math.hypot(b.p.x-landing,b.p.z-berth)<.001,'left before keeper')
      if(keeper.z<berth-.50 && keeper.z>berth-.76)
        assert.ok(keeper.x-b.p.x>.48,'room for the trailing boot')
      assert.ok(b.p.z<=a.p.z+.0001 && Math.abs(b.yaw-a.yaw)<.14,'backstep or spin at '+i)
      if(flood && i===145){
        // A held press here whistles. It cannot delay the escape.
        assert.equal(beginScratch(ctx),null)
        assert.equal(story.callAt,sim.time)
        sim.moon=0
        step()
        assert.equal(getShelter(keeper),berth)
        assert.ok(dog.frames.b.p.x>dog.frames.a.p.x+.003,'missed first step to shelter')
        break
      }
    }
    if(!flood)assert.ok(story.pet.z<berth-1 && story.pet.z>keeper.z,'missed the walk')
  }
})

test('Pip answers a tap on the landing under the hand, then follows the lifted palm',()=>{
  const sim=createSim(),story=opening(),scene=new Scene()
  const keeper:Keeper={x:0,y:1.72,z:0,yaw:0,speed:0,stride:0,raise:0,
    waiting:false,home:false,lantern:new Vector3()}
  const ctx={scene,sim,story,keeper,quality:'low',controls:{reduced:false}} as unknown as Context
  const route=journey(ctx),owner=createKeeper(ctx),dog=terrier(ctx)
  const head=scene.getObjectByName('Lookout')!,jaw=scene.getObjectByName('Jaw')!
  const ear=scene.getObjectByName('Starboard ear')!,eyes=scene.getObjectByName('Eyes')!
  const tip=scene.getObjectByName('Plume tip')!
  const paws=[0,1,2,3].map(i=>scene.getObjectByName('Paw '+i)!)
  function step(){
    sim.step(STEP)
    route.update!(STEP)
    owner.update!(STEP)
    dog.update!(STEP)
  }
  sim.moon=sim.gateTarget=1
  story.skiff.set(7,.17,-26)
  story.haul=story.hauled=1
  story.secured=true
  for(let i=0;i<2400&&!story.rescued;i++)step()
  assert.ok(story.rescued)
  const landed=sim.time
  function pose(at:number,reduced=false){
    story.callAt=at
    ctx.controls.reduced=reduced
    dog.render!(STEP,1)
    scene.updateMatrixWorld(true)
    return {eye:eyes.scale.y,mouth:jaw.rotation.x,ear:ear.rotation.z,
      turn:head.quaternion.clone(),tail:tip.localToWorld(new Vector3(0,.0425,-.013)),
      paws:paws.map(p=>p.matrixWorld.clone())}
  }
  let contact=0,follow=0,wag=0
  const tap=85
  for(let i=1;i<=tap+103;i++){
    step()
    const age=i-tap
    if(!age)assert.ok(callPip(ctx))
    owner.render!(STEP,1)
    const at=story.callAt
    const plain=pose(-100),reply=pose(at)
    if(i===55){
      // The near ear still bears the little finger in mid-stroke.
      const early=pose(landed+43*STEP)
      assert.ok(early.ear===plain.ear&&early.eye<.05)
      pose(at)
    }
    if(age<0)continue
    for(const [j,paw] of reply.paws.entries())assert.ok(paw.equals(plain.paws[j]),'paw shifted '+j)
    if(scene.userData.keeperStroke>0){
      contact++
      assert.ok(reply.turn.equals(plain.turn),'moved the crown under the hand')
    }
    if(age===10){
      assert.ok(reply.ear<plain.ear-.3 && reply.eye<.05,'fold and blink')
      const quiet=pose(at,true),base=pose(-100,true)
      assert.ok(base.ear-quiet.ear>.09 && base.ear-quiet.ear<.23)
      // Whistles from earlier in the greeting can elicit either yap
      // while the keeper's hand is still on Pip's head.
      assert.equal(scene.userData.keeperStroke,1)
      for(const delay of [34,52]){
        const earlier=pose(landed+(i-delay)*STEP)
        assert.ok(earlier.turn.equals(plain.turn)&&earlier.mouth<-.39)
      }
      pose(at)
    }
    if(age===34||age===52)assert.ok(reply.mouth<-.39,'missed yap '+age)
    if(age===62)follow=reply.turn.angleTo(plain.turn)
    wag=Math.max(wag,plain.tail.distanceTo(reply.tail))
    if(!age||age>=96){
      assert.ok(reply.turn.equals(plain.turn)&&reply.ear===plain.ear&&reply.eye===plain.eye)
      assert.ok(Math.abs(reply.mouth-plain.mouth)<1e-9)
      assert.ok(reply.tail.distanceTo(plain.tail)<1e-8)
    }
  }
  assert.ok(contact>=18 && follow>.06 && wag>.02,[contact,follow,wag].join(','))
  assert.equal(story.pipLine,-1)
  assert.equal(story.scratch,0)
  assert.ok(story.welcomeAt<0)
  dog.dispose!()
  owner.dispose!()
})
