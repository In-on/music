"""Cyclesで焼き込むときの材質。色と粗さは src/materials.js と揃える。"""
import os

import bpy

from textures import OUT, TILE

# 名前: (色テクスチャ, 色(リニア), 粗さ, 金属, 発光色, 発光の強さ)
SPEC = {
    'floor':     ('floor', (1, 1, 1), .38, 0),
    'stage':     ('stage', (1, 1, 1), .28, 0),
    'wood':      ('wood', (1, 1, 1), .42, 0),
    'wood_dark': ('wood', (.50, .43, .40), .35, 0),
    'slat':      ('slat', (1, 1, 1), .5, 0),
    'plaster':   (None, (.72, .64, .56), .85, 0),
    'ceiling':   (None, (.78, .71, .64), .9, 0),
    'velvet':    ('fabric', (.50, .022, .026), .85, 0),
    'curtain':   ('fabric', (.46, .022, .028), .8, 0),
    'carpet':    ('carpet', (.20, .17, .16), .95, 0),
    'carpet_red': ('carpet', (.40, .022, .028), .95, 0),
    'piano':     (None, (.006, .006, .007), .07, 0),
    'black':     (None, (.018, .018, .02), .45, 0),
    'brass':     (None, (.78, .53, .25), .28, 1),
    'steel':     (None, (.42, .42, .43), .35, 1),
    'gold':      (None, (.80, .52, .20), .38, 1),
    'ivory':     (None, (.80, .78, .72), .2, 0),
    'felt':      (None, (.30, .01, .015), .95, 0),
    'leather':   (None, (.014, .012, .012), .42, 0),
    'pot':       (None, (.035, .032, .032), .5, 0),
    'pot_white': (None, (.74, .71, .66), .35, 0),
    'soil':      (None, (.035, .022, .014), 1, 0),
    'leaf':      ('leaf', (1, 1, 1), .45, 0),
    'wall_dark': (None, (.105, .075, .066), .8, 0),
    'mirror':    (None, (.86, .87, .87), .03, 1),
    'rope':      ('fabric', (.5, .4, .27), .95, 0),
    'cloth_navy': ('fabric', (.03, .05, .13), .85, 0),
    'cloth_cream': ('fabric', (.66, .58, .46), .85, 0),
    'shade':     (None, (.8, .7, .6), .8, 0, (1, .69, .41), 24),
    'cove':      (None, (.8, .7, .6), .8, 0, (1, .67, .39), 16),
    'lamp':      (None, (.8, .8, .8), .5, 0, (1, .72, .45), 25),
    'glass':     (None, (.9, .9, .9), .05, 0),
    # 体育館と音楽室(school.py)
    'gym':       ('gym', (1, 1, 1), .26, 0),
    'birch':     ('birch', (1, 1, 1), .5, 0),
    'school':    ('school', (1, 1, 1), .8, 0),
    'paint_white': (None, (.80, .79, .75), .8, 0),
    'paint_grey': (None, (.36, .41, .42), .5, 0),
    'paint_cream': (None, (.74, .68, .56), .7, 0),
    'line_w':    (None, (.86, .86, .84), .35, 0),
    'line_r':    (None, (.55, .07, .05), .35, 0),
    'case_brown': (None, (.16, .065, .028), .42, 0),
    'line_b':    (None, (.05, .16, .42), .35, 0),
    'hoop':      (None, (.80, .18, .03), .45, 0),
    'mat_blue':  (None, (.05, .16, .36), .7, 0),
    'mat_green': (None, (.06, .24, .16), .7, 0),
    'cloth_ivory': ('fabric', (.74, .68, .58), .9, 0),
    'copper':    (None, (.50, .21, .10), .3, 1),
    'pane':      (None, (.8, .8, .8), .5, 0, (1, .97, .92), 3),
    'pane_dusk': (None, (.8, .8, .8), .5, 0, (1, .80, .55), 3),
    'wall_cream': (None, (.84, .75, .65), 0.85, 0),
    'metal_grey': (None, (.56, .52, .49), 0.5, 0),
    'door_tan': (None, (.50, .37, .29), 0.55, 0),
    'cab_white': (None, (.80, .75, .68), 0.5, 0),
    'alumi': (None, (.60, .60, .61), 0.35, 1),
    'chrome': (None, (.72, .72, .74), 0.16, 1),
    'drum_red': (None, (.46, .012, .020), 0.14, 0),
    'skin_w': (None, (.86, .84, .80), 0.45, 0),
    'seat_blue': (None, (.075, .105, .23), 0.5, 0),
    'frost': (None, (.50, .56, .60), 0.22, 0),
    'book_o': (None, (.66, .30, .08), 0.6, 0),
    'book_p': (None, (.34, .13, .30), 0.6, 0),
    'parquet': ('parquet', (.95, .81, .65), .28, 0),
    'tiles': ('tiles', (1, 1, 1), .9, 0),
    'board': ('board', (1, 1, 1), .7, 0),
    'view': ('vista', (1, 1, 1), 1, 0),
    'rail_out': (None, (.8, .8, .8), .5, 0),
    'sheer': ('fabric', (.86, .82, .76), .9, 0),
    'rug_grey': ('carpet', (.62, .62, .70), .95, 0),
    'tube': (None, (.8, .8, .8), .5, 0, (1, .96, .9), 12),
    # 海の結婚式場(wedding.py)
    'marblef': ('marblef', (1, 1, 1), .12, 0),
    'marble': ('marble', (1, 1, 1), .3, 0),
    'stone_w': (None, (.80, .77, .73), .7, 0),
    'beam': ('birch', (.80, .56, .34), .6, 0),
    'deck': ('birch', (.72, .55, .40), .6, 0),
    'gilt': (None, (.74, .47, .17), .4, 1),
    'glaze': (None, (.8, .8, .8), .1, 0),
    'flame': (None, (.8, .8, .8), .5, 0, (1, .7, .35), 5),
    'highbay':   (None, (.8, .8, .8), .5, 0, (1, .95, .86), 20),
}


