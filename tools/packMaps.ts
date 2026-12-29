// Vite calls this only for hosted builds. The originals stay unmodified.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { constants, gunzipSync, gzipSync } from 'node:zlib'
import {
  headerSize, mapChecksum, mapTag, restoreMap, sampleOffset, type MapKind,
} from '../src/mapPacking'

function pack(raw:Buffer,kind:MapKind,low:boolean) {
  const offset=sampleOffset(raw,kind,low)
  const payload=Buffer.alloc(raw.length+headerSize)
  payload.writeUInt32LE(mapTag(kind,low),0)
  payload.writeUInt32LE(raw.length,4)
  payload.writeUInt32LE(mapChecksum(raw),8)
  const data=payload.subarray(headerSize)
  if(kind==='lunar') {
    const width=low?288:576,n=width*width
    // Store each channel separately after subtracting the mean of the
    // previous sample and the one above. Arithmetic wraps modulo 256.
    for(let i=0;i<n;i++) {
      const top=2*(i-width)
      for(let c=0;c<2;c++) {
        const left=i?raw[2*i+c-2]:0, up=top<0?0:raw[top+c]
        data[i+c*n]=raw[2*i+c]-((left+up)>>1)
      }
    }
  } else {
    data.set(raw.subarray(0,offset))
    let prev=0
    for(let i=offset;i<raw.length;i++) {
      // Preserve every nibble, including any final padding.
      const first=raw[i]&15, second=raw[i]>>4
      data[i]=((first-prev)&15)|(((second-first)&15)<<4)
      prev=second
    }
  }
  const packed=gzipSync(payload,{level:9,strategy:constants.Z_FILTERED})
  const check=gunzipSync(packed,{maxOutputLength:payload.length})
  if(!raw.equals(restoreMap(check,kind,low)))throw Error('Map round trip failed')
  return packed
}

export function packedMaps(publicDir:string):Array<{fileName:string,source:Uint8Array}> {
  const maps=[]
  for(const low of [false,true]) {
    for(const kind of ['lunar','ambient'] as const) {
      const stem=kind==='lunar'?'sky/lunar'+(low?'-low':''):'village/ambient/'+(low?'low':'high')
      const raw=readFileSync(join(publicDir,stem+'.bin'))
      maps.push({fileName:stem+'.pack.bin',source:pack(raw,kind,low)})
    }
  }
  return maps
}
