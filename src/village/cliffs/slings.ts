import type { Batch, Point } from '../batch'
import { lay } from './rope'

const {PI,cos,sin}=Math
const coir=0xad8559

// Haul the cork line up at the west shed. The larger seine beside the
// market ladder hangs to dry with its weight gathered near the right end.
function net(b:Batch,x:number,d:number,z:number,west:boolean,twists:number[]){
  const rows=b.low?2:west?4:6, cols=b.low?6:10
  function knot(i:number,j:number):Point {
    const t=i/cols, v=j/rows, bow=4*t*(1-t)
    const y=3.744-.123*bow-(west?.16*(1-t):.18*t)
    const drop=west?.16+.38*bow*(1.4-t):.27+.81*bow*(.42+t)
    const shift=west?.12*(1-t):-.097*bow
    return [x+d*(.104+.792*t+shift*v),y-drop*v,z+1.109+.084*bow*v+.021*sin(13*t)*v]
  }
  const edge=(j:number)=>Array.from({length:cols/2+1},(_,i)=>knot(2*i,j))
  const top=edge(0), cork=edge(rows)
  top.unshift([x,top[0][1],z+.926])
  top.push([x+d,top[top.length-1][1],z+.926])
  lay(b,top,.018,coir,4,0,0,false)
  lay(b,cork,.017,0x99704b,4,0,0,false)
  // Two families of continuous diagonals meet on alternate knots. The
  // side cords catch the cut ends. All twine sweeps share their rings.
  for(const side of [0,cols]){
    lay(b,Array.from({length:rows/2+1},(_,j)=>knot(side,j*2)),.012,coir,3,0,0,false)
    for(let k=-rows+2;k<cols;k+=2){
      const strand:Point[]=[]
      for(let j=Math.max(0,-k);j<=Math.min(rows,cols-k);j++){
        strand.push(knot(side?cols-k-j:k+j,j))
      }
      lay(b,strand,.008,west?0x897253:0x90856e,3,0,0,false)
    }
  }
  for(let i=1;i<cork.length-1;i++){
    if(west&&i===3)continue
    const [u,h,w]=cork[i]
    const angle=Math.atan2(cork[i+1][1]-cork[i-1][1],cork[i+1][0]-cork[i-1][0])
    const r=west?.052:.062
    const tint=i===(west?1:3)?0xb35b36:i===2?0xa8865f:0xd1b083
    b.cyl(u,h,w,r,r*1.11,west?.146:.183,tint,6,.09,0,angle-PI/2+(twists[i]??0),'joinery')
  }
}

// On the outboard bolts the empty hauling line is coiled clear of the
// rocks. At the busier ladder a tarred rope fender hangs by its neck.
export function gear(b:Batch,x:number,d:number,z:number,west:boolean,end:boolean,twists:number[]){
  if(!end){
    if(!west||!b.low)net(b,x,d,z,west,twists)
    return
  }
  if(b.low)return
  if(west){
    const coil:Point[]=[[x,3.39,z+.954]]
    for(let i=0;i<=30;i++){
      const angle=i*PI/5, t=i/30, fall=1-cos(angle)
      const shift=.05*twists[Math.floor(i/6)]
      coil.push([x+(.155+.027*fall)*sin(angle)+shift,3.397-(.41+.035*t)*fall,z+1.081+.156*t])
    }
    coil.push([x,3.32,z+1.19],[x+.097,3.01,z+1.235],[x+.048,2.73,z+1.241])
    lay(b,coil,.024,coir,4)
    lay(b,[[x-.086,3.339,z+.91],[x-.062,3.32,z+1.268],[x+.056,3.312,z+1.248],[x+.081,3.32,z+.91]],.022,0x67452e,4,0,0,false)
  }else{
    const u=x+d
    lay(b,[[u,3.43,z+.927],[u-.02,3.412,z+1.172],[u-.048,3.303,z+1.217],[u-.055,3.06,z+1.224]],.028,coir,5,0,0,false)
    let last=-1
    const profile=[[2.295,.032],[2.38,.13],[2.83,.14],[2.94,.121],[3.026,.066],[3.108,.066],[3.127,.019]]
    for(const [i,[h,r]] of profile.entries()){
      const circle:Point[]=[], gain:number[]=[]
      for(let j=0;j<10;j++){
        const a=j*PI*.2+.126*i
        circle.push([u-.055+r*sin(a),h,z+1.224+r*cos(a)])
        gain.push((j%2?.71:1.13)+(twists[i%6]||0))
      }
      last=b.ring(circle,last,i<3?0x674939:i===4?0x763c2a:0xc59964,gain)
      if(i===0)for(let j=1;j<9;j++)b.tri(circle[0],circle[j+1],circle[j],0x523c2e,'joinery')
    }
  }
}
