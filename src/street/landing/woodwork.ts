import { Vector3 } from 'three'
import { refugeHalf, roadX, roadY, seabed } from '../../layout'

type Member = (a:Vector3,b:Vector3,w:number,h:number,hex:number,metal?:number,sides?:number,
               taper?:number,skew?:Vector3,wear?:number,upright?:boolean)=>void

const pitch=0x45372e, heart=0x776049, scale=0x713a27, oxide=0x9d5531
const wrought=0x5a5048, bronze=0xbc8755, black=0x382b2a

/** Fit a knee to each stringer and back its joints with iron. The stringers
 * run straight between their two bearings. The steps across them follow
 * the skew of the road, particularly at the last signal. */
export function woodwork(z:number, low:boolean, member:Member) {
  const half=refugeHalf(z)
  const seat=half-.083
  const start=roadY(z), rise=1.69-start
  const cleated=z===-26||z===-41||z===-51
  const rig=z===-21||z===-41||z===-56
  const pair=rig||z===-26
  const count=Math.ceil(rise/(rig ? .153 : .18))
  // Centre the seats on the straight chord across each board. Using the
  // road curve itself can move a washer 8 mm off centre at the last bend.
  const face=half-.0065, back=roadX(z-face), k=(roadX(z+face)-back)/(2*face)
  const normal=cleated ? new Vector3(-rise/1.8,1,k*rise/1.8).normalize() : new Vector3(0,1,0)
  const pier=roadX(z)+2.23, bed=seabed(pier,z)-.22
  for(const sign of [-1,1]){
    // Hardware follows the lower bearing. The steepest ramp has its
    // outer timbers offset by almost a metre from one side to the other.
    const x0=cleated?back+k*(face+sign*seat):roadX(z+sign*seat)
    // The added cheek on the granite flight carries the original plates.
    const pack=z===-31&&sign===1?.066:0
    const rail=(x:number,d=0)=>new Vector3(x0+x+(cleated?k*sign*d:0),
      start-.16+(x-.1)*rise/1.8,z+sign*(seat+pack+d))
    const knee=1.29+.045*Math.sin(z+sign)
    if(z!==-31){
      // Each end mortises into its bearing. Follow the cant of the piles,
      // including the single central piles under the two signal decks.
      const y=.49+.043*Math.sin(z*7)
      const f=(1.455-y)/(1.455-bed)
      const toe=new Vector3(pier+.10*f-(pair ? .074 : .118),y,z+sign*(pair ? .167*(1+.7*f) : .087))
      member(rail(knee),toe,.105,.119,z===-26?heart:pitch,0,0,.91)
    }
    // Fishplates at the wet heel, the brace seat and the upper joint.
    // Pack them out to clear the edge of the overhanging gangboard.
    for(const x of low?[.377,knee]:[.377,knee,1.778]){
      const length=x===knee ? .119 : .091
      const finish=(x===knee&&z===-26) ? wrought : scale
      member(rail(x-length,.068),rail(x+length,.068),.042,.099,
        low?finish:pitch,low ? .72 : 0)
      if(!low)member(rail(x-length-.006,.092),rail(x+length+.004,.092),.009,.082,finish,.78)
      for(const offset of [-1,1]){
        const u=x+offset*(length-.033)
        if(!low)member(rail(u,.094),rail(u,.101),.048,.048,black,.79,8)
        const dye=x===knee||z===-26 ? bronze : oxide
        member(rail(u,low ? .087 : .097),rail(u,low ? .103 : .114),.032,.032,dye,.84,low?4:6,.88)
      }
    }
    // Seat the existing nail heads in dished washers. The downslope
    // side catches the light whilst the dark rim sinks into the wood.
    if(!low||z===-26){
      for(let i=0;i<count;i+=low?2:1){
        const x=.1+(i+.5)*1.8/count
        const p=new Vector3(back+k*(face+sign*seat)+x,start+(x-.1)*rise/1.8+(cleated ? .046 : 0),z+sign*seat)
        const size=.047+.006*Math.cos(z-i*14+sign)
        const dye=(i*3+z)%5===0 ? oxide : wrought
        member(p.clone().addScaledVector(normal,-.005),p.addScaledVector(normal,.0015),
          size,size,dye,.82,low?5:7,.87)
      }
    }
  }
}
