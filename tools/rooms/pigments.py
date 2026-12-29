"""Borrow the Moon · original procedural finishes for the harbour interiors.

Restrained wood grain, worn ceramic, dark reflective bottles, mottled
plaster and woven cloth share a small palette across the village. All grain,
stains, threads and glazes are built here from Blender math and noise nodes.
No external images, scans, libraries or baked textures.
"""

import bpy


# sRGB, dry roughness, metallic, noise frequency per metre, colour contrast,
# relief in mm. The noise scale for boards is set separately across the grain.
_FINISH = {
    "oak":      ("#975734", .44, 0,   1, .42, 1.30),
    "darkwood": ("#4e2e21", .38, 0,   1, .37,  .95),
    "endwood":  ("#784228", .46, 0,   1, .42, 1.30),
    "ash":      ("#bc8656", .48, 0,   1, .30, 1.15),
    "paint":    ("#365d57", .42, 0,   1, .20,  .68),
    "plaster":  ("#d9be94", .86, 0, 5.4, .22, 4.30),
    "stone":    ("#908377", .78, 0,  12, .32, 3.70),
    "chalk":    ("#e8d7ab", .87, 0,  45, .16,  .56),
    "tile":     ("#afc5bc", .33, 0,  15, .20,  .78),
    "brass":    ("#c88b3c", .34, .92, 23, .35,  .31),
    "copper":   ("#a65432", .32, .94, 26, .32,  .32),
    "pewter":   ("#98a09f", .43, .86, 19, .26,  .49),
    "iron":     ("#312e2d", .55, .73, 32, .44,  .85),
    "steel":    ("#93979c", .30, .96, 37, .18,  .21),
    "linen":    ("#d8c7a5", .80, 0,  14, .19,  .24),
    "velvet":   ("#8d382e", .72, 0,  10, .24,  .31),
    "rope":     ("#b0905e", .83, 0, 127, .34,  .38),
    "leather":  ("#673326", .49, 0,  72, .30,  .56),
    "paper":    ("#e6cc92", .78, 0,  12, .17,  .48),
    "pottery":  ("#d8bf92", .53, 0,  26, .23,  .86),
    "glaze":    ("#53726e", .26, 0,  20, .26,  .48),
    "glass":    ("#39574b", .16, 0,   0,   0,    0),
    "wax":      ("#ffe0a0", .40, 0,  24, .11,  .36),
    "leaf":     ("#496543", .47, 0,  43, .32,  .42),
    "flat":     ("#887867", .70, 0,   0,   0,    0),
}
_TIMBER = {"oak", "darkwood", "endwood", "ash", "paint"}
_CERAMIC = {"tile", "pottery", "glaze"}


