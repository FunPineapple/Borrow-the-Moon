import type { Story } from '../api'
import { peg } from '../story/cord'
import { aperture, stations, bellPoint } from '../story/state'
import type { recorder } from './materials'
import { layered, readCut } from './layers'
import { fieldTake } from './field'
import { sashLift } from './homeSound'

type Strike = 'lanyard' | 'catch' | 'pilot' | 'detent' | 'lock' | 'pull' | 'bell' | 'answer'
type Emit = (event: Strike, drum: number, sliding?: boolean) => void

/** Track actual drum and rope travel. A held drag, a camera change or a
 * failed approach to a station produces no repeated success sounds. */
export function stationEvents(s: Story, initialHome: boolean, emit: Emit) {
  const drums = s.aim.map((angle, i) => ({angle, tilt: s.tilt[i], lit: s.lit[i], travel: 0, last: -1}))
  let pull = s.pull, rope = 0, lastHaul = -1, grip = -1
  const struck = () => s.bellStruck ?? (s.bell >= 1)
  let rang = struck(), answered = initialHome
  // A face catches across the water after each outgoing flash ends.
  const atGlass=()=>!!s.shutter && s.shutter.age >= (s.shutter.sent===2 ? .75 : .25)+.14
  let lastLine=s.pipLine??-1, pilot=atGlass()
  let shutterOpen=aperture(s)>.4
  return {
    reset(home: boolean) {
      drums.forEach((d,i) => {
        d.angle = s.aim[i]
        d.tilt = s.tilt[i]
        d.lit = s.lit[i]
        d.travel = 0
        d.last = -1
      })
      pull = s.pull
      lastHaul = grip = -1
      rope = 0
      rang = struck()
      answered = home
      lastLine=s.pipLine??-1
      pilot=atGlass()
      shutterOpen=aperture(s)>.4
    },
    update(now: number, home: boolean) {
      // Trigger on actual displacement. A flood or restoring a bookmark
      // should never duplicate a catch or leave faraway sounds queued.
      const line=s.pipLine??-1, glass=atGlass()
      if(line>=.31&&lastLine<.31)emit('lanyard',0)
      if(line>=.56&&lastLine<.56)emit('catch',0)
      lastLine=line
      if(glass&&!pilot)emit('pilot',2)
      pilot=glass
      const open=aperture(s)>.4
      if(open!==shutterOpen)emit('detent',1,open)
      shutterOpen=open
      for (let i = 0; i < drums.length; i++) {
        const d = drums[i], delta = Math.hypot(s.aim[i] - d.angle, .53 * (s.tilt[i] - d.tilt))
        d.travel += delta
        if (s.lit[i] && !d.lit) {
          emit('lock', i)
          d.lit = true
        } else if (delta && !d.lit && d.travel >= (d.last < 0 ? .033 : .058) && now - d.last >= .104) {
          emit('detent', i)
          d.travel = 0
          d.last = now
        }
        d.angle = s.aim[i]
        d.tilt = s.tilt[i]
      }
      rope += Math.abs(s.pull - pull)
      if (struck() && !rang) {
        rang = true
        emit('bell', 0)
      } else if (s.pull !== pull && s.bell < 1 && !rang && rope >= .09 && now - lastHaul >= .105) {
        // During a fast stroke the line slides through the hand between
        // grips. Keep the same draw per contact for later footstep variation.
        const sliding = now - grip < .18 && pull > 0
        if (!sliding) grip = now
        emit('pull', 0, sliding)
        lastHaul = now
        rope = 0
      }
      pull = s.pull
      if (!pull) grip = -1
      if (home && !answered) {
        answered = true
        emit('answer', 0)
      }
    },
  }
}

type RecordClip = ReturnType<typeof recorder>

/** The clapper excites the lip first. The lower body and crown take
 * a little longer to speak. The shell rings in unequal pairs. */
