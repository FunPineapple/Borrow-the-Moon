import {
  Bone, BufferGeometry, Color, DataTexture, DoubleSide, Float32BufferAttribute, Group,
  LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, RGFormat, Uint8BufferAttribute, Vector3,
} from 'three'
import { dressPelt } from './skin'

type P = [x:number,y:number,z:number]
type Section = [height:number,width:number,depth:number,offset:number]
const {PI,sin,cos,abs} = Math
const tau=2*PI, cream=0xffedd1, wheat=0xefce9f, caramel=0xc5895b

/** Guard hairs stay just far enough apart to show the darker undercoat.
 * The white strip at the base of the atlas covers the collar and paws. */
function guardHairMap(){
  const w=256,h=256,pixels=new Uint8Array(w*h*2)
  pixels.fill(255,0,w*8*2)
  // The right half carries short down on the skin. Its irregular bands
  // continue through the spaces between longer guard hairs on the left.
  for(let y=8;y<h;y++){
    const f=(y-8)/(h-8)
    const bend=.38*sin(4.8*f)+.13*sin(f*16)
    for(let x=0;x<w/2;x++){
      const k=(y*w+x)*2, s=(x+.5)/(w/2)
      const wave=.28*sin(7*s+9*f), u=10*s+bend+wave
      const i=Math.floor(u), edge=abs(s*2-1)
      const tip=.8+.18*cos(21*i)-.22*edge*edge
      const width=f>=tip ? 0 : (.49+.11*sin(i*7.3))*(1-(f/tip)**2.75)
      const strand=Math.min(1,Math.max(0,(width-abs(u-i-.5))*8))
      const taper=Math.min(1,Math.max(0,f*5-.42*edge-.29*sin(i*6.8)))
      const coverage=strand*taper*Math.min(1,Math.max(0,7*(1-edge)-.84*f))
      const light=219+17*sin(i*23)+9*cos(u*tau)
      pixels[k]=light
      pixels[k+1]=Math.round(255*coverage)
      // The down shares this wave but needs no cutout calculation.
      const d=52*s+2*bend+wave, j=k+w
      const soft=210+22*sin(11*Math.floor(d)+f*5)+15*cos(d*tau)+8*cos(s*31+f*17)
      pixels[j]=soft
      pixels[j+1]=255
    }
  }
  const map=new DataTexture(pixels,w,h,RGFormat)
  map.magFilter=LinearFilter
  map.minFilter=LinearMipmapLinearFilter
  map.anisotropy=4
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

function hinge(parent: Group,name:string,x:number,y:number,z:number){
  const g=new Group()
  g.name=name
  g.position.set(x,y,z)
  parent.add(g)
  return g
}

// Sections and curls are drafted in millimetres, in their own joint space.
export function createBody(detail=true) {
  const root=new Group()
  root.name='Harbour terrier'
  const torso=hinge(root,'Barrel',0,.235,0)
  const tail=hinge(torso,'Plume',0,.038,.164)
  const tag=hinge(torso,'Brass disc',0,.006,-.247)
  const p:number[]=[], rgb:number[]=[], indices:number[]=[], normals:number[]=[], uv:number[]=[]
  const moisture={value:1}
  const material=new MeshStandardMaterial({vertexColors:true,roughness:.7,
    alphaMap:guardHairMap(),alphaTest:.34,side:DoubleSide})
  material.name='Wheaten coat and cherry collar'
  dressPelt(material,moisture)
  const c=new Color()
  let seed=15413
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const jitter=(r:number)=>r*(2*rand()-1)
  const pale=()=>rand()<.72 ? cream : 0xf5dcb9

  function add(x:number,y:number,z:number,v=1,s=.5,t=.012) {
    p.push(x*.001,y*.001,z*.001)
    rgb.push(c.r*v,c.g*v,c.b*v)
    uv.push(Math.round(s*255),Math.round(t*255))
  }
  function link(start:number,n:number){
    for(let i=0;i<n;i++) {
      const a=start+i,b=start+(i+1)%n
      indices.push(a,b,a+n,b,b+n,a+n)
    }
  }
  function solid(color:number,rows:Section[],n=14,side=0,light=1,axis:'y'|'z'|'collar'='y'){
    const base=p.length/3
    c.set(color===wheat ? 0xf7ddb2 : color)
    rows.forEach(([h,w,d,offset],i)=>{
      for(let j=0;j<n;j++){
        const a=j*tau/n,u=w*sin(a),v=d*cos(a)
        const down=color===wheat||color===caramel
        const s=down ? .534+.44*(1-abs(a/PI-1)):.5
        const t=down ? .952-.90*i/(rows.length-1):.012
        if(axis==='z')add(side+u,offset-v,h,light*(.9-.16*cos(a)),s,t)
        else if(axis==='collar'){
          const nick=.13*sin(a*11+h*2)+.10*cos(7*a+h*.74)+.12*sin(a*37+.1*h)
          add(u,65+.82*h+.572*v,-175-.572*h+.82*v,light*(.93+nick))
        }
        else add(side+u,h,offset+v,light*(.83+.17*i/(rows.length-1)),s,t)
      }
      if(i)link(base+(i-1)*n,n)
    })
    const end=base+(rows.length-1)*n
    if(axis!=='collar')for(let j=1;j<n-1;j++)indices.push(base,base+j+1,base+j,end,end+j,end+j+1)
  }
  function oval(color:number,x:number,y:number,z:number,w:number,h:number,d:number,n=8){
    const rows:Section[]=[]
    for(let j=0;j<=5;j++){
      const a=(j/5-.5)*3.04
      rows.push([y+h*sin(a),w*cos(a),d*cos(a),z])
    }
    solid(color,rows,n,x)
  }

  const dir=new Vector3(), normal=new Vector3(), lateral=new Vector3()
  let fibreSeed=811
  const variation=()=>((fibreSeed=Math.imul(fibreSeed,1664525)+1013904223>>>0)/2147483648)-1
  function tuft(color:number,start:P,delta:P,out:P,w:number,lift:number,value=1,reach=1){
    const [x,y,z]=start,[dx,dy,dz]=delta
    dir.set(...delta).normalize()
    normal.set(...out).normalize()
    lateral.crossVectors(dir,normal).normalize()
    if(lateral.lengthSq()<.01)return
    // Fan thin, uneven ribbons down the same parting. Their lengths,
    // twist and sweep are independent, while the roots stay together.
    const count=detail ? 3 : 2
    c.set(color)
    for(let strand=0;strand<count;strand++){
      const first=p.length/3
      normals.push(first,normal.x,normal.y,normal.z)
      const offset=(strand+.5+.28*variation())*2/count-1
      const curl=variation()*.51, twist=variation()*.37
      const width=w*(detail ? .33 : .53)*(1+.24*variation())
      const length=(1.44+.38*variation())*reach
      const light=value*(1+.038*variation())
      for(let i=0;i<3;i++){
        const t=i===1 ? .41 : i*.5, f=length*t
        const bow=t*(1-t)*4
        for(let j=0;j<2;j++){
          const edge=(j*2-1)*width*(i===0 ? .23 : i===1 ? 1 : .095)
          const s=w*(offset*(1-.09*t)+curl*bow*.74)+edge
          const h=lift*(bow*.66+(.33+twist*.67)*t)+edge*twist*t-6*(1-t)
          const shade=i===0 ? .87 : i===1 ? .99 : 1.045
          add(x+f*dx+s*lateral.x+h*normal.x,y+f*dy+s*lateral.y+h*normal.y,
            z+f*dz+s*lateral.z+h*normal.z,light*shade,.008+j*.475,.036+t*.96)
        }
      }
      for(let i=0;i<2;i++){
        const a=first+2*i
        indices.push(a,a+1,a+2,a+1,a+3,a+2)
      }
    }
  }
  function finish(parent:Group){
    const geo=new BufferGeometry()
    geo.setAttribute('position',new Float32BufferAttribute(p,3))
    geo.setAttribute('color',new Float32BufferAttribute(rgb,3))
    geo.setAttribute('uv',new Uint8BufferAttribute(uv,2,true))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const attr=geo.getAttribute('normal')
    for(let j=0;j<normals.length;j+=4){
      normal.fromArray(normals,j+1)
      for(let i=0;i<6;i++){
        const k=normals[j]+i
        dir.fromBufferAttribute(attr,k).lerp(normal,i<2 ? .96 : .88).normalize()
        attr.setXYZ(k,dir.x,dir.y,dir.z)
      }
    }
    const mesh=new Mesh(geo,material)
    mesh.castShadow=mesh.receiveShadow=true
    mesh.name=parent.name+' • coat'
    parent.add(mesh)
    p.length=rgb.length=indices.length=normals.length=uv.length=0
  }

  // Barrel tapers behind the ribs, then rounds out over the haunches.
  const back:Section[]=[
    [-220,19,18,-7],[-209,48,55,-8],[-178,75,84,-7],[-135,83,90,-12],
    [-91,82,89,-15],[-32,76,80,-10],[32,68,68,1],[75,65,68,4],
    [117,73,73,0],[146,69,65,3],[175,49,50,3],[191,17,22,4]]
  solid(wheat,back,24,0,.84,'z')
  solid(wheat,[[-41,70,68,-139],[13,78,81,-148],[55,77,82,-167],
    [90,73,73,-191],[129,55,57,-211],[143,34,38,-222]],20)
  for(let i=0;i<back.length-1;i++){
    const [z,w,h,y]=back[i], [nz,nw,nh,ny]=back[i+1]
    const rows=Math.ceil((nz-z)/16)
    for(let j=0;j<rows;j++)for(let k=0;k<27;k++){
      const a=tau*(k+rand())/27, f=(j+rand())/rows
      const sx=sin(a),cy=cos(a), zz=z+(nz-z)*f
      if (cy<-.72 && rand()<.65)continue
      if (zz< -125 && cy>.25)continue
      const bend=zz>146?1:zz< -177?-1:0
      const x=(w+(nw-w)*f)*sx,yy=(h+(nh-h)*f)*cy+y+f*(ny-y)
      const ridge=Math.max(0,Math.min(1,(cy-.38)*1.64))
      const shade=cy>.69+jitter(.22)?(rand()<.4?0xe5b47f:wheat):pale()
      // A warm ridge turns toward gravity at both flanks.
      const drop=4*ridge-(1-ridge)*(42+rand()*13)
      const trail=bend?bend*(14+rand()*10):18+ridge*25+jitter(8)
      tuft(shade,[x,yy,zz],[sx*(15+rand()*6)+jitter(4),drop,trail],[sx,cy,bend*.66],
        11+jitter(4),7+jitter(2),1+jitter(.09))
    }
  }
  // Feathered breeches continue down over the moving haunches.
  for(let j=0;j<128;j++){
    const x=jitter(65),h=jitter(41)
    const z=191-.0063*x*x-.0056*h*h
    tuft(pale(),[x,h,z],[x*.14+jitter(4),-34+jitter(10),16+jitter(5)],
      [x*.014,h*.012,1],11+jitter(3),8,.86+jitter(.13))
  }
  // Damp bib below the collar.
  for(let j=0;j<72;j++){
    const a=jitter(1.35), h=rand()*70-67, s=sin(a), v=cos(a)
    tuft(pale(),[s*68,h,-144-v*66],[s*8+jitter(5),-35+jitter(12),-17*v],[s,0,-v],10,8,.96+jitter(.13))
  }
  // Short waves splay under the jaw, where the collar compresses the fur.
  for(let j=0;j<240;j++){
    const a=tau*rand(),sx=sin(a),cz=cos(a),h=24+rand()*48
    const r=78+rand()*6
    tuft(pale(),[r*sx,65+.82*h+.572*r*cz,-175-.572*h+.82*r*cz],
      [sx*14+jitter(6),-21+cz*6+jitter(7),9+cz*15+jitter(8)],
      [sx,cz*.572,cz*.82],9+jitter(3),7,.91+jitter(.14),.83)
  }
  for(let j=0;j<145;j++){
    const a=tau*(j+rand())/145,sx=sin(a),cz=cos(a),h=-10-rand()*19
    tuft(pale(),[87*sx,65+.82*h+49*cz,-175-.572*h+71*cz],
      [sx*14+jitter(5),-32+cz*5+jitter(7),19+cz*13+jitter(6)],
      [sx,cz*.572,cz*.82],10+jitter(3),8,.83+jitter(.14))
  }
  solid(0xab2d35,[[-15,78,78,0],[-15,89,89,0],[-12,92,92,0],[-5,92,92,0],
    [2,92,92,0],[9,92,92,0],[12,89,89,0],[12,78,78,0],[-15,78,78,0]],64,0,1,'collar')
  for(const h of [-12,9]){
    solid(0x712325,[[h-1.5,91,91,0],[h,93,93,0],[h+1.5,91,91,0]],64,0,1,'collar')
  }
  for(const s of [-1,1])for(const v of [-.42,0,.42]){
    oval(0xd09149,s*92*cos(v),65+53*sin(v),-175+76*sin(v),3,4,4)
  }
  finish(torso)

  solid(0xd7912d,[[-6,16,16,-26],[-4,18,18,-26],[2,18,18,-26],[4,16,16,-26]],18,0,1.23,'z')
  solid(0xffde75,[[-7,14,14,-26],[-6,15,15,-26]],16,0,1.35,'z')
  oval(0xffbd47,0,-6,0,3,10,3)
  oval(0xa66722,0,-28,-7,6,4,1)
  for(const s of [-1,0,1])oval(0xa66722,s*5,-21+abs(s)*2,-7,2,2,1)
  finish(tag)

  const plume:Section[]=[[ -13,21,27,0],[4,29,39,18],[28,28,40,45],
    [61,25,30,72],[94,19,23,83],[125,14,14,79],[152,4,6,68]]
  // Pivot halfway between rings. The same strips of hide and guard
  // hairs bridge the bends, without a seam or a second layer of pelt.
  const bend=new Bone(), tip=new Bone()
  bend.name='Plume bend'
  bend.position.set(0,.0445,.0585)
  tip.name='Plume tip'
  tip.position.set(0,.065,.0225)
  tail.add(bend)
  bend.add(tip)
  solid(caramel,plume,14)
  const plumeCore=p.length/3
  for(let i=0;i<plume.length-1;i++)for(let j=0;j<29;j++){
    const a=tau*rand(),f=rand(),sx=sin(a),cz=cos(a)
    const [y,w,d,z]=plume[i],[ny,nw,nd,nz]=plume[i+1]
    const x=sx*(w+(nw-w)*f),yy=y+f*(ny-y),zz=z+f*(nz-z)+cz*(d+(nd-d)*f)
    const shade=yy>103+10*sx?pale():rand()<.53?0xb27645:0xd49661
    tuft(shade,[x,yy,zz],[sx*7+jitter(4),24+jitter(9),cz*10+(nz-z)*.95],
      [sx,.15,cz],9+jitter(3),6,.96+jitter(.15),.86)
  }
  finish(tail)

  const legs=Array.from({length:4},(_,i)=>{
    const rear=i>=2,side=i%2?1:-1
    const upper=hinge(torso,'Upper '+i,side*.066,0,rear ? .128 : -.128)
    const lower=hinge(upper,'Hock '+i,0,-.105,0)
    const paw=hinge(lower,'Paw '+i,0,-.096,0)
    const thigh:Section[]=rear?
      [[-123,14,21,1],[-106,26,30,-4],[-77,36,47,-14],[-41,42,66,-5],[-6,39,62,4],[14,24,42,4],[29,10,19,3]]:
      [[-122,17,15,2],[-104,27,31,5],[-72,33,39,6],[-35,39,52,1],[1,37,51,-4],[21,26,36,-4],[32,11,18,-4]]
    const shin:Section[]=[[-112,17,15,-1],[-96,22,24,0],[-74,21,23,rear?11:2],
      [-47,22,23,rear?20:1],[-24,24,29,rear?14:0],[0,23,24,2],[14,13,15,1]]
    for(const [pivot,shape] of [[upper,thigh],[lower,shin]] as const){
      solid(wheat,shape,12,0,.86)
      const density=pivot===upper?26:15
      for(let j=0;j<6;j++)for(let k=0;k<density;k++){
        const f=rand(),a=tau*(k+rand())/density,s=sin(a),v=cos(a)
        const [y,w,d,z]=shape[j],[ny,nw,nd,nz]=shape[j+1]
        const x=(w+(nw-w)*f+2)*s, h=y+(ny-y)*f, depth=z+(nz-z)*f+v*(d+(nd-d)*f+2)
        if (pivot===upper&&s*side<-.5 || pivot===lower&&h< -99)continue
        const length=pivot===upper ? 32 : 18
        tuft(pale(),[x,h,depth],[s*12+jitter(4),-length+jitter(7),v*10+6],
          [s,.1,v],9+jitter(3),6,.9+jitter(.11),pivot===upper ? 1 : .70)
      }
      // Shorter guard hairs continue over the moving shoulder and hock.
      if(pivot===upper){
        // Short curls part over a flexing knee before joining the longer
        // tufts below. Each knee has its own groom independent of the back.
        const saved=seed, fibres=fibreSeed
        const count=detail?(rear?87:43):(rear?18:10)
        for(let j=0;j<count;j++){
          const a=jitter(1.3), x=side*(rear?45:39)*cos(a)
          const y=-17+jitter(37), z=(rear?62:49)*sin(a)
          tuft(pale(),[x,y,z],[side*9+jitter(4),-31+jitter(8),z*.2+8+jitter(6)],
            [side*cos(a),.17,sin(a)],8,5,.92+jitter(.11))
        }
        seed=saved
        fibreSeed=fibres
        for(let j=0;j<38;j++){
          const a=jitter(1.52),z=sin(a)*(rear ? 43 : 34)
          const x=side*(21+8*cos(a)),y=28+jitter(14)
          tuft(pale(),[x,y,z],[side*19,-39+jitter(7),9+z*.29],
            [side*cos(a),.42,sin(a)],8,5,.96+jitter(.09))
        }
        if(rear){
          for(let j=0;j<62;j++){
            const a=jitter(1.52), x=side*(17+13*sin(a)), y=7+jitter(22)
            const z=(60-.4*y)*Math.sqrt(1-(x/37)**2)+6
            tuft(pale(),[x,y,z],[side*10+jitter(5),-38+jitter(10),16+jitter(6)],
              [x/40,.26,z/60],8,6,.92+jitter(.11))
          }
        }
      }else{
        for(let j=0;j<31;j++){
          const a=tau*rand(),s=sin(a),v=cos(a),y=-73+jitter(15)
          tuft(pale(),[23*s,y,(rear ? 11 : 2)+23*v],
            [9*s,-24+jitter(5),v*11-4],[s,.1,v],7,5,.86+jitter(.12),.82)
        }
      }
      finish(pivot)
    }
    // A narrow heel runs out into a fan of four digits. The flattened
    // pads meet stone 34 mm below the ankle and register with the damp
    // print, centred 17 mm forward of this joint (street/film).
    const breadth=rear ? 28 : 30
    solid(0xd9b489,[[-29,19,16,-5],[-25,breadth-3,24,-6],
      [-19,breadth,27,-7],[-11,breadth-1,28,-6],[-2,25,26,-4],
      [6,22,21,-1],[15,18,17,1]],detail ? 14 : 10,0,.7)
    const heel=p.length
    solid(0x412d32,[[-34,16,10,-5],[-32,20,15,-5],[-27,22,16,-5],
      [-22,18,14,-5]],detail ? 14 : 12)
    for(let j=heel;j<p.length;j+=3)p[j+2]+=.32*abs(p[j])
    for(const u of [-2,-1,1,2]){
      const outer=abs(u)===2,s=Math.sign(u)
      const x=s*(outer ? 24 : 9), z=outer ? -27 : -40
      const w=(outer ? 9 : 10)+(rear ? 0 : 1),d=outer ? 13 : 15
      const top=(outer ? -7 : -4)+(u===side ? 1 : 0)
      solid(outer ? 0xcaa980 : 0xe0bc96,[[-30,w-4,d-4,z],[-26,w-1,d,z],
        [-19,w,d+2,z+2],[-11,w-1,d,z+4],[top,w-4,d-6,z+5],
        [top+2,3,5,z+7]],detail ? 10 : 8,x,.86)
      solid(0x513336,[[-34,5,d-7,z],[-32,7,d-4,z],[-28,8,d-3,z],
        [-25,6,d-5,z]],6,x)
      // Claws curl toward the stone, clear of the supporting pad.
      const tip=z-d+1
      solid(0x68493e,[[-31,1,1,tip-5],[-28,2.6,3,tip-3],
        [-23,3.7,5,tip-1],[-21,3,4,tip+2]],detail ? 6 : 5,x+s*.9)
    }
    // Sweep the coat forward along the instep.
    const fringe=p.length
    for(let j=0;j<27;j++){
      const a=(j-13+jitter(.48))*.12,s=sin(a),v=cos(a),h=7+4*sin(36*a)
      tuft(pale(),[23*s,h,-22*v],[14*s,-15+jitter(3)-h*.42,-33*v],
        [s,.62,-v],6.2,4.6,.86+jitter(.11),.77)
    }
    // Keep the extra foot detail independent of the next leg's groom.
    const saved=seed,fibres=fibreSeed
    // Two overlapping lengths cover the flexing ankle and turn slightly
    // out above the sole, where the damp tips gather into darker locks.
    const n=detail ? 22 : 12
    for(let row=0;row<2;row++)for(let j=0;j<n;j++){
      const a=(j+.5+jitter(.45))*3.76/n-1.88,s=sin(a),v=cos(a)
      const h=(row ? -10 : 9+4*v)+jitter(6)
      const r=row ? breadth-1 : 24-h*.13
      const z=row ? -6 : rear ? 6 : 1
      tuft(row ? 0xe3c59e : pale(),[s*r,h,z+r*v],
        [s*(row ? 7 : 12)+jitter(3),-29-h+jitter(4),v*(row ? 7 : 5)-2],
        [s,.13,v],5.8,4.2,(row ? .78 : .87)+jitter(.1),row ? .69 : .66)
    }
    for(const u of [-2,-1,1,2]){
      const outer=abs(u)===2,s=Math.sign(u)
      const x=s*(outer ? 24 : 9),z=outer ? -27 : -40
      const count=detail ? 6 : 3
      for(let j=0;j<count;j++){
        const a=s*((j+.5+jitter(.42))/count-.5)*(outer ? 2.4 : 2.1)+s*(outer ? .67 : .09)
        const f=sin(a),v=cos(a),h=(outer ? -7 : -4)+jitter(3)
        tuft(pale(),[x+f*8,h,z+4-v*7],
          [f*7,-17+jitter(4),-v*14],[f,.58,-v],
          5,3.4,.82+jitter(.11),.76)
      }
    }
    if(detail)for(let j=0;j<8;j++){
      const a=(j-3.5+jitter(.45))*.28,s=sin(a),v=cos(a)
      tuft(pale(),[23*s,17+jitter(4),(rear ? 7 : 3)+24*v],
        [s*9+jitter(3),-27+jitter(7),v*8-4],[s,.18,v],5.7,4.2,.88+jitter(.11),.74)
    }
    seed=saved
    fibreSeed=fibres
    for(let j=fringe+1;j<p.length;j+=3)p[j]=Math.max(-.032,p[j])
    finish(paw)
    return {upper,lower,paw}
  })
  return {root,torso,tail,bend,tip,plumeCore,legs,tag,moisture}
}
