// Hosted builds may add smaller neighbors to the ordinary binary files.
// Dev, offline, missing streams and failed transfers use the original URLs.
declare const __PACK_MAPS__: boolean
export type MapKind = 'lunar' | 'ambient'
export const headerSize = 12

export function mapTag(kind:MapKind,low:boolean) {
  // Little-endian LN1H/LN1L or AO1H/AO1L.
  return (kind==='lunar'?0x314e4c:0x314f41) | ((low?0x4c:0x48)<<24)
}

export function mapChecksum(bytes:Uint8Array) {
  // Gzip verifies the filtered payload. Also check the reconstructed bytes.
  let hash=2166136261
  for(let i=0;i<bytes.length;i++)hash=Math.imul(hash^bytes[i],16777619)
  return hash>>>0
}

function capacity(kind:MapKind,low:boolean) {
  return kind==='lunar'?2*(low?288:576)**2:1048576
}

/** Return the start of the filterable samples. The village's BAO2 header
 * stays intact, including its mesh identifiers and vertex counts. */
export function sampleOffset(data:Uint8Array,kind:MapKind,low:boolean) {
  if(kind==='lunar') {
    if(data.length!==capacity(kind,low))throw Error('Invalid lunar dimensions')
    return 0
  }
  const view=new DataView(data.buffer,data.byteOffset,data.byteLength)
  if(data.length<8||data.length>capacity(kind,low)||view.getUint32(0,true)!==0x324f4142)
    throw Error('Invalid ambient map')
  const count=view.getUint32(4,true), offset=8+8*count
  if(!count||count>16||offset>data.length)throw Error('Invalid ambient channels')
  let samples=0
  for(let i=0;i<count;i++)samples+=view.getUint32(12+8*i,true)
  if(offset+Math.ceil(samples/2)!==data.length)throw Error('Invalid ambient dimensions')
  return offset
}

/** Consume a freshly inflated buffer. Ambient samples are restored in place. */
export function restoreMap(inflated:Uint8Array,kind:MapKind,low:boolean) {
  const view=new DataView(inflated.buffer,inflated.byteOffset,inflated.byteLength)
  if(inflated.length<headerSize||view.getUint32(0,true)!==mapTag(kind,low)||
    view.getUint32(4,true)!==inflated.length-headerSize)throw Error('Invalid packed map')
  const data=inflated.subarray(headerSize)
  const offset=sampleOffset(data,kind,low)
  let out=data
  if(kind==='lunar') {
    // Two planes of byte residuals. At a row break the left neighbor is
    // the end of the preceding row. Before the first pixel it is zero.
    const width=low?288:576, n=width*width
    out=new Uint8Array(2*n)
    let r=0,g=0
    for(let i=0;i<n;i++) {
      const top=2*(i-width)
      r=(data[i]+((r+(top<0?0:out[top]))>>1))&255
      g=(data[i+n]+((g+(top<0?0:out[top+1]))>>1))&255
      out[2*i]=r
      out[2*i+1]=g
    }
  } else {
    let prev=0
    for(let i=offset;i<data.length;i++) {
      const first=(prev+data[i])&15
      prev=(first+(data[i]>>4))&15
      data[i]=first|(prev<<4)
    }
  }
  if(mapChecksum(out)!==view.getUint32(8,true))throw Error('Map checksum mismatch')
  return out
}

async function unpack(response:Response,kind:MapKind,low:boolean,signal?:AbortSignal) {
  if(!response.ok||!response.body)throw Error('Missing packed map')
  const reader=response.body.pipeThrough(new DecompressionStream('gzip'),{signal}).getReader()
  const buffer=new Uint8Array(headerSize+capacity(kind,low))
  let offset=0
  for(;;) {
    const {done,value}=await reader.read()
    if(done)break
    if(offset+value.length>buffer.length) {
      await reader.cancel()
      throw Error('Oversized map')
    }
    buffer.set(value,offset)
    offset+=value.length
  }
  if(signal?.aborted)throw signal.reason
  return restoreMap(buffer.subarray(0,offset),kind,low)
}

export async function readMap(url:string,kind:MapKind,low:boolean,signal?:AbortSignal) {
  if(signal?.aborted)throw signal.reason
  if(typeof __PACK_MAPS__!=='undefined'&&__PACK_MAPS__&&
    typeof DecompressionStream!=='undefined'&&url.endsWith('.bin')) {
    try {
      const response=await fetch(url.slice(0,-4)+'.pack.bin',{signal})
      return await unpack(response,kind,low,signal)
    } catch {
      // A cancelled scene should never start a second request.
      if(signal?.aborted)throw signal.reason
    }
  }
  const response=await fetch(url,{signal})
  if(!response.ok)throw Error('Missing map')
  const bytes=new Uint8Array(await response.arrayBuffer())
  if(signal?.aborted)throw signal.reason
  return bytes
}
