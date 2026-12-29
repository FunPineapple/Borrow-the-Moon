# The other cup

*Studio record from Checkpoint 30. The cost comparison below uses its original seventeen rooms. For [After the bell](AFTER-THE-BELL.md) we moved the pot beside the armchair and kept fourteen interiors in the game.*

At the end of the crossing, lift the moon again. Look for the pair of ground-floor windows on either side of a red door near the steps. A tea tray has space for a second cup. Look for it by the chair next door.

That detail is almost impossible to make out from the road. You can [build both rooms](../tools/rooms/README.md) and check the china for yourself. When you play, look for the difference between the bright table on the left and the dark shapes behind the glass on the right.

## A shop in three parts

On a replay after returning the moon, choose **Home** in Help. Once Pip turns back, press **K**. Give the watcher upstairs a moment to answer. Press the **Home** key to bring the water back. As Pip climbs the steps, drag the scenery to the right to see the shops. Zoom in and look for brass scales in the big window.

1. **At the glass**, the scale, the ledge and the shade have their own shapes. Turn the camera and the lit edge of the pan crosses the shelf.
2. **Behind the scale**, a counter holds the grocer’s last order. We render this furniture against transparency before the game starts. Its light and shadows come from the same little room as the rest of the picture.
3. **Against the wall**, a coffee mill sits on a shelf. Turning the camera moves it by a different amount. A ray from the eye through the glass stops at the first wall, ceiling or floor of a box. A second lookup places the counter at 45 percent of the depth. Where the counter is transparent, you see the room behind it.

The [first experiments](BEHIND-THE-GLASS.md) used three small windows. In this version 11 windows have two layers, and six smaller ones have a single room. No. 13 still has a modelled hall, a moving person, a lamp that can answer a second call and real furniture on three floors. The keeper and Pip can stand in the opening.

### What changed on the street

In the first view through the grocer’s display, a pale label on a tea tin read as a second bulb below the pendant. We took it off. A coil of rope in another workshop lined up with the necks of two bottles. Moving the bottles and darkening the rope let both outlines show. In the washroom we found two basins, one on the physical sill and one in the artwork. We kept the pewter one by the glass and put folded linen behind it.

While checking the sightlines, we found a problem with the glass itself. A sign error placed both edges of some right-hand panes at the centre. We [checked the coverage](../src/village/paneCoverage.test.ts) from both sides of the street before adding more detail.

### What this costs

The browser uses one sheet of pictures at a time. The [room recipes](../tools/rooms/README.md) produce 28 separate renders. Only the two packed WebP files are included in the game, one per quality setting. We used a 1024 × 512 sheet on High and 512 × 256 on Low. With smaller copies for distant views, these account for about 2.67 MiB and 0.67 MiB of RGBA8 texels. Actual memory use also depends on browser decoding, the driver and other resources.

We tested a larger sheet. In a turn past the scales it made little difference to the shelf, and it would have added another 8 MiB of texels on High. The detail that helped most was getting a clean view past the light.

The illusion has limits. Two objects painted into the same layer cannot move relative to one another. Their shadows stay fixed, even when the sky changes. A shallow angle can hide the rear wall entirely. The close-ups in the art recipe show much more of each room than a player can see from the quay.

## A repeatable comparison

After finishing the physical shop fronts in Checkpoint 29 we built a control. It included the final changes to the physical objects, the corrections to the sash and door sounds and the fix to the thin cable over the water. It had all the changes in Checkpoint 30 except the mapped interiors. Applying just the room patch to it reproduced all 27 game files byte for byte.

| Installed game | 29 | Control | 30 | Added by mapping |
| --- | ---: | ---: | ---: | ---: |
| Files on one first visit | 19 | 19 | 20 | 1 |
| High, bytes after gzip | 4,500,135 | 4,501,674 | 4,657,974 | 156,300 |
| Low, bytes after gzip | 2,888,821 | 2,890,374 | 2,947,421 | 57,047 |

The totals include the relevant quality tier and exclude HTTP headers and the other tier. We compressed each file separately at level 9. The High image alone is 153,560 bytes and the smaller one is 54,244 bytes. The added JavaScript takes 2,765 compressed bytes. A host can send a WebP as it is. It gains little from gzip.

### A few microseconds

We did two kinds of timing. To put just the drawing work under a microscope, we kept the scene in graphics memory and changed the shader that paints the windows. We checked the compiled input against the original and kept draw order identical. In an initial test the replacement material changed the order of the objects. We discarded that result.

