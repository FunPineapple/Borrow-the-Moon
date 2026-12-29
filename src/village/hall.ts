import type { Batch, Point } from './batch'
import { hallFloor, vestibuleWest } from './hallFloor'
import { hallRoom } from './hallRoom'
import { hallToken } from './hallToken'

const oak=0x895138,dark=0x59392d,plaster=0xd7bf98

/** Coordinates start on the cottage's front wall. The leaf swings
 * toward positive z. The hall and back room extend 3.26 world metres
 * in the other direction, on the same hidden draw as the door glass. */
export function hall(b:Batch) {
  const floor=.25,ceiling=2.68,left=-.82,right=.24,soffit=2.50
  const seat=floor-.003
  const panel=(a:Point,d:Point,e:Point,f:Point,c:number,g:number[])=>
    b.panel(a,d,e,f,c,g,'home')
  function face(l:number,r:number,y:number,h:number,z:number,c:number,g:number[]){
    panel([l,y,z],[r,y,z],[r,h,z],[l,h,z],c,g)
  }
  function side(x:number,z:number,end:number,y:number,h:number,c:number,g:number[]){
    panel([x,y,z],[x,y,end],[x,h,end],[x,h,z],c,g)
  }
  function level(l:number,r:number,z:number,end:number,y:number,c:number,g:number[]){
    panel([l,y,z],[r,y,z],[r,y,end],[l,y,end],c,g)
  }
  hallFloor(b)

  // The oak stop overlaps the lining by 1.5 mm. Splay the western
  // return only once it has passed the edge of the outer stonework.
  for(const s of [-1,1]){
    const x=.356*s,r=s<0?-.406:x
    side(x,.121,.055,.24,1.91,dark,[.49,.72,.62,.28])
    panel([x,.24,.055],[r,.24,-.07],[r,1.91,-.07],[x,1.91,.055],
      oak,[.77,.52,.62,.89])
  }
  level(-.356,.356,.121,.055,1.91,dark,[.29,.34,.59,.57])
  panel([-.356,1.91,.055],[.356,1.91,.055],[.356,1.91,-.07],[-.406,1.91,-.07],
    oak,[.56,.62,.94,.78])
  const end=[.52,.51,.67,.61]
  face(vestibuleWest,-.406,seat,ceiling,-.07,plaster,end)
  face(.356,.94,floor,ceiling,-.07,plaster,end)
  face(-.406,.356,1.91,ceiling,-.07,plaster,end)

  // Follow the floor around the corner of the partition. The board
  // stands proud of the limewash and has a small rubbed top edge.
  function wall(x:number,z:number,other:number,rear:number,inside:number,c:number){
    const dx=other-x,dz=rear-z,k=inside/Math.hypot(dx,dz)
    const at=(i:number,y:number,d:number):Point=>[x+i*dx-dz*k*d,y,z+i*dz+dx*k*d]
    const band=(y:number,h:number,d:number,r:number,tint:number,g:number[])=>
      panel(at(0,y,d),at(1,y,d),at(1,h,r),at(0,h,r),tint,g)
    band(floor,.391,.022,.022,dark,[.33,.28,.76,.91])
    band(.391,.414,.022,0,oak,[.91,1.02,.71,.76])
    band(.414,ceiling,0,0,c,[.81,.88,.74,.73])
  }
  wall(vestibuleWest,-.07,vestibuleWest,-1.4,1,plaster)
  wall(.94,-.07,.94,-1.4,-1,plaster)
  wall(vestibuleWest,-1.4,left,-1.4,1,plaster)
  wall(right,-1.4,.94,-1.4,1,plaster)
  face(left,right,soffit,ceiling,-1.4,plaster,[.71,.73,.72,.74])
  level(vestibuleWest,.94,-.07,-1.4,ceiling,0xb4a184,end)

  // A second, open case leaves 95 cm between its two jambs. The peg
  // is screwed into the flat face of the left stile.
  // Seat the jambs in the floor below the worn saddle. The board ends
  // rise to floor height, but a grazing view passes under a flush stile.
  for(const x of [left,right]){
    const s=x===left?-1:1,a=x+s*.058
    face(Math.min(x,a),Math.max(x,a),seat,soffit,-1.357,oak,[.62,.7,.88,.84])
    side(a,-1.357,-1.4,seat,soffit,dark,[.51,.22,.49,.82])
    side(x,-1.357,-1.52,seat,soffit,oak,[.71,.58,.83,.92])
    if(!b.low){
      const t=x+.009*s
      face(Math.min(x,t),Math.max(x,t),.271,soffit,-1.356,0xbb8555,[.76,.46,.58,1])
    }
  }
  face(left-.058,right+.058,soffit,soffit+.073,-1.357,oak,[.91,.84,.75,.57])
  level(left,right,-1.357,-1.52,soffit,dark,[.49,.6,.67,.72])
  face(-2.24,left,floor,ceiling,-1.52,plaster,end)
  face(right,.94,floor,ceiling,-1.52,plaster,end)
  face(left,right,soffit,ceiling,-1.52,plaster,end)

  // The room widens to the west behind the landing. Its rear wall
  // clears the buried outer gable and the higher street beyond.
  wall(-2.24,-1.52,-2.24,-3.58,1,0xb0ac88)
  wall(.94,-1.52,.94,-3.58,-1,plaster)
  wall(-2.24,-3.58,.94,-3.58,1,0xc7b890)
  level(-2.24,.94,-1.52,-3.58,ceiling,0xbdab94,end)
  hallRoom(b)
  hallToken(b)
  lamp(b)
}

