import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'

function makeLattice(seed: number, lattice: Float32Array, n: number) {
  for(let i=0;i<4*n*n;i++) {
    seed = (Math.imul(1664525,seed)+1013904223)|0
    lattice[i] = seed/4294967296
  }
  return seed
}

function addOctave(field: Float32Array, lattice: Float32Array, n: number, side: number, gain: number) {
  const mask=n-1
  for(let y=0,k=0;y<side;++y) {
    const v=y*n/side
    const row=(v|0)*n
    const next=((1+(v|0))&mask)*n
    const f=v-(v|0), b=f*f*(3-2*f)
    for(let x=0;x<side;++x) {
      const u=x*n/side
      const left=u|0, right=(left+1)&mask
      const d=u-left, a=d*d*(3-2*d)
      for(let c=0;c<4;c++,k++) {
        const p=lattice[4*(row+left)+c]*(1-a)+lattice[4*(row+right)+c]*a
        const q=lattice[4*(next+left)+c]*(1-a)+lattice[4*(next+right)+c]*a
        field[k]+=gain*((1-b)*p+b*q)
      }
    }
  }
}

/** A tileable turbulence field. The independent channels let ash and sea mist
 * cross different scales of the same flow without moving in lockstep. */
export function windTexture() {
  let seed=730947
  const side=128
  const field = new Float32Array(side*side*4)
  const lattice = new Float32Array(field.length/4)
  let gain=.48
  for(let n=8;n<side;n*=2) {
    seed=makeLattice(seed,lattice,n)
    addOctave(field,lattice,n,side,gain)
    gain*=.565
  }
  // At the finest scale every texel lands directly on a lattice point.
  // Fold this octave into packing, keeping both float32 rounding steps.
  const bytes=new Uint8Array(field.length)
  for(let i=0;i<bytes.length;i++) {
    seed = (Math.imul(1664525,seed)+1013904223)|0
    const sample=Math.fround(seed/4294967296)
    const value=Math.fround(field[i]+gain*sample)
    bytes[i]=Math.min(255,Math.max(0,128+value*255))
  }
  const map = new DataTexture(bytes,side,side)
  map.name='Estuary • billow and curl'
  map.wrapS=map.wrapT=RepeatWrapping
  map.minFilter=LinearMipmapLinearFilter
  map.magFilter=LinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}
