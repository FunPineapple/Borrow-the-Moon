import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Group, Line3, Quaternion, Scene, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import { roadX, roadY } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import { emptyFollow } from '../village/follow'
import { emptyDash } from '../village/reunion'
import { createFollow } from './follow'
import { followFit } from './followFit'
import keeper from './index'

for(const quality of ['high','low'] as const)
test('the boots reach their marks without crossing shins through a turn on every tread ('+quality+')',()=>{
  const scene=new Scene(), sim=createSim(), story=opening(), z=-68.7
  const k={x:roadX(z),y:roadY(z),z,yaw:0,speed:0,stride:0,raise:.45,
    home:true,waiting:false,lantern:new Vector3()}
  const actor=keeper({scene,keeper:k,sim,story,quality,controls:{reduced:false}} as unknown as Context)
  const walk=createFollow(quality==='low'), follow=emptyFollow(), dash=emptyDash()
  Object.assign(dash,{active:true,stride:16,launch:1})
  scene.userData.entrance={apron:1,previousApron:1,climb:4,previousClimb:4,
    dash,previousDash:dash,follow,previousFollow:follow}
  const root=scene.getObjectByName('The keeper')!
  const ankles=root.getObjectsByProperty('name','Ankle').filter(o=>o instanceof Group)
  const shins=[new Line3(),new Line3()], p=new Vector3(), q=new Vector3()
  const rotation=new Quaternion(), goal=new Quaternion(), angle=new Euler()
  function limit(name:string,threshold:number,sign=1){
    let worst=-Infinity, where=''
    function add(value:number){
      if(!Number.isFinite(value))assert.fail(name+' at '+follow.stride)
      if(sign*value<=worst)return
      worst=sign*value
      where=[follow.direction,follow.stride,follow.turn].join('/')
    }
    return {add,issue:()=>worst<=sign*threshold ? '' : name+' '+sign*worst+' at '+where}
  }
  const error=limit('ankle error',1e-6), twist=limit('angle error',1e-6)
  const reach=limit('hip to boot',.788001), spread=limit('shin space',.161,-1)
  function sample(){
    actor.render!(STEP,1)
    const pose=walk.pose(follow,p)
    for(let i=0;i<2;i++){
      const ankle=ankles[i], leg=shins[i]
      ankle.getWorldPosition(leg.end)
      ankle.parent!.getWorldPosition(leg.start)
      reach.add(ankle.parent!.parent!.getWorldPosition(q).distanceTo(leg.end))
      error.add(leg.end.distanceTo(pose.shoes[i]))
      goal.setFromEuler(angle.set(pose.toes[i],pose.yaws[i],0,'YXZ'))
      twist.add(ankle.getWorldQuaternion(rotation).angleTo(goal))
    }
    // Compare a series of sections of one leg to the entire opposite
    // shin. Matching heights alone would miss the raised boot on a turn.
    for(let j=0;j<=10;j++){
      shins[0].at(j/10,p)
      spread.add(shins[1].closestPointToPoint(p,true,q).distanceTo(p))
    }
  }
  try{
    assert.equal(ankles.length,2)
    actor.update!(STEP)
    sample()
    follow.active=true
    for(const direction of [1,-1] as const){
      follow.direction=direction
      follow.moving=true
      follow.pivot=false
      follow.turn=0
      for(let i=0;i<=16*16;i++){
        follow.stride=direction>0 ? i/16 : 16-i/16
        follow.homeTurn=direction<0 && follow.stride<1
        sample()
      }
      follow.moving=false
      follow.pivot=true
      for(let n=1;n<=16;n++){
        follow.homeTurn=direction<0 && n===1
        follow.stride=n
        for(let i=0;i<=42;i++){
          follow.turn=i/42
          sample()
        }
      }
    }
    const issues=[error,twist,reach,spread].map(metric=>metric.issue()).filter(Boolean)
    assert.ok(!issues.length,issues.join(', '))
  }finally{actor.dispose!()}
})

// A leg can still end on the right stone while a reach correction jerks
// the upper body between frames. Check the proposed hip path before that
// fallback runs, across the stride and at the top of an inhalation.
for(const low of [false,true])
test('the keeper carries his weight through the last flight and across the square '+(low?'low':'high'),()=>{
  const walk=createFollow(low), frame=emptyFollow(), fit=followFit(), root=new Vector3()
  const foot=new Vector3()
  frame.active=frame.moving=true
  for(const direction of [1,-1] as const){
    frame.direction=direction
    let last=0, speed=0
    for(let i=0;i<=16*96;i++){
      const s=frame.stride=direction>0 ? i/96 : 16-i/96
      frame.homeTurn=direction<0 && s<1
      const pose=walk.pose(frame,root)
      for(const shift of [-1,1]){
        const body=fit(pose,1,shift)
        for(const [j,p] of pose.shoes.entries()){
          const x=body.sway+(j ? .107 : -.107)
          const c=Math.cos(pose.yaw),sn=Math.sin(pose.yaw)
          foot.set(x*c+body.braceZ*sn,body.height,body.braceZ*c-x*sn).add(root)
          assert.ok(foot.distanceTo(p)<.788,'leg at full extension on stride '+s)
        }
      }
      const y=root.y+fit(pose,0,0).height
      const next=y-last
      if(s>2 && s<8)assert.ok(direction*next>.001,'stalled on the stairs at '+s)
      if(i>1 && s>1 && s<15)
        assert.ok(Math.abs(next-speed)<.00012,'sudden weight change at '+s)
      speed=next
      last=y
    }
  }
})
