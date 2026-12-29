import type { Batch, Point } from '../batch'

const { sin, cos, PI } = Math

/** Local to the trestle. A fish lies on its side with the dark back to
 * the left and one eye uppermost. Bend the spine through the narrow wrist. */
function herring(b:Batch, i:number, bend:number, roll:number) {
  const low=b.low
  const skin=[0x97b8bb,0x96b3bd,0xacc2bb,0x91b2b1][i%4]
  const fin=i%3===1?0x577879:0x486574
  const point=(x:number,y:number,z:number):Point=>[
    x+bend*z*z,y+x*roll,z
  ]
  // The flank turns sharply into a blue-green back. Cluster the brighter
  // samples on the convex shoulder, fading the silver at both extremities.
  const profile=low?[[1,0,.79],[-.08,1,1.39],[-1,0,.12],[0,-1,.38]]:[
    [1,0,.79],[.73,.7,1.14],[.28,.96,1.62],[-.22,.98,1.17],
    [-.68,.72,.43],[-.91,.4,.185],[-1,-.04,.1],[-.68,-.73,.26],
    [.08,-1,.4],[.78,-.59,.52]
  ]
  const sections=low?[
    [-.144,.026,.028,.024],[-.061,.033,.049,.034],[.123,.013,.011,.01]
  ]:[
    [-.168,.018,.013,.011],[-.143,.026,.026,.023],[-.102,.031,.038,.031],
    [-.055,.033,.042,.034],[.032,.027,.034,.028],[.096,.017,.017,.015],
    [.123,.013,.01,.009]
  ]
  let previous=-1
  const body=sections.map(([z,y,w,h],k)=>{
    const band=profile.map(([u,v])=>point(w*u,y+h*v,z))
    const gain=profile.map(([,,light])=>light*(z<-.12?.81:z>.09?.73:1))
    previous=b.ring(band,previous,k===0?0x77939a:skin,gain,z,w)
    return band
  })
  const tail=body[body.length-1]
  for(let j=0;j<profile.length;j++) {
    const k=(j+1)%profile.length
    b.tri(body[0][k],body[0][j],point(.002,.015,-.184),j<2?0xb5c4be:fin,'joinery')
    b.tri(tail[j],tail[k],point(0,.012,.14),fin,'joinery')
  }
  const fork=point(0,.011,.158)
  for(const s of [-1,1]) {
    const root=point(.008*s,.015,.12),tip=point(.039*s,.006+.003*sin(i+s),.193)
    if(low)b.tri(root,tip,fork,fin,'joinery')
    else {
      const ray=point(.019*s,.009,.178)
      b.panel(root,tip,ray,fork,fin,[.64,1.36,1.12,.88],'joinery')
      b.tri(root,fork,point(0,.015,.13),0x658a8c,'joinery')
    }
  }
  if(low) {
    b.quad(point(-.002,.054,-.136),point(.007,.044,-.144),
      point(-.002,.049,-.151),point(-.011,.044,-.144),0x23353b,'joinery')
    b.tri(point(-.042,.036,-.048),point(-.057,.049,-.009),point(-.032,.029,.018),fin,'joinery')
    return
  }
  // A shallow bronze iris, a raised pupil and a pinpoint of sky.
  const eye=(x:number,z:number,rise:number)=>point(x-.006,
    .049+.36*z+.125*x-30*Math.min(0,z)**2-20*Math.min(0,x)**2+rise,z-.143)
  for(let j=0;j<6;j++){
    const rim=(k:number)=>eye(.009*cos(PI*k/3),-.009*sin(PI*k/3),-.0015)
    b.tri(rim(j),rim(j+1),eye(0,0,.0024),j<3?0xa39570:0xd0c1a0,'joinery')
  }
  b.quad(eye(-.006,0,.003),eye(0,.006,.003),eye(.006,0,.003),eye(0,-.006,.003),0x19292e,'joinery')
  b.tri(eye(-.003,0,.0038),eye(-.001,.003,.004),eye(.001,0,.0044),0xe0ede1,'joinery')
  // The gill cover and swept pectoral fin overlap the flank. The two
  // planes of the folded dorsal still show above the lip from the steps.
  const shoulder=body[2],gill=point(-.003,.065,-.095)
  b.tri(shoulder[4],gill,shoulder[1],0x637e81,'joinery')
  b.tri(shoulder[3],gill,shoulder[2],0xd1d9cf,'joinery')
  b.panel(gill,point(.013,.063,-.099),point(.021,.067,-.055),
    point(.018,.071,-.04),0x819995,[.7,.78,1.3,1.02],'joinery')
  const spine=point(-.055,.055,-.007)
  b.tri(body[3][5],spine,body[4][5],fin,'joinery')
  b.tri(body[3][5],point(-.052,.057,-.021),spine,0x729299,'joinery')
  b.tri(body[3][2],point(.006,.067,-.034),body[4][2],0xd5e4dc,'joinery')
}

