type Edge = {x:number,z:number,sx:number,sz:number,bx:number,bz:number,loss:number}

/** Clockwise in x,z. Three nested contours follow the same rays so even
 * the edge of a deep flake turns down without folding over its neighbor. */
export function flagRim(corners:number[][],key:number,low:boolean) {
  let seed=Math.imul(key+13,0x65d200ce)^0x6fb69df5
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  const cx=corners.reduce((s,p)=>s+p[0],0)*.25
  const cz=corners.reduce((s,p)=>s+p[1],0)*.25
  const edges=corners.map(([x,z],i)=>{
    const [u,v]=corners[(i+1)%4],len=Math.hypot(u-x,v-z)
    const dx=(u-x)/len,dz=(v-z)/len
    return {x,z,dx,dz,len,reach:dz*(cx-x)-dx*(cz-z)}
  })
  const ring:Edge[]=[]
  const age=.46+.54*rnd(), gap=.0027+.0017*rnd(), bevel=.005+age*(.002+.004*rnd())
  const scar=Math.floor(8*rnd())
  // Tangent lengths vary independently on the two sides of a corner.
  // Old flags have fragments missing farther back from the original cut.
  for(let i=0;i<4;i++) {
    const e=edges[i],p=edges[(i+3)%4]
    const radius=.009+age*(.014+.036*rnd()**2)
    const a=Math.min(.194*p.len,radius*(.57+.77*rnd()))
    const d=Math.min(.194*e.len,radius*(.57+.77*rnd()))
    const depth=.0013*age*rnd()+Math.max(0,radius-.034)*.18
    const wear=.7+.54*rnd()
    const add=(x:number,z:number,reach:number,loss:number,rough:number)=>{
      const u=cx-x,v=cz-z
      const extent=Math.max(.065,reach)
      const bed=(gap+.00084*rough)/extent
      const inset=(bevel*wear*(1+.2*rough)+1.19*loss)/extent
      const side=bed+.31*inset,top=bed+inset
      ring.push({x:x+u*top,z:z+v*top,sx:x+u*side,sz:z+v*side,
        bx:x+u*bed,bz:z+v*bed,loss})
    }
    const t=.413+.174*rnd(),rough=rnd()-.5
    const round=!low||radius>.043
    const extent=round?1:.68
    add(e.x-p.dx*a*extent,e.z-p.dz*a*extent,p.reach,.57*depth,rough)
    if(round){
      const curve=1.23+.13*rough,u=curve*(1-t)**2*a,v=curve*t*t*d
      add(e.x-p.dx*u+e.dx*v,e.z-p.dz*u+e.dz*v,
        1 / ((1-t)/p.reach+t/e.reach),depth,-rough*(2*t-1))
    }
    add(e.x+e.dx*d*extent,e.z+e.dz*d*extent,e.reach,.62*depth,-rough)
    const at=e.len*(.37+.26*rnd()),chip=age*(.003+.006*rnd())
    const mid=(s:number,loss:number,w:number)=>add(e.x+e.dx*s,e.z+e.dz*s,e.reach,loss,w)
    if(scar===i){
      const span=Math.min(.107*e.len,.031+.021*rnd())
      if(!low)mid(at-.82*span,.0004,-.28)
      mid(at,chip,.74)
      if(!low)mid(at+span,chip*.17,.17)
    }else if(!low&&e.len>.35)mid(at,.16*chip,-.49)
  }
  return ring
}
