import {
  type BufferGeometry, CatmullRomCurve3, LatheGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three'
import { BRONZE, CORD, IRON } from './wear'

type Fit = (geometry: BufferGeometry, paint: string, kind: number, u: number, v: number) => void
const {sin,cos,PI}=Math, tau=PI*2
const turn = (section:number[][], sides:number) => {
  const g=new LatheGeometry(section.map(([r,h])=>new Vector2(r,h)),sides)
  // A rolled end has just one triangle per sector at its pole.
  if(section[0][0]===0 || section[section.length-1][0]===0) {
    const count=section.length, indices:number[]=[]
    for(let i=0;i<sides;i++)for(let j=0;j<count-1;j++){
      const a=i*count+j, b=a+count
      if(section[j][0])indices.push(a,b,a+1)
      if(section[j+1][0])indices.push(b,b+1,a+1)
    }
    g.setIndex(indices)
  }
  g.normalizeNormals()
  return g
}

/** Local +Z points from the line into the wood. The animated painter
 * doubles back in a vertical plane, so thread the pin across the splice. */
export function fittings(fit:Fit, index:number, low:boolean, inset:number) {
  const hot='#80533b', cool='#776f65'
  const nail=(n:number,r:number)=>turn(low?
    [[r,-.005],[r,.002],[r*.65,.009],[0,.011]]:
    [[r,-.005],[r,.002],[r*.9,.005],[r*.55,.009],[0,.011]],n)
  for(const upper of [false,true]) {
    const h=upper?.012:-.53, radius=upper?.157:.189
    const r=radius+(upper?.012:.015), lean=-.018*h
    // Rolled iron strap drawn around the taper of the timber. The return
    // lips are buried in the wood even at the lowest radial sample.
    const collar=turn([
      [r-.026,-.031],[r-.002,-.031],[r+.001,-.027],
      [r-.001,.027],[r-.004,.031],[r-.026,.031],
    ],low?18:32)
    const points=collar.getAttribute('position')
    for(let j=0;j<points.count;j++) {
      const x=points.getX(j), z=points.getZ(j), angle=Math.atan2(x,z)
      const bend=.0025*sin(3*angle+h+index)+.0012*cos(8*angle-index)
      const press=1+.004*cos(5*angle+2*h+index)
      points.setXYZ(j,x*press+lean,h+points.getY(j)+bend,inset+z*press)
    }
    fit(collar,upper?'#796153':'#735142',IRON,4,.25)
    for(let i=0;i<7;i++){
      const clear=upper ? (i===3?-.10:i===4?.10:0) : 0
      const a=i*tau/7+(upper?.013:.28)+.035*sin(8*i+index)+clear
      const head=nail(low?5:7,.0135+.0007*sin(3*i+index))
      const b=r-.0005
      fit(head.rotateX(PI/2).rotateY(a).translate(lean+b*sin(a),h+.002*sin(1.4*i),inset+b*cos(a)),
        (i+index)%4?'#99846d':hot,IRON,.29,.092)
    }
  }

  // The cheek roots pass into the upper strap. Both jaws flare at the
  // outside end to house the round pin, held by a peened head on each side.
  for(const sign of [-1,1]) {
    const jaw=turn(low?
      [[0,-.022],[.016,-.015],[.017,.009],[.013,.05],[.022,.079],[.019,.092]]:
      [[0,-.022],[.010,-.020],[.016,-.014],[.017,.004],[.014,.016],[.013,.057],
        [.019,.069],[.022,.076],[.019,.092]],low?7:12)
    fit(jaw.rotateX(PI/2).translate(.046*sign,.014,0),cool,IRON,.48,.56)
    const head=nail(low?6:9,.014)
    fit(head.rotateZ(-sign*PI/2).translate(.060*sign,.014,-.005),'#a38b65',BRONZE,.32,.086)
  }
  const bar=turn([[.008,-.061],[.008,.061]],low?7:10)
  fit(bar.rotateZ(PI/2).translate(0,.014,-.005),'#b19976',IRON,.29,.53)

  // Hang the spare ring to starboard so the rising painter clears it.
  // Gravity tips its foot out, clear of the coils behind it.
  const hanger=(g:BufferGeometry)=>g.translate(0,0,-inset).rotateY(-.733).translate(0,0,inset)
  const staple=new CatmullRomCurve3([
    new Vector3(0,.006,.090),new Vector3(0,.010,.057),new Vector3(0,-.010,.036),
    new Vector3(0,-.026,.047),new Vector3(0,-.030,.069),new Vector3(0,-.015,.090),
  ])
  fit(hanger(new TubeGeometry(staple,low?10:17,.007,low?5:7)),'#835e43',IRON,.65,.23)
  const ring=new TorusGeometry(.063,.011,low?6:9,low?18:30)
  ring.scale(.938,1.13,1).rotateY(.024+.021*index).rotateX(.221).translate(0,-.079,.038)
  fit(hanger(ring),'#80543c',IRON,2.14,.38)

  // Two bedded turns. Cross up over the standing part, tuck behind it
  // and let the broken end hang. The cord shader follows arc length.
  const turns:Vector3[]=[]
  const start=1.045+.185*index
  function wind(a:number,h:number,extra=0){
    const radius=.1712-.045*(h+.099)+extra
    turns.push(new Vector3(-.018*h+radius*sin(start+a),h,inset+radius*cos(start+a)))
  }
  wind(-.12,-.048,-.011)
  for(let j=0;j<=56;j++)wind(j*tau/28,-.052-.00122*j+.002*sin(.33*j))
  wind(.18,-.126,.010)
  wind(.36,-.107,.029)
  wind(.39,-.069,.036)
  wind(.26,-.046,.035)
  wind(.09,-.047,.030)
  wind(-.04,-.068,.027)
  wind(-.19,-.121,.030)
  wind(-.22,-.168,.019)
  wind(-.24,-.235,.018)
  const path=new CatmullRomCurve3(turns)
  const length=path.getLength()
  fit(new TubeGeometry(path,low?57:99,.015,low?5:7),index?'#ab8964':'#ac906b',CORD,length/.172,1)
  const tip=turns[turns.length-1]
  const whipping=turn([[.012,-.022],[.016,-.022],[.017,-.003],[.015,.004],[0,.005]],low?7:10)
  const axis=path.getTangent(1)
  whipping.rotateZ(-Math.asin(axis.x)).rotateX(Math.atan2(axis.z,axis.y))
  fit(whipping.translate(tip.x,tip.y,tip.z),'#6e533b',CORD,.26,.23)
  for(let j=0;j<(low?3:7);j++){
    const a=j*2.4+index, h=.042+.021*sin(a*1.67)
    const fibre=turn([[.0004,-h],[.004,.006]],low?3:4)
    fibre.rotateZ(.245+.18*cos(j)).rotateY(a)
    fit(fibre.translate(tip.x+.008*cos(a),tip.y,tip.z-.008*sin(a)),j%3?'#96805e':'#b99c71',CORD,.32,.16)
  }
}
