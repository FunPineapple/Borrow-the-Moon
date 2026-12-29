import type { Batch, Point } from './batch'

/** Pip's walking lead hangs by its wrist loop on the inner door case.
 * The oxblood face echoes his collar. The two sides of the worn loop
 * bow apart just below the peg, then turn into a single strap. */
export function hallToken(b:Batch) {
  const x=-.844,z=-1.357,oak=0x94603a,hide=0x962d2f,brass=0xe9b85f
  const point=(u:number,y:number,d:number):Point=>[x+u,y,z+d]
  const panel=(p:Point,q:Point,r:Point,s:Point,color:number,gain:number[])=>
    b.panel(p,q,r,s,color,gain,'home')

  // A soft socket shadow stays inside the narrow face of the casing.
  for(const s of [-1,1]){
    const edge=(r:number,y:number)=>point(s*r,y,.0015)
    panel(edge(0,1.556),edge(.023,1.556),edge(.023,1.494),edge(0,1.494),
      0x895138,[.17,.8,.84,.83])
    panel(edge(0,1.556),edge(.023,1.556),edge(.023,1.578),edge(0,1.578),
      0x895138,[.17,.8,.84,.83])
  }
  // The oak peg has a turned lip to stop the loop slipping off.
  const n=b.low?5:7
  for(let i=0;i<n;i++){
    const peg=(j:number,r:number,d:number)=>{
      const a=2*Math.PI*j/n+.31
      return point(r*Math.cos(a),1.55+r*Math.sin(a)+.11*d,d)
    }
    const light=(j:number)=>.65+.27*Math.sin(2*Math.PI*j/n-.35)
    const a=light(i),c=light(i+1)
    panel(peg(i,.019,-.004),peg(i+1,.019,-.004),peg(i+1,.021,.049),peg(i,.021,.049),
      oak,[.22,.22,c,a])
    panel(peg(i,.021,.049),peg(i+1,.021,.049),peg(i+1,.034,.062),peg(i,.034,.062),
      oak,[.34*a,.34*c,c,a])
    if(!b.low)panel(peg(i,.034,.062),peg(i+1,.034,.062),peg(i+1,.027,.074),peg(i,.027,.074),
      0xc1854c,[a,c,.89*c,.89*a])
    const r=b.low?.034:.027,d=b.low?.062:.074
    b.tri(peg(i,r,d),peg(i+1,r,d),point(0,1.559,d+.003),0xb27b4e,'home')
  }

  // Cross sections across the grain. The rubbed edge catches more
  // light than the face as the leather twists under the swivel.
  type Cut=[u:number,y:number,depth:number,half:number,rise:number,gain:number]
  function strap(cuts:Cut[]){
    const edge=([u,y,d,w,v]:Cut,s:number)=>point(u+s*w,y+s*v,d-.005*s)
    for(let i=1;i<cuts.length;i++){
      const a=cuts[i-1],c=cuts[i],m=a[5],k=c[5]
      panel(edge(a,-1),edge(c,-1),edge(c,1),edge(a,1),hide,[.48*m,.48*k,k,m])
      if(!b.low){
        const welt=(q:Cut)=>point(q[0]+q[3],q[1]+q[4],q[2]-.013)
        panel(edge(a,1),edge(c,1),welt(c),welt(a),0xc9754c,[m,k,.49*k,.49*m])
      }
    }
  }
  for(const s of [-1,1]){
    const cuts:Cut[]=[[0,1.583,.033,0,.009*s,.87]]
    if(!b.low)cuts.push([s*.019,1.575,.033,.006,.006*s,.75])
    cuts.push([s*.031,1.55,.034,.010,0,.57],[s*.052,1.474,.032+s*.006,.012,.003*s,.93])
    if(!b.low)cuts.push([s*.056,1.41,.037+s*.01,.012,0,1.03])
    cuts.push([s*.046,1.329,.042+s*.009,.011,-.002*s,.84],
      [s*.011,1.218,.036+s*.004,.012,-.002*s,.72],[0,1.193,.034+s*.004,.012,0,.56])
    strap(cuts)
  }
  strap([[0,1.21,.042,.014,0,.86],[.004,1.134,.027,.013,0,.95],
    [.009,1.034,.021,.009,0,.59],[.007,.939,.022,.013,0,.94],[.006,.923,.026,.014,0,.72]])
  const band=(u:number,y:number,d:number,r:number,h:number,tint:number)=>
    panel(point(u-r,y,d),point(u+r,y,d),point(u+r,y+h,d),point(u-r,y+h,d),
      tint,[.46,.89,1.15,.64])
  band(.001,1.187,.052,.016,.023,0x73262a)
  band(.005,1.194,.054,.004,.007,brass)
  band(.006,.915,.035,.018,.015,brass)
  // Spring clip and swivel. Leave a real opening through the hook.
  band(.006,.887,.029,.011,.031,0xb97b3d)
  for(const s of [-1,1]){
    const p=(w:number,y:number,d:number)=>point(.006+s*w,y,d)
    panel(p(0,.899,.032),p(.023,.876,.028),p(.013,.873,.031),p(0,.885,.035),
      brass,[.39,1.05,.67,.89])
    panel(p(.023,.876,.028),p(.021,.843,.024),p(.012,.846,.027),p(.013,.873,.031),
      brass,[1.05,.77,.47,.72])
    panel(p(.021,.843,.024),p(0,.829,.025),p(0,.84,.03),p(.012,.846,.027),
      brass,[.77,1.12,.53,.47])
  }
  if(!b.low)band(.026,.866,.035,.008,.009,0xffd987)
}
