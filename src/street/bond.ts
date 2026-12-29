/** Sample an actual vertical stone face for a holdfast or shell.
 * The shelf, returns and jambs share one mesh. Index small contiguous
 * runs once at build time to skip the opposite wall and distant beds. */
type Axis = 2 | -2 | 1 | -1

export function bond(p:number[],index:number[],start:number,end:number,axis:Axis) {
  const runs:number[]=[],seen=new Int32Array(256)
  for(let a=start;a<end;){
    const b=Math.min(a+288,end)
    // A ring of stone shares most of its corners. A small lookup
    // skips their repeats. A collision just rechecks the same vertex.
    seen.fill(-1)
    let l=Infinity,r=-Infinity,h=Infinity,t=-Infinity,n=Infinity,f=-Infinity
    for(let i=a;i<b;i++){
      const j=index[i],slot=j&255
      if(seen[slot]===j)continue
      seen[slot]=j
      const k=3*j
      const x=p[k],y=p[k+1],z=p[k+2]
      l=Math.min(l,x);r=Math.max(r,x)
      h=Math.min(h,y);t=Math.max(t,y)
      n=Math.min(n,z);f=Math.max(f,z)
    }
    runs.push(l,r,h,t,n,f,a,b)
    a=b
  }
  // With edge-on triangles the projected area is zero. Adjacent
  // triangles supply the rim at this point instead.
  return (x:number,y:number,z:number,along:Axis=axis)=>{
    const dz=Math.abs(along)===2,sign=along>0?1:-1
    const u=dz?x:z,at=dz?z:x,du=dz?0:2,dw=2-du,search=.141
    let nearest=-Infinity
    for(let i=0;i<runs.length;i+=8){
      if(y<runs[i+2]||y>runs[i+3])continue
      if(u<runs[i+2*du]||u>runs[i+2*du+1])continue
      if(at<runs[i+2*dw]-search||at>runs[i+2*dw+1]+search)continue
      for(let j=runs[i+6];j<runs[i+7];j+=3){
        const a=3*index[j],b=3*index[j+1],c=3*index[j+2]
        const y0=p[a+1]
        if(y<y0&&y<p[b+1]&&y<p[c+1]||y>y0&&y>p[b+1]&&y>p[c+1])continue
        const x0=p[a+du]
        if(u<x0&&u<p[b+du]&&u<p[c+du]||u>x0&&u>p[b+du]&&u>p[c+du])continue
        const xb=p[b+du]-x0,yb=p[b+1]-y0,xc=p[c+du]-x0,yc=p[c+1]-y0
        const det=xb*yc-xc*yb
        if(Math.abs(det)<1e-12)continue
        const v=((u-x0)*yc-(y-y0)*xc)/det
        if(v<0||v>1)continue
        const w=((y-y0)*xb-(u-x0)*yb)/det
        if(w<0||v+w>1)continue
        const d=sign*((1-v-w)*p[a+dw]+v*p[b+dw]+w*p[c+dw]-at)
        if(d>=-search&&d<=search&&d>nearest)nearest=d
      }
    }
    // A point exactly on a packing seam may miss both faces. Recess
    // it into the lime bed so the root stays behind the adjacent lips.
    return at+sign*(nearest===-Infinity?-.045:nearest)
  }
}
