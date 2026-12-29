import { Color, Vector3 } from 'three'
import type { Landing } from './stock'

type Stock = 'deck'|'tread'|'cleat'|'gangboard'

/** The walking surface has three distinct cuts. The stair treads sit on
 * notched stringers. The narrow cleats cross a continuous sloping plank.
 * Beyond both is a deck of three boards laid across short bearers. */
export function carpentry(batch:Landing,low:boolean,rnd:()=>number) {
  const {positions,colors,uv,alloy,indices}=batch
  const tone=new Color()
  let omitted=0

  function board(kind:Stock,a:Vector3,b:Vector3,across:Vector3,w:number,h:number,
                 hex:number,wear:number,cleats=0) {
    const u=rnd(),v=rnd(),s=Array.from({length:16},rnd)
    const len=a.distanceTo(b),half=w/2,deep=h/2
    const narrow=kind==='cleat',deck=kind==='deck'
    const step=narrow||kind==='tread'
    tone.setHex(hex).multiplyScalar(wear)
    const span=cleats ? (low?10:2*cleats) : 0
    const rows=span ? [0,.006,...Array.from({length:span-1},(_,i)=>(i+1)/span),.994,1]
      : low ? [0,.02,.115,.32,.68,.885,.98,1]
      : [0,.016,.07,.115,.159,.26,.42,.58,.74,.841,.885,.93,.984,1]
    // A drying check opens at the saw cut and runs with the grain.
    // The narrow channel tapers into sound wood before the next bearing.
    const split=s[0]<.42 ? 0 : s[0]<.76 ? 1 : -1
    const axis=(s[1]>.5 ? 1:-1)*half*(narrow?.29+.115*s[2]:.18+.36*s[2])
    const reach=(.084+.16*s[3])/len
    const scuff=.012+.018*s[4], wave=s[5]*7
    const radius=Math.min(narrow?.005:.011,half*.18)
    // A boot rounds the downhill arris, well between the fasteners.
    // On an occasional end a short splinter has broken off the same edge.
    const path=.5+.14*(s[10]-.5), track=.2+.12*s[12]
    const chip=step && s[15]>.62 ? .54+.46*s[8] : 0
    const endTrim=(front:boolean)=>step||deck ? .011*s[front?6:12] : 0
    const base=positions.length/3
    let previous=base, firstWidth=0, lastWidth=0
    for(let j=0;j<rows.length;j++){
      const t=rows[j],end=j===0||j===rows.length-1
      const edge=Math.min(t,1-t)
      const bite=Math.max(0,1-(split===1?1-t:t)/reach)*Math.abs(split)
      const cut=axis+half*.024*Math.sin(wave+13*t)
      const gap=(narrow?.0017:.0028)*(.71+1.05*bite)
      const shake=s[j%16]
      const rubbed=1-Math.abs(2*t-1)
      const walk=step?Math.max(0,1-Math.abs(t-path)/track):0
      const polish=walk*(2-walk)*(.56+.44*s[3])
      const damage=chip*Math.max(0,1-(s[6]>.5 ? t:1-t)/(.036+.057*s[11]))
      const whisker=Math.sin(19*t+wave)
      const file=radius*(.66+shake*.39)
      const tooth=Math.max(0,1-Math.abs(t-s[7])/scuff)
      const lost=end?(.24+.36*s[8]):.17*whisker*whisker
      const left=half-file*(lost+tooth*.61+.19*(1-shake))-damage*(narrow?.004:.007)
      const right=half-file*(lost+.17*shake)
      // Stop the bevel short of the lip of an open drying check.
      const nose=Math.min(left+cut-gap-.001,file+(narrow?.0055:.009)*(polish+damage))
      const crown=deep-(end?radius*(.46+.27*s[9]):0)
      const fatigue=(narrow?.0013:.0036)*rubbed
      const along=end ? t+(j?-1:1)*endTrim(j!==0) : t
      const px=a.x+(b.x-a.x)*along,py=a.y+(b.y-a.y)*along,pz=a.z+(b.z-a.z)*along
      const start=positions.length/3
      // The ends wick up water first, while scuffed high spots expose
      // warmer latewood. Keep the sheltered sole out of the boot path.
      const damp=step?Math.max(0,1-edge/.2)*(.18+.16*s[9]):0
      function put(x:number,y:number,shade:number) {
        positions.push(px+x*across.x,py+x*across.y+y,pz+x*across.z)
        uv.push(u+(x+.45*y)/.42,v+t*len/2.1)
        const value=shade*(.86+.19*shake+.12*whisker)*(1-damp)
        const exposed=y>0?polish:0
        colors.push(tone.r*value*(1+.36*exposed),tone.g*value*(1+.18*exposed),tone.b*value)
        alloy.push(cleats?-2-t*cleats:0)
      }
      // Retain the full bearing across each board. Erosion takes most
      // from its raised, exposed nose, rounding and thinning the edge.
      // House the underside of each cleat in the cupped face of the
      // gangboard. The crown and the nail centres stay on their grade.
      const sole=-deep-(narrow?.0023:0)
      put(-left+file,sole,.48)
      put(right-file,sole,.49)
      put(right,sole+file,.55)
      put(right,crown-file,.68)
      if(!low)put(right-file*.26,crown-file*.24,.94)
      function surface(x:number,shade:number,depth=0){
        const f=Math.abs(x)/half
        const washer=cleats?0:Math.max(0,1-Math.abs(edge-(deck?.17:.115))*13)
        const lees=washer*Math.max(0,1-20*Math.abs(x))
        const hollow=narrow ? .00024 : .0014+.0015*s[11]
        const y=crown-depth-(1-f*f)*hollow*rubbed
          -Math.max(0,-x/half)*fatigue-.0005*lees
        const stain=low&&step?.63:.48
        put(x,y,shade*(1-stain*lees))
        const i=colors.length
        colors[i-2]*=1-.24*lees
        colors[i-1]*=1-.36*lees
      }
      surface(right-file,.91)
      if(!low)surface((right-file+cut+gap)/2,1+.19*rubbed)
      // The two lips coincide with sound wood away from the split. Keep
      // both through the first closed row so the fissure tapers fully.
      const neighbor=split===1?1-rows[Math.min(j+1,rows.length-1)]:rows[Math.max(0,j-1)]
      const join=!low&&(!split||neighbor>=reach)
      if(join)omitted+=end?4:2
      if(!join)surface(cut+gap,1.04-.3*bite)
      surface(cut,1.04-.96*bite,bite*(narrow?.005:.010))
      if(!join)surface(cut-gap,1.04-.3*bite)
      if(!low)surface((cut-gap-left+nose)/2,1.06+.19*rubbed)
      surface(-left+nose,1.18+.29*rubbed)
      if(!low)put(-left+nose*.26,crown-nose*.32-fatigue,1.13)
      put(-left,crown-nose-fatigue,.76)
      put(-left,sole+file,.58)
      const n=positions.length/3-start
      if(!j)firstWidth=n
      else if(n===lastWidth){
        for(let k=0;k<n;k++){
          const x=start+k,y=start+(k+1)%n
          indices.push(x-n,y-n,y,x-n,y,x)
        }
      } else {
        // Across the one transition, fan the three split samples
        // (7, 8, 9 in the full section) into the single joined sample.
        const full=Math.max(n,lastWidth)
        const column=(k:number,width:number)=>width===full?k:k-Math.max(0,Math.min(2,k-7))
        let a=previous,c=start
        for(let k=1;k<=full;k++){
          const b=previous+column(k%full,lastWidth),d=start+column(k%full,n)
          if(a!==b)indices.push(a,b,d)
          if(c!==d)indices.push(a,d,c)
          a=b; c=d
        }
      }
      previous=start
      lastWidth=n
    }
    // A separate end normal keeps the saw plane crisp. A fan centred
    // directly beneath the fissure leaves its hollow open at the rim.
    for(const j of [0,rows.length-1]){
      const n=j?lastWidth:firstWidth,offset=j?previous:base
      const p=(j?b:a).clone().lerp(j?a:b,endTrim(j!==0))
      const cut=axis+half*.024*Math.sin(wave+(j?13:0))
      const center=positions.length/3
      positions.push(p.x+across.x*cut,p.y+across.y*cut,p.z+across.z*cut)
      const soak=step?.82-.16*s[9]:1
      colors.push(.78*tone.r*soak,.67*tone.g*soak,.54*tone.b*soak)
      const ux=.5+(s[13]-.5)*.16,uy=.5+(s[14]-.5)*.28
      uv.push(ux+cut,uy)
      alloy.push(-1)
      for(let k=0;k<n;k++){
        const i=3*(offset+k)
        const x=cleats?p.z-positions[i+2]:positions[i]-p.x
        const y=positions[i+1]-p.y-across.y*x
        positions.push(positions[i],positions[i+1],positions[i+2])
        colors.push(colors[i]*.95,colors[i+1]*.86,colors[i+2]*.74)
        uv.push(ux+x,uy+y)
        alloy.push(-1)
        const c=center+1+k,d=center+1+(k+1)%n
        if(j)indices.push(center,c,d)
        else indices.push(center,d,c)
      }
    }
  }

  // Saw a seat into each stringer. A continuous inclined top would break
  // through the high side of a level tread, particularly at the first lamp.
  function stringer(a:Vector3,n:number,rise:number,hex:number){
    const u=rnd(),v=rnd(),s=Array.from({length:16},rnd)
    tone.setHex(hex)
    function vertex(x:number,y:number,z:number,light:number){
      const i=positions.length/3
      positions.push(a.x+x,a.y+y,a.z+z)
      const shade=light*(.77+.36*s[(i+omitted)%16])
      colors.push(tone.r*shade,tone.g*shade,tone.b*shade)
      uv.push(u+(y-x*rise/1.8+.47*z)/.42,v+(x+.44*y)/2.1)
      alloy.push(0)
      return i
    }
    function quad(i:number,j:number,k:number,l:number){
      indices.push(i,j,k,i,k,l)
    }
    let left=0,right=0
    for(let i=0;i<n;i++){
      const x=.024+i*1.8/n,xx=.024+(i+1)*1.8/n
      const seat=rise*(i+.5)/n-.042
      function across(x:number,y:number,light:number){
        const f=vertex(x,y,.0545,light)
        vertex(x,y,-.0545,light)
        return f
      }
      const foot=i?right:across(x,x*rise/1.8-.221,.68)
      right=across(xx,xx*rise/1.8-.221,.68)
      const back=across(x,seat,.72)
      const top=across(xx,seat,.72)
      const ref=i?left:back
      quad(foot,right,top,ref)
      quad(foot+1,ref+1,top+1,right+1)
      if(i)indices.push(ref,top,back,ref+1,back+1,top+1)
      quad(back,top,top+1,back+1)
      quad(foot,foot+1,right+1,right)
      const step=i?left:foot
      quad(step,back,back+1,step+1)
      if(i===n-1)quad(right,right+1,top+1,top)
      left=top
    }
  }
  return {board,stringer}
}
