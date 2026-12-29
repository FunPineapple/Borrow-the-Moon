import { Group, MathUtils, Matrix4, Mesh, Vector3 } from 'three'
import { hullMotion } from './motion'
import { ride } from './ride'
import type { Context, System } from '../api'
import { bed, BOATS } from '../layout'
import * as clinker from './hulls'
import { Dinghy } from './physics'
import { Watermark } from './watermark'
import { hullFrames, skiffFootprint } from './footprint'
import { pressureField } from './pressure'
import { castWeather } from './piles'
import { weather } from './wear'
import { bollards, landingEye, mooringLines, tiePoint } from './moorings'

export default function boats(ctx: Pick<Context, 'scene' | 'sim' | 'story'> & Partial<Pick<Context, 'quality' | 'camera' | 'keeper'>>): System {
  const { scene, sim } = ctx
  const low = ctx.quality === 'low'
  const footprint = skiffFootprint(scene), forward = new Vector3()
  const frames = hullFrames(scene), field = pressureField(scene)
  const fleet = new Group()
  fleet.name = 'The three moorings'
  const bodies = BOATS.map((origin, i) => {
    const tow = i === 2 && !!ctx.story
    return new Dinghy(origin, i, clinker, tow ? landingEye() : tiePoint(i, bed), sim,
      tow ? clinker.sternEye(origin.length) : undefined, field)
  })
  scene.userData.boats = bodies
  const marks = bodies.map(b => new Watermark(clinker.beam(b.origin.length), b.origin.length))
  const grain = clinker.timberGrain()
  const hulls = bodies.map((boat, i) => {
    const hull = clinker.createHull(i, boat.origin.length, boat.towed, low)
    marks[i].apply(hull, low)
    marks[i].soak(boat, sim, 0)
    hull.name = 'Ferry ' + (i + 1)
    hull.traverse(mesh => {
      if (mesh instanceof Mesh) {
        mesh.material.userData.hull = true
        weather(mesh.material, grain)
        mesh.castShadow = mesh.receiveShadow = true
      }
    })
    fleet.add(hull)
    return hull
  })
  const lines = mooringLines(bodies, bed, low)
  if (lines.belay) scene.userData.belay = lines.belay
  const posts = bollards(bodies, low, sim)
  weather(posts.material, grain)
  castWeather(lines.mesh.material,sim,false)
  weather(lines.mesh.material, grain)
  fleet.add(posts, lines.mesh)
  scene.add(fleet)

  const toLines = new Vector3()
  const initial = new Matrix4()
  function render(_dt: number, alpha: number) {
    const tide=hullMotion.get(sim)
    tide?.render(alpha)
    // Skip weaving the three cables once the whole line mesh is behind
    // the eye. A horizontal mirror moves its centre by twice the distance
    // to the water. Allow ±2 metres for every sea and court level.
    const { camera } = ctx
    const zone = lines.mesh.geometry.boundingSphere!
    const visible = !camera ||
      toLines.subVectors(zone.center, camera.position).dot(camera.getWorldDirection(forward))
        + zone.radius + 2*(Math.abs(zone.center.y)+2)*Math.abs(forward.y) >= 0
    for (let i = 0; i < bodies.length; ++i) {
      const b = bodies[i], hull = hulls[i]
      hull.position.lerpVectors(b.previous, b.position, alpha)
      hull.quaternion.slerpQuaternions(b.previousRotation, b.rotation, alpha)
      if(tide){
        const plane=tide.rides[i]
        plane.set(0,0,0)
        if(i===2)tide.passenger.identity()
        if(tide.rise.w){
          const pet=i===2 && !ctx.story?.rescued && scene.userData.terrier
          if(pet)initial.compose(hull.position,hull.quaternion,hull.scale).invert()
          const scale=pet?(pet.a.jump || pet.b.jump?0:1-pet.b.crouch):1
          if(scale>0)ride(b,hull.position,hull.quaternion,tide.wave,plane,scale)
          if(pet && plane.lengthSq()>0)
            tide.passenger.compose(hull.position,hull.quaternion,hull.scale).multiply(initial)
        }
      }
      frames[i].compose(hull.position, hull.quaternion, hull.scale).invert()
      hull.userData.flotation = b.flotation
      hull.userData.grounded = b.grounded
      hull.userData.clearance = b.clearance
      hull.userData.tension = b.tension
      lines.update(i, hull.position, hull.quaternion, marks[i].surface, sim.time, visible,
        tide?.rise.w?tide.towHeight:undefined)
    }
    const skiff = hulls[2]
    forward.set(0,0,1).applyQuaternion(skiff.quaternion)
    forward.y = 0
    forward.normalize()
    footprint.set(skiff.position.x, skiff.position.z, forward.x, forward.z)
  }
  function resetTow() {
    const s = ctx.story
    if (!s) return
    s.hauled = 0
    s.towTension = s.towSpeed = 0
    s.secured = false
    lines.soak(s,marks[2].surface,sim.time,true)
    s.afloat = sim.sample(bodies[2].position.x, bodies[2].position.z).depth > .42
    s.skiff.copy(bodies[2].position)
    s.skiff.y += .31
  }
  resetTow()
  render(0, 1)
  return {
    update(dt) {
      // The tide can lift the skiff while the keeper is still crossing
      // the ramp. A light pull takes up slack until he turns and braces.
      const k = ctx.keeper
      const purchase = k && ctx.story?.stop === 'skiff'
        ? .19 + .81 * (1 - MathUtils.smoothstep(k.speed, .02, .35)) * MathUtils.smoothstep(Math.sin(k.yaw), .46, .89)
        : 1
      for (let i = 0; i < bodies.length; i++) {
        bodies[i].step(sim, dt, ctx.story, purchase)
        marks[i].soak(bodies[i], sim, dt)
      }
      if(ctx.story)lines.soak(ctx.story,marks[2].surface,sim.time)
    },
    render,
    reset() {
      for (let i = 0; i < bodies.length; i++) {
        bodies[i].reset(sim)
        marks[i].soak(bodies[i], sim, 0)
      }
      resetTow()
      render(0, 1)
    },
    dispose() {
      field.fill(0)
      grain.dispose()
      for (const mark of marks) mark.dispose()
      delete scene.userData.belay
      delete scene.userData.boats
      scene.remove(fleet)
      fleet.traverse(mesh => {
        if (!(mesh instanceof Mesh)) return
        mesh.geometry.dispose()
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        for (const material of materials) material.dispose()
      })
    },
  }
}
