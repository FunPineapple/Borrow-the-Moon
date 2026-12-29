/** A 42 cm × 2.1 m section along the plank. Long fibres spread
 * around the branch collars. The other channels carry the less directional
 * scales of pitting, salt bloom and wear used by the hardware as well. */
export function grainTile() {
  const n=256
  const pixels=new Uint8Array(n*n*4)
  let seed=7099
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const table=new Float32Array(n*n)
  for(let i=0;i<table.length;i++) table[i]=rand()-.5
  const byte=(v:number)=>Math.round(Math.min(1,Math.max(0,v))*255)
  // All octave periods are powers of two, including those of the
  // stretched cuts down the board. Smooth both sides of the wrap.
  function noise(x:number,y:number,a:number,b:number,seed:number){
    const u=x*a/n, v=y*b/n, j=Math.floor(u), k=Math.floor(v)
    const t=u-j,d=v-k, sx=t*t*(3-2*t), sy=d*d*(3-2*d)
    const l=(j & (a-1)),r=((j+1) & (a-1))
    const i=(k & (b-1))*n, h=((k+1) & (b-1))*n
    return ((1-sx)*table[(i+l+seed)&65535]+sx*table[(i+r+seed)&65535])*(1-sy)
      +((1-sx)*table[(h+l+seed)&65535]+sx*table[(h+r+seed)&65535])*sy
  }
  // Rays of heartwood which have opened along the broad face.
  const fissures=new Float32Array(n*n)
  for(let k=0;k<71;k++){
    const x=rand()*n,y=Math.floor(rand()*n),length=8+Math.floor(85*rand()**2)
    const depth=.21+.46*rand(),w=.64+.69*rand()
    let u=x
    for(let i=0;i<length;i++){
      const t=i/length, width=w*4*t*(1-t)
      u+=(rand()-.5)*.37
      const row=((y+i)&255)*n
      for(let j=Math.floor(u)-1;j<=u+1;++j){
        const q=row+(j&255)
        fissures[q]=Math.max(fissures[q],depth*(width-Math.abs(u-j)))
      }
    }
  }
  const knots=[[37,62,14,5.1],[117,151,19,6.3],[199,192,10,3.6],[210,226,7,2.9]]
  const swell=new Float32Array(n*n), heart=new Float32Array(n*n)
  for(const [a,b,rx,ry] of knots){
    for(let y=Math.floor(b-ry*6);y<=b+ry*6;++y)for(let x=Math.floor(a-rx*3);x<=a+rx*3;++x){
      const q=(y&255)*n+(x&255)
      const u=(x-a+.38*(y-b))/rx,v=(y-b)/ry
      const f=Math.sqrt(u*u+v*v)
      swell[q]-=rx*1.15*u*Math.exp(-.68*u*u-.13*v*v)
      const band=.075*Math.cos(f*24+.4*table[q])-.11
      heart[q]+=band*Math.exp(-.28*f*f)-.32*Math.exp(-2.9*f*f)-.16*Math.exp(-21*(f-.89)**2)
    }
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const q=y*n+x, i=q*4
    const warp=6*noise(x,y,8,8,331)+2*noise(x,y,8,32,6601)+.4*noise(x,y,32,64,4132)
    const h=x+warp+swell[q]
    const gap=fissures[y*n+(Math.floor(h)&255)]
    const pith=noise(h,y,16,4,511), ray=noise(h,y,64,16,1987)
    const grain=noise(h,y,256,8,9811),spall=noise(x,y,32,128,21019)
    const age=.72*noise(x,y,4,16,5613)+.34*noise(x,y,16,64,172)
    const pore=Math.max(0,table[q]-.36)*3, tooth=table[(q+3963)&65535]
    const ring=Math.sin(h*.79+1.7*noise(h,y,8,4,149)+.63*ray)
    pixels[i]=byte(.526+.22*pith+.29*ray+.36*grain+.17*age+.16*tooth
      +heart[q]-.11*Math.max(0,ring)**3-.24*pore-gap)
    pixels[i+1]=byte(.516+.19*age+.48*spall+.29*tooth+.91*pore-.44*gap)
    pixels[i+2]=byte(.47+.33*spall-.64*age+.41*ray+.23*tooth-.51*pore)
    pixels[i+3]=byte(.5+.73*age+.24*spall+.25*tooth+.15*grain-.22*gap)
  }
  return pixels
}
