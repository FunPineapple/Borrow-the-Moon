import type { PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three'

/** All geometry uses meters, Y up. Simulation time is measured in seconds. */
export interface Sample {
  bed: number
  surface: number
  depth: number
  vx: number
  vz: number
  wetness: number
  exposure: number
  basin: string
}

export interface Sim {
  moon: number
  gateTarget: number
  gate: number
  gateVelocity: number
  gateByHand: boolean
  sea: number
  court: number
  flow: number
  time: number
  tick: number
  step(dt: number): void
  reset(): void
  sample(x: number, z: number): Sample
}

export interface Keeper {
  x: number
  y: number
  z: number
  yaw: number
  speed: number
  stride: number
  raise: number
  home: boolean
  waiting: boolean
  lantern: Vector3
}

export interface Controls {
  yaw: number
  pitch: number
  zoom: number
  muted: boolean
  reduced: boolean
  inspect: boolean
  hidden: boolean
}

export type Quality = 'low' | 'high' | 'capture'

export type Stop = 'skiff' | 'signal' | 'beacon' | 'bell'
/** A story stop records arrival even if a rising sea forces the keeper
 * into shelter. Only the feature which owns a value may advance it. */
export interface Story {
  stop: Stop | null          // journey, latched through refuge maneuvers
  haul: number               // player, fraction of line pulled, 0..1
  hauled: number             // boat, actual travel along line, 0..1
  towTension: number         // boat, effort on the working line, 0..1
  towSpeed: number           // boat, signed fraction of haul per second
  afloat: boolean            // boat, able to move under tension
  secured: boolean           // boat, tied to the landing
  skiff: Vector3             // boat, projected picking center in world space
  rescued: boolean           // dog, safely ashore
  pet: Vector3               // dog, ground contact point in world space
  pipLine: number              // -1 awaiting a call, 0 running, 1 shutter unlatched
  callAt: number             // last whistle, in fixed simulation seconds
  welcomeAt: number          // first whistle or knocker strike at home, or −100
  scratch?: number           // extra seconds spent kneeling for this call
  aim: [number, number]       // azimuth drums on the two signal lanterns
  tilt: [number, number]      // elevation, 0..1
  charge: number              // receiver response while aim settles
  lit: [boolean, boolean]    // beam has held steady on the receiver
  dusk: number                // gradual shift toward blue hour as we travel
  finish: number              // lit window and full returning tide, seconds
  shutter: {sent:number, ordered:number, held:number, age:number, requestAt?:number|null}
  beacon: number             // signal, restored light, 0..1
  pull: number               // bell rope extension
  bell: number               // landing bell, 1 when the stroke is committed
  bellStruck?: boolean       // first clapper contact, absent in older recordings
}

export interface Context {
  scene: Scene
  camera: PerspectiveCamera
  renderer: WebGLRenderer
  canvas: HTMLCanvasElement
  sim: Sim
  keeper: Keeper
  moonPosition: Vector3
  moonRadius: number
  displayMoon?: number       // sky bearing in transit after Home or End
  sampleMoon?(alpha: number): number
  gatePosition: Vector3
  controls: Controls
  story?: Story
  restartAt?(chapter: Stop | 'gate' | 'cord' | 'return'): void
  quality: Quality
  reset(): void
}

/** Fixed step updates run after Sim.step. Render is evaluated once per frame. */
export interface System {
  update?(dt: number): void
  render?(delta: number, alpha: number): void
  reset?(): void
  dispose?(): void
}

export const STEP = 1 / 60
