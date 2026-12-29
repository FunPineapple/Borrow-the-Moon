import { Box3, Mesh, type DataTexture, type Group } from 'three'
import type { Context } from '../api'
import { Works, rock, type Point, type Quad } from './derelict/blocks'
import { colony, damagedDoor, staples, strand } from './derelict/fittings'
import { saltStain } from './derelict/weather'
import { oldRooms } from './derelict/returns'
import { dressWing } from './derelict/spalls'
import { hangPull } from './pull'

/** Two lanes of an earlier settlement. Off the quay, only a doorway and a
 * few returns survive. The opposite street steps down towards the island. */
export function addRuins(ctx:Pick<Context,'sim'|'quality'>,parent:Group,grit:DataTexture,ghost?:{value:number}) {
  const b=new Works(ctx.quality==='low')
  const {random:rnd,stone,trim}=b
  const washed:Array<[number,number,number,number,number,number,number]>=[]
  function course(from:number,to:number,base:number,z:number,h:number,d:number){
    const count=Math.max(1,Math.round((to-from)/(.59+.16*rnd())))
    let a=from
    for(let i=1;i<=count;i++){
      const end=from+(to-from)*(i===count?1:(i+.36*(rnd()-.5))/count)
      b.block((a+end)*.5,base+.5*h,z+.083*(rnd()-.5),end-a-.002,h+.012,d+.072*rnd(),
        stone(),.039+.018*rnd(),(rnd()-.5)*.113)
      a=end
    }
  }
  function foundation(from:number,to:number,y:number,z:number,d:number){
    const base=Math.min(b.bottom(from,z),b.bottom(to,z),b.bottom((from+to)*.5,z),y-.36)
    b.block((from+to)*.5,(base+y)*.5,z,to-from,y-base,d,0x484443,.018,0,rock,true)
  }
  // The last few courses have fallen on either side. Each dislodged block
  // lands on a sea-worn shoulder going all the way down to the survey.
  function scatter(x:number,y:number,z:number,n:number){
    for(let i=0;i<n;i++){
      const w=.176+.44*rnd(),d=w*(.76+.69*rnd())
      const cx=x+(rnd()-.5)*1.05,cz=z+(rnd()-.5)*.93
      const cy=y+.175*rnd()-.07
      b.outcrop(cx,cy-w*.18,cz,w*.84,d*.89,0x524a4a,7)
      const a=cx-.5*w,r=cx+w*.5,tilt=(rnd()-.5)*.57*w
      b.piece([[a,cy-.31*w-tilt],[r,cy-.37*w+tilt],[r-.21*w,cy+.274*w+tilt],[a+.04*w,cy+.29*w-tilt]],
        cz,d,stone(),.09)
    }
  }
  function arch(x:number,y:number,z:number,yaw:number,scale:number,lean:number,
      wing:number,door:boolean,close:boolean,broken:boolean) {
    b.site(x,y,z,yaw,scale,lean)
    if(close)washed.push([x,y,z,yaw,scale,lean,wing])
    b.fine=close
    const ext=Math.abs(wing),dir=Math.sign(wing)
    const left=-1.21+Math.min(0,wing),right=1.21+Math.max(0,wing)
    b.outcrop((left+right)*.46,-.261,0,(right-left)*.74,1.61,0x575252,15)
    foundation(left,right,-.195,0,.726)
    foundation(-.856,.856,-.143,.554,.514)
    b.block(0,-.122,.069,2.374,.264,.898,0x817061,.047)
    b.block(0,-.227,.57,1.746,.207,.541,stone(),.049)
    for(const sign of [-1,1]) {
      foundation(sign<0?-1.176:.588,sign<0?-.588:1.176,.028,-.037,.578)
      // Dark lime grout recessed between pitched faces.
      b.block(.862*sign,.795,-.016,.536,1.584,.591,0x302a2a,.01,0,rock,true)
      for(let j=0;j<5;j++){
        const h=.302, mid=.022+h*(j+.5)
        const depth=.724+.024*rnd()
        b.block(.705*sign,mid,.040,.285,h+.002,depth,trim(),.029+.014*rnd(),.057*(rnd()-.5))
        const width=.318+.13*rnd()
        b.block((.84+width*.5)*sign,mid,-.009,width,h+.004,.668+.044*rnd(),stone(),.048,.118*(rnd()-.5))
        if(close&&j<3)colony(b,.704*sign,mid,.039+depth*.5,j? .70:1.05)
      }
      b.block(.704*sign,1.563,.026,.381,.117,.822,trim(),.024)
      if(close)colony(b,1.018*sign,.416,.337,.81)
    }
    // Individual tapered voussoirs and stepped masonry behind the outer
    // ring. A fallen shoulder exposes the rear arch on the skiff side.
    const polar=(a:number,r:number):Point=>[r*Math.cos(a),1.59+r*Math.sin(a)]
    for(let i=0;i<11;i++) {
      const a=i*Math.PI/11-.002,c=(i+1)*Math.PI/11+.002
      const key=i===5,inner=key?.548:.566,outer=key?.965:.86+.017*rnd()
      b.piece([polar(a,inner),polar(a,outer),polar(c,outer),polar(c,inner)],
        .042,key?.837:.736+.035*rnd(),trim(),key?.037:.021+.012*rnd())
    }
    for(const sign of [-1,1]){
      for(let j=0;j<4;j++) {
        if(broken&&sign===1&&j>1)break
        const h=j*.219
        const inner=(v:number)=>Math.sqrt(Math.max(.013,.846**2-v*v))
        const outer=1.144+(rnd()-.5)*.159-.019*j
        const q:Quad=[[inner(h),1.59+h],[outer,1.59+h],[outer+.072*(rnd()-.5),1.816+h],[inner(h+.226),1.816+h]]
        if(sign<0){for(const p of q)p[0]*=-1;q.reverse()}
        b.piece(q,-.023+.046*(rnd()-.5),.619+.066*rnd(),stone(),.041)
      }
    }
    if(!broken){
      course(-1.177,.421,2.46,-.031,.286,.601)
      if(wing<0)course(-1.13,-.214,2.733,-.024,.236,.533)
      else b.block(-.566,2.805,-.066,.668,.226,.501,stone(),.061,-.147)
      staples(b,-.68,wing<0?2.96:2.89,-.031,-.08)
    } else {
      b.block(-.706,2.538,-.079,.713,.214,.56,stone(),.053,-.202)
      staples(b,-.932,2.622,-.075,.062)
      staples(b,1.011,2.014,-.04,-.124)
    }
    // The western street has lost its roof right down to the wall plate.
    // The east wing breaks off sooner, to keep the water behind visible.
    if(ext>0){
      const profile=wing<0?[1,.964,.915,.62,.57,.48,.464,.221,.165]:[1,.986,.81,.788,.456,.413]
      for(let i=0;i<profile.length;i++) {
        const length=Math.max(.259,ext*profile[i])
        const a=1.17*dir,c=(1.185+length)*dir
        course(Math.min(a,c),Math.max(a,c),-.188+.307*i,-.023+.042*Math.sin(i),.307,.567+.028*Math.cos(i))
      }
      staples(b,dir*1.29,-.198+.307*profile.length,-.01,.091)
    }
    const ring=door?damagedDoor(b,wing>0):undefined
    // Short patches of slate lean against the opening. Keep a clean
    // threshold, with the arch, footing and ironwork visible through it.
    b.fine=false
    scatter(-1.224,-.057,.489,close?6:3)
    scatter(1.131,-.06,.583,close?6:3)
    if(ext>.45)scatter(dir*(1.21+ext),-.133,.278,4)
    if(close){
      b.outcrop(-1.031,.015,-.528,.784,.634,0x5f554c)
      b.outcrop(1.116,.026,-.595,.924,.675,0x514740)
      colony(b,-1.013,.311,.324,1.03)
      colony(b,.7,1.36,.404,.56)
      if(ext>.45){
        b.outcrop(dir*(1.06+ext),.323,.183,.636,.686,0x4c4744)
        b.outcrop(dir*(1.32+ext),.185,.312,.442,.53,0x585046)
      }
    }
    return ring
  }
  const ring=arch(9.69,-.624,-9.77,-.958,1.088,-.032,.79,true,true,false)!
  arch(-16.14,-.792,-31.57,.996,1.55,.058,-1.88,true,true,false)
  arch(-17.68,-.937,-44.94,.31,1.073,-.061,0,false,false,true)
  arch(-8.89,-.864,-55.77,-.35,1.207,.063,-.75,false,false,true)
  arch(-5.81,-1.108,-59.01,.64,.81,-.046,0,false,false,true)
  arch(13.12,-1.067,-24.566,.849,.927,.084,0,false,true,true)

  oldRooms(b)
  for(const [x,y,z,yaw,scale,lean,wing] of washed) {
    b.site(x,y,z,yaw,scale,lean)
    const side=wing>0?1:-1
    strand(b,.739*side,1.561,.43)
    for(let j=0;j<7;j++){
      const t=j/6
      b.outcrop(side*(.95+t*1.09),-.151+.16*rnd(),.646+.26*rnd(),.19+.22*rnd(),
        .21+.24*rnd(),b.pick([0x60544d,0x464552,0x595558]),7)
    }
  }
  for(const [x,y,z,yaw,scale,lean,wing] of washed) {
    if(!wing)continue
    b.site(x,y,z,yaw,scale,lean)
    dressWing(b,wing>0)
  }
  const plate={value:0}
  const mesh=new Mesh(b.geometry(),saltStain(ctx,grit,ghost,plate))
  mesh.name='The old salt street'
  mesh.castShadow=ctx.quality!=='low'
  mesh.receiveShadow=true
  parent.add(mesh)
  // Only the runs containing No. 14's hoop need extra clearance when
  // trimming the long street. Its outer heel is 216 mm from the spindle.
  const {first,count,pivot}=ring
  const bounds=new Box3(pivot.clone(),pivot.clone()).expandByScalar(.22)
  mesh.geometry.userData.swing={first,end:first+count,bounds}
  return hangPull(mesh.geometry,ring,.60,b.low?.33330:.32820,plate)
}
