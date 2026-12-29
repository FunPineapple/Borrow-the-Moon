# Working quay

There are two pieces of red cloth on the street. One is lashed to the sailmaker’s cart. The other hangs loose on the stair rail. From the water they look like two brushstrokes. Try looking again from the steps.

## Two ways to hold a cloth

Follow the keeper past the bell to the house. On a replay, **? → Play from a checkpoint → Home** takes you there. When Pip looks back at the keeper, press **K**. After the upstairs reply, press **Home**. As they climb the steps together, turn toward the handcart. The lantern stands on a padded end rail. Two lines of hemp pull the striped canvas into the load. The red scarf on the opposite rail has no such lines. Its two ends hang at different angles, and the light catches a few loose threads below the pale hem.

The proportions of the [cart](../src/village/cliffs/marketCart.ts) looked right until we sighted along the stair rail. The old shafts appeared to meet the iron post. We cut 587 mm off each one and carved a narrower grip. A [clearance check](../src/village/cliffs/marketGear.test.ts) measures the nearest approach to the rail and checks both tyres. The light also needs a solid perch, so the test casts a ray down from its support to the deck.

## Both sides of the steps

On the fishmonger’s side, a rope passes through the edge of the [awning](../src/village/cliffs/awningGear.ts) and winds around the upright. The corners dip between the ties. Below them, the backs of the herring break the line of the box. A few turn far enough to show their pale flanks. The grips in the [empty boxes](../src/village/cliffs/fishCrates.ts) have open centres. The same ray that passes through a handle will hit the timber on either side of it.

Across the steps, the [net mender](../src/village/cliffs/dryingGear.ts) has gathered the loose mesh onto a trestle. Cork floats follow the upper cord down into its belly. Past the table are the [oilskins](../src/village/cliffs/oilskins.ts), open boots, oars, a [windlass](../src/village/cliffs/windlass.ts) and the line over the [derrick](../src/village/cliffs/derrick.ts). Further up the steps, look for the iron pump, slatted bench and flower tubs.

## Where the wood meets stone

A wheel can be exactly level with the paving and still appear to float. We found sky reflected in the damp stone underneath the tyre. The [paving shader](../src/village/cliffs/quayLight.ts) now dims the reflected sky in a small oval there and softens the contact over the next few centimetres. The feet of the stalls have their own contact patches. Their positions are fixed. Moving a stall in the recipe means moving its contacts and rebuilding both lighting maps.

We spent geometry on silhouettes and recovered space inside the objects. Neighbouring rope sections share vertices. A turned pot has one lip and a hollow bowl. Hidden end caps disappear inside joints. We kept the backs of objects a player could see in a reflection or on a turn.

| Village geometry | Before | Working quay |
| --- | ---: | ---: |
| High triangles | 475,416 | 484,180 |
| High attributes and indices, bytes | 22,753,329 | 22,311,622 |
| Low triangles | 198,660 | 198,757 |
| Low attributes and indices, bytes | 9,345,582 | 9,081,430 |
| Mesh draws, either setting | 15 | 15 |

The comparison counts the village batches in story mode. The draw count excludes the separate figure in the doorway. A game frame can draw an object several times for the main view, shadows and reflections. Buffer sizes exclude the cost of creating the meshes. The [room comparison](THE-OTHER-CUP.md) describes a separate fix to release the temporary arrays.

## From the artists’ assignments

These selections omit staffing, local paths and production instructions for other departments.

### Sailmaker’s cart

> Elevate every aspect of the close cart especially convincing ties with genuine rope tension, valued worn canvas creases/edges, practical shape, wheel joints, axle contact, handles and materials, in keeping with approved boats.

### Awning

> Replace copied rigid scallops with believable billowing weathered stitched waxed canvas draped under tension, repaired edges, natural variation, detailed credible eye and physical rope lashing, tactile timber joinery, end grain, iron and welcome shadows from below, side and front.

### Fish boxes

> Target exquisite realism to the fish including shape, believable weight/placement, glint, restrained color variation, fins, eye and real trays.

### Net mender’s trestle

> Thoroughly raise realism of the net mender's table. Capture actual lived-in movement of the worn gear. Pay special attention to the hanging seine's unrealistic drape, real contact and rope, convincing cork floats, tactile weathered joinery, hand tools, worn wood without sticker effects
