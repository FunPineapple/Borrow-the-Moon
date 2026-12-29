# Sound sources

Listen for the faint groan when the door opens at No. 13. Part of that sound comes from a wooden boat settling at its mooring. When Pip shakes himself dry, you can hear a little of the keeper’s oilskin in the flap of his ears.

We edited **30 effects generated with OpenAI Sound** into **104 clips** for the game. All the microphone positions and recording conditions in the prompts describe the sound we wanted. The game uses the embedded edits. A fresh generation can sound different.

The game synthesizes the open sea, the pressure under the moon’s pull, the whistle, the gull calls and the ringing body of the bell. Web Audio positions and filters sounds, shapes their timing and fills in for delayed effects. The game has no score.

## Inside the game

| Source | Contents | Encoding before Base64 |
| --- | --- | --- |
| [Moon and pool](../src/audio/voices.ts) | One stereo rush and three mono splashes | Signed 16-bit little-endian PCM at 24 kHz, with stereo channels interleaved |
| [Short effects](../src/audio/cuts.ts) | Two wing strokes, two breaths, four barks and yips, one clapper | Mono at 22,050 Hz, two unsigned 12-bit samples per three bytes with silence at 2,048 |
| [Other effects](../src/audio/field/cuts.ts) | 91 mono clips, 54.855 seconds in all | 24 kHz, four stages of the CDF 9/7 wavelet transform with separate quantization for each group of coefficients |

The rush of air starts 570 ms into a 2.08-second clip. A sustained drag loops from 1.39 seconds. A deliberate reversal can restart the rush while the deeper pressure continues. Each wet footfall at the pool plays one of three splashes cut from a single effect. The shorter splashes elsewhere use a separate effect.

## Clip index

The first column gives the names in the source. Follow a link in the last column to read the prompt. Multiple links identify layers within a single edit.

### Moon and pool

