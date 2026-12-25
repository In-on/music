"""モデル確認用の試し描き。 blender -b -P blender/preview.py -- 視点名..."""
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scene import WORK, load

VIEWS = {
    'front': ((0, -7.4, 1.65), (0, 6, 2.0), 20),
    'corner': ((-4.6, -4.6, 1.65), (2.2, 6, 1.7), 20),
    'stage': ((-3.3, 5.7, 2.15), (2.2, 6.3, 1.1), 22),
    'piano': ((-2.2, 5.6, 1.9), (.2, 7.1, 1.1), 28),
    'seats': ((-2.3, 1.4, 1.25), (-.9, -1.2, .5), 28),
    'back': ((0, 6.0, 2.1), (0, -6, 1.6), 20),
    'backstage': ((-7.7, 10.6, 2.15), (-4.2, 8.2, 1.75), 18),
    'back2': ((-4.6, 8.0, 2.15), (-8.5, 10.6, 1.5), 18),
    'wing': ((-1.6, 6.2, 2.15), (-4.4, 8.0, 1.6), 20),
    'lobby': ((1.2, -12.9, 1.65), (-.5, -8, 1.4), 20),
}
sc, _, _ = load(True, 48)
sc.view_settings.view_transform = 'AgX'
sc.view_settings.exposure = float(os.environ.get('EV', 0))
sc.render.resolution_x, sc.render.resolution_y = 960, 540
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
sc.collection.objects.link(cam)
sc.camera = cam
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
for n in args or VIEWS:
    p, t, f = VIEWS[n]
    cam.location = p
    cam.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = f
    sc.render.filepath = os.path.join(WORK, 'pv_' + n + '.png')
    bpy.ops.render.render(write_still=True)
print('PREVIEW OK')
