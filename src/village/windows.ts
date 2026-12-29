import { Color } from 'three'
import type { Batch, Mat, Point } from './batch'
import { blind, curtain, furnishing, lining, roomFalloff } from './interior'
import { windowFrame } from './joinery'
import { sashCase, sashGlass } from './sashCase'
import { groundRoom } from './groundRoom'
import { upperRoom } from './upperRoom'
import { dormerRoom } from './dormerRoom'
import { sashLinen } from './sashLinen'
import { netStock } from './netStock'
import { panStock } from './panStock'
import { atShop, insideShop, recess } from './stall'
import { stock, workroom } from './workroom'

interface Opening {
  x:number; y:number; z:number; yaw:number; w:number; h:number
  seed:number; home:boolean; lit:boolean; shutters:boolean; west?:boolean
}

const paint=[0x334d55,0x663930,0x283f49,0x364746,0x443635]
const rooms=[0xff821a,0xffb248,0xff9434,0xff7415,0xffbe65,0xf57221]
const unit=(c:number,k:number)=>new Color(c).multiplyScalar(k)

/** No.13 has six openings through the street wall and roof. Every room
 * is built in its own sash frame, with positive z towards the harbour.
 * Keep the exterior lamp timing separate from the room behind the glass. */
function homeSash(b:Batch,{x,y,z,w,h,home,west=false}:Opening) {
  const small=h<.74, left=small?west:x<0, watch=home&&left&&!small
  const id=(small?8:home?6:4)+(left?0:1)
  const rail=(!small&&left?-.175:-.022)*h
  b.push(x,y,z,0)
  const bars=sashCase(b,{w,h,x,rail,home,kitchen:!home})
  if(watch)b.markSash()
  b.room(id,()=>{
    if(small)dormerRoom(b,left)
    else if(home)upperRoom(b,left)
    else groundRoom(b,left)
    sashLinen(b,id)
  })
  if(home) {
    const deep=small?.147:.199
    const a=w*(small&&left?-.14:x>0?-.19:.23),v=h*(small&&left?.076:-.08)
    const tint=small?(left?0xff9635:0xffb858):left?0xffbb64:0xffa850
    const power=small?(left?.26:.37):left?.47:.43
    // Trace warm light from just inside the splayed reveal. Keep the
    // weak haze in front of the sash, where it catches the sea air.
    b.spill(a,v,small?-.032:-.094,small?1.31:1.99,power*.94,true,{w,h,rail,...bars})
    b.glow(a,v,deep+.055,w*(watch?2.14:2.49),unit(tint,(watch?.68:.47)*power),true)
  }
  const glass=watch?0x554f59:home?0x53607c:0x7e95af
  for(const upper of [false,true])for(const side of [-1,1]){
    const l=side<0?-.457*w:0,r=side>0?.457*w:0
    const bottom=upper?rail:-.463*h, top=upper?.463*h:rail
    const d=sashGlass(upper,small)
    const gain=.97+.15*Math.sin(143+4*side+(upper?9:-9)+x+y)
    b.panel([l,bottom,d],[r,bottom,d],[r,top,d],[l,top,d],glass,
      [.68,.87,1.16,1.04].map(n=>n*gain),'pane')
  }
  b.pop()
}

/** A very shallow box room behind a pair of sliding lights. The lamp,
 * gathered curtains, jamb shadows and glazing all sit on separate planes
 * so their apparent overlap changes as the camera approaches the quay. */
