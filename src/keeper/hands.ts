import {
  BufferGeometry, Color, Float32BufferAttribute, Group, Matrix4,
  Mesh, MeshStandardMaterial, Quaternion, Vector3,
} from 'three'

// Measurements in millimetres from the centre of the grip, across the
// knuckles, towards the wrist, and into the palm.
type Ring=[across:number,up:number,depth:number,width:number,rise:number,light?:number]

function hand(closed:boolean,pivot:Group,material:MeshStandardMaterial) {
  const knuckles:Group[]=[]
  const p:number[]=[], rgb:number[]=[], idx:number[]=[]
  const roots:number[]=[]
  const x=new Vector3(), y=new Vector3(), axis=new Vector3()
  const at=new Vector3(), point=new Vector3(), tint=new Color()
  const mm=.001
  const ochre=0xc67e56, rose=0xd68b66
  const side=closed ? 1 : -1
  function sew(parent:Group){
    const geometry=new BufferGeometry()
    geometry.setAttribute('position',new Float32BufferAttribute(p,3))
    geometry.setAttribute('color',new Float32BufferAttribute(rgb,3))
    geometry.setIndex(idx)
    geometry.computeVertexNormals()
    // Separate hinges meet along the same gently arched back of the hand.
    // Leave a little slope on either side so the knuckles can still fold.
    const normals=geometry.getAttribute('normal')
    for(let k=0;k<roots.length;k+=2){
      const i=roots[k]
      axis.set(-1,parent===pivot ? -.16 : .04,5*p[3*i+2]).normalize()
      point.fromBufferAttribute(normals,i).lerp(axis,roots[k+1]).normalize()
      normals.setXYZ(i,point.x,point.y,point.z)
    }
    const mesh=new Mesh(geometry,material)
    if(!closed)mesh.position.y=-.021
    if(parent!==pivot)mesh.position.sub(parent.position)
    parent.add(mesh)
    p.length=rgb.length=idx.length=roots.length=0
  }
  function section(color:number,rings:Ring[],n=9,digit?:number|'palm'|'thumb'){
    tint.set(color)
    const start=p.length/3
    for(let i=0;i<rings.length;i++){
      const prev=rings[Math.max(0,i-1)], next=rings[Math.min(i+1,rings.length-1)]
      axis.set(next[0]-prev[0],next[1]-prev[1],next[2]-prev[2]).normalize()
      x.set(1,0,0).addScaledVector(axis,-axis.x).normalize()
      y.crossVectors(axis,x)
      const [u,v,w,a,b,shade=1]=rings[i]
      at.set(u,v,w)
      for(let j=0;j<n;j++){
        const phase=j*2*Math.PI/n
        const across=Math.cos(phase),deep=Math.sin(phase)
        point.copy(at).addScaledVector(x,a*across).addScaledVector(y,b*deep)
        let light=shade*(.94-.11*deep),nail=0,flush=0
        if(typeof digit==='number'){
          // Neighbouring fingers shade one another at the web. Leave
          // the outside of the index and little finger open to the sky.
          if(across<0 ? digit>0 : digit<3)
            light*=1-across**4*(closed ? .59 : .47-.026*i)
          if(i===1 || i===4 || i===8)flush=.78-.09*digit
          if(closed){
            // The index leans into the thumb. The middle knuckle
            // stands proud of its neighbours over the wire.
            if(deep<0 && i>0 && i<4)
              point.addScaledVector(y,deep*[.6,1.7,.7,-.5][digit])
            light*=.91-.11*deep+.035*Math.cos(digit*2.1+i)
            if(i>=9 && i<=11 && deep<-.9)nail=(i===11 ? .72 : .85)*(1-.065*digit)
          }else if(deep<0){
            if(i>0 && i<7){
              const arch=[-.6,-1.8,.55,2.3][digit]
              point.y-=deep*(arch+.72*across)
            }
            // Carry a broad tendon out from the web, warming the hollows
            // around each joint. The little finger rolls farther into shade.
            const back=-deep, turn=i<2 ? .01 : i<4 ? .085 : i<7 ? .15 : .10
            if(i<4)roots.push(p.length/3,back*(i===1 || i===2 ? .9 : .18))
            light*=1-back*(turn+.016*digit+.11*across*across-.04*across)
            flush+=back*(i===2 || i===5 || i===9 ? .54 : .17)
            // Leave skin around the short nail and a softer, rosy cuticle.
            if(i>=9 && i<=11 && deep<-.9)
              nail=(i===9 ? .22 : i===10 ? .64 : .42)*(1-.055*digit+.1*across)
          }
        }else if(digit==='thumb'){
          if(i===4 || i===7)flush=.5
          if(i>=rings.length-4 && i<rings.length-1 && across<-.8)nail=.62
        }else if(digit==='palm' && deep<0){
          // Flatten the back of the hand over the metacarpals. The
          // tendons separate just before the row of knuckles.
          const ridge=Math.cos(.293*(point.x+32)+.009*(v+16))
          const spread=Math.max(0,1-Math.abs(v+9)/33)
          const web=Math.max(0,Math.min(1,(-v-7)/11))
          if(web && i<8)roots.push(p.length/3,.9*web*Math.min(1,-1.28*deep))
          point.z+=deep*spread*(8*across**2+2.15*ridge-1.15*web)
          point.y-=deep*spread*(.071*point.x+web*(2.4+2*across**2-2.7*ridge))
          light+=spread*(.16*ridge+.045*Math.sin(.17*point.x+.29*v))
          flush=.37*spread*(1+ridge)
          // Turn the exposed lip of the web down between the finger roots.
          light*=1+deep*web*(.155+.06*ridge)
          flush-=.12*deep*web
        }
        // The wool casts a short shadow across the base of the hand.
        if(!closed && (digit==='palm' || digit==='thumb') && v>0)
          light*=1-.48*Math.min(1,v/25)
        if(closed)p.push(mm*point.x,mm*point.y,mm*point.z)
        else p.push(mm*point.z,mm*point.y,mm*point.x)
        rgb.push((tint.r+.31*nail+.04*flush)*light,(tint.g+.2*nail-.021*flush)*light,
          (tint.b+.14*nail-.005*flush)*light)
        if(i){
          const l=start+(i-1)*n+j,r=start+(i-1)*n+(j+1)%n
          if(side===1)idx.push(l,r,l+n,r,r+n,l+n)
          else idx.push(l,l+n,r,r,l+n,r+n)
        }
      }
    }
  }
  // The tendon plane flattens above the knuckles. The thumb pad swells
  // below the radius on the inside edge.
  if(closed) {
    // The bail swings across the heel of the hand. Round the hollow
    // behind the handle and leave room at either end for the bent wire.
    section(ochre,[[0,68,-2,32,26,.52],[-1,42,-6,32,22,.77],[-2,32,-10,35,22,.91],
      [-1,25,-15,39,19],[-2,14,-22,44,17],[-1,4,-25,45,15],
      [1,-3,-24,43,13,.88],[3,-8,-23,32,8,.6],[3,-8,-22,1,1,.45]],20)
    section(ochre,[[22,36,-3,7,7,.63],[23,25,-8,16,12,.84],
      [27,18,-14,18,13],[29,11,-19,17,12],[30,0,-22,12,11,.87],[30,-7,-22,1,1,.74]],10)
  }else{
    section(ochre,[[0,57,0,20,18,.5],[0,43,0,28,22,.81],[-2,31,1,36,23],
      [-2,19,1,41,23],[-2,5,0,44,20],[-1,-8,-2,45,17],
      [0,-17,-2,43,14,.96],[0,-24,-1,37,9,.77],[0,-25,1,1,1,.58]],24,'palm')
  }
  if(!closed)sew(pivot)
  for(let j=0;j<4;j++){
    const u=-32+j*21.5
    const b=[11.3,11.6,10.7,9.6][j]
    if(closed){
      // The middle two pads bear the weight. The outer fingers leave
      // room for the taper where the handle meets the wire.
      const shift=[1,4.25,4,.9][j]
      section(rose,[[u,8,-23,b*.85,9,.67],[u,-4,-24.3,b*1.11,14],[u,-14+.33*shift,-20,b,12],
        [u,-20+.67*shift,-14,b*.95,11,.85],[u,-24+shift,-9,b,11],
        [u,-24+shift,-6,b*.96,10,.84],[u,-24+shift,1,b,11],
        [u,-20+.82*shift,12,b*.91,11],[u,-16+.5*shift,17,b*.92,10,.83],
        [u,-8+.28*shift,22,b*.83,9,.85],[u,1,23,b*.81,9,.74],[u,7,21,b*.57,6,.5],
        [u,10,20,.1,.1,.35]],9,j)
    }else{
      // The index points toward the whistle. Each successive finger
      // rests a little farther into the palm and closes toward its centre.
      const fan=[-4.1,.2,1.2,4][j],tip=[-95,-100,-93,-81][j],bend=[0,5,10,15][j]
      const end=u+[-2.8,.5,-.4,.8][j]
      section(0xcb805b,[[u,-3,-3,b*.8,8,.85],[u,-15,-4,b*1.1,13,1.03],
        [u+fan*.11,-22,-4,b*1.03,11.7,.93],[u+fan*.56,-37,-2.9,b*.86,9.8],
        [u+fan*.7,-44,-1.7,b*.95,10.4,1.06],[u+fan*.8,-48,-.6,b*.93,10.1,.91],
        [u+fan*.87,-52,1,b*.89,9.6],[u+fan,tip+19,6+bend*.21,b*.77,8.8],
        [u+fan,tip+16,8+bend*.33,b*.82,9.1,.94],[u+fan*.8,tip+12,10+bend*.49,b*.76,8.4],
        [end,tip+5,14+bend*.85,b*.73,7.7],[end,tip+1,17+bend,b*.56,5.7,.98],
        [end,tip-2,20+bend,.1,.1,.84]],10,j)
      const joint=new Group()
      joint.name=['Forefinger','Middle finger','Ring finger','Little finger'][j]
      joint.position.set(-.004,-.037,u*mm)
      pivot.add(joint)
      knuckles.push(joint)
      sew(joint)
      // A second hinge curls the fingers around the painter. Keep the
      // nail and the rest of the finger on a single skin.
      const curl=new Group()
      curl.name='Curl'
      curl.position.set(.005,-.032,0)
      joint.add(curl)
    }
  }
  if(closed) {
    section(ochre,[[-18,44,5,10,7,.51],[-23,36,7,17,13,.86],[-34,25,14,16,16],
      [-42,15,23,15,15],[-45,7,28,13,13],[-45,0,31,13,13,.84],
      [-38,-7,35,12,11],[-31,-10,37,11,11],[-25,-15,37,9,9],[-21,-18,36,1,1]],12,'thumb')
  }else{
    section(ochre,[[-12,42,2,12,10,.55],[-21,31,9,18,13],[-31,19,13,19,16],
      [-42,8,17,19,17],[-50,-1,22,16,14],[-56,-9,28,12.4,13,.92],
      [-59,-15,31,12,12.5],[-59,-22,34,11,12],[-57,-32,39,10,11],
      [-56,-36,41,8,8,.8],[-54,-40,42,.1,.1]],12,'thumb')
  }
  if(closed)sew(pivot)
  else{
    const thumb=new Group()
    thumb.name='Thumb'
    pivot.add(thumb)
    sew(thumb)
  }
  return knuckles
}

