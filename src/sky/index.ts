import {
  Color, DirectionalLight, FogExp2, HemisphereLight, Mesh, Vector3,
} from 'three'
import type { Context, System } from '../api'
import { skyClock } from '../camera/track'
import { placeShadow, shadowWidth, shadowHeight } from './shadow'
import { moonArc, moonSize } from './arc'
import { prepareDusk } from './prefilter'
import { makeSky } from './clouds'
import { eveningProgress, twilight } from './twilight'
import { shareWeather } from './weather'
import { starTime } from './starTime'

export default function sky(ctx: Context): System {
  const { scene, camera, sim, moonPosition } = ctx
  const direction = new Vector3()
  const evening = new Color(0x917d9e), blueHour = new Color(0x666893)
  const key = new DirectionalLight()
  const fill = new DirectionalLight()
  const hemi = new HemisphereLight()
  key.name = 'Moonlight'
  fill.name = 'Sea bounce'
  hemi.name = 'Twilight'
  key.target.position.set(1.7, .45, -8)
  key.castShadow = true
  const shadow = key.shadow
  const size = ctx.quality === 'low' ? 1024 : 2048
  shadow.mapSize.set(size, size)
  Object.assign(shadow.camera, { near: 1, far: 87, left: -shadowWidth/2, right: shadowWidth/2, top: shadowHeight/2, bottom: -shadowHeight/2 })
  shadow.camera.updateProjectionMatrix()
  shadow.normalBias = .019
  shadow.bias = -.00008
  scene.fog = new FogExp2(0x917d9e, .0044)
  scene.background = new Color(0xb188a4)
  const bounce = prepareDusk(scene)
  scene.environmentIntensity = .38

  const light = twilight(sim)
  const meteor = starTime(ctx)
  const sky = makeSky(ctx.quality,camera)
  const unshare = shareWeather(scene,sky.weather)
  scene.add(sky.object)
  scene.add(key, key.target, fill, hemi)

  function render(alpha = 1) {
    // Keep the disc, its shadow and every reflected glint on one bearing
    // while a keyboard stroke travels to the commanded tide.
    const visible = ctx.controls.reduced || ctx.displayMoon === undefined
      ? sim.moon : ctx.sampleMoon?.(alpha) ?? ctx.displayMoon
    moonArc(ctx, visible, moonPosition)
    direction.copy(moonPosition).sub(camera.position).normalize()
    ctx.moonRadius = moonSize(ctx)
    sky.object.position.copy(camera.position)
    const borrowed=light.level(visible)
    const dusk=eveningProgress(ctx.story?.dusk ?? 0, borrowed)
    sky.update(ctx.controls.reduced ? 0 : sim.time, direction, dusk,
      ctx.moonRadius/Math.max(1,moonPosition.distanceTo(camera.position)), borrowed, meteor.sample(alpha))

    // A cloud crossing the lower limb leaves more light in the upper
    // half of the aperture. Shift the key toward the transmitted centroid
    // and soften the penumbra as the clear fraction falls.
    const pass=sky.weather.transmission.value, cover=1-pass
    const arc=sky.weather.centroid.value
    const {x,y,z}=direction
    const h=Math.max(.001,Math.hypot(x,z)), lift=Math.min(1,y/.43)
    key.position.set(
      x+(-z*arc.x-x*y*arc.y)/h,
      y+h*arc.y+.144-.063*lift+.032*cover,
      z+( x*arc.x-z*y*arc.y)/h,
    )
    // The last amber light retreats towards the horizon. Wet edges
    // still catch a silver key while the broad sky reflection fades.
    // The night end of the crossing is already in full blue light.
    const silver=borrowed*(1-.87*dusk)
    const shade=1-.09*silver
    key.color.setRGB(
      1-.35*dusk-.18*cover-.17*silver,
      .815-.047*dusk-.057*cover+.06*silver,
      .64+.36*dusk+.17*cover*(1-dusk)+.21*silver,
    )
    key.intensity=(5.96+.48*lift)*(.18+pass)
    shadow.radius=(1.34+1.31*cover)*(ctx.quality==='low' ? .78 : 1)
    shadow.intensity=.82+.18*pass

    // The western sky supplies broad, cooler light to the wet front
    // faces. Its diffuse response changes more gently than the key.
    fill.position.set(-.42+x,.34,.65)
    fill.color.setRGB(.55-.057*dusk,.647-.056*dusk,1)
    fill.intensity=(1.43-.14*dusk)*(.67+.43*pass)
    hemi.position.set(.12*x,1,.09)
    hemi.color.setRGB(.59-.086*dusk,.615-.04*dusk,1)
    hemi.groundColor.setRGB(.227-.063*dusk,.175-.021*dusk,.29)
    hemi.intensity=(1.39-.24*dusk)*(.96+.07*pass)*shade
    scene.environmentIntensity=(.358-.067*dusk)*(.94+.085*pass)*(1-.18*silver)
    scene.fog?.color.lerpColors(evening,blueHour,dusk).multiplyScalar(shade)
    // During a held gesture the camera may still be at the wheel as
    // the keeper reaches the skiff. Hold the shade with the camera.
    if(ctx.story) placeShadow(key.target.position, key.position, skyClock.get(camera) ?? -ctx.keeper.z, size)
    key.position.setLength(43).add(key.target.position)
  }
  render()
  return {
    render(_delta, alpha) {
      // The constructor's initial pose precedes shader preflight. The first
      // displayed pose follows the asset grace period and precedes mirrors.
      bounce?.prepare()
      render(alpha)
    },
    update:light.update,
    reset() {
      light.reset()
      meteor.reset()
    },
    dispose() {
      bounce?.cancel()
      unshare()
      shadow.dispose()
      scene.environment?.dispose()
      sky.object.traverse(o => {
        if (!(o instanceof Mesh)) return
        o.geometry.dispose()
        for (const mat of Array.isArray(o.material) ? o.material : [o.material]) mat.dispose()
      })
    },
  }
}
