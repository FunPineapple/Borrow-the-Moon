"""Borrow the Moon • path-traced interior layers for the harbour windows.

This is an optional art recipe. Run in a new background Blender process.
All geometry and finishes are generated locally from the accompanying code.
"""
import argparse
import importlib
from math import atan, pi
from pathlib import Path
import sys
import time

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))

# 1 m here spans the normalized half-width of an interior. The shader fits
# that local basis to each building independently of the masonry dimensions.
DEPTH = 1.50
PERSPECTIVE = .74
PAIRS = ('weigh', 'cord', 'thread', 'supper', 'reader', 'loft', 'botany', 'wash', 'attic',
         'cradle', 'viol')
MINIATURES = ('spin', 'boots', 'paint', 'bread', 'settle', 'tea')
ROOMS = PAIRS + MINIATURES
STYLES = {'wash': 'supper', 'attic': 'loft', 'cradle': 'loft', 'viol': 'reader',
          'spin': 'thread', 'boots': 'loft', 'paint': 'reader', 'bread': 'supper',
          'settle': 'weigh', 'tea': 'weigh'}
COLD = ('wash', 'attic', 'cradle', 'viol', 'spin', 'boots', 'paint')
# Position, target, flux and colour vary with the practical already hanging
# in front of each aperture. The shade tames the spill above the fixture.
PRACTICALS = {
    'weigh':  (( .33, .03, .26), (-.02, 1.30, -.30), 63, (1, .51, .237)),
    'thread': ((-.11, .01, .16), ( .32, 1.10, -.34), 48, (1, .45, .18)),
    'cord':   (( .20,-.08, .31), (-.07, 1.25, -.30), 69, (1, .53, .24)),
    'supper': (( .47, .03, .29), (-.04, 1.30, -.18), 57, (1, .43, .15)),
    'reader': (( .43, .02, .31), (-.09, 1.39, -.16), 58, (1, .56, .245)),
    'loft':   (( .36, .03, .33), ( .01, 1.20, -.05), 57, (1, .45, .17)),
    'botany': ((-.21, .02, .41), (-.06, 1.25, -.17), 69, (1, .55, .28)),
}


def options():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, default=Path('room-output'))
    parser.add_argument('--rooms', choices=ROOMS, nargs='+', default=ROOMS)
    parser.add_argument('--size', type=int, default=896)
    parser.add_argument('--samples', type=int, default=32)
    parser.add_argument('--check', action='store_true', help='Build each room without rendering it.')
    params = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    if not 96 <= params.size <= 1536 or not 1 <= params.samples <= 128:
        parser.error('Choose 96–1536 pixels and 1–128 samples per pixel.')
    if len(params.rooms) != len(set(params.rooms)):
        parser.error('Repeated room name.')
    return params


