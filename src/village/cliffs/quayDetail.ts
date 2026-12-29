import { oilskins } from './oilskins'
import { windlass } from './windlass'
import { scarf } from './scarf'
import { Color } from 'three'
import type { Batch, Point } from '../batch'
import { thrownPot } from './marketCeramics'
import { blade, blossom, growth, spiral, sprays, stalk } from './botanics'

/** Shore work at the two ends of the quay. Reserve the steps from x13
 * through x17.8 for the returning pair and the view to their doorway. */
export function quayDetail(b:Batch){
  let state=894513
  const rnd=()=>((state=Math.imul(state,1664525)+1013904223|0)>>>0)/4294967296
  const jitter=(r:number)=>r*(rnd()*2-1)
  const {sin,cos,PI}=Math,tau=2*PI
  const low=b.low
  const iron=0x443a3a
  // Narrow catenaries, twine and curved handles. A crossed profile keeps
  // them visible against both the water and the sky from either side.
  function strand(fn:(t:number)=>Point,n:number,r:number,c:number){
    let p=fn(0)
    for(let k=1;k<=n;k++){
      const v=fn(k/n)
      const [x,y,z]=p,[u,a,d]=v
      const dx=u-x,dy=a-y,dz=d-z
      const h=Math.hypot(dx,dz),m=Math.hypot(dx,dy,dz)
      const ux=h>1e-6?dz/h:1,uz=h>1e-6?-dx/h:0
      const vx=dy*uz/m,vy=h/m,vz=-dy*ux/m
      b.quad([x+ux*r,y,z+uz*r],[x-ux*r,y,z-uz*r],[u-ux*r,a,d-uz*r],[u+ux*r,a,d+uz*r],c,'joinery')
      b.quad([x+vx*r,y+vy*r,z+vz*r],[x-vx*r,y-vy*r,z-vz*r],
        [u-vx*r,a-vy*r,d-vz*r],[u+vx*r,a+vy*r,d+vz*r],c,'joinery')
      p=v
    }
  }
  oilskins(b,jitter)
  windlass(b,jitter)

  scarf(b)
  // The previous 25 tassels each scattered their tips in three axes.
  // Advance the original stream so the flowers and debris stay put.
  if(!low)for(let i=0;i<75;i++)rnd()

  const petalGains=Array.from({length:3},(_,j)=>[.62+j*.16,.82+j*.13,.95+j*.13,.78+j*.14])

  // Ivory daisies at the foot, winter heath on the next flag and a
  // cluster of early crocuses by the top of the stairs.
  // Keep the main market seed sequence unchanged when varying the foliage.
  function bucket(x:number,y:number,z:number,scale:number){
    b.push(x,y,z,.12)
    b.scale(scale,scale,scale)
    let flowerSeed=0
    for(let i=0;i<(low?24:64);i++)flowerSeed=(rnd()*4294967296)>>>0
    const random=()=>((flowerSeed=Math.imul(flowerSeed,1664525)+1013904223|0)>>>0)/4294967296
    const vary=(r:number)=>(random()*2-1)*r
    const pick=(palette:number[])=>palette[Math.floor(random()*palette.length)]
    const ochre=scale<.75
    const jar=ochre?0xb46840:x<15?0x667469:0xa45f4c
    const rim=ochre?0xd58a57:x<15?0xb8865b:0xbb7350
    thrownPot(b,jar,rim,scale,x<15&&!ochre)
    if(!low){
      for(let j=0;j<24;j++){
        const a=tau*random(),r=.197*Math.sqrt(random())
        const u=cos(a)*r,v=sin(a)*r,d=.012+random()*.011
        b.tri([u-d,.431,v+.022],[u+d,.432,v],[u,.443+random()*.014,v-.011],
          pick([0x5c4232,0x563f30,0x806042]),'lime')
      }
    }
    if(x<15&&!ochre)strand(t=>[.245*cos(t*PI),.362-.13*sin(t*PI),.264*sin(t*PI)],low?9:18,.008,iron)

    if(x<15&&!ochre) {
      sprays(b,true)
      b.pop()
      return
    }
    const leaves=low?23:43
    const foliage=growth(ochre?71853:8265)
    for(let i=0;i<leaves;i++){
      const a=i*spiral+foliage()*.28,root=.157*Math.sqrt(foliage())
      const base:Point=[sin(a)*root,.424,cos(a)*root]
      const rise=(ochre?.085:.193)+.195*foliage()-.55*root
      const reach=.084+.158*foliage(),width=(ochre?.022:.008)+.014*foliage()
      const color=ochre?[0x668348,0x80964d,0x7c9148]:[0x638160,0x718c57,0x6f985d]
      blade(b,base,a,reach,rise,.053+.054*foliage(),width*(low?1.29:1),foliage()-.5,color[i%3],ochre?undefined:'crocus')
    }
    const heads=growth(ochre?18724:3942)
    if(!ochre) {
      for(let i=0;i<(low?6:9);i++) {
        const a=i*spiral+heads()*.43,r=.061+.143*heads()
        const p:Point=[r*sin(a),.795+.053*heads()-.75*r,r*cos(a)]
        const color=[0xbda8d5,0x9a8ebd,0xe3d5c8,0xaa96c6][i%4]
        stalk(b,[p[0]*.74,.428,p[2]*.74],p,.005,.016,0x7e955b)
        blossom(b,'crocus',p,.044+.011*heads(),a,.087+.51*heads(),i*2.8,1.57+.51*heads(),color)
      }
      b.pop()
      return
    }
    // The lowest crock has ivory daisies. Each bloom is pitched
    // independently, with fluted ray florets around a honey-coloured disc.
    const blooms=low?7:11
    const colors=[0xefdeb9,0xffdfa3,0xf5ebcc,0xeedbc1]
    for(let i=0;i<blooms;i++){
      const a=i*spiral+heads()*.37,outer=Math.sqrt(heads())
      const r=.086+.168*outer
      const h=.442-.137*outer+.094*(heads()-.5)+.042*sin(4.3*i+.72)
      const curve=(t:number):Point=>[(.31+.69*t)*r*sin(a)+.021*sin(t*PI),.424+h*t,
        (.31+.69*t)*r*cos(a)+.024*sin(2.38*t)]
      strand(curve,low?2:5,.0046,0x8d9a45)
      const p=curve(1),rad=(.044+heads()*.019)*(i%5===1?.73:1)
      const yaw=a+1.12*(heads()-.5),pitch=.44+.72*outer+.45*(heads()-.5)+.19*cos(2.15*i)
      const ca=cos(yaw),sa=sin(yaw),ct=cos(pitch),st=sin(pitch)
      const head=(angle:number,f:number,height:number):Point=>{
        const u=rad*f*cos(angle),v=rad*f*sin(angle),t=rad*height
        return [p[0]+ca*u-sa*ct*v+sa*st*t,p[1]+st*v+ct*t,p[2]-sa*u-ca*ct*v+ca*st*t]
      }
      const n=low?7:11,petal=new Color(colors[i%4])
      const disc=head(0,0,.267),under=low?disc:head(0,0,-.239)
      let rim=head(0,.328,.105),back=low?rim:head(0,.339,.107)
      for(let k=0;k<n;k++){
        const start=tau*k/n,end=tau*(k+1)/n
        const edge=head(end,.328,.105)
        b.tri(disc,rim,edge,k%2?0xffb738:0xe69327,'joinery')
        rim=edge
        if(!low){
          const base=head(end,.339,.107)
          b.tri(under,base,back,0xb58742,'joinery')
          back=base
        }
        const f=.98+vary(.145),lift=.097+vary(.19)
        const middle=(start+end)*.5
        if(low){
          b.panel(head(start,.19,.061),head(start+.121,f,lift),head(end-.121,f,lift),head(end,.19,.061),
            petal,[.62,1.11,1.2,.61],'joinery')
          continue
        }
        const stations=[[.22,.143,.067],[.64,.278,.161],[f*.927,.169,lift],[f,.057,lift+.05]]
        // Both halves meet on the same ridge. Their folded rims have a
        // different height on each side of a bend, so keep those separate.
        let ridge=head(middle,stations[0][0],stations[0][2])
        for(let j=0;j<3;j++){
          const [u,d,t]=stations[j],[v,e,w]=stations[j+1]
          const tip=head(middle,v,w)
          for(const s of [-1,1]) {
            b.panel(ridge,head(middle+s*d,u,t+.058),head(middle+s*e,v,w+.066),tip,
              petal,petalGains[j],'joinery')
          }
          ridge=tip
        }
      }
    }
    b.pop()
  }
  // Clear the risers with the widest ring of clay. The middle crock
  // sits just inside the joint, on one flag. Match the prints in quayLight.
  bucket(12.156,2.580,-69.899,.691)
  bucket(12.175,2.908,-70.559,.878)
  bucket(18.713,3.559,-71.945,.806)

  // Pebbles and fragments of fluted shell collect against the risers.
  // Their skirts sink into the uneven cut. Leave the worn walking lane,
  // sockets of the rail and the three pots clear on both quality settings.
  const gravel=[0x847567,0x655b55,0x5b6163,0x978578,0x756345,0x575248]
  const shells=[0xbcae98,0x988379,0x6f7484,0xb49977]
  for(let j=0;j<12;j++)for(const side of [-1,1]){
    const z=-69.21-j*.344,t=2.1+(j+1)*.1625
    const reach=(j%3===0||j===11)?.304:.57
    for(let i=0;i<(low?4:8);i++){
      let seed=49271+773*j+9247*i+side*143
      const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
      const slot=(3*i+j*5+(side<0?1:0))%8
      const x=15.45+side*(4.283-reach*(slot+.17+.67*random())/8)
      const v=z-.102+.179*random()**2
      const y=t-.0038+.002*sin(x*4.5+j*13.1)+.0012*sin(x*21.4-j*2.7)+.009*(v-z)
      const turn=tau*random(),s=sin(turn),c=cos(turn)
      const r=.011+.018*random()**1.3, w=r*(.55+.36*random()),h=.004+.29*r
      const p=(u:number,d:number,a:number):Point=>[x+c*r*u-s*w*d,y+a,v+s*r*u+c*w*d]
      if(random()<.31){
        const tone=new Color(shells[Math.floor(random()*shells.length)])
        const hinge=p(-.81,0,-.005)
        const n=low?4:6
        let crest:Point|undefined,rim:Point|undefined
        for(let k=0;k<=n;k++){
          const a=1.19-2.38*k/n, radius=1.32+.23*random()
          const tooth=.28+.48*sin(PI*k/n)+(k%2?.12:0)
          const u=p(-.68+radius*.72*cos(a),.82*sin(a),h*tooth)
          const q=p(-.68+radius*cos(a),1.18*sin(a),-.005)
          if(crest&&rim){
            b.tri(hinge,crest,u,tone.clone().multiplyScalar(k%2?.78:1.04),'lime')
            b.panel(crest,rim,q,u,tone,[1.16,.43,.47,1.22],'lime')
          }
          crest=u;rim=q
        }
      }else{
        const tone=new Color(gravel[Math.floor(random()*gravel.length)])
        const n=low?4:r>.018?6:5
        const center=p(.17-random()*.34,.07,h)
        const foot:Point[]=[],crown:Point[]=[]
        for(let k=0;k<n;k++){
          const a=-tau*(k+.26*random())/n,d=.85+.27*random()
          const u=d*cos(a),v=d*sin(a),round=.51+.23*random()
          foot.push(p(u,v,-.006))
          crown.push(p(u*round,v*round,h*(.45+.36*random())))
        }
        for(let k=0;k<n;k++){
          const m=(k+1)%n
          b.panel(foot[k],foot[m],crown[m],crown[k],tone,[.26,.24,.84,.87],'lime')
          b.tri(crown[k],crown[m],center,tone,'lime')
        }
      }
    }
  }
}
