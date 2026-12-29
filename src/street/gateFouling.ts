import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial,
} from 'three'
import { coatSurface } from '../terrain/coating'
import { COURT } from '../layout'
import { WHEEL_X } from './gatePose'
import type { StoneBatch } from './ashlar'
import { bond } from './bond'

/** Small intertidal colonies grow from the damp ledges. Local U runs
 * along the joint, V up, and W out of the stone. No camera-facing cards. */
export function foulCourt(group: Group, low: boolean, stone?: StoneBatch) {
  let seed = 26531
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  const noise = () => 2 * random() - 1
  const colors: number[] = [], points: number[] = [], faces: number[] = []
  const paint = new Color()
  const bed=stone&&bond(stone.positions,stone.indices,0,stone.indices.length,2)
  let x = 0, y = 0, z = 0, nx = 0, nz = 1
  // A colony crosses the boundaries between blocks. Seat every
  // individual shell and stem on the actual recessed or broken face.
  const footing=(u:number,v:number)=>{
    if(!bed)return 0
    const px=x+u*nz,pz=z-u*nx
    const direction=nx===1?1:nx===-1?-1:nz===1?2:-2
    const face=bed(px,y+v,pz,direction)
    return nx?(face-x)*nx:(face-z)*nz
  }
  function vertex(u: number, v: number, w: number, shade: number) {
    const index = points.length / 3
    points.push(x + u * nz + w * nx, y + v, z + w * nz - u * nx)
    colors.push(paint.r * shade, paint.g * shade, paint.b * shade)
    return index
  }

  function shell(u: number, v: number, r: number) {
    const hold=footing(u,v)
    const count = low ? 5 : 7
    const base = points.length / 3
    const turn = random() * Math.PI
    const off = r * noise() * .28
    const h = r * (.39 + .45 * random())
    const ivory = random()
    paint.setHex(ivory > .74 ? 0xd4c4aa : ivory > .31 ? 0xa29988 : 0x7b7876)
    for (let i=0; i<count; i++) {
      const a = turn + 2 * Math.PI * i / count
      const radius = r * (1 + .14*noise())
      const du = radius * Math.cos(a), dv = radius * Math.sin(a)
      const lip = h + r*.13*noise()
      const tint = 1 + .31*noise()
      vertex(u+du,v+dv,hold-.009,.35*tint)
      vertex(u+off+du*.56,v+dv*.58,hold+lip,tint)
      vertex(u+off+du*.34,v+dv*.29,hold+lip*.93,.9*tint)
    }
    const throat = vertex(u+off,v,hold+.002,.03)
    for (let i=0;i<count;i++) {
      const a = base + 3*i, b = base + 3*((i+1)%count)
      faces.push(a,b,b+1, a,b+1,a+1, a+1,b+1,b+2, a+1,b+2,a+2, a+2,b+2,throat)
    }
  }
  // Fold a ribbon along the midrib. Each strand starts in the joint,
  // curls over the lip, then falls with a slightly different weight.
  function wrack(u: number, v: number, length: number) {
    const hold=footing(u,v)
    const angle = noise()*2, curl = noise(), width = .011+.014*random()
    const fall = (random()-.5)*length*.65
    const steps = low ? 5 : 9
    paint.setHex(random() < .38 ? 0x82712a : random() < .5 ? 0x584919 : 0x503116)
    for (let j=0;j<=steps;j++) {
      const t = j / steps
      const center = u + fall*t + t*.031*Math.sin(9*t + angle)
      const height = v - length*t
      const reach = -.011 + hold*Math.max(0,1-3*t) + .082*Math.sqrt(t) + t*.036*Math.sin(t*7.5+angle)
      const a = angle + curl*5*t
      const r = width*(.16 + Math.sin(Math.PI*t)**.6)
      const dx = r*Math.cos(a), dz = r*Math.sin(a)
      const shade = .41 + .63*Math.sqrt(t) + .17*noise()
      const i = vertex(center-dx, height, reach-dz, shade)
      vertex(center,height,reach+.007,shade*1.19)
      vertex(center+dx,height,reach+dz,shade*.82)
      if (j) faces.push(i-3,i,i+1, i-3,i+1,i-2, i-2,i+1,i+2, i-2,i+2,i-1)
    }
  }
  function colony(withWrack: boolean) {
    const size = (low ? 3 : 5) + Math.floor(random()*(low ? 4 : 9))
    for (let j=0; j<size; ++j) {
      const u = noise()
      shell(.115*u,.052*noise()*(1-.52*Math.abs(u)),.011 + .024*random()**2)
    }
    if(withWrack) {
      const length = .15+.26*random()
      for (let j=0;j<(low ? 4 : 8); ++j) wrack(.047*noise(),.03*noise(),length*(1+.35*noise()))
    }
  }
  // Jamb faces and the two protected returns behind them.
  for (const side of [-1,1]) {
    for (const sign of [1,-1]) {
      nx=0; nz=sign
      z=COURT.near+.298*sign
      const count = sign>0 ? 9 : 4
      for(let i=0;i<count;i++) {
        x = WHEEL_X + side*.9 + .058*noise()
        y = i===0 ? 1.099 : i===1 ? .071 : i===2 ? -.564 : -.47 + random()*1.52
        if(Math.abs(y-.44) < .081 || Math.abs(y+.32)<.081) y+=.13
        colony(i === 1 || i === (side < 0 ? 0 : 4))
      }
    }
    for(const face of [1,-1]) {
      nx=face; nz=0
      x = (side<0?COURT.left:COURT.right) + face*.201
      for (let j=0;j<9;j++) {
        y = 1.124 - .34*(j % 5) + .062*noise()
        z = COURT.near - .51 - (j+.29*noise())*.55
        colony(j%4===0)
      }
    }
  }
  const shape = new BufferGeometry()
  shape.setAttribute('position', new Float32BufferAttribute(points,3))
  shape.setAttribute('color', new Float32BufferAttribute(colors,3))
  shape.setIndex(faces)
  shape.computeVertexNormals()
  const material = new MeshStandardMaterial({
    vertexColors:true, side:DoubleSide, roughness:.41, metalness:.035,
  })
  coatSurface(material,{kind:'plain'})
  const life = new Mesh(shape,material)
  life.name = 'Acorn barnacles and bladderwrack'
  life.receiveShadow = true
  group.add(life)
  return material
}
