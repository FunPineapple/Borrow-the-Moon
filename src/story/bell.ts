import { BufferGeometry, Euler, ExtrudeGeometry, Float32BufferAttribute, Group, LatheGeometry, MathUtils, MeshStandardMaterial, Path, Quaternion, Shape, TorusGeometry, Vector2, Vector3 } from 'three'
import { roadY } from '../layout'
import { bellGrip } from '../keeper/ring'
import { bellPoint } from './state'
import { bronze, Casting, gold, hemp, highlight, iron, oak, pitch } from './workshop'
import type { Story, System } from '../api'

const handle=.095, turn=.21

/** The smith forged a straight, narrower grip into the near side of
 * the ring. Its 22 mm section fits the same fist as the skiff line. */
function handRing(low:boolean) {
  const steps=low?16:28, rise=.054
  const g=new TorusGeometry(rise*2,.026,6,steps)
  const {position:p,normal:n}=g.attributes
  // Two quarter ellipses leave the straight bar tangent to the rest
  // of the hoop. Preserve the torus indices and the full-width back.
  const normal=new Vector3()
  for(let j=0;j<steps/4;j++) {
    const t=Math.max(0,j-1)/(steps/4-1), a=t*Math.PI/2
    const u=Math.cos(a),v=Math.sin(a)
    const r=.011+.015*t*t*(3-2*t), dr=.015*12*t*(1-t)/Math.PI
    const length=Math.hypot(rise*u,handle*v)
    const nx=rise*u/length, ny=handle*v/length
    for(let side=0;side<=6;side++) {
      const b=side*Math.PI/3, c=Math.cos(b), s=Math.sin(b)
      const x=handle*u+r*nx*c, y=j ? rise*(1+v)+r*ny*c : 0
      // The flare tilts the normal more on the inside of the bend.
      const slope=dr/(length+r*c*rise*handle/(length*length))
      normal.set(nx*c+ny*slope,ny*c-nx*slope,s).normalize()
      const top=side*(steps+1)+j,bottom=side*(steps+1)+steps-j
      p.setXYZ(top,x,y,r*s)
      p.setXYZ(bottom,x,-y,r*s)
      n.setXYZ(top,normal.x,normal.y,normal.z)
      n.setXYZ(bottom,normal.x,-normal.y,normal.z)
    }
  }
  return g.rotateY(turn)
}

/** A whole strand has one strip. Keeping the helix continuous avoids the
 * dark joints that appear when short pieces of straight rope overlap. */
function hawser(metal:MeshStandardMaterial,low:boolean) {
  const f=new Casting(low)
  const steps=low?32:68, sides=low?4:6, length=.986
  for(let k=0;k<3;k++) {
    const p:number[]=[], n:number[]=[], ix:number[]=[]
    for(let j=0;j<=steps;j++) {
      const h=length*j/steps, gap=Math.min(h-.078,.954-h)
      const bed=MathUtils.smoothstep(gap,-.016,.038)
      const a=36*h+.14*Math.sin(14*h)+k*2*Math.PI/3
      const c=Math.cos(a),s=Math.sin(a), radius=.008+.003*bed
      const yarn=.013+.002*bed+.00054*Math.sin(32*h+k*4)
      // Follow the local pitch into the compressed ends.
      const slope=radius*(36+1.96*Math.cos(14*h)), unit=1/Math.sqrt(1+slope*slope)
      for(let i=0;i<sides;i++) {
        const phi=i*2*Math.PI/sides, u=Math.cos(phi),v=Math.sin(phi)*unit
        const x=c*u-s*v,z=s*u+c*v,y=slope*v
        p.push(radius*c+yarn*x,-h+yarn*y,radius*s+yarn*z)
        n.push(x,y,z)
        if(!j)continue
        const l=(j-1)*sides+i, r=(j-1)*sides+(i+1)%sides
        ix.push(l,r,l+sides,r,r+sides,l+sides)
      }
    }
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(p,3))
    g.setAttribute('normal',new Float32BufferAttribute(n,3))
    g.setIndex(ix)
    f.part(g,[0xe3c187,hemp,0xc89d65][k],0,0,0,-.6)
  }
  // Turn open profiles with a common rim. The sleeve beds into the
  // crank at one end and sits astride the curved hand ring at the other.
  const turned=(profile:number[][])=>new LatheGeometry(profile.map(([r,h])=>new Vector2(r,h)),low?7:11)
  f.part(turned([[.017,-.081],[.03,-.077],[.032,-.071],[.032,-.058],[.036,-.047],[.026,-.009]]),
    bronze,0,0,0,.61)
  const socket=turned([[.024,-.018],[.032,-.018],[.035,-.014],[.035,.014],[.032,.018],[.024,.018]])
  f.part(socket.rotateZ(-Math.PI/2).rotateY(turn),bronze,0,-1.142,0,.7)
  f.part(turned([[.014,-1.121],[.03,-1.103],[.036,-1.098]]),bronze,0,0,0,.65)
  const ridges=low?[[.04,-1.028]]:[[.040,-1.068],[.038,-1.055],[.041,-1.034],[.038,-1.015],[.04,-.993]]
  // The red and flax turns share one winding across the rims.
  const twine=-.68
  f.part(turned([[.036,-1.098],[.037,-1.087]]),0xecaf69,0,0,0,twine)
  f.part(turned([[.037,-1.087],...ridges,[.037,-.975]]),0xc53919,0,0,0,twine)
  f.part(turned([[.037,-.975],[.037,-.963]]),0xffbf73,0,0,0,twine)
  f.part(turned([[.037,-.963],[.031,-.956],[.016,-.951]]),0x942412,0,0,0,twine)
  f.part(handRing(low),0xffdb8b,0,-1.25,0,.86)
  const rope=f.mesh(metal,'Braided bell rope')
  const {position,color}=rope.geometry.attributes
  // The recessed side of each bundle lies in its neighbour's shadow.
  // Carry this once in the casting's colours as the whole pull swings.
  for(let i=0;i<3*(steps+1)*sides;i++){
    const r=Math.hypot(position.getX(i),position.getZ(i))
    const light=.47+.56*MathUtils.smoothstep(r,.013,.025)
    color.setXYZ(i,color.getX(i)*light,color.getY(i)*light,color.getZ(i)*light)
  }
  return rope
}

