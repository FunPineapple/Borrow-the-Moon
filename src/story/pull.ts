import {
  BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, DynamicDrawUsage, Float32BufferAttribute, Group,
  MathUtils, MeshStandardMaterial, Quaternion, Sphere, TorusGeometry, Vector3,
} from 'three'
import type {Context, Story} from '../api'
import {Casting} from './workshop'
import {peg} from './cord'

const {sin, cos, PI}=Math
const {smoothstep,clamp}=MathUtils
const FLAX=0xffcb88, RED=0xcb2716
const neck=.143, drop=.336, splice=.023

/** Rotate three strands and their helical grooves around the core.
 * The thinner, nearly straight section at the bottom fits the jaws. */
function yarn(metal:MeshStandardMaterial,low:boolean,handle:boolean){
  const cast=new Casting(low)
  const curve=new CatmullRomCurve3((handle ? [
    [-.006,neck+.006],[-.017,.116],[-.064,.070],[-.075,.030],
    [-.060,.006],[-.034,0],[0,0],[.034,0],[.060,.006],
    [.075,.030],[.064,.070],[.017,.116],[.006,neck+.006],
  ] : [[0,-splice+.005],[0,-drop-.003]]).map(([x,y])=>new Vector3(x,y,0)))
  const sides=low?9:12, n=handle?(low?40:56):(low?32:44)
  const turns=handle?4.5:3.5
  const shape=new BufferGeometry(), pos:number[]=[], col:number[]=[], index:number[]=[]
  const p=new Vector3(), t=new Vector3()
  const dyes=[0xff4021,0xd62114,0xf43617].map(c=>new Color(c))
  const twist=(u:number)=>2*PI*turns*u+.094*sin(4*PI*u)+.042*sin(10*PI*u)
  for(let i=0;i<=n;i++){
    const u=i/n
    curve.getPointAt(u,p)
    curve.getTangentAt(u,t)
    const nip=(1-smoothstep(Math.abs(p.x),.02,.054))*(1-smoothstep(p.y,.01,.037))
    const wind=twist(u)
    const size=handle ? .018-.0048*nip-.005*smoothstep(p.y,.09,.122) : .006+.012*smoothstep(u,0,.091)
    // Compress the lay under the twine. The lower eye keeps its full
    // contact patch across the jaw, with a little scuffing on its crown.
    const gap=handle ? .12-p.y : Math.min(Math.abs(p.y+.054)-.004,Math.abs(p.y+drop-.022))
    const bind=1-smoothstep(gap,0,.012)
    const loose=handle ? 1-nip : 1-smoothstep(u,.86,.964)
    for(let j=0;j<sides;j++){
      const a=2*PI*j/sides+wind
      const lay=j*3/sides
      const crown=sin(PI*(lay%1)), ply=Math.floor(lay)
      const swell=loose*(.022*sin(21*u+ply*3.7)+.014*cos(41*u+ply))
      const radius=size*(.76+.24*crown+swell-.066*bind*crown), r=radius*cos(a)
      pos.push(p.x+t.y*r,p.y-t.x*r,sin(a)*radius)
      const shade=(.50+.54*crown)*(.95+.074*sin(17*i+j)+swell-.19*bind)
      const scuff=smoothstep(cos(19*u-4*ply)+.3*sin(i*4+j),.47,1.23)
      const c=dyes[ply], rub=crown*((handle ? nip : bind)+.83*scuff)
      col.push((c.r+.08*rub)*shade,(c.g+.018*rub)*shade,(c.b+.01*rub)*shade)
      if(i){
        const a=(i-1)*sides+j,b=(i-1)*sides+(j+1)%sides
        index.push(a,a+sides,b,b,a+sides,b+sides)
      }
    }
  }
  shape.setAttribute('position',new Float32BufferAttribute(pos,3))
  shape.setIndex(index)
  shape.computeVertexNormals()
  cast.part(shape,0xffffff,0,0,0,0)
  const ring=(y:number,r:number,d:number,color:number)=>{
    // A closed winding needs no duplicated UV seams in the deforming
    // buffer. Sink it a fraction into each groove it crosses.
    const radial=low?4:6, steps=low?9:14
    const phase=twist((-y-splice+.005)/(drop+.003-splice+.005))
    const points:number[]=[],tri:number[]=[]
    for(let j=0;j<radial;j++){
      const v=2*PI*j/radial, c=cos(v), s=sin(v)
      const row=j*steps,next=(j+1)%radial*steps
      for(let i=0;i<steps;i++){
        const a=2*PI*i/steps, x=cos(a), z=sin(a)
        const radius=(r+d*c)*(handle?1:1-.057*cos(3*(PI-a-phase)))
        points.push(x*radius,-d*s,z*radius)
        const k=(i+1)%steps
        tri.push(next+i,row+i,next+k,row+i,row+k,next+k)
      }
    }
    const wrap=new BufferGeometry()
    wrap.setAttribute('position',new Float32BufferAttribute(points,3))
    wrap.setIndex(tri)
    if(handle)wrap.scale(1,1,.91)
    wrap.computeVertexNormals()
    cast.part(wrap.rotateZ(handle?-.091:.078),color,0,y,0,0)
  }
  if(handle){
    // Stopper, two turns of bleached twine, and a loose cut end.
    cast.part(new CylinderGeometry(.024,.027,.039,low?9:14).scale(1,1,.91),RED,0,neck-.0055,0,0)
    ring(neck-.019,.026,.004,FLAX)
    ring(neck-.011,.025,.004,0xe4b477)
    if(!low)ring(neck+.008,.024,.004,RED)
    // Start the cut fibres inside the stopper and let them fall away
    // from one another. Their uneven bends break up the cut silhouette.
    const up=new Vector3(0,1,0)
    cast.brace(.011,neck-.008,.012,.036,neck-.034,.022,.0115,RED,0,6)
    const count=low?3:5
    for(let j=0;j<count;j++){
      const f=j/(count-1)
      const start=new Vector3(.031,neck-.029,.016+.013*f)
      const end=new Vector3(.042+f*.019,neck-.067-.011*cos(j*4),.01+.026*f)
      const axis=end.clone().sub(start)
      const length=axis.length(), dx=.004, dz=.002*sin(j*4)
      const fibre=new CylinderGeometry(j===1?.0012:.0023,.005,length,4,2)
      const bend=fibre.getAttribute('position'), n=fibre.getAttribute('normal')
      for(let i=0;i<bend.count;i++){
        const side=Math.sign(bend.getY(i))
        if(!side){
          bend.setX(i,bend.getX(i)+dx)
          bend.setZ(i,bend.getZ(i)+dz)
        }
        // Inverse shear at either end. The slopes cancel at the bend.
        n.setY(i,n.getY(i)+2*side*(dx*n.getX(i)+dz*n.getZ(i))/length)
      }
      fibre.normalizeNormals()
      fibre.applyQuaternion(new Quaternion().setFromUnitVectors(up,axis.normalize()))
      const mid=start.lerp(end,.5)
      cast.part(fibre,j===1?FLAX:j%2?0xef3215:RED,mid.x,mid.y,mid.z,0)
    }
  }else{
    ring(-.050,.017,.0048,FLAX)
    if(!low)ring(-.0585,.017,.004,0xe4b477)
    ring(-drop+.022,.017,.0048,FLAX)
  }
  let rigid=0
  if(!handle){
    const eye=new TorusGeometry(.0165,.007,low?4:6,low?12:18).rotateY(PI/2)
    rigid=eye.getAttribute('position').count
    cast.part(eye,RED,0,low?-.00016:-.00035,0,0)
  }
  const mesh=cast.mesh(metal,handle?'A braided eye in the line':'Red lanyard')
  const rgb=mesh.geometry.getAttribute('color').array
  for(let j=0;j<col.length;j++)rgb[j]*=col[j]
  return {mesh,flexible:mesh.geometry.getAttribute('position').count-rigid}
}

