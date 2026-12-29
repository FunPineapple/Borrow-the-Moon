import { Color } from 'three'
import type { Batch, Point } from './batch'

type Sample=(u:number,v:number,d:number)=>Point

/** Shade the corners of the plaster and the strip concealed by the lamp
 * skirt in the smaller rooms along the terrace. */
export function roomFalloff(u:number,v:number,lamp:number,level:number,keeper:boolean) {
  const x=u-lamp,y=v-level
  const reveal=1-6.7*u**4-4.2*v**4
  const height=y-.061
  const skirt=1/(1+112*height*height)
  const cut=(keeper?.39:.24)*skirt
  const cone=x/(.118+.64*Math.abs(height))
  const shade=1-cut+.35/(1+cone*cone+14*(height+.16)**2)
  return reveal*shade*(keeper?.81:1)
}

interface Drapery {
  seed:number; x:number; y:number; low:boolean; small:boolean; home:boolean
  west:boolean; near:boolean; light:number; lamp:number; level:number
  random:()=>number; working?:boolean
}

/** Each fold shares its colour with the next one at their crease. Gather
 * the ridges beside the tie and open them out again below the knot. A
 * lamp behind the cloth catches the inner hem and dies away in the folds. */
export function curtain(b:Batch,point:Sample,
  {seed,x,y,low,small,home,west,near,light,lamp,level,random,working}:Drapery) {
  for(const side of [-1,1]){
    const draw=home?(small?(west?.153:.26):side>0?.314:.216):
      near?.105+.219*random()+.055*side*Math.cos(seed*4+x+y):.074+.247*random()
    // Pull back the cloth over the work bench. A fold on each side
    // pays for twelve extra panels of stock, or six on the low tier.
    // Gather the bridge merchant's west curtains clear of the model boat.
    // The crockery shop's right fold clears the tabletop lamp.
    const loft=small&&seed===3&&west&&!home
    const table=seed===18&&x<0&&y===1.21&&side>0
    const gap=working?.298+.22*draw:loft?.22+.28*draw:table?.293+.205*draw:draw
    const count=(low?2:5)-(working?1:0)
    const knots=near?(low?[0,.325,.67,1]:[0,.13,.325,.46,.69,.91,1]):low?[0,1]:[0,.35,1]
    const tie=near&&!small&&(home||(seed+Math.floor(y))%3!==1)
    const width=(tie?.51:.21)+.105*Math.sin(seed*1.9+y*7.8+side*2.16)
    const phase=seed*3.73+side*2.39+2.8*x+1.2*y
    const cloth=home?0xd1875f:
      seed%3===0?0xc57252:seed%2?0xde9d6e:0xe7b36e
    const edge=(k:number,t:number)=>{
      const a=k/count
      const skirt=Math.max(0,.325-t)/.325
      const shoulder=Math.max(0,t-.325)/.675
      const angle=.52+.19*side
      const drape=width*(1-skirt**1.41-1.38*shoulder**1.58)
      const opening=Math.max(.03,gap+(.407-gap)*drape+angle*.043*(1-t))
      const hem=(.012*Math.sin(15*a+phase)+.025*a)*skirt
      const bend=.045*Math.sin(phase+4*a+5*t)*Math.sin(Math.PI*a)
      const twist=.004*Math.sin(6.28*t+side*3*a+phase)
      return point(side*(.466+(opening-.466)*(a+bend)),-.455+.923*t+hem,
        .107+.014*(k%2)+twist)
    }
    if(tie&&!low){
      const knot=(a:number,t:number,z:number)=>{const q=edge(a,t); q[2]=z;return q}
      b.panel(knot(0,.346,.132),knot(count,.306,.129),knot(count,.33,.129),knot(0,.371,.132),
        0xb66d40,[.14,.37,.62,.28],home?'home':'lit')
      const end=knot(count,.151,.132)
      b.tri(knot(count-.62,.312,.132),knot(count,.315,.132),end,0x693928,home?'home':'lit')
    }
    // Consume one draw per non-home strip in the original order. Tame
    // its range so neither valley can eclipse the intervening ridge.
    const ridges=[.27]
    for(let k=1;k<=count;k++) {
      const grain=home?.91:.68+.53*random()
      ridges.push(grain*(k===count?1.18:k%2?.95:.42))
    }
    if(working)random() // Keep the other half and the exterior shutters unchanged.
    const source=Math.max(0,.243+side*lamp)
    const row=(t:number)=>{
      const gather=tie?1-.35/(1+210*(t-.338)**2):1
      const lampHeight=t-.455-level
      const brightness=.33+.69/(1+6.8*lampHeight*lampHeight)
      return light*brightness*gather*(.51+.48*source)
    }
    const gain=knots.map(row)
    // A crease has one position and one lamp gain on both folds. Share
    // the corner while retaining the original diagonals and draw order.
    b.roomPanels(count,knots.length-1,cloth,home?'home':'lit',(k,j,point)=>{
      point.fromArray(edge(k,knots[j]))
      return gain[j]*ridges[k]
    })
  }
}

