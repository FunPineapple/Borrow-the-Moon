import { atlasRows } from '../../../src/village/cliffs/practicalMap'

/** The last two lights are at 5.97 m and only shade receivers below
 * 5.72 m (quayLight). Even the largest normal bias leaves a gap over
 * .176 m. This puts the centre more than 1.84 texels below the equator
 * on Low and 3.80 on High, beyond the reach of every filter tap.
 * Face order is +X, -X, +Y, -Y, +Z, -Z. On X views height runs along
 * columns and on Z views it runs along rows. Leave all guards intact. */
export function packLamp(depth:Uint16Array,words:Uint16Array,lamp:number,side:number) {
  const width=side*6, count=width*side, half=side/2
  if(side%2 || words.length!==count || depth.length!==count*atlasRows || lamp<0 || lamp>4)
    throw Error('Invalid lamp layout')
  if(lamp<3) {
    depth.set(words,lamp*count)
    return
  }
  const second=lamp===4
  for(let y=0;y<side;y++){
    const src=y*width, dst=3*count+src
    // Two horizontal directions, each using the left half of a face.
    for(const x of [0,side])
      depth.set(words.subarray(src+x,src+x+half),dst+x+(second?half:0))
    // Of the two vertical directions, only the downward face is needed.
    depth.set(words.subarray(src+3*side,src+4*side),dst+(second?2:3)*side)
    // ±Z use the first half of their scanlines.
    if(y<half)depth.set(words.subarray(src+4*side,src+width),dst+4*side+(second?half*width:0))
  }
}
