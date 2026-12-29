"""Metric primitives for Borrow the Moon's two-layer workshop interiors.

Original geometry built here from analytic profiles, polygons and splines.
No imported models, textures or scene assets.
"""

from contextlib import contextmanager
from functools import lru_cache
from math import cos, hypot, pi, sin, tau

import bpy
from mathutils import Vector


_middle_depth = 0


@contextmanager
def middle():
    """Mark objects made inside this scope, including nested helper calls."""
    global _middle_depth
    _middle_depth += 1
    try:
        yield
    finally:
        _middle_depth -= 1


def _link(data, mat, p, rot):
    from pigments import material

    data.materials.append(material(mat))
    obj = bpy.data.objects.new(data.name, data)
    obj.location = p
    obj.rotation_euler = rot
    if _middle_depth:
        obj["middle"] = True
    bpy.context.collection.objects.link(obj)
    return obj


def _surface(name, verts, faces, smooth):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    if smooth:
        data.shade_smooth()
    data.update()
    return data


def mesh(verts, faces, mat, smooth=False):
    """Absolute coordinates with outward winding supplied by the caller."""
    data = _surface("Surface", list(verts), list(faces), smooth)
    return _link(data, mat, (0, 0, 0), (0, 0, 0))


def _round_edges(obj, width, angle, weighted=False):
    if width > 0:
        mod = obj.modifiers.new("Edge wear", "BEVEL")
        mod.width = width
        mod.segments = 2
        mod.limit_method = "ANGLE"
        mod.angle_limit = angle
        mod.use_clamp_overlap = True
        mod.harden_normals = True
        if weighted:
            normals = obj.modifiers.new("Broad faces", "WEIGHTED_NORMAL")
            normals.keep_sharp = True
    return obj


def box(p, dims, mat, bevel=.003, rot=(0, 0, 0)):
    x, y, z = (abs(d) * .5 for d in dims)
    verts = [(i, j, k) for k in (-z, z)
             for i, j in ((-x, -y), (x, -y), (x, y), (-x, y))]
    faces = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4),
             (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    width = min(bevel, .96 * min(x, y, z))
    data = _surface("Block", verts, faces, width > 0)
    return _round_edges(_link(data, mat, p, rot), width, .5, weighted=True)


@lru_cache(maxsize=64)
def _circle(n):
    return tuple((cos(tau * i / n), sin(tau * i / n)) for i in range(n))


def _segments(n):
    return max(3, min(int(n), 64))


def _revolve(name, profile, n, xy=(1, 1), caps=False, creases=False):
    """CCW rings from bottom to top. Each axial point is a single vertex."""
    circle = _circle(n)
    verts, faces, starts = [], [], []
    for r, z in profile:
        starts.append(len(verts))
        if r == 0:
            verts.append((0, 0, z))
        else:
            verts.extend((r * x * xy[0], r * y * xy[1], z) for x, y in circle)

    sharp = set()
    for k in range(len(profile) - 1):
        a, b = starts[k], starts[k + 1]
        r, z = profile[k]
        s, h = profile[k + 1]
        if not r and not s:
            continue
        if creases and r and k:
            # Preserve turned lips and foot rings while smoothing convex curves.
            u, v = profile[k - 1]
            dr, dz, ds, dh = r - u, z - v, s - r, h - z
            if dr * ds + dz * dh < .65 * hypot(dr, dz) * hypot(ds, dh):
                sharp.update((a + i, a + (i + 1) % n) for i in range(n))
        for i in range(n):
            j = (i + 1) % n
            if not r:
                faces.append((a, b + j, b + i))
            elif not s:
                faces.append((a + i, a + j, b))
            else:
                faces.append((a + i, a + j, b + j, b + i))

    sides = len(faces)
    if caps:
        if profile[0][0]:
            faces.append(tuple(reversed(range(n))))
        if profile[-1][0]:
            faces.append(tuple(range(starts[-1], starts[-1] + n)))
    data = _surface(name, verts, faces, True)
    for i in range(sides, len(faces)):
        data.polygons[i].use_smooth = False
    if sharp:
        for edge in data.edges:
            i, j = edge.vertices
            if (i, j) in sharp or (j, i) in sharp:
                edge.use_edge_sharp = True
    return data


def ball(p, dims, mat, rot=(0, 0, 0), n=16):
    x, y, z = (abs(d) * .5 for d in dims)
    n = _segments(n)
    steps = max(4, 2 * ((n + 3) // 4))
    profile = [(0, -z)]
    profile.extend((sin(pi * i / steps), -z * cos(pi * i / steps))
                   for i in range(1, steps))
    profile.append((0, z))
    return _link(_revolve("Ellipsoid", profile, n, (x, y)), mat, p, rot)


def rod(a, b, r, mat, r2=None, n=12, bevel=.001):
    a, b = Vector(a), Vector(b)
    axis = b - a
    half = .5 * axis.length
    r, r2 = abs(r), abs(r if r2 is None else r2)
    if half < 1e-8:
        return ball(a, (2 * max(r, r2),) * 3, mat, n=n)
    n = _segments(n)
    rot = Vector((0, 0, 1)).rotation_difference(axis).to_euler()
    data = _revolve("Spindle", [(r, -half), (r2, half)], n, caps=True)
    obj = _link(data, mat, (a + b) * .5, rot)
    # Restrict rounding to the rims, leaving the long faces uninterrupted.
    return _round_edges(obj, min(bevel, .48 * min(r, r2, half)), tau / n + .01)


def lathe(p, profile, mat, n=24, rot=(0, 0, 0)):
    rings = []
    for r, z in profile:
        point = (max(0, r), z)
        if not rings or rings[-1] != point:
            rings.append(point)
    data = _revolve("Turning", rings, _segments(n), creases=True)
    return _link(data, mat, p, rot)


def wire(points, r, mat, closed=False, smooth=False):
    path = []
    for point in points:
        xyz = tuple(point)
        if not path or xyz != path[-1]:
            path.append(xyz)
    if closed and len(path) > 1 and path[-1] == path[0]:
        path.pop()
    if len(path) == 1:
        return ball(path[0], (2 * r,) * 3, mat, n=8)
    data = bpy.data.curves.new("Cord", "CURVE")
    data.dimensions = "3D"
    data.resolution_u = 5
    data.bevel_depth = r
    data.bevel_resolution = 1
    data.use_fill_caps = not closed
    spline = data.splines.new("BEZIER" if smooth else "POLY")
    spline.use_cyclic_u = closed
    spline.use_smooth = True
    if smooth:
        spline.bezier_points.add(len(path) - 1)
        for pt, xyz in zip(spline.bezier_points, path):
            pt.co = xyz
            pt.handle_left_type = pt.handle_right_type = "AUTO"
    else:
        spline.points.add(len(path) - 1)
        for pt, xyz in zip(spline.points, path):
            pt.co = (*xyz, 1)
    return _link(data, mat, (0, 0, 0), (0, 0, 0))