/** The pawl remembers each lit lamp. The actual cord can return to rest
 * when the tide interrupts a pull and be taken up again from the start. */
export function throwAt(ctx:Context,s:Story):number{
  const p=s.pipLine??-1
  return p>0 && p<1 ? ctx.scene.userData.terrier?.b.pull ?? p : p
}

export function makePull(ctx:Context,s:Story,root:Group,metal:MeshStandardMaterial,anchor:Vector3){
  const low=ctx.quality==='low'
  const {mesh:cord,flexible}=yarn(metal,low,false)
  const {mesh:rag}=yarn(metal,low,true)
  root.add(cord,rag)
  const head=ctx.scene.getObjectByName('Lookout'),jaw=head?.getObjectByName('Jaw')
  const mouth=new Vector3(), lip=new Vector3(),axis=new Vector3()
  const hold=new Quaternion(),pitch=new Quaternion(),X=new Vector3(1,0,0)
  const vertices=cord.geometry.getAttribute('position') as Float32BufferAttribute
  const normals=cord.geometry.getAttribute('normal') as Float32BufferAttribute
  const rest=vertices.array.slice(0,3*flexible), twist=normals.array.slice(0,3*flexible)
  vertices.setUsage(DynamicDrawUsage)
  normals.setUsage(DynamicDrawUsage)
  cord.geometry.boundingSphere=new Sphere(new Vector3(0,-.23,0),.43)
  const from=new Vector3(), turn=new Quaternion()
  let lastX=-1,lastY=-1,lastPull=-1,release=0
  function seat(){
    // The pin through the top eye only turns about X. Let the free
    // length turn sideways and pay out without stretching that eye.
    axis.set(0,neck,0).applyQuaternion(rag.quaternion).add(rag.position).sub(anchor)
    cord.position.copy(anchor)
    cord.rotation.x=Math.atan2(-axis.z,-axis.y)
    const x=axis.x,y=Math.hypot(axis.z,axis.y)-splice
    if(Math.abs(x-lastX)<.00015 && Math.abs(y-lastY)<.00015)return
    lastX=x
    lastY=y
    const d=Math.hypot(x,y), a=y/d,b=x/d
    // Elastic cotton jacket, with a slightly finer gauge under tension.
    const strain=Math.sqrt((drop-splice)/d)
    for(let j=0;j<rest.length;j+=3){
      const u=-(rest[j+1]+splice)/(drop-splice)
      vertices.array[j]=rest[j]*a*strain+u*x
      vertices.array[j+1]=rest[j]*b*strain-splice-u*y
      vertices.array[j+2]=rest[j+2]*strain
      normals.array[j]=twist[j]*a-twist[j+1]*b
      normals.array[j+1]=twist[j]*b+twist[j+1]*a
    }
    vertices.clearUpdateRanges()
    vertices.addUpdateRange(0,rest.length)
    vertices.needsUpdate=true
    normals.clearUpdateRanges()
    normals.addUpdateRange(0,rest.length)
    normals.needsUpdate=true
  }
  return function render(){
    const p=throwAt(ctx,s),now=ctx.sim.time
    cord.visible=rag.visible=ctx.keeper.z < -21 && ctx.keeper.z > -59
    if(!cord.visible){release=0;lastPull=-1;return}
    if(p>0&&p<lastPull){
      if(!release){
        from.copy(rag.position)
        turn.copy(rag.quaternion)
        release=lastPull
      }
    }else if(p<=0||p>lastPull)release=0
    lastPull=p
    const breeze=ctx.controls.reduced?0:sin(now*2.65)*.011+sin(now*3.1)*.004
    rag.position.copy(peg)
    rag.position.z+=breeze
    rag.rotation.set(-.19-breeze*2,-.21+breeze*3,.08)
    if(release>0){
      const coast=smoothstep(p,0,release)
      rag.position.lerp(from,coast)
      rag.quaternion.slerp(turn,coast)
    }else if(head&&jaw&&p>.065&&p<.997){
      head.localToWorld(mouth.set(0,.016,-.17))
      jaw.localToWorld(lip.set(0,0,-.084))
      mouth.lerp(lip,.46)
      // Track both jaws, even when Pip turns to a second whistle.
      // A distant terrier cannot lift the cord when the shot resets.
      const grip=smoothstep(p,.065,.22)*(1-smoothstep(p,.796,.997))*
        (1-smoothstep(mouth.distanceTo(peg),.56,.69))*
        (1-smoothstep(Math.abs(mouth.x-peg.x),.27,.51))
      if(grip>0){
        head.getWorldQuaternion(hold)
        axis.subVectors(anchor,mouth).applyQuaternion(pitch.copy(hold).invert())
        const inclination=clamp(Math.atan2(-axis.z,axis.y),.41,1.22)
        hold.multiply(pitch.setFromAxisAngle(X,-inclination))
        rag.quaternion.slerp(hold,grip)
        rag.position.lerp(mouth,grip)
      }
    }
    seat()
  }
}
