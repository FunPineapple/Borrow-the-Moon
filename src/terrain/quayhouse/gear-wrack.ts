import { CatmullRomCurve3, Mesh, type Group, type Vector3 } from 'three'
import { Batch, chalk, sequence, turn, v, weed } from './gear-build'

// Orthographic surveys at build time. The first follows the face of the
// wall at 8 mm spacing. The second looks down from above at 5 mm spacing,
// so the tips of the wrack and the creel can rest on worn, chipped edges.
export function survey(entrance:Group,top=false,wrackOnly=false) {
  const wall=entrance.getObjectByName('Granite threshold and cut voussoirs')
  const cols=top?696:430, rows=top?298:wrackOnly?400:576, k=top?200:125
  const ox=top?-1.68:-1.6, oy=top?-1.31:1.5
  const chart=new Float32Array(cols*rows).fill(-2)
  if(wall instanceof Mesh) {
    // Masonry supplies tightly packed Float32 positions. Reject layers
    // outside the survey before projecting the triangle's other axes.
    const p=wall.geometry.attributes.position.array, ix=wall.geometry.index?.array
    const minY=top?1.56:oy, maxY=top?2.56:oy+(rows-1)/k
    const size=ix?.length??p.length/3
    for(let i=0;i<size;i+=3){
      const a=3*(ix?ix[i]:i),b=3*(ix?ix[i+1]:i+1),c=3*(ix?ix[i+2]:i+2)
      if(Math.min(p[a+1],p[b+1],p[c+1])>maxY||Math.max(p[a+1],p[b+1],p[c+1])<minY)continue
      const az=top?p[a+1]:p[a+2], bz=top?p[b+1]:p[b+2], cz=top?p[c+1]:p[c+2]
      if(Math.max(az,bz,cz)<-.08)continue
      const ax=(p[a]-ox)*k,ay=((top?-p[a+2]:p[a+1])-oy)*k
      const bx=(p[b]-ox)*k,by=((top?-p[b+2]:p[b+1])-oy)*k
      const cx=(p[c]-ox)*k,cy=((top?-p[c+2]:p[c+1])-oy)*k
      const dx=bx-ax,dy=by-ay,ex=cx-ax,ey=cy-ay,det=dx*ey-dy*ex
      if(det<.0001)continue
      const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))), x1=Math.min(cols-1,Math.max(ax,bx,cx))
      const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))), y1=Math.min(rows-1,Math.max(ay,by,cy))
      if(x0>x1||y0>y1)continue
      for(let y=y0;y<=y1;y++) {
        const ue=(y-ay)*ex, we=dx*(y-ay), row=y*cols
        for(let x=x0;x<=x1;x++) {
          const u=(x-ax)*ey-ue, w=we-dy*(x-ax)
          if(u<0||w<0||u+w>det)continue
          const id=row+x
          chart[id]=Math.max(chart[id],az+((bz-az)*u+(cz-az)*w)/det)
        }
      }
    }
  }
  return (x:number,y:number,pin?:Vector3)=>{
    const i=Math.round((x-ox)*k),j=Math.round(((top?-y:y)-oy)*k)
    if(i<0||i>=cols||j<0||j>=rows)return -2
    // The chart is sampled at exact grid points. At an attachment use
    // the same coordinates, even on the steep faces beside a mortar gap.
    if(pin){
      pin.x=ox+i/k
      if(top)pin.z=-(oy+j/k)
      else pin.y=oy+j/k
    }
    return chart[i+j*cols]
  }
}
type Surface=ReturnType<typeof survey>
type Skirt=(p:Vector3)=>void

