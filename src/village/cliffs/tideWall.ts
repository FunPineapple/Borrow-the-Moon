import { Color } from 'three'
import type { Batch, Point } from '../batch'

const beds=[-2.68,-1.96,-1.27,-.85,-.39,.058,.534,1.03,1.57,2.03,2.46,2.865,3.325,3.755]
const drains=[2.68,12.33,20.95,30.6]
const granite=[0x938d85,0x948b86,0x847b77,0x807d80,0x917e6d,0x82848a,0x74727c]
const {sin,cos,min,max,abs,PI,round}=Math

/** The courses settle together. Joints rise and fall with a bed, then a
 * few blocks are split lengthwise where a mason has reset the front. The
 * large original foundation stays behind them and shows in the gaps. */
export function tideWall(b:Batch) {
  let seed=73463
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  const vary=(n:number)=>(2*rnd()-1)*n
  const low=b.low
  const gneiss=new Color(0x6d7c88),feldspar=new Color(0x9f8269),iron=new Color(0x73432d)
  function line(i:number,x:number) {
    const y=beds[i]
    if(i===0||i===13||x===-6||x===32)return y
    // Level the beds that take the arched outlets and the landing lip.
    let weight=min(1,abs(x-11)*2,abs(x-19.9)*2)
    if(i>=6&&i<=8)for(const a of drains)weight=min(weight,abs(abs(x-a)-.51)*3.7)
    // Settlement is most pronounced either side of the old slip. Later
    // courses took it up in uneven lifts before the level cap went on.
    const run=x<11?11-x:x-19.9
    const sag=i<9?0:max(0,1-abs(run-1.83)*.36)*(.058+.041*sin(i*2.08+x*.79))
    return y+weight*(.028*sin(x*.987+1.73*i)+.013*sin(x*3.13-1.2*i)-sag)
  }
  // Stone outline in the plane of the wall. A face may lean a little,
  // but neither the chipped corner nor its shoulder opens into the fill.
  function block(corners:Point[],tint:Color,near:boolean,depth:number,cut=false) {
    const x=(corners[0][0]+corners[2][0])/2
    const y=(corners[0][1]+corners[2][1])/2
    const mat=y<1.3?'schist':'lime'
    // Chipping has its own repeatable sequence. A smooth low-tier edge
    // must never move the other stones or alter their seams.
    const keep=seed
    seed=round(x*52381)+round(y*19721)
    const rich=near&&!low&&(cut||x>4&&x<26.5)
    const worn=near&&!cut&&x>6.8&&x<25&&y>-.25
    // A short run of cooler, close-dressed replacements sits above the
    // east outlet. The older stones either side have lost more of the rim.
    const reset=worn&&y>1.59&&y<2.78&&abs(x-21.14+.58*(y-2))<.92
    const rough=(.43+rnd()*.84)*(reset?.5:worn?1.32:1)
    if(reset)tint=tint.clone().lerp(new Color(0x8b8d92),.56)
    else if(worn&&y>2.06){
      // Two cuts of local granite. Iron beneath the market lamps and end
      // timbers stains the upper courses.
      const foot=x<11?min(abs(x-10.66),abs(x-9.8)):min(abs(x-20.44),abs(x-23.49))
      const stain=max(0,1-foot*1.49)*min(1,(y-2.06)*.73)
      const mineral=sin(7.6*x+4.3*y)
      tint=tint.clone().lerp(mineral>0?feldspar:gneiss,.15+.21*abs(mineral)).lerp(iron,.52*stain)
    }
    const stone:Point[]=[],lip:Point[]=[]
    const mix=(p:Point,q:Point,t:number):Point=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t]
    const centre:Point=[x,y,-64+depth+vary(.007)]
    for(let j=0;j<4;j++) {
      const p=corners[j]
      const q=mix(p,centre,(reset?.019:.049)+.079*rnd()*rough)
      q[2]=centre[2]+vary(.014)
      const chip=rich&&rnd()<(cut?.25:reset?.36:.63)
      if(chip) {
        for(const d of [-1,1]){
          const edge=corners[(j+d+4)%4]
          const f=.055+rnd()**2*(cut||reset?.09:worn?.237:.18)
          const l=mix(p,edge,f*(worn?.36:.19)),v=mix(q,edge,f)
          v[2]+=vary(.007)-(worn?.029*f:0)
          stone.push(v)
          lip.push(l)
        }
      } else {
        stone.push(q)
        lip.push(p)
      }
    }
    // A cracked face recedes farther at one or two shallow beds. Carry
    // the same discontinuity into the darker bed behind the outer lip.
    if(rich&&!cut){
      for(let j=stone.length-1;j>=0;j--){
        const m=(j+1)%stone.length
        const p=stone[j],q=stone[m]
        if(abs(p[0]-q[0])<.283||worn&&abs(lip[j][0]-lip[m][0])<.2)continue
        const a=lip[j],d=lip[m],f=.21+rnd()*.56
        const spall=rnd()<(reset?.07:worn?.35:.23)&&abs(p[0]-q[0])>.38
        const height=spall?.022+rnd()*.032:.009+rnd()*.008
        for(const t of spall?[f+.137,f,f-.122]:[f]){
          const tip=mix(p,q,t),outer=mix(a,d,t)
          const chip=t===f?min(height,.56*abs(y-tip[1])):.003
          const sign=p[0]<q[0]?1:-1
          tip[1]+=sign*chip
          tip[2]=max(-63.987,tip[2]+vary(.011)-chip*.46)
          outer[1]+=vary(.006)+sign*chip*.24
          stone.splice(j+1,0,tip)
          lip.splice(j+1,0,outer)
        }
      }
    }
    const n=stone.length
    // Keep the fracture in the shoulder. Letting a deep notch run right
    // to the centre gave each triangle of a split face its own highlight.
    const face=worn&&n>4?tint.clone().multiplyScalar(.91):null
    if(face){
      const slope=.012*sin(4.2*x+y),lean=.025*cos(9.3*y-x)
      for(const q of stone)q[2]=centre[2]+slope*(q[0]-x)+lean*(q[1]-y)+.17*(q[2]-centre[2])
    }
    // The returning camera sees the end joints in profile.
    // Keep all four shoulders on the simpler low-tier faces, too.
    const resolved=near||y>-.83||x< -5.3||x>31.3
    for(let j=0;j<n;j++){
      const k=(j+1)%n
      if(n>4)b.tri(stone[j],stone[k],centre,face??tint.clone().multiplyScalar(.91+vary(.034)),mat)
      if(!resolved && j!==2)continue
      const [u,v]=stone[j],dx=stone[k][0]-u,dy=stone[k][1]-v
      const light=.88+(-.33*dx+.05*dy)/Math.hypot(dx,dy)
      const salt=rich&&!cut&&dx<0&&rnd()<.265
      const leach=salt?tint.clone().lerp(new Color(0xb09f8b),.38):tint
      const resting=light+vary(.108)
      const joint=reset?.73:worn?.46+.16*sin(u*6+v*19):.48
      b.panel(lip[j],lip[k],stone[k],stone[j],leach,[joint,joint+.06,resting*1.04,light],mat)
    }
    if(n===4)b.panel(stone[0],stone[1],stone[2],stone[3],tint,[.69,.86,.98,1.05],mat)
    seed=keep
  }
  const row=(l:number,r:number,i:number,landing=false,side=false)=>{
    const n=Math.max(1,Math.round((r-l)/(i<6?1.08:i<9?.96:.876)))
    const widths=Array.from({length:n},()=>.46+1.17*rnd())
    const scale=(r-l)/widths.reduce((a,b)=>a+b)
    let a=l,lean=0
    let foot=line(i,l)+.006,head=landing?1.815:line(i+1,l)-.005
    for(let k=0;k<n;k++){
      const h=k===n-1?r:a+widths[k]*scale
      const tilt=k===n-1?0:vary(i>=9&&h>7&&h<25?(h>19.9&&h<23.5?.024:.055):.035)
      const rightFoot=line(i,h)+.006,rightHead=landing?1.815:line(i+1,h)-.005
      const p:Point[]=[[a+lean+.005,foot,-64.004],[h+tilt-.005,rightFoot,-64.004],
        [h-tilt-.005,rightHead,-64.004],[a-lean+.005,head,-64.004]]
      const t=granite[Math.floor(rnd()*granite.length)]
      const weather=.94+.095*cos(1.134*a+2*i)+.069*sin(3.26*a-i)
      const dark=i<6?.75:i===6?.86:1
      const col=new Color(t).multiplyScalar(dark*weather*(.99+vary(.21)))
      if(i<7)col.lerp(new Color(0x655d37),rnd()*.25)
      const close=!side&&i>=3&&a<29&&h>1.1
      const relief=.066+vary(.022)
      // Fresh pointing follows only short sections of a bed. Taper the
      // edges into the dark core and leave the ledge of each block proud.
      if(!side&&((i===10&&a<22&&h>20)||(i===11&&a<10.5&&h>9.6)||
         (i===7&&a<12&&h>10.5)||(i===8&&a<23&&h>21.5))){
        const mortar=new Color(0x978574)
        const n=low?3:6
        const edge=(k:number,sign:number):Point=>{
          const t=k/n,x=p[0][0]*(1-t)+p[1][0]*t
          const bed=p[0][1]*(1-t)+p[1][1]*t-.006
          const rise=sin(t*PI)*(.82+.18*sin(x*27))
          return [x,bed+sign*(.014+.029*rise),-63.994+.029*rise+.003*sign]
        }
        for(let j=0;j<n;j++)b.panel(edge(j,-1),edge(j+1,-1),edge(j+1,1),edge(j,1),
          mortar,[.93,.89,.65,.68],'lime')
      }
      const split=!landing&&close&&rnd()<.102&&h-a>.61
      const insert=i===11&&a<21.98&&h>=21.98&&h-a>.61
      if(i<=2){
        // Below the lowest tide, join the wash to the foundation.
        // The last ledge can peek out at the trough of a wave.
        if(i===2)b.panel([p[2][0],p[2][1],p[2][2]+relief],p[2],p[3],
          [p[3][0],p[3][1],p[3][2]+relief],col,[1,.62,.61,1.02],'schist')
        for(const q of p)q[2]+=relief
        b.panel(p[0],p[1],p[2],p[3],col,[.54,.7,.93,1.12],'schist')
      } else if(insert&&!split){
        // A low packing stone under one salvaged header. Keep its extra
        // joint independent of the random stream for the rest of the quay.
        const left:Point=[a+lean*.41+.005,p[0][1]+.103,-64.004]
        const right:Point=[h+tilt*.24-.005,p[1][1]+.147,-64.004]
        block([p[0],p[1],right,left],col.clone().lerp(feldspar,.49),close,.058)
        block([left,right,p[2],p[3]],col,close,relief)
      } else if(split){
        const mid=(j:number,m:number):Point=>[(p[j][0]+p[m][0])/2,(p[j][1]+p[m][1])/2+vary(.039),-64.004]
        const left=mid(0,3),right=mid(1,2)
        block([p[0],p[1],right,left],col,close,relief)
        block([left,right,p[2],p[3]],col.clone().lerp(new Color(0xbaa08b),.26),close,.061+vary(.022))
      } else block(p,col,close,relief)
      a=h
      lean=tilt
      foot=rightFoot
      head=rightHead
    }
  }
  for(let i=0;i<6;i++)row(-6,32,i)
  for(let i=6;i<8;i++) {
    let left=-6
    for(const x of drains){row(left,x-.51,i);left=x+.51}
    row(left,32,i)
  }
  for(let i=8;i<13;i++){
    row(-6,11,i)
    row(19.9,32,i)
  }
  row(11,19.9,8,true)

  // Kept clear at the mouth of each drain. The stone arcs are wedges,
  // each sitting on the last. The key projects beyond the two neighbours.
  for(const x of drains){
    const spring=1.03, back=-63.994, mouth=-63.917
    const inside=.307, outer=.505, sill=.673, n=9
    const pt=(a:number,r:number,z:number):Point=>[x+r*cos(a),spring+r*sin(a),z]
    const ashlar=new Color(0xb8ab98),throat=0x100f13
    const opening=(u:number,v:number,d:number):Point=>[x+u,v,d]
    const span=(a:number,h:number,c:number,z:number):Point[]=>[
      opening(a,h,z),opening(c,h,z),opening(c,spring,z),opening(a,spring,z)]
    const q=span(-inside,sill,inside,back)
    b.quad(q[0],q[1],q[2],q[3],throat,'joinery')
    for(let j=0;j<n;j++){
      const t=j*PI/n,f=(j+1)*PI/n,key=j===4
      const crown=outer+(key?.031:vary(.016))
      const front=key?.243:.206+vary(.012)
      const frame=[pt(t+.008,inside,mouth),pt(t+.008,crown,mouth),
        pt(f-.008,crown,mouth),pt(f-.008,inside,mouth)]
      const color=ashlar.clone().multiplyScalar(key?1.13:.93+vary(.13))
      block(frame,color,true,front,true)
      b.panel(pt(t,inside,back),pt(t,inside,mouth),pt(f,inside,mouth),pt(f,inside,back),0x665548,
        [.27,.86,.89,.28],'lime')
      b.tri([x,spring,back],pt(t,inside,back),pt(f,inside,back),throat,'joinery')
      const corner=opening((j<4?1:-1)*.506,1.564,-63.952)
      // Close the extrados against the dark fill when seen from a side.
      b.panel(pt(t,outer,back),pt(f,outer,back),frame[2],frame[1],0x736656,[.38,.42,.75,.76],'lime')
      if(key){
        const edge=opening(.506,1.564,-63.952)
        b.quad(pt(t,outer,back),edge,corner,pt(f,outer,back),0x877d73,'lime')
      } else {
        b.tri(pt(t,outer,back),corner,pt(f,outer,back),0x827870,'lime')
      }
    }
    for(const sign of [-1,1]){
      const u=sign*inside
      const surround=span(sign<0?-.508:u,sill,sign>0?.508:u,mouth)
      block(surround,ashlar.clone().multiplyScalar(.85+vary(.09)),true,.204,true)
      const v=sign*.508
      b.panel(opening(v,sill,back),opening(v,spring,back),opening(v,spring,mouth),
        opening(v,sill,mouth),0x71645a,[.4,.37,.74,.73],'lime')
      b.panel(opening(u,sill,back),opening(u,sill,mouth),opening(u,spring,mouth),
        opening(u,spring,back),0x6e6153,[.33,.81,.72,.36],'lime')
    }
    b.box(x,.602,-63.883,1.018,.142,.282,0x928677,0,0,0,'lime')
    b.markMetal(()=>{
      // Round bars rust down into flared sockets. Both ends continue
      // behind the cut stones so a close oblique view cannot see a gap.
      for(let j=-2;j<=2;j++){
        const u=j*.116
        const h=spring+Math.sqrt(inside*inside-u*u)-sill
        const r=.017+.001*cos(11*x+j*1.6),sides=low?5:8
        const color=j===1?0xb5805b:0x9b785d
        let last=-1
        const edge:Point[]=[],gain:number[]=[]
        const rings=low?[[-.008,r,.67],[h+.024,r,1.15]]:
          [[-.008,.03,.66],[.028,.027,.91],[.04,r,1.24],[h-.024,r,1.08],[h+.027,.021,.56]]
        for(const [rise,radius,light] of rings){
          for(let k=0;k<sides;k++){
            const a=2*PI*k/sides
            edge[k]=[x+u+radius*sin(a),sill+rise,-63.879+radius*cos(a)]
            gain[k]=light*(1.+.15*sin(a+x+j))
          }
          last=b.ring(edge,last,color,gain)
        }
      }
      b.box(x,.87,-63.855,.648,.044,.029,0x8c6548,0,0,0,'joinery')
      // The outer two openings sit behind rock and the pier ladders.
      if(!low&&x>10&&x<22)for(let j=-2;j<=2;j++){
        b.cyl(x+j*.116,.87,-63.832,.017,.017,.017,j%2?0xa28061:0xab7950,6,PI/2,0,0,'joinery')
      }
    })
  }
  // The ashlar lip carries the last flagstones before the lane. Keep the
  // original openings and the level of the leading edge under the line.
  for(let j=0;j<7;j++){
    const n=low?3:6,w=8.9/7
    const l=11+j*w+.007,right=l+w-.014
    const stone=new Color(0xa79e95).multiplyScalar(.94+vary(.073))
    const exposed=j<2||j>4,detail=exposed&&!low
    if(exposed)stone.lerp(j===0||j===5?feldspar:gneiss,.31)
    const light=detail?[.42,.65,.78,1,.97,1.19,1]:[.42,.65,.98,1.16,1]
    let last:Point[]=[],shade=1
    // The mooring line bears on the left lip at x=12.173. Preserve the
    // top below its turn. More stone is missing beside the coil to the east.
    const section=(x:number,z:number,loss:number,base:number,end=0)=>{
      const rub=max(0,1-abs(x-12.173)*6.5)
      const chip=exposed?max(0,1-min(abs(x-11.49)*5.1,abs(x-12.76)*6.8,abs(x-19.31)*4.7)):0
      const rim=loss+.062*chip
      const front=z-.016*chip
      const gain=exposed?1-.38*rub-.19*chip-.11*max(0,sin(x*12.7)):1
      const profile:Point[]=[
        [x,1.814,-64.47],[x,1.814,z-.029],[x,base,z],
        [x,2.084-rim,front],[x,2.084,front-rim],[x,2.084,-64.47],
      ]
      if(detail)profile.splice(3,0,[x,1.885+.016*cos(11.7*x),z+.006*sin(x*16.3)],
        [x,2.047-rim,front+.004*sin(20*x)])
      if(end){
        for(let k=0;k<profile.length;k++){
          const p=profile[k],q=profile[(k+1)%profile.length]
          b.tri(end<0?p:q,end<0?q:p,[x,1.94,-63.94],0x7c756f,'lime')
        }
      }
      if(last.length)for(let k=0;k<light.length;k++){
        const a=light[k]*shade,d=light[k]*gain
        b.panel(last[k],profile[k],profile[k+1],last[k+1],stone,[a*.94,d,d*1.03,a],'lime')
      }
      last=profile
      shade=gain
    }
    // Keep the original seed sequence for the joints and the side wall.
    let prior=0
    for(let i=0;i<=n;i++){
      const x=l+(right-l)*(i+(i===0||i===n?0:vary(.32)))/n
      const z=-63.802+vary(.006)-(i===0||i===n?.013:0)
      const loss=i===round(n*.52)&&j%3===1?.047:.015+vary(.009)
      if(exposed&&i>0){
        const mid=(prior+x)*.5
        section(mid,-63.802+.007*cos(25*mid),.017+.008*sin(22*mid),1.841+.012*cos(14*mid))
      }
      section(x,z,loss,1.841+vary(.011),i===0?-1:i===n?1:0)
      prior=x
    }
  }

  // During the return the camera rounds the eastern corner. Continue
  // the courses round it for the full depth of the yard. Rotating the
  // front plane z=-64 about its end puts the return on x=32.
  b.push(32+64,0,-64-6,PI/2) // first joint at local (-6, y, -64)
  for(let i=2;i<13;i++)row(-6,3.3,i,false,true)
  b.pop()
  // Turn the end of the front coping over the corner with a single cheek.
  b.box(32.034,3.894,-64.172,.126,.31,.86,0x9a948c,0,0,0,'lime')
  let start=-64.608
  for(let i=0;i<7;i++){
    const end=i===6?-73.293:-64.627-(i+1)*1.238+vary(.153)
    const tint=new Color(0x989287).multiplyScalar(.89+vary(.117))
    b.box(32.013,3.894+vary(.004),(start+end)/2,.17+vary(.012),.305,start-end-.013,tint,0,0,0,'lime')
    start=end
  }
}
