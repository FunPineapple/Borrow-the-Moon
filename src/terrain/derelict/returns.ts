import { Vector3 } from 'three'
import { beam, rock, type Works } from './blocks'
import { colony } from './fittings'
import { sash } from './sash'

/** The sea broke in through two rows of stores. The long walls have lost
 * whole bays. Short returns into the rooms have sheltered bits of sill,
 * scraps of slate and the last joist in its pocket. */
export function oldRooms(b:Works) {
  const {random:r,stone}=b
  const datum=-.972
  b.fine=false
  function site(x:number,z:number,x2:number,z2:number) {
    b.site(x,datum,z,Math.atan2(z-z2,x2-x),1,-.061)
    return Math.hypot(x2-x,z2-z)
  }
  // The bed drops by over two metres below the offshore wall. A dark
  // rubble core under the cut stones reaches the local seabed throughout.
  function footing(length:number,y:number) {
    let floor=y-.45
    for(let i=0;i<=length+.5;i+=.5)floor=Math.min(floor,b.bottom(Math.min(i,length),0))
    b.block(length*.5,(floor+y)*.5,0,length+.026,y-floor,.516,0x414041,.012,0,rock,true)
  }
  // Use two bedding planes on either side of the broken wall. The narrow
  // tops cross the core and disappear under the next few fallen courses.
  function spill(x:number,z:number,height:number,count:number) {
    b.outcrop(x,height-.159,z*.72,.81+.24*r(),.55+.25*r(),0x554d47,b.low?7:11)
    for(let i=0;i<count;i++) {
      const u=x+(r()-.5)*1.13,d=z*(.74+.72*r())
      const top=height-.062-.17*Math.abs(x-u)-.22*Math.abs(d-z)+.145*(r()-.5)
      const w=.254+.37*r(),h=.117+.21*r(),depth=.31+.29*r()
      b.outcrop(u,top-.12,d,w*.79,depth*.84,b.pick([0x565057,0x555451,0x5e5352]),b.low?6:8)
      b.piece([[u-w*.47,top-h-.03],[u+w*.38,top-h+.004],[u+w*.55,top+.014],
        [u-w*.37,top+.24*(r()-.5)]],d,depth,stone(),.069)
    }
    if(b.low)return
    // Broken roof slates where the wash has sorted the smaller stones.
    for(let i=0;i<4;i++) {
      const t=r()-.5
      b.block(x+t*.41,height-.124+.082*r(),z*(.72+.32*r()),.267+.16*r(),.058,.241,
        b.pick([0x495161,0x595159,0x374051]),.02,.12+.3*t)
    }
  }
  function joist(x:number,y:number,w:number,fall:number,d:number) {
    // A fallen oak beam, split into tongues where the other end pulled out.
    b.piece([[x,y],[x+w,y-fall],[x+w-.037,y-fall+.163],[x,y+.193]],d,.182,0x76604a,.019,beam)
    b.piece([[x+w-.062,y-fall+.036],[x+w+.272,y-fall-.077],
      [x+w+.208,y-fall-.009],[x+w-.068,y-fall+.112]],d-.024,.107,0x806147,.006,beam)
    const slope=fall/w
    for(const t of [.18,.225]){
      const h=y+.101-t*slope
      b.pin(new Vector3(x+t,h,d+.078),new Vector3(x+t,h+.012,d+.122),.015,0x87513a,5)
    }
  }
  // Pitched top and fractured headers. The outline tapers independently
  // of the joints, with longer stones spanning the course below.
  function face(left:number,right:number,h:number,rise:number,row:number) {
    const n=Math.max(1,Math.round((right-left)/(.455+.203*r())))
    const belly=.016+.057*r()
    let x=left
    for(let i=1;i<=n;i++){
      const last=i===n,first=i===1
      const u=last?right:left+(right-left)*(i+.53*(r()-.5))/n
      const l=first?.115*r():.013*r(),e=last?.135*r():.011*r()
      const a=first?.068*r():.021*r(),c=last?.115*r():.014*r()
      const tint=row===0&&r()<.29?0x544d44:stone()
      const offset=(r()-.5)*.105
      const d=.555+.105*r()+belly
      b.piece([[x-.009,h-.052],[u+.008,h-.051],[u-c,h+rise-e],[x+a,h+rise-l]],
        offset,d,tint,.036+.039*r())
      x=u
    }
  }
  // Horizontal extents are fractions of the surveyed foundation.
  type Course=[number,number]
  function wall(x:number,z:number,u:number,v:number,steps:Course[][]) {
    const w=site(x,z,u,v)
    footing(w,-.083)
    let y=-.122
    for(let j=0;j<steps.length;j++){
      const h=j===0?.271:.188+.101*r()
      for(const [a,c] of steps[j])face(a*w,c*w,y,h,j)
      y+=h-.009
    }
  }
  // The hinged door at the sluice opens on a run of quayside stores.
  wall(10.81,-8.29,15.28,-6.04,[
    [[0,1]],[[0,.49],[.81,.99]],[[0,.26],[.9,.986]],[[0,.15]]
  ])
  spill(1.02,.49,.394,4)
  spill(4.53,-.56,.28,3)
  wall(15.21,-6.05,15.93,-8.47,[[[0,.8]],[[0,.44]],[[0,.23]]])
  wall(9.089,-10.681,10.55,-18.056,[
    [[0,.62],[.77,1]],[[0,.34],[.53,.65],[.84,1]],
    [[0,.24],[.88,1]],[[0,.144],[.91,1]],[[0,.101]]
  ])
  spill(2.08,.61,.33,4)
  spill(5.57,.48,.107,3)
  spill(6.78,-.48,.31,3)
  joist(.82,.512,1.91,.311,.329)
  wall(10.55,-18.056,14.585,-18.156,[
    [[0,1]],[[0,.225],[.65,1]],[[0,.12],[.81,1]],[[.865,1]]
  ])
  wall(14.539,-18.148,14.43,-21.407,[[[0,.82]],[[0,.45]],[[0,.326]]])
  spill(.11,.54,.385,4)
  wall(14.43,-21.407,12.457,-23.692,[[[.263,1]],[[.59,1]],[[.737,1]],[[.83,1]]])
  spill(1.29,-.48,.265,2)
  wall(13.814,-25.342,15.337,-26.619,[[[0,.9]],[[0,.59]],[[0,.468]]])
  // Two partitions survive at the western door. The large breach opens
  // onto the moonlit channel, between the fallen timber and the casement.
  wall(-15.258,-32.856,-18.731,-44.528,[
    [[0,.421],[.57,1]],[[0,.276],[.342,.419],[.752,1]],[[0,.148],[.348,.413],[.847,1]],
    [[0,.091],[.873,1]],[[0,.055],[.918,1]],[[.95,1]]
  ])
  spill(1.367,.62,.44,4)
  spill(4.73,.43,.271,4)
  spill(9.87,-.47,.273,3)
  spill(11.51,.61,.558,5)
  joist(3.311,.16,1.107,-.248,-.291)
  wall(-16.529,-37.136,-20.208,-36.385,[[[0,.62],[.84,1]],[[0,.25]],[[0,.13]]])
  spill(.238,.31,.259,2)
  wall(-16.543,-45.269,-13.223,-46.378,[
    [[0,1]],[[0,.85]],[[0,.654]],[[0,.552]],[[0,.399]],[[0,.325]],[[0,.24]]
  ])
  spill(1.038,.642,.426,5)
  colony(b,.438,1.01,.34,.657)
  const length=site(-13.25,-46.347,-13.701,-52.335)
  footing(length,.135)
  sash(b)
  spill(.272,.524,.579,4)
  spill(3.76,.542,.401,3)
  spill(4.826,-.218,.339,3)
  wall(-13.714,-52.253,-10.66,-54.424,[
    [[0,.987]],[[0,.486],[.655,1]],[[0,.26],[.77,1]],[[.789,1]]
  ])
  spill(2.69,.457,.267,3)
  wall(-10.658,-54.368,-10.927,-56.438,[
    [[0,1]],[[0,1]],[[0,1]],[[.343,1]],[[.494,1]],[[.765,1]]
  ])
  spill(1.074,-.494,.433,3)
  wall(-7.578,-55.246,-6.555,-58.442,[
    [[0,1]],[[0,.35],[.782,1]],[[0,.235],[.84,1]],[[0,.19]],[[0,.128]]
  ])
  spill(.325,.542,.466,3)
  spill(2.744,-.417,.366,3)
}
