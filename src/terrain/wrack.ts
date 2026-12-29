import { Color, Vector3, type Matrix4, type BufferGeometry } from 'three'
import type { tidemarkGround } from './tidemark/ground'

type Form = {shape:Vector3[][], instances:{matrix:Matrix4}[]}
type Facet = (a:Vector3,b:Vector3,c:Vector3,col:Color,shade?:number)=>void
type Ground = Pick<ReturnType<typeof tidemarkGround>,'height'|'stain'>
const {sin,cos,min,max,sqrt}=Math

// The actual upper bevel of the slate outcrops also supports the blades.
export function ledges(shape:Vector3[][]) {
  const top=shape[3],lip=top.map((p,i)=>{
    const q=shape[2][i].clone().lerp(p,.61)
    q.y+=.013
    q.x*=1.022
    q.z*=1.023
    return q
  })
  return [shape[0],shape[1],shape[2],lip,top]
}

// Ground coordinates, direction of the combed tips around the stone and
// relative canopy size. Leave the keel beds and reflective runnels clear.
const pockets=[
  [-6.42,-3.41,-1.35,1],[-7.36,-5.7,.76,.62],[2.67,-1.30,.46,.65],
  [-2.84,-8.86,1.35,.88],[-2.72,-11.43,.74,.56],
  [7.94,-9.16,-.44,.94],[10.64,-9.63,-.89,.61],
  [.41,-13.87,.45,.64],[2.51,-14.3,-1.2,.81],
  [4.23,-17.1,-1.37,.66],[-2.49,-20.11,.95,.94],[1.97,-20.49,.75,1],
  [11.76,-21.15,-1.48,.55],[3.45,-23.34,.95,.8],
  [3.68,-29.54,.68,.91],[3.26,-30.12,-.22,.67],[5.33,-30.45,-.88,1],
  [1.79,-31.84,.81,1],[4.02,-31.75,-.28,.82],[-2.08,-34.03,.79,.9],
  [1.89,-34.7,.68,.77],[3.08,-36.83,-1.07,.94],
  [1.81,-40.7,.68,.78],[7.97,-42.75,-.21,.56],[11.13,-45.97,-.26,.74],
  [-4.82,-33.22,.97,.83],[-6.28,-29.35,1.27,.86],[-6.97,-23.76,.92,.68],
]
const pigments=(values:number[])=>values.map(v=>new Color(v))
const kelp=pigments([0x807229,0x695a1d,0x9a702a,0x806126,0x594212,0xa67c30])
const algae=pigments([0x53431b,0x6b5a16,0x484216,0x726727,0x655325,0x827527])
const pearl=pigments([0x403835,0x343952,0x3b464c,0x283041,0x464242])
const calcite=pigments([0xd4c8a2,0x93877b,0xcbab8c,0x9b988e])

