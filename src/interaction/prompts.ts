import {Vector3} from 'three'
import {answeringWindow,firstLanternAt} from '../village/answer'
import {peg, waitingForPip} from '../story/cord'
import {getShelter, routeWater} from '../journey/safety'
import type {Context} from '../api'
import {active, bellPoint, stationNumber, stations, waitingForRelease} from '../story/state'
import {landingStage,towNotice} from './advice'
import {completed} from './announcements'
import {addressState,IMPACT_DELAY} from '../terrain/address'
import {adjustedView} from './view'
import {moonView,type MoonView} from '../camera'

/** A cue belongs to an object in the scene. It follows the camera, and
 * yields to the instrument panel, a drag, or an unobstructed view. */
export function cues(ctx:Context, ui:HTMLElement, petKeyHeld?:()=>boolean){
  const {sim,keeper:k,controls,canvas,camera}=ctx
  const s=ctx.story!
  const help=ui.querySelector('dialog')
  const caption=document.createElement('div')
  caption.className='crossing-caption'
  const text=document.createElement('span')
  const follow=document.createElement('button')
  follow.dataset.do='follow'
  follow.textContent='Find the keeper'
  follow.className='crossing-refocus'
  caption.append(text,follow)
  const trace=document.createElement('div'), receiver=document.createElement('div')
  trace.className='guide-glint'
  receiver.className='guide-glint receiver'
  trace.setAttribute('aria-hidden','true')
  receiver.setAttribute('aria-hidden','true')
  ui.append(trace,receiver,caption)
  const rope=bellPoint.clone().add(new Vector3(.6,-.76,.45))
  let elapsed=0, last='', stranded=0, homeAt=-1, settledAt=-1, titleAt=-1, darkAt=-1
  const arrival='They both made it home.'
  let departed=false, checkedMoon=-1, low=false, tried=false, titleOver=false
  let previousZ=0, leadUntil=0
  const tmp=new Vector3()
  const invite=document.createElement('span')
  const greeting='Someone is waiting at the house. Press P to whistle back.'
  invite.className='sash-invitation'
  invite.setAttribute('role','img')
  invite.setAttribute('aria-label',greeting)
  invite.style.cssText='position:absolute;top:0;left:0;pointer-events:none;line-height:0;transform-origin:0 0;filter:drop-shadow(0 1px 1.8px #26131e) drop-shadow(0 0 3px #ff951899)'
  invite.hidden=true
  ui.append(invite)
  let stepped=-1, arrivalMoon=-1, dockMoon=-1, askedLift=false, runAt=-1
  let greeted=false, lanternSeen=false
  const door=addressState(sim)
  let pastView:MoonView|undefined, offered=false
  const stillWelcome=.85
  // Both a whistle and a door strike can start the first salute. Consume
  // it even under Help or a hidden view so restoring play cannot replay it.
  function windowReply(){
    if(lanternSeen||!k.home||s.welcomeAt<0)return ''
    const lampAt=firstLanternAt(ctx)
    if(greeted&&lampAt===Infinity)return ''
    if(help?.open||controls.hidden||controls.inspect||canvas.dataset.dragging==='moon'||
      ctx.scene?.userData.entrance?.away){
      greeted=true
      lanternSeen=lampAt!==Infinity
      return ''
    }
    const age=sim.time-s.welcomeAt
    // In still mode pair the hand with Home. Give that line time even
    // if a second call reaches the kitchen almost immediately.
    const due=greeted?Math.max(lampAt-s.welcomeAt+1.07,stillWelcome+1.8):
      controls.reduced?stillWelcome:.7
    if(age<due)return ''
    if(greeted)lanternSeen=true
    else greeted=true
    const sash=answeringWindow(ctx)
    if(!sash||age>due+.5)return ''
    if(lanternSeen){
      tmp.setFromMatrixPosition(sash).project(camera)
      return inFrame()?'The kitchen window lights up.':''
    }
    return controls.reduced?'A hand is raised at the window.':'A hand rises at the window.'
  }
  // Let the upstairs wave and the invitation read before asking the player
  // to look up at the sky. Any attempt to return the moon takes priority.
  function atWindow(){
    if(arrivalMoon<0 || sim.moon<=.45 || canvas.dataset.follow==='off')return false
    if(moonView.has(camera))return true
    // In reduced motion the watcher is already downstairs before the
    // palm lands. Keep the sky quiet through the approach and release.
    if(canvas.dataset.dragging==='scratch'||petKeyHeld?.()&&sim.time-s.callAt>=.30)return true
    if(s.scratch && sim.time-s.callAt-s.scratch<3.6)return true
    // Keep a manual recovery button available through a late knock.
    // Before the first invitation, cover the ring's flight to the oak too.
    if(offered)return false
    if(s.welcomeAt<0 && sim.time-door.thirteen<IMPACT_DELAY)return true
    return s.welcomeAt<0 ? sim.time-stepped<5.55 :
      sim.time-s.welcomeAt<(controls.reduced ? stillWelcome : 5.1)
  }
  function invitation(keyboard:boolean,returned:boolean,fine:boolean) {
    const t=returned?sim.time-homeAt-7.33:sim.time-stepped-2.35
    const span=returned?4.17:2.95
    // Pip leads the eye to the open doorway himself. Keep the still
    // invitation for the version where both wait down on the quay.
    const leading=returned && !controls.reduced && ctx.scene?.userData.entrance?.dash?.active
    const sash=k.home && !leading && s.welcomeAt<0 && sim.time-s.callAt>=3.6 && !canvas.dataset.dragging &&
      !controls.inspect && canvas.dataset.follow!=='off' && t>=0 && t<span &&
      (returned?homeAt>=0 && s.finish>.88:atWindow()) && answeringWindow(ctx)
    if(!sash) {if(!invite.hidden)invite.hidden=true;return}
    tmp.setFromMatrixPosition(sash).project(camera)
    if(Math.abs(tmp.x)>.88||Math.abs(tmp.y)>.82||Math.abs(tmp.z)>1){invite.hidden=true;return}
    // A single touch picture, or the existing shortcut. Its fingertip is
    // inside the same physical sash that already takes a tap to call Pip.
    const key=keyboard?'key':'hand'
    if(invite.dataset.kind!==key) {
      invite.dataset.kind=key
      invite.innerHTML=keyboard?
        '<svg width="24" height="23" viewBox="0 0 24 23"><rect x="1" y="1" width="22" height="20" rx="5" fill="#162038" fill-opacity=".82" stroke="#ffdfaa"/><text x="12" y="16" text-anchor="middle" font-family="system-ui" font-size="14" font-weight="600" fill="#fff2d5">P</text></svg>':
        '<svg width="22" height="25" viewBox="0 0 25 29" stroke="#ffeac4" stroke-width="1.55" stroke-linejoin="round" stroke-linecap="round" fill="#4b241e" fill-opacity=".32"><path d="m7 17-3-3c-1.7-1.6-3.3.3-2.2 2l5.4 7.3c1.1 1.5 2.5 2 3.9 2h5.7c2.8 0 4.6-2 4.6-4.3v-7c0-2.1-3.3-2.2-3.3.2v1.4-3c0-2.3-3.7-2.5-3.7 0v2-3.2c0-2.4-3.7-2.4-3.7 0v2.2V6.7c0-2.5-3.7-2.5-3.7 0Z"/><path d="m2.1 6-1.2-.4M4 2.9 3 1.8m9 1 .8-1.1M15 6l1.3-.4"/></svg>'
    }
    const tap=controls.reduced||keyboard?0:Math.max(0,Math.cos(4.7*t))**4
    const w=canvas.clientWidth,h=canvas.clientHeight
    const compact=returned||fine&&Math.min(w,h)<768
    const x=(1+tmp.x)*w*.5+(keyboard&&returned?-12:compact?-4:0)-tap*1.5
    const y=(1-tmp.y)*h*.5+(compact&&!keyboard?0:6)-tap*2.5
    invite.style.transform='translate3d('+x.toFixed(1)+'px,'+y.toFixed(1)+'px,0)'+(compact&&!keyboard?' scale(.86)':'')
    invite.style.opacity=controls.reduced?'1':String(Math.min(1,t*2,(span-t)*2))
    if(invite.hidden)invite.hidden=false
  }

  function update(){
    // A long return from the pier takes most of the first caption.
    // Allow one head start as the keeper clears the flooded court.
    if(leadUntil>=0&&(k.z<=-13||leadUntil)){
      if(k.z< -15.7||k.z>=previousZ||k.speed<=0||s.callAt>=0||getShelter(k)!==null)leadUntil=-1
      else leadUntil ||= sim.time+2.4
      previousZ=k.z
    }
    if(k.home && stepped<0){stepped=sim.time;arrivalMoon=sim.moon}
    if(arrivalMoon>=0 && Math.abs(sim.moon-arrivalMoon)>.001)arrivalMoon=-1
    // Only a view inherited from the road may ease back to the moon.
    // A fresh turn or zoom on the way up the quay owns the framing.
    if(pastView && (!inherited(pastView) || canvas.dataset.dragging==='moon'))pastView=undefined
    // The first spoken approach follows Pip even under a held moon.
    if(k.home && s.finish>.88 && runAt<0)runAt=sim.time
    // The closing line has one chance to appear. A player still holding
    // the moon cannot see it, and Help covers the scene.
    if(k.home && s.finish>.88 && titleAt<0 && canvas.dataset.dragging!=='moon' && !help?.open){
      if(homeAt<0)homeAt=sim.time
      const walk=ctx.scene?.userData.entrance
      const keeper=walk?.follow
      // Give the keeper a beat at the door. After a turn on the stairs
      // Pip can arrive later, and the camera waits for the hand on his head.
      if(controls.reduced||!walk?.dash||walk.declined&&!keeper?.active)titleAt=sim.time
      else if(!keeper){
        if(walk.dash.touch>=.4)titleAt=sim.time
      }else if(keeper.active&&keeper.stride===16&&keeper.direction===1&&!keeper.pivot){
        if(settledAt<0)settledAt=sim.time
        if(sim.time-settledAt>=1.2-1e-8&&walk.dash.touch>=3.1-1e-8)titleAt=sim.time
      }else settledAt=-1
    }else settledAt=-1
    if(titleAt>=0&&!s.finish)titleOver=true
    // Keep the announcement with the headland. In still-camera mode
    // the shot changes only when the keeper reaches the signal post.
    if(darkAt<0 && s.rescued && !s.lit[0] && k.z<=(controls.reduced?-36:-35.72))darkAt=sim.time
    const event=s.stop==='skiff'?(s.secured?'dock':s.afloat?'haul':'beached'):
      s.stop==='beacon'?'answer'+s.shutter.sent:
      waitingForPip(s)&&k.z<=-45.8?'cord':s.stop||''
    if(last!==event){
      if(event==='bell' && adjustedView(controls)){
        const {yaw,pitch,zoom}=controls
        pastView={yaw,pitch,zoom,moon:sim.moon}
      }
      last=event
      elapsed=0
      tried=false
      if(event==='dock')dockMoon=sim.moon
    }
    if(!s.secured)askedLift=false
    if(s.stop==='signal'&&(canvas.dataset.dragging==='story'||s.charge>0))tried=true
    if(event==='dock'){
      // A whole drag can fit between two ticks. A changed level counts too.
      if(canvas.dataset.dragging==='moon'||sim.moon!==dockMoon)tried=true
    }else if(s.stop==='skiff'&&(s.haul>0||canvas.dataset.dragging==='story'||
      !s.afloat&&canvas.dataset.dragging==='moon'))tried=true
    elapsed+=1/60
    // The opening guide owns the threshold until the keeper has left it.
    if(k.z<-.2)departed=true
    if(!s.stop&&!k.waiting&&!k.home&&k.speed<.1&&
      (k.z<-.6||departed&&k.z===0&&getShelter(k)===0)){
      // Only the target (low) depends solely on the moon, unlike clear or alarm.
      if(checkedMoon!==sim.moon){
        checkedMoon=sim.moon
        low=routeWater(sim).low
      }
      stranded=low?0:stranded+1/60
    }else stranded=0
  }
  function show(node:HTMLElement, visible:boolean){
    if(node.hidden===visible)node.hidden=!visible
  }
  function inFrame(){
    return Math.abs(tmp.x)<.968&&Math.abs(tmp.y)<.976&&Math.abs(tmp.z)<1
  }
  function inherited(view:MoonView){
    return !controls.reduced&&!controls.hidden&&!controls.inspect&&canvas.dataset.follow!=='off'&&
      controls.yaw===view.yaw&&controls.pitch===view.pitch&&controls.zoom===view.zoom&&sim.moon===view.moon
  }
  // A small orbit at the red loop need not spoil the reply. Allow the
  // same first look when both complete targets clear the edges, each
  // other and the caption strip. Use the uncapped pick sizes here.
  function bothLampsClear(fine:boolean,readPlate=false){
    const w=canvas.clientWidth,h=canvas.clientHeight
    const strip=w<840||h<=500||h>=w?132:76
    let x=0,y=0,r=0
    for(let i=1;i<=2;i++){
      tmp.copy(stations[i]).applyMatrix4(camera.matrixWorldInverse)
      const scale=-.5*h*camera.projectionMatrix.elements[5]/tmp.z
      // The dots in the brass plate are 72 mm across.
      if(i===1&&readPlate&&.072*scale<4)return false
      tmp.applyMatrix4(camera.projectionMatrix)
      if(!inFrame())return false
      const pad=Math.max((fine?17:29)+(i===1?13:12),(i===1?.72:2.2)*scale+7)
      const u=(tmp.x+1)*.5*w,v=(1-tmp.y)*.5*h
      if(u<pad||v<pad||u>w-pad||v>h-pad-strip)return false
      if(i===2&&(u-x)**2+(v-y)**2<=(pad+r)**2)return false
      x=u;y=v;r=pad
    }
    return true
  }
  function lostOnBend(boat:boolean){
    const pinned=canvas.dataset.follow==='off'
    // Follow clears the offsets at once, before the camera arrives.
    if(!pinned&&!controls.yaw&&!controls.pitch&&controls.zoom===1)return false
    if(getShelter(k)!==null)return false
    if(pinned)return true
    if(boat)tmp.set(s.pet.x,s.pet.y+.26,s.pet.z)
    else tmp.set(k.x,k.y+1,k.z)
    tmp.project(camera)
    return !inFrame()
  }
  function mark(node:HTMLElement, world:Vector3, r:number, draw:boolean, w:number, h:number){
    tmp.copy(world).applyMatrix4(camera.matrixWorldInverse)
    const radius=Math.min(104,Math.max(21,-r*camera.projectionMatrix.elements[5]*h/(2*tmp.z)))
    tmp.applyMatrix4(camera.projectionMatrix)
    const visible=inFrame()
    show(node,draw&&visible)
    if(draw&&visible){
      const transform='translate3d('+((tmp.x+1)*.5*w).toFixed(2)+'px,'+((1-tmp.y)*.5*h).toFixed(2)+'px,0) translate(-50%,-50%)'
      if(node.style.transform!==transform)node.style.transform=transform
      const width=(radius*2).toFixed(1)+'px'
      if(node.style.width!==width)node.style.width=width
    }
    return visible
  }
  function render(returned:boolean, keyboard:boolean, fine:boolean){
    let tip='', source:Vector3|undefined, target:Vector3|undefined, size=.48
    // Spoken actions stay the same across mouse, keyboard and touch input.
    // Descriptive captions can be read as written.
    let spoken=''
    let drawSource=true, drawTarget=true, findKeeper=false, clue=false
    invitation(keyboard,returned,fine)
    const dragging=canvas.dataset.dragging
    // Leave the first look to the scene. The controls stay live, Help
    // still has the full action, and a manual view can ask for it at once.
    const guided=!keyboard&&!controls.reduced&&canvas.dataset.follow!=='off'
    const looking=guided&&!controls.yaw&&!controls.pitch&&controls.zoom===1
    if(s.stop==='skiff'){
      if(!s.secured){
        if(!s.afloat){
          clue=looking&&!tried&&sim.moon>=.6&&elapsed<2.8
          tip=sim.moon<.6?'Wait for the skiff to float.':clue?
            'Pip’s skiff is aground.':'Lower the moon to float the skiff.'
          spoken=sim.moon<.6?tip:'Press Home to float the skiff.'
          source=ctx.moonPosition
          size=ctx.moonRadius*1.08
        }else{
          spoken=towNotice(s.haul)
          if(!spoken){
            // The cork and the line are both live grips, as is the boat.
            clue=looking&&!tried&&elapsed<2.4
            tip=clue?'A red float on the line.':'Pull Pip’s skiff closer.'
            source=s.skiff
            size=1.05
            spoken='Hold Space to haul the skiff.'
          }
        }
      }else if(landingStage(ctx)==='lift'){
        askedLift=true
        tip='Raise the moon to bring Pip ashore.'
        spoken=completed.skiff.cue+' Press End to bring Pip ashore.'
        source=ctx.moonPosition
        size=ctx.moonRadius*1.08
      }else if(!askedLift){
        // A shallow tie can be enough. Never repeat the tie after a lift.
        spoken=completed.skiff.cue
      }
    }else if(darkAt>=0&&sim.time-darkAt<2.14&&!s.lit[0]&&s.stop!=='signal'&&
      !dragging&&k.z<=-35.72&&sim.moon>.68){
      tip='The lighthouse has gone dark.'
    }else if(active(s)){
      const i=stationNumber(s)
      spoken=i?'Hold Space to finish the signal.':'Hold Space to aim the lamp.'
      tip='Drag the beam to the next lens.'
      if(!i&&looking&&!tried&&!dragging&&elapsed<3.6){
        tip='The lighthouse has gone dark.'
        clue=true
        drawSource=false
        drawTarget=elapsed>1.6
      }else if(i){
        const {ordered,held}=s.shutter??{ordered:0,held:0}
        const committed=ordered-(held?1:0)
        const release=waitingForRelease(s)
        // A reply from the tower gives the hand another chance to answer
        // before advancing to a literal instruction for the next stroke.
        clue=guided&&!release&&committed<3&&(s.shutter.sent<committed||elapsed<(committed?1.8:3.45))&&
          (looking||!controls.inspect&&!controls.hidden&&!help?.open&&bothLampsClear(fine))
        // Give legible ivory marks a moment of their own. Once advice
        // is visible, keep it even if a moving view settles in time.
        const plate=clue&&!tried&&!ordered&&looking&&!dragging&&elapsed<1.4-1e-8&&
          !controls.inspect&&!controls.hidden&&!help?.open&&bothLampsClear(fine,true)
        if(!plate)tried=true
        drawSource=!clue||!committed&&elapsed>1.5
        tip=plate?'':release?'Release to send the flash.':
          keyboard?'Signal the lighthouse.':
          clue?'Two short flashes. One long.':
          committed===3?'':committed===2?'Hold the lamp for a long flash.':
          committed===1?'Tap the lamp once more.':'Tap the brass lamp twice.'
        // Space cannot advance a shutter held by a finger or mouse.
        if(release)spoken=tip
      }
      source=stations[i]
      target=stations[i+1]
      size=.55
    }else if(waitingForPip(s) && k.z< -37.68 && getShelter(k)===null && !routeWater(sim).alarm){
      spoken='Press P to send Pip to the cord.'
      // The keeper walks between the lens and the red loop. Show both
      // ends of the task together, keeping the early whistle available.
      drawSource=drawTarget=k.z<=(controls.reduced?-46:-45.8)
      if(keyboard||drawSource){
        clue=looking&&elapsed<3.6
        if(clue){drawSource=false;drawTarget=elapsed>1.6}
        tip=keyboard?'Send Pip to the red cord.':clue?
          (elapsed<.65?'':'A red loop at nose height.'):'Tap Pip to pull the red cord.'
        source=s.pet
        target=peg
        size=.37
      }
    }else if(s.stop==='bell'&&!s.bell){
      tip='Pull the bell rope.'
      spoken='Hold Space to ring the bell.'
      source=rope
      size=.25
    }else if(!titleOver&&homeAt>=0&&s.finish>.88&&sim.time-homeAt<6.92){
      tip=arrival
    }else if(k.z===0?stranded>3&&stranded<8:stranded>1.8){
      tip='Raise the moon to uncover the road.'
      spoken='Press End to raise the moon.'
      source=ctx.moonPosition
      size=ctx.moonRadius*1.08
    }else if(!k.home&&k.z<=-13&&k.z> -25.6&&!s.secured&&k.speed>0){
      const boat=k.z> -21
      if(k.z< -15.7){
        if(boat){
          tip='Pip’s in the last boat.'
          // On a tall screen the nearer boats fill the bend. Let Pip
          // clear the edge just before his yap at 18.75 m. Keep the
          // spoken introduction and the invitation to whistle on time.
          if(looking&&camera.aspect<1){
            spoken=tip
            tip=''
            if(k.z<=-18.36){
              tmp.set(s.pet.x,s.pet.y+.26,s.pet.z).project(camera)
              if(inFrame()&&Math.abs(tmp.x)<=.86)tip=s.callAt<0?'Pip barks from the skiff.':spoken
            }
          }
        }else if(s.callAt<0){
          tip=keyboard?'Whistle for Pip.':'Tap the keeper to call Pip.'
          spoken='Press P to whistle for Pip.'
        }
      }
      findKeeper=(!!tip||leadUntil>sim.time&&s.callAt<0)&&!s.stop&&!dragging&&
        !controls.inspect&&!controls.hidden&&!help?.open&&lostOnBend(boat)
    }
    if(controls.inspect||controls.hidden)tip=''
    const activeHand=dragging==='story'||dragging==='moon'
    // Both markers share one canvas. Read its size before either marker
    // changes the layout, even when the second one is off screen.
    const w=source||target?canvas.clientWidth:0, h=source||target?canvas.clientHeight:0
    let missed=false
    if(source){
      missed=!mark(trace,source,size,drawSource&&!!tip&&!activeHand&&elapsed>.28&&source!==ctx.moonPosition,w,h)
      // Let the eye seat and the camera settle before offering the lift.
      // A missed moon keeps its full advice and recovery button.
      if(tip&&s.stop==='skiff'&&s.secured&&looking&&!missed&&!tried&&elapsed<3-1e-8){
        clue=true
        tip=elapsed<.55-1e-8?'':'The tide’s too high for Pip.'
      }
    }else show(trace,false)
    if(target){
      // The second instrument is a shutter. Its destination is fixed,
      // and the tower itself acknowledges the flashes. Mark only the lever.
      const seen=mark(receiver,target,target===peg?.23:s.lit[0]?1.87:.43,
        drawTarget&&!!tip&&elapsed>.42&&s.stop!=='beacon',w,h)
      missed=missed||!seen
      const charge=String(s.charge)
      if(receiver.style.getPropertyValue('--charge')!==charge)receiver.style.setProperty('--charge',charge)
    }else show(receiver,false)
    if(k.home&&!returned&&!atWindow()&&sim.moon>=.045&&s.finish===0&&!controls.inspect&&!controls.hidden){
      tmp.copy(ctx.moonPosition).applyMatrix4(camera.matrixWorldInverse)
      const rim=pastView?-ctx.moonRadius*camera.projectionMatrix.elements[5]/tmp.z:0
      tmp.applyMatrix4(camera.projectionMatrix)
      if(pastView&&arrivalMoon>=0&&sim.moon>.45&&!dragging&&!help?.open&&inherited(pastView)&&
          (Math.abs(tmp.x)+rim/camera.aspect>1||Math.abs(tmp.y)+rim>1||tmp.z>1)){
        moonView.set(camera,pastView)
      }else if(Math.abs(tmp.x)>1||Math.abs(tmp.y)>1||tmp.z>1){
        tip='Return the moon.'
        spoken='Press Home to return the moon.'
        missed=true
        if(!dragging)offered=true
      }else offered=false
      if(!dragging)pastView=undefined
    }
    const seek=findKeeper||!!tip&&!dragging&&(missed||canvas.dataset.follow==='off')&&!!(s.stop||source||k.home)
    if (seek) {
      const label=source===ctx.moonPosition||k.home&&!s.finish?'Show the moon':
        s.stop==='skiff'?'Show the skiff':s.stop==='bell'?'Show the bell':
        target===peg?'Find Pip':s.stop==='beacon'||s.stop==='signal'?'Show the lamps':'Find the keeper'
      if (follow.textContent!==label)follow.textContent=label
    }
    if(activeHand&&(!target||target===peg||s.stop==='signal'))tip=''
    // Spoken status follows the tide, the run and the hand independently.
    let printed=tip
    if(k.home&&s.finish>.88&&!controls.reduced&&!controls.inspect&&!controls.hidden&&!activeHand){
      const span=titleAt===homeAt?6.92:4.1
      printed=!titleOver&&titleAt>=0&&sim.time-titleAt<span?arrival:''
    }
    if(printed!==text.textContent)text.textContent=printed
    const showKey=!!tip&&!clue&&!dragging&&(keyboard||fine&&elapsed>2.5)
    const key=!showKey?'':target===peg?'P':tip==='Whistle for Pip.'?'P':source&&source!==ctx.moonPosition?(keyboard?'Hold Space':'or hold Space'):
      keyboard&&tip.startsWith('Raise ')?'↑':keyboard&&/^(Lower |Return )/.test(tip)?'↓':''
    if(key && text.dataset.key!==key)text.dataset.key=key
    else if(!key && text.dataset.key)delete text.dataset.key
    const at=findKeeper?'bend':target===peg?'cord':s.stop||'crossing'
    if(caption.dataset.at!==at)caption.dataset.at=at
    show(caption,!!printed||seek)
    show(follow,seek)
    caption.classList.toggle('last',s.finish>.88)
    if(trace.dataset.still!==String(controls.reduced)){
      trace.dataset.still=receiver.dataset.still=String(controls.reduced)
    }
    // The spoken description follows Pip once the tide has returned.
    if(k.home && returned && !controls.reduced && !spoken && s.finish>.88){
      const dash=ctx.scene?.userData.entrance?.dash
      if(dash?.active && dash.direction===1 && !dash.pivot){
        if(dash.pat>=.95)return 'A hand strokes Pip’s head.'
        // A prior greeting can put the first stride just 0.3s after
        // the farewell. Give its five words time in the live region.
        if(dash.stride>0 && sim.time-runAt>=1.8-1e-8)return 'Pip runs up to the door.'
      }
    }
    if(spoken||tip)return spoken||tip
    if(!invite.hidden)return greeting
    if(s.bell)return k.home?'':completed.bell.cue
    if(s.lit[1])return completed.beacon.cue
    if(waitingForPip(s))return completed.signal.cue
    return ''
  }
  return {
    update, render, atWindow, windowReply,
    stationTried(){if(s.stop==='signal'||s.stop==='skiff'&&!s.secured)tried=true},
    reset(){pastView=undefined;offered=false;previousZ=leadUntil=0;lanternSeen=greeted=departed=tried=titleOver=false;checkedMoon=-1;invite.hidden=true;stepped=arrivalMoon=runAt=-1;last='';elapsed=stranded=0;homeAt=settledAt=titleAt=darkAt=-1;trace.hidden=receiver.hidden=caption.hidden=true},
  }
}
