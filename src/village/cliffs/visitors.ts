import {Vector3,type Group,type Material,type Object3D} from 'three'

/** Match the road's contact at the last joint, where the lime batch takes
 * over from the street mesh. Bones are sampled after world matrices update
 * so a lift or a kneel can affect the same frame, in either reflection. */
export function landingContact(group:Group) {
  const points=Array.from({length:8},()=>new Vector3(0,-12,0))
  const ankles:Object3D[]=[], paws:Object3D[]=[]
  const disabled=typeof location!=='undefined'&&new URLSearchParams(location.search).has('no-landing-contact')
  let found=false
  let pass:object|undefined, frame=-1
  function prepare(material:Material) {
    if(disabled)return
    const draw=material.onBeforeRender
    material.onBeforeRender=function(...args){
      draw.apply(this,args)
      // The schist flags, stone bed or lime flight may be drawn first.
      // Sample once per pass, even when a reflection sees all three.
      const render=args[0].info.render
      if(pass===render && frame===render.frame)return
      pass=render
      frame=render.frame
      if(!found && group.parent) {
        group.parent.getObjectByName('The keeper')?.traverse(j=>{
          if(j.name==='Ankle' && j.type==='Group')ankles.push(j)
        })
        group.parent.getObjectByName('The terrier')?.traverse(j=>{
          if(/^Paw [0-3]$/.test(j.name))paws[Number(j.name[4])]=j
        })
        found=true
      }
      if(ankles.length!==2)return
      if(ankles[0].matrixWorld.elements[14]>-61.5) {
        points[0].y=-12
        return
      }
      for(let i=0;i<2;i++){
        const foot=ankles[i].matrixWorld
        points[2*i].set(0,-.08,.015).applyMatrix4(foot)
        points[2*i+1].set(0,-.08,-.126).applyMatrix4(foot)
      }
      for(let i=0;i<paws.length;i++)
        points[4+i].set(0,-.034,-.017).applyMatrix4(paws[i].matrixWorld)
    }
  }
  return {prepare,contact:{value:points}}
}

export const landingGLSL=`
  // The wet polish fades as tread twelve meets the paving. Keep contact
  // on the dry flags until both travellers have left, in either order.
  float contactWeight=tideSteps;
  float furthestFoot=min(landingFoot[4].z,min(landingFoot[0].z,landingFoot[2].z));
  if(furthestFoot< -72. && P.z< -72.75 && abs(P.y-4.05)<.05 && surfaceID!=3.) contactWeight=1.;
  if(contactWeight>0. && level>.1 && landingFoot[0].y>0.){
    vec3 ankle=.5*(landingFoot[0]+landingFoot[2]);
    vec3 gap=P-ankle;
    float near2=dot(gap,gap);
    float shadow=0.;
    if(near2<1.44){
      float contact=0.;
      for(int i=0;i<4;i++) {
        vec3 g=P-landingFoot[i];
        contact+=exp(-dot(g,g)*96.);
      }
      shadow=.21*exp(-near2*8.)+min(.77,.64*contact);
    }
    vec3 pad=P-landingFoot[4];
    if(dot(pad,pad)<.64) {
      for(int i=4;i<8;i++) {
        vec3 g=P-landingFoot[i];
        shadow=max(shadow,.83*exp(-dot(g.xz,g.xz)*335.)*(1.-smoothstep(.012,.064,abs(g.y))));
      }
    }
    #if NUM_POINT_LIGHTS > 0
      // The lantern is the only moving point source. Reflect the oil flame in
      // the wet stone between the observer and the keeper, below the risers.
      vec3 toOil=pointLights[0].position*mat3(viewMatrix)+cameraPosition-P;
      float d2=dot(toOil,toOil);
      if(d2<14. && toOil.y>.06) {
        vec3 ray=normalize(towardEye+vec3(.12*gritBed,.03*porous,0.));
        vec3 aim=normalize(toOil);
        float join=clamp(dot(ray,aim),0.,1.);
        float crossing=ray.x*aim.z-aim.x*ray.z;
        float track=exp(-36.*crossing*crossing-3.4*abs(aim.y-ray.y))*max(0.,dot(aim.xz,ray.xz));
        float oil=pow(join,82.)+.73*track;
        float cut=clamp(.74+.88*gritBed+.42*porous+.27*dust,.06,1.24);
        float sheen=(.029+.44*film+.23*polish)*oil+.015*film;
        glow+=pointLights[0].color*tideSteps*level*cut*sheen/(1.+.65*d2);
      }
    #endif
    if(shadow>.0) {
      float energy=1.-min(.93,shadow)*contactWeight*level;
      reflectedLight.directDiffuse*=energy;
      reflectedLight.indirectDiffuse*=energy;
      totalEmissiveRadiance*=energy;
      glow*=energy;
    }
  }
`
