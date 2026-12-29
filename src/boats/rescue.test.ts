import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Scene, Vector3 } from 'three'
import { bed, roadX } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import boats from './index'
import type { Dinghy } from './physics'

function rescue() {
  const scene = new Scene(), story = opening(), sim = createSim()
  const system = boats({ scene, story, sim })
  const boat: Dinghy = scene.userData.boats[2]
  const point = new Vector3()
  function run(ticks: number, moon: number, haul: number) {
    sim.moon = moon
    story.haul = haul
    for (let i = 0; i < ticks; i++) {
      sim.step(1/60)
      const before = story.hauled
      const movable = story.afloat
      system.update!(1/60)
      if (!movable) {
        assert.equal(story.hauled, before)
        assert.equal(story.towSpeed,0)
      }
      assert.ok(story.towTension>=0 && story.towTension<=1)
      if (!story.secured) assert.ok(Math.abs(story.towSpeed-60*(story.hauled-before))<1e-8)
      assert.ok(Math.abs(boat.position.x - boat.previous.x) < .06, 'horizontal skip')
      for (const c of boat.contacts) {
        point.copy(c).applyQuaternion(boat.rotation).add(boat.position)
        assert.ok(point.y - bed(point.x,point.z) > -.002, 'skiff below bed')
      }
      point.copy(story.skiff).sub(boat.position)
      assert.ok(Math.abs(point.length() - .31) < .001, 'pick center tracks the deck')
    }
    system.render!(0,1)
  }
  return { sim, story, system, run, boat }
}

test('The skiff can be refloated, stranded mid-pull, then secured with a dry landing', () => {
  const { sim, story, system, run, boat } = rescue()
  run(600, 1, 0)
  run(120, 1, .45)
  assert.equal(story.hauled, 0)
  assert.ok(boat.grounded && !story.afloat)
  assert.equal(story.towTension,0)
  run(300, .6, .45)
  assert.ok(story.afloat && Math.abs(story.hauled-.45) < .001)
  assert.equal(sim.sample(roadX(-26), -26).depth,0)
  run(260, 1, .45)
  const held = story.hauled
  run(120, 1, 1)
  assert.ok(boat.grounded && !story.secured)
  assert.equal(story.hauled,held)
  run(330, .6, .96)
  assert.ok(story.afloat && story.secured)
  assert.equal(story.hauled, 1)
  assert.equal(sim.sample(roadX(-26), -26).depth,0)
  run(300, 1, 0)
  assert.ok(story.secured && boat.grounded)
  assert.equal(boat.position.x, 5.35)
  assert.equal(boat.position.z, -26)
  const eye = boat.eye.clone().applyQuaternion(boat.rotation).add(boat.position)
  const pet = new Vector3(0,.51,-1.28).applyQuaternion(boat.rotation).add(boat.position)
  assert.ok(boat.anchor.z < -26.8 && eye.z < pet.z-.23, 'line clears the jump')
  run(600, 0, 0)
  assert.ok(story.secured && story.afloat)
  sim.reset()
  Object.assign(story, opening(story))
  system.reset!()
  assert.ok(!story.secured && story.hauled === 0 && story.afloat)
  assert.equal(boat.position.x, 0)
  assert.equal(boat.position.z, -27)
  system.dispose!()
})

test('Paying out reverses a partial pull, and pulling past the catch locks even at spring tide', () => {
  const { story, system, run } = rescue()
  run(180,0,.7)
  assert.ok(Math.abs(story.hauled-.7)<.001)
  run(210,0,.2)
  assert.ok(Math.abs(story.hauled-.2)<.001)
  run(165,0,1)
  assert.ok(story.secured)
  run(165,0,0)
  assert.equal(story.hauled,1)
  system.dispose!()
})

