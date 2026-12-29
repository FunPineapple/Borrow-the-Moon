import { roadWidth, roadX } from '../layout'
import type { ApronSurvey } from './apronSurvey'

// Centres between the inner faces of the curbs. One row straddles
// the transverse joint at z = -5, at the bottom of the approach.
export const NX=20, NZ=35, Z0=-6.625, DZ=.125, CUTS=32
const N=NX*NZ, gravity=9.81
const joined=1.18, clock=7.5
const {min,max,abs,sqrt}=Math

function ramp(t:number){
  return t<=0?0:t>=1?1:t*t*(3-2*t)
}

// Local inertial discharge per metre of face. Reconstruct both columns
// above the higher stone. A dry step cannot draw water over its top.
// Spending at most a quarter of the donor's accessible depth per face
// leaves the whole update positive, including at an isolated wet cell.
function face(q:number,y:number,h:number,b:number,k:number,dt:number,span:number){
  if(!h && !k)return 0
  const a=max(0,h-max(0,b-y)), c=max(0,k-max(0,y-b))
  const head=max(a,c)
  if(!head)return 0
  const pressure=gravity*min(.36,head)*(a-c)/span
  const drag=.66+.034*abs(q)/max(.000004,head*head)
  q=(q+pressure*dt)/(1+dt*drag)
  const donor=q>0?a:c
  const limit=donor*min(.248*span/dt,1.38*sqrt(gravity*donor))
  return max(-limit,min(limit,q))
}

// Integrate free and submerged strips of the crossing separately.
// Width comes from the measured open fraction of the face. A narrow
// joint therefore feeds a trickle before a worn curb carries a sheet.
function inlet(edge:Float32Array,row:number,sea:number,bed:number,h:number,dt:number,dx:number){
  const stage=bed+h, up=max(sea,stage), down=min(sea,stage)
  const diff=up-down
  if(!diff || up<=bed)return 0
  let sum=0
  for(let i=row*CUTS,end=i+CUTS;i<end;i++){
    const head=up-max(edge[i],bed)
    if(head<=0)continue
    const free=min(head,diff)
    sum+=sqrt(free)*(head-free/3)
  }
  const rate=.68*sqrt(2*gravity)*sum/CUTS
  const limit=.248*dx/dt*min(up-bed,diff)
  return (sea>stage?1:-1)*min(rate,limit)
}

/** A render-side control volume on the paving. The harbor supplies
 * boundary heads only. Neither a visual wave nor a render pass changes
 * storage. The OpenGL surface can rejoin the harbor when fully drowned. */
export class Runlet {
  readonly depth=new Float64Array(N)
  readonly vx=new Float32Array(N)
  readonly vz=new Float32Array(N)
  active=false
  weight=0

  // Positive x points east, positive z shoreward. qx and qz are the
  // outgoing faces toward increasing indices, shared with the next cell.
  private readonly qx=new Float64Array(N)
  private readonly qz=new Float64Array(N)
  private readonly left=new Float64Array(NZ)
  private readonly dx=new Float64Array(NZ)
  private readonly span=new Float64Array(NZ)
  private readonly shear=new Float32Array(N)
  private volume=0
  private initial=0
  private west=0
  private east=0
  private seepage=0
  private merged=0
  private full=0
  private readonly sill:number

  constructor(readonly survey:ApronSurvey){
    let sill=Infinity
    for(let r=0;r<NZ;++r){
      const z=Z0+DZ*r, a=z-DZ*.5, b=z+DZ*.5
      const bend=(roadX(b)-roadX(a))/DZ
      const flare=(roadWidth(b)-roadWidth(a))/DZ
      this.dx[r]=(roadWidth(z)-.53)/NX
      this.span[r]=(roadWidth(b)-.53)/NX
      for(let c=0;c<NX;c++)this.shear[r*NX+c]=bend+flare*((c+.5)/NX-.5)
      // A dry row cannot take water until both the measured lip and
      // the first strip of paving behind it lie below the donor.
      const a0=survey.bed[r*NX], a1=survey.bed[r*NX+NX-1]
      for(let i=r*CUTS,end=i+CUTS;i<end;i++){
        sill=min(sill,max(survey.west[i],a0),max(survey.east[i],a1))
      }
    }
    this.sill=sill
  }

