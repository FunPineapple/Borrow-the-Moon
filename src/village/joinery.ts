import { Color } from 'three'
import type { Batch, Point } from './batch'

const casings=[0x674939,0x82908a,0x577881,0x526766,0x534941,0x87857f]
type Section=[height:number,depth:number,light:number]

// A projecting stone is dressed on five sides. Follow the actual pitch of
// its nose around both ends, leaving the bed buried in the wall unmeshed.
function dressed(b:Batch,half:number,section:Section[],colour:number,endLight=.38) {
  const end=(x:number,i:number):Point=>[x,section[i][0],section[i][1]]
  for(let i=1;i<section.length;i++){
    const a=section[i-1][2],c=section[i][2]
    b.panel(end(-half,i-1),end(half,i-1),end(half,i),end(-half,i),
      colour,[.86*a,a,c,.92*c],'schist')
  }
  // The reveal receives little sky where it meets the masonry. Keep the
  // shadow all the way round the section, including the two end planes.
  const edge=new Color(colour).multiplyScalar(endLight)
  for(const x of [-half,half]){
    const e=(i:number)=>end(x,x<0?i:section.length-1-i)
    b.quad(e(0),e(1),e(2),e(3),edge,'schist')
    if(section.length===5)b.tri(e(0),e(3),e(4),edge,'schist')
    if(section.length===6)b.quad(e(0),e(3),e(4),e(5),edge,'schist')
  }
}

// One stone spans the opening. A cut arris and a darker bed keep it
// distinct from the repointed courses beneath the awning.
export function doorHead(b:Batch,colour:number){
  dressed(b,.548,[
    [1.925,0,.24],[1.925,.163,.39],[1.943,.190,.63],
    [2.103,.190,.76],[2.115,.167,.54],[2.115,0,.27],
  ],colour,.16)
}

// A single dressed lintel sits over each shop door. The exposed lower
// corner has lost a little more stone than the one under the slate hood.
export function shopHead(b:Batch,covered:boolean){
  dressed(b,.5685,[
    [1.925,-.04,.24],[1.925,.163,.39],[covered?1.940:1.947,.190,.73],
    [2.102,.190,covered?.65:.87],[2.115,.174,covered?.58:1.04],[2.115,-.04,.29],
  ],0xb7ad9e,covered?.27:.39)
}

// The arch over the market windows has a shallow rise. Its cut stones
// spread out from the opening, with the timber head following the soffit.
function arch(b:Batch,r:number,y:number,z:number,rise:number,colour:number) {
  const edge=(u:number,top:boolean,d:number):Point=>
    [u*(top?r+.066:r),y-u*u*rise+(top?.076:0),d]
  for(let i=0;i<6;i++){
    const a=i/3-1,c=(i+1)/3-1
    const gain=[.82,.96,.74,.91,1,.81][i]
    b.panel(edge(a,false,z),edge(c,false,z),edge(c,true,z),edge(a,true,z),
      colour,[gain*.61,gain*.79,gain,.98*gain],'schist')
    b.quad(edge(a,true,z),edge(c,true,z),edge(c,true,0),edge(a,true,0),colour,'schist')
    b.panel(edge(a,false,0),edge(c,false,0),edge(c,false,z),edge(a,false,z),
      colour,[.19,.19,.48,.48],'schist')
  }
  for(const u of [-1,1]){
    // The springing stone bears on the full width of the side pier.
    const foot=(d:number):Point=>[u*(r+.059),y-rise,d]
    const a=u<0?0:z,c=z-a
    b.tri(edge(u,false,z),foot(z),edge(u,true,z),colour,'schist')
    b.quad(edge(u,false,a),edge(u,false,c),foot(c),foot(a),colour,'schist')
    b.quad(foot(a),foot(c),edge(u,true,c),edge(u,true,a),colour,'schist')
  }
}

interface Frame {
  w:number; h:number; x:number; seed:number; deep:number; rail:number
  near:boolean; home:boolean; kitchen:boolean; litRoom:boolean
}

/** Build the exposed faces of a sash from the masonry to the room.
 * The glass and bars share their cut list, including unequal top lights. */