/** A green enamel shade hangs from a brass crook on the side of
 * the post. Keep the rail, bracket and shelf outside the passage. */
function lamp(b:Batch) {
  const panel=(a:Point,d:Point,e:Point,f:Point,c:number,g:number[])=>
    b.panel(a,d,e,f,c,g,'home')
  const brass=0xc19359,post=0x795038
  function timber(l:number,r:number,bottom:number,top:number,z:number,back:number,tint:number){
    panel([l,bottom,z],[r,bottom,z],[r,top,z],[l,top,z],tint,[.63,.81,1,.85])
    for(const x of [l,r])panel([x,bottom,z],[x,bottom,back],[x,top,back],[x,top,z],
      tint,[.71,.34,.47,.86])
    panel([l,top,z],[r,top,z],[r,top,back],[l,top,back],tint,[1,.92,.71,.87])
    if(bottom>.25)panel([l,bottom,z],[r,bottom,z],[r,bottom,back],[l,bottom,back],
      tint,[.51,.66,.38,.44])
  }
  timber(-1.38,-1.255,.25,2.68,-2.615,-2.685,post)
  timber(-1.298,-.91,.981,1.02,-2.442,-2.724,oak)
  timber(-1.285,-1.078,1.746,1.77,-2.584,-2.616,brass)
  timber(-1.297,-1.254,1.615,1.776,-2.584,-2.636,dark)
  for(const z of [-2.505,-2.658]){
    const foot=Math.min(-2.62,z)
    panel([-1.267,.766,foot],[-1.239,.766,foot],[-1.027,.981,z],[-1.084,.981,z],
      dark,[.46,.67,.89,.52])
    panel([-1.239,.766,foot],[-1.239,.766,foot-.025],[-1.027,.981,z-.025],[-1.027,.981,z],
      oak,[.62,.36,.57,.94])
  }
  // Five shallow facets on the low tier preserve the silhouette at
  // handset scale. All parts remain in the same emissive room mesh.
  const sides=b.low?5:9
  type Row=[height:number,radius:number,gain:number]
  function turned(tint:number,rows:Row[]){
    const at=(i:number,a:Row):Point=>{
      const t=2*Math.PI*i/sides+.21
      return [-1.1+Math.sin(t)*a[1],1.43+a[0],-2.6+Math.cos(t)*a[1]]
    }
    for(let j=1;j<rows.length;j++){
      const a=rows[j-1],d=rows[j]
      for(let i=0;i<sides;i++){
        const k=.92+.08*Math.cos(2*Math.PI*i/sides+.58)
        panel(at(i,a),at(i+1,a),at(i+1,d),at(i,d),tint,[k*a[2],a[2],d[2],k*d[2]])
      }
    }
  }
  turned(0xffe2aa,[[-.082,.008,.93],[-.057,.056,1.04],[.005,.074,1.06],[.047,.062,1],[.072,.035,.98]])
  turned(0xffbd70,[[.058,.045,.87],[.045,.142,1.06]])
  turned(0x446754,[[.045,.142,.9],[.057,.146,.72],[.131,.072,.86],[.144,.049,.98]])
  turned(brass,[[.043,.143,.88],[.052,.147,1.03]])
  turned(brass,[[.135,.052,.63],[.161,.037,1.02],[.187,.016,.87]])
  for(let i=0;i<2;i++){
    const y=1.652+.059*i
    const loop=(j:number,r:number):Point=>{
      const a=j*Math.PI/3,t=Math.cos(a)*r
      return [-1.1+t*(i?.54:1),y+Math.sin(a)*1.76*r,-2.6+(i?t*.84:0)]
    }
    for(let j=0;j<6;j++)panel(loop(j,.026),loop(j+1,.026),loop(j+1,.018),loop(j,.018),
      brass,[.95,.86,.53,.62])
  }
}
