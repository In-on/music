"""work/hall.blend に客席の複製・鍵盤・光源を足して、描画できる状態にする。"""
import json
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import layout as L
import materials

HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.path.join(HERE, 'work')
ASSETS = os.path.join(HERE, '..', 'public', 'assets')
WARM = {'house': (1, .77, .54), 'ring': (1, .77, .54), 'under': (1, .73, .48), 'stage': (1, .84, .66), 'lobby': (1, .77, .54), 'back': (1, .76, .52), 'vanity': (1, .82, .62)}


def load(metal, samples):
    bpy.ops.wm.open_mainfile(filepath=os.path.join(WORK, 'hall.blend'))
    mats = materials.make(metal)
    g = mats['glass'].node_tree
    p = next(n for n in g.nodes if n.type == 'BSDF_PRINCIPLED')
    p.inputs['Alpha'].default_value = .06
    sc = bpy.context.scene
    col = sc.collection

    def copies(src, places):
        o = bpy.data.objects[src]
        o.hide_render = True
        out = []
        for i, (x, y, z) in enumerate(places):
            c = bpy.data.objects.new(f'{src}.{i:03}', o.data)
            c.location = (x, y, z)
            col.objects.link(c)
            out.append(c)
        return out

    seats = copies('seat', [(x, y, 0) for x, y in L.seats()])
    ends = copies('seat_end', [(x, y, 0) for x, y in L.seat_ends()])
    keys = json.load(open(os.path.join(ASSETS, 'layout.json'), encoding='utf-8'))['keys']
    for b, n in ((0, 'key_white'), (1, 'key_black')):
        copies(n, [(k[2], -k[4], k[3]) for k in keys if k[1] == b])
    for i, d in enumerate(json.load(open(os.path.join(WORK, 'lights.json')))):
        l = bpy.data.lights.new(f'L{i}', 'SPOT')
        l.energy = d['power']
        l.color = WARM[d['kind']]
        l.spot_size = d['angle'] * 3.14159 / 180
        l.spot_blend = d['blend']
        l.shadow_soft_size = d['r']
        o = bpy.data.objects.new(l.name, l)
        o.location = d['pos']
        o.rotation_euler = (Vector(d['aim']) - Vector(d['pos'])).to_track_quat('-Z', 'Y').to_euler()
        col.objects.link(o)

    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    for n in w.node_tree.nodes:
        if n.type == 'BACKGROUND':
            n.inputs[1].default_value = 0
    sc.render.engine = 'CYCLES'
    pr = bpy.context.preferences.addons['cycles'].preferences
    pr.compute_device_type = 'OPTIX'
    pr.get_devices()
    for d in pr.devices:
        d.use = d.type == 'OPTIX'
    c = sc.cycles
    c.device = 'GPU'
    c.samples = samples
    c.use_denoising = True
    c.denoiser = 'OPENIMAGEDENOISE'
    c.max_bounces = 8
    c.diffuse_bounces = 6
    c.sample_clamp_indirect = 4
    c.caustics_reflective = c.caustics_refractive = False
    c.blur_glossy = 1
    return sc, seats, ends
