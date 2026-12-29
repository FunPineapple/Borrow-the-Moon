import { Color } from 'three'
import type { Batch, Point } from '../batch'
import { paving } from './drains'

// Changes to the gauge of the courses in metres. The last two
// repairs by No. 13 move the pointing out from under Pip's hind feet.
const narrow=[0,.048,-.034,-.026,.039,-.057,.022,-.042,-.024,.071,-.035,.041,-.029,.033,-.045,0]
const wide=[0,.031,-.044,.036,-.037,.044,-.043,.046,-.026,0]
const gritstone=new Color(0x817d79)
const soil=new Color(0x686154)
const clamp=(x:number)=>Math.max(0,Math.min(1,x))
function along(a:Point,d:Point,t:number):Point {
  return [a[0]+t*(d[0]-a[0]),a[1]+t*(d[1]-a[1]),a[2]+t*(d[2]-a[2])]
}

/** Repointed joints sit at least 2 mm below the lowest flag. A shallow
 * bed keeps the dark wall of each slab from showing down to the rock. */
export function marketMortar(b:Batch,shade:(x:number,z:number)=>number){
  const joint=(x:number,z:number):Point=>[x,4.0555,z]
  const tint=(x:number,z:number)=>shade(x,z)*(.88+.12*Math.sin(5.8*x+2.1*z))
  for(let i=0;i<6;i++)for(let j=0;j<4;j++){
    const l=10.22+1.43*i,r=l+1.43,u=-73.058-1.398*j,v=u-1.398
    paving(b,[joint(l,u),joint(r,u),joint(r,v),joint(l,v)],0x9b9184,
      [tint(l,u),tint(r,u),tint(r,v),tint(l,v)])
  }
}

/** The flags above the last flight are dry. Long use has dressed the
 * ridges level on the way to the door. The less trodden ends of the
 * slabs still tip towards the gutter and show broken, pale shoulders. */
export function arrivalFlag(b:Batch,l:number,r:number,front:number,back:number,
    row:number,t:number,col:number,shade:(x:number,z:number)=>number){
  const course=b.low?wide:narrow
  const centre=(l+r)*.5,base=centre*36.8+row*43.7
  const side=(x:number)=>clamp(Math.min(x-10.78,18.28-x)*.44)
  const wear=clamp((Math.abs(centre-14.48)-.51)*1.55)
  const color=new Color(col).lerp(gritstone,.54*side(centre))
  const top:Point[]=[],rim:Point[]=[],gain:number[]=[]
  for(let i=0;i<4;i++){
    const x=i===0||i===3?l:r, near=i<2, sx=x===l?1:-1,sz=near?-1:1
    // Adjacent blocks use the same slanted joint. Preserve the course
    // ends and heights in the narrow strip that carries the paws.
    const wave=side(x),out=wave*clamp((Math.abs(x-14.48)-.4)*1.8)
    const u=x+.044*sz*out*Math.sin(21*x+14*row)
    const v=(near?front:back)+wave*course[near?row:row+1]
    const n=Math.sin(base+17.2*i),q=Math.cos(1.2*base+24.7*i)
    const split=.006+.002*n+out*(.0006+.0045*Math.max(0,q)**6)
    const zCut=near?split:.005+.001*q
    const y=t+wear*wave*(.5*(4.062-t)+.0014*n+.00075*q)
    top.push([u+sx*split,y,v+sz*zCut])
    rim.push([u+sx*.0024,4.049,v+sz*.0023])
    const drain=Math.max(0,1-Math.abs(u-16.63)*1.48)*clamp(-v-76.87)
    gain.push(shade(u,v)*(.952+.13*q+.04*n-.32*drain))
  }
  // A split across the grain usually leaves one projecting toe. Cut
  // some of the exposed corners back to the mortar, with roughly half
  // the loss at the foot of the stone. Keep the two paths to the door.
  const end=top.slice(),foot=rim.slice()
  const sideKey=Math.sin(4.91*base), age=.5+.5*Math.sin(7.92*base)
  const corner=(Math.floor(18.4*l)+row+Number(sideKey>.55))&3
  const x=top[corner][0], z=top[corner][2]
  const clear=Math.min(Math.abs(x-14.51),Math.abs(x-15.34))
  const split=age>(b.low?.39:.59) && x>10.48 && x<18.25 && clear>.235 && z< -74.76 && z> -78.32
  if(split) {
    const i=corner, h=(i+3)%4, j=(i+1)%4, s=gain[i]
    // Some cracks run along the bedding and others turn abruptly
    // across it. The short side may be on either edge of the slab.
    const grain=.5+.5*Math.cos(3.77*base)
    const run=(.023+.079*grain*grain+.012*age)/(r-l)
    const span=(.012+.016*age+.052*(1-grain)**2)/(front-back)
    const u=i%2?run:span, v=i%2?span:run
    const p=along(top[i],top[h],u),q=along(top[i],top[j],v)
    const a=along(rim[i],rim[h],.51*u),d=along(rim[i],rim[j],.43*v)
    const tip=.47+.21*Math.cos(12*base)
    const e=along(along(p,q,tip),top[i],.24+.13*sideKey)
    const c=along(along(a,d,tip),rim[i],.29+.11*sideKey)
    e[1]-=.0015*age
    // Grit collects in the cut below the walking face, most heavily
    // beside the cask and the planter.
    const garden=Math.min(Math.hypot(x-11.46,z+75.62),Math.hypot(x-17.65,z+76.5))
    const edge=color.clone().lerp(soil,.19+.44*clamp(1.33-garden))
    paving(b,[top[h],p,e,q],color,[gain[h],s,s*.92,s])
    paving(b,[a,c,e,p],edge,[s*.51,s*.4,s*.94,s*1.15])
    paving(b,[c,d,q,e],edge,[s*.48,s*.64,s*1.17,s*1.05])
    end[i]=p;foot[i]=a
    top[i]=q;rim[i]=d
  }
  paving(b,top,color,gain)
  // The camera approaches from the south. Keep the two short end
  // bevels in the walking lane, and the visible end beyond either side.
  for(let i=0;i<4;i++){
    const j=(i+1)%4,a=gain[i],c=gain[j]
    const hidden=i===2||i===1&&centre>15.83||i===3&&centre<13.13
    if(hidden&&(!split||i!==corner&&j!==corner))continue
    paving(b,[rim[i],foot[j],end[j],top[i]],color,[a*.72,c*.78,c*1.26,a*1.14])
  }
}
