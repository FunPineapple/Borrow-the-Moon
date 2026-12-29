import { fieldTake } from './field'

// The first three are the same little brass plate moving against the
// buckle at the greeting, the leap and the landing. On the road it often
// barely brushes the leather. Keep those glancing contacts much shorter.
const tags = ['petTag1','petTag2','petTag3','petTag4','petTag5','petTag6','petTag7','petTag8']

export function petGestures(ac: BaseAudioContext, base: {tags:AudioBuffer, fleece:AudioBuffer},
  measure: (clip:AudioBuffer) => AudioBuffer, read = fieldTake) {
  const bank = new Map<string,AudioBuffer>()
  function voice(key:string, ms:number, fallback:AudioBuffer) {
    const cached = bank.get(key)
    if (cached) return cached
    const take = read(key)
    if (!take) return fallback
    const clip = ac.createBuffer(1,ms*24,24000)
    clip.getChannelData(0).set(take.subarray(0,ms*24))
    bank.set(key,measure(clip))
    return clip
  }
  const tag = (i:number) => voice(tags[i],220,base.tags)
  return {
    greet: () => tag(0),
    leap: () => tag(1),
    settle: () => tag(2),
    stride(step:number, swing:number) {
      // Reuse the gait and the existing swing draw. Muting or missing
      // steps cannot change the next contact or any harbor voice.
      const n = Math.floor(Math.abs(step)/4)
      return tag(swing > .64 ? 3 + n%3 : 6 + n%2)
    },
    shake: () => voice('petShake1',860,base.fleece),
    stroke() {
      const take = read('petFur1')
      if (!take) return
      // The quiet nuzzle is already edited at 22.05 kHz. Bring the
      // low-passed stroke to its grid and keep the breath in place.
      const clip = ac.createBuffer(1,Math.ceil(.483*22050),22050)
      const data = clip.getChannelData(0)
      for (let i=0; i<data.length; i++) {
        const t = i*24000/22050, j = Math.floor(t)
        const a = take[j] ?? 0
        data[i] = a + ((take[j+1] ?? 0) - a)*(t-j)
      }
      return clip
    },
  }
}
