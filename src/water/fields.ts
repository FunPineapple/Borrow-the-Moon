import { bed, REFUGES, refugeHalf, roadWidth, roadX, roadY, seabed } from '../layout'

export const coastWidth=640, coastHeight=1120, waveSize=256

// Green decodes in the same metres as red. A connected beach stays open
// even at minimum tide (-.94 m), with room for both the .24 m ramp and
// linear filtering beside the dry bank. Byte 72 is about -.45 m lower.
const OPEN=72, LOW=95

/** Keep the bed in red and the lowest enclosing saddle in green. The
 * optional survey splits the one bed bin that straddles minimum tide. */
export function waveChart(bed:Uint8Array,w:number,h:number,survey=bed) {
  const map=new Uint8Array(2*w*h)
  for(let i=0;i<bed.length;i++){
    map[2*i]=bed[i]
    map[2*i+1]=OPEN
  }
  // Intertidal hollows span x [-10.1,14.4], z [-49.1,3.7] in this survey.
  // Flood x [-11,17.8], z [-53,6.25] with a margin past the last bank.
  const coast=w===coastWidth && h===coastHeight
  const x=coast?40:0, z=coast?280:0
  const cols=coast?384:w, rows=coast?790:h
  const n=cols*rows
  const next=new Int32Array(n).fill(-2)
  const heads=new Int32Array(256).fill(-1)
  function visit(i:number,level:number) {
    if(i<0||i>=n||next[i]!==-2)return
    const p=z*w+x+i+Math.floor(i/cols)*(w-cols)
    const ground=survey[p]
    const band=Math.max(level,ground)
    if(ground<level && level>=LOW)map[2*p+1]=level
    next[i]=heads[band]
    heads[band]=i
  }
  for(let i=0;i<cols;i++) {
    visit(i,0)
    visit(n-cols+i,0)
  }
  for(let i=cols;i<n-cols;i+=cols){
    visit(i,0)
    visit(i+cols-1,0)
  }
  for(let level=0;level<256;level++) {
    while(heads[level]!==-1){
      const i=heads[level]
      heads[level]=next[i]
      // All boundary cells were seeded. A row cannot wrap.
      visit(i-cols,level);visit(i+cols,level)
      visit(i-1,level);visit(i+1,level)
    }
  }
  // The low grid straddles a pocket and its banks. Carry the sill up
  // 60 cm of adjacent dry bank so those vertices settle too. Never
  // overwrite another pocket or a channel lower than the saddle.
  if(!coast)return map
  const radius=8
  next.fill(0)
  for(let row=0;row<rows;row++){
    const start=(z+row)*w+x
    for(let col=0;col<cols;col++){
      const b=map[2*(start+col)+1]
      if(b===OPEN)continue
      const i=row*cols+col
      const stop=i+Math.min(radius,cols-1-col)
      for(let j=i-Math.min(radius,col);j<=stop;j++)if(next[j]<b)next[j]=b
    }
  }
  for(let i=0;i<n;i++){
    const b=next[i]
    if(!b)continue
    const k=z*w+x+i+Math.floor(i/cols)*(w-cols)
    for(let p=k-radius*w;p<=k+radius*w;p+=w){
      if(survey[p]>=b&&map[2*p+1]<b)map[2*p+1]=b
    }
  }
  return map
}

/** Sample the shared elevation into one signed 5 m range, at ~7 cm per texel. */
export function elevations() {
  const w=coastWidth,h=coastHeight, data=new Uint8Array(w*h)
  const survey=new Uint8Array(data.length)
  for (let j=0;j<h;++j)for(let i=0;i<w;++i) {
    const y=bed(-14+(i+.5)*48/w,-74+(j+.5)*84/h)
    const code=Math.round(Math.max(0,Math.min(255,(y+2.8)*51)))
    data[i+w*j]=code
    survey[i+w*j]=code===LOW && y<-.94 ? LOW-1 : code
  }
  const chart=waveChart(data,w,h,survey)
  // A walking plane bridges the open water under the timber stairs.
  // Sound the road and the channel below them, keeping the actual
  // piles, but leave the hydraulic access map and walking grade intact.
  const dx=48/w,dz=84/h
  for(const station of REFUGES) {
    if(station> -21 || station===-46)continue
    const half=refugeHalf(station), pier=roadX(station)+2.23
    const pair=station===-21 || station===-26 || station===-41 || station===-56
    const radius=station===-31 ? .34 : pair ? .134 : .196
    const axis=pier+(station===-31 ? 0 : .035)
    for(let j=Math.ceil((station-half+74)/dz-.5);j<=(station+half+74)/dz-.5;j++) {
      const z=-74+(j+.5)*dz, mid=roadX(z), shoulder=mid+roadWidth(z)*.5
      const off=Math.abs(z-station)-(pair ? .19 : 0)
      for(let i=Math.ceil((mid+.1+14)/dx-.5);i<=(mid+2.65+14)/dx-.5;i++) {
        const x=-14+(i+.5)*dx
        if((x-axis)**2+off*off<=radius*radius)continue
        const y=x<=shoulder ? roadY(z) : seabed(x,z)
        chart[2*(i+w*j)]=Math.round(Math.max(0,Math.min(255,(y+2.8)*51)))
      }
    }
  }
  return chart
}

// Periodic random-phase gravity waves. Integer frequencies keep both
// elevation and slope continuous at the tile edge. The cosines encode the
// two surface derivatives, with low harmonics carrying most of the height.
// The final channel is the signed curvature used to focus shallow light.
export function capillaryField() {
  const n=waveSize, data=new Uint8Array(n*n*4)
  const h=new Float32Array(n*n*4)
  const sin=Float32Array.from({length:n},(_,i)=>Math.sin(i*2*Math.PI/n))
  let seed=28
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  for(let m=0;m<72;m++){
    const theta=(random()+random()-1)*1.31
    const f=4*Math.pow(10,(m+random())/72)
    const x=Math.round(f*Math.sin(theta)), z=Math.round(f*Math.cos(theta))
    const phase=Math.floor(random()*n)
    const amplitude=(.66+.68*random())/(6*f)
    const dx=x*amplitude, dz=z*amplitude
    const height=amplitude*8, curve=amplitude*f*f*.05
    for(let j=0;j<n;j++){
      let p=phase+j*z
      for(let i=0,k=j*n*4;i<n;i++,p+=x,k+=4){
        const a=sin[p&255], b=sin[(p+64)&255]
        h[k]-=b*dx
        h[k+1]-=b*dz
        h[k+2]+=a*height
        h[k+3]+=a*curve
      }
    }
  }
  for(let i=0;i<data.length;i++)data[i]=Math.max(0,Math.min(255,Math.round(127.5+48*h[i])))
  return data
}
