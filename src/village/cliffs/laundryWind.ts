import { Box3, Sphere, type BufferAttribute, type Group, type Mesh } from 'three'
import type { Batch } from '../batch'

type Load={first:number,end:number,x:number,y:number,z:number,slope:number,weight:number}
const suspended=new WeakMap<Batch,Load[]>()

export function hang(batch:Batch,first:number,x:number,y:number,z:number,slope:number,weight:number) {
  const loads=suspended.get(batch)??[]
  loads.push({first,end:batch.cursor('lime'),x,y,z,slope,weight})
  suspended.set(batch,loads)
}

function upload(a:BufferAttribute,start:number,count:number){
  a.needsUpdate=true
  for(const range of a.updateRanges)if(range.start===start)return
  a.addUpdateRange(start,count)
}

/** The short gusts follow the same swath as the headland grass, reduced
 * in the lee of the houses. The heavier pieces swing less. A second mode
 * lags at the hem. Everything derives from the resting geometry. */
export function laundryWind(batch:Batch,group:Group) {
  const loads=suspended.get(batch)
  if(!loads?.length)return ()=>{}
  suspended.delete(batch)
  const g=(group.getObjectByName('Headland · lime') as Mesh).geometry
  // Fine slubs in the fabric share the mineral atlas. Give each piece
  // a consistent weave scale across folds, independent of the wall behind.
  const uv=g.getAttribute('uv') as BufferAttribute
  const p=g.getAttribute('position') as BufferAttribute
  for(const item of loads)for(let k=item.first;k<item.end;k++){
    const u=p.getX(k)-item.x,v=p.getY(k)-item.y
    uv.setXY(k,.19*u,.19*(v-u*item.slope))
  }
  if(g.userData.swing)return ()=>{}
  const n=g.getAttribute('normal') as BufferAttribute
  const first=loads[0].first,end=loads[loads.length-1].end,start=first*3
  const rest=p.array.slice(start,end*3), normal=n.array.slice(start,end*3)
  const drop=new Float32Array(end-first)
  for(const item of loads)for(let k=item.first;k<item.end;k++){
    const j=k-first
    const dist=item.y+item.slope*(rest[3*j]-item.x)-rest[3*j+1]
    // The weighted seam stays under both jaws, including Float32 rounding.
    drop[j]=dist<.001?0:Math.min(1,dist)
  }
  // Reserve the entire swing before ambient transfer or visibility trimming.
  // The analytic envelope is .028 + .017 + .017 metres at full extension.
  const bounds=new Box3().setFromArray(rest).expandByScalar(.09)
  g.userData.swing={first,end,bounds}
  if(!g.boundingSphere)g.computeBoundingSphere()
  g.boundingSphere!.union(bounds.getBoundingSphere(new Sphere()))
  let last=0
  return (time:number)=>{
    if(time===last)return
    last=time
    if(!time){
      p.array.set(rest,start)
      n.array.set(normal,start)
    }else for(const item of loads) {
      const phase=1.32*item.x-.67*item.z-2.13*time
      const force=1.12-.74*item.weight
      const swing=force*(.028*Math.sin(phase)+.017*Math.sin(.61*time-.062*item.x))
      const flutter=.017*force*Math.sin(phase*1.81+item.x)
      const slope=item.slope
      for(let k=item.first;k<item.end;k++){
        const i=k*3,j=i-start,d=drop[k-first]
        if(!d) continue
        const dx=d*(swing+d*flutter)
        p.array[i]=rest[j]+dx
        p.array[i+1]=rest[j+1]+.104*dx
        p.array[i+2]=rest[j+2]-.31*dx
        // Inverse transpose of the local shear along (1,.104,-.31).
        const a=normal[j],b=normal[j+1],c=normal[j+2]
        const rate=swing+2*d*flutter
        const turn=rate*(a+.104*b-.31*c)/(1+rate*(slope-.104))
        const x=a-turn*slope,y=b+turn
        const unit=127/(Math.sqrt(x*x+y*y+c*c)||1)
        n.array[i]=Math.round(x*unit)
        n.array[i+1]=Math.round(y*unit)
        n.array[i+2]=Math.round(c*unit)
      }
    }
    upload(p,start,rest.length)
    upload(n,start,rest.length)
  }
}