// The watcher disappears around the corner at 2.62 s and reaches the
// first kitchen light at 3.5 s. A shadow falls across the landing wall
// in between. Its edges soften over the plaster behind the lamp.
export const landingStart=2.52, landingEnd=3.49
export const landingShade=`
  float landingShadow(vec3 p,float time) {
    if(time<=${landingStart} || time>=${landingEnd} || p.z>=-.88)return 1.;
    float t=(time-${landingStart})/(${landingEnd}-${landingStart});
    float through=smoothstep(0.,.19,t)*(1.-smoothstep(.71,1.,t));
    float x=p.x-(-.552+1.19*t);
    float y=p.y-(.242-.542*t*t);
    float head=1.-smoothstep(.039,.246,length(vec2(x,.88*y)));
    float coat=(1.-smoothstep(.06,.341,abs(x+.058)))*
               (1.-smoothstep(-.285,-.047,y+.91*x*x));
    float wall=smoothstep(.88,1.54,-p.z);
    return 1.-.81*through*max(head,coat)*wall;
  }
`

/** A partially lowered linen roller above the fish shop. The timber
 * lath pulls the blind straight with a cord hanging just to one side. */
export function blind(b:Batch,p:Sample,low:boolean) {
  const cloth=0x596275
  b.panel(p(-.462,-.144,.09),p(.462,-.124,.09),p(.462,.462,.09),p(-.462,.462,.09),
    cloth,[.084,.112,.202,.169])
  b.panel(p(-.46,-.164,.095),p(.46,-.144,.095),p(.46,-.118,.096),p(-.46,-.138,.096),
    0x55494a,[.077,.113,.24,.21])
  if(low)return
  for(const i of [0,1,2,3]){
    const y=.278+i*.043
    b.panel(p(-.46,y,.094),p(.46,y,.094),p(.46,y+.043,.103),p(-.46,y+.043,.103),
      cloth,[.105,.121,.245,.171])
  }
  b.panel(p(.152,-.279,.102),p(.161,-.279,.102),p(.157,-.141,.102),p(.148,-.141,.102),
    0x988972,[.099,.068,.055,.14])
  b.panel(p(.146,-.318,.104),p(.167,-.318,.104),p(.164,-.272,.104),p(.149,-.272,.104),
    0x7c583c,[.076,.15,.24,.18])
}

/** The back wall starts 29 mm out from the facade. Fold its outer strips
 * forward into the room, behind the blind and the moving kitchen light.
 * Hold the ceiling lower at the two ends of a roof. */
export function lining(b:Batch,p:Sample,home:boolean,loft:boolean,lamp:number,light:number,lit:boolean) {
  const mat=home?'home':'lit'
  const side=lamp<0?1:-1
  const top=loft?.26:.37
  const edge=loft?.225:.304
  const tone=lit?0xb55634:0x394968
  b.panel(p(side*edge,-.47,.03),p(side*.47,-.47,.043),
    p(side*.47,.46,.043),p(side*edge,top,.03),tone,
    [.25*light,.041*light,.12*light,.52*light],mat)
  b.panel(p(-side*.47,loft?.35:top,.032),p(side*edge,top,.03),
    p(side*.47,.46,.043),p(-side*.47,.46,.043),lit?0xb87555:0x4a587a,
    [.34*light,.19*light,.037*light,.092*light],mat)
}

