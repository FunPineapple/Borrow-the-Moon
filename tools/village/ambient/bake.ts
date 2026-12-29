import { rasterize } from './raster'
import { sceneSoup } from './scene'
import { signature } from '../../../src/village/ambient/layout'
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs'
import { artOutput } from '../../artwork.mjs'

/**
 * npm's existing tsx loader is all that is needed:
 * node --import tsx tools/village/ambient/bake.ts
 * --quick renders a lower sample count to preview changes in a few seconds.
 * --verify re-renders and checks the published pair without modifying them.
 *
 * Compute a cosine-weighted estimate of obstructed skylight at every static
 * vertex. Hemispherical Fibonacci quadrature is deterministic. The sky
 * contains no moon, painted lighting or moving characters. We trace through
 * the same geometry as the renderer, including the recesses and door jambs.
 */
const quick=process.argv.includes('--quick')
const verify=process.argv.includes('--verify')
const samples=quick?24:112
const resolution=quick?1536:3072
const out=artOutput('village/ambient/')
if(!verify) mkdirSync(out,{recursive:true})

function bake(low:boolean) {
  const start=performance.now()
  const {vertices,indices,normals,channels,count}=sceneSoup(low)
  // Keep closed solids in the sky view even when only the exposed side
  // is drawn. Pack the result for the smaller runtime receiver set.
  const blockers=sceneSoup(low,true)
  const visibility=new Float32Array(count), energy=new Float32Array(count)
  const targets=new Float32Array(vertices.length)
  const incident=new Uint16Array(count)
  // Move each receiver a few millimetres into its own polygon. Coincident
  // corners otherwise change appearance with the convention for shared edges.
  for(let i=0;i<indices.length;i+=3) {
    const a=indices[i],b=indices[i+1],c=indices[i+2]
    incident[a]++; incident[b]++; incident[c]++
    for(let k=0;k<3;k++){
      const avg=(vertices[3*a+k]+vertices[3*b+k]+vertices[3*c+k])/3
      targets[3*a+k]+=avg;targets[3*b+k]+=avg;targets[3*c+k]+=avg
    }
  }
  for(let i=0;i<count;i++) {
    const k=i*3, n=Math.max(1,incident[i])
    const dx=targets[k]/n-vertices[k],dy=targets[k+1]/n-vertices[k+1],dz=targets[k+2]/n-vertices[k+2]
    const t=Math.min(.36,.014/Math.max(1e-6,Math.sqrt(dx*dx+dy*dy+dz*dz)))
    targets[k]=vertices[k]+t*dx
    targets[k+1]=vertices[k+1]+t*dy
    targets[k+2]=vertices[k+2]+t*dz
  }

  for(let s=0;s<samples;s++) {
    const y=(s+.5)/samples, radius=Math.sqrt(1-y*y)
    const angle=s*2.399963229728653
    const x=radius*Math.cos(angle),z=radius*Math.sin(angle)
    const {basis:m,depth}=rasterize(blockers.vertices,blockers.indices,[x,y,z],resolution)
    const bias=.42*Math.max(1/Math.hypot(m[0],m[1],m[2]),1/Math.hypot(m[4],m[5],m[6]))
    for(let i=0;i<count;i++){
      const k=i*3
      const threshold=normals[k]*x+normals[k+1]*y+normals[k+2]*z
      if(threshold<.04) continue
      const u=targets[k],v=targets[k+1],w=targets[k+2]
      const col=Math.round(u*m[0]+v*m[1]+w*m[2]+m[3])
      const row=Math.round(u*m[4]+v*m[5]+w*m[6]+m[7])
      const d=depth[row*resolution+col]-(u*x+v*y+w*z)
      const weight=threshold*(.74+.39*y)
      energy[i]+=weight
      // Short throws occlude most strongly. A far cliff contributes only a
      // fraction of a nearby lintel, preserving bounced light in alleys.
      if(d>.006+bias/threshold) visibility[i]+=weight*(.30+.70/(1+.31*d))
    }
  }
  const header=Buffer.alloc(8+channels.length*8)
  header.writeUInt32LE(signature,0)
  header.writeUInt32LE(channels.length,4)
  const data=Buffer.alloc((count+1)>>1)
  let pos=0
  for(let j=0;j<channels.length;j++){
    const channel=channels[j]
    header.writeUInt32LE(channel.code,8+j*8)
    header.writeUInt32LE(channel.count,12+j*8)
    const buckets=Array(4).fill(0)
    const end=pos+channel.count
    for(;pos<end;pos++){
      const occ=energy[pos]>.001?visibility[pos]/energy[pos]:.46
      const q=Math.round(15*Math.max(0,Math.min(1,occ)))
      data[pos>>1]|=q<<((pos&1)*4)
      buckets[q>>2]++
    }
    console.log(channel.name,channel.count,'vertex occlusion quartiles',buckets)
  }
  const body=Buffer.concat([header,data])
  const asset=new URL((low?'low':'high')+'.bin',out)
  if(verify) {
    if (!body.equals(readFileSync(asset))) throw new Error('Sky transfer mismatch for '+asset.pathname)
    console.log('Byte match',low?'low':'high')
  } else writeFileSync(asset,body)
  console.log(low?'low':'high',body.length,'bytes',samples,'directions',Math.round(performance.now()-start),'ms')
}
bake(false)
bake(true)