function catchOnIce(b:Batch,shake:(r:number)=>number,right:boolean) {
  const low=b.low, count=low?4:7, rows=low?1:4
  // Loose flakes sink at the walls. Keep the light rim broken up where
  // it catches between the tails and in the recesses under the handholds.
  const ice=(i:number,j:number):Point=>{
    const u=i/count,v=j/rows,phase=i*7+j*4+(right?3:0)
    const edge=i===0||i===count||j===0||j===rows
    return [.7*(u-.5)+(i&&i<count?.019*sin(phase):0),
      edge?.182:.185+.004*sin(2.7*phase),.45*(v-.5)+(j&&j<rows?.017*cos(phase):0)]
  }
  for(let i=0;i<count;i++)for(let j=0;j<rows;j++){
    const a=ice(i,j),c=ice(i+1,j),p=ice(i,j+1),q=ice(i+1,j+1)
    b.panel(a,p,q,c,(i+2*j)%3?0x829596:0x97a7a4,[.78,1.05,.86,.94],'lime')
    if(!low&&(j===0||j===rows-1)){
      const x=(a[0]+q[0])/2+.014*cos(i+j),z=(j?1:-1)*(.183+.021*sin(i*2+j))
      const chip:Point=[x,.194+.009*cos(i*3+j),z]
      const edge:Point[]=[[x-.028,.177,z],[x-.009,.178,z+.021],[x+.034,.18,z+.009],[x+.013,.178,z-.02]]
      for(let n=0;n<4;n++)b.tri(edge[n],edge[(n+1)%4],chip,n===0?0xc4ccc2:0x8c9fa0,'lime')
    }
  }
  for(const s of [-1,1]){
    const i=s<0?0:count,j=s<0?0:rows
    b.panel(ice(i,j),ice(count-i,j),[-.39*s,.035,.239*s],[.39*s,.035,.239*s],
      0x889f9e,[.87,.8,.24,.29],'lime')
    b.panel(ice(i,rows-j),ice(i,j),[.39*s,.035,.239*s],[.39*s,.035,-.239*s],
      0x778d91,[.83,1,.25,.21],'lime')
  }
  for(let i=0;i<count;i++) {
    // The same three seeded draws per fish feed size, stagger and cant.
    const size=shake(.011),shift=shake(.022),turn=shake(.21)
    const x=(i-(count-1)*.5)*(low?.158:.098)
    const reverse=right?i===1||i===2||i===5:i===0||i===3||i===4
    const angle=(right?-.12:.138)*(1-6*x*x)+.27*turn
    b.push(x,.18+.21*size,shift,(reverse?PI:0)+angle)
    b.scale(.99+size*2,1+size*4,.961+size*5)
    herring(b,i+(right?3:0),turn*.89,shift*4)
    b.pop()
  }
}

