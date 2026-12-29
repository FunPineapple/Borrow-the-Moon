import { Color } from 'three'
import type { Batch, Point } from '../batch'

const {sin,cos,PI}=Math

// The staves stop at each hoop. The first and last courses of iron
// pick up these same corners, so even the thin edge closes on the wood.
function barrel(b:Batch,timber:number,phase:number){
  const n=b.low?8:14
  const angles=Array.from({length:n},(_,i)=>i*2*PI/n)
  const section=(y:number,add=0,r=.271+.219*(y/.95)*(1-y/.95))=>
    angles.map((a):Point=>[(r+add)*cos(a),y,-(r+add)*sin(a)])
  const oak=new Color(timber).lerp(new Color(0x987354),.33)
  const boards=angles.map((a,i)=>oak.clone().multiplyScalar(.97+.22*sin(phase+i*7.98)+.09*cos(a*3)))
  const edge=(p:Point,q:Point):Point=>[p[0]+(q[0]-p[0])*.051,p[1],p[2]+(q[2]-p[2])*.051]
  let foot=section(.002)
  function course(top:Point[],shade:number,light:number){
    for(let i=0;i<n;i++){
      const j=(i+1)%n,p=foot[i],q=foot[j],r=top[j],s=top[i]
      const left=b.low?p:edge(p,q),end=b.low?s:edge(s,r)
      const wear=1+.14*sin(i*4.52+phase+top[i][1]*8)
      if(!b.low)b.panel(p,left,end,s,boards[i],[.18,.43,.48,.19],'joinery')
      b.panel(left,q,r,end,boards[i],[.84*shade,shade,light*wear,.79*light],'joinery')
    }
    foot=top
  }
  for(const h of b.low?[.114,.826]:[.114,.382,.598,.826]){
    if(b.low&&h>.5)course(section(.465),.79,1.12)
    const a=h-.024,c=h+.024
    course(section(a,b.low?.004:0),h<.2?.36:.84,.93)
    b.markMetal(()=>{
      const scale=angles.map(t=>1+.24*sin(phase+7*t+h*15)+.16*cos(3*t-h*9))
      let last=-1
      function band(row:Point[],gain:number,color:number){
        last=b.ring(row,last,color,scale.map(v=>gain*v))
        foot=row
      }
      band(foot,.52,0x342f2e)
      if(!b.low){
        band(section(a+.004,.008),.81,0x403937)
        band(section(c-.005,.008),1.14,0x464344)
      }
      band(section(c,b.low?.004:0),1.09,0x4c4844)
    })
  }
  course(section(b.low?.932:.95),.8,1.14)
  course(section(b.low?.919:.949,0,.244),1.25,.9)
  if(!b.low)course(section(.924,0,.244),.66,.35)

  // Cut the head along parallel chords, sharing the polygon at the croze.
  for(let i=0;i<n/2;i++){
    const p=foot[i],q=foot[i+1],r=foot[n-i-1],s=foot[(n-i)%n]
    const color=i%2?0xa8805b:0x89684e
    if(i===0)b.tri(p,q,r,color,'joinery')
    else if(i===n/2-1)b.tri(p,q,s,color,'joinery')
    else b.panel(p,q,r,s,color,[.84,1,.89,.79],'joinery')
  }
  if(!b.low)b.cyl(0,.93,.106,.03,.035,.014,0x664531,6,0,0,0,'joinery')
}

// A square nail flared by the hammer, with its skirt seated in the face.
function nail(b:Batch,x:number,y:number,z:number){
  const p:Point=[x,y,z+.006]
  const edge=(a:number):Point=>[x+.013*cos(a),y+.013*sin(a),z]
  b.markMetal(()=>{
    for(let i=0;i<4;i++)b.tri(edge(i*PI/2),edge((i+1)*PI/2),p,i<2?0x685749:0x3e3531,'joinery')
  })
}

// The four corner blocks share the available load with the rim above.
// Each wall is built facing +Z in the space between adjacent blocks.
function frame(b:Batch,w:number,d:number,post:number,lo:number,hi:number,tints:number[],
               wall:(span:number,side:number)=>void){
  for(const i of [-1,1])for(const j of [-1,1]){
    b.box((w-post/2)*i,(lo+hi)/2,(d-post/2)*j,post,hi-lo,post,
      tints[i<0?0:1],0,0,0,'joinery',1)
  }
  for(let i=0;i<4;i++){
    const a=i*PI/2,r=i%2?w:d
    b.push(r*sin(a),0,r*cos(a),a)
    wall((i%2?d:w)-post,i)
    b.pop()
  }
}

