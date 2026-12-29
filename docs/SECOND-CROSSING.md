# The second crossing

At first, low tide solved almost everything. Then we put a terrier in the last boat.

*This edited account of nine playable builds draws on the [commissioner’s feedback](PROCESS.md), [studio messages](DISPATCHES.md) and browser runs. GPT‑6.3 Astra in Codex built the revisions and tested them. Links point to the current source.*

## 01 and 02 · A hand on the wheel

The sea fell away while a walled courtyard stayed full. Open the sluice and the keeper walked almost all the way home. The commissioner liked his walk but wanted more to do along the way.

At the gate a sideways tug on the brass rim did nothing. The control measured only vertical travel. In 02 we [projected the grip onto the wheel](../src/interaction/wheel.ts) so a quarter turn worked even at an angle. A tap still opened the gate automatically.

## 03 and 04 · A reason to bring the water back

Raising the moon in 03 uncovered the road and stranded the skiff. Lower it just enough and you could [haul the boat in from a dry road](../src/boats/rescue.test.ts). Lower it further and the keeper had to climb the steps to safety.

One test put the terrier two centimeters beyond a landing. The ground beneath his paws dropped more than three meters. We changed how he lined up with the stairs and [tested both travelers together](../tests/story-journey-dog.test.ts) through repeated floods.

Build 03 had two signal tasks at one stop. In 04 we gave each lamp its own stretch of road. You could whistle for Pip.

## 05 to 07 · A moon you could turn away from

In 04 the moon seemed stuck to the screen. In 05 we gave it a [bearing in the sky](../src/sky/arc.ts). In one test a small pan moved it 74 pixels across an 850-pixel view. Its direction in the sky held steady.

For 06 we used [lunar measurements](CREDITS.md) to bring out the dark plains and crater rims. At home you could greet the figure upstairs and [watch them come down](../src/village/answer.ts). That gave us a reason to linger on the steps. The edges of the picture still looked unfinished.

In 07 we worked on the handrail, the base of the lamp and the netting around the barrel. We [measured the view from five fixed lights](../tools/village/lamps/bake.ts) ahead of time so stone and timber could block their light.

## 08 · Pip’s turn

The first signal beam could end in a flat cut over open water. We traced [where it meets the sea](../src/story/scatter.ts) so the bright patch could break across the waves. Moving the moon also began to change the [color of the sky](../src/sky/twilight.ts).

Between the two lamps Pip could now run ahead, take a red cord in his teeth and pull. The dog you rescued lit the way for you. At the second lamp, two short flashes and a long one brought an answer from the lighthouse.

## 09 · Holding still

The commissioner spotted the next problem by stopping. In a replay of 08 we turned the wheel to 86% of its travel and held it still. The blue gate climbed another **91.5 centimeters**. In 09 we gave the wheel, rack and blade [one position](../src/street/gatePose.ts). During the same hold the gate moved **zero**.

Close the blade and the slot shuts immediately. [The water already in the air](../src/water/jet.ts) still lands.

We cut chips into the [edges of the blocks](../src/street/ashlar.ts) and veins of quartz across their tops. The two faces of a wall can now show [different stages of drying](../src/street/ashlarFilm.ts).

Try it with the courtyard full and the sea low. Look at the outside of the wall. Then open the sluice and watch the freshly exposed inside face catch the light.
