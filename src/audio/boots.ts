import { poolVoice } from './voices'
import { fieldTake } from './field'
import type { keeperSoles } from './sole'

// Each slab take includes the heel and its own pressure transfer. The
// forefoot loads about 64 ms after a normal step, nearer 49 ms at a trot.
const heelLeft = [1,2,4,7,10,15], heelRight = [3,6,8,11,14,16]
const quickLeft = [5,6,9,12,15], quickRight = [3,8,10,13,16]
const pivot = [1,3,9,11,13]
const boards = [1,2,3,4,5,6], water = [1,2,3,4,5,6]
const sleeves = [1,2,3,4], lift = [1,2,3,5]
type Soles = ReturnType<typeof keeperSoles>

/** The landing, the walk to the door and each stair share the same boots.
 * The bare heel used for the hull and indoor steps remains separate. */
export function fieldBoots(ac: BaseAudioContext, base: Soles, read = fieldTake) {
  const bank = new Map<string,AudioBuffer>()
  const initial = 0x67616974
  let state = initial

  function surface(name: string, seconds: number, gap = 3) {
    const recent: number[] = []
    function choose(options: number[]) {
      // Exclude the three most recent footfalls across changes of speed
      // or foot. This sequence consumes no shared random numbers.
      state = (Math.imul(state,1664525) + 1013904223) >>> 0
      const choices = options.length === 1 ? options : options.filter(n => !recent.includes(n))
      const index = Math.floor(state * choices.length / 4294967296)
      const next = choices[index]
      recent.unshift(next)
      if (recent.length > gap) recent.pop()
      return next
    }
    function contact(options: number[], damp = false) {
      const key = name + choose(options)
      const id = damp ? key + 'd' : key
      const cached = bank.get(id)
      if (cached) return cached
      const take = read(key)
      if (!take) return
      // Allocate on the first actual planting, then reuse. Keep a playing
      // dry step intact while making the softer one on a film of water.
      const clip = ac.createBuffer(1, seconds * 24000, 24000)
      const data = clip.getChannelData(0)
      if (damp) {
        let sole = 0
        for (let i=0; i<data.length; i++) {
          const x = take[i] ?? 0
          sole += .41 * (x - sole)
          data[i] = .32*x + .68*sole
        }
      } else if (name === 'stepWet') {
        // This layer follows an audible heel by 18 ms. Round the wet
        // recording's own impact, leaving the little droplets at full level.
        let film = 0
        for (let j = 0; j < Math.min(take.length,data.length); j++) {
          film += .55 * (take[j] - film)
          const s = Math.min(1,j/1776)
          const lift = s*s*(3-2*s)
          data[j] = (film + (take[j]-film)*lift) * (.55 + .45*lift)
        }
      } else data.set(take.subarray(0,data.length))
      bank.set(id,clip)
      return clip
    }
    return {choose,contact,clear:() => { recent.length = 0 }}
  }
  const pool = poolVoice(ac)
  const stone = surface('stepStone',.27)
  const deck = surface('stepDeck',.27)
  const wet = surface('stepWet',.24)
  const coat = surface('stepCoat',.35,2)
  // Lifting the lantern is much less frequent than a stride. Track those
  // folds separately so steps in between do not erase the last reach.
  const shoulder = surface('stepCoat',.35)
  return {
    get sole() { return base.sole },
    get left() { return base.left },
    get splash() { return wet.contact(water) ?? base.splash },
    pool() {
      // Keep the later footfall sequence intact without decoding a
      // second, unheard splash for this contact.
      wet.choose(water)
      return pool.next()
    },
    heel: (left:boolean, damp = false) => stone.contact(left ? heelLeft : heelRight,damp) ?? base.heel(left,damp),
    turnover: (left:boolean, damp = false) => stone.contact(left ? quickLeft : quickRight,damp) ?? base.turnover(left,damp),
    scrape: () => stone.contact(pivot) ?? base.scrape(),
    timber: () => deck.contact(boards) ?? base.timber(),
    sleeve: (raised=false) => raised ? shoulder.contact(lift) : coat.contact(sleeves),
    resetSteps() {
      state = initial
      pool.reset()
      stone.clear()
      deck.clear()
      wet.clear()
      coat.clear()
      shoulder.clear()
    },
  }
}
