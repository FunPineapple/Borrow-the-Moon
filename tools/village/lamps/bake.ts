import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { gzipSync, gunzipSync } from 'node:zlib'
import { artOutput } from '../../artwork.mjs'
import { sceneSoup } from '../ambient/scene'
import { lightView } from './raster'
import { packLamp } from './pack'
import { atlasRows, faceSize, practicals, meters, mapVersion, recoverDepth } from '../../../src/village/cliffs/practicalMap'

const verify=process.argv.includes('--verify')
const out=artOutput('village/lamps/')
if(!verify)mkdirSync(out,{recursive:true})
for(const low of [false,true]) {
  const start=performance.now()
  const {vertices,indices}=sceneSoup(low)
  const side=faceSize(low), width=side*6, height=side*atlasRows
  const depth=new Uint16Array(width*height)
  for(let i=0;i<practicals.length;i++) {
    const inverse=lightView(vertices,indices,practicals[i],side)
    const words=Uint16Array.from(inverse,d=>Math.round(1/(d*meters)))
    packLamp(depth,words,i,side)
  }
  const raw=Buffer.alloc(8+depth.length*2)
  raw.writeUInt32LE(mapVersion,0)
  raw.writeUInt32LE(side,4)
  for(let y=0,i=0;y<height;y++) {
    let prev=0
    for(let x=0;x<width;x++,i++) {
      const delta=depth[i]-(y?depth[i-width]:0)
      raw.writeUInt16LE((delta-prev)&65535,8+2*i)
      prev=delta
    }
  }
  const data=gzipSync(raw,{level:9})
  const url=new URL((low?'low':'high')+'.bin',out)
  const roundtrip=gunzipSync(verify?readFileSync(url):data)
  if(!raw.equals(roundtrip))throw Error('Lamp visibility mismatch '+url.pathname)
  const pixels=recoverDepth(roundtrip,side)
  for(let i=0;i<depth.length;i++)
    if(depth[i]!==pixels[i*2]+(pixels[i*2+1]<<8)) throw Error('Bad lamp sample '+i)
  if(!verify) writeFileSync(url,data)
  console.log(verify?'Verified':'Baked', low?'low':'high',data.length,'bytes',Math.round(performance.now()-start),'ms')
}