export function wrack(low:boolean,ground:Ground,
  clear:(x:number,z:number,r:number)=>boolean,emit:Facet,forms:Form[]) {
  // Use the local point identity as the joint index. These positions are
  // created in the batch builder and discarded after their normals bake.
  type Point=Vector3 & {joint?:number}
  const faces:number[]=[]
  let length=0
  function facet(a:Point,b:Point,c:Point,col:Color,shade?:number) {
    faces.push(a.joint??=length++,b.joint??=length++,c.joint??=length++)
    emit(a,b,c,col,shade)
  }
  const floor=(p:Vector3)=>ground.height(p.x,p.z)
  const slabs=forms.map(form=>({shape:ledges(form.shape),instances:form.instances}))
  for(let patch=0;patch<pockets.length;patch++){
    const [x,z,direction,size]=pockets[patch]
    let seed=Math.imul(1009+patch,0x45d9f3b)
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
    const pick=(palette:Color[])=>palette[Math.floor(random()*palette.length)]
    let score=.21**2, rings:Vector3[][]|undefined
    for(const slab of slabs)for(const {matrix} of slab.instances) {
      const a=matrix.elements
      const d=(a[12]-x)**2+(a[14]-z)**2
      if(d>=score||a[13]+a[5]*.84<-.885||a[5]<.09)continue
      rings=slab.shape.map(row=>row.map(p=>p.clone().applyMatrix4(matrix)))
      score=d
    }
    if(!rings)continue
    const rows=rings, n=rows[1].length
    const nearPier=z< -39
    const pierFan=nearPier && x>10
    // Grow near an exposed corner with a ledge wide enough to carry the
    // root. The next piece of the fan turns onto the adjoining face.
    const face=new Vector3(sin(direction),0,cos(direction))
    let front=0, best=-Infinity
    for(let i=0;i<n;i++) {
      const edge=rows[1][(i+1)%n].clone().sub(rows[1][i])
      const normal=rows[2][i].clone().sub(rows[1][i]).cross(edge).normalize()
      const merit=normal.dot(face)+min(.4,edge.length())*.83
      if(merit>best) {best=merit;front=i}
    }
    // Match the mesh diagonal. Each returning wave covers the actual
    // elevation of these holdfasts in the common rockpool material.
    function site(u:number,v:number) {
      const a=Math.floor(u), i=(front+a+n)%n, j=(i+1)%n
      const k=Math.floor(v), s=u-a,h=v-k
      const p=rows[k][i], q=rows[k][j], r=rows[k+1][i], t=rows[k+1][j]
      const upper=s+h>1
      const side=upper?t.clone().sub(r):q.clone().sub(p)
      const up=upper?t.clone().sub(q):r.clone().sub(p)
      const at=upper?t.clone().addScaledVector(side,s-1).addScaledVector(up,h-1):
        p.clone().addScaledVector(side,s).addScaledVector(up,h)
      return {at,side:side.normalize(),normal:up.cross(side).normalize()}
    }
    const count=Math.round(size*(low?5:7.5))
    const turn=random()-.5, root=.28+random()*.45
    const scale=.7+.3*size
    const palette=cos(.56*z+.77*x)>.02?kelp:algae
    const droop=.56+.15*turn
    // On the tall shoulder the two triangles meet along a diagonal fold.
    // Keep the hanging span outside both planes, including between samples.
    const planes=pierFan?[site(.25,1.25),site(.75,1.75)]:[]
    for(let leaf=0;leaf<count;leaf++) {
      const spread=(leaf%2?1:-1)*(leaf/(count-1))
      const curl=sin(3.43*leaf+patch)
      const start=pierFan?.603+.151*spread+.04*curl:root+.23*spread+.094*curl
      const drift=pierFan?.142*spread-.235:.73*spread+.39*turn
      const tint=pick(palette), phase=random()*6.283
      const height=pierFan?2.47+.12*cos(phase):3.87-.34*(1+cos(phase))
      const out=pierFan?.69-.31*spread+.15*turn:direction-spread*.74+.51*turn
      const tip=(.157+.29*random())*scale
      const reach=leaf%3===2?.56+.28*random():.90+.10*random()
      const width=(.014+.016*random())*scale
      const split=leaf%3===1, steps=Math.round((low?9:13)*(.65+.35*size)*reach)
      const lines:Vector3[][]=[]
      const path:Vector3[]=[],up:Vector3[]=[]
      // Keep the actual cut plane under the first folds. Smoothing the
      // centreline alone can draw the edge back through a rounded shoulder.
      const cuts:{normal:Vector3,level:number}[]=[]
      let ok=true
      for(let i=0;i<=steps;i++){
        const t=i/steps*reach
        const wave=sin(phase+t*9.1)
        const v=max(0,t-droop)/(1-droop), u=min(1,t/droop)
        // Open the fan over the broad crown, then gather the blades at the
        // toe where the outgoing water carries their loose tips seaward.
        const sweep=pierFan?.041*u*wave+(.174*spread+.047)*sin(Math.PI*u):.093*u*wave
        const {at,normal}=site(start+drift*u+sweep,height-(height-.97)*u)
        if(v>0) {
          const angle=out+.19*wave
          at.x+=tip*v*sin(angle)
          at.z+=tip*v*cos(angle)
          normal.lerp(new Vector3(0,1,0),min(1,v*4)).normalize()
        }
        if(!clear(at.x,at.z,width+.03)) {ok=false;break}
        if(nearPier && !pierFan && i && !v)cuts[i]={normal:normal.clone(),level:at.dot(normal)+.004}
        const lift=i===0?-.005:.012+.023*sin(Math.PI*t)+.012*wave
        at.addScaledVector(normal,lift)
        if(t>.24) {
          const y=floor(at)
          at.y+=min(1,v*2.14)*(y+.46*lift-at.y)
          at.y=max(y+.46*lift,at.y)
        }
        path.push(at);up.push(normal)
      }
      if(!ok)continue
      // The blade turns continuously over a faceted stone. Settle the
      // free end into the actual sloping sand, including at the fork.
      for(let i=1;i<steps;i++){
        path[i].lerp(path[i-1].clone().lerp(path[i+1],.5),.49)
        up[i].lerp(up[i-1].clone().lerp(up[i+1],.5),.54).normalize()
      }
      for(let i=0;i<=steps;i++){
        const t=i/steps*reach
        const wave=sin(phase+t*9.1), arch=sin(Math.PI*i/steps)
        const w=width*(i===steps?.19:.29+.71*arch**.52)*(1+.24*sin(17*t+phase))
        const at=path[i], normal=up[i]
        if(t>.42)at.y=max(at.y,floor(at)+.003)
        const along=path[min(steps,i+1)].clone().sub(path[max(0,i-1)])
        const fold=along.cross(normal).normalize().multiplyScalar(w*(1-.23*wave))
          .addScaledVector(normal,w*.58*wave)
        const ridge=at.clone().addScaledVector(normal,w*.18)
        const line=[at.clone().sub(fold),ridge,at.clone().add(fold)]
        if(nearPier && i){
          const cut=cuts[i]
          if(cut){
            const depth=min(...line.map(p=>p.dot(cut.normal)))
            if(depth<cut.level)for(const p of line)p.addScaledVector(cut.normal,cut.level-depth)
          }
          for(const plane of planes){
            const n=plane.normal
            const depth=min(...line.map(p=>p.dot(n)))
            const offset=(plane.at.dot(n)+.009-depth)/max(.5,n.dot(face))
            if(offset>0)for(const p of line)p.addScaledVector(face,offset)
          }
          for(const p of line)p.y=max(p.y,floor(p)+.004)
        }
        lines.push(line)
      }
      for(let i=1;i<=steps;i++){
        const [a,b,c]=lines[i-1],[l,m,r]=lines[i]
        const t=i/steps
        const light=.55+.47*t+.11*sin(phase+9*t)
        facet(a,l,m,tint,light)
        facet(a,m,b,tint,light*.91)
        facet(b,m,c,tint,light*1.17)
        facet(c,m,r,tint,light*.94)
      }
      if(split) {
        // A fork grows from the last fold. Lay its inner edge against the
        // parent at the split, then let the tips curl apart in the current.
        const cut=steps-(low?2:4)
        let p=lines[cut][1],q=lines[cut][2]
        for(let i=cut+1;i<=steps;i++){
          const u=(i-cut)/(steps-cut)
          const [a,b]=lines[i]
          const d=new Vector3(-cos(out),0,sin(out))
          const lo=b.clone().addScaledVector(d,.068*scale*u)
          lo.y=floor(lo)+.003+sin(Math.PI*u)*.013
          if(nearPier)lo.y=max(lo.y,b.y-.009*u)
          const hi=lo.clone().addScaledVector(d,.91*a.distanceTo(b))
          if(nearPier)hi.y=max(hi.y,floor(hi)+.004)
          facet(p,lo,q,tint,.86)
          facet(q,lo,hi,tint,1.04)
          p=lo;q=hi
        }
      }
      if(leaf%2===1) {
        const p=lines[steps-1][1]
        ground.stain(p.x,p.z,width*1.93)
      }
    }
    // Mussels lean into the lee of the root. Exposed rims carry a broken
    // arc of lighter shell. Bury the hinges in the selected rock face.
    const number=Math.round((low?7:12)*size)
    for(let k=0;k<number;k++) {
      const limpet=k%3===0
      const angle=k*2.39996, d=sqrt((k+.5)/number)
      const u=root+(turn<0?.48:-.54)+.63*d*cos(angle)
      const v=(limpet?3.08:1.58)+.71*d*sin(angle)
      const {at,side,normal}=site(u,v)
      if(!clear(at.x,at.z,.048))continue
      const tint=pick(limpet?calcite:pearl)
      const r=limpet?.014+.015*random():.025+.017*random()
      const wide=side.applyAxisAngle(normal,(random()-.5)*1.72)
      const axis=normal.clone().cross(wide)
      const top=at.clone().addScaledVector(normal,r*.63).addScaledVector(axis,r*.22)
      const feet=[],rims=[]
      const sides=low?5:6
      for(let j=0;j<sides;j++) {
        const b=Math.PI*2*j/sides
        const outer=wide.clone().multiplyScalar(cos(b)*r*(limpet?.92:.48+.12*sin(b)))
          .addScaledVector(axis,r*sin(b))
        feet.push(at.clone().add(outer).addScaledVector(normal,-r*.16))
        rims.push(at.clone().addScaledVector(outer,.85).addScaledVector(normal,r*.38))
      }
      for(let j=0;j<sides;j++){
        const h=(j+1)%sides
        if(limpet)facet(feet[j],feet[h],top,tint,j%2?.67:1.02)
        else {
          facet(feet[j],feet[h],rims[j],tint,.32)
          facet(rims[j],feet[h],rims[h],tint,.74)
          facet(rims[j],rims[h],top,tint,j===1?1.86:.76+.36*random())
        }
      }
    }
  }
  // Average normals at shared ribbon joints only. No spatial merge of two
  // fronds which happen to touch, or of a mussel and its neighbour.
  return (geo:BufferGeometry)=>{
    const normal=geo.getAttribute('normal')
    const n=normal.array, first=(normal.count-faces.length)*3
    const joint=new Float32Array(length*3)
    for(let i=0,k=first;i<faces.length;i++,k+=3) {
      const p=faces[i]*3
      joint[p]+=n[k]
      joint[p+1]+=n[k+1]
      joint[p+2]+=n[k+2]
    }
    for(let p=0;p<joint.length;p+=3) {
      const x=joint[p],y=joint[p+1],z=joint[p+2]
      const inv=1/sqrt(x*x+y*y+z*z+1e-11)
      joint[p]=x*inv;joint[p+1]=y*inv;joint[p+2]=z*inv
    }
    for(let i=0,k=first;i<faces.length;i++,k+=3) {
      const p=faces[i]*3,x=joint[p],y=joint[p+1],z=joint[p+2]
      if(n[k]*x+n[k+1]*y+n[k+2]*z>.14) {
        n[k]=x;n[k+1]=y;n[k+2]=z
      }
    }
  }
}
