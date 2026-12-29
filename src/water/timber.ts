import { Mesh, Vector3, type Object3D } from 'three'

// Reserved positive occupancy after the stone crossing counts have been summed.
export const TIMBER=0x4000

/** Startup only. Each shaft is convex in horizontal section. Take the
 * envelope per shaft, never across the water between neighbouring piles. */
export function addTimber(scene:Object3D, mask:Int16Array,
  patch:{x:number,z:number,ppm:number,left:number,right:number},
  stride:number, layer:number, levels:readonly number[]) {
  const {x,z,ppm,left,right}=patch, rows=layer/stride, flood=Math.max(...levels)
  const lo=new Float64Array(rows*levels.length), hi=new Float64Array(lo.length)
  const a=new Vector3(), b=new Vector3(), c=new Vector3()
  scene.traverseVisible(mesh=>{
    if(!(mesh instanceof Mesh))return
    const bell=mesh.name==='Belfry • salt oak and iron'
    if(!bell && !(mesh.name==='Headland · joinery' && mesh.parent?.name==='Tern Head'))return
    const g=mesh.geometry
    if(!g.index)return
    const ix=g.index.array, p=g.attributes.position.array
    mesh.updateWorldMatrix(true,false)
    function shaft(start:number,end:number){
      lo.fill(Infinity);hi.fill(-Infinity)
      for(let k=start;k<end;k+=3){
        a.fromArray(p,3*ix[k]).applyMatrix4(mesh.matrixWorld)
        b.fromArray(p,3*ix[k+1]).applyMatrix4(mesh.matrixWorld)
        c.fromArray(p,3*ix[k+2]).applyMatrix4(mesh.matrixWorld)
        for(let h=0;h<levels.length;h++){
          const y=levels[h], ab=(a.y<=y)!==(b.y<=y), bc=(b.y<=y)!==(c.y<=y)
          if(!ab&&!bc)continue
          const u=ab?b:c, v=bc?b:a
          const t=(y-a.y)/(u.y-a.y), s=(y-c.y)/(v.y-c.y)
          const j0=(a.z+t*(u.z-a.z)-z)*ppm-.5, j1=(c.z+s*(v.z-c.z)-z)*ppm-.5
          const i0=(a.x+t*(u.x-a.x)-x)*ppm+left-.5, i1=(c.x+s*(v.x-c.x)-x)*ppm+left-.5
          const last=Math.min(rows,Math.ceil(Math.max(j0,j1)))
          for(let j=Math.max(0,Math.ceil(Math.min(j0,j1)));j<last;j++){
            const q=h*rows+j, i=i0+(i1-i0)*(j-j0)/(j1-j0)
            lo[q]=Math.min(lo[q],i);hi[q]=Math.max(hi[q],i)
          }
        }
      }
      for(let q=0;q<lo.length;q++){
        const end=Math.min(right,Math.ceil(hi[q]))
        for(let i=Math.max(left,Math.ceil(lo[q]));i<end;i++){
          const cell=q*stride+i
          if(mask[cell]===0)mask[cell]=TIMBER
        }
      }
    }
    if(bell){
      // story/bell.ts casts the driven post first among vertical oak pieces.
      // The next piece is the horizontal sill. Exclude its overhang and stays.
      const alloy=g.attributes.alloy.array, oak=Math.fround(-1.2)
      let k=0
      while(k<ix.length && alloy[ix[k]]!==oak)k+=3
      const start=k
      while(k<ix.length && alloy[ix[k]]===oak)k+=3
      if(start<k)shaft(start,k)
      return
    }
    // jetty.bent starts each shaft at -3.4 with a ring of 8/9/11 panels.
    // Every panel is two triangles. Read the strips through flood directly
    // to retain each tier's rake, z jitter, taper and worn section.
    const foot=Math.fround(-3.4)
    for(let k=0,count=0;k+5<ix.length && count<16;k+=3){
      if(p[3*ix[k]+1]!==foot || p[3*ix[k+1]+1]!==foot)continue
      const z0=p[3*ix[k]+2]
      if(z0< -63 || z0> -61.7)continue
      let end=k
      while(end+5<ix.length && p[3*ix[end]+1]===foot && p[3*ix[end+1]+1]===foot)end+=6
      const ring=end-k
      if(ring!==48 && ring!==54 && ring!==66)continue
      while(end<k+3*ring && end+ring<=ix.length && p[3*ix[end]+1]<=flood)end+=ring
      shaft(k,end)
      count++
      k=end-3
    }
  })
}
