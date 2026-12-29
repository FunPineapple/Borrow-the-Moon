import { CatmullRomCurve3, Color, Vector3 } from 'three'
import { roadX, roadY, seabed } from '../../layout'
import { postGrain, rainCap } from './post'
import type { Landing } from './stock'

type Member = (a:Vector3,b:Vector3,w:number,h:number,hex:number,metal?:number,sides?:number,
               taper?:number,skew?:Vector3,wear?:number,upright?:boolean) => void

const TAU=Math.PI*2
const oak=0x625041, iron=0x564039, black=0x342f30, brass=0x987041
const hemp=0xaa8a64, shell=0xad9f88, chalk=0xdbd0aa, brick=0xa13e22
const X=new Vector3(1,0,0), Y=new Vector3(0,1,0), Z=new Vector3(0,0,1)

/** Small fittings on the seaward edge. Rails follow the skew of each
 * abutment so that the entire centre remains clear during a flood. */
export function salvage(low:boolean, member:Member, batch:Landing) {
  const {positions,colors,uv,alloy,indices}=batch
  const tint=new Color()
  let seed=9176
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)

  // Sweep long bars and bent cordage continuously. Avoid a joint or cap
  // at every bend, especially on the lifebuoy and its loose grab line.
  const point=new Vector3()
  function sweep(at:(t:number)=>Vector3, segments:number, sides:number, radius:number|((t:number)=>number),
                 dye:number|((t:number)=>number), closed=false, alloyWeight=0, axis=Z, laid=false) {
    const base=positions.length/3
    let len=0
    const n=closed ? segments : segments+1
    const ps=Array.from({length:n},(_,i)=>at(i/segments))
    const cord=alloyWeight===3,stride=cord?sides+1:sides
    // Index the two sides of the texture seam separately. Both still
    // share their positions, colour and smooth normal at the cut.
    const duplicate=(k:number,x:number,y:number)=>{
      batch.seams?.push(k,positions.length/3)
      k*=3
      positions.push(positions[k],positions[k+1],positions[k+2])
      colors.push(colors[k],colors[k+1],colors[k+2])
      uv.push(x,y)
      alloy.push(alloyWeight)
    }
    const nominal=typeof radius==='number'?radius:radius(.5)
    const follow=closed&&laid&&!low
    const loop=closed&&cord?ps.reduce((v,p,j)=>v+p.distanceTo(ps[(j+1)%n]),0):0
    const pitch=loop?Math.max(1,Math.round(loop/(12.1*nominal)))/loop:1/(12.1*nominal)
    for(let i=0;i<n;i++){
      const a=ps[closed ? (i+n-1)%n : Math.max(0,i-1)]
      const b=ps[closed ? (i+1)%n : Math.min(n-1,i+1)]
      const p=ps[i]
      if(i)len+=p.distanceTo(a)
      const dir=b.clone().sub(a).normalize()
      const u=new Vector3().crossVectors(dir,axis).normalize()
      const v=new Vector3().crossVectors(dir,u)
      const size=typeof radius==='number'?radius:radius(i/segments)
      const around=len*pitch
      const j=base+i*stride
      const step=Math.max(p.distanceTo(a),p.distanceTo(b))
      const relief=laid?Math.max(0,Math.min(1,1.73-8*pitch*step)):0
      const phase=follow?around:0
      tint.setHex(typeof dye==='number'?dye:dye(i/segments))
      for(let k=0;k<sides;k++){
        const angle=TAU*(k/sides+phase), c=Math.cos(angle),s=Math.sin(angle)
        const lay=relief ? relief*Math.cos(3*(angle-TAU*around)) : 0
        const r=size*(.98+.04*rand()+.092*lay)
        const q=point.copy(p).addScaledVector(u,c*r).addScaledVector(v,s*r)
        positions.push(q.x,q.y,q.z)
        const scale=(.87+.19*rand()+.2*lay)*(.86+.15*(c*u.y+s*v.y))
        colors.push(tint.r*scale,tint.g*scale,tint.b*scale)
        if(cord)uv.push((k/sides+phase)*.375,.18*around)
        else uv.push(k/sides*.34,len*1.14)
        alloy.push(alloyWeight)
        if(!closed&&i===segments)continue
        const l=cord?j+stride:base+((i+1)%n)*sides
        const h=cord?k+1:(k+1)%sides
        indices.push(j+k,j+h,l+h,j+k,l+h,l+k)
      }
      if(cord)duplicate(j,.375*(1+phase),.18*around)
    }
    // A loop closes after a whole number of lays, with no twisted
    // texture interpolation across the short arc behind the last tie.
    if(loop){
      const phase=follow?loop*pitch:0
      for(let k=0;k<stride;k++)duplicate(base+k,.375*(k/sides+phase),.18*loop*pitch)
    }
  }

  function bolt(p:Vector3,size=.031,axis=Z) {
    const pt=(along:number)=>p.clone().addScaledVector(axis,along)
    if(!low)member(pt(.004),pt(.018),size*1.56,size*1.56,black,.75,9)
    member(pt(-.005),pt(.027),size,size,brass,.74,6,.88)
    if(!low)member(pt(.025),pt(.031),size*.55,size*.55,iron,.7,6,.71)
  }
  // The cut ends are whipped just short of the break. Three tapered
  // strands separate where the binding has started to unravel.
  function tail(root:Vector3,side:number) {
    const tip=root.clone().add(new Vector3(side*.024,-.048,.019))
    member(root,tip,.015,.015,hemp,3,low?4:6)
    if(low)return
    member(root.clone().lerp(tip,.46),root.clone().lerp(tip,.79),.018,.018,0x74533b,3,6)
    for(let k=-1;k<=1;k++){
      const end=tip.clone().add(new Vector3(.009*k+.004*side,-.021-.016*rand(),.005*(1-k*k)))
      member(tip,end,.006,.006,k?0x8b6e4c:0xcab180,3,3,.26)
    }
  }
  function band(p:Vector3,width:number,dy:number,hex:number,metal=.65) {
    const a=p.clone().addScaledVector(Y,dy)
    member(a,a.clone().addScaledVector(Y,.031),width,width,hex,metal,low?6:9)
  }
  function repair(z:number,x:number,span:number){
    const p=new Vector3(roadX(z+.35)+x,1.629,z+.342)
    member(p.clone().addScaledVector(X,-span),p.clone().addScaledVector(X,span),
           .029,.064,iron,.74)
    for(const side of [-1,1])bolt(p.clone().addScaledVector(X,side*span*.78))
  }
  function grip(z:number,start:number,end:number,high:number) {
    // Bent iron bolted into the granite or oak. Leaving a bare strip
    // down the middle is important when the dog climbs behind the keeper.
    const a=roadX(z-.282)+start,b=a+end-start,d=z-.282
    for(const x of [a,b]) {
      const hub=new Vector3(x,1.655,d)
      member(hub,hub.clone().addScaledVector(Y,.058),.112,.112,iron,.9,low?6:9)
      if(!low)for(const side of [-1,1]) {
        const pin=hub.clone().addScaledVector(X,side*.036)
        member(pin,pin.clone().addScaledVector(Y,.067),.02,.02,brass,.7,5)
      }
    }
    const r=.08
    const handle=[new Vector3(a,1.69,d),new Vector3(a,high-r,d)]
    for(let i=1;i<=4;i++) {
      const t=i*TAU/16
      handle.push(new Vector3(a+r-r*Math.cos(t),high-r+r*Math.sin(t),d))
    }
    for(let i=0;i<=4;i++) {
      const t=i*TAU/16
      handle.push(new Vector3(b-r+r*Math.sin(t),high-r+r*Math.cos(t),d))
    }
    handle.push(new Vector3(b,1.69,d))
    const oakDeck=z===-51
    sweep(t=>handle[Math.round(t*(handle.length-1))],handle.length-1,low?5:8,.024,
      oakDeck?0x6b4e3f:iron,false,.79)
    // The older leather winding has compacted under the hand. Turn the
    // fine ridges around the handle, advancing one ridge per revolution.
    const first=alloy.length
    member(new Vector3(a+.083,high,d),new Vector3(b-.084,high,d),.068,.064,
      oakDeck?0x965735:0x927358,.045,8,oakDeck?.91:.97)
    for(let i=first;i<alloy.length;i++){
      const around=((i-first)%9)/8, along=positions[3*i]-a
      uv[2*i]=.23+along/.68+around/32
      uv[2*i+1]=.41+.124*around
      const worn=.72+.33*Math.sin(TAU*around)+.13*(along/.46)
      for(let j=0;j<3;j++)colors[3*i+j]*=worn
    }
  }
  grip(-16,1.99,2.52,2.05)
  grip(-51,1.95,2.47,2.16)

  function stanchion(z:number,x:number,height:number,paint:number) {
    const d=-.308
    // The skiff's frame projects over the water. Keep the crossbar,
    // hook and grab line outside the keeper's crouch and turn.
    const p=new Vector3(roadX(z+d)+x,height,z+d-(z===-26 ? .23 : 0))
    const toe=roadY(z)+(1.69-roadY(z))*Math.min(1,(x-.1)/1.8)
    const base=new Vector3(p.x,toe-.142,p.z), post=alloy.length
    member(base,p,.087,.085,oak)
    postGrain(batch,post,base,p)
    // Enamel above the whipping. Rolled metal caps shed rainwater.
    member(p.clone().addScaledVector(Y,-.113),p.clone().addScaledVector(Y,-.029),.09,.088,paint,.18)
    const top=(y:number)=>p.clone().addScaledVector(Y,y)
    rainCap(batch,p,low,true,()=>{
      member(top(-.033),top(.004),.114,.114,brass,.65,low?8:12,.97)
      member(top(-.004),top(.01),.114,.114,0xab784a,.72,low?8:12,.68)
      if(!low)member(top(-.035),top(-.026),.118,.118,0x654631,.65,12,.97)
    })
    if(!low){
      // Narrow flecks of exposed primer, bedded in the 45 mm face.
      for(const side of [-1,1]) {
        const chip=p.clone().add(new Vector3(side<0?-.012:.021,-.103+.034*rand(),.04488))
        member(chip,chip.clone().add(new Vector3(side<0?.005:.002,.005+.012*rand(),0)),
          .0014,side<0?.0046:.0021,0x9d7248,.51,4,.47,Z)
      }
    }
    // The signal rail takes off from the last turn at the foot of
    // the stairs and runs into the first turn at the deck. Keep the
    // heaving line and its bight on the opposite face of the post.
    const foot=z===-36&&x<1
    const binding=(t:number)=>{
      const a=z===-26 ? (.25+2.5*t)*TAU : t*3*TAU
      const tied=z===-36&&(foot?t>.5:t<.5)
      const turn=.5+.5*Math.cos(Math.PI*Math.min(1,13*Math.min(t,1-t)))
      const tuck=tied ? 0 : .025*turn*(t>.5?-1:1)
      const r=.0601-.0037*Math.cos(4*a)+.0008*Math.sin(a+z+x)+(tied?.005*turn:0)
      if(z===-26) {
        // Two turns climb over the crossbar between the brass cap
        // and backing plate. Mirror them at the far end of the bar.
        const s=Math.min(1,Math.max(0,(Math.cos(a)+Math.sin(a)+1.28)/1.66))
        const lift=s*s*(3-2*s)
        const h=(-.038+.07*t)*(1-lift)+(.062+.048*t)*lift+tuck*.8
        return p.clone().add(new Vector3((x<2?1:-1)*r*Math.sin(a),h-.15,-r*Math.cos(a)))
      }
      const h=-.197+.081*t+tuck-(z===-31?.082:0)
      return p.clone().add(new Vector3(r*Math.sin(a),h,-r*Math.cos(a)))
    }
    sweep(binding,low?32:60,low?5:7,.0145,hemp,false,3,Y,true)
    const shoe=new Vector3(p.x,toe-.028,p.z+.039)
    member(shoe.clone().addScaledVector(Y,-.09),shoe.clone().addScaledVector(Y,.088),.027,.076,iron,.8,0,1,Z)
    bolt(shoe.clone().addScaledVector(Y,.063))
    // The shoe folds under the post. Its two cheeks are let into the
    // planks, especially visible from the boat side of the crossbar.
    if(x>1.9){
      const ankle=new Vector3(p.x,toe+.005,p.z)
      member(ankle.clone().addScaledVector(Y,-.036),ankle.clone().addScaledVector(Y,.013),
        .113,.13,iron,.82)
      if(!low){
        member(ankle.clone().addScaledVector(Y,.012),ankle.clone().addScaledVector(Y,.021),
          .116,.127,brass,.71,0,.91)
        const heel=ankle.clone().addScaledVector(Z,-.041)
        member(heel.clone().addScaledVector(Y,-.079),heel.clone().addScaledVector(Y,.092),
          .018,.072,iron,.71,0,1,Z)
        bolt(heel.clone().addScaledVector(Y,.062),.022,new Vector3(0,0,-1))
      }
    }
    return p.addScaledVector(Y,-.15)
  }
  // A cork ring in a worn canvas jacket hangs at the boat landing. The
  // four lashings divide the grab line into loose arcs around the float.
  {
    const z=-26
    const left=stanchion(z,1.992,2.337,chalk)
    const right=stanchion(z,2.564,2.337,chalk)
    const centre=left.clone().lerp(right,.5)
    centre.y=1.999
    centre.z+=.06
    const rim=(t:number,r:number)=>new Vector3(centre.x+r*Math.cos(t*TAU),
      centre.y+r*Math.sin(t*TAU),centre.z)
    // Recess the crossbar behind the posts. Its front face clears
    // the back of the canvas, leaving the weight on the brass hook.
    const barL=left.clone().addScaledVector(Z,-.037)
    const barR=right.clone().addScaledVector(Z,-.037)
    member(barL,barR,.067,.096,oak)
    // Backing plates and through-bolts carry the cantilevered hook.
    const rear=new Vector3(0,0,-1)
    for(const station of [.06,.5,.94]){
      const pad=barL.clone().lerp(barR,station).addScaledVector(Z,-.032)
      const half=station===.5 ? .061 : .036
      member(pad.clone().addScaledVector(X,-half),pad.clone().addScaledVector(X,half),
        .018,.085,iron,.67)
      for(const dy of low?[0]:[-.022,.022])bolt(pad.clone().addScaledVector(Y,dy),.018,rear)
    }
    for(const p of [left,right]){
      // Put the through-pin below the binding so it cannot cut the hemp.
      const strap=p.clone().addScaledVector(Z,.043)
      member(strap.clone().addScaledVector(Y,-.095),strap,.012,.047,iron,.82,0,1,Z)
      bolt(strap.clone().addScaledVector(Y,-.071),.022)
    }
    // A hooked support passes through the ring opening. Its tip returns
    // in front of the canvas so a swell will not knock the float loose.
    // Under load the inner fabric presses into the saddle by 4–6 mm.
    // A mere tangent would leave a gap on the coarser circular section.
    const support=[[.191,-.096],[.161,-.082],[.137,-.062],[.133,-.032],[.133,.032],
                   [.135,.05],[.139,.064],[.151,.075],[.165,.078],[.181,.078]]
    sweep(t=>{
      const [h,d]=support[Math.round(t*9)]
      return new Vector3(centre.x,centre.y+h,centre.z+d)
    },9,low?7:10,.019,0xbb8e58,false,.69,X)
    const hook=centre.clone().addScaledVector(Y,.17).addScaledVector(Z,.078)
    member(hook,hook.clone().addScaledVector(Y,.018),.042,.042,brass,.75,low?7:12,.97)
    if(!low)member(hook.clone().addScaledVector(Y,.016),hook.clone().addScaledVector(Y,.026),
      .043,.043,0xcb9f68,.71,10,.57)

    // The canvas jacket has four doubled white bands. Give the folded
    // edges their own loops so red does not bleed across the whole band.
    const jacket=positions.length/3, sides=low?10:16
    const joins=[.328,.343,.357,.368,.419,.47,.5,.53,.581,.632,.643,.657,.672]
    const profile=low?[0,.125,.24,.337,.352,.5,.648,.663,.76,.875]:
      [0,.052,.105,.16,.22,.275,...joins,.725,.78,.84,.895,.948]
    const rings=4*profile.length
    const cloth=(t:number,a:number,r:number)=>{
      // Bias the folds toward the inside of the curve. The canvas on
      // the outside stays stretched until it reaches a doubled band.
      const tuck=.5-.5*Math.cos(a)
      const dart=(.00081+.00123*tuck)*Math.sin(24*TAU*t+2*a+.8*Math.cos(7*TAU*t))
        +.00067*Math.cos(12*TAU*t-5*a)
      const gather=.0036*Math.max(0,1-18*Math.abs(t*4%1-.5))**2
      const width=r+dart-gather
      return rim(t,.197+width*Math.cos(a)).addScaledVector(Z,.954*width*Math.sin(a))
    }
    for(let i=0;i<rings;i++){
      const turn=profile[i%profile.length]
      const t=(Math.floor(i/profile.length)+turn)*.25
      const edge=Math.abs(turn-.5)
      const white=edge<=.149, hem=white&&edge>.135
      const dirty=!white&&edge<.169
      const radius=.052+(white ? .002:0)+(hem ? .0014:0)
      tint.setHex(hem ? 0xbbab8d:white ? 0xeadcc0 : dirty ? 0x802a1c:0xc34b2e)
      for(let k=0;k<sides;k++){
        const a=TAU*k/sides
        const p=cloth(t,a,radius)
        positions.push(p.x,p.y,p.z)
        const sun=.84+.17*Math.cos(a)*Math.sin(TAU*t)
        // Salt stains along the lower arc and a darker fold against
        // the hook. Contact is strongest beside each narrow lashing.
        const clip=Math.max(0,1-9*edge)
        const sag=Math.max(0,-Math.sin(TAU*t))
        const pinch=Math.max(0,Math.sin(TAU*t))**32*Math.max(0,-Math.cos(a))
        const shade=(.83+.29*rand())*sun*(1-.37*clip*clip-.42*pinch-.095*sag*sag)
        colors.push(tint.r*shade,tint.g*shade,tint.b*shade)
        // Carry the weave across the closure without a UV pole on the
        // camera-facing side of the ring.
        uv.push((p.x-centre.x)*2.54+(p.z-centre.z), (p.y-centre.y)*1.87)
        alloy.push(2)
        const j=jacket+i*sides, l=jacket+((i+1)%rings)*sides
        const h=(k+1)%sides
        indices.push(j+h,j+k,l+h,j+k,l+k,l+h)
      }
    }
    // A corded seam joins the front and back panels.
    for(const sign of low?[1]:[1,-1]){
      sweep(t=>cloth(t,sign*.68,.0525),low?48:88,low?4:5,.0036,
        t=>Math.abs(t*4%1-.5)<.149?0xc5af80:0x862616,true,2)
    }
    // The grab rope is gathered into each lashing. It sags on the
    // sides and hangs clear of both the hook and the planking below.
    const line=(t:number)=>{
      const a=t*TAU,bow=Math.abs(Math.cos(a*2)),across=Math.cos(a)
      const p=rim(t,.259+bow*(.025+.009*Math.sin(a)+.003*across))
      p.y-=bow*(.016+.017*across*across+.003*Math.sin(2*a))
      p.z+=.014*bow*(1+.83*across+.14*Math.sin(3*a))
      return p
    }
    // Wear and compression under each of the four seizings.
    sweep(line,low?72:192,low?6:9,t=>.0119-.0024*Math.exp(-62*Math.abs(Math.cos(t*TAU*2))),
      t=>Math.abs(Math.cos(t*TAU*2))<.157?0xa48965:0xd1b689,true,3,Z,true)
    for(let i=0;i<4;i++){
      const t=(i+.5)/4
      const tangent=new Vector3(-Math.sin(TAU*t),Math.cos(TAU*t),0)
      const lashing=(u:number)=>rim(t,.204+.063*Math.cos(TAU*u)).addScaledVector(Z,.055*Math.sin(TAU*u))
      for(const shift of low?[0]:[-.006,.006]){
        sweep(u=>lashing(u).addScaledVector(tangent,shift),low?14:24,low?4:6,low?.009:.006,hemp,true,3,tangent)
      }
      const eye=line(t)
      member(eye.clone().addScaledVector(tangent,-.019),eye.clone().addScaledVector(tangent,.019),
        .03,.03,0x775337,3,low?5:7)
      if(i===1)tail(eye.clone().addScaledVector(Z,.012),-1)
    }
    repair(z,2.06,.133)
  }

  // The old rear stair has a single tie post. The signal landing has
  // a handline spanning the top of the steepest lift.
  for(const z of [-31,-36]) {
    const end=stanchion(z,z===-31 ? 2.12 : 2.27,z===-31 ? 2.077 : 2.39,z===-31?iron:chalk)
    if(z===-36) {
      const begin=stanchion(z,.795,1.472,brick)
      const a=begin.clone().add(new Vector3(-.009,.034,-.062))
      const b=end.clone().add(new Vector3(.009,-.047,-.062))
      sweep(t=>{
        const p=a.clone().lerp(b,t)
        p.y-=.358*t*(1-t)
        p.z-=.008*Math.sin(t*Math.PI)
        return p
      },low?32:108,low?6:9,t=>.015+.006*Math.min(1,20*Math.min(t,1-t)),hemp,false,3,Z,!low)
      repair(z,2.401,.158)
    } else {
      const a=end.clone().addScaledVector(X,-.136)
      const b=end.clone().addScaledVector(X,.136)
      member(a,b,.054,.057,iron,.85,8)
      for(const sign of [-1,1]){
        const tip=end.clone().addScaledVector(X,sign*.126)
        member(tip,tip.clone().addScaledVector(X,sign*.018),.067,.067,brass,.69,low?7:10,.88)
      }
    }
    // Coiled heaving line knotted to its cleat.
    const knot=end.clone().addScaledVector(X,z===-31?.078:0)
    const coil=(t:number)=>{
      const angle=t*TAU*(low?2:3)
      const drop=1-Math.cos(angle)
      const spread=.062+.014*t+.006*drop
      return new Vector3(knot.x+spread*Math.sin(angle)-.006*drop,
        knot.y+.004-drop*((z===-31?.077:.099)+.009*t),knot.z+.056+.053*t-.003*drop)
    }
    sweep(coil,low?36:72,low?5:7,.0125,0xb89a70,false,3)
    // Hang the short coil from the cleat, clear of the shoe bolt.
    // The signal landing's coil is tucked into the post lashing.
    const cleat=z===-31
    const eye=knot.clone().addScaledVector(Z,cleat?.041:.086)
    sweep(t=>eye.clone().add(new Vector3(0,(cleat?.045:.021)*Math.sin(t*TAU),
        (cleat?.080:.035)*Math.cos(t*TAU))),
      low?10:16,low?4:5,.009,0x8d6745,true,3,X)
    tail(coil(1),1)
  }
  // The southern stone step also serves as a mooring point.
  {
    const p=new Vector3(roadX(-46.27)+2.21,1.64,-46.27)
    const stock=(y:number)=>p.clone().addScaledVector(Y,y)
    const sides=low?10:16
    member(p,stock(.243),.122,.122,black,.84,sides,.86)
    member(stock(.028),stock(.078),.199,.196,iron,.83,sides,.92)
    member(stock(.075),stock(.097),.14,.141,0x644739,.77,sides,.91)
    member(stock(.223),stock(.237),.14,.14,0x61402d,.84,sides,1.23)
    member(stock(.236),stock(.258),.181,.179,brass,.84,sides,.96)
    member(stock(.256),stock(.267),.171,.169,0x956142,.7,sides,.86)
    for(const dx of [-1,1]){
      const at=stock(.075).add(new Vector3(.046*dx,0,.06))
      bolt(at,.019,Y)
    }
    // A mooring warp finished in a tucked eye. The short tail drops over
    // the seaward edge so there is no loose line across the landing.
    const wrap=(t:number)=>{
      // Leave the top winding tangent to the loose line, turning
      // out across the stone, and bury the first end in the turn.
      const a=TAU*(.25+2.56*(1-t))
      const r=.072+.001*Math.sin(a)
      return stock(.107+.082*t).add(new Vector3(r*Math.cos(a),0,r*Math.sin(a)))
    }
    const strands=low?6:9
    sweep(wrap,low?34:76,strands,.0174,hemp,false,3,Y,!low)
    const join=positions.length
    const drape=new CatmullRomCurve3([[0,.189,.073],[.053,.183,.09],[.12,.112,.109],
      [.188,.067,.13],[.241,.066,.152],[.282,.064,.169],[.314,.043,.178],
      [.329,.004,.179],[.332,-.074,.183],[.322,-.166,.186]].map(v=>p.clone().add(new Vector3(...v))))
    const tailAt=(t:number)=>drape.getPoint(t)
    // Keep the section facing the same way as it pitches from
    // horizontal to vertical. The two UV islands share the cut.
    sweep(tailAt,low?16:38,strands,.0165,0xba9b74,false,3,new Vector3(1,1,0),!low)
    const stride=3*(strands+1)
    for(let k=0;k<stride;k++){
      positions[join+k]=positions[join+k-stride]
      colors[join+k]=colors[join+k-stride]
    }
    const tip=tailAt(1)
    member(tailAt(.97),tip.clone().addScaledVector(Y,-.009),.038,.039,0x68503b,3,low?7:10,.83)
    tail(tip,1)
  }
  repair(-21,2.37,.125)
  repair(-41,2.13,.183)
  repair(-51,2.43,.099)

  // Two short oak outriggers are let into the ledgers beneath the
  // skiff landing. A wrought knee returns the load to the lower rail.
  for(const side of [-1,1]){
    const x=roadX(-26.308)+(side<0 ? 1.992 : 2.564)
    const at=(dz:number,y:number,dx=0)=>new Vector3(x+dx*side,y,-26+dz)
    member(at(-.624,1.599),at(-.19,1.599),.15,.134,oak)
    member(at(-.555,1.552),at(-.244,1.421,-.055),.06,.05,iron,.79)
    member(at(-.571,1.599,.075),at(-.238,1.599,.075),.013,.071,iron,.84)
    const axis=X.clone().multiplyScalar(side)
    for(const dz of [-.53,-.31])bolt(at(dz,1.599,.08),.026,axis)
  }

  if(low)return
  // The drier underside of a repair stays dark. Small irregular groups
  // of shellfish follow the timber lower down, around its drying band.
  for(const z of [-21,-26,-36,-41,-51,-56]) {
    const pair=z!==-36&&z!==-51
    const x=roadX(z)+2.23, bed=seabed(x,z)-.22
    const dz=pair ? .167 : 0
    for(let i=0;i<16;i++) {
      const y=(i<6 ? .326 : .753)+.136*(rand()-.5)
      const f=(y-bed)/(1.455-bed)
      const theta=rand()*1.25-.24
      const normal=new Vector3(Math.cos(theta),0,Math.sin(theta))
      const p=new Vector3(x+.1*(1-f),y,z+dz*(1.7-.7*f))
      const r=(pair ? .134 : .196)*1.13*(1-.15*f)
      const size=.018+.034*rand()
      member(p.clone().addScaledVector(normal,r-.024),p.clone().addScaledVector(normal,r+size*.44),
             size,size*1.17,rand()<.42?shell:0x4a4541,0,5,.64)
    }
  }
}