def _rgba(code):
    def linear(c):
        return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4

    if len(code) != 7 or not code.startswith("#"):
        raise ValueError(f"Expected #rrggbb pigment, got {code!r}")
    return tuple(linear(int(code[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1.,)


def _tone(rgba, gain, warmth=0.):
    return tuple(min(1., c * gain * multiplier) for c, multiplier in
                 zip(rgba, (1. + warmth, 1., 1. - warmth))) + (1.,)


def _stops(kind, rgba, contrast):
    """The darkest tails expose clay or oxidised metal only in small flecks."""
    def tint(value, warmth=0.):
        return _tone(rgba, 1. + value * contrast, warmth)

    if kind in _TIMBER:
        # Thin, dark latewood seams surrounded by broader honey-coloured bands.
        return [(.21, tint(-.93)), (.365, tint(-.38)), (.393, tint(-1.14, .05)),
                (.46, tint(-.14)), (.58, tint(.33)), (.69, tint(.83, -.04))]
    if kind in _CERAMIC:
        return [(.25, _rgba("#926044")), (.295, _rgba("#b28660")),
                (.318, tint(-1.1)), (.46, tint(-.18)), (.68, tint(.93))]
    if kind in ("brass", "copper"):
        return [(.245, _rgba("#38554e")), (.31, tint(-1.3)), (.47, tint(-.09)),
                (.69, tint(.85, -.07))]
    return [(.265, tint(-1.1)), (.49, rgba), (.725, tint(.9))]


def material(spec):
    """Accept a finish, #rrggbb, finish:#rrggbb or an existing Blender material."""
    if isinstance(spec, bpy.types.Material):
        return spec
    key = spec.strip().lower()
    kind, sep, code = key.partition(":")
    if key.startswith("#"):
        kind, code = "flat", key
    elif not sep:
        code = _FINISH[kind][0]
    _, rough, metallic, scale, contrast, relief = _FINISH[kind]
    # The Blender datablock registry is the cache. It also handles room resets
    # that remove materials while retaining this imported module.
    name = f"Harbour {kind} {code}"
    cached = bpy.data.materials.get(name)
    if cached is not None:
        return cached

    rgba = _rgba(code)
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = rgba
    if mat.node_tree is None:
        mat.use_nodes = True
    tree = mat.node_tree
    link = tree.links.new
    surface = next(n for n in tree.nodes if n.bl_idname == 'ShaderNodeBsdfPrincipled')
    bsdf = surface.inputs
    bsdf["Base Color"].default_value = rgba
    bsdf["Roughness"].default_value = rough
    bsdf["Metallic"].default_value = metallic

    def node(shader, x, y):
        n = tree.nodes.new("ShaderNode" + shader)
        n.location = (surface.location.x + x, surface.location.y + y)
        return n

    def palette(source, stops):
        ramp = node("ValToRGB", -315, 200)
        link(source, ramp.inputs["Fac"])
        points = ramp.color_ramp.elements
        points[0].position, points[0].color = stops[0]
        points[1].position, points[1].color = stops[-1]
        for pos, color in stops[1:-1]:
            points.new(pos).color = color
        link(ramp.outputs["Color"], bsdf["Base Color"])

    if kind == "glass":
        # Absorbing bottle body. The grazing path darkens before the sharp
        # dielectric reflection takes over. No transmission or transparent rays.
        bsdf["IOR"].default_value = 1.52
        bsdf["Coat Weight"].default_value = .43
        bsdf["Coat Roughness"].default_value = .085
        facing = node("LayerWeight", -545, 150)
        palette(facing.outputs["Facing"], [(0., _tone(rgba, .86)),
                (.58, _tone(rgba, .49)), (1., _tone(rgba, .19))])
        return mat
    if not scale:
        return mat

    if kind in ("linen", "velvet", "rope"):
        bsdf["Sheen Weight"].default_value = .38 if kind == "velvet" else .15
        bsdf["Sheen Tint"].default_value = tuple(.24 + .76 * c for c in rgba)
    if kind in ("tile", "glaze"):
        bsdf["Coat Weight"].default_value = .21
        bsdf["Coat Roughness"].default_value = .17

    # Use metre-scale local axes even for narrow boards. Translate each piece
    # in texture space so identical parts do not repeat the same grain.
    coord = node("TexCoord", -1420, 160)
    info = node("ObjectInfo", -1420, -120)
    offset = node("VectorMath", -1190, 115)
    offset.operation = 'ADD'
    link(coord.outputs["Object"], offset.inputs[0])
    link(info.outputs["Random"], offset.inputs[1])
    vector = offset.outputs[0]
    if kind in _TIMBER:
        stretch = node("VectorMath", -950, 115)
        stretch.operation = 'MULTIPLY'
        stretch.inputs[1].default_value = (43, 39, 3) if kind == "endwood" else (3, 39, 43)
        link(vector, stretch.inputs[0])
        vector = stretch.outputs[0]
    grain = node("TexNoise", -695, 135)
    grain.inputs["Scale"].default_value = scale
    grain.inputs["Detail"].default_value = 4.2 if kind in ("stone", "plaster") else 2.6
    grain.inputs["Roughness"].default_value = .61
    link(vector, grain.inputs["Vector"])
    field = grain.outputs["Fac"]
    palette(field, _stops(kind, rgba, contrast))

    if metallic or kind in _CERAMIC or kind in _TIMBER or kind == "leather":
        # Dull deposits and polished ridges follow the same structure as colour.
        polish = node("Math", -305, -105)
        polish.operation = 'MULTIPLY_ADD'
        polish.use_clamp = True
        spread = .58 if metallic or kind in _CERAMIC else .31
        polish.inputs[1].default_value = -spread
        polish.inputs[2].default_value = rough + .5 * spread
        link(field, polish.inputs[0])
        link(polish.outputs[0], bsdf["Roughness"])

    if kind == "linen":
        # Crossed thread ridges on all three principal planes. Keep this out
        # of albedo so distant folds retain their shape without a moiré pattern.
        threads = node("VectorMath", -960, -330)
        threads.operation = 'MULTIPLY'
        threads.inputs[1].default_value = (920, 865, 1010)
        link(vector, threads.inputs[0])
        weave = node("VectorMath", -740, -330)
        weave.operation = 'SINE'
        link(threads.outputs[0], weave.inputs[0])
        height = node("VectorMath", -520, -330)
        height.operation = 'DOT_PRODUCT'
        link(weave.outputs[0], height.inputs[0])
        link(weave.outputs[0], height.inputs[1])
        field = height.outputs["Value"]
    bump = node("Bump", -300, -340)
    bump.inputs["Strength"].default_value = .25
    bump.inputs["Distance"].default_value = .001 * relief
    link(field, bump.inputs["Height"])
    link(bump.outputs["Normal"], bsdf["Normal"])
    return mat
