import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DataTexture, DoubleSide, Group, Mesh, MeshStandardMaterial, Ray, Raycaster, Scene, Vector3 } from 'three'
import type { Context } from '../api'
import { roadWidth, roadX, roadY } from '../layout'
import { createSim } from '../sim'
import { addLandfall } from '../terrain/landfall'
import { addRockpools } from '../terrain/rockpool'
import { wetMap } from '../terrain/wetMap'
import { createPavers } from './pavers'

// Keep only triangles with a chance of meeting the vertical probes.
function surface(mesh:Mesh) {
  const g=mesh.geometry, p=g.getAttribute('position'), ix=g.index!.array
  const cull=Array.isArray(mesh.material)||mesh.material.side!==DoubleSide
  const faces:[Vector3,Vector3,Vector3][]=[]
  const vertex=(i:number)=>new Vector3().fromBufferAttribute(p,i)
  for(let i=0;i<ix.length;i+=3) {
    const a=ix[i],b=ix[i+1],c=ix[i+2]
    if(Math.max(p.getZ(a),p.getZ(b),p.getZ(c))<7.3||Math.min(p.getZ(a),p.getZ(b),p.getZ(c))>11)continue
    if(Math.max(p.getX(a),p.getX(b),p.getX(c))< -2.5||Math.min(p.getX(a),p.getX(b),p.getX(c))>1.2)continue
    faces.push([vertex(a),vertex(b),vertex(c)])
  }
  const ray=new Ray(new Vector3(),new Vector3(0,-1,0)), hit=new Vector3()
  return (x:number,z:number)=>{
    ray.origin.set(x,4,z)
    let y=-Infinity
    for(const f of faces)if(ray.intersectTriangle(f[0],f[1],f[2],cull,hit))y=Math.max(y,hit.y)
    return y
  }
}

for(const quality of ['high','low'] as const) {
  test(`The curb and paving run into the rising mainland on ${quality}`,()=>{
    const scene=new Scene(), landing=new Group(), group=new Group(), sim=createSim()
    const material=new MeshStandardMaterial(), grit=new DataTexture()
    const context:Partial<Context>={scene,quality,sim}
    const street=createPavers(context as Context,material)
    const shore=addLandfall(landing,quality==='low',grit,sim)
    try {
      const road=scene.getObjectByName('Harbor setts'), dock=landing.getObjectByName('Headland · stone')
      const bank=landing.getObjectByName('Headland · schist')
      assert(road instanceof Mesh&&dock instanceof Mesh&&bank instanceof Mesh)
      const stone=surface(road), support=surface(dock), earth=surface(bank)
      let gap=0
      for(let i=0;i<=180;i++) {
        const z=7.36+i*.02, edge=roadX(z)+roadWidth(z)*.5, grade=roadY(z)
        const center=edge-.12, top=stone(center,z), bed=support(center,z)
        assert(Math.max(top,bed)>grade-.05,'Open bedding at z='+z)
        for(const x of [center,edge-.035,edge+.09])
          assert(support(x,z)<grade,'A second mainland cap protrudes at z='+z)
        // A narrow mortar joint is allowed. The row continues beyond z=9.8.
        gap=top>grade+.015?0:gap+.02
        assert(gap<.11,'Dressed stones missing at z='+z)
      }
      // The flags continue across the old straight cutoff before the track
      // overtakes them. A whole course should not vanish into the bank.
      let first=0,second=0
      for(let i=0;i<=50;i++)for(let j=-3;j<=3;j++) {
        const z=9.8+.02*i,x=roadX(z)+j*.41
        const flag=stone(x,z),ground=earth(x,z)
        assert(Math.max(flag,ground)>roadY(z)-.04,'Open track at '+x+','+z)
        if(i===50)assert(ground>roadY(z)+.025,'The bank should rise to meet the flags')
        if(flag<=ground+.002)continue
        if(i>=4&&i<=11)first++
        if(i>=20&&i<=34)second++
      }
      assert(first>=24&&second>=42,'The paved approach stops short of the track')
      // As the tide falls the east wall should meet rock, with room for
      // narrow fissures between crowns. Probe the actual instanced stone.
      addRockpools({quality,sim},group,grit)
      const reefs=group.children.filter(m=>m.name==='Salt shelves')
      const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
      let seam=0
      for(let i=0;i<=38;i++) {
        const z=3.35+.05*i,x=roadX(z)+roadWidth(z)*.5+.14
        ray.ray.origin.set(x,3,z)
        const [hit]=ray.intersectObjects(reefs,false)
        seam=hit&&hit.point.y>0?0:seam+1
        assert(seam<5,'Open channel against the wall near z='+z)
      }
    } finally {
      const materials=new Set(group.children.flatMap(m=>m instanceof Mesh?[m.material].flat():[]))
      for(const m of group.children) if(m instanceof Mesh) m.geometry.dispose()
      for(const m of materials)m.dispose()
      shore.dispose()
      street.dispose!()
      wetMap(sim).dispose()
      grit.dispose()
      material.dispose()
    }
  })
}
