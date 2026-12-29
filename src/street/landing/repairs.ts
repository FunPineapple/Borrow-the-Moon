import { Vector3 } from 'three'
import { refugeHalf, roadX, roadY } from '../../layout'

type Member = (a:Vector3,b:Vector3,w:number,h:number,hex:number,metal?:number,sides?:number,
               taper?:number,skew?:Vector3,wear?:number,upright?:boolean)=>void

const oak=0x62493b, tar=0x403332, iron=0x593d32, brass=0xb17b47

/** The granite head above the skiff still has its timber banister. Set it
 * out on two brackets to clear the lantern as the keeper turns downhill.
 * On the skew beacon ramp the same edge has to stay open for the lamp. */
export function repairs(low:boolean,member:Member) {
  let clasp:[Vector3,Vector3]
  {
    const z=-31, half=refugeHalf(z), seat=half-.083
    const start=roadY(z), slope=(1.69-start)/1.8
    const grade=(x:number)=>start+(x-.1)*slope
    const x0=roadX(z-seat), out=.748
    const at=(x:number,y:number,d=out)=>new Vector3(x0+x,y,z-d)
    const foot=.85, turn=1.785, head=2.23
    const top=(x:number)=>grade(Math.min(x,turn))+.67
    // Long through-bolts clamp the wet end of each outboard bracket.
    for(const x of [foot,head]) {
      const y=x===foot?grade(x)-.19:1.51, high=top(x)
      member(at(x,y,seat-.045),at(x,y,out+.082),.147,.134,tar)
      // Bury the whole mitre in the mortar bed between two rows of setts.
      const toe=x===foot ? at(x,roadY(z-.42)-.075,.42) : at(x,.968,.223)
      member(at(x,y-.033,out-.006),toe,.103,.121,oak)
      member(at(x,y+.008),at(x,high),.117,.104,x===foot?0x516463:oak)
      if(!low){
        member(at(x,y+.045),at(x,y+.19),.142,.142,iron,.79)
        member(at(x,high-.17),at(x,high-(x===head?.048:.084)),.142,.142,tar,.72)
        for(const h of [y+.115,high-.128]) {
          member(at(x,h,out-.061),at(x,h,out-.089),.035,.035,brass,.81,6,.87)
        }
      }
    }
    // Plumb cuts let the worn handrail turn level at the head of the
    // flight. A short knee carries the joint back to the upper post.
    const corner=at(turn,top(turn))
    member(at(foot-.102,top(foot-.102)),corner,.127,.119,0x947658,0,0,1,undefined,1,true)
    member(corner,at(head+.105,top(head)),.127,.119,0x83684f)
    member(at(turn,top(turn)-.04),at(head,1.748),.084,.097,oak)
    // The iron shoe sits around the knee and catches both rails.
    // Its cheeks stand just 4 mm proud of their plumb faces.
    const bed=corner.y-.058
    clasp=[at(turn,bed,out+.0675),at(turn,bed,out-.0675)]

    // A deep plank reinforces the exposed notched stringer. Its top edge
    // follows the line below the tread noses and bears on the stone.
    const side=(x:number)=>new Vector3(roadX(z+seat)+x,grade(x)-.209,z+seat+.071)
    member(side(.196),side(1.966),.108,.228,0x745547,0,0,1,undefined,1,true)
  }
  {
    // Here the sharp bend leaves the deck overhanging the single pile
    // in opposite directions. One original knee and one new oak knee
    // reach out from beneath the iron hoops to the two longest corners.
    const z=-51, pier=roadX(z)+2.23
    const deck=(x:number,y:number,d:number)=>new Vector3(roadX(z+d)+x,y,z+d)
    const fresh=0x9c774f
    member(deck(1.98,1.483,.302),new Vector3(pier-.118,.716,z+.091),.163,.171,oak)
    member(deck(2.55,1.503,-.305),new Vector3(pier+.144,.687,z-.101),.174,.188,fresh)
    const a=deck(2.623,1.514,-.395), b=deck(2.623,1.514,.324)
    member(a,b,.132,.177,0x795b45)
    if(!low) {
      const normal=new Vector3(b.z-a.z,0,a.x-b.x).normalize()
      for(const d of [-.302,.287]) {
        const p=a.clone().lerp(b,(d+.395)/.719)
        member(p,p.clone().addScaledVector(normal,.08),.046,.046,iron,.86,6)
      }
    }
  }
  // A scab under the signal deck ties the two end bearers into the pile.
  // Keep the tide staff in front, with all of its enamel combs exposed.
  const z=-36
  const deck=(x:number,y:number,d:number)=>new Vector3(roadX(z+d)+x,y,z+d)
  member(deck(1.87,1.508,.34),deck(2.61,1.508,.34),.094,.18,0x915b40)
  member(deck(1.965,1.473,.317),deck(2.107,.917,.107),.128,.139,oak)
  if(!low)for(const x of [1.981,2.49]){
    const nail=deck(x,1.504,.34)
    member(nail,nail.clone().add(new Vector3(0,0,.064)),.046,.046,brass,.84,6)
  }
  // Append the new casting after the old stock so the weathering
  // sequence on all three flights stays the same.
  member(...clasp,.114,.075,0x73503a,.81)
  // Drive the pin a little uphill, through the centre of the knee.
  const back=clasp[0].clone().add(new Vector3(.013,.003,-.01))
  const front=clasp[1].clone().add(new Vector3(.013,.003,.012))
  member(back,front,.031,.031,0xc58a56,.82,5,.91)
}
