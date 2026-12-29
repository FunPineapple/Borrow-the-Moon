import type { Mesh, BufferAttribute, Group } from 'three'
import type { Batch, Point } from './batch'
import { rivet } from './ironwork'
import { doorKnock, spanUpload } from './knocker'
import type { Context } from '../api'
import { addressState } from '../terrain/address'
import { answerLight } from '../terrain/answerLight'

const spans=new WeakMap<Batch,[number,number]>()

// A length of the old hanging wire remains between the brass eyes. The
// number is now fastened to a wall, clear of the opening leaf and its stay.
export function salvagedNumber(b:Batch) {
  b.push(.762,1.47,0,0)
  const band=(w:number,h:number,d:number,r:number):Point[]=>[
    [-w+r,-h,d],[w-r,-h,d],[w,-h+r,d],[w,h-r,d],
    [w-r,h,d],[-w+r,h,d],[-w,h-r,d],[-w,-h+r,d],
  ]
  const first=b.cursor('joinery')
  b.markMetal(()=>{
    const front=band(.193,.111,.055,.019)
    let edge=band(.228,.145,.011,.026)
    function lip(next:Point[],tint:number) {
      for(let i=0;i<8;i++){
        const j=(i+1)%8
        const gain=(k:number)=>.87+edge[k][1]*1.33+.082*Math.sin(k*3.6)
        const a=gain(i),c=gain(j)
        b.panel(edge[i],edge[j],next[j],next[i],tint,[a*.73,c*.73,c,a],'joinery')
      }
      edge=next
    }
    lip(band(.228,.145,.036,.026),0x715346)
    lip(band(.218,.137,.05,.025),0xb87e50)
    lip(band(.205,.123,.058,.022),0x386064)
    lip(front,0xf3dfaf)
    for(let i=0;i<8;i++)b.tri(front[i],front[(i+1)%8],[0,0,.056],0x1e4350,'joinery')
    // Pressed ivory strokes. The top bowl is narrower and ends in a
    // short serif. Share the waist and keep the old figures' heavy feet.
    function stroke(rows:number[][]) {
      const p=(x:number,y:number,z=.064):Point=>[x*.001,y*.001,z]
      const wear=(x:number,y:number)=>.92+.0011*y+.054*Math.cos(.039*x+.065*y)
      for(let i=1;i<rows.length;i++){
        const [a,c,d,e]=rows[i-1], [f,g,h,k]=rows[i]
        const edge=(x:number,y:number,u:number,v:number)=>p(x+.062*(x-u),y+.062*(y-v),.054)
        b.panel(p(a,c),p(f,g),p(h,k),p(d,e),0xffedc3,
          [wear(a,c),wear(f,g),wear(h,k),wear(d,e)],'joinery')
        b.panel(edge(a,c,d,e),edge(f,g,h,k),p(f,g),p(a,c),0xe5b679,[.37,.44,.91,.86],'joinery')
        b.panel(edge(h,k,f,g),edge(d,e,a,c),p(d,e),p(h,k),0xd9ac71,[.27,.32,.84,.81],'joinery')
      }
      for(const j of [0,rows.length-1]){
        const [a,c,d,e]=rows[j]
        b.quad(p(a,c,.054),p(d,e,.054),p(d,e),p(a,c),j?0xa4764d:0xe0b786,'joinery')
      }
    }
    stroke([[-95,81,-62,81],[-95,-46,-62,-46],[-132,-53,-25,-53],[-132,-81,-25,-81]])
    stroke([[-131,60,-95,81],[-131,31,-95,49]])
    stroke([[10,56,34,35],[30,76,44,48],[57,84,60,55],[93,82,82,55],
      [117,71,92,49],[129,53,96,43],[127,27,95,32],[108,6,86,18],
      [127,-9,96,-20],[134,-31,98,-27],[129,-55,96,-43],[113,-73,88,-51],
      [89,-84,78,-55],[56,-84,56,-55],[27,-76,41,-48],[7,-55,30,-34]].reverse())
    stroke([[48,18,86,18],[48,-12,94,-12]])
    // A bent hanger is trapped under each eye. Wrap both wires around
    // the same off-centre nail. The screw heads are peened over the wire.
    for(const s of [-1,1]){
      const x=s*(.158-.002*s),y=.084+.003*s
      b.panel([x,y-.004,.058],[.006,.211,.059],[.006,.217,.059],[x,y+.004,.058],
        0xc38c54,[.47,.8,1.15,.59],'joinery')
      rivet(b,x,y,.055,.012,s*.82,0xbd7d4a)
    }
    b.cyl(.006,.213,.035,.009,.011,.05,0x624337,6,Math.PI*.5,0,0,'joinery')
    rivet(b,.006,.213,.058,.014,.19,0xa1764e)
  })
  spans.set(b,[first,b.cursor('joinery')])
  b.pop()
}

// Only these few packed lamp bytes change. Retain the baked energy and both
// other material channels. No new shader feature or pass on the headland.
export function numberLight(batch:Batch,group:Group) {
  const [first,end]=spans.get(batch)!
  const mesh=group.getObjectByName('Headland · joinery') as Mesh
  const lamps=mesh.geometry.getAttribute('harborLamps') as BufferAttribute
  const bytes=lamps.array as Uint8Array
  const start=first*3,count=(end-first)*3
  const rest=bytes.slice(start,start+count),upload=spanUpload(lamps,start,count)
  const knock=doorKnock(batch,mesh.geometry)
  let last=0
  return (ctx?:Context,welcome=-1)=>{
    let amount=0
    if(ctx) {
      const address=addressState(ctx.sim),t=ctx.sim.time-address.replyAt
      if(t>0&&t<Infinity) {
        const catchLight=Math.min(1,Math.max(0,(welcome-2.85)*1.4))
        amount=Math.round(186*answerLight(t,ctx.controls.reduced)+56*catchLight)
      }
      const glint=knock(ctx,address.thirteen)
      if(glint)amount+=Math.round(glint*(1-amount/255))
    }else knock(undefined,-Infinity)
    if(amount===last)return
    last=amount
    for(let i=0;i<count;i+=3)bytes[start+i]=Math.min(255,rest[i]+amount)
    upload()
  }
}