def object_from_data(data, center):
    obj = bpy.data.objects.new(data.name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = center
    return obj


def softbox(name, loc, watts, tint, radius, target=None, spread=None):
    data = bpy.data.lights.new(name, type='SPOT' if spread else 'AREA' if target else 'POINT')
    data.energy = watts
    data.color = tint
    lamp = object_from_data(data, loc)
    if spread:
        data.spot_size = spread
        data.spot_blend = .89
        data.shadow_soft_size = radius
    elif target:
        data.shape = 'DISK'
        data.size = 2 * radius
    else:
        data.shadow_soft_size = radius
    if target:
        lamp.rotation_euler = (Vector(target) - lamp.location).to_track_quat('-Z', 'Y').to_euler()


def prepare(look, size, samples):
    scene = bpy.context.scene
    # A single Blender invocation can construct the whole set. Release
    # all previous model data without reloading preferences or extensions.
    geometry = (bpy.data.objects, bpy.data.meshes, bpy.data.curves, bpy.data.materials,
                bpy.data.lights, bpy.data.cameras, bpy.data.worlds)
    bpy.data.batch_remove(ids=tuple(item for blocks in geometry for item in blocks))
    scene.world = bpy.data.worlds.new('Harbour dusk')
    scene.world.color = (.025, .038, .072)
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = 'OPENIMAGEDENOISE'
    if hasattr(scene.cycles, 'denoising_use_gpu'):
        scene.cycles.denoising_use_gpu = False
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = .025
    scene.cycles.adaptive_min_samples = min(8, samples)
    scene.cycles.seed = 279
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 2
    scene.cycles.caustics_reflective = False
    scene.cycles.caustics_refractive = False
    scene.cycles.sample_clamp_indirect = 3.0
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 4
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_depth = '8'
    scene.render.image_settings.compression = 30
    scene.render.use_file_extension = True
    scene.render.use_stamp = False
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = 0
    scene.view_settings.gamma = 1
    # Project (x,y,z) to .5 + .5*(x,-z)/(1+.74*y/1.5) in top-down PNG.
    camera = bpy.data.cameras.new('Window')
    scene.camera = object_from_data(camera, (0, -DEPTH / PERSPECTIVE, 0))
    camera.sensor_fit = 'HORIZONTAL'
    camera.angle = 2 * atan(PERSPECTIVE / DEPTH)
    camera.clip_start, camera.clip_end = .05, 20.
    scene.camera.rotation_euler = (pi / 2, 0, 0)
    # The lit windows already have a physical lamp near the glazing. Its
    # contribution here lights the contents without adding a second flame.
    if look in COLD:
        side = -1 if look in ('wash', 'viol', 'spin', 'boots') else 1
        softbox('Indirect sky', (.65*side, -.50, .71), 49, (.33, .59, 1), .50, (-.19*side, .95, -.23))
        softbox('Reflected quay', (-.88*side, -.55, -.23), 5, (.88, .56, .40), .58, (0, 1.2, -.22))
    else:
        p, aim, energy, hue = PRACTICALS.get(look, PRACTICALS['weigh'])
        sign = -1 if p[0] > 0 else 1
        softbox('Lamp shade', p, energy, hue, .125, aim, 2.07)
        softbox('Window light', (.63*sign, -.67, .65), 14, (.36, .56, 1), .53, (0, .97, -.13))
        softbox('Side return', (.70*sign, .72, .41), 6.8, (1, .53, .225), .26)
        softbox('Skylight', (.80*sign, -.08, .71), 7.1, (.31, .52, 1), .48)
    return scene


def objects(scene, paired):
    """Separate masks while retaining reflected light and mutual shadows."""
    rear, mid = [], []
    for obj in scene.objects:
        if obj.type in ('MESH', 'CURVE'):
            (mid if obj.get('middle', False) else rear).append(obj)
    if not rear or bool(mid) != paired or len(rear) + len(mid) > 2400:
        raise RuntimeError(f'Unexpected room counts. Rear {len(rear)}, middle {len(mid)}.')
    return rear, mid


def expose(scene, layers, directory, room):
    for layer, group in zip(('base', 'mid'), layers):
        if not group:
            continue
        is_mid = layer == 'mid'
        for visible in layers:
            for obj in visible:
                obj.visible_camera = visible is group
        scene.render.film_transparent = is_mid
        scene.render.image_settings.color_mode = 'RGBA' if is_mid else 'RGB'
        filename = directory / f'{room}-{layer}.png'
        scene.render.filepath = str(filename)
        result = bpy.ops.render.render(write_still=True)
        if 'FINISHED' not in result or not filename.is_file():
            raise RuntimeError(f'Unfinished exposure {room} {layer}')


def main():
    if not bpy.app.background or bpy.data.filepath:
        raise RuntimeError('Run the room bake in a new background process with --factory-startup.')
    opts = options()
    directory = opts.out.resolve()
    if not opts.check:
        directory.mkdir(parents=True, exist_ok=True)
    import shell
    for look in opts.rooms:
        started = time.monotonic()
        scene = prepare(look, opts.size, opts.samples)
        shell.build(STYLES.get(look, look))
        importlib.import_module(look).build()
        bpy.context.view_layer.update()
        layers = objects(scene, look in PAIRS)
        print(f'{look} • base {len(layers[0])} middle {len(layers[1])} materials {len(bpy.data.materials)}', flush=True)
        if not opts.check:
            expose(scene, layers, directory, look)
        print(f'{look} • {time.monotonic()-started:.2f} seconds', flush=True)


if __name__ == '__main__':
    main()