| Clips | Sound | Source effects |
| --- | --- | --- |
| `inrush` | Stereo rush above the pressure in the stone | [Inrush](#inrush) |
| `spray[0]`, `spray[1]`, `spray[2]` | Three splashes in rotation at the pool | [Spray](#spray) |

### Footsteps and cloth

| Clips | Sound | Source effects |
| --- | --- | --- |
| `stepStone1`–`stepStone16` | Stone contacts with weight under the heel | [Stroll](#stroll), [Shoes](#shoes) |
| `stepDeck1`–`stepDeck6` | Boots on boards | [Planking](#planking) |
| `stepWet1`–`stepWet6` | Splash layer for other wet landings | [Shallows](#shallows) |
| `stepCoat1`–`stepCoat5` | Sleeve and shoulder movement | [Oilskin](#oilskin) |
| `stepPaw1`–`stepPaw8` | Pads with faint nail ticks | [Paws](#paws), [Claws](#claws) |

### Pip

| Clips | Sound | Source effects |
| --- | --- | --- |
| `sniff`, `nuzzle` | Breath on the boat and under the hand | [Snuffle](#snuffle) |
| `barkRun`, `yipRun`, `barkHome`, `yipHome` | Two pairs of answering barks | [Reply](#reply) |
| `petTag1`–`petTag8` | Tag swings | [Collar](#collar) |
| `petFur1` | Hand brushing fur | [Petting](#petting) |
| `petShake1` | A shake with small folds of cloth and water | [Shaking](#shaking), [Oilskin](#oilskin), [Shallows](#shallows) |

### Sluice, boats and village air

| Clips | Sound | Source effects |
| --- | --- | --- |
| `seaGate` | Water through the sluice | [Cascade](#cascade) |
| `seaVillage` | Wind in the village | [Leaves](#leaves) |
| `craftBite`, `craftA`, `craftB`, `craftC`, `craftStop` | Winch take-up, teeth and stop | [Ratchet](#ratchet) |
| `craftFlexA`, `craftFlexB` | Two loads on a mooring | [Hull strain](#hull-strain), [Hawser](#hawser), [Wet line](#wet-line), [Hull settling](#hull-settling) |
| `craftFlexC` | Third mooring load | [Hull strain](#hull-strain), [Wet line](#wet-line), [Hull settling](#hull-settling) |
| `craftHullA`, `craftHullB` | Keels touching down | [Hull settling](#hull-settling), [Hull strain](#hull-strain) |
| `craftHullC` | Another grounding with rope strain | [Hull settling](#hull-settling), [Hawser](#hawser) |
| `craftRise` | A hull lifting free | [Hawser](#hawser), [Hull settling](#hull-settling) |
| `craftGrip`, `craftSlip`, `craftReturn` | Hand on the rescue line | [Hawser](#hawser), [Wet line](#wet-line) |
| `craftCargo` | Weight on the skiff | [Hull strain](#hull-strain) |
| `craftDock` | Skiff meeting the dock | [Hull settling](#hull-settling), [Ratchet](#ratchet) |

### Signals, bell and gulls

| Clips | Sound | Source effects |
| --- | --- | --- |
| `handTickA`, `handTickB`, `handTickC`, `handTickD` | Turning the lens | [Brass rim](#brass-rim), [Brass clasp](#brass-clasp) |
| `handOpen`, `handClose` | Two stops on the sliding flag | [Brass rim](#brass-rim), [Brass clasp](#brass-clasp) |
| `handEye`, `handSpring` | Spring catch on the red cord | [Brass rim](#brass-rim), [Brass clasp](#brass-clasp) |
| `handSeatA`, `handSeatB`, `handPilot` | Clasp and pilot catches | [Brass clasp](#brass-clasp), [Brass rim](#brass-rim) |
| `handRed`, `handDrawA`, `handDrawB`, `handSlide` | Cord and bell rope | [Pulley](#pulley), [Hawser](#hawser), [Wet line](#wet-line) |
| `clapper` | Bright attack of the bell | [Bronze](#bronze) |
| `outerWing`, `innerWing` | Feather strokes | [Wings](#wings) |

### The house

| Clips | Sound | Source effects |
| --- | --- | --- |
| `homeSash` | Window movement | [Sash](#sash) |
| `homeBolt` | Hook releasing against the door | [Bolt](#bolt), [Oak](#oak) |
| `homeHinge` | Door opening | [Oak](#oak), [Hull settling](#hull-settling) |
| `homeReturn` | Hinge on the return | [Oak](#oak), [Hull strain](#hull-strain) |
| `homeClose` | Latch seating | [Bolt](#bolt), [Sash](#sash) |
| `homeRoom` | Room sound and a cup | [Kitchen](#kitchen) |

## Sound prompts

These are the original descriptions in alphabetical order. The headings give each effect a short name. Durations are the lengths requested from Sound, before editing.

### Bolt

Requested length · 8 seconds

> Close foley in a quiet cottage entry. An antique brass door latch is lifted on a heavy closed oak door. A short uneven metal movement, a muted clack against the keep, tiny give of the wood as the catch releases. Three separate variations, ample quiet between them. The door stays closed. Dry warm detailed recording with no slam, footsteps, voices, music or background noise.

[Back to the clip index](#clip-index)

### Brass clasp

Requested length · 9 seconds

> Firm brass clasp of a heavy old brass ship lamp engaging into its slot, close dry detail. Several separate latch actions with silences. Muted mechanical thunk followed very closely by a satisfying little metal click, a brief dusk of brass resonance, slight variation in weight between movements. Small solid mechanism in hand, no room echo, water, voices, music, bells, ratcheting or electronic beeps.

[Back to the clip index](#clip-index)

### Brass rim

Requested length · 11 seconds

> Quiet foley of a real antique brass optical instrument. Fingers turn a large finely machined lens ring through individual spring-loaded detents, each a distinct, very short and delicate clockwork tick. Five evenly separated clicks, a pause, then a series of slightly quicker slots and a soft stop. Rounded tactile detail, short low clink with almost no after-ring. Close clean dry studio, no electronic blips, scraping, loud rattle, background, music or voices.

[Back to the clip index](#clip-index)

### Bronze

Requested length · 9 seconds

> One single sound effect. A solid clapper striking a handsome middle-sized cast bronze harbor fog bell about forty centimetres across, suspended in a wooden frame on a deserted stone pier. Outdoor field perspective from three metres away. Short silence at the start then ONE confident unmistakable metallic strike, weight and a crisp clank in the attack, many richly ringing slightly wavering metallic overtones above a warmer lower hum, with the higher partials dying sooner and a faint reflection from the quay. Allow an uninterrupted full natural fade out over seven seconds. No subsequent strokes, no clock melody. Bare bell sound in quiet air, no seagulls, boats, machinery, human sounds, music, ocean, clatter beforehand, or wind noise.

[Back to the clip index](#clip-index)

### Cascade

Requested length · 14 seconds

> Isolated natural stereo water sound. A small heavy stream of salt water pouring continuously under a timber sluice gate, falling about a metre into a stone-lined basin, recorded beside it. Dense tumbling rolls of low aerated water, burbling hollows under the stream, finer spray over the top, irregular eddies. Full steady pressure from start to finish, warm and convincing, detailed low mids. No crash or onset, no metal, no harsh white hiss, no wind, voices or music.

[Back to the clip index](#clip-index)

### Claws

Requested length · 10 seconds

> Very close realistic canine movement sound effect. A real small terrier scampers beside the microphone on smooth dry slate, turns, skitters in place for a second and follows its owner away again. Lively tiny claws irregularly scritching and ticking in quick bright clusters of four, light soft toe pads, almost no bass. Brief scrambles with spaces between. Dry quiet interior room. Just the tiny dog nails and feet. No collar jingling, dog voice, human shoes, speech, music, balls, hard knocking or hollow echo.

[Back to the clip index](#clip-index)

### Collar

Requested length · 10 seconds

> Close foley, one small slim brass name tag on a worn leather puppy collar swinging gently against the tiny buckle. Six isolated movements of the collar with gaps, each a different very brief soft, airy metallic tick followed by a tiny uneven companion tick, slight leather flex. Intimate, dry and delightfully understated, no high sustained note or melody, no bell, dog voice, human voice, music or background noise.

[Back to the clip index](#clip-index)

### Hawser

Requested length · 9 seconds

> Close practical foley. A thick heavy wet braided mooring rope being drawn slowly tight, draped over a worn wooden bollard. Deep smooth muffled friction, weight and a short soft low strain as the damp fibres stretch and settle. Two pulls with a quiet pause in between, soft starts, dull and substantial. Only the thick rope moving. Dry isolated recording, no zipper, clack or rasp, no water, wind, machinery, speech or music.

[Back to the clip index](#clip-index)

### Hull settling

Requested length · 12 seconds

> Isolated detailed foley in the bottom of a small old wooden rowing boat, dry close microphone. A few separated quiet warm hull settling sounds as weight shifts against a mooring. Low resonant almost sighing timber flexes, a single rounded hollow wooden thock then silence, a different deeper flex and quiet knock, generous gaps. No beds, cracking, rapid creaks or clicks, no rubbing grit, crunching, water, wind, music or voices.

[Back to the clip index](#clip-index)

### Hull strain

Requested length · 10 seconds

> Close contact-microphone foley of a gently flexing long wooden beam deep in the hull of a moored boat. Slow warm smooth continuous timber groan under changing tension. A low mellow sound that swells and eases away softly as the load shifts. Two different slow waves of strain, short quiet in between. Only smooth yielding resonant wood. No knocks, brittle cracking, stutters, sharp edges, harsh squeaks, rubbing, wind, water, machinery, music or human voices.

[Back to the clip index](#clip-index)

### Inrush

Requested length · 4.5 seconds

> Isolated cinematic sound design for the moon lifting an entire ocean. One powerful reversed ocean roar inhaling skywards, an accelerating rush of dense air folding into a deep rounded pulse at 1.35 seconds. A soft silvery airy veil trails off to silence. A huge shift in pressure suspended in an open night sky. Wide stereo, immediate quiet stirring onset. No laser zaps, no melody, no music, no ticking, no speech.

[Back to the clip index](#clip-index)

### Kitchen

Requested length · 12 seconds

> Intimate still atmosphere inside a quiet old coastal cottage kitchen in the evening, heard across the room from a doorway. A soft low fire settling in the hearth in the background. A few quiet seconds, a single small porcelain cup is gently set onto a wooden table far inside, soft mellow ceramic and wood, then a few more seconds of quiet. Cozy and calm, natural little room reflections. No other actions, no crackling foreground, modern appliances, water, music, voices, footsteps or wind.

[Back to the clip index](#clip-index)

### Leaves

Requested length · 22 seconds

> A gentle breeze stirring a few leaves high above a small quiet coastal town square in the evening. Delicate airy waves of movement in peaceful stillness, small natural flutters at the very tips of ivy on the stone walls. Clear wide outdoor sound, quiet between little gusts. No loud wind, white noise, insects, birds, dogs, voices, music, motors or close activity.

[Back to the clip index](#clip-index)

### Oak

Requested length · 10 seconds

> Close-up foley of an old heavy oak front door swinging slowly open on a slightly worn iron hinge. About a second of warm uneven wooden movement with a small soft pitched bend of the hinge, then it comes to rest. Quiet pause. The door is pulled almost closed, a gentle wooden settling, and opens again. Human scale, subtle weight, dry indoor microphone. No horror squeal, slams, hammering, voices, music or footsteps.

[Back to the clip index](#clip-index)

### Oilskin

Requested length · 9 seconds

> Isolated close-up subtle fabric foley. A loose, heavy lined waxed cotton fisherman raincoat flexing across shoulders with movement. A few unhurried small shifts of sleeves and folds of stiff damp cloth, low, soft and short with quiet between. Quiet dry room. No footsteps, breathing, zippers, crunchy plastic, water sounds, voices or music.

[Back to the clip index](#clip-index)

### Paws

Requested length · 10 seconds

> Isolated wildlife foley field effect. A single small ten pound terrier trots and then briefly runs across smooth outdoor stone slabs beside a quiet ground-level microphone. Close detailed patter of four light bare paws, a soft cushioned palm thup with the tiny asymmetrical dry ticks of a short claw here and there. Two separate short bursts, a little pause in the middle, stops and plants one last paw. Light weight, natural quadruped gait, no collar, pant, barking, people, adult footsteps, hooves, scraping, distinct echoes, environmental noise or music. Clear quiet studio isolation with space on both ends.

[Back to the clip index](#clip-index)

### Petting

Requested length · 8 seconds

> Isolated quiet foley of one hand gently smoothing a small terrier’s wiry fur. Several separate short, affectionate strokes across the tops of soft ears with quiet gaps, a little pressure at the start then a soft release. Warm, low and fuzzy, subtle soft palm contacts. Close dry microphone. No wind, licks, breathing, jingles, barks, steps, voices or music.

[Back to the clip index](#clip-index)

### Planking

Requested length · 10 seconds

> Studio sound effects recording. The soft rounded thunk, slight give, and very short hollow low resonance of a heavy rubber-soled working boot stepping down on thick worn wooden wharf decking. Twelve separately audible, human-paced varied footfalls on the same solid boards with quiet spaces, growing slightly closer then tapering to a stop. Occasional very soft lateral movement of the sole and board. Dry near microphone, no thin heel taps, loose nails, granular sounds, exaggerated creak, vocalizing, water, gulls, wind or music.

[Back to the clip index](#clip-index)

### Pulley

Requested length · 11 seconds

> Isolated tactile foley in a quiet loft, close perspective at waist level. A heavy braided cotton rope is drawn down firmly by hand through a large smooth old wooden pulley, a soft spinning rasp briefly speeds up then slows, the weight catches with a soft deep knock. Three separate pulls of different effort with silence in between. Damp, worn, yielding materials, a little hollow timber resonance, low friction. No squeak, no chain, no sharp snaps, harsh grains or bells. No voice, wind or music.

[Back to the clip index](#clip-index)

### Ratchet

Requested length · 12 seconds

> Practical foley of the heavy iron gearing in a weathered hand-cranked sluice winch. Individual deep, dull iron pawl catches separated by almost a second of silence, varying strength as the mechanism takes weight. Short taut midrange clunk with a muted mechanical after-ring, no shrill metal, squeal, electronic sound or rapid chatter. Quiet dry recording, no water, talking, background or music.

[Back to the clip index](#clip-index)

### Reply

Requested length · 6.5 seconds

> Isolated natural sound effect for one small adult wire-haired terrier, about two metres away outside in a very quiet field. In the first two seconds two quick distinct happy alert barks, rough little bark ending in a shorter, brighter answering yap. A clear interval of quiet, then one calmer single lower woof and an airy little huff a second later. The same dog all the way through. Lively natural canine timbre with a little terrier rasp, very believable and friendly, like answering a familiar human whistle. Very low noise floor, no other animals, people, whistles, growls, yodels, movement sounds, room reflection, bells, wind, or music. Leave silence at both ends and separate events cleanly.

[Back to the clip index](#clip-index)

### Sash

Requested length · 10 seconds

> Foley of an old wood-framed sash window being lifted up from the inside. The wooden frame slips smoothly up its worn track for about a second with slight glass chatter then a soft two-part wooden end stop. Three such gestures separately with clear space in between. An old cottage, dry clear recording beside the window. No harsh screech, slamming, shattering, outdoor sounds, voices, traffic, wind or music.

[Back to the clip index](#clip-index)

### Shaking

Requested length · 8 seconds

> Isolated practical sound effect of a very small wet terrier vigorously shaking water off its coat. Two separate shakes, each under one second. Fast left-right flapping of soft wet ears, fur snaps in a vivid uneven little rattle and a light spray of fine droplets fans down. Clean outdoor close microphone chest high, a metre away. Quiet around the shakes. No metal tags, barking, panting, paws, wind, voices, static or music.

[Back to the clip index](#clip-index)

### Shallows

Requested length · 11 seconds

> Sound effect. Close microphone above a single pair of rubber-soled boots walking slowly through a very shallow thin film of water over smooth solid stone paving. Separated individual impacts as the heel plants and water softly squeezes out either side of the sole, slight droplets, small wet plap and release with a couple of residual drops. Eight unhurried varied footfalls, some drier and two with a slightly bigger soft splash. Quiet gap between contacts and silence at both ends. Natural full range, intimate. No deep wading, continuous water, rain, gravel, background wash, music or people speaking.

[Back to the clip index](#clip-index)

### Shoes

Requested length · 12 seconds

> Natural isolated cinematic foley. One adult lighthouse keeper walking purposefully in worn leather waterproof boots with thick rubber soles on clean solid flagstone in a quiet outdoor courtyard. One step about every 700 milliseconds, twelve distinct heel-to-toe footfalls at a comfortable walking cadence, then he slows and stops. Heavy yielding heel, rounded soft mid-bass thump, broad soft leathery sole flex catching the smooth slab, sparse tiny shuffling releases. Individual left and right variations, clear and close, no echo. A clean dry microphone on the ground a metre away at a fixed level. No grit, gravel, crunch, sharp clicks, high heels, wooden planks, wet splashes, or clothing. No birds, voices, traffic, wind, score or music. Small silences between each footfall.

[Back to the clip index](#clip-index)

### Snuffle

Requested length · 7 seconds

> Sound effect of one small scruffy adult terrier, very close in a silent dry room. The dog curiously sniffs a familiar hand with two short airy nose snuffles, pauses, then gives a little soft happy nasal exhale and a tiny calm sigh when his ears are rubbed. During the last couple of seconds a single quieter sniff and a warm breath out. Distinct short gestures separated by real silence, very subtle and tender, natural canine texture, clear microphone about thirty centimeters away. Only dog breathing. No whining, barking, panting pattern, collar tags, voices, humans, music, or spatial effects.

[Back to the clip index](#clip-index)

### Spray

Requested length · 6 seconds

> Professional dry Foley, three very distinct little splashes from smacking the surface of a shallow tray of water with the sole of a shoe. Fast onset, tactile soft liquid pop and a few high droplets falling onto wet paving, no big thumps. About one and a half seconds of quiet between splashes. Heard close and very clear, ready to layer over a walking step. Quiet background, no room tone, speech, mud, music or rain.

[Back to the clip index](#clip-index)

### Stroll

Requested length · 13 seconds

> Field foley of relaxed, light, quick walking on slightly coarse old stone, soft broken-in leather boot soles, natural varied footfalls at conversational pace. A short heel brush against the surface and easy toe flex and a hint of sand scuff as weight shifts, a couple of soft shoe pivots, two short stops. Light everyday steps, natural sound close at ankle level. A dry single performer in a quiet place, no gravel, heavy stomping, loud thumps or echo, no crowd, wind, water, voices or music.

[Back to the clip index](#clip-index)

### Wet line

Requested length · 11 seconds

> Close foley recording of hand-hauling a thick damp hemp mooring line through a smooth wooden fairlead. Three or four separated short pulls, each starts by taking up slack then a taut, soft, fibrous pitched strain and a soft stop. Silence between pulls, weight and friction, unhurried, warm, dry microphone. No harsh rasp, clicks, squeals, water, wind, voices or music.

[Back to the clip index](#clip-index)

### Wings

Requested length · 5.4 seconds

> Naturalistic isolated field-recording sound effect of a pair of startled gulls taking off almost together and flying past the microphone. A brief quiet lead-in, then a sudden eruption of fast powerful broad wing beats. Several distinct low airy buffets with rich bass and a crisp dry stuttering feather flick on each upsweep. Uneven real birds' wing flutter overlaps and quickly dwindles into the distance, last second quiet. Heard very close and clear with space around the strokes. Just wings and air, no vocal calls, no feet, no speech, no other environment sounds, no music.

[Back to the clip index](#clip-index)
