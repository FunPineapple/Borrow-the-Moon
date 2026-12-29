import { Vector3 } from 'three'
import type { Batch, Point } from '../batch'

/**
 * Sweep a three-strand lay around a transported frame. The grooves turn with
 * the fibres and follow the arc length, even on the reverse bend of an eye.
 * For twine below a pixel wide, one plain round section is enough.
 */
export function lay(b:Batch, line:Point[], radius:number, color:number, sides:number,
  twist=0, curve=0, caps=true, support?:(p:Point)=>Point) {
  const t=new Vector3(),u=new Vector3(),v=new Vector3()
  const next:Point[]=[], values:number[]=[]
  const cable=radius>=.016&&sides>=6&&curve>.45
  const phase=2.71*line[0][0]+1.57*line[0][2]
  let angle=.19,length=0, previous=-1
  const count=line.length
  for(let k=0;k<count;k++){
    const p=line[k],start=line[Math.max(0,k-1)],end=line[Math.min(k+1,count-1)]
    t.set(end[0]-start[0],end[1]-start[1],end[2]-start[2]).normalize()
    if(k===0){
      if(Math.abs(t.y)>.8)u.set(1,0,0)
      else u.set(0,1,0)
    }else{
      const d=Math.hypot(p[0]-start[0],p[1]-start[1],p[2]-start[2])
      length+=d
      if(cable){
        // The three bundles have a common pitch near six diameters.
        // Compress the lay slightly as it takes a bend around a horn.
        angle+=Math.min(.62,d*(.467+.031*Math.sin(5.1*length+phase))/radius)
      }else if(twist)angle+=Math.min(.64,d*.49/radius)
    }
    u.addScaledVector(t,-u.dot(t)).normalize()
    v.crossVectors(t,u)
    const age=twist*(.11*Math.sin(length*6.17)+.04*Math.sin(length*43))
    const seat=support?.(p)
    const nip=seat?Math.hypot(...seat):0
    const worn=cable?1+.021*Math.sin(length*31+phase)+.016*Math.cos(length*56):1
    for(let j=0;j<sides;j++){
      const a=Math.PI*2*j/sides
      const groove=sides>=6 ? Math.max(0,Math.cos(3*a)) : 0
      const r=radius*worn*(1-curve*(cable?.108:.184)*groove+curve*.018*Math.sin(a+length*54))
      const c=Math.cos(a+angle), s=Math.sin(a+angle)
      const dx=c*u.x+s*v.x,dy=c*u.y+s*v.y,dz=c*u.z+s*v.z
      const rough=twist*.098*Math.sin(17*k+31*j)
      values[j]=(.85+.21*dy+age+rough)*(1-twist*.63*groove)
      next[j]=[p[0]+r*dx,p[1]+r*dy,p[2]+r*dz]
      if(cable){
        const pressure=seat?dx*seat[0]+dy*seat[1]+dz*seat[2]:0
        // A worn strand pales on top. Contact closes the section, rolls
        // each shoulder out a little and shades the compressed fibres.
        const lift=.99+.16*dy+.68*age+.51*rough+.042*Math.sin(2*a+phase)
        values[j]=lift*(1-.28*groove)*(1-.45*Math.max(0,-pressure))
        if(seat&&nip>.001){
          const q=next[j],flat=.197*r*pressure/nip
          q[0]+=.062*nip*dx*r-flat*seat[0]
          q[1]+=.062*nip*dy*r-flat*seat[1]
          q[2]+=.062*nip*dz*r-flat*seat[2]
        }
      }
    }
    previous=b.ring(next,previous,color,values,length,radius,cable?angle/(2*Math.PI):undefined)
    if(caps && (k===0 || k===count-1))for(let j=0;j<sides;j++){
      const h=(j+1)%sides
      if(k===0)b.tri(p,next[h],next[j],color,'joinery')
      if(k===count-1)b.tri(p,next[j],next[h],color,'joinery')
    }
  }
}