export function windowFrame(b:Batch,{w,h,x,seed,deep,rail,near,home,kitchen,litRoom}:Frame) {
  const r=w*.5,y=h*.5,small=h<.74
  const quay=near&&!small,keeper=seed===11
  const trim=keeper?(home?0xaaa694:0x64838a):casings[seed%casings.length]
  const slider=small?(litRoom?0x655044:0x637882):kitchen?0x85918b:
    seed===7?0x715344:seed===3?0x667372:trim
  const slate=seed===7||seed===3||seed===13
  const cap=slate?0x706660:0x948778
  const sill=small?0x635e5b:slate?0x626773:keeper?0x9e998f:0x847b6e
  const glass=deep-.011, lip=deep+.023, nose=deep+.064
  const bed=-y+.008, head=y-.009
  const rise=quay&&(seed===3||seed===18)?.066:0
  dressed(b,r+.101,quay?[
    [-y-.087,0,.27],[-y-.083,nose-.035,.44],[-y-.066,nose,.68],
    [-y-.017,nose,1],[-y-.005,nose-.014,1.24],[bed,0,.57],
  ]:[
    [-y-.075,0,.33],[-y-.064,nose,.61],[-y-.008,nose,1.16],[bed,0,.54],
  ],sill)
  if(rise)arch(b,r,head,lip,rise,cap)
  else dressed(b,r+.073,quay?[
    [head,0,.18],[head,lip-.016,.42],[head+.012,lip,.76],
    [y+.055,lip,.95],[y+.068,0,.59],
  ]:[
    [head,0,.24],[head,lip,.54],[y+.057,lip,.9],[y+.067,0,.51],
  ],cap)

  // Splay the masonry back to the facade. Deep returns and a shadow at
  // the stop separate the old paint from the stone on either side.
  const ridge=head+(quay&&!rise?.012:0)
  for(const side of [-1,1]){
    const cheek=(u:number,d:number,v:number):Point=>[side*(r+u),v,d]
    const strip=(a:number,z:number,c:number,t:number,colour:number,p:number,q:number)=>{
      const bottom=-y-.01,top=ridge-rise
      if(side>0)b.panel(cheek(c,t,bottom),cheek(a,z,bottom),cheek(a,z,top),cheek(c,t,top),
        colour,[q,p,.47*p,.56*q],'schist')
      else b.panel(cheek(a,z,bottom),cheek(c,t,bottom),cheek(c,t,top),cheek(a,z,top),
        colour,[p,q,.56*q,.47*p],'schist')
    }
    strip(.059,0,.042,lip-.009,cap,.32,.86)
    strip(.042,lip-.009,0,lip,cap,.94,.72)
  }
  const loop=(a:number,bottom:number,top:number,z:number):Point[]=>{
    const result:Point[]=[[-a,bottom,z],[a,bottom,z]]
    const n=rise?6:1
    for(let i=0;i<=n;i++){
      const t=1-2*i/n
      result.push([a*t,top-rise*t*t,z])
    }
    return result
  }
  let rim=loop(r,-y-.01,ridge,lip)
  const band=(next:Point[],colour:number,g:number,k:number,paint=false)=>{
    for(let i=0;i<rim.length;i++){
      const j=(i+1)%rim.length
      const side=i===1?1:j===0?-1:0
      const light=side?1+.13*side*Math.cos(seed+x):i===0?1.09:.78
      b.panel(rim[i],rim[j],next[j],next[i],paint&&i===0?slider:colour,
        [g*light,g*light,k*light,k*light],'joinery')
    }
    rim=next
  }
  const f=small?.041:.059
  if(quay){
    band(loop(r-.009,bed-.004,head-.004,glass+.012),0x625149,.9,.53)
    band(loop(r-.018,bed+.004,head-.012,glass+.029),trim,.62,1.07,true)
  }
  band(loop(r-f+.014,bed+f-.018,head-f+.021,glass+.025),trim,.88,1.07,true)
  // The putty slopes inward. Keep a continuous dark return all the way
  // to the back wall, even where the player can look past the curtain.
  band(loop(r-f,bed+f-.005,head-f+.007,glass),slider,1.21,.67)
  band(loop(r-.014,-y+.011,y-.011,.025),0x483533,.69,.19)

  // A proud meeting rail casts a little shadow over the lower light.
  // The narrower glazing bars are bedded into it, below its upper arris.
  const bar=(vertical:boolean,mid:number,lo:number,hi:number,radius:number,depth:number,colour:number)=>{
    const p=(u:number,v:number,d:number):Point=>vertical?[mid-v,u,d]:[u,mid+v,d]
    const facet=(a:number,z:number,c:number,t:number,g:number,k:number)=>
      b.panel(p(lo,a,z),p(hi,a,z),p(hi,c,t),p(lo,c,t),colour,[g,.93*g,.93*k,k],'joinery')
    const half=radius*.56
    facet(-radius,glass-.002,-half,depth,vertical?.48:.26,.74)
    facet(-half,depth,half,depth,vertical?.63:.76,vertical?.86:1.07)
    facet(half,depth,radius,glass-.002,vertical?.78:1.34,.56)
    if(quay&&!vertical&&mid===rail)for(const end of [lo,hi]){
      const a=end===lo?radius:-radius,c=.56*a
      b.quad(p(end,-a,glass-.002),p(end,-c,depth),p(end,c,depth),p(end,a,glass-.002),colour,'joinery')
    }
  }
  const single=w<.56&&!home
  const transom=!single&&!keeper&&(seed===18||seed===4||seed===14)
  const extra=!small&&!transom&&seed%3===0
  const top=y-f,foot=-y+f
  if(!single)bar(true,0,transom?rail:foot,top,small?.013:.017,glass+.017,trim)
  // Below the landing the meeting rails are painted with the same
  // deep blue as the lower lights, where their upper face sees the sky.
  bar(false,rail,-r+f-.011,r-f+.011,small?.016:.024,glass+.036,kitchen?0x506875:slider)
  if(extra)bar(false,.237*h,-r+f-.009,r-f+.009,.012,glass+.015,trim)
  return {single,transom,extra}
}