function shells(batch:Batch,low:boolean,zAt:Surface) {
  const random=sequence(36583)
  function shell(x:number,y:number,z:number,r:number,hero:boolean) {
    const n=hero?(low?6:9):5
    const shift=r*(random()-.5)*.52
    const height=r*(.57+.44*random())
    const rings=hero?[1.34,1.05,.66,.46,.39,.06]:[1.24,.54,.13]
    const raised=hero?[-.28,.19,.91,.97,.83,.53]:[-.38,.69,.33]
    const shade=hero?[0x171410,0x564835,0xdbccb2,0xead1ad,0x3a332f,0x0e0c0b]:[0x241e15,0xab987d,0x332b23]
    const start=batch.count, p=v()
    const yaw=random()*turn
    for(let i=0;i<n;i++) {
      const a=yaw+(i+random()*.31)*turn/n
      const ca=Math.cos(a), sa=Math.sin(a)
      const w=.81+random()*.34
      const b=(i%2?1:.56)*(.59+random()*.67)
      for(let j=0;j<rings.length;j++) {
        const d=w*r*rings[j]
        p.set(x+shift*raised[j]+ca*d,y+sa*d,z+height*raised[j])
        // Seat each plate at its individual point on the uneven granite.
        // Only the shell's dark basal ring follows the entire chip.
        if(!j) {
          const foot=zAt(p.x,p.y)
          p.z=Math.max(z-r*1.32,Math.min(z-.002,foot-.003))
        }
        batch.vertex(p,shade[j],b,chalk,j/rings.length,i/n)
      }
    }
    for(let i=0;i<n;i++) for(let j=0;j<rings.length-1;j++) {
      const a=start+i*rings.length+j, b=start+((i+1)%n)*rings.length+j
      batch.quad(a,b,a+1,b+1)
    }
  }
  // Accretions gather at the foot of the jamb, below the dripping wrack
  // and in the wet return of each tread. Leave clean areas between them.
  const sites=[
    [-.787,2.683,.22,.17,34],[-.741,2.879,.23,.19,23],[-.876,3.12,.11,.12,14],
    [-1.134,2.965,.251,.18,32],[-1.041,3.357,.213,.12,17],[-1.24,3.616,.19,.19,12],
    [.712,2.643,.246,.166,29],[.849,2.878,.136,.25,23],[.881,3.157,.095,.165,11],
    [-.785,2.397,.237,.082,18],[-.793,2.214,.392,.103,21],[-.765,2.004,.357,.135,32],
    [-.501,1.993,.27,.096,23],[-.435,1.772,.2,.114,14],[-1.19,2.013,.303,.222,24],
    [.780,1.818,.227,.13,10],[-.063,2.21,.18,.12,6],
  ]
  for(const [cx,cy,dx,dy,count] of sites) {
    const occupied:Vector3[]=[]
    for(let i=0;i<count;i++) {
      const x=cx+dx*(random()-.5), y=cy+dy*(random()-.5), z=zAt(x,y)
      const hero=i<count*.32, r=hero?.014+random()*.019:.0045+random()*.008
      if(z<0||Math.abs(z-zAt(x+r*.53,y))>.022)continue
      if(occupied.some(p=>(x-p.x)**2+(y-p.y)**2<(.79*(r+p.z))**2))continue
      occupied.push(v(x,y,r))
      if(!low||hero||i%2===0)shell(x,y,z,r,hero)
    }
  }
  // Mussels cluster beneath the pale acorn barnacles, filling the shade
  // along the seams. Set their broad ends at different angles to the light.
  const cracks=[
    [-.801,2.599,.274,.078],[-.944,2.87,.271,.061],[-1.181,3.047,.27,.081],
    [.776,2.586,.245,.076],[.838,2.89,.127,.086],[-.737,2.173,.306,.092],
    [-.518,1.975,.379,.127],[-.403,1.778,.227,.107],[-1.205,2.027,.297,.158],
  ]
  for(const [cx,cy,dx,dy] of cracks) {
    for(let i=0;i<16;i++) {
      const x=cx+dx*(random()-.5),y=cy+dy*(random()-.5),z=zAt(x,y)
      const s=.009+random()**1.6*.021, ang=(random()-.6)*s*1.8
      if(z<.016||low&&i>9)continue
      const color=i%3?0x342d27:0x1b2233
      batch.bead(v(x,y,z-.003),v(s*.69,s*1.1,s*.78),color,chalk,low?4:5,3,ang)
    }
  }
}

