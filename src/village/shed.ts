import type { Batch } from './batch'
import { chimney, entrance, masonry, rainshed, roof, trade, vent } from './domestic'
import { sash } from './windows'
import { streetWall } from './facade'
import { shopFront } from './stall'

const lead = 0x696c77, halfPi = Math.PI / 2

function dormer(b: Batch, u:number, h:number, rise:number, d:number,
                seed:number, slate:number, lit:boolean, home:boolean) {
  const run=d/2, edge=run*.81, sill=h+rise*(1-edge/run)+.145
  const peaked=seed%3!==2, reach=Math.min(edge-.025,1.04)
  const cap=[0x545260,0x48585a,0x484350,slate][(seed+(u<0?1:0))%4]
  b.push(u,sill,edge,0)
  for(const s of [-1,1]){
    b.quad([.425*s,-.077,0],[.425*s,.751,0],[.425*s,home?.864:.751,-reach],
      [.425*s,-.077,-reach],0x666777,'roof')
    b.box(s*.397,.338,.016,.074,.829,.09,lead,0,0,0,'joinery')
    b.box(s*.445,.016+reach*rise/d,-reach*.5,.106,.052,reach*Math.hypot(1,2*rise/d),
      lead,Math.atan(2*rise/d))
  }
  // Lead apron tucked under the sill, with a folded drip over the course.
  const slope=2*rise/d, fall=.228*slope
  b.markMetal(()=>{
    b.quad([-.446,.012,.014],[-.484,.004-fall,.228],
      [.484,.004-fall,.228],[.446,.012,.014],lead,'joinery')
    b.quad([-.484,-.038-fall,.228],[.484,-.038-fall,.228],
      [.484,.004-fall,.228],[-.484,.004-fall,.228],0x545763,'joinery')
    if(!b.low)for(const side of [-1,1]){
      const x=side*.437
      for(let j=0;j<4;j++){
        const z=j*.18/slope,y=j*.18
        b.quad([x,y-.031,-z],[x,y+.191,-z],[x,y+.191,-z-.212/slope],
          [x,y+.146,-z-.212/slope],j%2?lead:0x777983,'joinery')
      }
    }
  })
  if(home){
    // Render wraps into the opening as far as the timber box. The
    // internal lining continues below the cap into the open roof.
    const lime=0xbbb6a8, base=.037, head=.647
    for(const side of [-1,1]){
      const x=side*.25, outside=side*.405
      b.quad([x,-.066,0],[outside,-.066,0],[outside,.746,0],[x,.746,0],lime)
      b.quad([x,base,0],[x,head,0],[x,head,-.045],[x,base,-.045],lime)
    }
    for(const [y,edge] of [[base,-.066],[head,.746]]){
      b.quad([-.25,edge,0],[.25,edge,0],[.25,y,0],[-.25,y,0],lime)
      b.quad([-.25,y,0],[.25,y,0],[.25,y,-.045],[-.25,y,-.045],lime)
    }
  }else{
    b.box(0,.34,-.055,.81,.812,.11,0xbbb6a8)
    b.quad([-.425,0,-reach],[-.425,.746,-reach],[.425,.746,-reach],[.425,0,-reach],lead,'roof')
  }
  if(peaked){
    b.tri([-.438,.737,0],[.438,.737,0],[0,1.09,0],0x9b8875)
    for(const s of [-1,1]) {
      b.box(s*.266,.902,-reach/2,.68,.094,reach+.281,cap,0,0,-s*.67,'roof')
      b.box(s*.266,.896,.141,.675,.083,.041,lead,0,0,-s*.67)
    }
    b.tri([.425,.746,-reach],[-.425,.746,-reach],[0,1.1,-reach],lead,'roof')
    if(!b.low)for(const side of [-1,1]){
      const point=(x:number,z:number,lift:number):[number,number,number]=>
        [side*x,.902+(.266-x)*Math.tan(.67)+.047/Math.cos(.67)+lift,z]
      for(let row=0;row<3;row++){
        const x=.038+.172*row,y=x+.181
        for(let i=0;i<5;i++){
          const z=.14-(reach+.28)*(i/5),q=z-(reach+.28)*.2+.005
          const p=side===1?z:q,r=side===1?q:z
          const height=.012+.002*((seed+row+i)%4)
          const a=point(y,p,height),c=point(y,r,height)
          const mended=Math.abs(i-(seed+side)%4)+Math.abs(row-seed%3)<=1
          b.course(point(x,p,.003),a,c,point(x,r,.003),
            mended?slate:cap,i,i+1,row,row+1)
          b.quad(a,point(y,p,0),point(y,r,0),c,mended?0x535968:0x50505d,'roof')
        }
      }
    }
    b.box(0,1.136,-reach/2,.127,.091,reach+.32,lead)
  } else {
    b.box(0,.818,-reach/2,1.04,.107,reach+.23,cap,.152,0,0,'roof')
    b.box(0,.735,.09,1.025,.081,.044,lead)
    if(!b.low)for(const x of [-.503,-.246,.246,.503]){
      b.box(x,.877,-reach/2,.021,.018,reach+.241,lead,.152,0,0,'joinery')
    }
  }
  sash(b,{x:0,y:.342,z:0,yaw:0,w:.5,h:.61,seed,home,lit,shutters:false,west:u<0})
  b.pop()
}

