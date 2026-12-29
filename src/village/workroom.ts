import type { Batch, Point } from './batch'
import { furnishing } from './interior'

type Sample=(u:number,v:number,z:number)=>Point
type Work='balance'|'linen'|'rope'|'ladder'|'herbs'|'jug'

/** Just one working window per house. The door and the gable face
 * different directions at the hoist, the loft and the herb window. */
export function workroom(seed:number,x:number,y:number,yaw:number):Work|undefined {
  if(yaw===0 && x<0 && y<2) {
    if(seed===3)return 'balance'
    if(seed===7)return 'linen'
    if(seed===4)return 'jug'
  }
  if(yaw<0){
    if(seed===16&&y<2)return 'rope'
    if(seed===18&&y>4)return 'ladder'
    if(seed===9&&y<2)return 'herbs'
  }
}

/** Reuse the dresser, wall shelf and one curtain fold on each side.
 * The table lamp remains in place except where a pendant hangs over
 * the counter or from the rafters. No change to the shutter range. */
export function stock(b:Batch,p:Sample,low:boolean,light:number,work:Work,shelf:number,lamp:number) {
  const panel=(a:Point,c:Point,d:Point,e:Point,color:number,levels:number[])=>{
    b.panel(a,c,d,e,color,levels.map(x=>x*light))
  }
  const strip=(l:number,r:number,y:number,h:number,z:number,color:number,lo:number,hi:number)=>{
    panel(p(l,y,z),p(r,y,z),p(r,y+h,z),p(l,y+h,z),color,[lo,lo,hi,hi])
  }
  if(work==='ladder') {
    // The loft ladder pitches away from the sill, with the toe of each
    // tread just proud of the stiles. The right stile throws a shadow on
    // the wall, past the lower shelf of the attic.
    furnishing(b,p,low,false,lamp,.74*light,'pendant')
    const step=(u:number,v:number,z:number)=>p(u-.178-.122*v,v,z-.043*v)
    const timber=0x764331
    for(const s of [-1,1]) {
      const u=s*.145
      panel(step(u-.021,-.47,.071),step(u+.021,-.47,.071),
        step(u+.021,.46,.071),step(u-.021,.46,.071),timber,[.17,.37,.51,.22])
      panel(step(u+.021,-.47,.071),step(u+.029,-.47,.057),
        step(u+.029,.46,.057),step(u+.021,.46,.071),0xbb7443,[.56,.24,.19,.89])
    }
    for(let j=0;j<6;j++) {
      const v=-.392+.151*j
      panel(step(-.125,v,.063),step(.124,v,.063),step(.124,v+.028,.063),
        step(-.125,v+.028,.063),timber,[.18,.29,.53,.22])
      if(!low)panel(step(-.125,v+.028,.063),step(.124,v+.028,.063),
        step(.124,v+.04,.05),step(-.125,v+.04,.05),0xbf8958,[.42,.91,.45,.36])
    }
    panel(p(-.47,.247,.044),p(.34,.392,.043),p(.34,.464,.042),p(-.47,.464,.044),
      0x754431,[.44,.39,.12,.06])
    panel(p(-.47,.225,.044),p(.34,.37,.043),p(.34,.392,.043),p(-.47,.247,.044),
      timber,[.13,.42,.37,.21])
    if(!low){
      strip(.145,.47,-.349,.037,.048,timber,.11,.41)
      strip(.231,.263,-.47,.121,.047,timber,.11,.32)
      panel(p(.205,-.312,.046),p(.47,-.312,.046),p(.47,-.103,.046),
        p(.223,-.103,.046),0x905331,[.17,.09,.49,.71])
      for(const v of [-.27,-.14])strip(.204,.47,v,.024,.049,timber,.16,.24)
    }
    return
  }

  // The edge of the board is 44 mm in front of the back of the counter.
  // Rest everything below on this common plane, including the lamp foot.
  const wood=work==='balance'?0x695046:0x693823
  panel(p(-.47,shelf,.044),p(.47,shelf,.044),p(.47,shelf,.088),p(-.47,shelf,.088),
    0xcb8d56,[.38,.44,.67,.21])
  panel(p(-.47,-.47,.083),p(.47,-.47,.083),p(.47,shelf,.088),p(-.47,shelf,.088),
    wood,[.097,.11,.32,.21])
  if(!low){
    strip(-.47,.47,shelf-.037,.037,.09,wood,.25,.84)
    strip(-.47,.47,shelf-.056,.014,.09,0x402823,.29,.12)
  }
  if(work==='balance') {
    // One pan of the shop balance hangs by the left light. The short
    // arm carries a counterweight, in shadow against the brass pendant.
    furnishing(b,p,low,false,lamp,.87*light,'pendant')
    const brass=0x96643d
    if(low){
      // No dresser in this light on the low tier. Four panels left.
      strip(-.19,-.176,.105,.361,.068,brass,.54,.19)
    }else{
      strip(-.102,-.089,.157,.31,.062,0x614332,.28,.11)
      panel(p(-.228,.117,.066),p(.051,.157,.066),p(.051,.179,.066),
        p(-.228,.135,.066),brass,[.32,.38,.76,.41])
      strip(-.199,-.177,.099,.04,.068,brass,.33,.67)
      strip(.032,.043,.083,.082,.067,brass,.41,.22)
      panel(p(.009,.024,.064),p(.068,.024,.064),p(.056,.092,.064),p(.02,.092,.064),
        0x523834,[.23,.13,.42,.78])
      strip(.008,.024,.03,.039,.066,brass,.17,.49)
    }
    for(const s of [-1,1]){
      const u=-.186+s*.131
      panel(p(u-.006,-.049,.077),p(u+.005,-.049,.077),
        p(-.182,.112,.07),p(-.192,.112,.07),0x614535,[.37,.66,.45,.27])
    }
    panel(p(-.259,-.096,.089),p(-.114,-.096,.089),p(-.047,-.044,.074),
      p(-.328,-.044,.074),brass,[.19,.22,.64,.31])
    if(!low){
      for(const s of [-1,1])panel(p(-.186,-.057,.094),p(-.186+s*.142,-.044,.074),
        p(-.186+s*.142,-.034,.074),p(-.186,-.043,.094),0xd49652,[.35,.32,.71,.9])
      panel(p(-.19,-.046,.092),p(-.181,-.046,.092),p(-.182,.112,.07),p(-.19,.112,.07),
        brass,[.33,.48,.68,.19])
    }
    return
  }
  if(work==='linen'){
    // A stack of towels beside the iron. Each selvedge curls back into
    // the stack, leaving a narrow band of dark cloth in the fold.
    const colors=[0x8e533d,0xd3b295,0xb69778,0x484854,0xc7a381]
    let bottom=shelf
    for(let i=0;i<5;i++){
      const x=-.151+.019*Math.sin(i*5),w=.188-.011*i,top=bottom+.047+.008*Math.cos(i*8)
      const z=.081-.004*Math.sin(i*2.51),tint=colors[i]
      const l=x-w,r=x+w,v=top-.012
      panel(p(l,bottom,z),p(r,bottom,z),p(r,v,z),p(l,v,z),
        tint,[.072,.142,.41,.21])
      panel(p(l,v,z),p(r,v,z),p(r-.019,top,z-.012),p(l+.015,top,z-.012),
        tint,[.21,.41,.51,.16])
      if(!low){
        panel(p(r,bottom,z),p(r+.023,bottom+.012,z-.019),
          p(r+.018,v-.003,z-.018),p(r,v,z),tint,[.068,.31,.71,.41])
        strip(l+.006,r-.024,bottom+.012,.006,z+.002,tint,.09,.25)
      }
      bottom=top
    }
    panel(p(-.312,bottom-.012,.064),p(-.034,bottom-.012,.064),
      p(-.042,bottom+.019,.055),p(-.26,bottom+.012,.055),0x8f7361,[.11,.21,.56,.17])
  }else if(work==='rope'){
    // Two unequal hanks of tarred cord hung over a timber peg. The
    // inner edge gets very little light on the side away from the lamp.
    const rope=0x875937
    if(low)strip(-.279,-.142,.183,.046,.095,rope,.18,.6)
    else strip(-.234,-.176,.245,.053,.048,0xa5774d,.16,.64)
    for(let k=0;k<(low?1:2);k++){
      const loop=(i:number,r:number)=>{
        const a=i*Math.PI*.25,s=Math.sin(a),c=Math.cos(a)
        return p(-.194+(.104-.037*k+r)*s*(1-.32*c)-.021*c,
          .074+(.222-.04*k+r)*c*(1+.32*s*s),.066+.009*k+.014*s)
      }
      for(let i=0;i<8;i++){
        const e=.25+.19*Math.cos(i*.785)
        panel(loop(i,-.019),loop(i+1,-.019),loop(i+1,.019),loop(i,.019),
          rope,[.084,.17,.31+e,.21+e])
      }
    }
    for(const s of [-1,1]){
      const end=-.215+.037*s
      panel(p(-.144+.036*s,end,.078),p(-.129+.036*s,end+.013,.078),
        p(-.19+.024*s,.206,.089),p(-.206+.024*s,.211,.089),rope,[.11,.36,.58,.17])
      if(!low)strip(-.276,-.116,.185+s*.016,.026,.091,rope,.17,.68)
    }
  }else if(work==='jug'){
    // Turn the shoulders and belly out from the wall. The narrow spout
    // leans towards the lamp, leaving a gap inside the loop handle.
    const clay=0xb47a51
    const profile=[[0,.068],[.039,.103],[.119,.113],[.174,.059],[.221,.051],[.231,.064],[.246,.064]]
    const rows=low?[0,2,3,4,6]:[0,1,2,3,4,5,6],columns=low?[-1,0,1]:[-1,-.51,.36,1]
    const turn=(j:number,s:number)=>{
      const [h,r]=profile[j]
      return p(.142+r*s-(j>=5?.029*Math.max(0,-s):0),shelf+h,.057+r*.32*(1-s*s))
    }
    const shade=(j:number,s:number)=>[.132,.38,.68,.51,.45,.21,.74][j]*(.78-.39*s-.35*s*s)
    for(let i=1;i<columns.length;i++)for(let j=1;j<rows.length;j++){
      const s=columns[i-1],t=columns[i],a=rows[j-1],c=rows[j]
      panel(turn(a,s),turn(a,t),turn(c,t),turn(c,s),clay,
        [shade(a,s),shade(a,t),shade(c,t),shade(c,s)])
    }
    const handle=[[.19,.208],[.292,.199],[.303,.152],[.233,.085]]
    const bend=(i:number,r:number)=>p(handle[i][0]+r*Math.sin(i),shelf+handle[i][1]+r*Math.cos(i),.062)
    for(let i=0;i<3;i++)panel(bend(i,-.012),bend(i+1,-.012),bend(i+1,.012),bend(i,.012),
      clay,[.06,.11,.37,.41])
  }else{
    // Long leaves turn over the sides of a stone pot above the steps.
    const clay=0x87533a
    for(const s of [-1,1]){
      panel(p(-.191,shelf,.082),p(-.191+.071*s,shelf,.054),
        p(-.191+.093*s,shelf+.118,.054),p(-.191,shelf+.118,.088),
        clay,[.094,.14,.18+s*.14,.54])
    }
    strip(-.29,-.093,shelf+.099,.024,.09,clay,.31,.79)
    for(let k=0;k<8;k++){
      const x=(k-3.5)*.057,y=.118+.037*Math.sin(2.4*k)
      const z=.077-.009*Math.cos(2.33*k)
      const a=p(-.183+x*.19,shelf+.113,z),u=-.191+.65*x,h=shelf+y+.142-.28*Math.abs(x)
      const l=p(u-.026,h,z-.012),r=p(u+.022,h+.011,z+.009)
      const tip=p(-.191+x,shelf+y+.214-3.3*x*x,z)
      const green=k%3===0?0x878444:0x68632e
      if(low)panel(a,r,tip,l,green,[.086,.47,.21,.11])
      else{
        const rib=p(u,h+.023,z+.012)
        panel(a,r,tip,rib,green,[.086,.57,.36,.15])
        panel(a,rib,tip,l,green,[.086,.19,.27,.094])
      }
    }
    if(!low)for(const s of [-1,1])panel(p(-.189,shelf+.106,.094),
      p(-.164+.082*s,shelf+.165,.093),p(-.188+.15*s,shelf+.068,.089),
      p(-.21+.083*s,shelf+.141,.095),0x5f5832,[.17,.39,.28,.081])
  }
}