export function landingBell(record: RecordClip) {
  const b = record(7.2)
  // The clapper skids off the lip. Two short, rough bursts catch
  // different parts of the rim before the whole shell takes over.
  b.scuff(0, .00028, .0057, 2.21, 5350)
  b.ring(0, 2973, .014, .74, .28)
  // A low hum behind the prime. Let the minor third (tierce) and
  // nominal carry the toll as the bright clapper sound falls away.
  b.ring(.013, 147.2, 1.72, .42)
  b.ring(.021, 148.05, 1.52, .16)
  b.ring(.009, 296.2, 1.32, .46)
  b.ring(.005, 359.4, 1.59, .68)
  b.ring(.0113, 360.35, 1.31, .33)
  b.ring(.006, 446.1, .66, .23)
  b.ring(.0021, 600.6, 1.16, .76)
  b.ring(.0058, 604.7, .86, .36)
  // The upper rim modes spread progressively farther from octaves.
  // Their wider split lets the onset shimmer before the slow beats.
  b.ring(.002, 873.6, .48, .29)
  b.ring(.003, 934.1, .56, .41)
  b.ring(.001, 1241, .38, .36)
  b.ring(.001, 1693, .21, .38, .024)
  b.ring(.0037, 1706, .14, .27, .021)
  b.ring(.0005, 2289, .087, .53, .062)
  b.ring(.006, 3832, .024, .41, .19)
  return b.finish()
}

/** Prepare only the first 396 ms, immediately before the first strike.
 * The hard contact yields to the bronze in about a tenth of a second.
 * Its faint upper rim dies away while the unchanged shell rings on. */
export function clapper(bell: AudioBuffer) {
  if (!readCut) return
  const data = bell.getChannelData(0)
  const touch = new Float32Array(readCut('clapper'))
  readCut('clapper',touch)
  for (let i=0; i<touch.length; i++) {
    const strike = .76 * Math.max(0,1-i/2380) + .19*(1-i/touch.length)
    data[i] += strike * (touch[i]-data[i])
  }
}

type Play = (clip: AudioBuffer, x: number, z: number, volume: number,
  pitch: number, delay?: number, floor?: number, height?: number, follow?: boolean) => void

// These grips and detents share the original event lengths. Keep the
// first dry contact intact if the takes arrive while it is sounding.
function fitting(record: RecordClip, key: string, seconds: number, dry: AudioBuffer) {
  return layered(() => {
    const take = fieldTake(key)
    if (!take) return dry
    const clip = record(seconds).finish()
    const out = clip.getChannelData(0)
    const scale = 24000 / 22050
    const end = Math.min(out.length, Math.floor((take.length - 1) / scale))
    for (let i=1; i<end; i++) {
      const at = i * scale, j = Math.floor(at)
      const v = take[j] + (take[j+1] - take[j]) * (at-j)
      out[i] = v * Math.min(1, (end-i)/96)
    }
    return clip
  })
}

/** Make each mechanism from its contact surfaces. The return from the house
 * is a latch and a pane of glass moving in a wooden sash. */