  private settle(sea:number){
    let volume=0
    this.qx.fill(0)
    this.qz.fill(0)
    this.vx.fill(0)
    this.vz.fill(0)
    for(let r=0,i=0;r<NZ;r++){
      const area=this.dx[r]*DZ
      for(let c=0;c<NX;c++,i++){
        this.depth[i]=max(0,sea-this.survey.bed[i])
        volume+=this.depth[i]*area
      }
    }
    this.merged+=volume-this.volume
    this.volume=volume
    this.full=sea
  }

  reset(sea:number){
    this.settle(sea>=joined?sea:0)
    this.initial=this.volume
    this.west=this.east=this.seepage=this.merged=0
    this.blend(sea)
  }

  private blend(sea:number){
    const live=max(ramp((sea-.80)/.05),ramp(this.volume/.001))
    this.weight=live*ramp((joined-sea)/.107)
    this.active=this.weight>0
  }

  step(dt:number,sea:number,west:number,east:number){
    if(!(dt>0) || !Number.isFinite(dt+sea+west+east))return
    // At full cover hand storage back to the open reach. Account for
    // that exchange separately from every measured curb crossing.
    if(sea>=joined){
      if(this.full!==sea)this.settle(sea)
      this.active=false
      this.weight=0
      return
    }
    this.full=0
    if(!this.volume && max(west,east)<=this.sill){
      this.blend(sea)
      return
    }
    // The system ticks at 60 Hz. Bound the work on a long resumed
    // frame. Four pressure steps at the compressed hydraulic clock
    // keep the two-dimensional gravity Courant number below .75.
    dt=min(dt,1/30)
    const count=Math.ceil(240*dt), tick=dt/count
    for(let n=0;n<count;n++)this.advance(tick*clock,west,east,n===count-1)
    this.blend(sea)
  }

  private advance(dt:number,west:number,east:number,last:boolean){
    const {bed,west:w,east:e}=this.survey
    const {qx,qz,left,depth:h,dx,span}=this
    const tide=max(west,east)
    for(let r=0;r<NZ;r++){
      const i=r*NX, end=i+NX-1
      left[r]=inlet(w,r,west,bed[i],h[i],dt,dx[r])
      qx[end]=-inlet(e,r,east,bed[end],h[end],dt,dx[r])
      this.west+=left[r]*DZ*dt
      this.east-=qx[end]*DZ*dt
      for(let j=i;j<end;j++)qx[j]=face(qx[j],bed[j],h[j],bed[j+1],h[j+1],dt,dx[r])
      if(r<NZ-1)for(let j=i;j<=end;j++){
        qz[j]=face(qz[j],bed[j],h[j],bed[j+NX],h[j+NX],dt,DZ)
      }
    }
    let volume=0
    for(let r=0,i=0;r<NZ;r++){
      const area=dx[r]*DZ, before=r?span[r-1]:0
      let prior=left[r]
      for(let c=0;c<NX;c++,i++){
        const up=r?qz[i-NX]:0
        const net=DZ*(prior-qx[i])+before*up-span[r]*qz[i]
        let next=h[i]+net*dt/area
        // Exposed mortar weeps after tidal support drops. Keep a
        // retained hollow until it drains. Never replenish from below.
        if(next>0 && tide<bed[i]){
          const lost=min(next,.038*dt/clock*ramp((bed[i]-tide)/.064))
          next-=lost
          this.seepage+=lost*area
        }
        h[i]=next
        volume+=next*area
        if(last){
          const inv=next>0?.5/max(.004,next):0
          const vz=(up+qz[i])*inv
          this.vx[i]=(prior+qx[i])*inv+vz*this.shear[i]
          this.vz[i]=vz
        }
        prior=qx[i]
      }
    }
    this.volume=volume
  }

  diagnostics(){
    const {volume,initial,west,east,seepage,merged}=this
    const error=volume-initial-west-east+seepage-merged
    return {volume,initial,west,east,seepage,merged,error}
  }
}
