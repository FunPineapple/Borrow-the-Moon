import { Color, MathUtils, Matrix4, Quaternion, Vector3, type InstancedMesh, type Vector4 } from 'three'
import type { Welcome } from './homecoming'
import { atPins, hallLamp, pinZ } from './hallLamp'
import { crown, emptyDash, readDash } from './reunion'

const { smoothstep, lerp }=MathUtils

// A long brush from brow to ears, a quicker return, then a softer pass.
// Sample the same curve a little ahead of the palm for the shoulder.
const strokeAt=(t:number)=>-1+2*smoothstep(t,.20,.65)
  -1.69*smoothstep(t,.71,1.02)+1.55*smoothstep(t,1.06,1.61)

/** From the inner stile to the sill. All points here use the door's local
 * axes, with the step at .241 and positive z leading towards the quay.
 * Keep the same frame and bone slots when the wardrobe changes. */
export function atDoor(figure:InstancedMesh,room:Matrix4,cast?:Vector4,expression?:Vector4){
  const frame=room.clone().multiply(new Matrix4().makeTranslation(1.4762+.088,-3.2+1.30,.316))
  const p=new Vector3(),size=new Vector3(),axis=new Vector3(0,0,1),up=new Vector3(0,1,0)
  const q=new Quaternion(),tmp=new Matrix4(),tint=new Color()
  const sideAxis=new Vector3(1,0,0), incline=new Quaternion(),spine=new Quaternion()
  const joint=new Vector3(),brow=new Vector3(),wrist=new Vector3(),hand=new Quaternion()
  const pole=new Vector3(),line=new Vector3()
  const support=new Vector3(),weight=new Vector3()
  const sampled=emptyDash()
  // The house is turned inside a nonuniformly scaled row. Resolve both
  // elbows in world distances, expressed in units of the forward axis.
  const m=frame.elements, zz=m[8]**2+m[10]**2
  const shear=(m[0]*m[8]+m[2]*m[10])/zz
  const xx=(m[0]**2+m[2]**2)/zz-shear**2, yy=m[5]**2/zz
  const sx=Math.sqrt(xx),sy=Math.sqrt(yy)
  const span=(x:number,y:number,z:number)=>xx*x*x+yy*y*y+(z+shear*x)**2
  const restX=.152*Math.sin(2.78), restY=.233*Math.cos(2.78)
  const upper=span(.069,-.274,.075)
  const lower=span(restX,restY,Math.sqrt(.26**2-restX**2-restY**2))
  let n=0,painted=0,brightness=-1
  function place(c:number){
    figure.setMatrixAt(n,tmp)
    if(n>=painted)figure.setColorAt(n,tint.setHex(c))
    n++
  }
  function stamp(x:number,y:number,z:number,w:number,h:number,d:number,c:number){
    tmp.compose(p.set(x-.088,y-1.30,z-.316),q,size.set(w,h,d))
    place(c)
  }
  function form(x:number,y:number,z:number,w:number,h:number,d:number,c:number,roll=0){
    q.setFromAxisAngle(axis,roll)
    stamp(x,y,z,w,h,d,c)
  }
  function limb(x:number,y:number,z:number,u:number,v:number,r:number,w:number,c:number){
    p.set(u-x,v-y,r-z)
    const h=.5*p.length()+w*.58
    q.setFromUnitVectors(up,p.normalize())
    stamp((x+u)*.5,(y+v)*.5,(z+r)*.5,w,h,w,c)
  }
  // Place the elbow on the intersection of two spheres. The hand has
  // priority at the wood and the dog's brow. Point the elbow out past
  // the apron when she reaches across to Pip with the hinge-side hand.
  function leftArm(x:number,y:number,z:number,release:number){
    line.set(sx*(wrist.x-x),sy*(wrist.y-y),wrist.z-z+shear*(wrist.x-x))
    const d=line.lengthSq()
    const along=.5+.5*(upper-lower)/d
    pole.set(-.29-.55*release,-.72+.27*release,-.70+.38*release)
    pole.addScaledVector(line,-line.dot(pole)/d)
    pole.setLength(Math.sqrt(Math.max(0,upper-along*along*d)))
    pole.addScaledVector(line,along)
    const u=x+pole.x/sx, v=y+pole.y/sy, r=z+pole.z-shear*(u-x)
    limb(x,y,z,u,v,r,.062,0x3d3343)
    limb(u,v,r,wrist.x,wrist.y,wrist.z,.045,0x643941)
  }
  return (walk:Welcome,t:number,call:number,carry:number,lit:number,offer:number,entering:boolean,alpha=1)=>{
    if(entering){
      figure.matrix.copy(frame)
      figure.matrixWorldNeedsUpdate=true
      painted=0
    }
    n=0
    const a=walk.entry, step=walk.step
    const foot=smoothstep(a,1.61,2.15),heel=smoothstep(a,2.01,2.50)
    const across=smoothstep(a,1.35,2.06)
    const load=Math.sin(Math.PI*step)
    const nod=smoothstep(call,.08,.31)*(1-smoothstep(call,.31,.66))
    const wave=Math.max(walk.wave,smoothstep(call,.33,.75)*(1-smoothstep(call,1.2,1.8))*step)
    const hold=Math.max(carry,offer)
    const raise=lerp(wave,1,hold)
    const dash=alpha===1||!walk.dash.active ? walk.dash : readDash(walk,sampled,alpha)
    const fold=dash.meet,pat=smoothstep(dash.pat,0,1)
    const release=Math.max(fold,smoothstep(dash.stride,9.5,13)*smoothstep(a,2.10,2.55))
    const watch=smoothstep(dash.stride,3,13)*smoothstep(a,1.98,2.55)
    const touch=Math.max(0,dash.touch)
    // Her eyes pick him out on the flags. The chin follows a beat later.
    // A brief blink finishes before the hand settles on the crown. Gate
    // it by the descent too, so an interrupted reach can't hold it shut.
    const sight=smoothstep(dash.stride,9.55,10.25),tip=smoothstep(dash.stride,10.46,12.09)
    const inclineHead=pat*smoothstep(touch,.19,.64)*(1-smoothstep(touch,.73,1.44))
    // At the last heel strike the keeper's hood is about half a metre
    // above her eyes. Let the pupils lead the turn up from Pip's crown.
    // The hand stays on Pip. Her eyes come back before her chin does.
    const stride=walk.follow.active ? lerp(walk.previousFollow.stride,walk.follow.stride,alpha) : 0
    const here=pat*smoothstep(stride,14.3,15.4)
    const meetEyes=here*smoothstep(touch,1.60,1.78)*(1-smoothstep(touch,2.21,2.49))
    const glanceUp=here*smoothstep(touch,1.68,2.04)*(1-smoothstep(touch,2.32,2.82))
    if(expression){
      const notice=smoothstep(dash.stride,1.86,2.79)
      const blink=smoothstep(touch,0,.065)*(1-smoothstep(touch,.07,.176))*smoothstep(dash.pat,0,.24)
      expression.set(-.029*(sight-tip)-.005*fold+.037*meetEyes,
        -.012-.009*notice-.005*sight-.029*fold+.005*inclineHead+.077*meetEyes,
        blink,.23+.12*tip+.21*fold+.29*smoothstep(dash.sit,.15,1)+.067*inclineHead+.061*glanceUp)
    }
    const settle=smoothstep(touch,1.63,2.34)
    const brush=pat*Math.max(1-settle,dash.rub)
    const stroke=6.7*touch-2.68+.21*Math.sin(3.1*touch)
    const first=pat*(1-settle),repeat=pat*settle*dash.rub
    const rub=first*strokeAt(touch)+repeat*Math.sin(stroke)
    const shoulderLead=first*strokeAt(touch+.084)+repeat*Math.sin(stroke+.54)
    const x=.088-.193*(1-across)-.040*load+.006*Math.sin(1.59*t)+.022*fold
    const y=-.029*load+.004*Math.sin(t*2.3)
    const z=.132+.184*step+.043*load
    const deep=.11+.89*smoothstep(a,1.70,2.19)
    // Let the shoulder carrying the lamp take the weight. Keep that
    // point fixed while the other shoulder comes forward to meet Pip.
    const hipY=.946+y-.237*fold,hipZ=z-.032*fold-.037*fold*(1-fold)
    const pitchBody=1.036*fold+.018*(brush*Math.sin(stroke-.45))
    spine.setFromAxisAngle(up,.16*fold)
      .multiply(incline.setFromAxisAngle(sideAxis,pitchBody))
    const shoulderHeight=.452+.014*raise
    support.set(.128,shoulderHeight,0).applyQuaternion(spine)
    if(release){
      const reach=release*(1-fold)
      const dip=.060*reach+.037*inclineHead+.013*shoulderLead
      const shift=.052*reach+.030*fold+.041*inclineHead+.015*shoulderLead
      spine.setFromAxisAngle(up,.16*fold+.081*reach+.030*inclineHead+.022*shoulderLead)
        .multiply(incline.setFromAxisAngle(sideAxis,pitchBody+dip))
        .multiply(incline.setFromAxisAngle(axis,shift))
      joint.set(.128,shoulderHeight,0).applyQuaternion(spine)
      weight.subVectors(support,joint)
    }else weight.set(0,0,0)
    const chestX=x+weight.x, hips=hipY+weight.y,seat=hipZ+weight.z
    const cloth=0x3d3343, linen=0x7e544a, skin=0xa56042
    for(let side=-1;side<=1;side+=2){
      const lead=side<0, s=lead?foot:heel
      const u=.088+.081*side-.185*(1-s)
      const v=.244+.044*Math.sin(Math.PI*s)
      const r=.131+(lead?.219:.139)*s
      const depth=.105*(.12+.88*s)
      form(u,v+.047,r,.048,.047,depth,0x271e25)
      if(cast){
        const ray=atPins(u,r)
        // Project the lifted sole onto the tread before biasing toward the heel.
        const lift=(r-hallLamp.z)*(v-.241)/(hallLamp.y-v)
        const edge=r-pinZ+lift-.52*depth
        if(lead){cast.x=ray;cast.z=edge}
        else {cast.y=ray;cast.w=edge}
      }
      const at=lerp(u,x+.070*side,.55), heelZ=r-.020*s
      const cuff=.491+y+.048*load*(at-x), sole=v+.030
      const calf=z+.148*fold
      tmp.set(.057,(at-u)*.5,0,(u+at)*.5-.088,
        0,(cuff-sole)*.5,0,(cuff+sole)*.5-1.30,
        0,(calf-heelZ)*.5,.052*Math.min(deep,.12+.88*s),(heelZ+calf)*.5-.316,
        0,0,0,1)
      place(0x342631)
    }
    // The waistband rides the torso. Let the hem fall over the knees
    // without dragging it down through the boots when she folds.
    joint.set(0,.154,0).applyQuaternion(spine)
    const hem=.483+y-.057*fold
    const skirtH=(hips+joint.y-hem)/1.36,skirtY=hem+.59*skirtH
    const skirtZ=z+.124*fold
    const lean=(seat+joint.z-skirtZ)/1.36
    const waist=(joint.x+weight.x)/1.36
    const skirtX=x+.59*waist,centerZ=skirtZ+.59*lean
    q.setFromAxisAngle(axis,.048*load)
    tmp.compose(p.set(skirtX-.088,skirtY-1.30,centerZ-.316),q,size.set(.217,skirtH,(.142+.029*fold)*deep))
    tmp.elements[4]+=waist
    tmp.elements[6]=lean
    place(cloth)
    form(skirtX+.011,skirtY+.052,centerZ+.064*deep,.159,.84*skirtH,.09*deep,linen,.031*load)
    joint.set(0,.272,0).applyQuaternion(spine)
    q.copy(spine)
    stamp(chestX+joint.x,hips+joint.y,seat+joint.z,.156,.245,.107*deep,0x5a3640)
    joint.set(0,.440+.006*raise,0).applyQuaternion(spine)
    q.multiply(incline.setFromAxisAngle(axis,.06*raise))
    stamp(chestX+joint.x,hips+joint.y,seat+joint.z,.204,.098,.102*deep,cloth)
    joint.set(0,.545,.014*deep).applyQuaternion(spine)
    q.copy(spine)
    stamp(chestX+joint.x,hips+joint.y,seat+joint.z,.058,.111,.055*deep,0x844536)
    // The eyes find the moving dog before the hand leaves the wood.
    // Let the chin dip with the answering nuzzle, then turn back uphill.
    const clear=smoothstep(a,1.77,2.02), see=smoothstep(a,2.01,2.56)
    const yaw=-.125-.43*clear+.675*see-.038*tip-.044*fold+.040*pat-.055*nod*watch+.596*glanceUp
    const pitch=.042+clear*(.072+.05*see+.125*nod*(1-.45*fold))+.22*watch
      +.075*tip+.269*fold+.06*inclineHead+.013*shoulderLead-.964*glanceUp
    const roll=.095-.052*see+.035*wave+.106*tip-.143*fold+.034*pat+.066*inclineHead-.069*glanceUp
    joint.set(-.026+.018*see-.011*inclineHead,.689-.012*nod+.018*glanceUp,
      (.041+.016*nod+.011*inclineHead)*deep).applyQuaternion(spine)
    const hx=chestX+joint.x,hy=hips+joint.y,hz=seat+joint.z
    q.setFromAxisAngle(up,yaw)
      .multiply(incline.setFromAxisAngle(sideAxis,pitch))
      .multiply(incline.setFromAxisAngle(axis,roll))
    stamp(hx,hy,hz,.096,.124,.096*deep,skin)
    p.set(.005,.057,-.024*deep).applyQuaternion(q)
    stamp(hx+p.x,hy+p.y,hz+p.z,.103,.092,.101*deep,0x36202b)
    p.set(.066,.085,-.090*deep).applyQuaternion(q)
    stamp(hx+p.x,hy+p.y,hz+p.z,.049,.048,.050*deep,0x402532)
    p.set(0,-.014,.090*deep).applyQuaternion(q)
    stamp(hx+p.x,hy+p.y,hz+p.z,.019,.027,.024*deep,0xb36d47)

    const angle=walk.open*1.4, c=Math.cos(angle),s=Math.sin(angle)
    const palm=.082+.011*walk.open
    const slide=smoothstep(a,1.36,1.76)*(1-smoothstep(a,1.84,2.21))
    let px=-.387+.465*c+palm*s, py=1.058+.083*slide, pz=.176+.465*s-palm*c
    // Release the inner stile, beckon once, then offer an open hand
    // above the ears. On reversal the fingers leave before Pip turns.
    const beckon=4*release*(1-release)
    px=lerp(px,.075,release)
    py=lerp(py,1.102,release)+.07*beckon
    pz=lerp(pz,.733,release)+.05*beckon
    if(fold){
      if(pat)crown(dash,brow)
      px=lerp(px,.20,fold)
      py=lerp(py,.747,fold)
      pz=lerp(pz,1.012,fold)
      if(pat){
        px=lerp(px,brow.x+.007*rub,pat)
        py=lerp(py,brow.y+.018+.002*brush-.003*rub,pat)
        pz=lerp(pz,brow.z+.018*rub,pat)
      }
    }
    const handYaw=lerp(-angle,.32,release)-.11*fold-.042*rub
    // Drop the fingertips toward him as the hand clears the stile.
    // Unwind the wrist before contact, keeping the same palm target.
    const curl=.384*smoothstep(release,.06,1)*(1-smoothstep(fold,0,.91))
    const handPitch=.76*release+.765*fold+.072*pat+.053*rub+curl
    hand.setFromAxisAngle(up,handYaw)
      .multiply(incline.setFromAxisAngle(sideAxis,handPitch))
      .multiply(incline.setFromAxisAngle(axis,-.16+.11*release+.07*rub))
    const half=.072+.010*release
    wrist.set(0,-half,0).applyQuaternion(hand)
    wrist.x+=px;wrist.y+=py;wrist.z+=pz
    joint.set(-.108,.443,0).applyQuaternion(spine)
    leftArm(chestX+joint.x,hips+joint.y,seat+joint.z,release)
    q.copy(hand)
    stamp(px,py,pz,.042,half,.036-.012*release,skin)

    // Carry a banked lamp all the way through the door. The hand comes
    // forward once clear of the stile and lifts the lamp for the salute.
    // Resolve the reach in full depth, even inside the narrow opening.
    const through=smoothstep(a,1.43,2.08),lift=raise*through
    const salute=wave*(1-hold)*through
    const arc=.026*Math.sin(6.6*t)*salute
    const shoulderX=x+support.x,shoulderY=hipY+support.y,shoulderZ=hipZ+support.z
    joint.set(lerp(.076+.031*lift,.12+.02*lift,fold),
      lerp(-.271+.125*lift,-.212-.026*lift,fold),
      lerp(-.012+.054*through+.173*lift,-.144+.072*lift,fold))
    joint.multiplyScalar(Math.sqrt(upper/span(joint.x,joint.y,joint.z)))
    const elbowX=shoulderX+joint.x,elbowY=shoulderY+joint.y,elbowZ=shoulderZ+joint.z
    joint.set(lerp(.047-.032*lift,.065+.005*lift,fold)+arc,
      lerp(-.197+.377*lift,-.112+.236*lift,fold),
      lerp(.073+.083*through+.024*lift,.216-.010*lift,fold))
    joint.multiplyScalar(Math.sqrt(lower/span(joint.x,joint.y,joint.z)))
    const ax=elbowX+joint.x,ay=elbowY+joint.y,az=elbowZ+joint.z
    limb(shoulderX,shoulderY,shoulderZ,elbowX,elbowY,elbowZ,.059,cloth)
    limb(elbowX,elbowY,elbowZ,ax,ay,az,.043,0x643941)
    // The hand turns around the wire. The brass stays near vertical,
    // swinging slightly with the step and settling under its own weight.
    const swing=.087*Math.sin(2*Math.PI*step)+.017*Math.sin(2.3*t-.49)
      +.27*lift*(1-lift)*Math.sin(4.1*t-.73)
    hand.setFromAxisAngle(up,.12+.11*fold)
      .multiply(incline.setFromAxisAngle(sideAxis,swing))
      .multiply(incline.setFromAxisAngle(axis,.022*Math.sin(1.59*t-.47)-1.7*arc))
    q.copy(hand)
      .multiply(incline.setFromAxisAngle(sideAxis,lerp(2.05-.45*fold,.48,lift)))
      .multiply(incline.setFromAxisAngle(axis,-.12-.11*lift))
    stamp(ax,ay,az,.044,.053,.034,skin)
    p.set(-.037,0,.022).applyQuaternion(q)
    const tx=ax+p.x,ty=ay+p.y,tz=az+p.z
    q.multiply(incline.setFromAxisAngle(axis,.58))
    stamp(tx,ty,tz,.018,.037,.014,skin)
    // The apex of the bent wire in hearth.ts is (.115,1.91,0) in
    // burner space. Pin it to the grip through every lift and reversal.
    p.set(.115*.069,1.91*.097,0).applyQuaternion(hand)
    const u=ax-p.x,v=ay-p.y,r=az-p.z
    p.set(0,.076,0).applyQuaternion(hand)
    limb(ax,ay,az,u+p.x,v+p.y,r+p.z,.012,0x462529)
    q.copy(hand)
    stamp(u,v,r,.069,.097,.058,0x77412c)
    const open=lit+(1-lit)*offer*(1-carry)
    const light=lerp(.22+.78*offer,.28,carry)+1.68*lit
    p.set(.027*(1-open),0,.053).applyQuaternion(q)
    stamp(u+p.x,v+p.y,r+p.z,.020+.026*open,.067,.022,0xffdd89)
    if(painted<n||brightness!==light)figure.setColorAt(n-1,tint.setRGB(6.1,2.1,.54).multiplyScalar(light))
    p.set(0,-.091,0).applyQuaternion(q)
    stamp(u+p.x,v+p.y,r+p.z,.076,.019,.062,0x693624)
    figure.count=n
    figure.instanceMatrix.needsUpdate=true
    if(painted<n||brightness!==light){
      figure.instanceColor!.needsUpdate=true
      painted=n
      brightness=light
    }
    return atPins(skirtX,centerZ)
  }
}
