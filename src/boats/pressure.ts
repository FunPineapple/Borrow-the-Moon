import { MathUtils, Vector3, type Quaternion, type Scene } from 'three'

// Two separate loaded lengths per hull. Share with the shelf even when
// its uniforms are assembled before the boats. Positions are world XZ.
const fields = new WeakMap<Scene, Float32Array>()
export function pressureField(scene: Scene) {
  let field = fields.get(scene)
  if (!field) fields.set(scene, field = new Float32Array(48))
  return field
}

class Bearing {
  first!: Vector3
  last!: Vector3
  aft = 0
  fore = 0
  peak = 0
  sum = 0
}

/** The floor solve already knows the height at which every witness
 * touches. Keep the two main runs of close bearings, in timber order.
 * Never bridge across the airy middle of a keel resting on two bars. */
export class Pressure {
  readonly limits: Float64Array
  private readonly order: number[]
  private readonly runs: Bearing[]
  private readonly target = new Float32Array(16)
  private readonly a = new Vector3()
  private readonly b = new Vector3()

  constructor(private field: Float32Array, private points: Vector3[]) {
    this.limits = new Float64Array(points.length)
    const side = (p: Vector3) => Math.abs(p.x)<.04 ? 0 : Math.sign(p.x)
    this.order = points.map((_,i)=>i).sort((i,j)=>side(points[i])-side(points[j]) || points[i].z-points[j].z)
    this.runs = points.map(()=>new Bearing())
  }

  reset() { this.field.fill(0) }

  step(p: Vector3, q: Quaternion, grounded: boolean, lift: number, dt: number) {
    const { field, target, order, points, runs } = this
    let count = 0
    if (grounded && lift<.999) {
      let run: Bearing | undefined
      for (let k=0; k<order.length; ++k) {
        const i = order[k], v = points[i], distance = p.y-this.limits[i]
        if (distance>=.016) continue
        const weight = (1-MathUtils.smoothstep(distance,.003,.016))*(1-lift)
        if (!run || v.z-run.last.z>.401 || Math.abs(v.x-run.last.x)>.07) {
          run = runs[count++]
          run.first = v
          run.aft = weight
          run.sum = run.peak = 0
        }
        run.last = v
        run.fore = weight
        run.peak = Math.max(weight,run.peak)
        run.sum += weight
      }
    }
    if (!count && !field[4] && !field[12]) return
    let first: Bearing | undefined, second: Bearing | undefined
    for (let i=0; i<count; ++i) {
      const run = runs[i]
      if (!first || run.sum>first.sum) { second=first; first=run }
      else if (!second || run.sum>second.sum) second=run
    }
    this.project(first,0,p,q)
    this.project(second,8,p,q)
    // Match in world space, so a change in which end carries the greater
    // share of the weight doesn't sweep one impression through the other.
    const swap = this.cost(0,8)+this.cost(8,0) < this.cost(0,0)+this.cost(8,8)
    for (let i=0; i<16; i+=8) {
      const j = swap ? 8-i : i
      if (target[j+4] && (!field[i+4] || this.cost(i,j)<.25)) {
        const press = Math.min(1,dt*13)
        // Ease an adjoining station into the run. A newly loaded rib
        // can be nearly 40 cm away from the previous end.
        const shift = Math.max(Math.abs(target[j]-field[i]),Math.abs(target[j+1]-field[i+1]),
          Math.abs(target[j+4]-field[i+4]))
        const move = field[i+4] ? Math.min(press,dt/Math.max(.001,shift)) : 1
        for (let k=0; k<8; ++k) {
          field[i+k] += (target[j+k]-field[i+k])*(k<5 ? move : press)
        }
      } else if (field[i+4]) {
        // No following the released hull. Wash out at fixed tick, a
        // little faster if a different bearing is taking up the load.
        const wash = Math.max(0,1-dt*(target[j+4]?14:4))
        field[i+5]*=wash; field[i+6]*=wash; field[i+7]*=wash
        if (field[i+6]<.002) field.fill(0,i,i+8)
      }
    }
  }

  private cost(i: number, j: number) {
    const a=this.field, b=this.target
    if (!b[j+4]) return 0
    if (!a[i+4]) return .25
    const dx=a[i]-b[j], dz=a[i+1]-b[j+1]
    // A rolled boat may transfer from its keel to a runner. Do not
    // drag the original print across the unloaded sand between them.
    if (Math.abs(dx*b[j+3]-dz*b[j+2])>.11) return 1
    return dx*dx+dz*dz
  }

  private project(run: Bearing | undefined, i: number, p: Vector3, q: Quaternion) {
    const {a,b,target} = this
    if (!run) { target[i+4]=0; return }
    a.copy(run.first).applyQuaternion(q).add(p)
    b.copy(run.last).applyQuaternion(q).add(p)
    // One high spot still bears on a length of straight timber. At the
    // corners of the transom keep that length on the inboard side.
    const length = run.last.z-run.first.z
    if (length<.001) b.set(0,0,1).applyQuaternion(q)
    else b.sub(a)
    const span = Math.sqrt(b.x*b.x+b.z*b.z)
    const dx=b.x/span, dz=b.z/span
    const back = Math.abs(run.first.x)===.034 ? .031 : .128
    target[i]=a.x-dx*back; target[i+1]=a.z-dz*back
    target[i+2]=dx; target[i+3]=dz
    target[i+4]=(length<.001 ? 0 : span)+back+.128
    target[i+5]=run.aft; target[i+6]=run.peak; target[i+7]=run.fore
  }
}

export const pressureGLSL = /* glsl */ `
  uniform vec4 uPressure[12];
  // Start point and unit tangent, then length and three pressure samples.
  // The two sides of a straight timber leave lips that taper independently
  // of its ends. Don't close the lips around an isolated bearing point.
  vec2 sandLip(vec2 st, vec4 axis, vec4 load, vec3 grit) {
    vec2 d=st-axis.xy;
    float along=dot(d,axis.zw);
    float end=min(along,load.x-along);
    vec2 lateral=vec2(axis.w,-axis.z);
    float side=dot(d,lateral);
    float across=abs(side)+grit.z;
    if (end<=0. || across>.123) return vec2(0.);
    float t=2.*along/load.x;
    float weight=mix(mix(load.y,load.z,min(t,1.)),load.w,max(0.,t-1.));
    float toe=1.-smoothstep(.033,.066,across);
    // The wet inner face stays dark. The outward slope of displaced
    // grains catches a sliver of sky from beyond the bilge.
    float face=dot(grit.xy,lateral)*sign(side);
    float ridge=1.-smoothstep(.003,.043,abs(across-.08));
    ridge*=.39+.61*smoothstep(-.052,.036,face);
    return vec2(toe*weight,ridge*sqrt(weight))*smoothstep(.0,.103,end);
  }
  vec2 pressedSand(int i, vec2 st, vec3 grit) {
    vec4 a,b,c,d;
    if (i==0) {
      a=uPressure[0]; b=uPressure[1]; c=uPressure[2]; d=uPressure[3];
    } else if (i==1) {
      a=uPressure[4]; b=uPressure[5]; c=uPressure[6]; d=uPressure[7];
    } else {
      a=uPressure[8]; b=uPressure[9]; c=uPressure[10]; d=uPressure[11];
    }
    return max(sandLip(st,a,b,grit),sandLip(st,c,d,grit));
  }
`
