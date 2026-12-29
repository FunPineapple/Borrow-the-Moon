import { Color } from 'three'

interface Bed {
  positions: Float64Array
  vertex(x:number,y:number,z:number,nx:number,ny:number,nz:number,
    color:Color,light:number,edge?:number):number
  face(a:number,b:number,c:number):void
}

/** The stranded star shares the street's material and shadow pass. Its
 * outline follows the actual triangulated curb, including the hollows
 * between the raised centre and the broken edge. */
export function ochreStar(m:Bed,x:number,z:number,support:(x:number,z:number)=>number,
    low:boolean,random:()=>number) {
  // Spend the same 40 angle and 10 tip samples as the original outline.
  // Only the mottling uses this stream, so both tiers leave it in sync.
  const flecks=Array.from({length:50},random)
  const side=new Color(0x834544), ridge=new Color(0xb16855), ochre=new Color(0xa05549)
  const chalk=new Color(0xe1ac94), bleached=new Color(0xce977c), faded=new Color(0xc2896f)
  const {sin,cos,PI,sqrt}=Math
  const heading=.41, spread=2*PI/5, radius=.0305, root=radius*cos(.5*spread)
  const corner=radius*sin(.5*spread), divisions=low?4:6
  // On low the longer spans cross more of the curb's little ridges.
  const seat=low?.0032:.002
  const center=m.vertex(x,support(x,z)+.024,z,.05,1,-.07,bleached,.99)
  const web:number[]=[], disc:number[]=[]

  // Replace a patch of skin with a small calcite spine. Its foot is
  // inset in the same triangle, so there are no loose or hidden shells.
  function spine(a:number,b:number,c:number) {
    const p=m.positions
    const mid=(d:number)=>(p[3*a+d]+p[3*b+d]+p[3*c+d])/3
    const u=mid(0),v=mid(1),w=mid(2)
    const tip=m.vertex(u,v+.0024,w,0,1,0,chalk,.95)
    const foot=(i:number)=>{
      const dx=p[3*i]-u,dz=p[3*i+2]-w
      return m.vertex(u+.42*dx,v+.42*(p[3*i+1]-v),w+.42*dz,dx,.007,dz,ridge,.91)
    }
    const l=foot(a),r=foot(b),s=foot(c)
    function wall(i:number,j:number,k:number,h:number) {
      m.face(i,j,h)
      m.face(i,h,k)
      m.face(k,h,tip)
    }
    wall(a,b,l,r)
    wall(b,c,r,s)
    wall(c,a,s,l)
  }

  // Each arm starts at one edge of a pentagon. Neighbours share the
  // low point of their web. Their reach, outer hook and bend vary in cm.
  const poses=[[10.1,.7,-.48],[8.5,-1.8,-.4],[9.6,1.3,1.2],[9.8,-1.4,.61],[8.6,.7,-.8]]
  for(let i=0;i<5;i++) {
    const a=heading+spread*(i-.5),dx=sin(a),dz=cos(a)
    const u=x+dx*radius,w=z+dz*radius
    web.push(m.vertex(u,support(u,w)-seat,w,dx,.14,dz,side,.39,.19))
  }
  for(let i=0;i<5;i++) {
    const a=heading+spread*i,dx=sin(a),dz=cos(a)
    const [length,hook,bend]=poses[i],run=.01*length-root
    let prev:number[]=[]
    for(let j=0;j<=divisions;j++) {
      const t=j/(divisions+.65),d=root+run*t
      const offset=.01*t*(hook*t+4*bend*(1-t))
      const slope=.01*(2*t*hook+4*bend*(1-2*t))/run
      const width=corner*sqrt(1-t)*(1+.052*sin(14*t+3*i)*t)
      const row:number[]=[]
      for(let k=0;k<=4;k++) {
        const foot=k===0||k===4
        if(!j&&foot) row.push(web[(i+(k===4?1:0))%5])
        else {
          const r=k===0?-1:k===1?-.73:k===2?0:k===3?.73:1
          const level=foot?0:k===2?1:.68
          const across=offset+width*r
          const u=x+d*dx+across*dz,w=z+d*dz-across*dx
          const spot=flecks[10*i+(j*3+k)%10]
          const h=foot?-seat:width*level*(.86+.14*spot)
          const tilt=.12+.16*t-slope*r
          // A pale interrupted file along two margins and scattered
          // worn plates over the spine of each ochre arm.
          const margin=(i===1&&k===3||i===3&&k===1)&&j>0
          const worn=k===2&&spot>.49||margin&&spot>.36
          const tone=foot?side:worn?faded:k===2||spot>.75?ridge:ochre
          row.push(m.vertex(u,support(u,w)+h,w,dx*tilt+dz*r,level+.15,dz*tilt-dx*r,
            tone,foot?.31:.72+.29*spot,foot?.19:.92))
        }
        if(!j) {
          if(k<4)disc.push(row[k])
        }else if(k) {
          const fleck=(low?j===2:j%2===1)&&k===2+(i+j)%2
          if(fleck)spine(prev[k-1],row[k-1],row[k])
          else m.face(prev[k-1],row[k-1],row[k])
          m.face(prev[k-1],row[k],prev[k])
        }
      }
      prev=row
    }
    const u=x+.01*(dx*length+dz*hook),w=z+.01*(dz*length-dx*hook)
    const tip=m.vertex(u,support(u,w)-seat,w,dx,.44,dz,side,.52,.31)
    for(let k=1;k<=4;k++)m.face(prev[k-1],tip,prev[k])
  }

  // The inner disc has a low, uneven crown and one off-centre plate.
  const pad=low?disc:disc.map((id,i)=>{
    const r=.52+.086*flecks[i]
    const dx=(m.positions[id*3]-x)*r,dz=(m.positions[id*3+2]-z)*r
    const h=.017+.004*sin((i%4)*PI/4)+.001*flecks[i+10]
    const tone=flecks[i+10]>.79?bleached:i%4===0?ochre:ridge
    return m.vertex(x+dx,support(x+dx,z+dz)+h,z+dz,dx,.059,dz,tone,.84+.22*flecks[i+20])
  })
  for(let i=0;i<disc.length;i++) {
    const j=(i+1)%disc.length
    if(!low) {
      m.face(pad[i],disc[i],disc[j])
      m.face(pad[i],disc[j],pad[j])
    }
    if(i===6)spine(center,pad[i],pad[j])
    else m.face(center,pad[i],pad[j])
  }
}