// The black shank projects below the lip, with a brass ferrule and a
// rubbed rim on the flight to catch the light inside the bell.
function striker(hammer:Casting,low:boolean) {
  const profile=[
    [0,.673],[.032,.669],[.041,.654],[.041,.616],[.026,.6],
    [.021,.53],[.056,.507],[.076,.475],[.081,.441],
    [.076,.42],[.055,.39],[.022,.37],[.019,-.012],[0,-.012],
  ]
  const g=new LatheGeometry(profile.map(([r,h])=>new Vector2(r,-h)),low?8:12)
  hammer.part(g,pitch,0,0,0,.55)
  hammer.band(-.611,.043,.021,0xffdb8b,12,.8)
}

function polish(g:BufferGeometry) {
  const {position:p,color:c,alloy:m}=g.attributes
  for(let i=0;i<p.count;i++) {
    const h=-p.getY(i)
    if(h>.615 && m.getX(i)<.6){
      const wear=MathUtils.smoothstep(h,.616,.651)*(1-.64*MathUtils.smoothstep(h,.658,.673))
      c.setXYZ(i,.061+.63*wear,.031+.37*wear,.017+.12*wear)
      m.setX(i,.62+.16*wear)
      continue
    }
    if(h<.39||h>.51)continue
    const burnish=1-MathUtils.smoothstep(Math.abs(h-.444),.014,.064)
    c.setXYZ(i,.14+.62*burnish,.081+.37*burnish,.048+.14*burnish)
    m.setX(i,.63+.15*burnish)
  }
}

/** A thin, tapered fissure. The turned-up lip catches a thread of light. */
function split(f:Casting,x:number,y:number,z:number,h:number,d:number,w:number,side:number) {
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute([
    0,0,0, d-w,h*.42,0, d,h*.414,.0025*side, d+w,h*.42,0, d*.63,h,0,
  ],3))
  const ix=[0,2,1, 0,3,2, 1,2,4, 2,3,4]
  g.setIndex(side*h>0?ix:ix.reverse())
  g.computeVertexNormals()
  f.part(g,0x302121,x,y,z,-.8)
}