/** Read a different silhouette beyond the linen in each cottage. Use
 * seven panels on low and eleven on high including the two returns above.
 * This reuses the old flat gradient's triangle allowance. In particular
 * the hinged storm shutters must still fit the last lit culling block. */
export function furnishing(b:Batch,p:Sample,low:boolean,home:boolean,lamp:number,
                           light:number,kind:'pendant'|'pantry'|'books'|'print'|'ewer'|'cup') {
  const mat=home?'home':'lit'
  const side=lamp<0?-1:1
  const panel=(x:number,y:number,w:number,h:number,z:number,tint:number,base:number,top:number)=>{
    b.panel(p(x-w,y,z),p(x+w,y,z),p(x+w,y+h,z),p(x-w,y+h,z),tint,
      [base*light,base*light,top*light,top*light],mat)
  }
  if(kind==='pendant') {
    // A brass paraffin pendant hangs on the warm side of the room.
    const x=side*(.133+.151*Math.abs(lamp)), y=.103+.25*Math.abs(lamp)
    panel(x,y+.086,.008,.39-y,.046,0x4f3124,.29,.11)
    panel(x,y+.067,.039,.041,.05,0x714027,.56,.18)
    for(const s of [-1,1]){
      b.panel(p(x,y,.064),p(x+s*.118,y+.007,.051),
        p(x+s*.039,y+.077,.051),p(x,y+.083,.064),0x954329,
        [1.2*light,.26*light,.096*light,.47*light],mat)
      if(!low){
        b.panel(p(x,y-.012,.07),p(x+s*.115,y-.004,.055),
          p(x+s*.115,y+.007,.055),p(x,y,.07),0xffc47d,
          [1.22*light,.55*light,.48*light,.83*light],mat)
        b.panel(p(x,y-.069,.056),p(x+s*.04,y-.05,.052),
          p(x+s*.052,y-.023,.052),p(x,y-.023,.056),0xdb7332,
          [.65*light,.28*light,.68*light,1.3*light],mat)
      }
    }
    panel(x,y-.036,.052,.052,.054,0xffd48a,1.85,1.03)
    return
  }
  if(kind==='ewer'||kind==='cup'){
    // A squat earthenware jug above the kitchen rail. The enamel cup
    // upstairs rests on a lower ledge, clear of the chart globe.
    const jug=kind==='ewer',x=jug?-.255:-.275,y=jug?.162:-.278
    const clay=jug?0xae6237:0xb89b73,lip=jug?0xd7935c:0x3f5a61
    const edge=jug?-.133:-.16
    panel((-.461+edge)/2,y-.026,(.461+edge)/2,.026,.058,0x76432c,.17,.65)
    const levels=jug?[[0,.046],[.073,.086],[.132,.043]]:
      [[0,.046],[.021,.058],[.087,.066]]
    const wall=(j:number,s:number)=>{
      const [h,w]=levels[j]
      return p(x+s*w,y+h,.059+(j===1?.022:.009)*(1-s*s))
    }
    const glaze=(j:number,s:number)=>[.146,.46,.67][j]*(1+.52*s-.30*s*s)
    const n=low?1:2
    for(let i=0;i<n;i++)for(let j=0;j<2;j++){
      const l=2*i/n-1,r=2*(i+1)/n-1
      b.panel(wall(j,l),wall(j,r),wall(j+1,r),wall(j+1,l),clay,
        [glaze(j,l),glaze(j,r),glaze(j+1,r),glaze(j+1,l)].map(k=>k*light),mat)
    }
    const handle=jug?[[.042,.118],[.11,.129],[.13,.088],[.063,.052]]:
      [[.052,.076],[.108,.076],[.112,.041],[.046,.016]]
    const bend=(i:number,scale:number)=>{
      const [u,v]=handle[i],mid=jug?.09:.046
      return p(x+.061+(u-.061)*scale,y+mid+(v-mid)*scale,.055)
    }
    for(const i of low?[0,1]:[0,1,2]){
      const j=low&&i===1?3:i+1
      b.panel(bend(i,1.18),bend(j,1.18),bend(j,.76),bend(i,.76),clay,
        [.68,.83,.27,.32].map(k=>k*light),mat)
    }
    if(!low){
      const [h,w]=levels[2]
      b.panel(p(x-w,y+h-.003,.071),p(x+w,y+h-.003,.071),
        p(x+w+.007,y+h+.012,.069),p(x-w-(jug?.029:.007),y+h+(jug?.021:.012),.069),
        lip,[.22,.51,1.04,.51].map(k=>k*light),mat)
    }
    return
  }
  const x=-side*.149
  if(kind==='books') {
    // Three upright volumes and a pilot book propped against the end.
    const ink=[0x623b31,0x354441,0x995231,0x554040]
    panel(x,.058,.208,.033,.049,0x5d3025,.25,.71)
    for(let i=0;i<4;i++){
      const y=[.247,.204,.225,.245][i],a=x+side*(i===3?.143:i*.075-.134)
      const tilt=i===3?-.063*side:0
      b.panel(p(a-.032,.091,.042),p(a+.032,.091,.042),
        p(a+.032+tilt,y,.042),p(a-.032+tilt,y,.042),ink[i],[.19*light,.22*light,.42*light,.29*light],mat)
      if(!low)panel(a+.8*tilt,y-.031,.027,.013,.046,0xcc964f,.47,.28)
    }
    return
  }
  if(kind==='pantry') {
    // Uneven stoneware on a wall shelf. The return and the shade of the
    // table lamp are in front of these vessels when seen from the side.
    panel(x,.067,.194,.033,.045,0x633726,.15,.51)
    for(let i=0;i<2;i++) {
      const u=x+(i===0?-.072:.054),y=i?.223:.169
      const pigment=i?0x705640:0x514331
      b.panel(p(u-.041,.1,.04),p(u+.041,.1,.04),
        p(u+.052,y,.04),p(u-.052,y,.04),pigment,
        [.13*light,.19*light,.52*light,.31*light],mat)
      panel(u,y,.034,i?.053:.023,.04,pigment,.36,.15)
      if(!low){
        b.panel(p(u-.052,y,.042),p(u+.052,y,.042),
          p(u+.026,y+.02,.042),p(u-.027,y+.02,.042),pigment,
          [.42*light,.56*light,.27*light,.18*light],mat)
        panel(u,y+(i?.048:.018),.039,.015,.044,0xb3784a,.19,.56)
      }
    }
    return
  }
  // A small harbour study in a deep frame. The sky in the print is
  // muted by the same amber light that reaches the plaster around it.
  panel(x,.109,.165,.227,.034,0x633832,.21,.36)
  b.panel(p(x-.14,.137,.04),p(x+.14,.137,.04),p(x+.14,.308,.04),p(x-.14,.308,.04),
    0xc99469,[.61*light,.32*light,.17*light,.33*light],mat)
  panel(x,.137,.14,.057,.044,0x825946,.21,.5)
  const sail=new Color(0xa15c38).multiplyScalar(light*.4)
  b.tri(p(x-.083,.209,.046),p(x,.197,.046),p(x-.013,.281,.046),sail,mat)
  b.tri(p(x+.067,.201,.046),p(x+.014,.196,.046),p(x-.002,.264,.046),sail.multiplyScalar(.68),mat)
  panel(x,.109,.168,.014,.042,0xc88b57,.21,.59)
  if(!low) {
    panel(x-.152,.122,.009,.201,.041,0xb17949,.29,.56)
    // The lamp stands below and to the left. The projecting frame
    // shades the plaster on the other side, up towards the lintel.
    b.panel(p(x+.164,.109,.035),p(x+.203,.143,.035),
      p(x+.203,.369,.035),p(x+.164,.336,.035),0x8e4631,
      [.26*light,.62*light,.45*light,.19*light],mat)
    b.panel(p(x-.061,.177,.048),p(x+.054,.18,.048),
      p(x+.092,.194,.048),p(x-.082,.191,.048),0x5d3827,
      [.17*light,.19*light,.27*light,.34*light],mat)
    b.panel(p(x-.165,.336,.035),p(x+.164,.336,.035),
      p(x+.203,.369,.035),p(x-.126,.369,.035),0x8e4631,
      [.29*light,.19*light,.45*light,.54*light],mat)
  }
}
