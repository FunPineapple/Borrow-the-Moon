import { Color, Vector3, type BufferGeometry, type DataTexture, type MeshStandardMaterial } from 'three'
import { coatSurface } from '../coating'

type Facet = (a: Vector3, b: Vector3, c: Vector3, color: Color, shade?: number) => void
const { sin, cos, floor, min, max, sqrt } = Math
const tau = Math.PI * 2
const paint = (codes: number[]) => codes.map(c => new Color(c))
const wrack = paint([0x554115, 0x725521, 0x776021, 0x514818, 0x83702d, 0x5f481b])
const mussels = paint([0x262629, 0x21262c, 0x2d3035, 0x393641, 0x29333b])
const chalk = paint([0xb8ad90, 0x908479, 0xd3c5a2, 0xa39583])
const bladders = new Color(0x97702c)

/** Reuse the existing terrain gradient and the centimetre-resolution water
 * history. Dry shell chalk, moist skin and glossy weed have different films. */
export function coat(material:MeshStandardMaterial,grit:DataTexture,wet:DataTexture) {
  coatSurface(material,{kind:'pool',grit,wet})
}

/** Smooth the cut between adjacent strips of a wet blade or a star's
 * arm. Keep sharp changes at the lip of a barnacle and shell. Restricted to
 * the first two rocks before their attributes are packed for the GPU. */
export function softenCanopy(geometry:BufferGeometry, rgb:Float64Array, count:number) {
  const p=geometry.getAttribute('position'), n=geometry.getAttribute('normal')
  const shared=new Map<number,number>()
  const members=new Uint32Array(count)
  const sums=new Float32Array(7*count)
  for(let i=0;i<count;i++) {
    // Sixteen samples per millimetre. The local cluster fits in an 8 m tile.
    const key=(Math.round(p.getX(i)*16384)*131072+
       Math.round(p.getY(i)*16384))*131072+Math.round(p.getZ(i)*16384)
    let k=shared.get(key)
    if(k===undefined) { k=shared.size*7; shared.set(key,k) }
    members[i]=k
    sums[k]+=n.getX(i)
    sums[k+1]+=n.getY(i)
    sums[k+2]+=n.getZ(i)
    sums[k+3]+=rgb[3*i]
    sums[k+4]+=rgb[3*i+1]
    sums[k+5]+=rgb[3*i+2]
    sums[k+6]++
  }
  const face=new Vector3(), sum=new Vector3()
  for(let i=0;i<count;i++){
    const k=members[i]
    if(sums[k+6]<2)continue
    face.fromBufferAttribute(n,i)
    sum.fromArray(sums,k).normalize()
    face.lerp(sum,face.dot(sum)>.34?.97:.12).normalize()
    n.setXYZ(i,face.x,face.y,face.z)
    for(let j=0;j<3;j++) {
      const v=i*3+j
      const diffuse=rgb[v]*.14+.86*sums[k+3+j]/sums[k+6]
      rgb[v]=diffuse
    }
  }
}

/** Alternating ribbed periwinkle-grey cones and small, eroded barnacles.
 * Their skirt meets the sloping support a few millimetres below the lip. */
export function shell(at:Vector3,n:Vector3,r:number,tint:Color,level:number,facet:Facet) {
  const a=at.x*47+at.z*73
  const u=new Vector3(n.z,0,-n.x)
  if(u.lengthSq()<1e-8)u.set(1,0,0)
  else u.normalize()
  u.applyAxisAngle(n,a)
  const v=n.clone().cross(u)
  const closed=sin(a*3.81)>.21
  const sides=level===2?10:level===1?8:6
  const foot:Vector3[]=[], rim:Vector3[]=[], lip:Vector3[]=[]
  const centre=at.clone().addScaledVector(n,r*(closed?.69:.44)).addScaledVector(v,-.17*r)
  for(let j=0;j<sides;j++) {
    const theta=tau*j/sides
    const radius=r*(.93+.08*sin(theta*3+a))
    const offset=u.clone().multiplyScalar(radius*cos(theta)*(closed?.78:.95)).addScaledVector(v,radius*sin(theta))
    foot.push(at.clone().add(offset).addScaledVector(n,-.18*r))
    rim.push(at.clone().addScaledVector(offset,.91).addScaledVector(n,.13*r))
    lip.push(centre.clone().addScaledVector(offset,closed?.32:.45)
      .addScaledVector(n,r*((closed?-.11:.29)+.047*sin(theta*5+a))))
  }
  for(let i=0;i<sides;i++) {
    const j=(i+1)%sides, edge=level>1?rim:foot
    const flute=.88+.19*sin(i*2.83+a)
    if(level>1){
      facet(foot[i],foot[j],rim[i],tint,.31)
      facet(rim[i],foot[j],rim[j],tint,.56)
    }
    facet(edge[i],edge[j],lip[i],tint,.65*flute)
    facet(lip[i],edge[j],lip[j],tint,1.11*flute)
    facet(lip[i],lip[j],centre,tint,closed?1.14*flute:.085)
  }
}