export function sash(b:Batch,opening:Opening) {
  const {x,y,z,yaw,w,h,seed,home,lit,shutters,west=false}=opening
  if(seed===11&&yaw===0&&(home||!lit))return homeSash(b,opening)
  let r=(Math.round(x*391+y*1397+yaw*271+z*127)+seed*23471)|0
  const random=()=>((r=Math.imul(1664525,r)+1013904223|0)>>>0)/4294967296
  const small=h<.74
  const face:Mat=home?'home':'lit'
  const ww=w*.5
  const litRoom=lit||home
  const full=home||(lit&&random()<.34)
  const tint=home?(small?(west?0xff9635:0xffb858):x>0?0xffa850:0xffbb64):rooms[Math.floor(random()*rooms.length)]
  const power=lit&&!home?(full?.52+.45*random():.112+.258*random()):1
  // The last cottage has a second light on the stair just outside
  // its sash. Keep the room behind it a little quieter.
  const gain=full && seed===10 ? .39 : full && seed===3 ? .9 : 1
  const light=home?(small?(west?.26:.37):x>0?.43:.47):power*gain
  const low=b.low&&!home
  const near=shutters||home
  const use=shutters&&!home&&litRoom?workroom(seed,x,y,yaw):undefined
  const rail=(w<.56&&!home?.173:
    seed===18||seed===4||seed===14?.122:seed%3===0?-.139:seed%3===1?.066:-.022)*h
  const bay=atShop(seed,x,y,yaw)
  const atCase=(u:number,v:number,d:number):Point=>[u*w,v*h,d]
  const point=bay?(u:number,v:number,d:number)=>insideShop(w,h,x,u,v,d):atCase
  const rect=(l:number,t:number,right:number,bottom:number,d:number,c:number,gain:number,mat:Mat=face)=>{
    b.panel(point(l,bottom,d),point(right,bottom,d),point(right,t,d),point(l,t,d),c,
      [gain,gain,gain,gain],mat)
  }
  b.push(x,y,z,yaw)
  const deep=small?.147:.199
  const {single,transom,extra}=windowFrame(b,{w,h,x,seed,deep,rail,near,home,kitchen:false,litRoom})
  // Heterogeneous lamp positions produce falloffs, shelf lines and blues
  // from cold panes, rather than repeating a whole face of saturated amber.
  const lamp=home?(small&&west?-.14:x>0?-.19:.23):(random()-.5)*.56
  const level=home?(small&&west?.076:-.08):random()*.51-.26
  const base=litRoom?tint:random()>.5?0x162134:0x28222a
  const shade=(a:number,v:number)=>{
    if(!litRoom) return (.126+.35*(v+.5))*(1-.64*a*a)
    // A hooded work light throws most of its light down. The shorter
    // pendant at the counter has a wider reflector, below the transom.
    const hood=use==='balance'||use==='ladder'
    const height=hood?.104+.25*Math.abs(lamp):level
    const d2=(a-lamp)**2+(v-height)**2*(hood?1.58:1)
    const glow=home?.042+.87/(1+d2*16):.054+(low?1.31:1.14)/(1+d2*11.5)
    const eave=1-Math.max(0,v-.235)*1.68
    const table=1-Math.max(0,-v-.22)*2.21
    const reflected=use?(hood?.69:.86)-.42*Math.max(0,v-height):1
    return Math.min(1,light*glow*eave*table*roomFalloff(a,v,lamp,height,home&&!small)*reflected)
  }
  // Spend one rear wall cell on the bottle in the opposite light.
  const nx=!litRoom||low&&!near?2:near?(low?3:5):4
  const responds=bay&&seed===13&&x>0?'shop':seed===3&&small&&west&&yaw===0?'loft':undefined
  const first=responds?b.cursor('lit'):0
  // Each recess starts with the rear grid. Leave the reveals and stock in front.
  if(face==='lit')b.rooms?.mark(b,opening,(nx+1)*(near&&!litRoom?2:nx+1))
  if(bay)recess(b,w,h,x,nx,base,shade)
  else{
    b.roomGrid(nx,near&&!litRoom?1:nx,0,0,.029,w,h,base,face,shade)
    if(near)lining(b,point,home,small,lamp,light,litRoom)
  }
  if(near&&!litRoom) {
    if(seed===3&&y>2&&x<0&&yaw===0)blind(b,point,low)
    else if(seed===3&&y<2&&yaw===0){
      // A wooden draining board continues into the closed half of the
      // shop. The enamel basin on it catches the last of the blue sky.
      b.panel(point(-.46,-.46,.084),point(.46,-.46,.084),
        point(.46,-.226,.087),point(-.46,-.226,.087),0x65554e,[.033,.024,.127,.154])
      b.panel(point(-.46,-.094,.067),point(-.306,-.113,.067),
        point(-.35,.46,.056),point(-.46,.46,.048),0x6d6571,[.04,.14,.22,.073])
      if(!low){
        b.panel(point(-.46,-.258,.09),point(.46,-.258,.09),
          point(.46,-.225,.09),point(-.46,-.225,.09),0x70777d,[.049,.029,.195,.27])
        for(const s of [-1,1]){
          b.panel(point(.136,-.226,.086),point(.136+s*.085,-.226,.063),
            point(.136+s*.144,-.116,.063),point(.136,-.116,.092),
            0x88909e,[.039,.027,.092,.177])
          b.panel(point(.136,-.125,.094),point(.136+s*.152,-.115,.068),
            point(.136+s*.152,-.103,.068),point(.136,-.113,.094),
            0x8b9eae,[.061,.073,.18,.23])
        }
        b.panel(point(-.46,-.096,.072),point(-.303,-.115,.072),
          point(-.308,-.093,.072),point(-.46,-.074,.072),0x735d54,[.038,.062,.204,.12])
      }
    }
    else for(const s of [-1,1]){
      const phase=seed+y+x, count=low?1:4
      const gap=.135+.097*(seed%3)+.091*s*Math.cos(phase)
      const draw=.074*s*Math.sin(phase+1.6)+.052
      const edge=(j:number,t:number)=>{
        const u=j/count,depth=.083+.015*(j%2)
        const hem=.026*Math.cos(phase+4*j)*(1-t)
        return point(s*(.46+u*(Math.max(.024,gap-t*draw)-.46)),-.455+.917*t+hem,depth)
      }
      const shade=(j:number)=>j===0?.054:j===count?.196:j%2?.227:.105
      for(let j=0;j<count;j++){
        const a=shade(j),c=shade(j+1)
        b.panel(edge(j,0),edge(j+1,0),edge(j+1,1),edge(j,1),
          seed%2?0x59667a:0x615b63,[a*.36,c*.49,c*1.27,a*1.27],face)
      }
    }
  }
  if(litRoom) {
    // A shaded lamp is held above the table by its brass foot. Furniture
    // sits behind gathered cloth, leaving the answering silhouette clear.
    const shelf=use==='balance'?-.226:Math.max(-.433,level-.208)
    // Draw the same lamp choice on both tiers, while preserving where the
    // shutters and blinds take up their existing random sequence.
    const start=r
    const stand=random()<.58
    const fixture=home||random()<.58
    if(low)r=start
    const dresser=!(small&&west)&&(!low||near&&fixture)
    const work=(use==='balance'?stand&&!fixture:fixture)?use:undefined
    const quay=seed===18&&yaw===0&&x<0&&!small&&fixture
    if(bay&&work==='balance')panStock(b,point,light,shelf,lamp)
    else if(work)stock(b,point,low,light,work,shelf,lamp)
    else if(near) {
      // The little picture of the crossing belongs to the keeper.
      const kind=!fixture||small&&west?'pendant':home&&!small&&x>0?'print':
        quay?(y<2?'ewer':'cup'):home||seed===7||seed===18&&y>4?'books':'pantry'
      // A wall shelf runs back into the side return. Its height follows
      // the room behind the light instead of the common exterior rail.
      const offset=.051*Math.cos(1.91*seed+x+3.57*y)
      const shelfPoint=(u:number,v:number,z:number)=>point(u+(lamp<0?.04:-.04),v+offset,z)
      if(bay&&seed===13)netStock(b,x,light)
      if(!bay||seed!==13||x>0)furnishing(b,home||quay||kind==='pendant'?point:shelfPoint,low,home,lamp,light,kind)
    }
    if(!work&&dresser&&(stand||fixture)){
      const onRight=lamp>0, end=onRight?lamp-.23:lamp+.23
      if(near&&!home&&seed%3===0){
        // The landing dresser has deep drawers and a projecting top.
        const s=onRight?1:-1, u=end-(quay&&y>2?.061:.084)*s
        b.panel(point(u,-.47,.052),point(.464*s,-.47,.052),
          point(.464*s,shelf,.052),point(u,shelf,.052),
          0x71392b,[.139,.064,.176,.33].map(n=>n*light))
        b.panel(point(u-.021*s,shelf-.031,.055),point(.464*s,shelf-.031,.055),
          point(.464*s,shelf,.055),point(u-.021*s,shelf,.055),
          0xcb8152,[.17,.09,.39,.52].map(n=>n*light))
        if(!low){
          const height=shelf+.47
          rect(Math.min(u,s*.464),shelf-.49*height,Math.max(u,s*.464),shelf-.54*height,.056,
            0x4d2e25,light*.17)
          rect(u+.072*s,shelf-.039,u+.13*s,shelf-.061,.056,0x996038,light*.67)
        }
      }else{
        rect(onRight?end:-.455,shelf,onRight?.455:end,shelf-.037,.045,0x683824,light*.29)
        const leg=end+(onRight?.108:-.108)
        rect(leg-.022,shelf-.027,leg+.022,-.467,.047,0x582c20,light*.21)
        if(!low)rect(leg-.036,shelf-.024,leg+.036,shelf-.077,.048,0x60351e,light*.3)
        if(!low)rect(onRight?end:-.455,shelf+.009,onRight?.455:end,shelf,.048,0xc5773d,light*.47)
      }
    }
    if(fixture&&dresser&&work!=='ladder') {
      rect(lamp-.009,level,lamp+.009,shelf,.049,0x75432b,light*.32)
      if(!low)b.panel(point(lamp-.07,shelf,.051),point(lamp+.07,shelf,.051),
        point(lamp+.024,shelf+.027,.051),point(lamp-.024,shelf+.027,.051),
        0x96582c,[.17,.21,.56,.63],face)
      const narrow=w<.56&&!small
      const span=small?.13:narrow?.162:seed%2?.133:.108, top=level+(small?.176:narrow?.122:.147)
      for(const s of [-1,1]){
        b.panel(point(lamp,level,.063),point(lamp+s*span,level+.008,.056),
          point(lamp+s*span*.62,top,.056),point(lamp,top+.005,.063),
          low?0xffc16a:0xffcf8d,[1.35,.37,.22,.72].map(n=>Math.min(1,light*n)),face)
        if(near&&!low){
          b.panel(point(lamp,level,.065),point(lamp+s*span,level+.008,.058),
            point(lamp+s*span,level+.017,.058),point(lamp,level+.009,.065),
            0x9a4923,[.95,.46,.63,.94],face)
        }
      }
      rect(lamp-.034,level,lamp+.034,level-.019,.056,0xffe1a2,Math.min(1,light*2.06))
    }
    // Old green bottles and uneven books on different sills.
    // The narrow silhouette of each neck is set just proud of its shoulder.
    if(!low&&random()<.46){
      let a=-.36+random()*.31
      for(let k=0;k<4;k++) {
        const width=.037+random()*.045
        const top=-.369+random()*.144, value=.18+random()*.21
        // Keep the sequence of light and curtain draws across both tiers.
        if(!home&&!(bay&&seed===13)){
          const u=a+width*.5, bottle=(seed+k)%3===0
          if(bottle){
            b.panel(point(a+.007,-.464,.079),point(a+width-.007,-.464,.079),
              point(a+width,top,.079),point(a,top,.079),
              0x53603b,[.21,.12,.36,.91].map(n=>n*value))
            b.quad(point(a,top,.079),point(a+width,top,.079),
              point(u+.012,top+.023,.079),point(u-.012,top+.023,.079),unit(0x43492d,value),face)
            rect(u-.012,top+.075,u+.012,top+.023,.079,0x36452c,value*.88)
            rect(u-.017,top+.079,u+.017,top+.068,.082,0x475134,value)
          }else{
            const tilt=k===3?-.011:0
            const spine=seed%2!==k%2?0x66382c:0x523f3a
            b.panel(point(a,-.464,.076),point(a+width,-.464,.076),
              point(a+width+tilt,top,.076),point(a+tilt,top,.076),
              spine,[.22,.11,.38,.89].map(n=>n*value))
            rect(a+tilt,top-.011,a+width+tilt,top-.022,.078,0xb78757,value*.54)
          }
        }
        a+=width+.012
      }
    }
    if(!full&&random()<.21)rect(-.47,.48,.47,work?.39-random()*.076:.12-random()*.43,.097,tint,.08)
    curtain(b,atCase,{seed,x,y,low,small,home,west,near,light,lamp,level,random,working:!!work})
    // The sill throws light out from the warmer side of the room.
    const halo=unit(tint,Math.min(seed===3?.78:.91,home?.47*light:1.09*light+.047))
    if(responds)b.shopWindow(responds,first)
    b.spill(lamp*w,level*h,deep-.011,small?1.31:1.99,light*.94,home,{w,h,rail,single,transom,extra})
    b.glow(lamp*w,level*h,deep+.055,w*(home?2.49:full?2.66:2.12),halo,home)
  }
  // Each cut light falls behind its frame. The bars conceal the seams.
  const glass=home?0x53607c:litRoom?0x534751:0x7e95af
  if(near){
    const cuts=extra?[-.463,rail/h,.237,.463]:[-.463,rail/h,.463]
    for(let j=1;j<cuts.length;j++)for(const side of single||transom&&j===1?[0]:[-1,1]){
      const left=side<=0?-.457:0, right=side>=0?.457:0
      const bottom=cuts[j-1],top=cuts[j],row=j===1?-1:j-1
      const gain=.97+.15*Math.sin(seed*13+side*4+row*9+x+y)
      b.panel(atCase(left,bottom,deep-.011),atCase(right,bottom,deep-.011),
        atCase(right,top,deep-.011),atCase(left,top,deep-.011),glass,
        [.68,.87,1.16,1.04].map(n=>n*gain),'pane')
    }
  }else b.panel(atCase(-.457,-.463,deep-.011),atCase(.457,-.463,deep-.011),
    atCase(.457,.463,deep-.011),atCase(-.457,.463,deep-.011),glass,[.63,.78,1.14,1.22],'pane')
  if(shutters&&!small&&seed%4===3&&Math.abs(yaw)<.2&&seed!==11){
    // Keep even the free corner of the widest board out of the render.
    // A tapered iron strap picks up the ledger at the stone return.
    const wood=paint[seed%paint.length],width=.41*w
    for(const sign of [-1,1]){
      b.push(sign*(ww+.045),0,.226,sign*(.28+random()*.215))
      const a=sign*width*.5
      b.box(a,0,0,width,h-.036,.039,wood,0,0,0,'joinery')
      for(const v of [-.31*h,.31*h]){
        b.box(a,v,.027,width-.015,.061,.021,unit(wood,1.48),0,0,0,'joinery')
        b.markMetal(()=>{
          const t=sign*.112
          b.panel([0,v-.02,.039],[t,v-.009,.039],[t,v+.009,.039],[0,v+.02,.039],
            0x543e30,[.64,.83,1.32,1.11],'joinery')
        })
      }
      for(const k of [-1,1]){
        const u=a+k*width/6,d=h*.5-.018
        b.panel([u-.006,-d,.021],[u+.004,-d,.021],[u+.004,d,.021],[u-.006,d,.021],
          wood,[.14,.91,.7,.21],'joinery')
      }
      b.pop()
    }
  }
  b.pop()
}