def make(metal=False):
    """metal=False は焼き込み用(金属も拡散面として扱い、受ける光の量を記録できる)"""
    out = {}
    for name, sp in SPEC.items():
        m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
        m.use_nodes = True
        m.use_backface_culling = name not in ('leaf', 'curtain')
        nt = m.node_tree
        nt.nodes.clear()
        o = nt.nodes.new('ShaderNodeOutputMaterial')
        p = nt.nodes.new('ShaderNodeBsdfPrincipled')
        nt.links.new(p.outputs[0], o.inputs[0])
        tex, col, rough, met = sp[:4]
        p.inputs['Base Color'].default_value = (*col, 1)
        p.inputs['Roughness'].default_value = rough
        p.inputs['Metallic'].default_value = met if metal else 0
        if tex:
            t = nt.nodes.new('ShaderNodeTexImage')
            t.image = bpy.data.images.load(os.path.abspath(os.path.join(OUT, 'hi', tex + '_c.webp')), check_existing=True)
            uv = nt.nodes.new('ShaderNodeUVMap')
            uv.uv_map = 'UVMap'
            mp = nt.nodes.new('ShaderNodeMapping')
            s = TILE[tex]
            sx, sy = s if isinstance(s, tuple) else (s, s)
            mp.inputs['Scale'].default_value = (1 / sx, 1 / sy, 1)
            mx = nt.nodes.new('ShaderNodeVectorMath')
            mx.operation = 'MULTIPLY'
            mx.inputs[1].default_value = col
            nt.links.new(uv.outputs[0], mp.inputs[0])
            nt.links.new(mp.outputs[0], t.inputs[0])
            nt.links.new(t.outputs[0], mx.inputs[0])
            nt.links.new(mx.outputs[0], p.inputs['Base Color'])
        if len(sp) > 4:
            p.inputs['Emission Color'].default_value = (*sp[4], 1)
            p.inputs['Emission Strength'].default_value = sp[5]
        out[name] = m
    return out
