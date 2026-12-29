import type { BufferAttribute, BufferGeometry } from 'three'
import type { Context, System } from '../api'

// First is the last pinned row. Each row has three vertices across the fold.
export type LooseEnd = { first:number, rows:number, side:number, length:number }

const trail=.28, outward=Math.sqrt(1-trail*trail)
const ramp=(t:number)=>t<=0 ? 0 : t>=1 ? 1 : t*t*(3-2*t)

// Bound the sum of the rotated levers, including the blade's width, for
// either current direction. Both shadow and view ranges have 20 mm padding.
function bendLimit(p:Float32Array, rows:number) {
  const radius=(i:number,k:number)=>Math.hypot(p[i+1]-p[k+1],
    outward*Math.abs(p[i]-p[k])+trail*Math.abs(p[i+2]-p[k+2]))
  let arc=0, lever=0
  for (let j=1; j<=rows; ++j) {
    const i=j*9+3, w=j/rows
    arc+=w*radius(i,i-9)
    lever=Math.max(lever,arc+w*Math.max(radius(i,i-3),radius(i,i+3)))
  }
  return Math.min(.22,.019/lever)/rows
}

export function wrack(ctx:Context, geometry:BufferGeometry, ends:LooseEnd[]):System {
  const position=geometry.getAttribute('position') as BufferAttribute
  const normal=geometry.getAttribute('normal') as BufferAttribute
  const vertices=position.array as Float32Array, normals=normal.array as Float32Array|Int16Array
  // Rotation is linear. Work in the original normal scale and round once
  // on upload, always bending from the resting pose stored with each tip.
  const direction=normals instanceof Int16Array
    ? (x:number)=>Math.max(-32767,Math.min(32767,Math.round(x)))
    : (x:number)=>x
  let start=vertices.length, end=0, lowest=Infinity
  const blades=ends.map(({first,rows,side,length})=>{
    const base=3*first, stop=base+9*(rows+1)
    const p=vertices.slice(base,stop), n=normals.slice(base,stop), tip=p[p.length-5]
    lowest=Math.min(lowest,tip)
    start=Math.min(start,base+9)
    end=Math.max(end,stop)
    return {base,p,n,tip,dx:side*outward,bend:bendLimit(p,rows),lag:.065+.15*length,
      pull:0,previous:0,current:0,endpoint:0,shown:0}
  })
  const positions={start,count:end-start}, directions={start,count:end-start}
  let sea=ctx.sim?.sea, active=false

  // Rotate each station about the previous center, carrying its offset
  // down the free leg. The rotation plane contains up and (dx,0,dz).
  function pose(b:typeof blades[number], load:number) {
    const {p,n,base,dx}=b
    b.shown=load
    if (!load) {
      for (let i=9; i<p.length; ++i) {
        vertices[base+i]=p[i]
        normals[base+i]=n[i]
      }
      return
    }
    const dz=trail*Math.sign(load), angle=b.bend*Math.abs(load)
    let offset=0, lift=0
    for (let j=9; j<p.length; j+=9) {
      const theta=angle*(j/9), s=Math.sin(theta), c=Math.cos(theta)-1
      const center=j-6
      let next=0, rise=0
      for (let k=j; k<j+9; k+=3) {
        const along=dx*(p[k]-p[center])+dz*(p[k+2]-p[center+2])
        const y=p[k+1]-p[center+1]
        const shift=offset+c*along-s*y, up=lift+s*along+c*y
        if (k===j+3) { next=shift; rise=up }
        const i=base+k
        vertices[i]=p[k]+dx*shift
        vertices[i+1]=p[k+1]+up
        vertices[i+2]=p[k+2]+dz*shift
        const tangent=dx*n[k]+dz*n[k+2], turn=c*tangent-s*n[k+1]
        normals[i]=direction(n[k]+dx*turn)
        normals[i+1]=direction(n[k+1]+s*tangent+c*n[k+1])
        normals[i+2]=direction(n[k+2]+dz*turn)
      }
      offset=next
      lift=rise
    }
  }

  function paint(alpha:number) {
    let changed=false
    active=false
    for (let i=0; i<blades.length; ++i) {
      const b=blades[i], load=b.previous+alpha*(b.endpoint-b.previous)
      if (b.pull || b.current || b.previous) active=true
      if (load===b.shown) continue
      pose(b,load)
      changed=true
    }
    if (!changed) return
    // One bounded interval covers any prior change still pending offscreen.
    position.clearUpdateRanges()
    normal.clearUpdateRanges()
    position.updateRanges.push(positions)
    normal.updateRanges.push(directions)
    position.needsUpdate=normal.needsUpdate=true
  }

  function reset() {
    sea=ctx.sim.sea
    if (!active) return
    for (let i=0; i<blades.length; ++i) {
      const b=blades[i]
      b.pull=b.previous=b.current=b.endpoint=0
    }
    paint(1)
  }

  return {
    reset,
    update(dt) {
      if (ctx.controls.reduced) return reset()
      if (!(dt>0)) return
      // All these tips are in the near reach. Falling water trails toward
      // negative z. A deeper tip feels the last wash a little longer.
      const rate=(ctx.sim.sea-sea)/dt
      sea=ctx.sim.sea
      if (!active && (sea<=lowest || Math.abs(rate)<=.012)) return
      const current=Math.sign(rate)*ramp((Math.abs(rate)-.012)/.378)
      const response=1-Math.exp(-dt/.055)
      for (let i=0; i<blades.length; ++i) {
        const b=blades[i], target=current*ramp((sea-b.tip)/.055)
        b.pull+=(target-b.pull)*response
        b.previous=b.endpoint
        b.current+=(b.pull-b.current)*(1-Math.exp(-dt/b.lag))
        if (!target && Math.max(Math.abs(b.pull),Math.abs(b.current))<.0001)
          b.pull=b.current=0
        // Only the displayed pose settles early. Keep the physical lag for
        // a reversing tide and interpolate the same two fixed-step poses.
        // The 19 mm lever limit bounds the difference to 0.057 mm.
        const settled=(target===0 || Math.abs(target)===1) &&
          Math.abs(b.pull-target)<.003 && Math.abs(b.current-target)<.003
        b.endpoint=settled ? target : b.current
      }
      active=true
    },
    render(_delta,alpha=1) {
      if (!active) return
      if (ctx.controls.reduced) reset()
      else paint(alpha)
    },
  }
}
