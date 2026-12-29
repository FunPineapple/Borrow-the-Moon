import type { Batch, Point } from './batch'

type Sample=(u:number,v:number,d:number)=>Point

/** The bridge shop. Work in metres from the recessed cabinet and
 * pendant marks so both the pan and the shade stay round in plan. */
export function panStock(b:Batch,p:Sample,light:number,shelf:number,lamp:number) {
  const low=b.low,n=low?6:8
  const [,desk,z]=p(0,shelf,.063)
  const [x,y,d]=p(.169+.151*Math.abs(lamp),.058+.25*Math.abs(lamp),.051)
  const panel=(a:Point,c:Point,e:Point,f:Point,tint:number,g:number[])=>{
    b.panel(a,c,e,f,tint,g.map(v=>v*light),'lit')
  }
  const front=(l:number,r:number,h:number,t:number,z:number,tint:number,g:number[])=>{
    panel([l,h,z],[r,h,z],[r,t,z],[l,t,z],tint,g)
  }
  const round=(u:number,v:number,w:number,r:number,a:number):Point=>
    [u+r*Math.sin(a),v,w+r*Math.cos(a)]
  // The bowl and hood turn all the way around. The narrow hems and
  // weights only expose the front and two cheeks from the quay.
  const turn=(u:number,w:number,lo:number,r:number,hi:number,s:number,tint:number,
              foot:number,top:number,count:number,full=false)=>{
    const start=full?0:-Math.PI*.71,step=full?2*Math.PI/count:-2*start/count
    const catchLight=(a:number)=>.71+.18*Math.cos(a)+.54*Math.max(0,Math.cos(a-.69))**8
    b.roomPanels(count,1,tint,'lit',(i,j,p)=>{
      const a=start+i*step
      p.fromArray(round(u,j?hi:lo,w,j?s:r,a))
      return (j?top:foot)*catchLight(a)*light
    })
  }

  // Run the oak top into both splayed walls. A short shadow from its
  // projecting edge crosses the upper drawer and softens at the pulls.
  const nose=z+.087,back=z-.236
  panel([-.434,desk,nose],[.434,desk,nose],[.536,desk,back],[-.536,desk,back],
    0xc78c55,[.22,.59,.36,.15])
  front(-.434,.434,desk-.037,desk,nose,0xa26039,[.25,.31,.8,.46])
  panel([-.434,desk-.037,nose],[.434,desk-.037,nose],[.434,desk-.037,nose-.009],
    [-.434,desk-.037,nose-.009],0x593328,[.21,.29,.09,.04])
  front(-.433,.433,desk-.061,desk-.037,nose-.009,0x593328,[.16,.24,.09,.04])
  front(-.433,.433,-.558,desk-.061,nose-.009,0x815037,[.064,.086,.28,.16])
  if(!low)for(const side of [-1,1]){
    const u=side*.189
    front(u-.172,u+.172,-.509,desk-.076,nose-.006,0x835239,[.09,.13,.31,.18])
    front(u-.026,u+.026,desk-.15,desk-.132,nose-.002,0xbd854c,[.16,.13,.67,.52])
  }
  // Nested brass measures on the right. The rims turn towards the lamp.
  for(const u of [.049,.129]){
    const t=desk+(u<.1?.117:.082),w=z-(u<.1?.084:.061)
    const m=low?2:3
    turn(u,w,desk,.027,t-.012,.034,0x88603a,.08,.49,m)
    turn(u,w,t-.012,.034,t,.036,0xd59f5d,.31,.86,m)
    if(!low){
      const edge=(i:number)=>round(u,t,w,.036,(i/3-.5)*Math.PI*1.42)
      panel(edge(0),edge(1),edge(2),edge(3),0x6d4232,[.41,.21,.16,.29])
    }
  }

  // The lamp hangs just below the transom. A copper skirt surrounds
  // the luminous globe, leaving a narrow, turned edge in silhouette.
  front(x-.005,x+.005,y+.088,.591,d+.006,0x472f26,[.26,.31,.09,.08])
  front(x-.021,x+.021,y+.051,y+.088,d+.006,0x77442e,[.42,.64,.22,.13])
  turn(x,d,y,.084,y+.063,.023,0x944229,.92,.14,n,true)
  turn(x,d,y-.01,.085,y,.084,0xffb965,1.19,.66,low?3:5)
  turn(x,d,y-.046,.032,y-.004,.038,0xffdf96,1.92,1.17,low?3:5)
  if(!low)turn(x,d,y-.068,.008,y-.046,.032,0xffac54,.67,1.54,4)

  // A short steelyard hangs from the ceiling on its knife edge. The
  // small weight clears the mast of the sash on the approach from sea.
  const cx=-.215,cz=z+.036,eye=.064
  panel([-.151,.101,cz+.009],[-.141,.102,cz+.009],[-.141,.566,cz],[-.151,.566,cz],
    0x53352a,[.36,.41,.09,.14])
  panel([-.244,.07,cz+.009],[-.062,.096,cz+.009],[-.062,.117,cz+.009],[-.244,.088,cz+.009],
    0xa66c3a,[.14,.27,.77,.41])
  if(!low){
    panel([-.244,.088,cz+.009],[-.062,.117,cz+.009],[-.062,.117,cz-.009],[-.244,.088,cz-.009],
      0xddaa62,[.54,.91,.42,.27])
    front(-.157,-.135,.084,.109,cz+.012,0x66402d,[.21,.42,.83,.17])
  }
  panel([-.08,.04,cz+.019],[-.072,.04,cz+.019],[-.072,.097,cz+.009],[-.08,.097,cz+.009],
    0x6f462d,[.2,.37,.66,.19])
  turn(-.076,cz,-.016,.026,.046,.017,0x725138,.21,.71,low?2:4)
  panel([cx-.009,eye,cz],[cx+.009,eye,cz],[cx+.009,.079,cz+.009],[cx-.009,.079,cz+.009],
    0x945b31,[.23,.44,.68,.37])

  // Three stays enter the rim 120 degrees apart, at their actual depths.
  // Dish the brass all the way round to show the inside from above.
  const lip=-.074,r=.104
  for(let i=0;i<3;i++){
    // Intersect the octagon's flats at the two rear suspension points.
    const radius=low||i===0?r:r*Math.cos(Math.PI/8)/Math.cos(Math.PI/24)
    const [u,,w]=round(cx,lip,cz,radius,i*Math.PI*2/3)
    panel([u-.004,lip-.004,w],[u+.004,lip-.004,w],[cx+.004,eye+.002,cz],[cx-.004,eye+.002,cz],
      0x70513d,[.32,.6,.49,.22])
  }
  turn(cx,cz,lip-.052,.054,lip-.009,r,0xab733d,.14,.63,n,true)
  turn(cx,cz,lip-.009,r,lip,r,0xe3ac60,.27,.89,n,true)
  const bowl=(i:number)=>round(cx,lip-.052,cz,.054,i*Math.PI*2/n)
  for(let i=1;i<n-1;i+=2)panel(bowl(0),bowl(i),bowl(i+1),bowl(i+2),
    0x8f6337,[.32,.19,.19,.19])
}
