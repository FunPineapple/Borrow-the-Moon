import { MathUtils, Vector3 } from 'three'
import type { Context, Stop } from '../api'
import {towPath} from '../boats/moorings'
import {active, aperture, bellPoint, berth, courses, crank, direction, pressLamp, pullIn, releaseLamp, stationNumber, stations, train} from '../story/state'
import {callPip, friendAt} from './whistle'
import {onWheel} from './wheel'
import {waitingForPip} from '../story/cord'
import {approachingRing, bellGrip} from '../keeper/ring'
import {getShelter} from '../journey/safety'
import {roadX} from '../layout'

const {clamp}=MathUtils
const catchAt=.94, shortOfCatch=catchAt-.00001
type Approach={x:number, y:number, until:number, touch:boolean}
type Grab={
  id:number, kind:Stop, index:number, x:number, y:number, travel:number,
  ux:number, uy:number, tension:number, moved:boolean, depth:number, onDog:boolean,
  // An early pull becomes a normal live grab once the hand closes.
  // A null entry marks an engaged approach that can still yield to shelter.
  approach?:Approach|null,
  bearing?:{aim:number,tilt:number},
  paid?:number,
  idleX?:number, idleY?:number,
}
type Offer=Grab & {approach:Approach}

/** Story controls operate directly on the projected rope or metalwork. They
 * intercept only a deliberate grab. The moon always remains reachable. */