function strap(f:Casting,x:number,end:number,face:number) {
  // A forged knee on both faces of the mortised frame. The centre
  // notch stops short of the swinging stock, even at full travel.
  const p=[[-.102,.829],[.103,.829],[.103,.57],[.073,.527],
    [-.075,.527],[-.096,.594],[-.218,.696],[-.218,.782]]
  const g=new BufferGeometry(), vertices:number[]=[],ix:number[]=[]
  for(const h of [.106,.13])for(const [u,v] of p)vertices.push(end*u,v,h*face)
  for(let i=0;i<8;i++) {
    const j=(i+1)%8
    if(i>=1&&i<7) ix.push(8,8+j,8+i, 0,i,j)
    ix.push(i,i+8,j,j,i+8,j+8)
  }
  g.setIndex(end*face>0?ix:ix.reverse())
  g.setAttribute('position',new Float32BufferAttribute(vertices,3))
  g.computeVertexNormals()
  f.part(g,0x544d49,x,0,0,.62)
}

function bolt(f:Casting,x:number,y:number,z:number,side:number,r:number,low:boolean) {
  if(!low)f.brace(x,y,z,x,y,z+side*.01,r*1.36,0x382b24,.74,10)
  f.brace(x,y,z+side*.005,x,y,z+side*.028,r,0xba8856,.68,6)
}

function woodAndIron(f:Casting,y:number,low:boolean) {
  for(const end of [-1,1]) {
    const x=end*.505
    for(const face of [-1,1]) {
      strap(f,x,end,face)
      bolt(f,x,.59,.128*face,face,.022,low)
      if(!low)bolt(f,x-end*.137,.745,.129*face,face,.019,low)
      // Checks in the grain below the bearing and just above the shoe.
      split(f,x-.038,.322,.104*face,-.746,.009,.005,face)
      split(f,x+.037,y+.405,.104*face,.594,-.019,.0055,face)
      if(!low) {
        split(f,x+.021,.322,.104*face,-.392,-.014,.004,face)
        split(f,x-.011,y+.405,.104*face,.317,.013,.003,face)
        bolt(f,x,y+.101,.13*face,face,.022,low)
        bolt(f,x,y+.313,.13*face,face,.023,low)
      }
    }
    if(end<0&&!low)split(f,x-.024,.11,.104,.078,.014,.0028,1)
    // Rain sheds over the shoe instead of entering the socket.
    f.box(x,y+.43,0,.25,.034,.279,0x675646,.62,.006)
    f.box(x,.305,0,.223,.032,.249,0x674c33,.63,.004)
    f.brace(x-.104,.353,0,x+.104,.353,0,.076,0xb28753,.63,low?8:14)
    if(!low) {
      f.box(x,y+.03,0,.272,.042,.309,0x493833,.53,.009)
      f.box(x,y+.46,0,.187,.019,.224,0x4e443a,.59,.003)
      f.box(x,.854,0,.219,.037,.305,0x604034,.56,.008)
      f.brace(x,.869,0,x,.907,0,.037,0xc38c51,.72,6)
    }
  }
  for(const z of [-.323,.323]) {
    f.box(-.394,y+.044,z,.619,.045,.058,0x493934,.36,.007)
    for(const x of [-.625,-.173])f.brace(x,y+.059,z,x,y+.083,z,.026,bronze,.55,6)
  }
}

/** Raised emblem following the taper, cast as one continuous piece. */
function anchor(bell:Casting,low:boolean) {
  const face=new Shape()
  // The foundry cut the pattern in millimetres. The eye is cored out.
  face.moveTo(-6,-402)
  face.bezierCurveTo(-32,-396,-25,-363,0,-363)
  face.bezierCurveTo(25,-363,32,-396,6,-402)
  for(const [x,y] of [[6,407],[34,407],[34,417],[6,417],[7,482]])face.lineTo(x,-y)
  face.quadraticCurveTo(37,-479,47,-459)
  for(const [x,y] of [[36,458],[63,442],[62,472],[55,466]])face.lineTo(x,-y)
  face.quadraticCurveTo(41,-491,9,-496)
  face.lineTo(0,-503)
  face.lineTo(-9,-496)
  face.quadraticCurveTo(-41,-491,-55,-466)
  for(const [x,y] of [[-62,472],[-63,442],[-36,458],[-47,459]])face.lineTo(x,-y)
  face.quadraticCurveTo(-37,-479,-7,-482)
  for(const [x,y] of [[-6,417],[-34,417],[-34,407],[-6,407]])face.lineTo(x,-y)
  face.closePath()
  const eye=new Path()
  eye.absarc(0,-383,10,0,2*Math.PI,false)
  face.holes.push(eye)
  const relief=new ExtrudeGeometry(face,{depth:6,bevelEnabled:true,bevelSegments:1,bevelSize:1.6,bevelThickness:2.6,curveSegments:low?3:6})
  relief.scale(.001,.001,.001)
  const p=relief.attributes.position
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),h=-p.getY(i)
    const radius=.25+(h-.404)*(h>.404?.344:.188)
    p.setZ(i,Math.sqrt(radius*radius-x*x)+p.getZ(i))
  }
  // Follow the casting on the relief's face. The sides retain the sharp
  // break at the bevel instead of sharing the adjacent triangle normal.
  const n=relief.attributes.normal
  for(let i=0;i<p.count;i++)if(n.getZ(i)>.999) {
    const x=p.getX(i),z=p.getZ(i)
    const slope=.188+.156*MathUtils.smoothstep(-p.getY(i),.38,.432)
    const r=Math.hypot(x,z), d=Math.hypot(r,r*slope)
    n.setXYZ(i,x/d,r*slope/d,z/d)
  }
  if(!low)bell.part(relief.clone().rotateY(Math.PI),0xc88f4f,0,0,0,.79)
  bell.part(relief,0xc88f4f,0,0,0,.79)
}

