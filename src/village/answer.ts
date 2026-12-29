import {
  Color, InstancedMesh, MathUtils, Matrix4, MeshBasicMaterial, SphereGeometry,
  Vector3, Quaternion, type Vector4,
} from 'three'
import type { Context } from '../api'
import { addressState, IMPACT_DELAY } from '../terrain/address'
import { atDoor, type Welcome } from './homecoming'
import { hearth } from './hearth'
import { atSash, leaveSash, sashActor, type SashActor } from './sashActor'

const { smoothstep }=MathUtils
const watchers=new WeakMap<Context,{figure:InstancedMesh,readonly litAt:number}>()

export function firstLanternAt(ctx:Context){return watchers.get(ctx)?.litAt??Infinity}

// Turn the hood to the street for two short looks and a long one.
// A wick keeps burning while it faces away from the glass.
function uncover(t:number,duration:number) {
  return smoothstep(t,0,.19)*(1-smoothstep(t,duration,duration+.21))
}

/** Follow the watcher to the door. A tap on the empty glass does nothing. */
export function answeringWindow(ctx:Context){
  const figure=watchers.get(ctx)?.figure
  return figure?.visible ? figure.matrix : undefined
}

/**
 * A backlit presence behind the linen of the lightkeeper's house.
 * The indoor shadow and outdoor clothing share a single pose. Only
 * one of those two materials is drawn in a frame.
 */
