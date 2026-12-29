import {
  CylinderGeometry, ExtrudeGeometry, PlaneGeometry, SphereGeometry,
  Shape, TorusGeometry, Vector3, type DataTexture, type Group,
} from 'three'
import type { Context } from '../../api'
import { hangPull } from '../pull'
import { Course } from './loft'
import { ironMaterial, pineMaterial } from './surfaces'

const pi=Math.PI, V=(x:number,y:number,z:number)=>new Vector3(x,y,z)
/** A sawn door, two generations of iron strap repairs and a worn ring pull.
 * The powder-blue finish is cut to the same eight boards as the geometry. */
export function hungDoor(ctx:Pick<Context,'quality'|'sim'>,parent:Group,grit:DataTexture) {
  const low=ctx.quality==='low'
  // Reserve the measured counts rounded up to whole groups of 128.
  // More elaborate hardware still grows the course as needed.
  const wood=new Course(low?896:2432), iron=new Course(low?5248:9344), trim=new Course(low?4736:7424)
  const sill=2.52, spring=4.48
  const crown=(x:number)=>spring+Math.sqrt(.528**2-x*x)
  const edges=[-.529,-.455,-.284,-.175,.013,.131,.312,.407,.529]
  const pigments=[0x34626b,0x2c505f,0x325862,0x476e7b,0x3a687b,0x375c66,0x49727d,0x335561]
  const depths=[-.121,-.118,-.121,-.115,-.118,-.116,-.119,-.117]
  const gap=[.007,.010,.007,.011,.005,.009,.006,.005]
  // Mill the camber across each board, then pick out a narrow roundover and
  // break the end grain just above the stone. The sides follow the same warp.
  for(let i=0;i<8;i++) {
    const a=edges[i]+.002,b=edges[i+1]-.002,w=b-a
    const across=low?[0,.004,w*.55,w-.004,w]:
      [0,.003,.011,w*.24,w*.48,w*.72,w-.012,w-.003,w]
    const levels=low?[0,.005,.151,.48,.96,1.42,1.90,1.949]:
      [0,.004,.019,.058,.128,.193,.312,.419,.58,.78,.944,1.023,1.206,1.317,1.44,1.63,1.796,1.923,1.949]
    const cols=across.length-1,rows=levels.length+1
    const board=new PlaneGeometry(1,1,cols,rows)
    const p=board.getAttribute('position')
    const index=(x:number,y:number)=>x+(cols+1)*(rows-y)
    for(let j=0;j<=cols;j++) {
      const s=across[j]/w, u=s-.5, seed=i*17+j*61
      const x=a+across[j], edge=j===0||j===cols
      const chip=.004*Math.max(0,Math.sin(seed*1.34))**3
      const heel=sill+gap[i]*(1-s)+gap[(i+1)%8]*s+chip
      const top=crown(x)
      for(let k=0;k<=rows;k++) {
        const y=k<levels.length?heel+levels[k]:top-(k===rows?0:.004)
        const ragged=Math.sin(y*14+i*4)*.0009+Math.cos(y*43+i)*.0003
        const bead=(edge||k===0||k===rows) ? .0047+.00067*Math.cos(seed+34*y) : 0
        const cup=.013*u*u+.0011*Math.sin(i+3*y)+.00054*Math.cos(seed*.13+2*y)
        p.setXYZ(index(j,k),x+ragged,y,depths[i]-cup-bead)
      }
    }
    board.computeVertexNormals()
    const start=wood.colors.length
    wood.add(board,pigments[i])
    for(let j=start;j<wood.colors.length;j+=3) {
      const x=wood.xyz[j],y=wood.xyz[j+1]
      const margin=Math.min(x-a,b-x)
      const groove=Math.min(1,.54+margin*56)
      const tone=groove*(.997+.082*Math.sin(x*82+y*3)+.061*Math.sin(x*133+y*4.5))
      for(let c=0;c<3;c++)wood.colors[j+c]*=tone
    }
    const border=[]
    for(let j=0;j<cols;j++)border.push(index(j,0))
    for(let k=0;k<rows;k++)border.push(index(cols,k))
    for(let j=cols;j>0;j--)border.push(index(j,rows))
    for(let k=rows;k>0;k--)border.push(index(0,k))
    const rim=new PlaneGeometry(1,1,border.length,1)
    const edge=rim.getAttribute('position')
    for(let j=0;j<=border.length;j++){
      const k=border[j%border.length]
      edge.setXYZ(j,p.getX(k),p.getY(k),p.getZ(k))
      edge.setXYZ(j+border.length+1,p.getX(k),p.getY(k),-.201)
    }
    rim.computeVertexNormals()
    wood.add(rim,0x2b2320)
  }
  // The door fits inside a bead of oak. The dark backing follows the
  // arch as well, so even the fine joints have a physical bottom.
  const turns=low?22:38
  const backingBoard=new Shape(),stop=new Shape()
  function arch(s:Shape,r:number,reverse:boolean) {
    for(let i=0;i<=turns;i++) {
      const t=(reverse?1-i/turns:i/turns)*pi
      s.lineTo(r*Math.cos(t),spring+r*Math.sin(t))
    }
  }
  // Bed the stop and the dark rebate into the sill. Only the worn heels
  // of the boards stand clear of it. The workshop spill follows the grain.
  const rebate=sill-.014
  backingBoard.moveTo(.55,rebate)
  arch(backingBoard,.55,false)
  backingBoard.lineTo(-.55,rebate)
  backingBoard.closePath()
  trim.add(new ExtrudeGeometry(backingBoard,{depth:.04,bevelEnabled:false}),0x171317,0,0,-.236)
  // House the outside edge in a shallow chase in the two jambs.
  // It follows the arch above the springing line, behind the keystone.
  const chase=.585
  stop.moveTo(chase,rebate)
  arch(stop,chase,false)
  stop.lineTo(-chase,rebate)
  stop.lineTo(-.534,rebate)
  arch(stop,.534,true)
  stop.lineTo(.534,rebate)
  stop.closePath()
  trim.add(new ExtrudeGeometry(stop,{depth:.121,bevelSize:.003,bevelThickness:.003,
    bevelSegments:1}),0x534137,0,0,-.202)
  const ironblack=0x33282a, rust=0x573528
  function pin(x:number,y:number,z:number,r:number,washer=true) {
    const sides=low?7:10
    // The shank continues through a separate washer into the timber.
    iron.rod(V(x,y,-.129),V(x,y,z),r*.77,0x39231c,6)
    if(washer)iron.add(new CylinderGeometry(r*1.20,r*1.51,.006,sides).rotateX(pi/2),
      0x583529,x,y,z-.003)
    iron.add(new SphereGeometry(r,sides,low?2:3,0,2*pi,0,pi/2).scale(1,.68,1)
      .rotateX(pi/2),0x986a41,x,y,z)
  }
  for(const y of [2.945,4.464]) {
    const outline=[[-.524,-.053],[-.441,-.053],[-.414,-.039],[-.113,-.037],
      [.243,-.033],[.281,-.019],[.330,-.045],[.412,0],[.330,.045],[.282,.020],
      [.244,.032],[-.056,.036],[-.418,.041],[-.441,.055],[-.524,.055]]
    iron.cut(outline.map(([x,dy])=>[x,y+dy]),-.091,.038,ironblack,.0037)
    for(const x of [-.468,-.32,-.151,.021,.196,.336]) pin(x,y-.003*Math.sin(x*6),-.086,.014)
    // Set each barrel just proud of the stop, with the middle leaf on
    // the strap and the other two mortised into the jamb.
    const axis=-.526,front=-.043
    for(let i=-1;i<=1;i++){
      const top=y+.066*i, r=i===0?.032:.029
      const x=i===0?-.506:-.542
      iron.cut([[x-.011,top-.024],[x+.011,top-.024],[x+.011,top+.024],[x-.011,top+.024]],
        -.050,.054,ironblack,.002)
      iron.add(new CylinderGeometry(r,r,.062,low?10:14),rust,axis,top,front)
      if(!low)for(const end of [-1,1])
        iron.add(new CylinderGeometry(r+.002,r+.002,.006,14),0x97633c,axis,top+end*.026,front)
    }
    iron.rod(V(axis,y-.12,front),V(axis,y+.12,front),.017,0x281e1b,10)
    for(const dy of [-.115,.115])
      iron.add(new CylinderGeometry(.023,.023,.018,low?8:12),0x775335,axis,y+dy,front)
    if(!low)for(const x of [-.362,-.088,.086,.251])pin(x,y+.116,-.111,.008,false)
  }
  // The ring rests inside a forged eye. Both circles include their exact
  // bottom sample on both tiers so the joint closes without overlap.
  const cx=.191,cy=3.837
  const plate=Array.from({length:low?32:56},(_,i)=>{
    const a=2*pi*i/(low?32:56),t=.97+.15*Math.cos(4*a)+.026*Math.sin(8*a)
    return [cx+Math.cos(a)*.10*t,cy+Math.sin(a)*.127*t]
  })
  iron.cut(plate,-.09,.039,ironblack,.006)
  for(let i=0;i<4;i++)pin(cx+.085*Math.cos(i*pi*.5),cy+.108*Math.sin(i*pi*.5),-.0848,.012)
  iron.add(new CylinderGeometry(.047,.055,.010,low?16:30).rotateX(pi/2),rust,cx,cy,-.087)
  iron.add(new TorusGeometry(.047,.005,6,low?18:32),0x986c3b,cx,cy,-.084)
  const reach=-.049,eyeRadius=.043,eyeStock=.0135,grip=.018,pull=.104
  iron.add(new TorusGeometry(eyeRadius,eyeStock,low?6:10,low?20:36)
    .rotateY(pi*.5),0x69432b,cx,cy,reach)
  const across=low?8:12,around=low?28:56
  const ring=new TorusGeometry(pull,grip,across,around)
  const pos=ring.getAttribute('position')
  const hub=cy-(eyeRadius-eyeStock)-pull+grip
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
    const lower=Math.max(0,.64-y*8)
    pos.setXYZ(i,x+.00073*lower*Math.cos(y*84),y+.0008*lower*Math.sin(x*57),
      z*(1+.069*lower*Math.cos(y*37)))
  }
  // Restore continuous specular highlights across both construction seams.
  ring.computeVertexNormals()
  const n=ring.getAttribute('normal'),normal=new Vector3(),other=new Vector3()
  function seam(a:number,b:number) {
    normal.fromBufferAttribute(n,a).add(other.fromBufferAttribute(n,b)).normalize()
    n.setXYZ(a,normal.x,normal.y,normal.z)
    n.setXYZ(b,normal.x,normal.y,normal.z)
  }
  for(let j=0;j<=across;j++)seam(j*(around+1),j*(around+1)+around)
  for(let i=0;i<=around;i++)seam(i,i+across*(around+1))
  const first=iron.colors.length
  iron.add(ring,0x966435,cx,hub,reach)
  for(let i=first;i<iron.colors.length;i+=3){
    const y=iron.xyz[i+1]-hub,z=iron.xyz[i+2]-reach
    // A dark shoulder at the weld, worn brass along the working edge.
    const shine=Math.min(1,Math.max(0,.40-7*y+z*11))
    const tone=.32+shine*(.95+.26*Math.sin(iron.xyz[i]*87))
    iron.colors[i]*=tone
    iron.colors[i+1]*=tone*(.89+.20*shine)
    iron.colors[i+2]*=tone
  }
  // A rolled lip around the lock and a small worn path into the slot.
  iron.block(cx,3.543,-.11,.065,.161,.04,0x815936,.011)
  for(const dy of [-.058,.058])pin(cx,3.543+dy,-.087,.008,false)
  iron.add(new TorusGeometry(.015,.0028,low?4:6,low?12:20),0xbc8a57,cx,3.55,-.089)
  iron.add(new CylinderGeometry(.013,.012,.006,low?10:18).rotateX(pi/2),0x080604,cx,3.55,-.087)
  iron.cut([[cx-.011,3.507],[cx+.011,3.507],[cx+.005,3.548],[cx-.005,3.548]],-.084,.008,0x080604,.001)
  // The loft number is wired to an old penny nail. Keep the mounting
  // and the number in relief so the edge of the enamel catches the sky.
  const twist=-.078,centre=.019,at=4.702
  const plan=(x:number,y:number,z:number)=>V(
    centre+x*Math.cos(twist)-y*Math.sin(twist),
    at+y*Math.cos(twist)+x*Math.sin(twist),z)
  function face(shape:Shape,z:number,d:number,tint:number,bevel=.0005){
    const geo=new ExtrudeGeometry(shape,{depth:d,curveSegments:low?4:7,
      bevelSize:bevel,bevelEnabled:true,bevelThickness:bevel,bevelSegments:1})
    trim.add(geo,tint,centre,at,z-d,twist)
  }
  function plateEdge(a:number,b:number,r:number){
    const s=new Shape()
    s.moveTo(-a+r,b);s.lineTo(a-r,b);s.quadraticCurveTo(a,b,a,b-r)
    s.lineTo(a,-b+r);s.quadraticCurveTo(a,-b,a-r,-b)
    s.lineTo(-a+r,-b);s.quadraticCurveTo(-a,-b,-a,-b+r)
    s.lineTo(-a,b-r);s.quadraticCurveTo(-a,b,-a+r,b)
    return s
  }
  const ivory=0xe8c890
  face(plateEdge(.157,.094,.029),-.095,.016,0x673e29,.002)
  face(plateEdge(.15,.088,.026),-.092,.003,0x23353a)
  // Give the pale border enough area for a full sample at playing distance.
  const brim=low?.003:0
  face(plateEdge(.136+brim,.076+.6*brim,.024+brim),-.090,.002,low?0xc3a97b:ivory)
  face(plateEdge(.131-brim,.071-.6*brim,.022-brim),-.088,.002,0x274147)
  const one=new Shape(), two=new Shape()
  one.moveTo(-.081,.034);one.lineTo(-.049,.054);one.lineTo(-.033,.054)
  one.lineTo(-.033,-.042);one.lineTo(-.012,-.044);one.lineTo(-.012,-.052)
  one.lineTo(-.078,-.052);one.lineTo(-.078,-.044);one.lineTo(-.057,-.042)
  one.lineTo(-.057,.036);one.lineTo(-.081,.027);one.closePath()
  two.moveTo(.008,.03)
  two.bezierCurveTo(.009,.066,.084,.065,.084,.024)
  two.bezierCurveTo(.084,.006,.07,-.001,.026,-.032)
  two.lineTo(.073,-.032);two.lineTo(.079,-.018);two.lineTo(.086,-.018)
  two.lineTo(.082,-.052);two.lineTo(.006,-.052);two.lineTo(.006,-.041)
  two.bezierCurveTo(.015,-.025,.058,0,.058,.024)
  two.bezierCurveTo(.058,.045,.043,.054,.027,.038)
  two.bezierCurveTo(.037,.01,.008,.012,.008,.03)
  face(one,-.085,.003,ivory);face(two,-.085,.003,ivory)
  // Seat the plate on its two leather pads. The wire leaves the two
  // eyelets in front of the enamel and turns behind the head of the nail.
  const nail=V(.022,4.886,-.097)
  const gauge=low?.0041:.0029,turn=.013*.77+gauge,wire=low?0x654a35:0x957558
  pin(nail.x,nail.y,-.087,.013)
  const angles=[]
  for(const sign of [-1,1]) {
    const padDepth=sign<0?.0045:.009
    const pad=plan(sign*.109,-.061,-.112-padDepth*.5)
    trim.add(new CylinderGeometry(.011,.012,padDepth,8).rotateX(pi/2),
      0x38221c,pad.x,pad.y,pad.z)
    const end=plan(sign*.116,.061,-.078)
    trim.add(new CylinderGeometry(.006,.006,.006,low?8:12).rotateX(pi/2),
      0x18191b,end.x,end.y,-.088)
    trim.add(new TorusGeometry(.007,.002,low?4:6,low?8:14),0xb58959,end.x,end.y,-.086)
    const dx=end.x-nail.x, dy=end.y-nail.y
    const t=Math.atan2(dy,dx)+sign*Math.acos(turn/Math.hypot(dx,dy))
    angles.push(t<0?t+2*pi:t)
    const bend=V(nail.x+turn*Math.cos(t),nail.y+turn*Math.sin(t),nail.z)
    trim.rod(V(end.x,end.y,-.091),end,gauge,wire)
    trim.add(new SphereGeometry(low?.0044:.0033,6,4),wire,end.x,end.y,end.z)
    trim.rod(end,bend,gauge,wire)
  }
  trim.add(new TorusGeometry(turn,gauge,6,low?6:10,angles[0]-angles[1])
    .rotateZ(angles[1]),wire,nail.x,nail.y,nail.z)
  const pine=pineMaterial(ctx,grit)
  wood.bake(parent,'The net loft | painted boards',pine)
  const catchLight={value:0}
  const metal=ironMaterial(ctx,grit,catchLight)
  const fittings=iron.bake(parent,'The net loft | forged ironwork',metal)
  trim.bake(parent,'The net loft | no. 12 and oak stop',metal,false)
  // The heel strikes the raised iron lock, a few degrees before the
  // timber. Allow for the coarser chords on the lighter mesh.
  return hangPull(fittings,{
    first:first/3,count:pos.count,pivot:V(cx,hub+pull,reach),front:V(0,0,1)
  },.44,low?.11066:.10792,catchLight)
}
