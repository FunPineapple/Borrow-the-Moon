/** Every layer here is indexed, with packed position triples. Accumulate
 * the area-weighted normals in that layout, then quantize after the joinery
 * has smoothed its adjoining rings. No intermediate GPU attribute is needed. */
export function vertexNormals(p:Float32Array, i:ArrayLike<number>) {
  const n=new Float32Array(p.length)
  for(let j=0;j<i.length;j+=3){
    const a=i[j]*3, b=i[j+1]*3, c=i[j+2]*3
    const u=p[c]-p[b],v=p[c+1]-p[b+1],w=p[c+2]-p[b+2]
    const r=p[a]-p[b],s=p[a+1]-p[b+1],t=p[a+2]-p[b+2]
    const x=v*t-w*s,y=w*r-u*t,z=u*s-v*r
    n[a]+=x; n[a+1]+=y; n[a+2]+=z
    n[b]+=x; n[b+1]+=y; n[b+2]+=z
    n[c]+=x; n[c+1]+=y; n[c+2]+=z
  }
  for(let j=0;j<n.length;j+=3){
    const x=n[j],y=n[j+1],z=n[j+2],m=1/(Math.sqrt(x*x+y*y+z*z)||1)
    n[j]=x*m; n[j+1]=y*m; n[j+2]=z*m
  }
  return n
}
