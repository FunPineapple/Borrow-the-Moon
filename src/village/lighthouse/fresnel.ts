import {
  BufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial, Vector3, type Vector4,
} from 'three'

/** One turned Fresnel drum inside the iron astragals. Follow the cut at
 * each prism shoulder, then turn the bright convex belt at the waist.
 * The outer sphere bounds a local halo in the sea air. */
export function fresnel(low: boolean, phase: {value: Vector4}, toRelay: Vector3) {
  const positions: number[] = [], faces: number[] = []
  const sectors = low ? 20 : 32
  let last = 0, lastRadius = 0
  function ring(r: number, y: number, n: number, start = false) {
    const base = positions.length / 3
    for (let i = 0; i < n; i++) {
      const a = i * Math.PI * 2 / n
      positions.push(r * Math.sin(a), y, r * Math.cos(a))
      if (start) continue
      const next = (i + 1) % n
      if (lastRadius > .0001) faces.push(last+i,last+next,base+i)
      if (r > .0001) faces.push(last+next,base+next,base+i)
    }
    last = base
    lastRadius = r
  }

  const steps = low ? 3 : 5
  const profile: [number,number][] = []
  for (let i = 0; i < steps; i++) {
    const h = .105 + .315 * i / steps
    profile.push([.822,h], [.862,h + .017])
  }
  profile.push([.824,.423])
  for (let i = profile.length - 1; i >= 0; i--)
    ring(profile[i][0], -profile[i][1], sectors, i === profile.length - 1)
  ring(.863,0,sectors)
  for (const [r,y] of profile) ring(r,y,sectors)

  // The same world-space ray integral is used by the main and mirrored
  // cameras. Draw these faces after the drum so the haze reaches the glass.
  const drum = faces.length
  const rows = 6, cols = 12
  for (let j=0; j<=rows; j++) {
    const v = Math.PI * (j / rows - .5)
    ring(3.5*Math.cos(v),3.5*Math.sin(v),cols,j===0)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setIndex(faces)
  const lamp = new Vector3()
  const material = new ShaderMaterial({
    uniforms: {phase, lamp:{value:lamp}, toRelay:{value:toRelay}},
    transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      uniform vec4 phase;
      uniform vec3 toRelay;
      varying vec3 local, eye, facet;
      varying vec2 toward;
      varying float air, flash;
      void main() {
        local=position;
        eye=cameraPosition-modelMatrix[3].xyz;
        toward=normalize(eye.xz);
        float aligned=max(0.,dot(toward,phase.xy));
        vec3 viewer=normalize(eye);
        float fall=viewer.y+.025;
        flash=exp(-128.*(1.-aligned)-20.*fall*fall);
        // The convex belt reflects the shutter at the half-angle.
        vec3 halfway=normalize(viewer+toRelay);
        facet=vec3(normalize(halfway.xz),.14*halfway.y);
        air=step(1.5,dot(position,position));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec4 phase;
      uniform vec3 lamp;
      varying vec3 local, eye, facet;
      varying vec2 toward;
      varying float air, flash;
      void main() {
        float power=lamp.x+.98*phase.z*(1.-lamp.x), reply=lamp.y;
        if (air>.5) {
          // Keep the broad veil around the housing. The tight scatter
          // follows the exit pupil around the .86 m drum as it turns.
          vec3 sight=normalize(eye-local);
          vec3 path=cross(local,sight);
          float d2=dot(path,path);
          vec3 pupil=vec3(phase.x,-.025,phase.y)*(.86*phase.z*(2.-phase.z));
          vec3 waist=cross(local-pupil,sight);
          float flare=flash+.86*reply;
          float halo=((.24+.108*phase.z)*exp(-1.53*dot(waist,waist))
            +(.14+.088*phase.z)*exp(-.38*d2)
            +flare*(.26*exp(-.58*d2)+.135*exp(-.23*d2)));
          gl_FragColor=vec4(3.15,.46-.16*phase.z+.64*flare,.052+.30*flare,
            power*halo*(1.-smoothstep(5.,10.,d2)));
        } else {
          vec2 normal=normalize(local.xz);
          float facing=max(0.,dot(normal,toward));
          float h=abs(local.y);
          // Integrate unresolved rings over a pixel on distant views.
          float band=(h-.105)*${(steps/.315).toFixed(5)};
          float detail=1.-smoothstep(.22,.92,fwidth(band));
          float rings=detail*cos(6.2831853*band)*smoothstep(.102,.132,h);
          float rim=1.-smoothstep(.30,.474,h);
          float nose=max(0.,dot(normal,phase.xy));
          float axis=nose*nose;
          float shoulder=axis*axis;
          float focus=shoulder*shoulder*nose;
          float belt=exp(-h*h*61.);
          // The optic concentrates light in a moving eye. The fixed
          // courses still pick up a fraction when the eye turns away.
          float peak=focus*focus;
          peak*=peak;
          float glint=peak*peak*(.32+.68*belt);
          float seams=1.-.37*pow(max(0.,rings),6.);
          float heat=power*(.25+.75*facing)*(.22+.78*rim)*seams;
          float sky=pow(max(0.,dot(reflect(-toward,normal),vec2(-1.,0.))),12.);
          vec3 glass=vec3(.016,.025,.048)*(.28+.62*facing-.22*rings);
          glass+=vec3(.061,.079,.102)*(sky+.22*belt)*(.84-.49*rings);
          if(lamp.z>0.) {
            float dy=local.y-facet.z;
            float spot=exp(-153.*(1.-dot(normal,facet.xy))-212.*dy*dy);
            glass+=vec3(1.64,.89,.29)*lamp.z*spot;
          }
          vec3 light=vec3(2.75,.71,.055)*(.55+.29*belt-.26*rings+.41*axis)
                   +vec3(5.6,1.14,.11)*phase.z*(1.52-phase.z)*(.71+.29*belt-.33*rings)
                   +vec3(1.88,.96,.275)*(belt+.42*focus)
                   +vec3(3.6,2.48,.98)*(glint+.26*focus)
                   +vec3(4.2,3.45,1.95)*(flash*(.32+focus)+reply*pow(facing,8.)*(.32+belt));
          // Let the filament run through amber on the first ignition.
          vec3 warming=mix(vec3(.55,.15,.035),vec3(1.),power);
          gl_FragColor=vec4(glass+heat*light*warming,1.);
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const glass = new Mesh(geometry,material)
  function illuminate(pilot: number, incident: number) {
    // The stationary reply yields to the rotating light as its wick catches.
    const power = Math.max(phase.value.z, pilot)
    const reply = Math.max(0, pilot - phase.value.z)
    lamp.set(power, reply * reply, incident)
    geometry.setDrawRange(0, power < .0001 ? drum : Infinity)
  }
  return {glass, illuminate}
}