export function fishCrates(b:Batch,shake:(r:number)=>number,workLight:(x:number,y:number,z:number)=>void) {
  const low=b.low
  function crate(x:number,y:number,z:number,angle:number,fish:boolean) {
    b.push(x,y,z,angle)
    const right=x>0, upper=!fish&&y>.1
    const wood=fish?(right?0x926746:0x895f40):upper?0x946647:0x806049
    const rim=fish?(right?0xa67a53:0x99724f):upper?0xaf8763:0x987458
    // The bottom projects just under the rails. Only the offset top
    // tray exposes any underside, along its overhang above the stack.
    const floor=.035
    const a=low?.425:.422,c=low?.27:.266
    b.box(0,floor/2,0,a*2,floor,c*2,0x664939,0,0,0,'joinery',1)
    if(upper)b.quad([-a,.002,-c],[a,.002,-c],[a,.002,c],[-a,.002,c],
      0x4d3a32,'joinery')
    if(!fish&&!low)for(let j=0;j<5;j++){
      const v=(j-2)*.095
      b.panel([-.393,.039,v-.045],[-.393,.039,v+.045],[.393,.039,v+.045],[.393,.039,v-.045],
        j===2?0x77533c:0x836146,[.75,.97,.78,.63],'joinery')
      for(const s of [-1,1]){
        const edge=v+s*.045
        b.quad([-.393*s,floor,edge],[.393*s,floor,edge],[.393*s,.039,edge],[-.393*s,.039,edge],
          0x574237,'joinery')
      }
    }
    for(const s of [-1,1]){
      // Work round the tray with the same profile in four local frames.
      // Long slats show their sawn ends. The cheeks are housed between.
      for(const end of [false,true]) {
        const half=end?.239:.425, out=end?.425:.27, inside=end?.393:.239
        const at=(u:number,h:number,d=out):Point=>end?[s*d,h,-s*u]:[s*u,h,s*d]
        function slat(bottom:number,top:number,color:number) {
          const raised=bottom>floor
          const section=low&&!(end&&s<0&&raised&&!fish)?[
            [bottom,out,.68],[top,out,1.12],[top,inside,.91],[bottom,inside,.57]
          ]:[
            [bottom,out-.004,.51],[bottom+.004,out,.76],[top-.006,out,1.01],
            [top,out-.006,1.36],[top,inside+.004,1.17],[top-.004,inside,.86],[bottom,inside,.54]
          ]
          const cut=(side:number)=>section.map(([h,d])=>at(half*side,h,d))
          const l=cut(-1),r=cut(1),n=section.length
          for(let j=0;j<n-(raised?0:1);j++) {
            const k=(j+1)%n,p=section[j][2],q=section[k][2]
            // A splinter missing from the exposed top arris. Recut both
            // the face and the bevel so the notch reads from either side.
            if(!low&&!end&&raised&&(s>0?upper||right:!fish)&&(j===1||j===2)){
              const u=upper?-.143:.223
              const nick=[at(u-.034,top-.006),at(u,top-.017),at(u+.012,top-.006)]
              if(j===1){
                b.tri(l[1],nick[0],l[2],color,'joinery')
                b.panel(l[1],r[1],nick[1],nick[0],color,[.72,.79,.77,1.04],'joinery')
                b.tri(r[1],nick[2],nick[1],color,'joinery')
                b.tri(r[1],r[2],nick[2],color,'joinery')
              }else{
                const ridge=at(u,top,out-.006)
                b.panel(l[2],nick[0],ridge,l[3],color,[.96,1.02,1.36,1.29],'joinery')
                b.tri(nick[0],nick[1],ridge,0xb18a62,'joinery')
                b.tri(nick[1],nick[2],ridge,0x8f6746,'joinery')
                b.panel(nick[2],r[2],r[3],ridge,color,[1.04,.94,1.22,1.33],'joinery')
              }
            }else b.panel(l[j],r[j],r[k],l[k],color,[p*.92,p*1.05,q*.91,q],'joinery')
          }
          if(!end)for(let j=1;j<n-1;j++) {
            b.tri(l[0],l[j],l[j+1],0x714d36,'joinery')
            b.tri(r[0],r[j+1],r[j],0x805539,'joinery')
          }
        }
        slat(floor,end?.112:.111,wood)
        slat(end?.163:.125,.205,end?rim:s===1?rim:wood)
        for(const f of [-1,1]) {
          if(end) {
            // The cropped corners of the mortise leave a narrow polished
            // return for the fingers. The slot goes all the way through.
            const lip=low?[[.085,.112],[.085,.163]]:[
              [.077,.112],[.093,.126],[.093,.147],[.079,.163]
            ]
            const side=(j:number,d:number)=>at(f*lip[j][0],lip[j][1],d)
            for(const d of [out,inside]) {
              const a=at(f*half,.112,d),c=at(f*half,.163,d)
              if(low)b.panel(a,side(0,d),side(1,d),c,rim,[.64,.97,1.14,.71],'joinery')
              else {
                b.tri(a,side(0,d),side(1,d),wood,'joinery')
                b.panel(a,side(1,d),side(2,d),c,rim,[.63,1.04,1.21,.76],'joinery')
                b.tri(c,side(2,d),side(3,d),rim,'joinery')
              }
            }
            for(let j=1;j<lip.length;j++)b.panel(side(j-1,out),side(j,out),side(j,inside),
              side(j-1,inside),0xb3956d,[1.07,1.26,.63,.51],'joinery')
            b.quad(at(f*half,.112),at(f*half,.125),at(f*half,.125,inside),
              at(f*half,.112,inside),0x704933,'joinery')
          }
          if(low)continue
          // Driven nails with dull iron crowns and a small split running
          // away from a few of the holes on the older planks.
          const u=f*(half-.054)
          for(const h of [.072,.177]) {
            const nail=(j:number)=>at(u+.009*cos(PI*j/3),h+.009*sin(PI*j/3))
            for(let j=0;j<6;j++)b.tri(nail(j),nail(j+1),at(u,h,out+.004),
              j<2?0x9f886c:0x54453b,'joinery')
            if(f<0&&h<.1&&s===(upper?1:-1))b.tri(at(u,h-.004,out+.001),
              at(u+.061,h+.008,out+.001),at(u+.012,h+.005,out+.001),0x55392b,'joinery')
          }
        }
      }
      for(const f of [-1,1]) {
        // The corner stiles bear on the floor between both slats.
        const corners=low?[[.393,.239],[.354,.239],[.393,.192]]:
          [[.393,.239],[.354,.239],[.354,.202],[.365,.192],[.393,.192]]
        const corner=(i:number,h:number):Point=>[s*corners[i][0],h,f*corners[i][1]]
        for(let j=1;j<corners.length-1;j++){
          const a=f===s?j+1:j,c=f===s?j:j+1
          b.panel(corner(a,floor),corner(c,floor),corner(c,.205),corner(a,.205),
            0x624434,[.47,.61,1.09,.94],'joinery')
          b.tri(corner(0,.205),corner(a,.205),corner(c,.205),0x977759,'joinery')
        }
        b.quad(corner(0,.111),corner(1,.111),corner(1,.125),corner(0,.125),0x563a2e,'joinery')
      }
    }
    if(fish)catchOnIce(b,shake,right)
    else for(const h of [.074,.164]){
      // Faded fleet mark left on the two empty boxes.
      const u=upper?-.308:-.294
      b.panel([u-.029,h-.031,.271],[u+.031,h-.032,.271],[u+.037,h+.034,.271],[u-.026,h+.03,.271],
        0x486863,[.51,.89,.68,1.08],'joinery')
    }
    b.pop()
  }
  crate(-.755,.878,.026,-.08,true)
  crate(.301,.878,.014,.174,true)
  workLight(1.281,.876,.311)
  crate(-1.158,.004,.978,.315,false)
  crate(-1.171,.209,.981,.235,false)
}
