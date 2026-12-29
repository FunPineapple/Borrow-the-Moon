import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, DataTexture,
  CustomBlending, Group, LatheGeometry, LinearFilter, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PointLight, ShaderMaterial, Sprite, SpriteMaterial, TubeGeometry,
  OneFactor, OneMinusDstColorFactor, SrcAlphaFactor,
  Vector2, Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Context } from '../api'
import { rigidFinish } from '../rigidFinish'

// All profiles are drawn up from the sole of the lamp. The wire bail takes
// the assembly's weight at the origin, in the keeper's curled fingers.
function spun(profile: number[][], segments = 24) {
  const g = new LatheGeometry(profile.map(([r, h]) => new Vector2(.001 * r, .001 * h)), segments)
  // Where a profile ends on the axis, the corresponding triangle
  // collapses in every strip. Compact the index without moving vertices.
  const step = 6 * (profile.length - 1)
  const lo = profile[0][0]===0 ? 3 : 0, hi = profile.at(-1)![0]===0 ? 3 : 0
  if (lo || hi) {
    const src = g.index!.array
    let size = 0
    for (let j = 0; j < segments; j++) {
      src.copyWithin(size, j*step + lo, (j+1)*step - hi)
      size += step - lo - hi
    }
    g.setIndex(new BufferAttribute(src.subarray(0,size),1))
  }
  return g.deleteAttribute('uv')
}

function hardware() {
  const parts: BufferGeometry[] = []
  function patina(shape: BufferGeometry, tint: number) {
    const base = new Color(tint)
    const pos = shape.getAttribute('position')
    const colors = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
      const wear = .86 + .18 * Math.cos(91*x + 173*z - 29*y) + .17 * Math.cos(530*y + 289*z)
      colors[3*i] = base.r * wear
      colors[3*i+1] = base.g * wear
      colors[3*i+2] = base.b * wear
    }
    shape.setAttribute('color', new BufferAttribute(colors, 3)).deleteAttribute('uv')
    parts.push(shape)
  }
  function pipe(points: number[][], mm: number, color: number) {
    const curve = new CatmullRomCurve3(points.map(([x,y,z]) => new Vector3(x,y,z).multiplyScalar(.001)))
    patina(new TubeGeometry(curve, points.length * 3, mm * .001, 7, false), color)
  }
  const iron = 0x463633, brass = 0xb47739
  patina(spun([[0,0],[72,0],[79,3],[79,7],[74,10],[69,25],[67,42],[73,46],
    [73,50],[56,54],[52,62],[53,70],[0,70]]), iron)
  patina(spun([[74,9],[75,12],[74,14],[70,15]]), brass)
  patina(spun([[54,61],[61,64],[60,70],[46,72],[26,78],[15,82],[0,82]]), brass)
  patina(spun([[0,189],[53,189],[66,191],[68,196],[50,202],[39,218],[35,234],
    [44,236],[47,240],[34,244],[33,250],[17,256],[0,257]]), iron)
  patina(spun([[66,192],[69,193],[68,196],[64,197]]), brass)
  patina(spun([[35,222],[38,223],[38,227],[35,228]]), brass)
  // Rolled tubes carry preheated air to the burner. Fine crossing wires
  // protect the belly of the glass, leaving the center of the flame open.
  for (const s of [-1, 1]) {
    pipe([[s*55,47,0],[s*76,65,0],[s*83,105,0],[s*77,200,0],
      [s*65,220,0],[s*32,229,0]], 9, iron)
    patina(spun([[0,0],[11,0],[10,6],[7,8],[0,8]],12)
      .rotateX(Math.PI/2).translate(s*.076,.2,.006),brass)
    for (const side of [-1,1]) {
      pipe([[s*58,70,0],[s*47,89,side*47],[s*26,120,side*63],
        [s*26,157,side*53],[s*48,193,side*16]],1.9,iron)
    }
  }
  pipe([[-76,200,11],[-89,245,7],[-85,312,3],[-55,357,0],[-28,369,0],
    [28,369,0],[55,357,0],[85,312,3],[89,245,7],[76,200,11]],4,iron)
  pipe([[-37,367,0],[0,370,0],[37,367,0]],8,0x6a4024)
  // Filler cap and wick adjustment key.
  patina(spun([[0,0],[14,0],[14,9],[11,13],[14,13],[14,20],[0,20]],12)
    .rotateX(.48).translate(.023,.041,.056),brass)
  pipe([[0,78,0],[0,78,69],[7,78,78],[0,78,84],[-7,78,78],[0,78,69]],2.1,brass)
  const material = new MeshStandardMaterial({
    vertexColors: true, metalness: .61, roughness: .47,
  })
  return new Mesh(mergeGeometries(parts), rigidFinish(material, 'plain'))
}