function bladderwrack(b:Batch,low:boolean,zAt:Surface,top:Surface,rail:Vector3[],skirt:Skirt) {
  const colors=[0x615923,0x6d511c,0x42471a,0x605221,0x413416,0x674d19,0x80672b,0x383819]
  const random=sequence(514414)

  // When a blade meets the edge of a tread, it can curl over its nose or
  // lie on top. Use the nearer face and relax towards adjacent points. This
  // keeps a thin strand from climbing a whole step at a worn corner.
  function drape(p:Vector3,root:boolean,settle=false) {
    const face=zAt(p.x,p.y)
    const crown=top(p.x,p.z)
    const wall=p.y>2.567
    if(root) {
      if(!wall && Math.abs(crown-p.y)<.045)p.y=top(p.x,p.z,p)-.001
      else if(face>-.08)p.z=zAt(p.x,p.y,p)-.001
      return
    }
    const dz=face+.009-p.z,dy=crown+.008-p.y
    // Damp blades cling to a nearby face. Ease off across the tread
    // nose so a strand spanning a hollow still curves over the lip.
    if(settle) {
      if(!wall && dy<0 && dy>-.095)p.y+=dy*(1+dy/.095)*.87
      else if(dz<0 && dz>-.063)p.z+=dz*(1+dz/.063)*.71
    }
    if(wall||p.z<.11){
      if(dz>0)p.z+=dz
    } else if(dy>0&&dz>0) {
      if(dz<dy)p.z+=dz
      else p.y+=dy
    }
  }
  function tuft(guide:Vector3[],count:number,spread:number,contact=true) {
    const curve=new CatmullRomCurve3(guide), midpoint=v()
    const steps=low?13:21
    const strands=low?Math.ceil(count*.65):count
    for(let j=0;j<strands;j++) {
      const tone=colors[Math.floor(random()*colors.length)]
      const width=.009+.014*random(), phi=random()*turn
      const twist=2.5+random()*(contact?4.6:6.4), dir=2*random()-1
      const span=(j===0?1:.42+.58*random()**.51)
      const shift=(j/strands-.5)*spread
      const arc=(t:number)=>{
        const p=curve.getPoint(t*span)
        p.x+=shift*(.46+.54*t)+.023*Math.sin(t*11+phi)+.062*dir*t
        p.y+=.014*dir*Math.sin(t*12)-.035*t
        p.z+=.022*Math.sin(t*11-phi)+.028*dir
        if(contact) {
          // A strand drifts sideways as it crosses the step. Let the
          // ends part under their own weight, keeping the root pinned.
          p.x+=t*(.04*dir+.024*Math.sin(t*6+phi))
          p.y-=t*t*(.012+.023*dir)
          drape(p,t===0,true)
        }
        else if(t===0) {
          // The right tuft hangs from the repaired side of the pot.
          // The lower tuft is trapped beneath the lead float.
          if(p.y>2.3){
            const u=(p.x-rail[0].x)/(rail[1].x-rail[0].x)
            const i=Math.max(0,Math.min(rail.length-2,Math.floor(u)))
            p.lerpVectors(rail[i],rail[i+1],u-i)
          }else {
            p.z+=.038
            p.y=top(p.x,p.z,p)-.001
          }
        }
        if(!contact)skirt(p)
        return p
      }
      const branch=random()<.54
      const pods=random()<.48
      const spine=Array.from({length:steps+1},(_,i)=>arc(i/steps))
      for(let pass=0;pass<3;pass++)for(let i=1;i<steps;i++) {
        const p=spine[i]
        p.lerp(midpoint.copy(spine[i-1]).lerp(spine[i+1],.5),.48)
        if(contact || p.y<2.05)drape(p,false)
        if(!contact)skirt(p)
      }
      // Paired air vesicles grow out of the broad blade at the fork.
      const node=pods?Math.round(steps*(.35+random()*.28)):-1
      const podRadius=pods?.007+random()*.005:0
      let left:Vector3|undefined,right:Vector3|undefined,stem:Vector3|undefined
      for(let fork=0;fork<=(branch?1:0);fork++) {
        const start=fork?Math.ceil(steps*(contact?.64+.08*dir:.56)):0
        const points=fork?spine.slice(start).map((point,i)=>{
          if(i===0)return point
          const s=i/(steps-start), p=point.clone()
          p.x+=((dir<0?-1:1)*.045+.058*dir)*s
          p.y-=s*(.009+s*.031)
          p.z+=s*(.035+.022*Math.cos(phi))
          if(contact||p.y<2.05)drape(p,false,contact)
          if(!contact)skirt(p)
          return p
        }):spine
        // Carry the local axis round each bend and roll the whole blade.
        // Projecting keeps the full width when the tip rolls sideways.
        const side=v(1,0,0), tangent=v(), axis=v(), normal=v(), l=v(), r=v(), mid=v()
        for(let i=0;i<points.length;i++) {
          const t=(i+start)/steps, f=i/(points.length-1), p=points[i]
          tangent.subVectors(points[Math.min(points.length-1,i+1)],points[Math.max(0,i-1)]).normalize()
          if(Math.abs(tangent.dot(side))>.995) Math.abs(tangent.z)<.8?side.set(0,0,1):side.set(0,1,0)
          side.addScaledVector(tangent,-side.dot(tangent)).normalize()
          const phase=phi+twist*t+.38*Math.sin(t*9+phi)+fork*f*(contact?1.25:1.9)
          axis.copy(side).applyAxisAngle(tangent,phase)
          normal.crossVectors(axis,tangent).normalize()
          const lobe=.9+.14*Math.sin(t*26+phi)+.12*Math.cos(t*39+phase)
          const tip=.13+.88*Math.sin(Math.PI*(.09+f*.9))**.6
          const w=width*(fork?.7:1)*tip*lobe+(!fork&&i===node?.38*podRadius:0)
          const ao=(.47+.53*Math.sin(Math.PI*(.7*t+.04)))*(.74+(j/strands)*.49)
          l.copy(p).addScaledVector(axis,-w)
          r.copy(p).addScaledVector(axis,w*(.95+.11*Math.sin(37*t+phi)))
          mid.copy(p).addScaledVector(normal,i ? .35*w*Math.sin(phase+1.1) : 0)
          // Flatten just the rolled margins under the wet blade. Lift
          // only within a blade width, never up a neighbouring riser.
          if(contact && i) {
            if(p.y>2.567 || p.z<.11) {
              const face=zAt(p.x,p.y)+.002
              l.z=Math.max(l.z,face)
              r.z=Math.max(r.z,face)
            } else {
              const floor=top(p.x,p.z)+.002
              if(floor<=p.y) {
                l.y=Math.max(l.y,floor)
                r.y=Math.max(r.y,floor)
              }
            }
          }
          const id=b.vertex(l,tone,ao*.81,weed,t,-1)
          b.vertex(mid,tone,ao,weed,t,0)
          b.vertex(r,tone,ao*.94,weed,t,1)
          if(i>0) {
            b.quad(id-3,id-2,id,id+1)
            b.quad(id-2,id-1,id+1,id+2)
          }
          if(!fork&&i===node) {
            left=l.clone().lerp(mid,.42)
            right=r.clone().lerp(mid,.42)
            stem=tangent.clone()
          }
        }
      }
      if(left&&right&&stem) {
        const r=podRadius
        for(const p of [left,right])b.bead(p,v(r,r*1.55,r),tone,weed+.25,low?5:7,low?3:4,0,stem)
      }
    }
  }
  // A handful caught on the impost. Most of the wrack is trapped beneath
  // the jamb, or carried back along the step risers by the last spring tide.
  tuft([v(-.954,4.386,.061),v(-.958,4.276,.123),v(-.923,4.055,.098),v(-.955,3.871,.081)],6,.073)
  tuft([v(-.92,3.143,.054),v(-.944,2.863,.15),v(-.961,2.57,.154),v(-.997,2.563,.374),v(-1.045,2.389,.393),v(-1.114,2.165,.481)],19,.123)
  tuft([v(-.763,2.902,.07),v(-.749,2.735,.14),v(-.73,2.59,.19),v(-.774,2.528,.35),v(-.849,2.348,.458)],10,.096)
  tuft([v(.875,3.283,.052),v(.911,3.082,.133),v(.925,2.794,.122),v(.978,2.55,.126),v(1,2.341,.211)],13,.14)
  tuft([v(-.998,2.34,.335),v(-1.05,2.241,.405),v(-1.093,2.243,.647),v(-1.134,2.108,.752),v(-1.211,1.787,.789)],18,.182)
  tuft([v(-.987,2.212,.695),v(-.924,2.108,.713),v(-.911,2.097,.812),v(-.89,2.006,.856),v(-.946,1.927,.89)],11,.122)
  tuft([v(1.438,2.525,.429),v(1.479,2.472,.566),v(1.541,2.323,.665),v(1.625,2.054,.719),v(1.617,1.946,.866),v(1.705,1.838,.986)],15,.136,false)
  tuft([v(1.152,1.924,.706),v(1.150,1.928,.896),v(1.145,1.884,.973),v(1.086,1.69,1.04)],8,.098,false)
}

export function addWrack(entrance:Group,low:boolean,top:Surface,rail:Vector3[],skirt:Skirt) {
  // The highest tuft starts at 4.39 m. The reduced face chart reaches
  // 4.69 m and keeps the same grid origin, spacing and contact samples.
  const surface=survey(entrance,false,true)
  const strand=new Batch(low), shell=new Batch(low)
  shells(shell,low,surface)
  bladderwrack(strand,low,surface,top,rail,skirt)
  return {strand,shell}
}
