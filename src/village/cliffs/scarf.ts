import type { Batch, Point } from '../batch'

const {sin,cos,tanh,exp,PI}=Math, tau=2*PI
const slope=.1625/.344,flat=1/Math.hypot(1,slope),steep=slope*flat
const roll=(x:number,r:number)=>exp(-x*x/(r*r))

/** A wool scarf caught on the east handrail. Work around the round grip
 * in the plane normal to the rail. Past its equator each end hangs under
 * its own weight, with the wind lifting the lighter outer folds. */
export function scarf(b:Batch){
  const n=b.low?12:20
  const garnet=0x89332f, madder=0x9b3c32, border=0x752f2d, cream=0xc4a987
  const row=(side:number,a:number,f:number,t:number,layer:number,gain?:number[],ivory=false):Point=>{
    // Let the two courses of pale weft wander a few threads either way.
    if(ivory)f+=.008*sin(33*t+side)+(f>.78?.006:-.006)*cos(21*t+side)
    const z=-70.064-.738*t+.012*sin(7*t)
    const y=4.026-(71.12+z)*slope
    // The shoulder eases over the raised ferrule on the third upright.
    const u=Math.min(1,Math.max(0,(.137-Math.abs(z+70.242))/.057))
    const seat=(b.low&&a!==0?.0423:.04035)+.0076*u*u*(3-2*u)+.0002*sin(14*t)
    const r=seat+(layer+1)*(.003+.0037*f)
    const turn=side*a*PI*.5, arc=r*cos(turn)
    // Pull width into two unequal rolls. Each crease tucks behind the
    // raised side of a roll. Both disappear at the iron, leaving the
    // grip and ferrule to carry the whole width of the scarf.
    const p=t-.25+.026*side-.084*side*f
    const q=t-.71-.04*side+.092*side*f+.018*sin(4*f)
    const ridge=roll(p,.072)+.83*roll(q,.098)
    const tuck=roll(p-.096,.063)+.88*roll(q+.111,.074)
    const load=f*(1.8-.8*f)
    const gather=.021*load*(tanh((p-.047)/.074)+tanh((q+.056)/.09))
    const fold=load*(.051*ridge-.031*tuck)
    const pleat=sin(15*t+.91*side+1.36*f)+.4*cos(22*t+side-1.23*f)
    const corner=f*f*f*((1-t)**6+.67*t**5)
    if(gain){
      const light=layer>0?1:.54
      const fade=ivory?.79+.113*sin(31*t+side+f*12)+.063*cos(57*t+side):
        .91+.061*sin(53*t+5*f)+.044*cos(18*t+6*side)
      const shade=1+load*(.17*ridge-.43*tuck)+.065*pleat*f
      gain.push(light*fade*shade*(t===0||t===1?.73:1))
    }
    // Let the long end draw down beyond the nearer hem. Only the loose
    // corners turn up, and the two faces shear past one another a little.
    const loose=f*f*(.027+.011*cos(5.9*t-.93*side))
    const bell=.067+.025*cos(5.9*t-.93*side)+.012*pleat
    const height=.417+.054*side+.04*sin(5*t+side)+.011*cos(14*t-1.4*f)
    return [19.27+r*sin(turn)+side*(.058*f+bell*f**1.46+fold+.026*corner)+loose,
      y+flat*arc-height*f+load*(.012*ridge-.009*tuck)+.041*corner+.32*loose,
      z+steep*arc+gather+f*(.026*side+.032*(t-.5))+.005*f*f*pleat-.32*loose]
  }
  let previous=-1
  function course(side:number,a:number,f:number,color:number){
    // The two plies return at the selvedges. Keep their vertices shared
    // along the body so the light glides across the creases.
    const points:Point[]=[], gain:number[]=[]
    for(const layer of [1,-1]){
      for(let k=0;k<=n;k++){
        const i=layer>0?k:n-k,t=i/n
        points.push(row(side,a,f,t,layer,gain,color===cream))
      }
    }
    const distance=side*(f*.421+a*.067)
    // The cable atlas begins at U=31.1. Keep the entire wool surface
    // inside the finer thread band, also at the outermost selvedge.
    previous=b.ring(points,previous,color,gain,-2.3-distance*2.9,.106)
    if(f===1)for(let j=0;j<n;j++){
      const end=points.length-1-j
      b.quad(points[j],points[j+1],points[end-1],points[end],border,'joinery')
    }
  }
  // The stripe belongs to the fabric, so its borders turn with every fold.
  const ends=b.low?[1,.855,.811,.754,.709,.389,0]:[1,.961,.847,.819,.751,.717,.48,.225,0]
  const panel=(side:number,f:number)=>course(side,1,f,f>.83?border:f>.73?cream:f>.45?madder:garnet)
  for(const f of ends)panel(1,f)
  const crown=b.low?4:6
  for(let i=1;i<crown;i++)course(1,1-2*i/crown,0,garnet)
  for(let k=ends.length-1;k>=0;k--)panel(-1,ends[k])

  // Tie the yarn to the actual cut edge between successive mesh points.
  // Each knot opens into a pair of loose ends of slightly different lengths.
  const count=b.low?16:22
  for(const side of [-1,1])for(let k=0;k<count;k++){
    const t=(k+.5+.1*sin(37*k+side))/count
    const j=Math.floor(n*t),u=n*t-j
    const p=row(side,1,1,j/n,0),q=row(side,1,1,(j+1)/n,0)
    const [x,y,z]=p.map((a,i)=>a+(q[i]-a)*u)
    const phase=k*2.395+side
    const length=.059+.015*sin(phase)+.012*cos(17*t+side)+.006*sin(k*4.15)
    function yarn(prev:number,f:number,width:number,tone:number,split=0,tip=false){
      const spread=split*(.0018+.0035*f)
      const px=x+f*(.014+.01*sin(phase+f)+.011*cos(15*t))+.009*side*f*(1-f)+spread*sin(phase)
      const py=y+.002-f*length
      const pz=z+f*(.008*cos(phase)+.004*sin(phase+f*4)-.008)+spread*cos(phase)
      const points:Point[]=[],gain:number[]=[]
      for(let i=0;i<3;i++){
        const a=tau*i/3+phase+f*.73
        points.push([px+width*cos(a),py,pz+width*sin(a)])
        gain.push(.87+.15*sin(a*2)+.098*sin(k+f*7))
      }
      const next=b.ring(points,prev,tone,gain,-3.61-f*.072,width)
      if(tip)b.tri(points[0],points[1],points[2],tone,'joinery')
      return next
    }
    const flax=k%4===1?0xb59473:k%3?0x995f48:0x883f34
    const root=yarn(-1,0,.0046,0x793f36)
    const knot=yarn(root,.135,.0071,0x9f6950)
    if(b.low){
      yarn(yarn(knot,.52,.0047,flax),1,.0032,flax,0,true)
    }else{
      yarn(knot,.232,.0042,0x935539)
      for(const s of [-1,1]){
        const tone=s===1?flax:0xa5765c
        const start=yarn(-1,.18,.0031,tone,s)
        yarn(yarn(start,.61,.003,tone,s),1+s*.092,.0024,tone,s,true)
      }
    }
  }
}