function crate(b:Batch,wood:number[]){
  const w=.3935,d=.3815,u=w-.079,v=d-.079
  frame(b,w,d,.079,-.003,.595,wood.slice(4,6),(s,side)=>{
    // The dark lining shows only through the open drainage seams.
    b.quad([-s,0,-.026],[s,0,-.026],[s,.584,-.026],[-s,.584,-.026],0x493931,'joinery')
    for(let j=0;j<4;j++){
      const y=.024+.144*j,h=.152+.144*j,t=wood[(side+j)%4]
      b.panel([-s,y,0],[s,y,0],[s,h,0],[-s,h,0],t,
        [j?.69:.43,.76,1.18,.96+.16*sin(j+side)],'joinery')
      if(!b.low){
        if(j<3)b.panel([-s,h,0],[s,h,0],[s,h,-.026],[-s,h,-.026],t,[1.23,1.15,.4,.46],'joinery')
        b.quad([-s,y,-.026],[s,y,-.026],[s,y,0],[-s,y,0],0x5b4130,'joinery')
      }
    }
    if(!b.low&&side!==0)for(const x of [-s-.037,s+.037]){
      nail(b,x,.094,0)
      nail(b,x,.517,0)
    }
  })
  const lid=(l:number,r:number,z:number,t:number)=>{
    b.panel([l,.584,z],[r,.584,z],[r,.584,-z],[l,.584,-z],t,[.78,1.06,.94,.72],'joinery')
  }
  for(let i=0;i<4;i++)lid((i-2)*u/2,(i-1)*u/2,d,wood[i])
  lid(-w,-u,v,wood[4])
  lid(u,w,v,wood[5])
  const tilt=Math.atan2(.441,.64)
  b.box(0,.3055,.4,.853,.066,.039,wood[6],0,0,tilt,'joinery')
  if(!b.low)for(const i of [-1,1])nail(b,i*.335,.3055+i*.335*Math.tan(tilt),.4195)
}

export function stores(b:Batch,jitter:(r:number)=>number,pick:()=>number){
  for(const [x,z,n] of [[-2.67,-65.36,3],[5.52,-67.05,1],
    [24.87,-65.76,2],[27.91,-69.682,4],[11.70,-66.98,1]]){
    const base=x>11&&x<19.9?2.098:4.045
    b.push(x,base-.007,z,jitter(.29))
    for(let i=0;i<n;i++){
      const u=.848*(i%2)+jitter(.034),v=-.87*Math.floor(i/2)+jitter(.094)
      const phase=x*2.31+v*13
      b.push(u,0,v,i%2?0:phase)
      if(i%2)crate(b,Array.from({length:7},()=>pick()))
      else {
        const color=pick()
        // Keep the landing's stain draw for the separate lamp cask.
        if(x!==11.70)barrel(b,color,phase)
      }
      b.pop()
    }
    b.pop()
  }
}

export function tray(b:Batch,x:number,y:number,z:number,angle:number){
  b.push(x,y,z,angle)
  const worn=angle>.2?0x876145:angle>.1?0x996e4e:0xa47f5d
  const foot=y<4.1?-.006:0
  b.box(0,(.034+foot)/2,0,.852,.034-foot,.535,0x635244,0,0,0,'joinery')
  frame(b,.426,.2675,.063,.034,.208,[0x4a3832,0x533e34],(s,side)=>{
    const t=.032
    function board(l:number,r:number,a:number,h:number,color:number){
      b.panel([l,a,0],[r,a,0],[r,h,0],[l,h,0],color,[.62,.81,1.12,.95],'joinery')
      b.panel([r,a,-t],[l,a,-t],[l,h,-t],[r,h,-t],color,[.33,.37,.84,.76],'joinery')
    }
    function edge(l:number,r:number,h:number,up:boolean){
      const a=up?0:-t,c=up?-t:0
      b.panel([l,h,a],[r,h,a],[r,h,c],[l,h,c],worn,[1.27,1.11,.87,.9],'joinery')
    }
    if(b.low)board(-s,s,.034,.208,side%2?0xad8059:worn)
    else {
      board(-s,s,.034,.112,0x8b6246)
      const end=side%2===1,h=end?.161:.124,gap=end?.092:s
      edge(-gap,gap,.112,true)
      // Leave the grip open right through the short end.
      if(end)for(const sign of [-1,1]){
        const u=sign*gap
        board(sign<0?-s:u,sign<0?u:s,.112,h,worn)
        const a=sign<0?0:-t,c=sign<0?-t:0
        b.quad([u,.112,a],[u,.112,c],[u,h,c],[u,h,a],0x795339,'joinery')
      }
      board(-s,s,h,.208,end?0xb5885f:worn)
      edge(-gap,gap,h,false)
      for(const u of [-s-.031,s+.031])nail(b,u,.17,0)
    }
    edge(-s,s,.208,true)
  })
  b.pop()
}
