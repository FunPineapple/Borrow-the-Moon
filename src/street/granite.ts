import { addOctaves } from './octaves'
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'

function tile(data: Uint8Array<ArrayBuffer>, size: number, name: string) {
  const tex = new DataTexture(data, size, size)
  tex.name = name
  tex.repeat.set(1,1)
  tex.generateMipmaps = true
  tex.minFilter = LinearMipmapLinearFilter
  tex.magFilter = LinearFilter
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

/** A single tile is read at several scales in a stone-local frame. RG is
 * relief, B is the contrast between quartz and feldspar, A is porosity. */
export function graniteTexture() {
  const size=256
  const field=new Float32Array(size*size)
  const data=new Uint8Array(size*size*4)
  let seed=35943
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const samples=new Float32Array(field.length)
  for(let i=0;i<samples.length;++i) samples[i]=rand()-.5
  const sample=(x:number,y:number)=>(x&255)+((y&255)<<8)
  addOctaves(field,samples,n=>.96/Math.pow(n/4,.48))
  // Round feldspar inclusions and holes worn into softer grains. Add them
  // before differentiating the surface to keep their shadows attached.
  for(let i=0;i<3900;i++) {
    const x=rand()*size, y=rand()*size
    const r=.75+rand()**3*2.25, depth = rand() > .4 ? -.23 : .15
    for(let j=Math.floor(y-r); j<=y+r; ++j) for(let k=Math.floor(x-r); k<=x+r; ++k) {
      const h=Math.max(0,1-((y-j)**2+(x-k)**2)/(r*r))
      field[sample(k,j)]+=depth*h
    }
  }
  const byte=(v:number)=>Math.round(Math.min(1,Math.max(0,v))*255)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=sample(x,y)
    const h=field[i]
    data[4*i]=byte(.5+1.23*(field[sample(x-1,y)]-field[sample(x+1,y)]))
    data[4*i+1]=byte(.5+1.23*(field[sample(x,y-1)]-field[sample(x,y+1)]))
    data[4*i+2]=byte(.53+h*.88+.32*samples[i])
    data[4*i+3]=byte(.41-h*.96+.43*samples[(i+7201)&65535])
  }
  return tile(data,size,'Granite | dolerite, mica and pits')
}

/** Fractures branch at several sizes. Some were cemented by pale quartz,
 * others still hold silt. At one metre per tile, a pixel is about 2 mm. */
export function fissureTexture() {
  const n = 512
  const field = new Float32Array(n*n)
  const data = new Uint8Array(n*n*4)
  let seed = 7247
  const random = () => (seed = Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  const at = (x:number,y:number)=> (x&511)+(y&511)*512
  // Perturb the midpoint of each span, then draw pressure-varying strokes.
  function crack(x:number, y:number, u:number, v:number, radius:number, mineral:number, fork:boolean) {
    const dx=u-x, dy=v-y, d=Math.hypot(dx,dy)
    if (d>1.8) {
      const variation=(random()-.5)*.31
      const mx=x+.5*dx+dy*variation, my=y+.5*dy-dx*variation
      if (fork && d>24 && random()<.16) {
        const bend=(random()-.5)*.72
        crack(mx,my,mx+.24*dx+dy*bend,my+.24*dy-dx*bend,radius*.52,mineral,false)
      }
      crack(x,y,mx,my,radius*(.92+random()*.17),mineral,fork)
      crack(mx,my,u,v,radius*(.81+random()*.27),mineral,fork)
      return
    }
    const r=Math.max(.64,radius*(.64+random()*.79))
    for(let j=Math.floor(y-r);j<=y+r;++j) for(let i=Math.floor(x-r);i<=x+r;++i) {
      const q=at(i,j)
      const intensity=mineral*Math.max(0,1-((i-x)**2+(j-y)**2)/(r*r))
      if(Math.abs(field[q])<Math.abs(intensity)) field[q]=intensity
    }
  }
  for(let i=0;i<27;++i) {
    const x=random()*n, y=random()*n
    const angle=i*.73+random(), length=42+random()**3*380
    crack(x,y,x+Math.cos(angle)*length,y+Math.sin(angle)*length,.75+random()**2*2.8,i%3===1 ? 1 : -1,true)
  }
  for(let j=0;j<n;++j) for(let i=0;i<n;++i) {
    const q=at(i,j), v=field[q], index=4*q
    const dx=field[at(i-1,j)]-field[at(i+1,j)]
    const dy=field[at(i,j-1)]-field[at(i,j+1)]
    data[index]=Math.round(127.5+127.5*Math.max(-1,Math.min(1,dx)))
    data[index+1]=Math.round(127.5+127.5*Math.max(-1,Math.min(1,dy)))
    data[index+2]=Math.round(255*Math.max(0,-v))
    data[index+3]=Math.round(255*Math.max(0,v))
  }
  return tile(data,n,'Granite | mineral fractures and silt')
}
