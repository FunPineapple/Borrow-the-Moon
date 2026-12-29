import { Color } from 'three'
import type { Batch, Point } from './batch'

interface Case {
  w:number; h:number; x:number; rail:number
  home:boolean; kitchen:boolean
}

// The outer sash slides past the inner one. The meeting rail and the pane
// cut list must use precisely the same two tracks, even on the dormers.
export function sashGlass(upper:boolean,small:boolean) {
  return small?(upper?-.078:-.095):(upper?-.143:-.174)
}

type Cut=[height:number,depth:number,gain:number]

// Stone enters the opening under the wood. The cheeks die into the
// inclined bed, the return behind them belongs to the house wall.
function dressings(b:Batch,west:boolean,shuttered:boolean) {
  const stone=west?0x978a7a:0x928679
  const frame=shuttered?.215:west?.091:.083
  const lip=frame+.023,nose=frame+.052
  const span=(half:number,section:Cut[],colour:number)=>{
    const p=(x:number,i:number):Point=>[x,section[i][0],section[i][1]]
    for(let i=1;i<section.length;i++){
      const c=section[i-1][2],d=section[i][2]
      b.panel(p(-half,i-1),p(half,i-1),p(half,i),p(-half,i),
        colour,[.91*c,c,.96*d,d],'schist')
    }
    for(const side of [-1,1]){
      const end=(i:number)=>p(half*side,side<0?i:section.length-1-i)
      const edge=new Color(colour).multiplyScalar(side<0?.51:.63)
      b.quad(end(0),end(1),end(2),end(3),edge,'schist')
      b.quad(end(0),end(3),end(4),end(5),edge,'schist')
    }
  }
  span(.482,[
    [-.605,-.095,.21],[-.598,nose-.028,.43],[-.586,nose,.66],
    [-.539,nose,.97],[-.529,nose-.013,1.17],[-.511,-.095,.42],
  ],0x9e998f)
  span(.463,[
    [.511,-.095,.18],[.511,lip-.013,.42],[.521,lip,.71],
    [.575,lip,.91],[.584,lip-.018,.84],[.59,-.095,.53],
  ],stone)
  for(const s of [-1,1]){
    const inside=shuttered?.383:.397
    const cheek=(x:number,z:number,y:number):Point=>[x*s,y,z]
    const strip=(l:number,z:number,r:number,d:number,c:number,k:number)=>{
      const p=cheek(l,z,-.531),q=cheek(r,d,-.531)
      const t=cheek(r,d,.512),u=cheek(l,z,.512)
      if(s>0)b.panel(p,q,t,u,stone,[c,k,.63*k,.57*c],'schist')
      else b.panel(q,p,u,t,stone,[k,c,.57*c,.63*k],'schist')
    }
    strip(.406,.014,inside,frame-.008,.49,.78)
    strip(inside,frame-.008,inside+.011,frame,.85,1.14)
    strip(inside+.011,frame,.435,frame,.95,.81)
    strip(.435,frame,.449,.008,.72,.28)
  }
}

// A tapered dog is let into each raised stone cheek. The knuckle is on
// the exact axis of the moving ledgers, well clear of the new glass.
function pintles(b:Batch) {
  b.markMetal(()=>{
    for(const s of [-1,1])for(const y of [-.321,.312]){
      const at=(u:number,v:number,z:number):Point=>[s*u,y+v,z]
      const toe=(v:number)=>at(.388,v*.036,.210)
      const heel=(v:number)=>at(.423,v*.036,.210)
      const eye=(v:number)=>at(.383,v*.019,.270)
      const tip=(v:number)=>at(.405,v*.019,.270)
      b.panel(toe(-1),eye(-1),eye(1),toe(1),0x504435,[.47,.83,.99,.61],'joinery')
      b.panel(tip(-1),heel(-1),heel(1),tip(1),0x443b32,[.84,.51,.7,1.11],'joinery')
      for(const t of [-1,1]){
        b.panel(toe(t),heel(t),tip(t),eye(t),t>0?0x746451:0x3c312b,[.61,.52,1.07,.87],'joinery')
      }
      b.cyl(s*.394,y,.27,.014,.016,.099,0x695743,7,0,0,0,'joinery')
    }
  })
}

type Rim=[Point,Point,Point,Point]
const rim=(r:number,h:number,z:number):Rim=>[[-r,-h,z],[r,-h,z],[r,h,z],[-r,h,z]]

/** No. 13 has two sliding sashes and a fixed box set back inside each
 * stone opening. The rear arris is the edge of the real room lining. */