/** One damp frond, held down by its base. The side creases continuously
 * around its midrib. The curve follows the actual rock triangle diagonal,
 * with a short interval at the rim for the blade to turn over the edge. */
export function frond(rings:Vector3[][], i:number, root:number, fan:number,
  width:number, length:number, phase:number, tint:Color, level:number,
  facet:Facet, sacs:boolean) {
  const j=(i+1)%rings[0].length
  const edge=rings[3][i], base=rings[2][i]
  const high=level===2, curved=level>0
  const steps=high?15:curved?10:6
  const drape=base.distanceTo(rings[1][i])
  const lip=edge.distanceTo(base)
  const turn=max(.16,min(.71,lip/(lip+length*drape)))
  const offset=high?.021:curved?.017:.013
  const run=base.clone().sub(edge).normalize()
  const chord=rings[3][j].clone().sub(edge).normalize()
  const rootN=chord.clone().cross(run).normalize()
  const lower=chord.clone().cross(rings[1][i].clone().sub(base)).normalize()
  let l=new Vector3(),m=new Vector3(),r=new Vector3()
  for(let k=0;k<=steps;k++) {
    const t=k/steps
    const u=max(.012,min(.988,root+fan*t+.044*sin(t*5+phase)*t))
    const top=t<turn
    const h=top?1-t/turn:1-((t-turn)/(1-turn))*length
    const index=top?2:1
    const a=rings[index][i],b=rings[index][j],c=rings[index+1][i],d=rings[index+1][j]
    const p=u+h<=1
      ? a.clone().multiplyScalar(1-u-h).addScaledVector(b,u).addScaledVector(c,h)
      : d.clone().multiplyScalar(u+h-1).addScaledVector(c,1-u).addScaledVector(b,1-h)
    const n=rootN.clone().lerp(lower,max(0,min(1,(t-turn)*2.7+.5))).normalize()
    const wave=sin(phase+t*8.7)
    const w=width*(.08+.92*sin(t*3.06)**.73)*(1+.17*sin(t*19+phase))
    const gap=k?offset*(.71+sin(t*2.7)*(.74+.47*wave)):-.002
    const center=p.addScaledVector(n,gap)
      .addScaledVector(chord,curved?t*(.018*wave+.058*fan):0)
    const side=chord.clone().multiplyScalar(w*(1-.19*wave)).addScaledVector(n,w*.81*wave)
    const left=center.clone().sub(side),right=center.clone().add(side)
    const mid=center.addScaledVector(n,.29*w)
    if(k) {
      const lit=.58+.39*t+.16*wave
      const b=curved?mid:right, a=curved?m:r
      facet(l,left,b,tint,lit)
      facet(l,b,a,tint,lit*.92)
      if(curved){
        facet(m,mid,right,tint,lit*1.19)
        facet(m,right,r,tint,lit*1.05)
      }
    }
    if(sacs && k===floor(steps*.61)) {
      const along=n.clone().cross(chord).normalize()
      for(const sign of [-1,1]) {
        const o=mid.clone().addScaledVector(chord,sign*w*.69)
        const cap=o.clone().addScaledVector(along,w*1.1)
        const foot=o.clone().addScaledVector(along,-w*1.25)
        const lo=[],hi=[]
        for(let q=0;q<6;q++){
          const delta=chord.clone().multiplyScalar(w*.52*cos(q*tau/6))
            .addScaledVector(n,w*.51*sin(q*tau/6))
          lo.push(o.clone().add(delta).addScaledVector(along,-w*.48))
          hi.push(o.clone().addScaledVector(delta,.91).addScaledVector(along,w*.46))
        }
        for(let q=0;q<6;q++){
          const j=(q+1)%6
          facet(cap,hi[q],hi[j],bladders,1.12)
          facet(lo[q],lo[j],hi[q],bladders,.88)
          facet(hi[q],lo[j],hi[j],bladders,.95)
          facet(foot,lo[j],lo[q],bladders,.66)
        }
      }
    }
    l=left;m=mid;r=right
  }
}

