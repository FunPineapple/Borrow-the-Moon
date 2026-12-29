/** Lamp centres in metres in the same world space as the static quay.
 * The two market lamps share the last row of six guarded square views.
 * The last number is the radius of the mantle modeled by the shader. */
export const practicals=[
  [11.63,4.303,-68.426,.329], [19.27,4.303,-68.426,.329],
  [11.715,3.232,-66.98,.19], [10.66,5.97,-64.21,.335], [20.44,5.97,-64.23,.335]
] as const
export const faceSize=(low:boolean)=>low?128:256
export const border=4
export const meters=1/2048
export const horizon=6
export const atlasRows=4
export const mapVersion=0x32504d4c

/** Fill the final texture buffer directly from the decompressor. Read to EOF
 * even after filling it so a bad trailer or an extra chunk still fails. */
export async function readLampBytes(stream:ReadableStream<Uint8Array>,side:number) {
  const bytes=new Uint8Array(8+side*6*side*atlasRows*2)
  const reader=stream.getReader()
  let offset=0
  try {
    while(true) {
      const {done,value}=await reader.read()
      if(done)break
      if(value.length>bytes.length-offset) {
        await reader.cancel()
        throw Error('Oversized quay depth atlas')
      }
      bytes.set(value,offset)
      offset+=value.length
    }
  } finally {reader.releaseLock()}
  if(offset!==bytes.length)throw Error('Truncated quay depth atlas')
  return bytes
}

/** Restore axial distances, in rows of little-endian words for an RG8 tile.
 * A slope predictor leaves long runs of zeros on pavement and building walls. */
export function recoverDepth(bytes:Uint8Array,side:number) {
  const width=side*6, height=side*atlasRows
  const words=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  if(bytes.length!==8+width*height*2||words.getUint32(0,true)!==mapVersion||
    words.getUint32(4,true)!==side) throw Error('Invalid quay depth atlas')
  // Decode little-endian words in place, even for unaligned subarrays.
  // The first row has no predecessor. Stores wrap modulo 65536.
  const stride=2*width
  let dx=0
  for(let i=8;i<8+stride;i+=2) {
    dx+=words.getUint16(i,true)
    words.setUint16(i,dx,true)
  }
  for(let row=8+stride;row<bytes.length;row+=stride) {
    dx=0
    for(let i=row;i<row+stride;i+=2) {
      dx+=words.getUint16(i,true)
      words.setUint16(i,words.getUint16(i-stride,true)+dx,true)
    }
  }
  return bytes.subarray(8)
}