/** Recesses under the cast lip and between the ribs retain verdigris.
 * Keep this stain attached to the bronze, independent of the moon key. */
function ageShell(g:BufferGeometry) {
  const {position:p,normal:n,color:c,alloy:m}=g.attributes
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),z=p.getZ(i), h=-p.getY(i)
    if(h<.125||m.getX(i)<.7)continue
    const inner=n.getX(i)*x+n.getZ(i)*z<0
    const stripe=Math.min(Math.abs(h-.211),Math.abs(h-.233),Math.abs(h-.552))
    const edge=Math.max(0,1-stripe*68)
    const field=.48+.26*Math.sin(x*43+z*28)+.2*Math.sin(z*13-x*37)
    const oxide=inner?.2:Math.max(0,field-.34)*(.34+.56*edge)
    const shade=(inner?.44:1.08-.23*edge)*(1-.7*oxide)
    c.setXYZ(i,c.getX(i)*shade+.015*oxide,c.getY(i)*shade+.127*oxide,c.getZ(i)*shade+.103*oxide)
    m.setX(i,m.getX(i)-oxide*.4)
  }
}

/** A bell hung on two bearings. The pull turns a lever on the near
 * bearing. After release, the clapper and shell swing independently. */
export function warningBell(root:Group, metal:MeshStandardMaterial, low:boolean, s:Story):System {
  const g=new Group()
  g.name='The landing • bronze harbor bell'
  g.position.copy(bellPoint)
  g.rotation.y=-.07
  root.add(g)
  const y=roadY(g.position.z)-g.position.y
  const f=new Casting(low)
  // The inner stay lands farther down the sloping causeway. Set its
  // forged foot into the local paving instead of stopping in mid-air.
  const toe=roadY(g.position.z+.382*Math.cos(.07)+.505*Math.sin(.07))-g.position.y
  f.box(.505,toe+.003,.382,.174,.076,.193,0x443f38,.48,.011)
  for(const side of [-1,1])f.brace(.505+side*.056,toe+.035,.413,.505+side*.056,toe+.057,.413,.016,bronze,.59,6)
  // The bell projects over the quay. Its outer post is driven into the
  // channel and braced back under a single, heel-worn sill.
  f.box(-.505,y-2.18,0,.231,4.47,.254,oak,-1.2,.016)
  f.box(-.394,y-.055,0,.702,.22,.88,oak,-1.8,.028)
  for(const side of [-1,1]){
    f.box(-.505,y-.252,side*.097,.265,.117,.087,iron)
    f.brace(-.505,y-1.08,0,-.43,y-.093,side*.416,.051,iron)
    f.pin(-.505,y-.255,side*.14,.024,bronze)
  }
  f.brace(-.5,y-1.48,0,.55,y-.21,0,.065,iron)
  for(const v of [-1.59,-1.46,-.42]){
    f.box(-.505,y+v,0,.243,.061,.267,iron)
  }
  for(const sign of [-1,1]){
    const x=sign*.505
    f.box(x,.5*y+.17,0,.165,1.09-y,.207,oak,-1.2,.019)
    f.box(x,.443,0,.208,.26,.23,iron)
    f.brace(x-.092,.353,0,x+.092,.353,0,.095,bronze,.58)
    f.box(x,y+.212,0,.237,.426,.26,iron,.47)
    f.box(x,.65,0,.19,.065,.25,bronze)
    f.brace(x,sign>0?toe+.026:y-.052,sign*.382,x,y+.87,0,.049,iron)
    for(const h of [.368,.509,y+.249,y+.4])f.pin(x,h,.116,.029)
  }
  f.box(0,.752,0,1.43,.177,.24,oak,-1.8,.02)
  f.box(0,.84,0,1.52,.057,.286,bronze)
  for(let i=-2;i<=2;i++)f.pin(i*.279,.753,.12,.025)
  woodAndIron(f,y,low)
  f.hoop(.61,.345,.046,.094,.018,gold,0,Math.PI/2)
  g.add(f.mesh(metal,'Belfry • salt oak and iron'))
  const bell=new Casting(low)
  bell.pivot(0,0,0,[
    .001,-.157, .119,-.168,.176,-.21,.208,-.373,.239,-.499,.288,-.581,.36,-.65,
    .371,-.647,.376,-.628,.348,-.605,.326,-.569,.31,-.552,.276,-.483,.25,-.404,
    .217,-.233,.218,-.211,.234,-.193,.234,-.184,.212,-.172,.201,-.15,.154,-.122,
    .084,-.109,.068,-.064,0,-.064,
  ],0xc99755,.81)
  for(const [a,r] of [[-.58,.337],[-.549,.309],[-.235,.216],[-.196,.231],[-.161,.208]]){
    bell.hoop(0,a,0,r,.009,highlight,Math.PI/2)
  }
  // Small cast rosettes on the waist.
  for(let i=0;i<(low?6:12);i++){
    const a=i*Math.PI/(low?3:6)
    bell.pin(.232*Math.cos(a),-.326,.232*Math.sin(a),.019)
  }
  // The anchor cast into the waist echoes the stone roundel on the house.
  anchor(bell,low)
  bell.box(0,-.028,0,.795,.14,.15,oak,-1.8,.01)
  bell.brace(-.6,0,0,.67,0,0,.044,iron)
  const crank=.5
  bell.brace(.604,0,0,.604,.08,crank,.025,bronze)
  for(let i=-1;i<=1;i++)bell.hoop(.107*i,-.07,0,.069,.017,bronze)
  // Raised straps carry the weight through the headstock. The rope is
  // pinned to the end of the bronze crank, at exactly its moving origin.
  for(const side of [-1,1]) {
    const x=.144*side
    bell.box(x,-.036,0,.035,.158,.163,iron,.52,.006)
    bolt(bell,x,-.03,.081,1,.014,low)
    if(!low)bolt(bell,x,-.03,-.081,-1,.014,low)
  }
  bell.brace(.559,.08,crank,.649,.08,crank,.037,iron,.53,low?6:12)
  bell.brace(.646,.08,crank,.664,.08,crank,.043,gold,.82,8)
  const shell=bell.mesh(metal,'Verdigris and burnished lip')
  ageShell(shell.geometry)
  shell.position.y=.353
  g.add(shell)
  const hammer=new Casting(low)
  striker(hammer,low)
  const clapper=hammer.mesh(metal,'Bell clapper')
  polish(clapper.geometry)
  g.add(clapper)
  const rope=hawser(metal,low)
  g.add(rope)
  const target={rope,closed:false,point:new Vector3(),rotation:new Quaternion(),speed:0,sample}
  bellGrip.set(s,target)
  const hold=new Vector3(handle*Math.cos(turn),-1.25,-handle*Math.sin(turn))
  // Across the knuckles is local Z, with the index above the little finger.
  const hand=new Quaternion().setFromEuler(new Euler(Math.PI/2,turn,-Math.PI/2,'YXZ'))
  const mounting=g.getWorldQuaternion(new Quaternion())
  let released=-1, angle=0, velocity=0, tongue=0, speed=0
  let grip=crank, drift=0, struck=false, hingeY=0, hingeZ=0
  let awake=false, sampled=-1
  let lastAngle=0, lastTongue=0, lastGrip=crank, lastVelocity=0
  let c=1, t=0, pin=crank
  // The keeper renders before the instruments. Whichever comes first
  // samples the whole assembly once, including the eye in the palm.
  // Interpolate the angle so the pin follows an arc, not a chord.
  function sample(alpha:number) {
    if(sampled===alpha || (!awake && sampled>=0))return
    sampled=alpha
    const end=alpha===1
    const tilt=end?angle:MathUtils.lerp(lastAngle,angle,alpha)
    const cos=end?c:Math.cos(tilt),sin=end?t:Math.sin(tilt)
    const z=end?pin:crank*cos+.08*sin
    shell.rotation.x=tilt
    clapper.position.set(0,.353-.165*cos,-.165*sin)
    clapper.rotation.x=end?tongue:MathUtils.lerp(lastTongue,tongue,alpha)
    rope.position.set(.604,.353+.08*cos-crank*sin,z)
    rope.rotation.x=(z-(end?grip:MathUtils.lerp(lastGrip,grip,alpha)))/1.25
    if(released>.5)return
    target.point.copy(hold).applyQuaternion(rope.quaternion).add(rope.position).applyMatrix4(g.matrixWorld)
    target.rotation.copy(mounting).multiply(rope.quaternion).multiply(hand)
    target.speed=end?velocity:MathUtils.lerp(lastVelocity,velocity,alpha)
  }
  function reset(){
    awake=false
    sampled=-1
    released=-1
    c=1
    t=0
    grip=pin=crank
    struck=false
    target.closed=false
    s.bellStruck=false
    angle=velocity=tongue=speed=drift=hingeY=hingeZ=0
    sample(1)
  }
  reset()
  return {
    reset,
    render(_dt,alpha=1){
      if(awake)sample(alpha)
    },
    update(dt){
      // A partial pull wakes the pendulums too. Always simulate the full decay.
      if(!awake && !s.pull && !s.bell)return
      awake=true
      sampled=-1
      lastAngle=angle
      lastTongue=tongue
      lastGrip=grip
      lastVelocity=velocity
      if(s.bell && released<0){
        // Take up any forward slack in the strap before throwing the
        // stock. The moving staple transmits the impulse to the ball.
        speed=Math.min(0,speed)
        velocity+=Math.max(0,2.4-velocity)
        released=0
      }
      if(released>=0) released+=dt
      const on=released<0||released<.115
      if(!on){
        s.pull=Math.max(0,s.pull-4*dt)
        velocity=Math.min(4.15,velocity)
      }
      // Take up the pull under load, then throw the stock over on the
      // committed stroke. A cancelled tug never reaches the sound bow.
      if(on && s.pull>0){
        const target=released<0?s.pull*.85:1.11
        velocity+=((target-angle)*392-velocity*34)*dt
      }else velocity+=(-34*t-1.28*velocity)*dt
      angle=MathUtils.clamp(angle+velocity*dt,-1.09,1.15)
      // Project the change of staple velocity onto the clapper's
      // tangent. Using the measured 165 mm arc includes the hard
      // stops of the stock and carries even a small tug to the ball.
      const cos=Math.cos(angle),sin=Math.sin(angle)
      const vy=dt>0 ? .165*(c-cos)/dt : hingeY
      const vz=dt>0 ? .165*(t-sin)/dt : hingeZ
      const down=Math.sin(tongue)
      const impulse=(vz-hingeZ)*Math.cos(tongue)-(vy-hingeY)*down
      speed+=(impulse-9.81*down*dt)/.449-1.23*speed*dt
      hingeY=vy
      hingeZ=vz
      c=cos
      t=sin
      const offset=tongue-lastAngle
      // The folded leather check takes up progressively near the sound
      // bow after the blow, leaving the middle of each swing free.
      const limit=released<0?.374:.4325
      if(struck){
        const rate=dt>0?(angle-lastAngle)/dt:0
        const stretch=Math.max(0,Math.abs(offset)-.29)
        speed-=1500*stretch*stretch*Math.sign(offset)*dt
        const relative=speed-rate
        const gap=Math.max(0,limit-Math.sign(relative)*offset)
        const travel=Math.abs(relative)*dt
        if(travel>0 && gap-travel<.28){
          const check=1-MathUtils.smoothstep(gap-travel,0,.28)
          speed=rate+relative*gap/(gap+travel*check)
        }
      }
      tongue+=speed*dt
      // 165 mm from the stock to the staple, 449 mm to the ball.
      // The 81 mm striking face kisses the inner taper at 0.4325 rad.
      if(Math.abs(tongue-angle)>limit){
        if(released>=0 && !struck){
          struck=true
          s.bellStruck=true
        }
        tongue=angle+Math.sign(tongue-angle)*limit
        speed=velocity+(released<0?0:(velocity-speed)*.26)
      }
      // The hand-ring trails its moving pin as a short pendulum.
      // Share the stock angle with the clapper, rope and next tick.
      pin=crank*c+.08*t
      drift+=((pin-grip)*7.85-2.56*drift)*dt
      grip+=drift*dt
    },
  }
}
