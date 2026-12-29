# From the curb to the kitchen

Watch the first low stretch of road as you lower the moon. A little water enters from one side. The dark joints carry it between the stones. A second front follows from the other side. Take the moon back up before they meet and you can leave a trace of water there.

## How did the puddle get there?

An early version intersected the sea with a dip in the road. The lowest stones in the middle went under while both curbs still looked dry. From the beach the water appeared to well up through the paving.

Now the [survey](../src/water/apronSurvey.ts) reads the built road. It samples 32 strips across each row of the two edges. A low joint can admit a trickle before a broad stone admits a sheet. The central paving has 20 columns and 35 rows. [A local flow model](../src/water/runlet.ts) gives each shared face one discharge. One cell loses exactly what its neighbor receives. It takes four pressure steps per 60 Hz tick on the game's accelerated clock. Water in a hollow can seep away when the sea drops.

The [surface](../src/water/apron.ts) carries height, two components of velocity and the age of the wet film. The paving and the [inspection readout](../src/interaction/apronReading.ts) both use it. Press **I** and look at the center of the first dip during the flood and again during the ebb.

This is a small local model driven by the harbor. The harbor supplies the heads at the two edges. It does not subtract the few liters in each cell from the large reach. At full cover, the surface rejoins the reach. The local budget counts this exchange separately from the flow across the curbs. The keeper still checks the shared route model to decide when to walk. Tests cover a sealed curb, opposing streams, drawdown, rejoining the tide and conservation to within 10⁻¹⁰ cubic meters for the tested feeds. See the [flow tests](../src/water/runlet.test.ts) and the [real stone survey](../src/water/apronSurvey.test.ts).

## What made the line under the gate?

Open the gate, leave the moon partway up and let the two bodies of water settle. Watch a reflection pass between the posts.

Even at equal mean levels, a short straight ridge used to appear under the blade. A live depth measurement confirmed that the ridge had height. The sheltered pool damped the very wave the harbor was sending through the opening. In the amended [water surface](../src/water/glsl.ts), the displacement passes through the opening when the two sides meet. Each [solid return](../src/water/shoreline.ts) turns the incident wave. The reflected shape extends a short distance under the stone so the last visible triangle meets the face. When the pool stands higher, its [separate outflow](../src/water/jet.ts) can still fall into the sea.

The uneven noses of the steps beside the wheel came from the same desire to make the edge convincing. A pattern laid on the treads repeated too regularly. The [replacement stones](../src/street/treadBed.ts) have different cross sections. Light catches the small planes where the top of a block breaks into the face.

## Why was the water so bright?

A sliver of turquoise followed the submerged edge of the pool. We aimed the camera between two iron rings and looked at the color and depth of the same pixel. The color came from a patch of seabed over two meters down. The shading assumed a few centimeters of water over a stone.

A [ray through the water](../src/water/glsl.ts) can look past the far edge of the coping or the end of the ramp. We compare the depth of the visible surface with the height of the expected stone before giving it the color of shallow water. Without a readable depth image we estimate where the ray passes the stone. That fallback can still leave a pale edge at shallow angles.

Farther along the road, the wooden steps had a related problem. The keeper needs a continuous slope to climb. Water can run under the boards. Its [depth chart](../src/water/fields.ts) follows the paving and channel below the stairs, and retains the supporting posts.

## Where does the rope land?

Tie up the skiff at high water and send the tide out. The metal guide stops sliding down the post long before the road dries. At first, the loose bend of the rope stopped moving with it. On a second ebb after a quick reversal we found all fourteen points in the low bend at rest with more than half a meter of water still over the paving.

Now each part of the [rope](../src/boats/moorings.ts) feels the local wave. The soaked middle rides a little lower than the shoulders. A [four-point curve](../src/water/lineContact.ts) reduces the double image caused by refraction where it touches the water. Repeating the same ebb, the fourteen points reached their resting positions with about a centimeter of water left. [Turn the tide back](../src/boats/bight.test.ts) and the lowest part lifts first.

## What is behind the blue door?

With the dog back on shore, the keeper climbed the steps. That one change brought the player much closer to the old hall. A bright dresser stretched across the full width of the entrance, only sixteen millimeters behind the edge. Even with simulated depth, the room looked closed.

The [hall](../src/village/hall.ts) now passes through the house front. There is a worn saddle under the door, an inner opening, a peg rail, a cupboard, a jug and a lead hanging where a person could reach it on the way out. The floor runs back 3.26 meters. A rear window would look into the retaining wall, so the kitchen takes its [light](../src/village/hallLight.ts) from the side and a shaded fitting.

Try a slow orbit while the owner bends to greet Pip. A hinge hides the lead first. The cupboard and the jug move behind the opening at different speeds. The room uses the existing house draw. Close the door again by reversing the tide and the room disappears behind it.
