type Bank = [number, number, number, number, number, number, number[], number]

/** Connected banks with a few drowned fragments of the outer platform. */
export function outlyingBeds(banks: readonly Bank[]) {
  const points: number[] = [], tones: number[] = [], faces: number[] = []
  let pivot = 0

  function span(a: number, b: number) {
    const x = points[3*a] - points[3*b]
    const y = points[3*a+1] - points[3*b+1]
    const z = points[3*a+2] - points[3*b+2]
    return x*x + y*y + z*z
  }

  function join(previous: number, first: number) {
    for (let k=1; k<tones.length-first; ++k) {
      const a = previous+k-1, b = first+k-1
      if (span(a,b+1)<span(a+1,b)) faces.push(a,a+1,b+1, a,b+1,b)
      else faces.push(a,a+1,b, b,a+1,b+1)
    }
  }

  for (const [index, [x,z,angle,length,width,height,profile,ribs]] of banks.entries()) {
    if (index === 8) pivot = faces.length
    let seed = Math.imul(index+1, 846223)
    const roll = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
    const signed = () => 2*roll()-1
    const ux = Math.cos(angle), uz = Math.sin(angle)
    const n = profile.length-1
    const slot = profile.findIndex(v => v<0)
    const narrow = length < 10
    const shear = ((narrow ? .077 : .23) + .21*roll()) * (roll()<.5 ? -1 : 1)
    const rake = .072 + .13*roll()
    const exposure = .042*signed() + (narrow ? .045 : 0)

    // Faults run obliquely across the bank. Each block loses a different
    // thickness to the swell. A long tongue can survive below a lost cap.
    let next = 0, lip = 0, cut = 0, shelf = 0, tongue = 0
    function knot(i: number) {
      if (i >= next) {
        next = i + n/ribs * (.49 + .68*roll())
        lip = .18*signed()
        cut = .44 + .19*signed()
        shelf = roll()
        tongue = roll()
      }
      return {
        u: i + (i && i<n ? .16*signed() : 0), f: profile[i],
        lip: lip+.085*signed(), cut: cut+.119*signed(),
        shelf: shelf*.62+.38*roll(), tongue: tongue*.67+.33*roll(),
      }
    }

    let last = knot(0), current = last, previous = 0
    for (let j=0; j<=2*n; ++j) {
      if (j%2) {
        last = current
        current = knot((j+1)/2)
      }
      // The knot fixes the skyline. A break inside the interval leaves
      // an inclined upper bed ending in a short fall across the joint.
      const t = j%2 ? .5 + .12*signed() : 1
      const broken = j%2 ? (roll()<.5 ? .19 : .81) + .14*signed() : 1
      const stagger = j%2 ? .5+.45*signed() : 1
      // Hold the channel open at ebb. The drowned pair sit just over a
      // metre apart, with sloping walls back to the two exposed shoulders.
      const gap = slot<0 ? Infinity : Math.abs(j-2*slot)
      const u = (gap<=2 ? j : 2*(last.u + (current.u-last.u)*t))/n-1
      const crest = last.f + (current.f-last.f)*broken
      const f = gap===1 ? .012 : gap===2 ? Math.max(.115,crest) : crest
      const face = last.lip + (current.lip-last.lip)*broken
      const loss = last.cut + (current.cut-last.cut)*stagger
      const step = last.shelf + (current.shelf-last.shelf)*stagger
      const tongue = last.tongue + (current.tongue-last.tongue)*stagger
      const end = j===0 || j===2*n

      // The tips thin into the water. Negative profile knots drown the
      // whole cross-section, including the independent lower spur.
      const taper = Math.min(1, n*(1-Math.abs(u))*.25, Math.max(0,4.8*f))
      const radius = width*(.44 + .21*taper + .33*Math.max(f,0))
      const chip = j%2 ? Math.pow(roll(),4) : 0
      const spur = slot>=0 && j>2*slot+2
      const y = height*Math.max(0,f) - (1.34-.87*taper)*(1-f)
        + taper*(signed()*Math.min(.19,.048*height)-chip*(narrow || spur ? .19 : .083)*height)
      const lift = Math.max(0,y+1.35)
      const pitch = rake*lift*(1+.51*signed())
      const foot = y - loss*lift
      const toe = -1.33 + taper*((1.12+.32*height)*tongue*(.71+.29*f) + .14*signed())
      const cleft = Math.min(foot, toe) - (.1+.64*roll())

      // Alternate a resistant ledge and a shattered ramp. The falling
      // face joins the foot at a different strike from the cap above it.
      const scarp = .195 + .092*signed()
      const bench = scarp + .078 + .318*step
      const gutter = bench + .305 + .112*signed()
      const ledge = foot + lift*(.235*step - .154 + .058*signed())
      const tint = exposure + .024*signed()
      const first = tones.length

      // Each section is straight in plan and its changes of bearing
      // are limited by the spacing between the narrowest pair of knots.
      const skew = shear + .091*length/(n*width)*signed()
      function vertex(offset: number, level: number, light: number) {
        const b = (face+offset)*radius, a = u*length + b*skew
        // The seaward head is more exposed. Where it has shed its
        // ledges, broad aprons of broken stone reach the cleft below.
        if (index===4 && offset>0 && offset<gutter) {
          level += (y+(cleft-y)*offset/gutter-level)*(.33+.42*step)
        }
        points.push(x + ux*a - uz*b, end ? -2.25 : level, z + uz*a + ux*b)
        const tone = Math.max(.42, Math.min(.96, light+tint+.057*signed()))
        tones.push(Math.round(tone*32767.5))
      }
      // Narrow facets support the two lips without splitting the shared
      // normals or opening seams in the wave-washed face.
      vertex(-1.09, -2.25, .45)
      vertex(-.69+.104*signed(), y-(.46+.12*signed())*lift, .63)
      vertex(-.31+.146*signed(), y-pitch*(spur ? .38 : 1), .77)
      vertex(0, y, .83)
      vertex(.037+.016*signed(), y-(.034+.122*roll())*lift, .72)
      vertex(scarp-.034, foot+(.044+.11*roll())*lift, .59)
      vertex(scarp, foot, .57)
      vertex(bench, ledge, .61+.18*step)
      vertex(bench+.064+.022*signed(), ledge-(.05+.11*roll())*lift, .61)
      vertex(gutter-.071, ledge*.26+cleft*.74, .52)
      vertex(gutter, cleft, .47)
      vertex(gutter+.13+.046*signed(), toe-.16+.18*signed(), .61)
      vertex(gutter+.23+.23*tongue, toe, .68)
      vertex(gutter+.48+.29*tongue, -2.25, .45)

      if (j) join(previous, first)
      previous = first
    }

    // Low splinters on the wave-cut platform at the exposed ends.
    // Heights are metres at the broken edge, measured from tide datum.
    function splinter(along: number, across: number, size: number, breadth: number,
      lean: number, heights: number[]) {
      let prev = 0
      for (let i=0; i<=heights.length+1; ++i) {
        const first = tones.length
        const edge = !i || i>heights.length
        const axis = along + size*((i+(edge ? 0 : .16*signed()))/(heights.length+1)-.5)
        const shift = .11*signed(), top = edge ? -2.25 : heights[i-1]
        const slope = .13+.09*signed()
        function point(q: number, h: number, tone: number) {
          const w = breadth*(q+shift), a = axis + lean*w, b = across+w
          points.push(x+ux*a-uz*b, edge ? -2.25 : h, z+uz*a+ux*b)
          tones.push(Math.round(tone*32767.5))
        }
        point(-.61,-2.25,.44)
        point(-.29,top-slope,.65)
        point(.06,top,.73)
        point(.18,top-.33,.52)
        point(.48,-2.25,.44)
        if (i) join(prev, first)
        prev = first
      }
    }
    if (index===2) {
      splinter(-6.04, 1.38, 2.48, .91, -.34, [-.47,-.22,-.36])
    } else if (index===4) {
      splinter(-45.3, 8.1, 10.1, 3.7, .36, [-.78,-.39,.13,-.08,-.68])
      splinter(-30.8, 16, 12.7, 4.3, -.19, [-.91,-.17,.44,.39,-.19,-.35])
      splinter(33.4, 14, 8.2, 3.9, .41, [.25,.02,-.53])
    } else if (index===5) {
      splinter(-11.1, 7.3, 3.1, 1.3, -.44, [-.68,-.34,-.48])
      splinter(-8.5, 9.1, 3.5, 1.7, -.51, [-.52,-.21,.05,-.66])
      splinter(12.2, 3.4, 4.3, 1.8, .32, [-.19,-.06,-.49,-.75])
    } else if (index===13) {
      splinter(-9.66, 3.1, 4.6, 1.94, .56, [-.72,-.24,-.30,-.60])
      splinter(6.96, 5.7, 3.8, 1.64, -.27, [-.56,.04,-.26])
    } else if (index===15) {
      splinter(19.64, 6.2, 7.1, 2.9, -.49, [-.49,.08,-.15,-.62])
    }
  }
  return { points, tones, faces, pivot }
}
