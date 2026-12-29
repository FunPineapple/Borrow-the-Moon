import type { Batch, Point } from './batch'

/** The hinge-side view looks past the dresser to the peg rail.
 * A second peg stands empty, clear of the linen's outer fold. */
export function hallTowel(b:Batch) {
  const l=-.37,r=.32,oak=0x7c5039,peg=-.127
  const rail=(x:number):Point[]=>[
    [x,1.33,-3.58],[x,1.33,-3.533],[x,1.417,-3.533],[x,1.43,-3.58],
  ]
  const left=rail(l),right=rail(r)
  b.panel(left[0],left[1],left[2],left[3],oak,[.32,.61,.83,.55],'home')
  b.panel(right[3],right[2],right[1],right[0],oak,[.29,.66,.48,.27],'home')
  for(let i=0;i<3;i++){
    const a=[.28,.61,.94][i],d=[.53,.87,.62][i]
    b.panel(left[i],right[i],right[i+1],left[i+1],i===2?0xb28458:oak,
      [a,.72*a,.8*d,d],'home')
  }
  for(const x of [peg,.145]){
    const n=b.low?4:6
    const turn=(i:number,z:number,radius:number):Point=>{
      const a=(i+.5)*Math.PI*2/n
      return [x+radius*Math.cos(a),1.372+.17*(z+3.533)+radius*Math.sin(a),z]
    }
    const end=(i:number)=>turn(i,-3.45,.022)
    for(let i=0;i<n;i++){
      const lo=(j:number)=>turn(j,-3.533,.016)
      const neck=(j:number)=>b.low?lo(j):turn(j,-3.471,.014)
      if(!b.low)b.panel(lo(i),lo(i+1),neck(i+1),neck(i),oak,[.31,.31,.69,.69],'home')
      b.panel(neck(i),neck(i+1),end(i+1),end(i),0xab754e,[.44,.44,.92,.92],'home')
      if(i>0&&i<n-1)b.tri(end(0),end(i),end(i+1),0xb4835d,'home')
    }
  }

  // Pinch the centre of a hand towel over the raised head. Let the
  // heavier corner hang lower, easing the folds toward the turned hem.
  type Row=[height:number,halfWidth:number,z:number,relief:number,sag:number]
  const rows:Row[]=[
    [b.low?1.385:1.391,.019,-3.508,.002,0],[b.low?1.401:1.407,.025,-3.452,.002,0],
    [1.36,.035,-3.432,.006,.02],[1.21,.085,-3.462,.026,.21],
    [.981,.132,-3.477,.031,.64],[.742,.161,-3.488,.029,.96],
    [.723,.163,-3.488,.029,.98],[.696,.165,-3.488,.029,1],
    [.701,.16,-3.503,.028,1],
  ]
  if(b.low){rows.pop();rows.splice(6,1)}
  const folds=b.low?[-1,.94,-.63,.93,.13,-1]:[-1,.65,.94,-.40,-.84,.51,.94,-.43,.47,-1]
  const point=(i:number,[height,w,z,depth,sag]:Row):Point=>{
    const u=2*i/(folds.length-1)-1
    const drop=.032*Math.sin(4*u)-.026*u-.025*u*u
    return [peg+w*u+.011*sag,height+sag*drop,z+depth*folds[i]]
  }
  for(let j=1;j<rows.length;j++){
    const a=rows[j-1],d=rows[j]
    const dye=a[0]===.742?(b.low?0x7998a5:0xa0b2b2):0x477b92
    for(let i=0;i<folds.length-1;i++){
      const light=(k:number,h:number)=>(.69+.22*folds[k])*(h>1.40?.74:h<.715?.77:1)
      b.panel(point(i,d),point(i+1,d),point(i+1,a),point(i,a),dye,
        [light(i,d[0]),light(i+1,d[0]),light(i+1,a[0]),light(i,a[0])],'home')
    }
  }
}