export function fitHands(arms:{end:Group}[],material:MeshStandardMaterial) {
  const left=new Group(),right=new Group()
  left.name='Open hand'
  right.name='Bail grip'
  left.position.y=.021
  arms[0].end.add(left)
  arms[1].end.add(right)
  const fingers=hand(false,left,material)
  const curls=fingers.map(j=>j.getObjectByName('Curl')!)
  const thumb=left.getObjectByName('Thumb')!
  // Leave a 20 mm passage across the fist. The shorter little finger
  // closes less at the knuckle than the other three.
  const fold=[.742,.789,.792,.553]
  const whistle=[0,0,.95,1]
  hand(true,right,material)
  const tip=new Group(),palm=new Group()
  tip.name='Fingertip'
  tip.position.set(.019,-.118,-.034)
  palm.name='Palm'
  palm.position.set(.022,-.033,0)
  left.add(tip,palm)
  const x=new Vector3(), y=new Vector3(), z=new Vector3()
  const frame=new Matrix4()
  let lastHold=-1,lastTake=-1
  return (lamp:Quaternion,bow:number,call=0,stroke=0,hold=0,take=0,curl=0)=>{
    // Straightening the arm draws the cuff back over the wrist, leaving
    // the return line clear of the knitted inner sleeve.
    left.position.y=.021-.030*take
    // The palm opens toward the terrier. A turn about the long axis of
    // the forearm avoids pulling the wrist out of its knitted cuff.
    left.rotation.set(.08+.13*bow+.09*curl,-1.90*bow-.46*curl,-.11-.55*bow+.08*curl,'YXZ')
    // A steady fist follows the wrist without changing the local hinges.
    // A whistle or a greeting needs one reset after the gesture.
    if(bow || call || curl || lastHold!==hold || lastTake!==take){
      // A half-closed hand follows Pip's effort. Keep the index loose
      // and fold the shorter outer fingers farther into the palm.
      fingers[0].rotation.z=bow*(.09+.056*Math.sin(stroke))+fold[0]*hold+.14*curl
      fingers[1].rotation.z=bow*(.15+.092*Math.sin(stroke-.31))+.07*call+fold[1]*hold+.23*curl
      // Keep the two whistling fingers straight. Fold the others at
      // both joints once the hand has cleared the rope or brass.
      const open=Math.min(1,1.5*take)
      const tuck=call*(1-open)
      fingers[2].rotation.z=bow*(.21+.106*Math.sin(stroke-.53))+1.15*call-.34*tuck+fold[2]*hold+.34*curl
      const strokeEnd=bow ? Math.sin(stroke-.79) : 0
      fingers[3].rotation.z=bow*(.25+.088*strokeEnd)+1.36*call-.53*tuck+fold[3]*hold+.39*curl
      // The fingertips follow the knuckles a little later in the stroke.
      // The outer pair wrap farther around the crown behind Pip's ear.
      const rub=bow*(.5+.5*strokeEnd)
      for(let j=0;j<4;j++){
        const bend=(.078+.059*j)*bow+(.09+.022*j)*rub
        curls[j].rotation.z=(1.247-.082*j)*hold+(.22+.11*j)*curl+bend+whistle[j]*tuck
      }
      thumb.rotation.set((.375+.20*(1-hold))*open+.09*curl-.046*bow-.061*rub-.21*tuck,
        -.245*open-.075*curl-.046*bow-.12*tuck,.09*open+.05*curl-.025*rub)
      lastHold=bow || call || curl ? -1 : hold
      lastTake=take
    }
    x.set(1,0,0).applyQuaternion(lamp)
    z.set(-x.z,0,x.x).normalize()
    y.crossVectors(z,x)
    right.quaternion.setFromRotationMatrix(frame.makeBasis(x,y,z))
  }
}
