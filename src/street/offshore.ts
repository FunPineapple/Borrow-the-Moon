import { roadX } from '../layout'
import type { StoneBatch } from './ashlar'

export type PierStone = 'head'|'wedge'|'bed'|'seat'|'tread'

/** Reuse the four weathered rows. Add a broken arris on both tiers and a
 * split face between the beds on high. All heights follow the local slope,
 * including the corners of the narrow steps on the southern flight. */
export function dressPier(batch:StoneBatch,cuts:number[],section:[number,number][],low:boolean,
    z:number,kind:PierStone,centre:number,id:number,bottom:number,top:number,bevel:number,grade:number){
  const {positions:p,colors:c,indices}=batch
  const n=section.length, base=p.length/3
  const cx=roadX(z)+centre
  const wedge=kind==='wedge', head=kind==='head', tread=kind==='tread'
  const bed=kind==='bed'
  const walking=tread||head
  // On narrow steps the most eroded notch can turn back past the
  // neighbouring spoke. Ease that station towards its previous neighbour,
  // staying inside the measured outline and retaining the opposite tip.
  if(tread){
    const area=(i:number,j:number)=>(section[i][0]-cx)*(section[j][1]-z)-
      (section[i][1]-z)*(section[j][0]-cx)
    for(let i=0;i<n;i++){
      const prev=(i+n-1)%n,next=(i+1)%n
      const a=area(i,next)
      if(a>.00032)continue
      const t=Math.min(.55,(.00046-a)/Math.max(.0001,area(prev,next)-a))
      const s=section[i],r=section[prev]
      s[0]+=(r[0]-s[0])*t
      s[1]+=(r[1]-s[1])*t
    }
  }
  // The long inclined bed must sit below the *back* of each level tread.
  // Extend the tread down to retain its original bearing at the nose.
  if(z===-16){
    if(bed)top-=.024
    if(tread)bottom-=.024
  }
  const salt=Math.imul(101*z+id,0x9e3779b1)>>>0
  const key=.07+.86*salt/4294967296
  let seed=salt
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const rows=low?[0,1,2,4,3]:[0,1,5,2,4,3]
  p.length=c.length=3*(base+rows.length*n)
  for(let i=0;i<n;i++){
    let [x,at]=section[i]
    const u=x-roadX(at)-centre, d=at-z
    // Leave a full shoulder under the grip feet and the mooring flange.
    // The hanging warp crosses the opposite, nearly square return.
    const socket=head && z!==-31 && d<-.27
    const warp=head && z===-46 && u>.34 && Math.abs(d+.1)<.18
    if(socket){
      const back=z===-46?.408:.373
      at=z+Math.min(d,-back+.006*rand())
      x=roadX(at)+centre+u
    }
    const radius=Math.hypot(x-cx,at-z)
    const end=wedge&&(i===1||i===n-1)
    const narrow=socket||warp
    const face=tread?Math.max(0,(Math.abs(d)-.203)/.147):0
    // A flake can take much of one outside corner, leaving a rounded
    // shoulder towards the walking line. Turns change between stones.
    const exposed=narrow?0:face*(.54+.46*Math.sin(2.83*id+1.48*Math.sign(d)))*
      (.76+.24*Math.sin(u*31+d*17+key*23))
    const shell=narrow?0:Math.min(1,rand()**5+.53*face*rand()+(end?.3:0))
    const lip=narrow?.009:bevel*(.58+.76*rand())+.023*shell+.048*exposed
    const bite=narrow?.012:Math.min(.076,bevel*(.76+.84*rand())+.036*shell+.039*exposed)
    const foot=bevel*(.64+.54*rand())
    const heel=tread && u>0 ? Math.min(1,u*11):0
    const shadow=1-.53*heel
    const grain=walking?.915+.11*rand():.94+.15*rand()
    // Every station follows one ray. Even the deepest nick leaves the
    // polished centre of the tread, and the narrow waist of each header.
    function station(row:number,inset:number,y:number,shade:number,rim:number,source=row){
      const v=base+n*row+i, a=v*3
      const ratio=1-Math.min(.43,inset/radius)
      const px=cx+(x-cx)*ratio,pz=z+(at-z)*ratio
      p[a]=px
      p[a+1]=y+grade*(px-roadX(pz)-centre)
      p[a+2]=pz
      const from=3*(base+n*source+i)
      for(let j=0;j<3;j++)c[a+j]=c[from+j]*shade*grain
      cuts.push(v,rim,key,walking?(row===3?.18:row===4?.34:.51):.51)
    }
    // Make the dark return at a vertical joint narrow. A worn nose
    // catches sky between it and the shallow dish on the landing.
    station(0,foot,bottom+.003*rand(),.83,.27)
    station(1,.002+.005*rand(),bottom+foot,.88-.16*shell,.48)
    if(!low)station(5,.006*rand()+.006*shell+.01*exposed,bottom+(top-bottom)*(.34+.21*rand()),
      end?.72:1.04-.16*shell,.65,2)
    station(4,lip*(.29+.32*rand()),top-bite*(.29+.18*rand()),
      shadow*((walking?1.10:1.26)+.15*rand()-.17*shell),.62,2)
    station(2,.001+.006*shell+.017*exposed,top-bite,shadow*(end?.73:1.05-.3*shell),.58)
    station(3,lip,top+(rand()-.62)*.006-.008*exposed,shadow*(wedge?.77:walking?1:1.12),.83)
  }
  for(let j=1;j<rows.length;j++){
    const a=base+n*rows[j-1], b=base+n*rows[j]
    for(let i=0;i<n;i++){
      const next=(i+1)%n
      indices.push(a+i,b+i,b+next,b+next,a+next,a+i)
    }
  }
  const last=base+3*n
  if(wedge){
    // Each wedge already starts at the inner point of its arc.
    for(let i=1;i<n-1;i++)indices.push(last,last+i+1,last+i,base,base+i,base+i+1)
    return
  }
  // A fan from an outside corner crosses concave chips along the edge.
  // Close both sides from an interior bearing instead.
  const hub=p.length/3
  p.push(cx,bottom,z,cx,top,z)
  for(const start of [base,last])for(let j=0;j<3;j++){
    let sum=0
    for(let i=0;i<n;i++)sum+=c[3*(start+i)+j]
    c.push(sum/n*(tread&&start===last?1.33:1))
  }
  cuts.push(hub,.28,key,.51,hub+1,.91,key,walking?.18:.51)
  let crown=last
  if(head&&z!==-31){
    // Two bands of stone around the embedded iron receive its close
    // shadow. Keep the world-space radii of the actual circular feet.
    const rear=z-(z===-16?.282:.27), axis=roadX(rear)
    function contact(v:number){
      const x=p[3*v]-axis, d=p[3*v+2]-rear
      const gap=z===-16?Math.hypot(Math.min(Math.abs(x-1.99),Math.abs(x-2.52)),d)-.056:
        Math.hypot(x-2.21,d)-.099
      const cover=Math.min(1,Math.max(0,1-gap/.082))
      for(let j=0;j<3;j++)c[3*v+j]*=1-(.62+j*.047)*cover**2
    }
    for(const t of [.78,.56]){
      const ring=p.length/3
      for(let i=0;i<n;i++){
        const v=last+i,next=(i+1)%n
        for(let j=0;j<3;j++){
          const a=3*v+j,b=3*(hub+1)+j
          p.push(p[b]+t*(p[a]-p[b]))
          c.push(c[b]+t*(c[a]-c[b]))
        }
        contact(ring+i)
        cuts.push(ring+i,.86,key,.18)
        indices.push(crown+i,ring+i,ring+next,ring+next,crown+next,crown+i)
      }
      crown=ring
    }
    for(let i=0;i<n;i++)contact(last+i)
  }
  for(let i=0;i<n;i++){
    const next=(i+1)%n
    indices.push(hub,base+i,base+next,hub+1,crown+next,crown+i)
  }
}