export function answer(ctx:Context, room:Matrix4, cast?:Vector4, palm?:Vector3, wick?:Vector4,
    actor:SashActor=sashActor()) {
  const low=ctx.quality==='low'
  const shape=new SphereGeometry(1,low?8:14,low?6:9)
  const paint=new MeshBasicMaterial({color:0x4f2116,fog:false})
  const figure=new InstancedMesh(shape,paint,24)
  figure.name='Someone at the window'
  figure.frustumCulled=false
  let outside=false
  // The jamb, meeting rail and drapes occlude the occupant at their real
  // depths. Keep the tap target on the sash as she moves behind it.
  paint.onBeforeCompile=p=>{
    p.uniforms.sashFlame=actor.sashFlame
    p.uniforms.sashBody=actor.sashBody
    p.vertexShader='uniform vec4 sashFlame,sashBody;\n'+p.vertexShader
      .replace('#include <project_vertex>',`
        #include <project_vertex>
        int part=gl_InstanceID;
        if(part<18){
          bool lower=sashBody.w==4.;
          vec3 at=(instanceMatrix*vec4(transformed,1.)).xyz+
            vec3(-1.4762,lower?1.21:3.2,0.);
          vec3 bulb=lower?vec3(-1.187,1.63,-.90):vec3(-1.2522,3.738,-.94);
          mat3 basis=mat3(instanceMatrix);
          vec3 metric=vec3(.90,.86,.88);
          vec3 n=normalize(cross(basis[1],basis[2])*normal.x+
                           cross(basis[2],basis[0])*normal.y+
                           cross(basis[0],basis[1])*normal.z);
          n=normalize(n/metric);
          vec3 key=(bulb-at)*metric;
          float range2=max(.0001,dot(key,key));
          float direct=max(0.,dot(n,key)*inversesqrt(range2)+.14);
          float grazing=1.-smoothstep(.04,.83,abs(n.z));
          // The lamp picks up the turning cheek and sleeve. A little
          // light passes through the thin fingers at the top of the wave.
          float hand=part>=12?1.:0.;
          float skin=part>=3 && part<=6?.86:hand>.5?1.:.41;
          float glow=.49/(.18+range2);
          vColor.rgb*=vec3(.37,.42,.53)+.086*max(0.,n.y);
          // The cheek, fingers and wool face the cool window. A soft
          // return from the sky keeps their volume on the unlit side.
          // These values are relative to the red underpaint below.
          float sky=max(0.,dot(n,vec3(-.21,.38,.90)));
          vec3 dye=skin>.5?vec3(1.25,2.24,2.03):
            part==7||part==8?vec3(.24,.58,.76):vec3(.34,1.16,2.22);
          vColor.rgb+=dye*sky*(.28+.72*sky)*(lower?1.52:1.);
          vColor.rgb+=vec3(1.94,2.16,1.04)*skin*glow*(direct+(.18+.63*direct)*grazing);
          vColor.rgb+=vec3(.94,.73,.22)*hand*glow*(part==12?.24:.51+.37*grazing);
          if(sashFlame.w>0.){
            vec3 oil=(sashFlame.xyz-at)*metric;
            float d2=max(.0001,dot(oil,oil));
            float facing=max(0.,dot(n,oil)*inversesqrt(d2));
            // Light from the carried oil also returns from the pale
            // seat and linen just below the kitchen window.
            float power=.057*sashFlame.w*((lower?.38:.12)+.88*facing)/(.026+d2);
            vColor.rgb+=vec3(2.1,2.28,.84)*power*skin;
            if(lower)vColor.rgb+=vec3(2.84,4.28,2.64)*sashFlame.w*
              max(0.,dot(n,vec3(.28,-.77,.57)))*(.20+.40*skin);
          }
        }else vColor.rgb*=.69;
      `)
  }
  const profile=new Matrix4()
  figure.matrix.copy(room)
  figure.matrixAutoUpdate=false
  ctx.scene.add(figure)
  const up=new Vector3(0,1,0)
  const tmp=new Matrix4(),position=new Vector3(),scale=new Vector3(),rotation=new Quaternion()
  const tone=new Color()
  // Warm up the same instanced-color shader the watcher uses on the first wave.
  figure.setColorAt(0,tone)
  const porch=hearth(figure,low),chest=new Vector3()
  const greet=atDoor(figure,room,cast,porch.expression)
  let n=0,painted=0,flame=0,held=false,shade=0
  // Each part keeps its slot and tint. Only the offered flame changes color.
  function stamp(k:number){
    tmp.elements[14]-=.410
    figure.setMatrixAt(n,tmp)
    if(n>=painted)figure.setColorAt(n,tone.setScalar(k))
    n++
  }
  function form(x:number,y:number,d:number,w:number,h:number,r:number,angle=0,k=1) {
    rotation.setFromAxisAngle(up,angle).multiply(turn)
    tmp.compose(position.set(x,y,d),rotation,scale.set(w,h,r))
    stamp(k)
  }
  function limb(a:number,b:number,c:number,d:number,w:number,hue:number,z=.013){
    const length=Math.hypot(c-a,d-b)
    rotation.setFromAxisAngle(axis,Math.atan2(a-c,d-b))
    tmp.compose(position.set((a+c)*.5,(b+d)*.5,z),rotation,scale.set(w,length*.58+.011,w))
    stamp(hue)
  }
  let first=-Infinity, downstairs=false, atSill=Infinity, heard=-Infinity
  let litAt=Infinity, quietCall=-Infinity, warmth=0
  watchers.set(ctx,{figure,get litAt(){return litAt}})
  const axis=new Vector3(0,0,1),turn=new Quaternion()
  function render(age:number,walk?:Welcome,alpha=1){
    // Only a greeting at home calls the watcher downstairs. Later calls
    // and knocks can earn a wave or an answer from the kitchen light.
    if(age<=0){
      first=quietCall=heard=-Infinity
      atSill=litAt=Infinity
    }
    let call=ctx.story?.callAt??-Infinity
    const now=ctx.sim.time
    const welcome = ctx.story?.welcomeAt ?? -100
    if(welcome>=0) {
      const tap=addressState(ctx.sim).thirteen, strike=tap+IMPACT_DELAY
      if(tap>welcome+1e-8 && strike<=now+1e-8)call=Math.max(call,strike)
    }
    if(age>0 && first===-Infinity && welcome>=0){
      first=welcome
      atSill=welcome+5.1
    }
    if(ctx.controls.reduced && first!==-Infinity){
      first=Math.min(first,now-7)
      // Jump to the kitchen now, without turning an earlier whistle
      // on the stairs into a request for the lantern.
      atSill=Math.min(atSill,now)
    }
    const elapsed=first===-Infinity?-1:now-first
    const lower=elapsed>=3 || !!walk?.downstairs
    // Let a wave or a lantern reply run its course. A fresh knock
    // still lifts the ring and makes its own sound while she answers.
    // The first call at the kitchen can always pick up the lantern.
    if(welcome>=0 && call>welcome && (
      (call>=atSill-1e-8 && heard<atSill-1e-8) ||
      call-heard+1e-8>=(heard<atSill-1e-8 ? 1.8 : 3.6)
    ))heard=call
    if(heard!==-Infinity)call=heard
    const repeat=first!==-Infinity && call>first && now-call<3 && !ctx.controls.reduced
    // A whistle on the stairs can get a wave. Only after reaching
    // the downstairs sill can the watcher pick up the lantern.
    const ready=lower && call>welcome && call>=atSill-1e-8
    if(ready && litAt===Infinity)litAt=call
    if(ctx.controls.reduced)quietCall=call
    const time=ready && call!==quietCall ? now-call : -1
    const carry=time>0 && time<3.6 ? smoothstep(time,.16,.98)*(1-smoothstep(time,3.09,3.59)) : 0
    const light=carry ? uncover(time-.93,.25)+uncover(time-1.6,.25)+uncover(time-2.27,.75) : 0
    warmth=litAt===Infinity ? 0 : .22*smoothstep(now-litAt,.34,1.02)+.88*light
    const kitchenTime=walk?.downstairs ? Math.max(.85,elapsed-4.25) : elapsed-4.25
    const t=ctx.controls.reduced?3.6:lower?kitchenTime:age
    const since=ctx.story?.finish??0
    const beat=since>0?since-7.56:t-3.05
    const offer=ctx.story && !ctx.controls.reduced && (since>0||ctx.sim.moon>.45) ?
      smoothstep(beat,.1,.88)*(1-smoothstep(beat,3.4,4.03))*(1-smoothstep(elapsed,0,.26)) : 0
    if(walk && walk.entry>1.30){
      if(!outside)leaveSash(actor)
      if(outside && held && ctx.controls.reduced)return elapsed
      held=ctx.controls.reduced
      figure.visible=true
      paint.color.setScalar(1)
      shade=greet(walk,held?0:now,held||call===quietCall||call<welcome||welcome<0?-1:now-call,
        carry,light,MathUtils.lerp(walk.previousOffer,walk.offer,alpha),!outside,alpha)
      porch.show(true)
      if(walk.dash.meet){
        chest.fromArray(figure.instanceMatrix.array,6*16+12).applyMatrix4(figure.matrix)
        ctx.scene.userData.watcherHome=chest
      }else if(ctx.scene.userData.watcherHome)delete ctx.scene.userData.watcherHome
      if(palm) {
        // Read the same interpolated palm that touches Pip. Relative to
        // the aperture the sternum is .316 - .176 ahead of the jamb.
        const slots=figure.instanceMatrix.array, i=15*16+12
        palm.set(slots[i]+.088,slots[i+1]+1.30,slots[i+2]+.316-.176)
      }
      if(wick) {
        // The little burner moves independently from the stroking hand.
        // Use its true height and the same dimmer as her own clothing.
        wick.fromArray(figure.instanceMatrix.array,22*16+12).applyMatrix4(figure.matrix)
        wick.w=figure.instanceColor!.array[22*3]
      }
      outside=true
      return elapsed
    }
    if(lower!==downstairs || outside){
      if(outside){
        shade=0;cast?.set(0,0,8,8)
        porch.show(false)
        if(wick)wick.w=0
        delete ctx.scene.userData.watcherHome
      }
      outside=false
      held=false
      painted=0
      downstairs=lower
      profile.setPosition(0,lower?-1.99:0,0)
      figure.matrix.multiplyMatrices(room,profile)
      figure.matrixWorldNeedsUpdate=true
    }
    const away=walk?.away??0
    // Only the passage across the landing can be ahead of the whistle.
    // Wait for the kitchen lamp before coming into the lower window.
    const crossing=walk && !lower && elapsed>0 ? walk.landing(elapsed) : elapsed
    figure.visible=age>.12 && away<1 && (walk?.downstairs||!(crossing>2.62 && elapsed<4.31))
    if(!figure.visible){
      held=false
      leaveSash(actor)
      return elapsed
    }
    // Reduced motion holds a fixed local pose. The clock and sash still move.
    if(held && ctx.controls.reduced)return elapsed
    held=ctx.controls.reduced
    // The stairs meet the kitchen on the door side. Cross that pane as
    // the lamp arrives, settling just before the invitation to return.
    const entry=lower?smoothstep(t,.06,.82):smoothstep(t,.22,1.42)
    // The tide starts moving her after .07 s. Follow that same ease
    // when a whistle catches up so her face never jumps at the sash.
    const departure=lower?away:Math.max(away,smoothstep(elapsed,1.49,2.6),
      smoothstep(crossing,1.49+.07*1.32,2.6))
    const response=repeat?now-call:elapsed
    const salute=smoothstep(response,.33,.75)*(1-smoothstep(response,1.2,1.8))
    // Let the palm reach the sill before the lamp comes into view.
    const greeting=smoothstep(t,1.1,1.72)*(1-smoothstep(t,2.8,3.61))**3
    const wave=ctx.controls.reduced?1:Math.max(salute,greeting)*(1-departure)
    const nod=smoothstep(response,.08,.31)*(1-smoothstep(response,.31,.66))
    // Give the raised hand the open part of the upper pane. Her
    // shoulders shift first. Leave the lamp on its original path.
    const raised=smoothstep(wave,.22,.98)*(1-smoothstep(offer,0,.02))
    const lean=lower ? 0 : .061*raised
    const walking=1-entry*(1-departure)
    const x=-.156+(lower?.76:-.51)*(1-entry)*(1-departure)+.76*departure+.006*Math.sin(1.35*t)
    const y=.221-.073*walking+.005*Math.sin(t*2.3)+.016*Math.sin(9*t)*walking
    n=0
    turn.identity()
    // Leave a strip of light between the face and the vertical bar.
    // The chin dips towards the steps on hearing the whistle.
    form(x-.018,y-.536,0,.186,.304,.119,.19,.86)
    form(x-.011-.4*lean,y-.321+.018*wave,0,.197,.126,.096,-.18,.89)
    form(x-.024-.58*lean,y-.216,.016,.087,.066,.083,.11,1.15)
    const hx=x+.008*nod-lean,hy=y-.032*nod
    const dip=-.18-.21*nod+.095*walking
    turn.setFromAxisAngle(axis,dip)
    form(x-.022-.76*lean,y-.149,.008,.045,.101,.044,-.51,1.71)
    form(hx,hy,0,.093,.106,.091,.1,1.30)
    form(hx+.036,hy-.052,.009,.053,.063,.074,-.32,1.68)
    // Sink the bridge into the brow. The hair sweeps back on the
    // same slant, leaving a small break in the crown above the bun.
    turn.setFromAxisAngle(axis,dip+.72)
    form(hx+.084,hy-.007-.018*nod,0,.018,.034,.018,.08,1.84)
    form(hx-.016,hy+.048,.008,.104,.091,.088,.06,.78)
    form(hx-.108,hy+.084+.013*nod,-.043,.041,.045,.041,-.16,.81)
    turn.identity()
    // Bring a flame up from behind the sill while waiting for an answer.
    // The elbow leads the wrist. Turn the forearm towards the glass
    // as it rises so the hand clears the right curtain on both sweeps.
    const lift=wave+(1-wave)*offer
    // Draw the wrist inside the near shutter. The elbow follows partway,
    // lifting clear of the other hand as it closes around the kitchen lamp.
    const tuck=(lower?.031:.119)*raised
    const ex=x+.208+.104*wave+.032*offer-.4*tuck-.5*lean,ey=y-.556+.31*lift+.058*offer
    const elbow=ey+.022*raised
    const phase=7.18*t+.28*Math.sin(3.42*t)
    const arc=(.16-.62*lean)*Math.sin(phase)*wave
    const tilt=2.58*(1-lift)+arc+.067*offer
    const reach=.079+.161*lift**4-.48*lean
    const ax=ex+reach*Math.sin(tilt)-.6*tuck,ay=ey+.249*Math.cos(tilt)+.35*lean
    limb(x+.094-.4*lean,y-.284+.027*wave,ex,elbow,.061,.92)
    limb(ex,elbow,ax,ay,.043,1.11)
    form(ex,elbow,.013,.055,.051,.057,0,1.07)
    const spin=1.53*(1-lift)+arc+.101*Math.sin(phase-.72)*wave+1.19*offer
    const sx=Math.sin(spin),sy=Math.cos(spin)
    turn.setFromAxisAngle(axis,-spin)
    form(ax+.049*sx,ay+.049*sy,.022,.044,.063,.027,.2,1.86)
    // Leave daylight beside the index and let the little finger fall away.
    // Close the fan as the hand takes the weight of the wire.
    for(let i=-1;i<3;i++){
      const w=(i-.5)*.020,span=w+(i===-1?-.013:w*.18)*(1-offer)
      const tip=.154-.006*Math.abs(i)-.005*i*i,h=tip+(.090-tip)*offer
      limb(ax+.070*sx+w*sy,ay+.070*sy-w*sx,
        ax+h*sx+span*sy,ay+h*sy-span*sx,.0115,1.76,.022)
    }
    limb(ax+.024*sx-.018*sy,ay+.024*sy+.018*sx,
      ax+.086*sx-.066*sy,ay+.086*sy+.066*sx,.015,1.67,.027)
    const carrying=carry>.02
    const brightness=carrying ? .28+1.68*light : offer
    const relight=brightness>.02 && (!painted || flame!==brightness)
    if(brightness>.02){
      let u=ax+.064,v=ay-.134
      if(carrying){
        // The far arm crosses the apron. Roll the wrist to show the
        // flame, keeping the burner upright below its wire handle.
        // The meeting rail is 182 mm below centre. Thread the longer
        // bail past it so the wick lights the short pane underneath.
        u=.196-.023*light+.76*away
        v=-.774+.44*carry+.018*light
        limb(x+.044,-.582+.272*carry,u-.044,v+.181,.040,1.09,.058)
        turn.setFromAxisAngle(axis,-1.12+.41*light)
        form(u-.017,v+.203,.023,.041,.053,.035,0,1.66)
      }
      limb(u,carrying?v+.204:ay,u,v+.073,.011,1.14)
      turn.identity()
      form(u,v,.039,.066,.095,.039,0,1.25)
      const cover=carrying ? 1-light : 0
      form(u+.024*cover,v,.083,.047-.034*cover,.067,.011)
      if(relight)figure.setColorAt(n-1,tone.setRGB(116,163,58).multiplyScalar(brightness))
      form(u,v-.092,.022,.081,.018,.043,0,1.31)
    }
    figure.count=n
    atSash(actor,figure,lower,carrying?brightness*smoothstep(carry,.02,.52):brightness)
    figure.instanceMatrix.needsUpdate=true
    if(n>painted || relight){
      painted=n
      flame=brightness
      figure.instanceColor!.needsUpdate=true
    }
    paint.color.setRGB(.052,.013,.009).multiplyScalar(smoothstep(t,0,.5))
    return elapsed
  }
  figure.visible=false
  return {render, get warmth(){return warmth}, get shade(){return shade}, dispose(){
    leaveSash(actor)
    watchers.delete(ctx)
    porch.dispose()
    delete ctx.scene.userData.watcherHome
    figure.removeFromParent()
    figure.dispose()
    shape.dispose()
    paint.dispose()
  }}
}
