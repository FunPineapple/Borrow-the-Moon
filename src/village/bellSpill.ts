import type { BufferAttribute } from 'three'
import { spanUpload } from './knocker'

// bakeLamps appends sorted triples of byte offset, unlit red and lit red.
// Write only that byte. The other two belong to No. 13 and the material.
export function bellSpill(lamps:BufferAttribute,triples:number[]) {
  const data=lamps.array as Uint8Array
  // Store a relative offset and both quantized endpoints in four bytes.
  const samples=new Uint32Array(triples.length/3)
  const runs:{from:number,to:number,start:number,upload:()=>void}[]=[]
  for(let from=0;from<samples.length;){
    const start=triples[from*3]
    let to=from
    // Bridge small gaps in the upload, even across a few shaded faces.
    // Break the range before crossing into a distant part of the mesh.
    while(to<samples.length){
      const j=3*to,offset=triples[j]-start
      if(offset>65535 || (to>from && triples[j]-triples[j-3]>384))break
      samples[to++]=(offset<<16)|(triples[j+2]<<8)|triples[j+1]
    }
    const end=triples[to*3-3]+1
    runs.push({from,to,start,upload:spanUpload(lamps,start,end-start)})
    from=to
  }
  return (amount:number)=>{
    for(const {from,to,start,upload} of runs){
      let dirty=false
      for(let i=from;i<to;i++){
        const sample=samples[i],j=start+(sample>>>16),dark=sample&255
        const value=dark+Math.round(amount*(((sample>>>8)&255)-dark))
        if(data[j]===value)continue
        data[j]=value
        dirty=true
      }
      if(dirty)upload()
    }
  }
}