test('the skiff checks its speed before the cleat and catches at the last notch', () => {
  const { story, sim, boat, system, run } = rescue()
  try {
    let speed=0, peak=0, tick=0
    while(!story.secured && tick++<186) {
      run(1,0,1)
      if(tick===1) assert.ok(story.towTension>0 && story.hauled>0,'slack uptake delayed')
      if(tick===11) assert.ok(boat.position.x<.025,'travel before grip')
      if(tick===16) assert.ok(boat.position.x>.02,'no response to pull')
      if(tick===30) assert.ok(story.towSpeed>.2,'no drive after grip')
      const next=Math.hypot(boat.position.x-boat.previous.x,boat.position.z-boat.previous.z)*60
      assert.ok(Math.abs(next-speed)<.28, 'haul speed jumped at the cleat')
      speed=next
      peak=Math.max(peak,speed)
    }
    assert.ok(story.secured && tick>=156 && peak>2.24 && peak<2.5 && speed<.28)
    assert.ok(story.towTension===0 && story.towSpeed===0)
    sim.reset()
    Object.assign(story,opening(story))
    system.reset!()
    run(240,0,.93999)
    assert.ok(!story.secured && Math.abs(story.hauled-.93999)<1e-6)
    const last = boat.position.x
    run(4,0,.94)
    assert.ok(story.secured && story.hauled===1)
    assert.ok(boat.position.x-last<.0001)
  } finally {
    system.dispose!()
  }
})

test('short draws retain line effort across a regrip and replay exactly after reset',()=>{
  const {story,sim,run,system}=rescue()
  try {
    function draw(){
      run(6,0,.245)
      const hand=story.hauled, strain=story.towTension, speed=story.towSpeed
      run(3,0,hand)
      assert.ok(story.towSpeed===0 && story.towTension>0 && story.towTension<strain)
      run(6,0,.245)
      assert.ok(story.towSpeed>speed)
      return [hand,strain,speed,story.hauled,story.towTension,story.towSpeed]
    }
    const first=draw()
    sim.reset()
    story.haul=0
    system.reset!()
    assert.ok(!story.towSpeed && !story.towTension)
    assert.deepEqual(draw(),first)
    run(125,0,.245)
    assert.ok(story.hauled===.245 && !story.towSpeed && !story.towTension)
    run(10,0,0)
    assert.ok(story.towSpeed<0 && story.hauled<.245)
  } finally {
    system.dispose!()
  }
})

test('retracting the hand checks the skiff gradually, even on the final approach',()=>{
  const {story,sim,run,system}=rescue()
  try {
    for(const ticks of [24,72,0]){
      sim.reset()
      Object.assign(story,opening(story))
      system.reset!()
      if(ticks)run(ticks,0,1)
      else for(let i=0;i<186 && story.hauled<.9;i++)run(1,0,1)
      const held=story.hauled
      let rate=story.towSpeed, furthest=held, payout=false
      for(let i=0;i<100;i++) {
        run(1,0,held)
        assert.ok(!story.secured && Math.abs(story.towSpeed-rate)<.05,'hard stop')
        rate=story.towSpeed
        furthest=Math.max(furthest,story.hauled)
        payout ||= rate<0
      }
      assert.ok(furthest>held && furthest-held<.055 && payout)
      assert.equal(story.hauled,held)
    }
  } finally {
    system.dispose!()
  }
})

test('a slow drag to the cleat settles to the speed of the hand',()=>{
  const {story,run,system}=rescue()
  try {
    for(let i=1;i<=270;i++){
      run(1,0,i/270)
      if(i>90 && i<238){
        assert.ok(Math.abs(story.towSpeed-60/270)<.012,'surge during steady drag')
        assert.ok(story.hauled<=story.haul && story.haul-story.hauled<.04)
      }
    }
    run(30,0,1)
    assert.ok(story.secured)
  } finally {
    system.dispose!()
  }
})

test('the last eye can still engage as the water falls away',()=>{
  const {story,run,boat,system}=rescue()
  try {
    run(240,.6,.93999)
    assert.ok(story.afloat && !story.secured)
    for(let i=0;i<280 && boat.clearance>.055;i++)run(1,1,.93999)
    assert.ok(story.afloat && boat.clearance<.06)
    run(1,1,.94)
    assert.ok(story.secured && story.towSpeed===0 && story.towTension===0)
  } finally {
    system.dispose!()
  }
})
