import {
  BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, Mesh, type MeshStandardMaterial,
} from 'three'
import type { Context, System } from '../api'
import { REFUGES, roadX, roadY, seabed } from '../layout'
import { ashlar, packStoneNormals } from './ashlar'
import { bond } from './bond'
import { dressPier, type PierStone } from './offshore'
import { dressTread } from './treadBed'

type Section = [number, number][]

// Linear tints and masonry parameters use the unit interval. Retain any
// future values outside that range without clipping at the upload.
function stoneAttribute(data:number[]|Float32Array,width:number) {
  const packed=new Uint16Array(data.length)
  for(let i=0;i<data.length;i++){
    const x=data[i]
    if(!(x>=0&&x<=1))return new Float32BufferAttribute(data,width)
    packed[i]=Math.round(x*65535)
  }
  return new BufferAttribute(packed,width,true)
}

/** The two court landings close off the pool. Offshore, a narrow pier
 * under each landing leaves the channel clear between it and the road. */
function postGeometry(low: boolean) {
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  const cuts:number[]=[]
  const pierCuts:number[]=[]
  const tint = new Color()
  let seed = 781512
  const random = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296)
  const rock = () => [0x91887a, 0x6c717b, 0x817972, 0x73798a, 0x938d89][Math.floor(5*random())]
  function course(section: Section, bottom: number, top: number, bevel: number, hex: number,
                  grade=0, mortar?: [number,number,number], survey=false) {
    const count = section.length
    const base = positions.length / 3
    const cx = section.reduce((sum, p) => sum + p[0], 0) / count
    const cz = section.reduce((sum, p) => sum + p[1], 0) / count
    const y = [bottom, bottom + bevel, top - bevel, top]
    tint.setHex(hex)
    for (let k = 0; k < 4; ++k) {
      for (let i = 0; i < count; ++i) {
        const [x, z] = section[i]
        const level = y[k] + (random() - .5) * bevel * .46 +
          grade*(x-roadX(z)-cx+roadX(cz))
        const shape=random()
        // On carved courses only the four rows of surveyed colours are
        // needed. Consume every original draw, including the flake size.
        if(!survey){
          const inset = k === 0 || k === 3 ? (mortar ? .004 : bevel) / Math.hypot(x-cx, z-cz) : 0
          const flake=bevel*shape**4*(mortar ? .13 : .73)
          let height=level
          if(mortar){
            height=(k<2?mortar[0]:mortar[1])+(k===1 ? .012 : k===2 ? -.012 : 0)+.62*(level-y[k])
            cuts.push(positions.length/3,.12,mortar[2],.65)
          }
          positions.push(x + (cx - x) * (inset+flake), height, z + (cz - z) * (inset+flake))
        }
        const salt = level > 1 && level < 1.24 ? 1.19+random()*.36 : 1
        const soaked = level < .38 ? .38+.27*random() : 1
        const shade = (.81 + random() * .27) * salt * (k === 0 ? .48 : k === 1 ? .74 : 1)
        colors.push(tint.r * shade * soaked, tint.g * shade * (.23 + .77*soaked), tint.b * shade * soaked)
        if (k&&!survey) {
          const row = base + k * count
          const a = row + i, b = row + (i + 1) % count
          indices.push(a - count, a, b, b, b - count, a - count)
        }
      }
    }
    if(survey)return
    for (let i = 1; i < count - 1; ++i) {
      const last = base + count * 3
      indices.push(last, last + i + 1, last + i, base, base + i, base + i + 1)
    }
  }

  // The landing carries low acorn barnacles. The broad foot is sunk into
  // the surveyed face and the plates lean together around a narrow opening.
  function acorn(x:number,y:number,z:number,out:number,r:number,phase:number,ivory:number) {
    const first=positions.length/3, n=low?6:8
    const turn=phase*2*Math.PI, chalk=.38+.83*ivory
    const reach=.002+r*(.66+.13*Math.sin(3*turn))
    const seat=.005+.24*r, foot=1+.42*seat/reach
    const shift=.125*Math.cos(turn*5), lift=.088*Math.sin(turn*4)
    const point=(dx:number,dy:number,depth:number,tone:number)=>{
      positions.push(x+out*r*dx,y+r*dy,z+out*depth)
      colors.push(tone,tone*.89,tone*(.68+.13*ivory))
    }
    for(let k=0;k<n;k++){
      const a=turn+k*2*Math.PI/n
      const u=Math.cos(a),v=Math.sin(a)
      const plate=Math.sin(3*a+turn)*Math.cos(2*a-turn)
      const width=1+.105*plate, light=.83+.15*plate
      const height=reach*(1+.12*u-.086*v+.074*plate)
      const lip=(.58+.048*Math.sin(2*a+turn))*width
      point(u*foot*width,v*foot*width,-seat,chalk*(.32+.11*plate))
      point(shift+u*lip,lift+v*lip,height,chalk*light)
      point(shift+.56*u*lip,lift+.45*v*lip,height-.055*r,chalk*(.6+.13*plate))
      const a0=first+k*3,b0=first+((k+1)%n)*3
      for(let j=0;j<2;j++){
        const a=a0+j,b=b0+j
        indices.push(a,b,a+1,b,b+1,a+1)
      }
      indices.push(a0+2,b0+2,first+n*3)
    }
    positions.push(x+out*r*shift,y+r*lift,z+out*reach*.16)
    colors.push(.014,.011,.008)
  }

  function colony(x:number,y:number,z:number,count:number,spread:number,normal:number,face?:ReturnType<typeof bond>) {
    for(let i=0;i<count;i++) {
      const r=.006+.018*random()**1.5, phase=random()
      const along=spread*(random()-.5)
      const lx=x+Math.cos(normal)*along
      const ly=y+(random()-.5)*.079
      const lz=face ? face(lx,ly,z) : z-Math.sin(normal)*along
      const base=positions.length/3
      const sides=low?4:6
      const ivory=.24+random()*.46
      if(face){
        acorn(lx,ly,lz,normal===0?1:-1,r,phase,ivory)
        continue
      }
      const rings=low ? 2 : 3
      for(let j=0;j<rings;j++) {
        const dist=j===0 ? -.042 : r*(j===1 ? .74 : .59)+.009
        const radius=r*(j===0 ? 1.46 : j===1 ? .73 : .4)
        for(let k=0;k<sides;k++) {
          const angle=Math.PI*2*k/sides+phase
          const rib=radius*(1+.18*Math.sin(k*4.5+phase*23))
          const dx=Math.cos(angle)*rib,dy=Math.sin(angle)*rib
          positions.push(lx+Math.cos(normal)*dx+Math.sin(normal)*dist,ly+dy,
                         lz-Math.sin(normal)*dx+Math.cos(normal)*dist)
          const tone=ivory*(j===0 ? .19 : j===1 ? 1 : .046)
          colors.push(tone,tone*.85,tone*.67)
          if (j) {
            const row=base+(j-1)*sides
            const a=row+k,b=row+(k+1)%sides
            indices.push(a,b,a+sides,b,b+sides,a+sides)
            if(j===rings-1&&k>0&&k<sides-1) indices.push(row+sides,a+sides,b+sides)
          }
        }
      }
    }
  }

  /** Bladderwrack ribbons emerge directly from cracks in a lower course. */
  function weed(x: number, y: number, z: number, count: number, out=1, face?: ReturnType<typeof bond>) {
    const scale=.91+.22*Math.sin(x*9+y*17)
    for(let i=0;i<count;i++){
      const base=positions.length/3, length=(.11+random()*.33)*scale
      const curl=random()*2-1, flip=random()>.5 ? 1 : -1
      const offset=.068*(random()-.5)
      let root=z
      for(let j=0;j<=6;j++) {
        const t=j/6
        const wiggle=Math.sin((8+3*curl)*t+curl*3.7)*.015
        const w=(.004+.015*Math.sin(Math.PI*t))*(1+.23*Math.sin(25*t))
        const px=x+offset+curl*length*t*.5+wiggle
        const py=y-length*t+.032*Math.sin(t*4)
        if(!j&&face)root=face(px,py,z)-.009*out
        const pz=root+out*((scale+.15*curl)*.09*Math.sin(t*2.4)+.05*t)
        const twist=face&&!j ? 0 : wiggle*flip
        positions.push(px-out*w,py,pz+twist,px+out*w,py,pz-twist)
        const k=.34+.37*t+.17*random()
        colors.push(k*.28,k*(.215+.06*curl),k*.027, k*.109,k*(.087+.02*curl),k*.022)
        if(j) {
          const a=base+j*2
          indices.push(a-2,a,a-1,a-1,a,a+1)
        }
      }
    }
  }

  for (const z of REFUGES) {
    if (z === -7 || z === -13) {
      // Headers bridge the full landing depth. Overlap the jambs by a few
      // centimetres at the centreline and follow the bend at both faces.
      function block(a: number, b: number, half: number, grouted=false, cut=0): Section {
        const shape=random()
        if(grouted){
          // Lime weathers back at the corners. Keep one high spot on
          // each length, slightly off centre, pressed into the joint.
          const p=(b-a-cut)*(.32+.36*shape), shoulder=.006+.01*shape
          const edge=roadX(z-half),slope=(roadX(z+half)-edge)/(2*half)
          return [
            [a+.006,-half+.004],[a+p,-half-shoulder],
            [b-.006-cut,-half+.004],[b,0],
            [b-.006-cut,half-.004],[b-cut-p,half+.022-shoulder],
            [a+.006,half-.004],[a,0],
          ].map(([dx,dz])=>[edge+slope*(dz+half)+dx,z+dz])
        }
        const c=.023+.058*shape
        return [
          [a+c,-half], [b-c,-half], [b,-half+c], [b,half-c],
          [b-c,half], [a+c,half], [a,half-c], [a,-half+c],
        ].map(([dx, dz]) => [roadX(z+dz)+dx, z+dz])
      }
      // The dry landing stays part of the street so the boot, lantern
      // and wet print all follow the top faces. Dress the old courses
      // with the same broken arrises as the sluice masonry.
      const work={positions,colors,indices,wear:[] as number[]}
      const axis=roadX(z)
      const drift=(at:number)=>roadX(at)-axis
      // Lay out the beds from a single set of levels per wall. Long
      // headers cross the joints in the narrower course beneath them.
      const near=z===-7
      const beds=near ? [1.30,.974,.599,.302,-.052,-.391,-.74,-1.08]
                      : [1.30,.942,.653,.285,-.08,-.384,-.74,-1.08]
      const seat=beds[0]+.007
      const firstIndex=indices.length
      course(block(1.19, 2.608, .392), -1.46, 1.27, .016, 0x49444a)
      // The last three steps are thicker toward the landing. Their
      // undersides bear on the same continuous ribbon of lime.
      course(block(1.185,2.602,.414,true),1.255,1.46,.022,0x796f61,0,[1.265,1.334,.41])
      if(near) {
        // Return the pointing over the kerb under the third tread. The
        // starter stops short of its nose. Bed the free end in lime and
        // thin the joint as the long header takes the weight again.
        const joint=[
          [.924,1.104,.37],[.968,1.102,.402],[1.036,1.11,.421],
          [1.102,1.118,.426],[1.146,1.243,.431],[1.216,1.261,.437],
          [1.343,1.258,.432],[1.431,1.265,.437],[1.491,1.262,.439],
          [1.59,1.259,.43],[1.675,1.267,.391],
        ]
        tint.setHex(0x897363)
        for(let i=0;i<joint.length;i++){
          const [s,foot,depth]=joint[i],first=positions.length/3
          const nick=.003*Math.sin(33*s)
          const point=(y:number,d:number,shade:number)=>{
            cuts.push(positions.length/3,.12,.41,.65)
            positions.push(roadX(z+d)+s,y,z+d)
            colors.push(tint.r*shade,tint.g*shade,tint.b*shade)
          }
          point(foot,depth-.018,.61)
          point(1.282+nick,depth,.98)
          point(1.304+nick,depth-.002,.83)
          point(1.316+nick,depth-.014,.56)
          point(1.326,.337,.38)
          point(foot,.337,.48)
          if(i)for(let j=0;j<6;j++){
            const a=first+j,b=first+(j+1)%6
            indices.push(a-6,a,b,a-6,b,b-6)
          }
          if(!i||i===joint.length-1)for(let j=1;j<5;j++){
            const a=first+j
            indices.push(first,i?a+1:a,i?a:a+1)
          }
        }
      }
      const start=roadY(z)
      for(let i=0;i<5;i++){
        const a=.1+.45*i,b=i===4?2.65:a+.45
        const top=i===4?1.69:start+(1.69-start)*(i+.5)/4
        const bottom=i<2?top-.296:seat
        course(block(a+.058,i===4?b-.072:b+.07,i<2 ? .354 : .399),1.014,top-.072,.014,0x474449)
        const rim=.466+.014*random()
        // Keep the lime under the lowest point of a worn nose, even
        // where a piece has broken away from the outer shoulder.
        // At the two lowest steps keep the centre of the bed under
        // the next riser but trim the ends back from the curved cheek.
        const bed=block(a+.052,i===4?b-.064:b+.064,rim-(i<2 ? .085 : .071),true,i<2 ? .136 : 0)
        // Ease the pool-side corner behind the broken tip above the curb.
        if(near && i===2)bed[0][1]+=.012
        const bevel=.024+.012*random(), granite=rock()
        course(bed,top-.296,top-.047,bevel,0x716c64,0,[bottom-.023,top-.072,.31+.09*i])
        // Toe wear softens the forward lip. Keep a full bearing under
        // the centre of the boot and open seams at the ends of a tread.
        const first=positions.length/3, startIndex=indices.length
        ashlar(work,low,axis+.5*(a+b),.5*(top+bottom),z,b-a-.013,top-bottom,2*rim,
          granite,seed,true,drift)
        dressTread(work,first,startIndex,i,.5*(a+b),z)
        for(let k=first; k<positions.length/3; k++){
          const offset=3*(k-first)
          const edge=work.wear[offset+1]/255
          const along=b+roadX(positions[k*3+2])-positions[k*3]
          const rise=positions[k*3+1]-top
          // A narrow shadow in the crook of each step and salt along
          // the seaward nose. Foot-polished centres catch more sky.
          const shadow=i<4?1-.63*Math.max(0,1-along/.13)**2:1
          const f=Math.max(0,Math.min(1,(-rise-.014)/.029))
          const bevelMix=f*f*(3-2*f)
          const chalk=1.34-.18*edge+bevelMix*(.37*edge-.29)
          const contact=1-.32*Math.max(0,1-Math.max(0,top+rise-bottom)/.059)
          for(let c=0;c<3;c++) colors[3*k+c]*=shadow*chalk*contact
          cuts.push(k,.97-.46*edge,work.wear[offset]/255,.18+.37*bevelMix)
        }
        work.wear.length=0
      }
      for (let i = 0; i < 8; ++i) {
        const y = 1.30 - i * .34
        const lengths = i % 2 ? [1.245, 1.59+.21*random(), 2.25+.15*random(), 2.693] : [1.245, 1.99 + .32*(random()-.5), 2.693]
        if(i===0) {
          // The starter carries the third tread across the road curb.
          lengths[0]-=.16
          lengths[1]=1.713+(near?0:.036)+.25*(lengths[1]-1.99)
        }
        else if(i%2 && i<7) {
          lengths[1]=1.578+.26*(lengths[1]-1.69)+.031*Math.sin(i+z)
          lengths[2]=2.301+.54*(lengths[2]-2.325)+.027*Math.cos(i+z)
        } else if(i<7) lengths[1]=1.972+.62*(lengths[1]-1.99)
        for (let j = 1; j < lengths.length; ++j) {
          const rim = .44 + .024 * random() + .006 * i
          // Only the foundation below the seabed is left undressed.
          if(i===7){
            course(block(lengths[j-1]+.004,lengths[j]-.004,rim), y-.33,y,.033,rock())
            continue
          }
          const end=j===lengths.length-1
          const joint=(at:number)=>.0075+.0025*Math.sin(z+3.81*i+2.04*at)
          const a=lengths[j-1]+(j===1 ? .006 : joint(j-1))
          const b=lengths[j]-(end ? .006 : joint(j))
          const bottom=beds[i+1]+.008+.0025*Math.cos(2.1*i+3.72*j+z)
          const top=beds[i]-(i===0 ? .007 : .008+.0025*Math.sin(4.2*i+1.42*j+z))
          const bed=block(a-.022,end?b-.048:b+.022,rim-.047,true), granite=rock()
          course(bed,y-.33,y-.016,.033,0x786e62,0,[bottom-.015,top+.014,.11+.094*i+.051*j])
          const first=positions.length/3
          const repair=i===(near?1:2) && j===2
          ashlar(work,low||i>5,axis+.5*(a+b),.5*(top+bottom),z,b-a,top-bottom,2*rim,
            repair?0x948775:granite,seed,false,drift)
          for(let k=first;k<positions.length/3;k++){
            const offset=3*(k-first)
            // Short shadows beneath the overhang and at the head
            // joints let the crowns catch light between open seams.
            const along=positions[3*k]-roadX(positions[3*k+2])
            const vertical=Math.min(along-a,b-along)
            const down=top-positions[3*k+1]
            const side=1-.19*Math.max(0,1-Math.max(0,vertical)/.061)
            const shade=side*(1-.27*Math.max(0,1-Math.max(0,down)/.068))
            for(let c=0;c<3;c++)colors[3*k+c]*=shade
            cuts.push(k,.08+.22*work.wear[offset+1]/255,work.wear[offset]/255,.51)
          }
          work.wear.length=0
        }
      }
      const face=bond(positions,indices,firstIndex,indices.length,near?2:-2)
      for(let i=0;i<(low?4:10);i++) {
        const side=((i*3+1)%4)/4
        const out=near?1:-1, row=i%5
        const px=roadX(z+out*.44)+1.4+.99*side+.32*random()
        const py=beds[row]-.05+.023*Math.sin(i*13.8+z)
        colony(px,py,z+out*(.46+.006*row),low?3:7,.22,near?0:Math.PI,face)
        if(i%3===0)weed(px,py,z+out*(.438+.006*row),low?4:9,out,face)
      }
      continue
    }
    if(z!==-16&&z!==-31&&z!==-46)continue
    const x = roadX(z) + 2.23
    const pier={positions,colors,indices}
    // Keep the surveyed sections and the original sequence of weathering,
    // ironwork and shellfish. All further cuts are local to this stone.
    function dressed(section:Section, bottom:number, top:number, bevel:number, hex:number,
                     kind:PierStone, centre:number, id:number, grade=0) {
      // The stairs were cut together. Keep the older mix of fieldstone
      // on the support and a quieter run of grey granite on the flight.
      if(kind==='tread'||kind==='head')
        hex=[0x737576,0x7d7b79,0x757779,0x817f7b,0x79787a][(id-z)%5]
      course(section,bottom,top,bevel,hex,grade,undefined,true)
      dressPier(pier,pierCuts,section,low,z,kind,centre,id,bottom,top,bevel,grade)
    }
    const start = seabed(x, z) - .21
    const height = 1.52 - start
    const n = Math.max(3, Math.min(8, Math.round(height / .48)))
    // The tide piers are built of curved headers with alternating
    // through joints. A darker core remains visible in the mortar beds.
    const points=low?12:21
    const r0=z===-16 ? .425 : .381
    const radius=(y:number)=>r0-(r0-.31)*Math.max(0,Math.min(1,(y-start)/height))
    function ring(r:number,phase:number) {
      const section:Section=[]
      for(let j=0;j<points;j++){
        const a=turn*j/points+phase
        section.push([x+r*Math.cos(a),z+r*Math.sin(a)])
      }
      return section
    }
    // Insert a few eroded notches along a straight arris, leaving the
    // bearing beneath the iron grip and the centre of the tread intact.
    const turn=Math.PI*2
    function worn(rim:Section) {
      const edge:Section=[]
      for(let j=0;j<rim.length;j++){
        const [ax,az]=rim[j], [bx,bz]=rim[(j+1)%rim.length]
        const length=Math.hypot(bx-ax,bz-az)
        edge.push([ax,az])
        if(length<.105)continue
        const span=length<.33?1:low?2:4
        for(let i=0;i<span;i++){
          const f=(.32+i+.36*random())/span
          const chip=(.002+.014*random()**3)/length
          edge.push([ax+f*(bx-ax)-chip*(bz-az),az+f*(bz-az)+chip*(bx-ax)])
        }
      }
      return edge
    }
    const cap:Section=[[-.332,-.338],[.346,-.342],[.412,-.271],[.412,.277],[.342,.349],[-.315,.349],[-.39,.277],[-.39,-.262]]
    dressed(worn(cap.map(([dx,dz])=>[roadX(z+dz)+2.23+dx,z+dz])),1.466,1.69,.03,rock(),
      'head',2.23,0)
    course(ring(.288,0),start,1.488,.014,0x504a45)
    for(let i=0;i<n;i++){
      const bottom=start+height*i/n, top=bottom+height/n-.008
      const pieces=3+(i%2)
      const phase=.32+z*.28+i*.974
      const splits=Array.from({length:pieces},(_,j)=>phase+turn*j/pieces+.26*(random()-.5))
      course(ring(radius(top)-.024,phase),bottom-.025,top+.012,.01,0x59524c)
      for(let k=0;k<pieces;k++){
        const a=splits[k]+.012
        const b=(k+1===pieces?turn+splits[0]:splits[k+1])-.012
        const steps=low?3:6, r=radius((bottom+top)/2)+.016*(random()-.5)
        const block:Section=[[x+.07*Math.cos((a+b)/2),z+.07*Math.sin((a+b)/2)]]
        for(let j=0;j<=steps;j++){
          const t=a+(b-a)*j/steps,d=r+.027*(random()-.5)
          block.push([x+d*Math.cos(t),z+d*Math.sin(t)])
        }
        dressed(block,bottom,top,.012+.014*random(),rock(),'wedge',2.23,32+4*i+k)
      }
    }
    // Limpets sit below the edge of a joint, with the root of each
    // shell buried in the course rather than suspended over a recess.
    for(let i=0;i<(low?4:8);i++) {
      const angle=random()*2.73-.91
      const y=.03+i*.16, r=radius(y)-.019
      colony(x+r*Math.sin(angle),y,z+r*Math.cos(angle),low?3:7,.105,angle)
    }
    weed(x+.05,1.14,z+radius(1.14)-.048,low?5:9)
    // A pair of original inclined stone flights survive among the later
    // timber repairs. The bed and the landing use the same transverse datum.
    if(z===-16||z===-46) {
      const y0=roadY(z)
      const slope=(1.69-y0)/1.8
      function ramp(a:number,b:number,h:number): Section {
        const cut=.024
        return worn([[a+cut,-h],[b-cut,-h],[b,-h+cut],[b,h-cut],[b-cut,h],
          [a+cut,h],[a,h-cut],[a,-h+cut]].map(([s,t])=>[roadX(z+t)+s,z+t]))
      }
      const flight=(y0+1.69)*.5
      dressed(ramp(.1,1.94,.306),flight-.346,flight-.058,.025,0x565154,'bed',1.02,1,slope)
      dressed(ramp(1.68,2.35,.272),1.27,1.49,.021,0x625966,'seat',2.015,2)
      const blocks=z===-16?8:11
      for(let i=0;i<blocks;i++) {
        const a=.1+1.8*i/blocks
        const top=y0+slope*(a-.1+.9/blocks)
        dressed(ramp(a+.002,a+1.8/blocks-.002,.334+random()*.016),
          top-.178,top,.018+.011*random(),rock(),'tread',a+.9/blocks,3+i,z===-16?0:slope*.52)
      }
    }
    // Distinct compression hoops on the stone heads, rusted down to dark
    // iron where the lower tide washes them twice a day.
    const collar = 1.31 + .14 * (random() - .5)
    const hoop=radius(collar)+.025
    course(ring(hoop,.1),collar,collar+.074,.009,0x674337)
    if (z!==-31) course(ring(radius(.11)+.015,.1),.09,.156,.007,0x51403c)
    // A short forged fishplate and the two peened heads over the
    // overlap in the hoop. The square returns sink into the iron.
    function staple(dx:number,d:number,w:number,h:number) {
      return [[x+dx-w,z+d-.048],[x+dx+w,z+d-.048],
        [x+dx+w,z+d+h],[x+dx-w,z+d+h]] as Section
    }
    course(staple(0,hoop,.086,.012),collar-.012,collar+.085,.007,0x57433e)
    for(const dx of [-.053,.053])course(staple(dx,hoop,.019,.03),
      collar+.018,collar+.056,.006,0x9b6842)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', stoneAttribute(colors,3))
  // Keep the offshore ironwork and bedding on their existing finish.
  // Each tread uses the wet granite of a sett and a drier riser.
  const masonry=new Float32Array(positions.length/3*4)
  for(let i=0;i<masonry.length;i+=4){
    masonry[i]=.78
    masonry[i+1]=.5
    masonry[i+2]=.51
  }
  for(let i=0;i<cuts.length;i+=4){
    const v=cuts[i]*4
    masonry[v]=cuts[i+1]
    masonry[v+1]=cuts[i+2]
    masonry[v+2]=cuts[i+3]
    masonry[v+3]=.15
  }
  for(let i=0;i<pierCuts.length;i+=4){
    const v=pierCuts[i]*4
    masonry[v]=pierCuts[i+1]
    masonry[v+1]=pierCuts[i+2]
    masonry[v+2]=pierCuts[i+3]
    masonry[v+3]=.137
  }
  geometry.setAttribute('masonry',stoneAttribute(masonry,4))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  packStoneNormals(geometry)
  return geometry
}

export function createPosts(ctx: Context, material: MeshStandardMaterial): System {
  const geometry = postGeometry(ctx.quality === 'low')
  const posts = new Mesh(geometry, material)
  posts.name = 'Storm refuges • court headers and tide piers'
  posts.castShadow = posts.receiveShadow = true
  ctx.scene.add(posts)
  return { dispose() { posts.removeFromParent(); geometry.dispose() } }
}