We took 48 GPU samples per version in each of eight fixed views on High and eight views on Low. On a Windows desktop with an RTX 5070 Ti, the median of the eight changes on High was +0.0065 ms for a full frame. The range was +0.0017 to +0.0190 ms. The alternating reflection passes on Low measured −0.0012 ms and +0.0057 ms. In 23 of 24 groups the 10th to 90th percentile range of paired differences included zero. These numbers describe a small tendency. A slower GPU, a different browser and a real phone may behave quite differently.

### Three fresh visits

We then opened each build in Chrome 159.0.8154.113 on the same Windows desktop. Each build ran first, second and third once. We measured from navigation to the first visible movement of the moon after a browser drag. A return visit could reuse the JavaScript and CSS, but fetched the window image again. We kept the operating system and graphics driver caches.

| First drag, milliseconds | 29 | Control | 30 | Rooms alone |
| --- | ---: | ---: | ---: | ---: |
| Desktop, cold | 3,995 | 4,122 | 4,018 | −104 |
| Desktop, return | 1,569 | 1,549 | 1,611 | +62 |
| Touch, cold | 3,853 | 3,916 | 3,883 | −33 |
| Touch, return | 1,993 | 1,991 | 2,030 | +45 |

Each build shows the median. The last column is the median of the three differences within the same round. Desktop used 1536 × 864 with 25 Mbps and 20 ms simulated latency. Touch used the same GPU at 390 × 844 CSS pixels and twice the pixel density. We limited traffic to 10 Mbps with 60 ms latency. The low setting rendered at 687 × 1488. Download and shader setup overlap. Three cold visits cannot establish a speedup. The return visits give a better idea of the cost of sending another image.

Across six views per tier, GPU time per frame changed by +0.0064 ms on High and −0.0064 ms on Low relative to the control. The results varied more than this, particularly at the opening. Calls, triangles, geometry and program counts matched. In seven separate instrumented views the median changes to CPU time were +0.033 ms and +0.021 ms. These measurements include the cost of timing the code.

In live play, desktop browser callbacks usually arrived within 8.4 ms at the 95th percentile. One of three visits to Checkpoint 30 reached 16.6 ms and the renderer reduced its sampling after five seconds. We could not identify a cause from that run. All nine touch visits on this desktop measured 4.3 ms at the same percentile. No visits lost simulation time. These are headless timings on a desktop GPU, with no physical phone or display refresh measurement.

### Letting go of the builder

The rooms use 21,222 extra bytes of vertex data on High or 6,950 on Low, plus a 1,360-byte table. The much larger surprise came from the function that releases the texture when leaving the scene. It held a reference to the object that made the entire village. Its temporary buffers stayed alive for the whole visit.

For Checkpoint 31 we let that function keep the room handle alone. We measured the original, the fix and the original again. After garbage collection, retained construction buffers went from 29,815,968 bytes to zero and back again on High. On Low they went from 13,035,468 bytes to zero and back. The [disposal test](../src/village/roomMapping.test.ts) now withdraws access to the builder before asking a finished village to clean up. All the Checkpoint 30 performance measurements above still refer to its original code.

### What a visitor could see

Two independent AI reviewers looked at eight pairs of complete frames without knowing which version was which. At first the reunion, the keeper’s coat and the light from the open door drew their attention. Both preferred the furnished version in all four desktop pairs. Across four portrait views, they preferred it four times. The older version won once for its clearer bottle outlines. Three judgements were ties, including both looks at an unchanged close-up.

We used those observations to check where the new detail helped. They tell us little about the preferences of human players. On a small screen, a single bottle can hide most of a workbench.

## Directions to the room artists

These excerpts were sent during production. Local paths, staffing instructions and other assignments are omitted.

> A distinctive sailmaker's studio, carved iron treadle machine, spools, strips of piping, chalk patterns or cutting fabric, hanging shears. Build for bold silhouette, muted blue/green and russet, variegated practical craftsmanship in progress.

> Hero object is gracefully handmade ship-shaped wooden rocking cradle, arcing carved wood posts, quilted linens, tiny toys or suspended carved whale mobile, visually distinct from #30 rocking horse elsewhere.

> Change this to a beautifully detailed lighthouse plan, e.g. vertical rendered cupola, tower, tidal tick line, side elevation on weathered blue-tinted paper or drafting cyanotype. Distinct shape, gentle color nuance.
