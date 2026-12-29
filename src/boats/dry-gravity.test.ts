import test from 'node:test'
import assert from 'node:assert/strict'
import { STEP } from '../api'
import { BOATS } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import * as timber from './hulls'
import { landingEye } from './moorings'
import { Dinghy } from './physics'

test('the dry skiff stays on the bar as she rolls onto her side',()=>{
  const sim=createSim(),story=opening(),o=BOATS[2]
  const b=new Dinghy(o,2,timber,landingEye(),sim,timber.sternEye(o.length))
  let dry=0
  for(let t=-83;t<=840;t++){
    sim.moon=t>0 && t<=435?1:0
    if(t===455)story.haul=1
    sim.step(STEP)
    b.step(sim,STEP,story)
    if(b.flotation<.02){
      dry++
      assert.ok(b.grounded && b.clearance<.013 && !story.afloat)
      assert.equal(story.hauled,0)
    }
  }
  assert.ok(dry>85 && story.afloat && story.secured)
})