// Reserve the full alpha range for a smooth falloff. Set its radiance
// separately, so even a faint wick keeps a well-resolved haze profile.
const hazePeak = .385

function glow() {
  // Analytic falloff baked once. Depth testing hides the bloom as the
  // lantern passes behind the keeper or a stone parapet.
  const size = 64, data = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const r2 = ((i % size - 31.5)**2 + (Math.floor(i / size) - 31.5)**2) / 1024
    // Keep the haze below the brightness of the globe. The display pass
    // spreads the exposed wick itself, with the iron cage in silhouette.
    const a = Math.max(0, .24*Math.exp(-11*r2) + .15*Math.exp(-4*r2) - .003)
    data[4*i] = data[4*i+1] = data[4*i+2] = 255
    data[4*i+3] = Math.min(255,Math.round((255/hazePeak)*a))
  }
  const map = new DataTexture(data,size,size)
  map.magFilter = map.minFilter = LinearFilter
  map.needsUpdate = true
  const sprite = new Sprite(new SpriteMaterial({
    color: 0xff7a17, map, transparent: true, depthWrite: false,
    blending: AdditiveBlending, toneMapped: false,
  }))
  sprite.scale.setScalar(.78)
  sprite.renderOrder = 5
  return sprite
}

export function createLantern(ctx: Context) {
  const root = new Group(), lamp = new Group()
  root.name = 'Hurricane lantern'
  lamp.position.y = -.37
  root.add(lamp)
  const halo = glow(), light = new PointLight(0xffa03f,2.5,4.5,2)
  if (ctx.quality==='low') {
    // The mirrors add linear light with the original alpha. On the
    // display only, screen the halo into each channel's headroom.
    const veil=halo.material
    veil.blending=CustomBlending
    veil.blendDst=veil.blendSrcAlpha=veil.blendDstAlpha=OneFactor
    veil.onBeforeRender=renderer=>{
      veil.blendSrc=renderer.getRenderTarget() ? SrcAlphaFactor : OneMinusDstColorFactor
    }
    veil.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',`
        #include <fog_fragment>
        if(moonDisplay) {
          // 1 - (1 - s)^3 gives the faint outer haze more reach while
          // leaving texture in the hottest parts of the chimney.
          vec3 s=gl_FragColor.rgb*gl_FragColor.a;
          gl_FragColor.rgb=s*(3.-s*(3.-s));
        }
      `)
    }
  }
  // Radius and height in mm, then linear radiance. A charred wick
  // rises from the brass, with a hot belly and a long amber tip.
  const plume = [
    [0,0,.012,.007,.004], [5,1,.018,.01,.006], [5,9,.065,.012,.004],
    [14,20,13,4.3,.62], [13,33,15,6,1.35], [6,57,5.4,.94,.086], [0,84,.81,.09,.005],
  ]
  const body=spun(plume,16)
  const colors=new BufferAttribute(new Float32Array(body.attributes.position.count*3),3)
  for(let i=0;i<colors.count;i++) {
    const [,,r,g,b]=plume[i%plume.length]
    colors.setXYZ(i,r,g,b)
  }
  body.setAttribute('color',colors)
  const flame = new Mesh(body,new MeshBasicMaterial({ vertexColors: true }))
  flame.position.y = .08
  const glass = new Mesh(spun([[44,70],[58,83],[64,98],[64,116],[57,141],[48,171],[48,190]]),
    new ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { wick:{value:flame.matrix}, moon:{value:ctx.moonPosition} },
      vertexShader: `
        uniform mat4 wick;
        varying vec3 N, V, toWick, axis;
        varying float h;
        void main(){
          vec4 p = modelViewMatrix * vec4(position,1.);
          N = normalMatrix * normal;
          V = -p.xyz;
          // Read the tilt and stretch of the same flame drawn behind the glass.
          axis = mat3(modelViewMatrix) * wick[1].xyz;
          toWick = mat3(modelViewMatrix) * (wick[3].xyz+.033*wick[1].xyz-position);
          h = position.y;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `
        uniform vec3 moon;
        varying vec3 N, V, toWick, axis;
        varying float h;
        void main(){
          vec3 n=normalize(N), eye=normalize(V);
          float rim=1.-clamp(dot(eye,n),0.,1.);
          rim*=rim;
          // The bowed chimney catches the horizon and a broad silver
          // glint. Both travel across the glass as the keeper turns.
          vec3 ray=reflect(-eye,n)*mat3(viewMatrix);
          float gleam=smoothstep(.937,.999,dot(ray,normalize(moon-cameraPosition)));
          float horizon=1.-smoothstep(.012,.19,abs(ray.y-.085));
          vec3 sky=vec3(.047,.064,.112)+horizon*vec3(.36,.29,.23);
          // Cross a thin wall of glass, then continue parallel through
          // the air inside. The scattered light follows the moving plume.
          vec3 miss=toWick-.0023*refract(-eye,n,.68);
          miss-=eye*dot(miss,eye);
          vec3 up=axis-eye*dot(axis,eye);
          float rise=-dot(miss,up)/max(.08,dot(up,up));
          vec3 across=miss+rise*up;
          float gap2=dot(across,across);
          // Keep the glowing glass legible when only a few pixels wide.
          float px=length(cross(dFdx(V),eye));
          float distant=smoothstep(.004,.012,px);
          float radius=.018-.013*smoothstep(-.006,.048,rise);
          float plume=1.-smoothstep(.000002,radius*radius+.68*px*px,gap2);
          plume*=smoothstep(-.029,-.011,rise)*(1.-smoothstep(.017,.053,rise));
          float aperture=smoothstep(.07,.095,h)*(1.-smoothstep(.139,.19,h));
          float scatter=aperture/(1.+2800.*gap2+1040.*rise*rise);
          vec3 oil=vec3(1.,.26,.021)*(.028+.16*distant+(.31+2.18*distant)*scatter);
          // The flame lights a thin film on the bowed sides of the glass.
          // Keep its reflection clear of the wick and the unresolved glow.
          float shoulder=smoothstep(.000055,.00068,gap2)*(1.-distant);
          oil+=vec3(1.,.33,.062)*(1.56*shoulder*scatter);
          oil+=vec3(4.7,1.48,.11)*plume;
          vec3 sheen=sky*(.069+1.14*rim)+gleam*vec3(1.42,1.35,1.52);
          // Keep the actual mesh visible through the centre. At grazing
          // angles the far wall and its reflections eclipse the interior.
          float alpha=.76-.43*plume+.21*rim+.39*gleam-.18*distant;
          gl_FragColor=vec4(oil+sheen,min(.96,alpha));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }))
  // The depth-tested veil sits at the wick. Composite the front of
  // the chimney over that glow so it cannot wash out the whole globe.
  glass.renderOrder = halo.renderOrder + 1
  light.position.y = halo.position.y = .113
  lamp.add(hardware(),glass,flame,halo,light)
  function update(time: number) {
    const flicker = 1 + (.058*Math.sin(time*11.7 + Math.sin(time*4.1)) +
      .035*Math.sin(time*21.1) + .027*Math.cos(time*6.3)) * (ctx.controls.reduced ? .3 : 1)
    flame.scale.y = flicker
    flame.rotation.z = .09*Math.sin(time*7.1) + .035*Math.sin(time*19.1)
    light.intensity = 2.5 * flicker
    halo.material.opacity = .88*hazePeak*flicker
    light.position.y = halo.position.y = .08 + .033*flicker
    // The lantern-bearing wrist is already current.
    root.updateWorldMatrix(false,false)
    lamp.updateWorldMatrix(false,false)
    light.updateWorldMatrix(false,false)
    ctx.keeper.lantern.setFromMatrixPosition(light.matrixWorld)
  }
  return {root, update}
}
