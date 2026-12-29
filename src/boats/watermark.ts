import { MathUtils, Mesh, MeshStandardMaterial, Quaternion, Vector3, Vector4, type DataTexture, type Group } from 'three'
import type { Sim } from '../api'
import type { Dinghy } from './physics'
import { deckContact } from './deck'

/** Four retained capillary heights in hull coordinates let a newly exposed
 * bilge stay wet through the roll onto its side. Between the stations the
 * waterline is bilinear. Drying takes about half a minute for the full keel. */
export class Watermark {
  readonly film = new Vector4()
  surface = 0
  private readonly spans: Vector4
  private readonly up = new Vector3()
  private readonly bedPlane = new Vector4()
  private readonly survey = new Float32Array(8)
  private stations?: number[]
  private nearBed = false
  private readonly inverse = new Quaternion()
  private contact?: DataTexture

  constructor(beam: number, length: number) {
    this.spans = new Vector4(beam, length, 1 / beam, 1 / length)
  }

  soak(boat: Dinghy, sim: Sim, dt: number) {
    const { position, rotation } = boat
    this.up.set(0, 1, 0).applyQuaternion(this.inverse.copy(rotation).invert())
    const sample = sim.sample(position.x, position.z)
    this.surface = sample.surface
    // Approximate the bed beneath the hull by a horizontal plane through
    // the centre sample. In local coordinates it tilts as the hull rolls.
    this.bedPlane.set(this.up.x,this.up.y,this.up.z,position.y-sample.bed)
    // A rolled keel samples a different slice of the beach from the
    // pivot. Reuse the central supports and both transom corners.
    const survey = this.survey
    if (boat.clearance<.15) {
      const {contacts,bedSamples,origin} = boat
      const ids = this.stations ??= [0,.165,.32,.4,-.165,-.32,-.4,-.5,-.5].map((z,i)=>
        contacts.findIndex(c=>c.z===origin.length*z && Math.sign(c.x)===(i<7?0:i===7?-1:1)))
      const gain = 1-MathUtils.smoothstep(boat.clearance,.03,.15)
      for (let i=0; i<7; ++i) survey[i] = gain*(sample.bed-(bedSamples[ids[i]] ?? sample.bed))
      const stern = .5*((bedSamples[ids[7]] ?? sample.bed)+(bedSamples[ids[8]] ?? sample.bed))
      survey[7] = gain*(sample.bed-stern)
      this.nearBed = true
    } else if (this.nearBed) {
      survey.fill(0)
      this.nearBed = false
    }
    const level = this.surface - position.y
    const a = .5 * this.spans.x * this.up.x, b = .5 * this.spans.y * this.up.z
    for (let i = 0; i < 4; i++) {
      const height = (level + (i & 1 ? -a : a) + (i & 2 ? -b : b)) / this.up.y
      const film = dt ? Math.max(this.film.getComponent(i) - .011 * dt, height) : height
      this.film.setComponent(i, Math.max(-.75, Math.min(.24, film)))
    }
  }

  dispose() { this.contact?.dispose() }