/** Sessile life shares the stone batch and its exact triangle diagonal.
 * The seed belongs to a rock, so omitting a distant patch on mobile
 * cannot move the holdfasts on a different outcrop. */
export function makeLife(low: boolean, facet: Facet, floorAt?:(x:number,z:number)=>number) {
  let remaining = low ? 4500 : 13000
  return function attach(rings: Vector3[][], radius: number, seed: number) {
    if (remaining < 100 || radius < .12) return
    let state = Math.imul(seed * 65537, 0x27d4eb2d) >>> 0
    const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296)
    const pick = (colors: Color[]) => colors[floor(random() * colors.length)]
    const n = rings[0].length
    const centre = new Vector3()
    for (const p of rings[1]) centre.add(p)
    centre.divideScalar(n)
    // Bias the exposed shoulder toward the nearest stretch of the dolly.
    const rail = centre.z > -14 ? 1 : centre.z > -36 ? 6 : 10
    const eye = new Vector3(rail - centre.x, 4.2, 10).normalize()
    const faces = []
    for (let i=0; i<n; i++) {
      const a=rings[1][i], b=rings[1][(i+1)%n], c=rings[2][i]
      const normal=c.clone().sub(a).cross(b.clone().sub(a))
      if (normal.lengthSq()<1e-10) continue
      const score=normal.normalize().dot(eye)
      if (score>.06) faces.push({i, score:score*(.74+random()*.54)})
    }
    if (!faces.length) return
    faces.sort((a,b)=>b.score-a.score)
    const scale = min(1, radius/.315)
    const front=centre.z>3
    function site(i:number, s:number, h:number) {
      const j=(i+1)%n, k=floor(h), t=h-k
      const a=rings[k][i], b=rings[k][j], c=rings[k+1][i], d=rings[k+1][j]
      const lower=s+t<=1
      const u=lower ? b.clone().sub(a) : d.clone().sub(c)
      const v=lower ? c.clone().sub(a) : d.clone().sub(b)
      const pos=lower
        ? a.clone().addScaledVector(u,s).addScaledVector(v,t)
        : d.clone().addScaledVector(u,s-1).addScaledVector(v,t-1)
      const normal=v.cross(u).normalize()
      return {pos, normal, side:u.normalize()}
    }

    // A wrack rosette grows from a single split in the upper shoulder.
    // Each blade follows the two lower courses, bunching into ridges.
    const swap=faces.length>1 && random()<.34
    const lip=faces[swap?1:0].i
    const spread=.28+random()*.27
    const root=.24+.52*random(), height=2.04+.78*random()
    const bend=(random()-.5)*.55, dry=.71+.29*random()
    const twin=faces.length>2 && random()<.34
    const blades=low ? 5 : 6+floor(random()*2)
    const steps=low ? 6 : 8
    for (let i=0; i<blades; ++i) {
      const bubbles= i===1 || (!low && i===4)
      const cost=front ? (low?40:60)+(bubbles?48:0) : steps*(low?2:4)+(bubbles?16:0)
      if (remaining<cost) break
      remaining-=cost
      const tint=pick(wrack), phase=tau*random()
      const fan=(2*i/(blades-1)-1)*spread
      const length=min(height-.49,(.91+random()*.97)*dry)
      const width=(.009+.009*random())*scale
      const patch=twin && i>blades/2 ? faces[2].i : lip
      if(front) {
        frond(rings,patch,root,fan+bend,width*.79,.29+.62*dry+.084*sin(phase),phase,tint,low?1:2,facet,bubbles)
        continue
      }
      let left=new Vector3(), mid=new Vector3(), right=new Vector3()
      for (let k=0; k<=steps; k++) {
        const t=k/steps, wave=sin(phase+9*t)
        const s=max(.04,min(.96,root+fan*(.09+.91*t)+t*(bend+.088*wave)))
        const {pos,normal,side}=site(patch,s,height-length*t)
        const w=width*(.19+.81*sin(t*3.03))*(1+.31*sin(phase+17*t))
        const fold=w*.54*wave
        const off=k ? scale*(.009+.016*sin(t*2.9)+.006*wave) : -.004
        const l=pos.clone().addScaledVector(normal,off+fold).addScaledVector(side,w)
        const r=pos.clone().addScaledVector(normal,off-fold).addScaledVector(side,-w)
        const m=pos.addScaledVector(normal,off+.32*w)
        // The pier rosette spills onto a rising shelf. Shorten only a tip
        // that would run into the sand, along its own last span so it
        // stays on the clear side of the stone and keeps its crease.
        if(seed===22 && floorAt && k===steps){
          const gap=(p:Vector3)=>p.y-floorAt(p.x,p.z)
          for(let j=0;j<5 && min(gap(l),gap(m),gap(r))<.006;j++){
            l.lerp(left,.25)
            m.lerp(mid,.25)
            r.lerp(right,.25)
          }
        }
        if (k) {
          const lit=.63+.39*t+.19*wave
          const seam=low?r:m, last=low?right:mid
          facet(left,l,seam,tint,lit)
          facet(seam,last,left,tint,lit*.93)
          if (!low) {
            facet(mid,m,r,tint,lit*1.17)
            facet(r,right,mid,tint,lit*.84)
          }
        }
        if (bubbles && k===floor(steps*.56)) {
          const along=normal.clone().cross(side)
          for (const dir of [-1,1]) {
            const o=m.clone().addScaledVector(side,dir*w*.76)
            const top=o.clone().addScaledVector(along,.014*scale)
            const foot=o.clone().addScaledVector(along,-.014*scale)
            const equator=[side,normal,side,normal].map((u,q)=>o.clone().addScaledVector(u,(q<2?1:-1)*.0085*scale))
            for (let q=0; q<4; q++) {
              const a=equator[q], b=equator[(q+1)%4]
              facet(top,a,b,bladders,1.04)
              facet(foot,b,a,bladders,.72)
            }
          }
        }
        left=l; mid=m; right=r
      }
    }

    // A closely packed bed below the pale, higher limpets. A mussel's
    // tapered hinge is buried and its blue-black crown catches the sky.
    const flank=faces[swap?0:1]?.i ?? lip
    const count=low ? 6 : 11
    const start=tau*random(), bed=.41+.20*random()
    for (let i=0; i<count+3; i++) {
      const limpet=i>=count
      const sides=limpet?8:(low?5:7)
      const cost=limpet ? (front?(low?24:50):sides) : 3*sides
      if (remaining<cost) return
      remaining-=cost
      const angle=start+2.39996*i
      const dist=.36*sqrt((i+.5)/count)
      const s=limpet ? .12+random()*.76 : bed+dist*sin(angle)
      const h=limpet ? 1.91+.83*random() : 1.51+.82*dist*cos(angle)
      const {pos,normal,side}=site(limpet&&i%2?lip:flank,s,h)
      const turn=(random()-.5)*2.3
      const u=side.applyAxisAngle(normal,turn)
      const v=normal.clone().cross(u)
      const tint=pick(limpet?chalk:mussels)
      const r=scale*(limpet ? .009+.011*random() : .02+.016*random())
      const top=pos.clone().addScaledVector(normal,r*(limpet ? .68 : .52)).addScaledVector(v,r*.18)
      const feet=[], rims=[]
      for (let q=0; q<sides; q++) {
        const tilt=tau*q/sides
        const w=limpet ? .91+.066*cos(tilt*4) : .47+.15*sin(tilt)
        const delta=u.clone().multiplyScalar(w*cos(tilt)*r).addScaledVector(v,sin(tilt)*r)
        feet.push(pos.clone().add(delta).addScaledVector(normal,-r*.12))
        if (!limpet) rims.push(pos.clone().addScaledVector(delta,.88)
          .addScaledVector(normal,(.32+.077*sin(tilt))*r).addScaledVector(v,.07*r))
      }
      if(front&&limpet) {shell(pos,normal,r,tint,low?1:2,facet);continue}
      for (let q=0; q<sides; q++) {
        const j=(q+1)%sides
        if (limpet) facet(feet[q],feet[j],top,tint,q%2 ? .65 : 1)
        else {
          facet(feet[q],feet[j],rims[q],tint,.39)
          facet(rims[q],feet[j],rims[j],tint,.77+.19*cos(q*2))
          facet(rims[q],rims[j],top,tint,q===1?1.88:.74+.46*random())
        }
      }
    }
  }
}