export function instruments(record: RecordClip, bell: AudioBuffer, play: Play, seed: () => number): Emit {
  // Damped dry mechanisms for a slow or missing recording bank.
  const click = record(.094)
  click.scuff(0, .004, .011, .52, 863)
  click.scuff(.011, .0009, .004, .78, 2780)
  click.ring(.011, 563, .008, .25, .094)
  click.ring(.012, 2128, .007, .138, .068)
  const lock = record(.47)
  lock.scuff(0, .0017, .012, .87, 1270)
  lock.ring(.003, 317, .014, .28, .074)
  lock.scuff(.043, .0012, .007, 1.24, 2740)
  lock.ring(.044, 212, .024, .44, .089)
  lock.ring(.044, 675, .019, .19, .058)
  lock.ring(.044, 1847, .022, .098, .032)
  lock.scuff(.078, .0017, .008, .51, 1480)
  const cord = record(.25)
  // Friction runs through a wooden block. Spread the load through the
  // grip, with no individual strand strikes or bare broadband burst.
  cord.scuff(0, .039, .058, .67, 354)
  for (let i = 0; i < 7; i++) {
    const pressure = seed()
    const at = .016 * i + .009 * pressure
    cord.scuff(at, .021, .035, .16 + .12 * pressure, 428 + 176 * pressure)
    cord.scuff(at, .034, .031, .11, 286 + 84 * pressure)
  }
  const sash = record(1.18)
  sash.scuff(0, .001, .013, 1.47, 2420)
  sash.ring(.003, 384, .012, .35, .12)
  sash.ring(.008, 1464, .031, .16, .062)
  sash.scuff(.085, .047, .147, 1.69, 954)
  for (let i = 0; i < 11; i++) {
    const t = .09 + .028 * i
    const slide = Math.sin((i + 1) * Math.PI / 12)
    sash.ring(t, 266 + 57 * slide + 16 * seed(), .014, .19 * slide, .27)
    sash.scuff(t, .003, .01, .86, 1708)
  }
  for (const t of [.417, .476]) {
    const a = t === .417 ? 1 : .44
    sash.ring(t, 151, .034, .63 * a, .13)
    sash.scuff(t, .001, .024, 1.88 * a, 1340)
    sash.ring(t + .004, 664, .083, .12 * a)
    sash.ring(t + .006, 669, .069, .085 * a)
    sash.ring(t + .003, 1551, .075, .091 * a, .029)
  }
  const brass = click.finish(), catchPlate = lock.finish()
  // The headland shutter uses the same cast latch, muffled by its felt
  // stop. Reusing the impulse preserves the shared footstep noise stream.
  const returnStop = record(.307).finish()
  const near=catchPlate.getChannelData(0), far=returnStop.getChannelData(0)
  let body=0, air=0
  for(let i=0;i<far.length;i++){
    air += .38*(near[i]-air)
    body += .043*(air-body)
    far[i] = (1.25*air-.31*body)*Math.min(1,(far.length-i)/510)
  }
  // Keep the original sash draws in the shared sequence even when a
  // recording is available. Listen for the lift only on reaching home.
  const strain = cord.finish(), answer = sashLift(record, sash.finish())
  const notches = ['handTickA','handTickB','handTickC','handTickD']
    .map(key => fitting(record,key,.094,brass))
  const shutter = ['handClose','handOpen'].map(key => fitting(record,key,.094,brass))
  const pin = ['handSeatA','handSeatB'].map(key => fitting(record,key,.47,catchPlate))
  const distant = fitting(record,'handPilot',.307,returnStop)
  const eye = fitting(record,'handEye',.094,brass)
  const spring = fitting(record,'handSpring',.094,brass)
  const line = fitting(record,'handRed',.25,strain)
  const grips = ['handDrawA','handDrawB'].map(key => fitting(record,key,.25,strain))
  const slide = fitting(record,'handSlide',.25,strain)
  let edge = 0, hand = 0
  return (event, drum, sliding) => {
    const {x,z} = stations[drum]
    switch (event) {
      case 'lanyard': play(line(),peg.x,peg.z,.084,1.08,0,.55); break
      case 'catch':
        play(eye(),peg.x,peg.z,.117,.89,0,.62)
        play(spring(),peg.x,peg.z,.065,.96,.045,.56)
        break
      case 'pilot': play(distant(),x,z,.163,.96,.18,.42,stations[drum].y,true); break
      case 'detent': {
        const contact = seed()
        // The outer lantern has a sliding flag with two different stops.
        // A lens ring can keep turning through several adjacent notches.
        if (!drum) edge = (edge + (contact < .37 ? 2 : 1)) % notches.length
        const touch = drum ? shutter[sliding ? 1 : 0] : notches[edge]
        const force = (.066 + .04 * contact) * (drum && !sliding ? .82 : 1)
        play(touch(), x, z, force, (drum ? .87 : .91) + .15 * contact, 0, .55)
        break
      }
      case 'lock': play(pin[drum ? 1 : 0](), x, z, .195, drum ? .93 : 1, 0, .63); break
      case 'pull': {
        if (!sliding) hand = 1-hand
        const contact = sliding ? slide() : grips[hand]()
        play(contact, bellPoint.x, bellPoint.z, sliding ? .024 : .074, .89 + .16 * seed(), 0, .57)
        break
      }
      case 'bell': play(bell, bellPoint.x, bellPoint.z, .316, 1, .018, .77); break
      // Meeting rail of the upstairs sash, to the left of the blue door.
      case 'answer': play(answer(), 13.17, -79.24, .165, 1, .12, .68, 6.65, true); break
    }
  }
}