/** A hand-sited terrace. Seeds choose materials and repairs, never placement. */
export function cottage(b: Batch, yaw:number, w:number, d:number, h:number,
                        seed:number, lower:boolean, home=false) {
  let state = Math.imul(seed+93, 7919)
  const rand = () => ((state = Math.imul(state,1664525) + 1013904223 | 0) >>> 0)/4294967296
  const lime = (seed*3)%7<3
  const mat = lime ? 'lime' : 'stone'
  const wall = lime ? [0xd2baa4,0xb2a694,0xc4b9ac,0xe6d2b6][seed%4] :
    [0x9e9082,0xb5a191,0xae9e90,0x998f88,0xbcad99][seed%5]
  const slate = [0x435367,0x3f4a61,0x444f69,0x394553,0x545b69][seed%5]
  const paint = home ? 0x3f7780 : [0x7e4740,0x2d515f,0x4d645b,0x635446][seed%4]
  const pitch = .645+.059*(seed%4)+.03*(rand()-.5), rise = Math.tan(pitch)*d*.5
  b.push(0,0,0,yaw)
  if(home)streetWall(b,w,d,-.4,h,wall,mat)
  else shopFront(b,seed,w,d,h,wall,mat)
  b.facade(w,h,d,wall,mat,lower?seed:0,false,home)
  if(yaw>1){
    b.push(0,0,0,-halfPi)
    b.facade(d,h,w,wall,mat,lower?seed:0,true)
    b.pop()
  }
  for(const s of [-1,1]){
    const end=w*.5*s
    b.tri([end,h,-d*.5],[end,h+rise,0],[end,h,d*.5],wall,mat)
  }
  masonry(b,w,d,h,seed,yaw>1,home)
  const stack=seed%2===0 ? -1 : 1
  const pair = (w>4.65 || seed===3) && yaw<1
  const u = pair ? w*(home?.245:seed===7?.194:.206) : -stack*w*(.067+.024*(seed%4))
  const bays=seed%3!==1 || w>5 || seed===4 ? pair?[u,-u+.043]:[u] : []
  roof(b,w,d,h,rise,slate,yaw,rand,seed,home?[-u+.043,u]:undefined,home||b.skyBlockers?undefined:bays)
  chimney(b,stack*(w/2-.36),h+rise,pitch,seed,wall)
  if(seed%3===0) chimney(b,-stack*(w/2-.43),h+rise,pitch,seed+1,wall)
  rainshed(b,w,d,h,rise,seed)
  entrance(b,d,seed,paint,slate,home,lower)
  if(lower) trade(b,w,d,h,seed)
  if(home || seed===7 || seed===13)vent(b,w,h,d)

  const window = (u:number,v:number,face:number,on:boolean) => {
    const reply=home && v>1.8
    // The narrow net store needs shorter dripstones to clear its door frame.
    const narrow=face===0 && w<3.3
    sash(b,{x:u,y:v,z:face===0?d*.5:0,yaw:face,w:narrow?.518:.77,h:narrow?.932:1.04,
      seed,home:reply,lit:on,shutters:lower})
  }
  for(const s of [-1,1]){
    const center=s*w*(w<3.3?.34:.305)
    window(center,1.21,0,!home&&(s<0||seed%3!==0))
    if(h>3.38) window(center,h-.91,0,!home&&(s>0?seed%3===2:seed%2===0))
  }
  window(-w*.5,h+.32,-halfPi,!home&&seed%3!==1)
  if(yaw>1){
    window(-w*.5,1.25,-halfPi,true)
    if(h>3.6) window(-w*.5,h-1.00,-halfPi,seed%2===0)
  }
  if(seed===3) {
    window(w*.5,h+.32,halfPi,false)
    window(w*.5,1.26,halfPi,true)
  }
  for(let i=0;i<bays.length;i++)
    dormer(b,bays[i],h,rise,d,seed,slate,!home&&(i===0?seed%4===0:seed%2===1),home)
  b.pop()
}
