# How a stone dries

After the crossing, [the player spotted something odd](FOLLOW-UPS.md#the-color-of-drying-stone). The darker spots on the path to the pool seemed to grow as the stones dried. If anything, the street looked wetter after all the water had gone.

*These notes cover build 14, Afterglow. Quoted lines are verbatim excerpts of GPT‑6.3 Astra assignments and feedback in Codex. We omitted logistics, other assignments and the intervening back-and-forth. Phone results use desktop browsers with emulated screens and touch input.*

## Follow one stone

Raise the moon from shore. Press **I** or tap the waves. Move the pointer along the little profile until it reads **5 m**. The gold ring marks the spot. You can also Tab to the profile, use the arrow keys, then press Enter to give control back to the moon. The blue trace shows depth and the broken amber line shows wetness. Lower the moon while watching the same spot.

On our first pass, the [stone five metres out](../src/interaction/survey.ts) had 72% of its moisture left after two seconds in air, 40% after seven and 19% after seventeen. At the same point on a second ebb, the reading after seventeen seconds was 24%. The earlier tide still mattered. So why did the dark patches grow on the first pass?

**Project lead to paving lead**

> The user specifically asks about the fully dry endpoint, and viewed in sequence here the last frame still reads damp to my eye. Consider the rough dry surface scattering back cool ambient sky and a chalkier value, with real micrograin left intact.

A thin sheet of water had reflected a bright sky. As the sheet broke up, the almost black stone beneath it showed through. Our [paving material](../src/street/film.ts) held the stain at full strength until moisture fell below 31%. We let the rough crowns brighten through the grain as soon as the film separated. First they looked frosted. Warming the dry stone and letting the deepest joints stay dark brought back the relief.

We locked the view, light and stone positions, played back the surface readings from the game, and checked 19 stages. At each stage we counted exposed pixels more than five luma levels darker than both their wet and dry values. Here are the worst frames from the follow view.

| Test | Pixels sampled | Earlier | Revised |
| --- | ---: | ---: | ---: |
| Landscape, high detail | 52,041 | 24.7% | 1.7% |
| Portrait, low detail | 51,014 | 19.6% | 1.6% |

A real walk adds the moving lamp, the sky and [marks from the boots](../src/street/tread.ts). A reflection can still sweep a bright band across the wet road at a shallow angle. We kept that light. We also caught a dry step brightening at the start and narrowed the treatment to the paving between two and seven metres out.

## A boat on the turn

**Project lead to boat lead**

> Confirm the dark band and disturbance form, settle and shift naturally with tide and tension.

When Pip’s boat touches a ridge, its bow can still be floating. The [wet line](../src/boats/moorings.ts) used to lose its little ring on the water the instant the keel touched, even at 97% flotation. We let the measured immersion and the remaining support of the water decide when the ring disappears. On a test run at 60 ticks a second the contact lasted another 13 ticks. We still [check for a dry rope on land](../src/water/painter.test.ts).

## Two whistles

**Project lead to the homecoming team**

> I want to feel the warmth of a quiet hand resting and a living creature signaling it wants you to linger, with no penalty if we let go early.

At the foot of the stairs, call Pip. If he offers his paw, you can [reach back](../src/interaction/whistle.ts) and keep your hand there a while. The keeper bends his [elbow](../src/keeper/answer.ts) before his palm reaches Pip. Holding the gesture gives the dog time to settle. If you let go early he still gets a pat.

**Project lead to Pip’s animators**

> Yes, a single listening turn toward home could convey a real connection. Assess in relation to the keeper and the actual emerging figure.

Let the first greeting play out. Pip listens toward the house when [someone comes downstairs](../src/village/answer.ts). Call him again and look at the kitchen window. Two short flashes and one long one. Someone was watching the signal too.