export function sashCase(b:Batch,{w,h,x,rail,home,kitchen}:Case) {
  const small=h<.74,watch=home&&x<0&&!small
  const trim=home?0xaaa694:0x64838a
  const slider=small?0x685348:kitchen?0x85918b:x<0?0xaaa694:0xa39c87
  const r=w*.5-(small?.041:.059),t=h*.5-(small?.041:.06)
  const back=small?-.127:-.210,front=small?-.045:-.095
  const seat=small?-.052:-.105,bead=r+(small?.024:.038),head=t+(small?.022:.031)
  const wear=(x<0?-.0016:.0012)*(home?1:-1)
  // Miter corresponding edges, including each short return into the
  // groove. Corner gains follow the overhang and the depth of the seat.
  const join=(a:Rim,c:Rim,colour:number,g:number,k:number,omit=-1)=>{
    for(let i=0;i<4;i++){
      if(i===omit)continue
      const j=(i+1)%4
      const light=i===0?1.07:i===2?.72:i===1?.91:1
      const u=light*(a[i][1]>0?.73:.94),v=light*(a[j][1]>0?.76:1)
      b.panel(a[i],a[j],c[j],c[i],colour,[g*u,g*v,k*v,k*u],'joinery')
    }
  }
  if(small){
    // The attic has folded timber trim over the lead cheek, rather than
    // the freestone drip and head used at the two floors below.
    const skirt=rim(.294,.347,-.002),lip=rim(.289,.336,.060)
    const arris=rim(.257,.312,.067),throat=rim(.25,.305,0)
    join(skirt,lip,0x665b51,.39,.73)
    join(lip,arris,0x908371,.88,1.16)
    join(arris,throat,0x695c53,.85,.43)
  }else dressings(b,x<0,watch)
  const outer=small?rim(.252,.307,front):rim(.409,.545,front)
  const stop=rim(bead+.007,head+.005,front)
  const groove=rim(bead,head,seat)
  join(outer,stop,trim,.51,1.03)
  join(stop,groove,trim,1.1,.61)

  const crown=sashGlass(true,small),base=sashGlass(false,small)
  for(const upper of [false,true]){
    const glass=upper?crown:base,face=glass+(small?.016:.025)
    const skip=upper?0:2
    const half=(r:number,h:number,z:number)=>{
      const edge=rim(r,h,z)
      edge[skip][1]=edge[(skip+1)%4][1]=rail
      return edge
    }
    const start=half(bead,head,seat),rimSeat=half(bead,head,face)
    const width=(small?.009:.015)+(upper?wear:-wear)
    const putty=half(r+width,t+width,face),bed=half(r,t,glass)
    const lining=half(small?.22:.345,small?.275:.479,back)
    join(start,rimSeat,0x594e43,.72,.39,skip)
    join(rimSeat,putty,slider,upper?.78:.62,1.06,skip)
    join(putty,bed,slider,1.17,.63,skip)
    join(bed,lining,0x705444,.61,.32,skip)

    // A hand-planed fillet runs to the rail on each track independently.
    // A slight cant gives the two short bars different worn shoulders.
    const radius=small?.013:.017,ridge=glass+(small?.011:.017)
    const top=t+width,lo=upper?rail:-top,hi=upper?top:rail
    const point=(u:number,y:number,z:number):Point=>[u+wear*(y-rail),y,z]
    const facet=(l:number,z:number,right:number,d:number,g:number,k:number)=>{
      b.panel(point(l,lo,z),point(right,lo,d),point(right,hi,d),point(l,hi,z),
        trim,[g,k,.76*k,.72*g],'joinery')
    }
    facet(-radius,glass,-radius*.51,ridge,.49,.81)
    facet(-radius*.51,ridge,radius*.46,ridge,.83,1.13)
    facet(radius*.46,ridge,radius,glass,1.02,.57)
  }

  const reach=small?.016:.024,proud=crown+(small?.024:.036)
  const bar:Cut[]=[
    [-reach,base-.002,.41],[-reach,crown+.005,.57],[-reach*.57,proud,.77],
    [reach*.53,proud,1.06],[reach,proud-.009,1.32],[reach,crown-.002,.66],
  ]
  const p=(x:number,i:number):Point=>[x,rail+bar[i][0],bar[i][1]]
  for(let i=1;i<bar.length;i++){
    const c=bar[i-1][2],d=bar[i][2]
    b.panel(p(-bead,i-1),p(bead,i-1),p(bead,i),p(-bead,i),
      kitchen?0x506875:slider,[.87*c,c,d,.92*d],'joinery')
  }
  if(watch)pintles(b)
  return {single:false,transom:false,extra:false}
}
