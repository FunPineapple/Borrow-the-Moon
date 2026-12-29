import type { Batch, Point } from './batch'
import { hallPottery } from './hallPottery'
import { hallTowel } from './hallTowel'

/** Inside the stone rear wall, beneath the upper terrace. The blue fill
 * comes from the front of the house. The dresser sits on the floorboards. */
export function hallRoom(b:Batch) {
  const left=-1.958, right=-.748, back=-3.54, front=-3.102, top=1.08
  const jug=-1.118, cup=-.901, shelf=-3.248
  const oak=0x895236
  // Carry each moulding around the returns. The doors sit a few mm
  // proud of the carcase and the worn top overhangs their two bevels.
  function course(y:number,h:number,inset:number,end:number,color:number,a:number,d:number){
    const row=(v:number,w:number):Point[]=>[
      [left+w,v,back],[left+w,v,front-w],[right-w,v,front-w],[right-w,v,back],
    ]
    const p=row(y,inset),q=row(h,end)
    for(let i=0;i<3;i++){
      const face=[.60,1,.85][i]
      b.panel(p[i],p[i+1],q[i+1],q[i],color,
        [face*a*.83,face*a,face*d,face*d*.83],'home')
    }
  }
  course(.25,.319,0,0,0x593929,.20,.50)
  course(.319,.347,0,.031,oak,.80,.65)
  course(.347,1.018,.031,.031,0x68432e,.44,.61)
  course(1.018,1.066,0,0,oak,.46,.83)
  course(1.066,top,0,.012,0xb48155,.81,.96)
  for(const s of [-1,1]){
    const x=(left+right)/2+s*.271
    const rim=(w:number,a:number,d:number,z:number):Point[]=>[
      [x-w,a,z],[x+w,a,z],[x+w,d,z],[x-w,d,z],
    ]
    const outer=rim(.262,.38,.987,front-.031),inner=rim(.236,.41,.957,front-.015)
    for(let i=0;i<4;i++){
      const next=(i+1)%4,light=[.29,.72,.85,.41][i]
      b.panel(outer[i],outer[next],inner[next],inner[i],0x956547,
        [.62*light,.62*light,light,light],'home')
    }
    const field=b.low?inner:rim(.204,.45,.912,front-.024)
    if(!b.low)for(let i=0;i<4;i++){
      const next=(i+1)%4,light=[.79,.64,.39,.72][i]
      b.panel(inner[i],inner[next],field[next],field[i],oak,
        [light,light,.74*light,.74*light],'home')
    }
    b.panel(field[0],field[1],field[2],field[3],s<0?0x744332:0x71432f,[.44,.49,.67,.49],'home')
    // The hand rubs the upper edge of each turned oak pull lighter.
    // The lower half curls back into the shade of the board above.
    const n=b.low?5:8
    const angle=(i:number)=>i*2*Math.PI/n-(b.low?.1*Math.PI:0)
    const pull=(i:number,tip:boolean):Point=>{
      const a=angle(i),r=tip?.028:.017
      return [x-s*.12+r*Math.cos(a),.72+r*Math.sin(a),tip?front+.017:field[0][2]]
    }
    const rubbed=(i:number)=>.61+.32*Math.sin(angle(i))+.06*Math.cos(angle(i))
    for(let i=0;i<n;i++){
      const gain=.51+.35*Math.sin(angle(i+.5))
      b.panel(pull(i,false),pull(i+1,false),pull(i+1,true),pull(i,true),
        0x845334,[.22,.22,gain,gain],'home')
    }
    for(let i=1;i<n-2;i+=2){
      b.panel(pull(0,true),pull(i,true),pull(i+1,true),pull(i+2,true),0xb37b50,
        [rubbed(0),rubbed(i),rubbed(i+1),rubbed(i+2)],'home')
    }
    if(b.low)b.tri(pull(0,true),pull(3,true),pull(4,true),0x7e5539,'home')
  }
  // Both pots stand on the same plank. Carry their contact shadows
  // through the board itself to avoid a coplanar shadow decal.
  const columns=b.low?[left+.012,jug-.11,jug,jug+.103,cup,cup+.08,right-.012]:
    [left+.012,jug-.17,jug-.075,jug,jug+.085,cup-.064,cup,cup+.091,right-.012]
  const rows=b.low?[back,shelf,front-.012]:[back,shelf-.095,shelf,front-.012]
  function shade([x,,z]:Point){
    const foot=(u:number,v:number,r:number)=>1/(1+((x-u)**2+(z-v)**2)/(r*r))
    return .69+.18*(z-back)-.47*foot(jug,shelf,.059)-.45*foot(cup,shelf-.03,.045)
  }
  for(let i=1;i<columns.length;i++)for(let j=1;j<rows.length;j++){
    const p:Point=[columns[i-1],top,rows[j]],q:Point=[columns[i],top,rows[j]]
    const r:Point=[columns[i],top,rows[j-1]],t:Point=[columns[i-1],top,rows[j-1]]
    b.panel(p,q,r,t,0xbb8358,[shade(p),shade(q),shade(r),shade(t)],'home')
  }
  hallPottery(b,[jug,top,shelf],[cup,top,shelf-.03])
  hallTowel(b)
}
