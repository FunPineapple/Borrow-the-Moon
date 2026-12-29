import { fieldTake } from './field'
import type { recorder } from './materials'

// A distinct length lets the recorder separate take-up from hull strain.
export const RACK_BITE_MS = 575

// Keep the same peak budget for every event. Linear filtering preserves
// the contact's crest and the quiet return of the spring behind it.
function finish(clip: AudioBuffer) {
  const p = clip.getChannelData(0)
  let surface = 0, rest = 0, peak = .0001
  for (let i = 0; i < p.length; i++) {
    surface += .74 * (p[i] - surface)
    rest += .009 * (surface - rest)
    p[i] = (surface - rest) * Math.min(1, i / 16, (p.length - 1 - i) / 180)
    peak = Math.max(peak, Math.abs(p[i]))
  }
  for (let i = 0; i < p.length; i++) p[i] *= .97 / peak
  return clip
}

/** The empty iron catch drops against a heavier assembly. The lower
 * modes also give the recorded contacts the weight of this gate. */
export function gateImpulses(record: ReturnType<typeof recorder>) {
  const take = record(RACK_BITE_MS / 1000)
  take.scuff(0, .002, .009, .77, 1150)
  take.ring(.004, 547, .014, .19, .06)
  take.ring(.004, 1304, .023, -.24, .035)
  take.ring(.005, 2417, .014, .116, .055)
  // Slack closes before the iron wheel can put weight on the blade.
  take.scuff(.018, .001, .011, .94, 1660)
  take.ring(.018, 128, .026, .54, .046)
  take.ring(.019, 273, .021, -.47, .047)
  take.ring(.018, 463, .014, .23, .079)
  take.ring(.019, 752, .042, .215, .038)
  take.ring(.019, 1647, .029, .216, .043)
  take.ring(.02, 2915, .012, -.086, .08)
  take.scuff(.026, .007, .036, .93, 480)
  take.ring(.042, 158, .028, .16, .094)
  take.ring(.043, 486, .019, -.104, .082)
  take.ring(.045, 1304, .016, .063, .065)

  // Square, polished and partly worn faces of the pawl. Keep the
  // rebound short enough to leave space before the next real crossing.
  const tooth = [1, .39, .68].map((edge, i) => {
    const hit = record(.124)
    const at = .006 + .0024 * i
    hit.scuff(0, .002, .011, .64, 810)
    hit.scuff(at, .0011, .005, .92 * edge, 2180)
    hit.ring(at, 271, .011, .34, .072)
    hit.ring(at, 502, .009, -.19, .071)
    hit.ring(at, 812, .013, .18, .055)
    hit.ring(at, 1647, .01 + .01 * edge, .25 * edge, .047)
    hit.ring(at, 2915, .007, -.108 * edge, .064)
    hit.ring(at + .016, 381, .01, .076, .095)
    hit.scuff(at + .016, .0018, .006, .36, 1050)
    return finish(hit.finish())
  })

  // Two straps land in succession. Wet oak takes most of the energy,
  // then the catch settles against its pin as the load comes off.
  const seat = record(.449)
  seat.scuff(0, .002, .013, .99, 1240)
  seat.ring(.003, 285, .017, .295, .087)
  seat.ring(.003, 752, .019, -.225, .041)
  seat.ring(.004, 1647, .014, .163, .056)
  seat.scuff(.013, .001, .009, .93, 1750)
  seat.scuff(.013, .0028, .036, 1.72, 487)
  seat.ring(.013, 91, .043, .69, .044)
  seat.ring(.015, 151, .036, -.447, .056)
  seat.ring(.014, 263, .026, .36, .072)
  seat.ring(.016, 383, .021, .217, .061)
  seat.ring(.017, 812, .026, -.224, .051)
  seat.scuff(.028, .008, .032, .85, 812)
  seat.ring(.032, 116, .041, .243, .086)
  seat.ring(.037, 347, .022, -.144, .073)
  seat.scuff(.073, .0012, .009, .47, 1560)
  seat.ring(.073, 271, .02, .123, .089)
  seat.ring(.074, 812, .017, .11, .063)
  seat.ring(.074, 1647, .024, -.096, .043)
  return { bite: finish(take.finish()), tooth, stop: finish(seat.finish()) }
}

// A short low-pass on the 24 kHz take precedes the fractional read at
// 22.05 kHz. Only the damped body of the dry impact remains underneath.
function fit(clip: AudioBuffer, key: string, weight: number) {
  const take = fieldTake(key)
  if (!take || take.length < 96) return
  const p = clip.getChannelData(0)
  const stride = 24000 / 22050
  const end = Math.min(p.length, Math.floor((take.length - 2) / stride))
  let body = 0
  for (let i = 0; i < p.length; i++) {
    body += .16 * (p[i] - body)
    p[i] = weight * body
    if (!i || i >= end) continue
    const pos = i * stride, j = Math.floor(pos)
    const a = take[j - 1] + 2 * take[j] + take[j + 1]
    const b = take[j] + 2 * take[j + 1] + take[j + 2]
    p[i] += .25 * (a + (b - a) * (pos - j)) * Math.min(1, (end - i) / 144)
  }
  finish(clip)
}

export function fitContacts(bank: ReturnType<typeof gateImpulses>) {
  fit(bank.bite, 'craftBite', .27)
  fit(bank.tooth[0], 'craftA', .16)
  fit(bank.tooth[1], 'craftB', .2)
  fit(bank.tooth[2], 'craftC', .185)
  fit(bank.stop, 'craftStop', .4)
}