export function stationInput(ctx:Context, signal:AbortSignal, help:()=>boolean,
  adopt?:(id:number,x:number,y:number)=>void, takeOrbit?:(id:number)=>boolean, stationTried?:()=>void) {
  const s=ctx.story!, {canvas,camera}=ctx
  const pos=new Vector3(), ray=new Vector3(), end=new Vector3()
  const tow=towPath(ctx.scene)
  const ropeTop=bellPoint.clone().add(new Vector3(.6,.43,.45))
  const ropeEnd=bellPoint.clone().add(new Vector3(.6,-.87,.45))
  let grab:Grab|undefined
  let offer:Offer|undefined
  let key:{kind:Stop,index:number}|undefined
  const capture={capture:true,signal}
  function cancel(completed=false){
    offer=undefined
    // A pull can cross the threshold just before the next story tick.
    // Cancel only a hand or key still on the rope, never a released stroke.
    if(!completed&&!s.bell&&(grab?.kind==='bell'||key?.kind==='bell'))s.pull=0
    if(grab){
      if(grab.kind==='beacon')releaseLamp(s,false)
      const id=grab.id
      grab=undefined
      if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id)
      if(canvas.dataset.dragging==='story')delete canvas.dataset.dragging
      canvas.style.cursor='grab'
    }
    key=undefined
  }
  function project(world:Vector3, out=pos,w?:number,h?:number){
    out.copy(world).applyMatrix4(camera.matrixWorldInverse)
    if(out.z>=-camera.near)return out.set(-1e6,-1e6,2)
    return screen(out,w,h)
  }
  function screen(out:Vector3,w=canvas.clientWidth,h=canvas.clientHeight){
    out.applyMatrix4(camera.projectionMatrix)
    out.x=(out.x+1)*.5*w
    out.y=(1-out.y)*.5*h
    return out
  }
  function visible(p:Vector3,w=canvas.clientWidth,h=canvas.clientHeight) {
    return p.z<1&&p.x>=0&&p.x<=w&&p.y>=0&&p.y<=h
  }
  function radius(world:Vector3, size:number,h=canvas.clientHeight){
    return -.5*h*size*camera.projectionMatrix.elements[5]/
      ray.copy(world).applyMatrix4(camera.matrixWorldInverse).z
  }
  function distance(x:number,y:number,a:Vector3,b:Vector3,w?:number,h?:number){
    // A long grazing shaft can cross the near plane while orbiting.
    // Clip it before division so its pick region follows the visible ray.
    const p=pos.copy(a).applyMatrix4(camera.matrixWorldInverse)
    const q=end.copy(b).applyMatrix4(camera.matrixWorldInverse)
    const plane=-camera.near
    if(p.z>=plane && q.z>=plane)return Infinity
    if(p.z>=plane)p.lerp(q,(plane-p.z)/(q.z-p.z))
    if(q.z>=plane)q.lerp(p,(plane-q.z)/(p.z-q.z))
    screen(p,w,h)
    screen(q,w,h)
    const u=q.x-p.x,v=q.y-p.y
    const t=clamp(((x-p.x)*u+(y-p.y)*v)/Math.max(1,u*u+v*v),0,1)
    return Math.hypot(p.x-x+t*u,p.y-y+t*v)
  }
  function hit(e:PointerEvent):Stop|null {
    if(!s.stop)return null
    const x=e.clientX, y=e.clientY, extra=e.pointerType==='mouse'?17:29
    // All spans of the moving tow share one viewport per event. Keep
    // CSS dimensions separate from the possibly transformed wheel bounds.
    const w=canvas.clientWidth,h=canvas.clientHeight
    function near(p:Vector3,m:number,base=extra){
      const xy=project(p,pos,w,h)
      return xy.z<1 && Math.hypot(x-xy.x,y-xy.y)<=Math.max(base,radius(p,m,h)+7)
    }
    if(near(ctx.moonPosition,ctx.moonRadius,extra+6))return null
    const bounds=canvas.getBoundingClientRect()
    if(onWheel(ctx,x,y,e.pointerType!=='mouse',bounds))return null
    if(s.stop==='skiff'&&!s.secured){
      if(near(s.skiff,.82)||friendAt(ctx,x,y,e.pointerType!=='mouse',bounds)==='dog'||distance(x,y,s.skiff,berth,w,h)<extra)return 'skiff'
      // The boat updates these samples in place. Follow the bowed line
      // all the way to the stern while keeping the wider straight pull.
      for(let i=1;i<tow.length;i++)if(distance(x,y,tow[i-1],tow[i],w,h)<extra)return 'skiff'
      const dx=radius(s.skiff,2.17,h),dy=radius(s.skiff,.63,h)+extra
      const p=project(s.skiff,pos,w,h)
      return p.z<1 && Math.abs(p.x-x)<dx && Math.abs(p.y-y)<dy?'skiff':null
    }
    if(active(s)){
      const i=stationNumber(s)
      if(i===1){
        if(near(stations[1],.72,extra+13)||near(stations[2],2.2,extra+12))return s.stop
        if(aperture(s)<.1)return null
      }
      function onRay(seat:number){
        direction(s,i,ray,seat)
        // Clip each bearing separately at the water, allowing a crest.
        let reach=i===0?45:courses[i].span
        if(i===0 && ray.y<-.01){
          const height=ctx.sim.sample(-9,-43).surface
          reach=Math.min(reach,(stations[i].y-height+.24)/-ray.y)
        }
        ray.multiplyScalar(reach).add(stations[i])
        return distance(x,y,stations[i],ray,w,h)<extra+8
      }
      // Keep the hand's bearing available while the visible shaft pulls
      // away. Do not expand the new reach over a whistle target.
      if(onRay(0)||near(stations[i],.63,extra+13))return s.stop
      const seat=i===0?pullIn(s):0
      if(seat>0&&onRay(seat)&&!friendAt(ctx,x,y,e.pointerType!=='mouse',bounds))return s.stop
    }
    if(s.stop==='bell'&&!s.bell){
      // Use the bell and the hanging cord separately. On small screens
      // a rectangle around the entire frame also covers both travelers.
      if(near(bellPoint,.53)||distance(x,y,ropeTop,ropeEnd,w,h)<extra)return 'bell'
      // A partly raised stock carries the eye below the resting cord.
      const rope=bellGrip.get(s)?.rope
      if(rope&&near(rope.localToWorld(end.set(0,-1.25,0)),.134))return 'bell'
    }
    return null
  }

  function available(kind:Stop){
    const k=ctx.keeper
    if(key||getShelter(k)!==null)return false
    if(kind==='signal'){
      if(s.lit[0]||!s.rescued)return false
      if(s.stop)return s.stop==='signal'
      const gap=k.z-stations[0].z
      return gap>0&&gap<=.33&&k.speed>0&&Math.cos(k.yaw)>.4&&Math.abs(k.x-roadX(k.z))<.23
    }
    return !s.bell && ctx.sim.time-s.callAt>=.81 &&
      (s.stop==='bell'||(!s.stop && approachingRing(k,s)))
  }
  // On the last step only the lamp housing is available. Reserve a
  // stroke toward the receiver, leaving a pan in other directions free.
  function offerLamp(e:PointerEvent):Offer|undefined{
    if(!takeOrbit||s.stop||!available('signal'))return
    const x=e.clientX,y=e.clientY,touch=e.pointerType!=='mouse'
    const source=project(stations[0]),r=radius(stations[0],.32)
    if(!visible(source)||r<3||Math.hypot(source.x-x,source.y-y)>r+(touch?7:3)||friendAt(ctx,x,y,touch))return
    const target=project(stations[1],end)
    const dx=target.x-source.x,dy=target.y-source.y,span=Math.hypot(dx,dy)
    if(!visible(target)||span<2*r)return
    return {id:e.pointerId,kind:'signal',index:0,x,y,travel:0,ux:dx/span,uy:dy/span,
      depth:target.z,tension:0,onDog:false,moved:true,approach:{x,y,touch,until:ctx.sim.time+1}}
  }
  // Only the lower binding and actual brass eye are available on approach.
  // Leave ownership with the normal gesture until a downward stroke wins.
  function offerRing(e:PointerEvent):Offer|undefined{
    if(!takeOrbit||s.stop||!s.lit[1]||!available('bell'))return
    const grip=bellGrip.get(s)
    if(!grip)return
    const eye=grip.rope.localToWorld(new Vector3(0,-1.25,0))
    const binding=grip.rope.localToWorld(new Vector3(0,-1.028,0))
    const p=project(eye)
    if(!visible(p))return
    const r=radius(eye,.134), mouse=e.pointerType==='mouse'
    const x=e.clientX,y=e.clientY
    if(r<3||distance(x,y,eye,binding)>Math.min(mouse?17:25,r+(mouse?3:8)))return
    const k=ctx.keeper
    const jacket=new Vector3(k.x,k.y+1.25,k.z)
    if(distance(x,y,jacket,new Vector3(k.x,k.y+1.55,k.z))<radius(jacket,.22))return
    return {id:e.pointerId,kind:'bell',index:1,x,y,travel:clamp(radius(bellPoint,1.16),44,119),
      ux:0,uy:0,tension:0,depth:0,onDog:false,moved:true,
      approach:{x,y,touch:!mouse,until:ctx.sim.time+1}}
  }
  function claim(e:PointerEvent){
    if(!offer||offer.id!==e.pointerId)return
    const dx=e.clientX-offer.x,dy=e.clientY-offer.y
    const length=Math.hypot(dx,dy),moved=length>6
    if(!moved&&e.type==='pointermove')return
    const pending=offer
    offer=undefined
    const intended=pending.kind==='bell'?dy>1.5*Math.abs(dx):dx*pending.ux+dy*pending.uy>.72*length
    if(!moved||(e.type!=='pointermove'&&e.type!=='pointerup')||!intended||
      !available(pending.kind)||ctx.sim.time>pending.approach.until)return
    if(pending.kind==='signal'){
      // The follow camera can continue moving before a drag begins.
      if(!visible(project(stations[0]))||!visible(project(stations[1])))return
      pending.depth=pos.z
    }
    if(!takeOrbit?.(e.pointerId))return
    grab=pending
    canvas.dataset.dragging='story'
  }
  function steer(hand:Grab,x:number,y:number,touch:boolean){
    const start=hand.bearing??={aim:s.aim[0],tilt:s.tilt[0]}
    const dx=x-hand.x,dy=y-hand.y
    const w=canvas.clientWidth,h=canvas.clientHeight
    const target=project(stations[1],pos,w,h)
    const glass=radius(stations[1],.43,h)
    const r=Math.max(touch?23:12,glass)
    if((dx||dy)&&Math.hypot(target.x-x,target.y-y)<r){
      train(s,0,stations[1])
      return
    }
    // A hand on the drum is well below the tip of its beam. Keep the
    // initial angular offset for fine adjustments, then ease into direct
    // aim before reaching the lens. Use displacement, never event count.
    const reach=clamp(Math.hypot(target.x-hand.x,target.y-hand.y)-r,48,240)
    const direct=MathUtils.smoothstep(Math.hypot(dx,dy),6,reach)
    if(direct>0){
      let depth=hand.depth
      // For an outward stroke through the relay, resolve the depth
      // at the glass. Scale along the same projected shaft so steering
      // to either side still visibly clears the lens.
      const source=project(stations[0],end,w,h)
      const u=target.x-source.x,v=target.y-source.y
      const a=x-source.x,b=y-source.y,d=u*u+v*v,along=u*a+v*b
      if(d>=48*48&&along>d&&visible(source,w,h)&&visible(target,w,h)){
        const span=Math.sqrt(d),scale=d/along
        const miss=Math.abs(u*b-v*a)*scale/span
        const width=Math.min(span*.060,Math.max(10,glass))
        // Keep the player in charge of short trims on the far shaft.
        const grip=MathUtils.smoothstep((dx*u+dy*v)/d,.22,.52)
        const weight=grip*(1-MathUtils.smoothstep(miss,width*.75,width*2.55))
        const shorten=weight*(1-scale)
        x-=a*shorten
        y-=b*shorten
        depth=MathUtils.lerp(depth,target.z,weight*MathUtils.smoothstep(1-scale,0,.12))
      }
      ray.set(x*2/w-1,1-y*2/h,depth).unproject(camera)
      train(s,0,ray)
    }
    if(direct<1){
      const pixel=2/(h*camera.projectionMatrix.elements[5])
      const {left,right,down,up}=courses[0]
      s.aim[0]=clamp(MathUtils.lerp(start.aim+dx*pixel/(right-left),s.aim[0],direct),0,1)
      s.tilt[0]=clamp(MathUtils.lerp(start.tilt-dy*pixel/(up-down),s.tilt[0],direct),0,1)
    }
  }
  function engage(){
    if(!grab?.approach)return
    const {x,y,touch,until}=grab.approach
    if(!available(grab.kind)||ctx.sim.time>until){cancel();return}
    if(grab.kind!==s.stop)return
    if(s.stop==='signal'&&ctx.keeper.speed<.12)steer(grab,x,y,touch)
    else if(s.stop==='bell'&&bellGrip.get(s)?.closed)s.pull=clamp((y-grab.y)/grab.travel,0,1)
    else return
    grab.approach=null
  }

  function down(e:PointerEvent){
    offer=undefined
    if(grab){
      if(adopt && grab.id!==e.pointerId && e.button===0 && (!grab.moved||grab.approach||grab.idleX!==undefined)){
        if(grab.kind==='beacon')releaseLamp(s,false)
        adopt(grab.id, grab.approach?.x??grab.idleX??grab.x, grab.approach?.y??grab.idleY??grab.y)
        grab=undefined
        delete canvas.dataset.dragging
        return
      }
      e.stopImmediatePropagation()
      return
    }
    if(e.button!==0||canvas.dataset.dragging||help())return
    const kind=hit(e)
    if(!kind){
      offer=offerRing(e)??offerLamp(e)
      return
    }
    e.preventDefault()
    e.stopImmediatePropagation()
    canvas.dataset.input=e.pointerType
    canvas.focus({preventScroll:true})
    canvas.setPointerCapture(e.pointerId)
    const a=project(s.skiff), b=project(berth,end)
    const dx=b.x-a.x,dy=b.y-a.y
    const span=Math.max(1,Math.hypot(dx,dy)),index=stationNumber(s)
    // On a phone, the paw hit area can reach the center of the hull.
    // Keep a small patch of the gunwale available for incremental pulls.
    const onHull=Math.hypot(a.x-e.clientX,a.y-e.clientY)<clamp(radius(s.skiff,.3),5,13)
    const onDog=kind==='skiff'&&!onHull&&friendAt(ctx,e.clientX,e.clientY,e.pointerType!=='mouse')==='dog'
    const horizon=project(stations[index+1]).z
    grab={id:e.pointerId,kind,index,x:e.clientX,y:e.clientY,depth:horizon,onDog,
      ux:dx/span,uy:dy/span,tension:kind==='bell'?s.pull:s.haul,moved:false,
      travel:kind==='bell'?clamp(radius(bellPoint,1.16),44,119):clamp(span*.72,57,347)}
    // A successful grip takes over from held Space at the current
    // setting. Its shutter stroke is already committed by the key.
    if(key?.kind===kind)key=undefined
    else if(kind==='beacon')pressLamp(s,true)
    canvas.dataset.dragging='story'
    canvas.style.cursor='grabbing'
  }

  function move(e:PointerEvent){
    if(offer)claim(e)
    if(!grab){
      if(e.pointerType==='mouse'&&!canvas.dataset.dragging&&hit(e)){
        canvas.style.cursor='pointer'
        e.stopImmediatePropagation()
      }
      return
    }
    e.preventDefault()
    e.stopImmediatePropagation()
    if(e.pointerId!==grab.id)return
    if(grab.approach){
      grab.approach.x=e.clientX
      grab.approach.y=e.clientY
      engage()
      return
    }
    if(grab.kind!==s.stop)return
    const {kind,index,travel,ux,uy,tension}=grab
    const dx=e.clientX-grab.x,dy=e.clientY-grab.y
    // A slip can rule out a tap without turning a drum or loading the
    // line. Keep that contact available for a pinch at its latest point.
    const moved=grab.moved||Math.hypot(dx,dy)>=(grab.onDog?6:3)
    const idle=!grab.moved||grab.idleX!==undefined
    if(!moved||kind==='beacon'||kind==='skiff'&&!s.afloat){
      if(idle){
        grab.idleX=e.clientX
        grab.idleY=e.clientY
      }
      // A working hand keeps the line through a grounding. Discard dry
      // travel even when that grip can no longer yield to a pinch.
      if(moved&&kind==='skiff'){
        grab.x=e.clientX
        grab.y=e.clientY
        grab.tension=s.haul
        grab.paid=undefined
      }
      grab.moved=moved
      return
    }
    grab.moved=true
    if(kind==='skiff'&&!s.secured&&s.afloat){
      const along=dx*ux+dy*uy,slack=6+1e-8
      if(tension>=catchAt){
        // Take up six pixels of slack before easing a full order off the
        // cleat. Return to the point of contact to commit it again.
        if(along < -slack)grab.paid??=s.hauled
        else if(along>=-1e-8)grab.paid=undefined
        if(grab.paid!==undefined){
          // The skiff may coast to the cleat while the hand stays still.
          const back=MathUtils.smoothstep(-along,6,travel)
          s.haul=Math.min(shortOfCatch,MathUtils.lerp(catchAt,grab.paid,back))
        }else s.haul=along>slack?1:tension
      }else if(along!==0||s.haul!==tension){
        // An unchanged hand after refloating must not claim the hull’s coast.
        const paid=Math.min(shortOfCatch,s.hauled)
        s.haul=clamp(Math.max(paid,tension+along/travel*(1-tension)),0,1)
        if(s.haul>catchAt)s.haul=1
      }
      // A slip within the slack may still become a pinch. Once this
      // hand changes the order, returning to its start keeps the line.
      if(idle&&s.haul===tension&&Math.hypot(dx,dy)<=slack){
        grab.idleX=e.clientX
        grab.idleY=e.clientY
        return
      }
    }
    grab.idleX=grab.idleY=undefined
    if(index===0&&active(s)&&index===stationNumber(s))steer(grab,e.clientX,e.clientY,e.pointerType!=='mouse')
    if(kind==='bell'&&!s.bell){
      // Catch a returning line under its current load. Leave a little
      // slack on a second grip so a tremor cannot finish the stroke.
      const pull=tension?Math.sign(dy)*Math.max(0,Math.abs(dy)-6):dy
      s.pull=clamp(tension+pull/travel,0,1)
    }
  }
  function release(e:PointerEvent){
    if(offer)claim(e)
    if(!grab||e.pointerId!==grab.id)return
    e.stopImmediatePropagation()
    if(e.type==='pointerup'){
      if(grab.kind==='beacon')releaseLamp(s,true)
      move(e)
      // A complete tap can land between two ticks. Keep the cue in step
      // with the hand without issuing the action a second time.
      if(grab&&!grab.approach&&grab.kind===s.stop)stationTried?.()
      if(grab&&!grab.moved&&grab.kind===s.stop){
        // A tap on a loose end takes up a handspan, never the whole line.
        if(grab.onDog)callPip(ctx)
        else if(grab.kind==='skiff'&&s.afloat&&!s.secured&&s.haul<catchAt)s.haul=clamp(s.haul+.245,0,1)
        if(active(s)&&grab.kind!=='beacon')crank(s,grab.kind,grab.index,.21)
        if(grab.kind==='bell'&&!grab.tension)s.pull=.39
      }
    }
    cancel(e.type==='pointerup')
  }
  canvas.addEventListener('pointerdown',down,capture)
  canvas.addEventListener('pointermove',move,capture)
  for(const type of ['pointerup','pointercancel','lostpointercapture'] as const)
    canvas.addEventListener(type,release,capture)
  canvas.addEventListener('wheel',e=>{
    if(grab){e.preventDefault();e.stopImmediatePropagation()}
  },{...capture,passive:false})
  window.addEventListener('keydown',e=>{
    if(canvas.inert||e.defaultPrevented||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||(!s.stop&&!waitingForPip(s))||help())return
    if((e.target as Element)?.closest?.('button,input,textarea,select,a'))return
    if(e.code==='Space' && waitingForPip(s)){
      e.preventDefault()
      canvas.dataset.input='keyboard'
      if(!e.repeat && !grab)callPip(ctx)
      return
    }
    if(!s.stop)return
    if(e.code==='Space'){
      canvas.dataset.input='keyboard'
      e.preventDefault()
      if(!e.repeat&&!grab){
        key={kind:s.stop,index:stationNumber(s)}
        if(s.stop==='beacon')pressLamp(s)
      }
    }
  },{signal})
  window.addEventListener('keyup',e=>{if(e.code==='Space')key=undefined},{signal})
  return {
    cancel,
    get space(){return key?.kind},
    update(dt:number){
      if(offer&&(!available(offer.kind)||ctx.sim.time>offer.approach.until))offer=undefined
      if(grab?.approach)engage()
      // A finished stop can retire before the player lifts a finger.
      // Give Follow and the next action back, leaving early grabs to engage.
      else if(grab&&grab.kind!==s.stop)cancel(true)
      else if(grab?.kind==='signal'&&grab.approach===null&&getShelter(ctx.keeper)!==null)cancel()
      if(key)crank(s,key.kind,key.index,dt)
      if(!grab&&!key&&s.pull>0&&!s.bell)s.pull=Math.max(0,s.pull-3*dt)
    },
  }
}
