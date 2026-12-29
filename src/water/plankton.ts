import { BufferAttribute, Vector4, type BufferGeometry } from 'three'
import type { Context } from '../api'
import { roadX, roadY, roadWidth } from '../layout'

/** The sea at night glows for a moment where a shallow tidal race overtops
 * the uneven causeway. Follow actual inundation, never the moon slider. */
export function aftertide(ctx: Context, meshData: BufferGeometry) {
  const {sim}=ctx
  const world=meshData.attributes.position
  const route=new Int16Array(world.count*4)
  let lx=0,lz=0,rx=0,rz=0
  let previousZ=Infinity, centre=0, across=0, y=0
  for(let i=0; i<world.count; i++){
    const z=world.getZ(i)
    if(z!==previousZ){
      previousZ=z
      centre=roadX(z)
      const width=roadWidth(z)
      across=4096/width
      // Column 1 of the projector onto each bank normal, scaled by
      // the half width. Convert route distances into local xz offsets.
      const lean=20*(roadX(z-.025)-roadX(z+.025))
      const spread=10*(roadWidth(z-.025)-roadWidth(z+.025))
      const l=lean-spread,r=lean+spread
      const left=4096*width/(1+l*l),right=4096*width/(1+r*r)
      lx=Math.round(left);lz=Math.round(left*l)
      rx=Math.round(right);rz=Math.round(right*r)
      y=Math.round(roadY(z)*2048)
    }
    const dx=world.getX(i)-centre
    route[4*i]=Math.round(Math.max(-32767,Math.min(32767,dx*across)))
    route[4*i+1]=y
    route[4*i+2]=dx<0?lx:rx
    route[4*i+3]=dx<0?lz:rz
  }
  meshData.setAttribute('route',new BufferAttribute(route,4))
  const previous=new Vector4()
  const load=new Vector4()
  const rate=new Vector4()
  const levels=new Vector4()
  function waterline(){
    return levels.set(sim.sample(-9,-55).surface,sim.sample(-9,-28).surface,sim.sea,sim.court)
  }
  let tracking=false
  function reset(){
    tracking=false
    previous.copy(waterline())
    load.set(0,0,0,0)
    rate.set(0,0,0,0)
  }
  function update(dt:number){
    if (!(dt>0) || !Number.isFinite(dt)) return
    if (!ctx.story || !ctx.keeper.home) {
      if (tracking) reset()
      return
    }
    const stage=waterline()
    if (!tracking) {
      previous.copy(stage)
      tracking=true
    }
    // Hold the recent excursion over a few seconds so the crest can spread
    // over the lip, followed by a broken trail while the eddies spin down.
    rate.subVectors(stage, previous).multiplyScalar(1/dt)
    // A returning sheet does most of the work. The weaker backwash can
    // disturb the same stones again even after a long high-water pause.
    rate.w=0
    rate.x=Math.max(rate.x,-.43*rate.x)
    rate.y=Math.max(rate.y,-.43*rate.y)
    rate.z=Math.max(rate.z,-.43*rate.z)
    rate.clampScalar(0, .83)
    load.multiplyScalar(Math.exp(-dt/2.65)).addScaledVector(rate,dt)
    // Once the last transient is invisible the water pays no sampling cost.
    load.w=Math.max(load.x,load.y,load.z)>.014?1:0
    previous.copy(stage)
  }
  reset()
  return {reset,update,load}
}
