import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial } from 'three'

type Row=[y:number, width:number, depth:number, z:number, shade?:number]
const {sin,cos,PI,abs,exp}=Math

/** A weathered face under the brim. The depth of each orbit varies over
 * the temple, brow and cheek. All measurements are in millimetres. */
export function face(head:Group,material:MeshStandardMaterial){
  const lips=new Group()
  lips.name='Whistle'
  lips.position.set(0,.012,-.199)
  head.add(lips)
  const pos:number[]=[], rgb:number[]=[], idx:number[]=[]
  const c=new Color()
  function add(x:number,y:number,z:number,light:number){
    pos.push(.001*x,.001*y,.001*z)
    rgb.push(c.r*light,c.g*light,c.b*light)
  }
  function loft(color:number,rows:Row[],n:number,offset=0,sculpt=false){
    const base=pos.length/3
    c.set(color)
    for(let i=0;i<rows.length;i++){
      const [y,w,d,z,v=1]=rows[i]
      for(let j=0;j<n;j++){
        // Keep the original spacing at the face, closing the rings
        // across the hidden back of the head under the hood.
        const phase=sculpt ? 2*PI*(j+4)/32 : 2*PI*j/n
        const a=phase+(sculpt ? .46*sin(phase) : 0)
        const x=offset+sin(a)*w
        let depth=z+d*cos(a),light=v
        if(sculpt && cos(a)<0){
          const u=abs(x)
          const hollow=exp(-(((u-31)/17)**2+((y-69)/10)**2))
          const cheek=exp(-(((u-44)/20)**2+((y-45)/16)**2))
          const fold=exp(-(((u-26+(y-22)*.56)/6)**2+((y-26)/13)**2))
          const brow=exp(-(((u-29)/19)**2+((y-83)/6)**2))
          depth+=6.8*hollow-3.1*cheek+2*fold-3.7*brow
          light*=1-.54*hollow+.15*cheek-.23*fold+.07*brow
        }
        add(x,y,depth,light)
        if(i){
          const p=base+(i-1)*n+j,q=base+(i-1)*n+(j+1)%n
          idx.push(p,q,p+n,q,q+n,p+n)
        }
      }
    }
  }
  function oval(color:number,x:number,y:number,z:number,w:number,h:number,d:number,n=9) {
    const rows:Row[]=[]
    for(let i=1;i<5;i++){
      const a=PI*(i/5-.5)
      rows.push([y+h*sin(a),w*cos(a),d*cos(a),z,.89+.11*sin(a)])
    }
    // Share each pole across the fan, including its normal.
    const base=pos.length/3,top=base+3*n
    loft(color,rows,n,x)
    const pole=pos.length/3
    add(x,y-h,z,.78)
    add(x,y+h,z,1)
    for(let i=0;i<n;i++){
      const j=(i+1)%n
      idx.push(pole,base+j,base+i,top+i,top+j,pole+1)
    }
  }
  // Soft lining surrounds the face. The brow and sideburns retreat into shade.
  loft(0x271d1d,[[-65,21,8,-132],[-55,67,24,-128],[-17,104,47,-109],
    [26,118,56,-114],[87,113,54,-115],[119,101,45,-125],[154,68,26,-143],
    [163,4,9,-151]],22)
  loft(0xb66b47,[[-32,28,33,-139,.22],[-17,46,41,-142,.48],
    [2,57,48,-142,.71],[16,63,49,-144,.72],[35,71,52,-144,.87],
    [50,74,53,-144,.78],[60,74,51,-143,.67],[67,74,48,-143,.68],
    [73,73,49,-143,.75],[78,74,50,-143,.81],[85,75,51,-144,.72],
    [94,76,47,-144,.52],[111,74,43,-144,.41],[130,64,36,-141,.31],
    [144,44,28,-139,.19],[155,5,12,-130,.09]],25,0,true)
  // Turned ribbed edge of the wool watch cap just above the eyebrows.
  const rim=pos.length/3
  for(let j=0;j<=6;j++){
    const w=[81,86,85,86,84,78,64][j], h=[95,98,101,108,121,127,149][j]
    c.set(j===0?0x1c1b23:0x373439)
    for(let i=0;i<=64;i++){
      const a=2.05*(i/32-1)
      const f=1+.013*(i%2)
      add(sin(a)*w*f,h-6*(1-cos(a)), -142-cos(a)*.638*w*f,
        (.55+.21*(i%2))*(1-.3*j/6))
      if(i&&j){
        const p=rim+65*(j-1)+i-1
        idx.push(p,p+65,p+1,p+1,p+65,p+66)
      }
    }
  }
  // Ridge, wings and tip of the nose.
  loft(0xb96547,[[30,6,4,-195,.24],[33,11,9,-198,.56],
    [36,14,14,-201,.73],[41,14,16,-201,.84],[45,13,15,-201,.86],
    [50,11,13,-200,.81],[59,9,12,-195,.78],[68,10,11,-191,.73],
    [77,11,10,-187,.71],[87,16,7,-184,.52]],14)
  for(const s of [-1,1]){
    oval(0xac573a,s*12,36,-199,7.6,6.2,7.5)
    oval(0x311815,s*10,33,-205,3.6,1.5,2,7)
    oval(0xb39378,s*31,69,-178,13,4.4,6)
    // Weather-softened brow, lids and walnut moustache.
    for(let j=0;j<4;j++){
      const root=pos.length/3
      c.set([0x58392b,0x743f2e,0x704c3a,0xa45f47][j])
      for(let k=0;k<=9;k++){
        const t=k/9
        const arch=sin(PI*t)
        const x=s*([10,15,0,16][j]+[44,31,38,30][j]*t)
        const y=[84+.7*s+3*arch-3.8*t,68.7+3*arch,
          21+1.8*arch-(8+s)*t*t,68.8-5.1*arch][j]
        const z=[-194-3.2*arch+20*t*t,-186+8*t*t,-195-1.5*arch+11*t*t,-185.7+8*t*t][j]
        const r=[3.4,2,5.6,1.9][j]*(.18+.74*arch+.16*(1-t))
        for(let m=0;m<6;m++){
          const a=s*m*PI/3
          // Pale whiskers catch the lamp along the curve of the lip
          // and at the outer end of each brow.
          const grain=j===2 || j===0 ? .13*sin(23*t+2*a+s)+.19*t*t : 0
          add(x,y+r*cos(a),z+r*sin(a),.81+.15*cos(a)+grain)
          if(k){
            const p=root+6*(k-1)+m,q=root+6*(k-1)+(m+1)%6
            idx.push(p,q,p+6,q,q+6,p+6)
          }
        }
      }
    }
  }
  oval(0x562321,0,12,-193,24,3.2,2.7)
  oval(0xa65139,0,9,-193,19,3,3)
  // Trimmed beard. The upper edge sinks into the cheeks, the lower edge
  // rolls under the chin. Undulating locks share a continuous surface.
  const beard=pos.length/3,steps=46
  const jaw=[
    [-48,21,9,-162,1,.43],[-45,35,18,-165,2,.61],[-37,46,33,-158,6,.87],
    [-26,57,43,-154,13,.96],[-14,65,51,-148,22,1],[-5,69,51,-146,29,.93],
    [1,72,51,-145,34,.77],[4,73,53,-144,39,.67],[7,73,53,-144,47,.79],
    [12,71,47,-139,51,.63],
  ]
  c.set(0x563b31)
  for(let i=0;i<jaw.length;i++){
    const [y,w,d,z,rise,shade]=jaw[i]
    for(let j=0;j<=steps;j++){
      const a=3.35*(.5-j/steps)
      const side=sin(a),front=cos(a)
      const curl=a+.033*sin(i+4*a)+.027*sin(6*a+i*.4)
      const lock=.55*sin(29*curl)+.46*cos(41*curl-i*.32)
      const silver=Math.max(0,sin(19*a+.7*sin(16*a+i*.5)))**5
      const lift=(1.1*lock+.8*sin(7*a+i*.6))*(i>6 ? .4 : 1)
      const chin=i>6 ? 3.8*exp(-16*a*a) : 0
      const cheek=6*exp(-(((abs(a)-.98)/.36)**2+((i-6)/2.9)**2))
      add((w+lift)*side,y+rise*side**4+1.8*lock,z-(d+lift)*front+chin-cheek,
        shade*(.73+.49*lock+1.02*silver))
      if(i&&j){
        const p=beard+(i-1)*(steps+1)+j-1
        idx.push(p,p+1,p+steps+1,p+1,p+steps+2,p+steps+1)
      }
    }
  }
  // Short, wind-combed locks anchored to three successive jaw sections.
  // Blunt tips preserve the profile as light rakes across the chin.
  for(let j=6;j<41;j++){
    const a=3.35*(.5-j/steps),lean=sin(4.7*j)
    const start=pos.length/3,row=4+(j*17%23)%5
    c.set(j%7===0 ? 0x805e4e : j%3===0 ? 0x674537 : 0x503530)
    for(let k=0;k<3;k++){
      const q=3*(beard+(row-k)*(steps+1)+j)
      const lift=[-2.2,1.9,.1][k],width=[1,2.1,.8][k]
      for(const s of [-1,1]){
        const drift=lean*k+s*width
        add(1000*pos[q]+cos(a)*drift+sin(a)*lift,1000*pos[q+1]-1.8*k*(.7+lean),
          1000*pos[q+2]+sin(a)*drift-cos(a)*lift,.79+.11*lean+.08*s)
      }
    }
    idx.push(start,start+1,start+2,start+1,start+3,start+2,
      start+2,start+3,start+4,start+3,start+5,start+4)
  }
  function sew(parent:Group){
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(pos,3))
    g.setAttribute('color',new Float32BufferAttribute(rgb,3))
    g.setIndex(idx)
    g.computeVertexNormals()
    parent.add(new Mesh(g,material))
    pos.length=rgb.length=idx.length=0
  }
  sew(head)
  // The dark irises and their catchlights move together under fixed lids.
  const eyes=new Group()
  eyes.name='Pupils'
  head.add(eyes)
  for(const s of [-1,1]){
    oval(0x392721,s*29,68,-183,5.2,4.4,4)
    oval(0x170f0d,s*29,68,-185,3,3,2.4)
    oval(0xc7ac8a,s*29+1,69,-187,.9,.9,.5,6)
  }
  sew(eyes)
  return eyes
}
