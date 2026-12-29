import { Box3, Vector3, type BufferAttribute, type Group, type Matrix4, type Mesh } from 'three'
import type { Batch } from './batch'
import { hall } from './hall'

const channels=['joinery','home','pane','reply'] as const
type Span={key:typeof channels[number],first:number,end:number}
const leaves=new WeakMap<Batch,{frame:Matrix4,spans:Span[]}>()

/** Collect only the moving parts of this leaf in the existing draws. */
export function doorway(b:Batch) {
  const frame=b.localFrame(),spans=channels.map(key=>({key,first:0,end:0}))
  b.behindDoor(()=>{
    hall(b)
    // The room stands still. The inner glazing and the oak cross rail
    // under the watcher's palm travel with the leaf, in the same upload.
    for(const span of spans)span.first=b.cursor(span.key)
    for(const x of [-.123,.127]){
      b.panel([x-.10,1.29,.124],[x+.10,1.29,.124],[x+.10,1.67,.124],[x-.10,1.67,.124],
        0xffac62,[.143,.22,.14,.092],'home')
    }
    b.panel([-.292,.97,.1225],[.292,.97,.1225],[.292,1.146,.1225],[-.292,1.146,.1225],
      0x905c35,[.085,.138,.26,.182],'home')
  })
  return ()=>{
    for(const span of spans)span.end=b.cursor(span.key)
    leaves.set(b,{frame,spans})
  }
}

function upload(a:BufferAttribute,start:number,count:number){
  a.needsUpdate=true
  for(const range of a.updateRanges)if(range.start===start)return
  a.addUpdateRange(start,count)
}

// A pair of quantized normal components can just exceed a unit radius.
const packed=(x:number)=>Math.max(-127,Math.min(127,Math.round(x)))

// Bake the clearance inside the stop only on the moving copy. A closed
// leaf, including after reset, keeps its exact masonry bake coordinates.
function moving(group:Group,span:Span,frame:Matrix4,pin:Vector3) {
  const {key,first,end}=span, start=3*first
  const g=(group.getObjectByName('Headland · '+key) as Mesh).geometry
  const p=g.getAttribute('position') as BufferAttribute
  const n=g.getAttribute('normal') as BufferAttribute|undefined
  const rest=p.array.slice(start,3*end), normal=n?.array.slice(start,3*end)
  const leaf=rest.slice(), inverse=frame.clone().invert(), v=new Vector3()
  for(let i=0;i<leaf.length;i+=3) {
    v.fromArray(leaf,i)
    if(key==='joinery'){
      // Only solid wood must clear the lintel. The glow reaches past it.
      v.applyMatrix4(inverse)
      v.y=Math.max(.245,Math.min(1.921,v.y))
      v.z=Math.max(.13,v.z)
      v.applyMatrix4(frame)
    }
    v.sub(pin).toArray(leaf,i)
  }
  if(key==='joinery'){
    // Sweep of the outer stile about the pin, in the mesh's world frame.
    const bounds=new Box3(new Vector3(-.54,.22,.07),new Vector3(.44,1.96,.995)).applyMatrix4(frame)
    g.userData.swing={first,end,bounds}
  }
  return (c:number,s:number)=>{
    if(s===0){
      p.array.set(rest,start)
      if(n && normal)n.array.set(normal,start)
    }else for(let i=0;i<leaf.length;i+=3){
      const x=leaf[i],z=leaf[i+2],j=start+i
      p.array[j]=pin.x+c*x-s*z
      p.array[j+1]=pin.y+leaf[i+1]
      p.array[j+2]=pin.z+s*x+c*z
      if(n && normal){
        // Normals are packed as signed bytes in both the wood and glass.
        const a=normal[i],b=normal[i+2]
        n.array[j]=packed(c*a-s*b)
        n.array[j+2]=packed(s*a+c*b)
      }
    }
    upload(p,start,rest.length)
    if(n)upload(n,start,rest.length)
  }
}

/** Swing out to the left around the two iron pins. World-space rotation
 * keeps the leaf rigid despite different X and Z scales on the cottage. */
export function threshold(batch:Batch,group:Group) {
  const door=leaves.get(batch)
  if(!door)return ()=>{}
  const pin=new Vector3(-.387,0,.176).applyMatrix4(door.frame)
  const parts=door.spans.map(span=>moving(group,span,door.frame,pin))
  let last=0
  return (open:number)=>{
    open=Math.min(1,Math.max(0,open))
    if(last===open)return
    last=open
    const c=Math.cos(1.4*open),s=Math.sin(1.4*open)
    for(const turn of parts)turn(c,s)
  }
}
