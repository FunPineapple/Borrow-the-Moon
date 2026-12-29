import {
  DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, Vector3,
} from 'three'

/** The ledge at the foot of the landing has a broad weathered cap and a
 * narrower dark undercut. Each column follows one fissure continuously.
 * The four course boundaries remain true attachment sites for the wrack. */
export function apronLedge(low:boolean) {
  const profile=low?20:32
  const layers=Array.from({length:4},()=>[] as Vector3[])
  // Windward joint centres, depth and span, in radians.
  const clefts=[[.39,.14,.16],[1.57,.29,.21],[2.42,.16,.14],
    [2.97,.23,.16],[4.12,.2,.24],[5.28,.19,.17],[5.86,.15,.12]]
  for(let j=0;j<profile;j++) {
    const a=(j+.139*Math.sin(j*4.13))*Math.PI*2/profile
    const x=Math.cos(a), z=Math.sin(a)
    const side=Math.cos(4*a+.69)
    const split=clefts.reduce((d,[at,depth,width])=>
      Math.max(d,depth*Math.max(0,1-Math.abs(a-at)/width)),0)
    const vein=.071*Math.sin(a*7.2+.26)+.037*Math.cos(a*9.18)
    const r=.942-.086*side+.051*Math.sin(a*3-.46)+vein-split
    const cut=.091*x-.03*z
    const tilt=.008*side-.011*z+.035*vein-.061*split
    const row=layers
    row[0].push(new Vector3(x*(1.19*r)-.076, -.53, z*(1.28*r)+cut))
    row[1].push(new Vector3(x*(r+.079*side), .536+1.7*tilt+.048*x, z*(r+.09)+cut))
    row[2].push(new Vector3(.061+x*(.86*r-.064*side), .837+tilt-.048*split, z*(.92*r)+cut))
    // Fit the cap to an inclined bedding plane. The tiny roll at its outer
    // edge reaches the exposed vertical faces along each fissure.
    const u=.146+x*(.586*r+.019*z), v=z*(.631*r)+.26*cut
    const cap=.92+.009*(u-.17)-.014*v-.014*Math.hypot(u-.17,v)
    row[3].push(new Vector3(u,cap,v))
  }
  const [foot,breast,shoulder,rim]=layers
  // Intermediate courses preserve the original silhouette from sea level
  // and step inward near the bed. The lip is lifted by no more than 16 mm.
  function ledge(from:Vector3[],to:Vector3[],t:number,lift:number,spread:number) {
    return from.map((p,k)=>{
      const d=.026*Math.sin(k*4.5)
      const v=p.clone().lerp(to[k],t+d)
      v.y+=lift
      v.x*=spread+d*.29
      v.z*=spread-d*.29
      return v
    })
  }
  const plateau=rim.map(p=>p.clone().lerp(new Vector3(.17,.92,0),.32))
  const skin=[foot,ledge(foot,breast,.58,.034,1.1),ledge(foot,breast,.76,0,.9),
    ledge(foot,breast,.83,.014,1.01),breast,shoulder,ledge(shoulder,rim,.48,.0056,1.01),rim,plateau]
  return {layers,skin}
}

/** Soft millimetre-scale contact under the sea star and its neighbours.
 * Stamp the actual tessellated cap coverage into a small single-channel map.
 * No moving sun, moon or character is baked into the rock. */
export function apronContact(pos:ArrayLike<number>,low:boolean) {
  const n=low?128:256
  const data=new Uint8Array(n*n)
  const scale=n/3
  const blur=low?1.18:1.89
  function stamp(x:number,z:number) {
    if(x<1.08||x>3.92||z<2.58||z>5.42)return
    const u=(x-1)*scale-.5,v=(z-2.5)*scale-.5
    for(let i=Math.ceil(u-blur);i<=Math.floor(u+blur);i++) {
      for(let j=Math.ceil(v-blur);j<=Math.floor(v+blur);j++) {
        const a=j*n+i
        const r=1-((i-u)*(i-u)+(j-v)*(j-v))/(blur*blur)
        if(r>0)data[a]=Math.max(data[a],Math.round(255*r*r))
      }
    }
  }
  for(let i=0;i<pos.length;i+=9) {
    const x=pos[i],y=pos[i+1],z=pos[i+2]
    if(y<=1.22||x<1.18||x>3.7||z<2.85||z>5.27)continue
    stamp(x,z)
    stamp((x+pos[i+3]+pos[i+6])/3,(z+pos[i+5]+pos[i+8])/3)
  }
  const map=new DataTexture(data,n,n,RedFormat)
  map.name='Sea star and limpet footprints'
  map.minFilter=LinearMipmapLinearFilter
  map.magFilter=LinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}