  apply(hull: Group, low = false) {
    const processed = new Set<MeshStandardMaterial>()
    hull.traverse(mesh => {
      if (!(mesh instanceof Mesh)) return
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const m of materials) {
        if (!(m instanceof MeshStandardMaterial) || processed.has(m)) continue
        processed.add(m)
        const contact = this.contact ??= deckContact(mesh.geometry,this.spans.x,this.spans.y,low)
        const previous = m.onBeforeCompile
        m.onBeforeCompile = (s, renderer) => {
          previous.call(m, s, renderer)
          s.uniforms.uGunwale = { value: this.spans }
          s.uniforms.uWatermark = { value: this.film }
          s.uniforms.uBedPlane = { value: this.bedPlane }
          s.uniforms.uBedSurvey = { value: this.survey }
          s.uniforms.uDeck = { value: contact }
          s.vertexShader = 'varying vec4 vClinker;\n' + s.vertexShader.replace(
            '#include <begin_vertex>', '#include <begin_vertex>\nvClinker = vec4(position,abs(normal.y));')
          s.fragmentShader = 'varying vec4 vClinker; uniform vec4 uGunwale, uWatermark, uBedPlane, uBedSurvey[2]; uniform sampler2D uDeck;\n' + s.fragmentShader
            .replace('#include <color_fragment>', /* glsl */ `
              #include <color_fragment>
              vec2 station = clamp(vClinker.xz * uGunwale.zw + 0.5, 0.0, 1.0);
              vec2 grain = mix(uWatermark.xz, uWatermark.yw, station.x);
              float mark = mix(grain.x, grain.y, station.y)
                         + .009 * sin(vClinker.z * 21. + vClinker.x * 43.)
                         + .026 * (stain-.5) + .012 * (pock-.5);
              float soak = 1. - smoothstep(mark-.021, mark+.028, vClinker.y);
              float tideCrust = 1. - smoothstep(.002,.021,abs(vClinker.y-.029-.063*(stain-.5)));
              float weep = (1.-smoothstep(.01,.166,vClinker.y)) * smoothstep(.46,.71, surface.b);
              diffuseColor.rgb *= mix(vec3(1.), vec3(.42,.53,.59), soak);
              diffuseColor.rgb *= vec3(1.)-vec3(.42,.34,.25)*weep;
              diffuseColor.rgb += vec3(.067,.062,.053)*tideCrust*smoothstep(.33,.64,pock);
            `)
            .replace('#include <roughnessmap_fragment>', /* glsl */ `
              #include <roughnessmap_fragment>
              // Varnish catches small highlights. Exposed tar on the keel
              // stays coarse so it cannot mirror whole bright strips of sky.
              float tar = 1. - smoothstep(-.25,.04,vClinker.y);
              float worn = .072 * (pock-.5) + .041 * sin(vClinker.y * 127. + vClinker.z * 9.);
              roughnessFactor = mix(roughnessFactor, .255 + .23 * tar + worn, soak);
            `)
            .replace('#include <opaque_fragment>', /* glsl */ `
              // The underside of the runners sees the dark seabed rather
              // than the full intensity of the distant environment map.
              outgoingLight -= tar * .72 * (reflectedLight.indirectSpecular + reflectedLight.directSpecular);
              // Wet planking takes a little of the cold light returning
              // from the flooded sand. Keep the keel itself in occlusion.
              float plank = (1. - smoothstep(-.16,.056,vClinker.y))
                          * smoothstep(-.315,-.164,vClinker.y)
                          * (1.-.64*nick);
              float down = max(.0,-inverseTransformDirection(normal,viewMatrix).y);
              float skim = 1.-smoothstep(.0,.52,dot(normal,normalize(vViewPosition)));
              float salt = smoothstep(.35,.70,.64*grainR+.24*pock+.12*stain);
              // At low water a raised end can still see the wet beach.
              // Suppress this bounce where the runner rests on the sand.
              float reach=(1.-smoothstep(.43,.73,uBedPlane.w))*(1.-smoothstep(-.11,.093,vClinker.y));
              float heightOverBed=dot(vClinker.xyz,uBedPlane.xyz)+uBedPlane.w;
              // Follow the bed longitudinally under the keel. Taper off
              // before the runners, which can settle on a separate bar.
              if (reach>0. && abs(vClinker.x)<.20*uGunwale.x) {
                vec4 bow=uBedSurvey[0], aft=uBedSurvey[1];
                float z=vClinker.z*uGunwale.w, d=abs(z);
                vec3 run=z<0. ? aft.xyz : bow.yzw;
                float offset=mix(bow.x,run.x,min(1.,d/.165));
                offset=mix(offset,run.y,clamp((d-.165)/.155,0.,1.));
                offset=mix(offset,run.z,clamp((d-.32)/.08,0.,1.));
                offset=mix(offset,aft.w,clamp((-z-.4)*10.,0.,1.));
                heightOverBed+=offset*(1.-smoothstep(.034,.20,abs(vClinker.x)*uGunwale.z));
              }
              float room=smoothstep(.012,.206,heightOverBed);
              float returnLight=(.38+.93*salt)*(.61+.73*down+.76*skim)
                               *(plank+1.32*reach*room*(1.-.73*nick));
              vec3 tint=mix(vec3(.012,.010,.011),vec3(.009,.013,.019),soak);
              outgoingLight += returnLight*tint;
              outgoingLight *= 1.-.69*reach*(1.-room);
              vec2 gap = abs(4.15*vClinker.y*uGunwale.w - vec2(.1005,.259));
              vec2 boardTop = 1. - smoothstep(vec2(.002),vec2(.016),gap);
              float contact = dot(texture2D(uDeck,station).rg,boardTop)*smoothstep(.70,.94,vClinker.w);
              outgoingLight *= 1.-.82*contact;
              #include <opaque_fragment>
            `)
        }
      }
    })
  }
}
