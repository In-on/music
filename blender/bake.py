"""Cyclesで光(直接光+照り返し+影)をライトマップに焼き込む。環境反射用の全天球画像も作る。

blender -b -P blender/bake.py -- [グループ名... | env]   省略時は全部
"""
import json
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import layout as L
from kit import select
from scene import ASSETS, WORK, load

OUT = os.path.join(ASSETS, 'light')
SIZE = dict(hall=4096, stage=2048, curtain=1024, rails=512, lights=1024, piano=1024, plants=1024, door=1024, lobby=2048, backstage=2048, seat=2048, keys=512)
OBJ = dict(door=['door_L', 'door_R'])
GRID = dict(seat=13, keys=10)       # 同じ形を並べる物は1個ごとに升目を割り当てる
TOP = 2.2
STRIPS = ('hall', 'lobby', 'stage', 'backstage')
SAMPLES = int(os.environ.get('SPP', 128))


def instanced(name, places):
    """複製を1つのメッシュにまとめ、UV1を升目へずらす。升目の順番は layout.json の並びと同じ"""
    g = GRID[name]
    obs = []
    for i, (src, loc) in enumerate(places):
        me = bpy.data.objects[src].data.copy()
        uv = me.uv_layers['Lightmap'].data
        a = np.empty(len(uv) * 2, np.float32)
        uv.foreach_get('uv', a)
        a = a.reshape(-1, 2)
        a[:, 0] = (i % g + .03 + a[:, 0] * .94) / g
        a[:, 1] = (i // g + .03 + a[:, 1] * .94) / g
        uv.foreach_set('uv', a.ravel())
        o = bpy.data.objects.new('bk', me)
        o.location = loc
        bpy.context.scene.collection.objects.link(o)
        obs.append(o)
    select(*obs)
    bpy.ops.object.join()
    o = bpy.context.object
    o.name = name + '_bake'
    return o


def denoise(a):
    """OpenImageDenoise をコンポジターごしに使う。a: (n, n, 3) の float"""
    n = a.shape[0]
    old = bpy.context.window.scene
    sc = bpy.data.scenes.new('denoise')
    bpy.context.window.scene = sc
    im = bpy.data.images.new('dn_in', n, n, alpha=False, float_buffer=True)
    px = np.ones((n, n, 4), np.float32)
    px[..., :3] = a
    im.pixels.foreach_set(px.ravel())
    im.update()
    ng = bpy.data.node_groups.new('dn', 'CompositorNodeTree')
    ng.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    i, d, o = (ng.nodes.new(t) for t in ('CompositorNodeImage', 'CompositorNodeDenoise', 'NodeGroupOutput'))
    i.image = im
    ng.links.new(i.outputs[0], d.inputs[0])
    ng.links.new(d.outputs[0], o.inputs[0])
    sc.compositing_node_group = ng
    cam = bpy.data.objects.new('dncam', bpy.data.cameras.new('dncam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 1
    sc.render.resolution_x = sc.render.resolution_y = n
    sc.render.image_settings.file_format = 'OPEN_EXR'
    sc.render.image_settings.color_depth = '32'
    sc.render.filepath = os.path.join(WORK, f'dn_{os.getpid()}.exr')
    bpy.ops.render.render(write_still=True, scene=sc.name)
    r = bpy.data.images.load(sc.render.filepath)
    out = np.empty(n * n * 4, np.float32)
    r.pixels.foreach_get(out)
    bpy.data.images.remove(r)
    bpy.data.images.remove(im)
    bpy.context.window.scene = old
    bpy.data.scenes.remove(sc)
    return np.maximum(out.reshape(n, n, 4)[..., :3], 0)


def island_ids(obs, n):
    """展開図の島ごとの番号を画像にする(光とは無関係に一瞬で焼ける)"""
    from bpy_extras.mesh_utils import mesh_linked_uv_islands
    sc = bpy.context.scene
    m = bpy.data.materials.new('ID')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    at, em, out, tx = (nt.nodes.new(t) for t in ('ShaderNodeAttribute', 'ShaderNodeEmission', 'ShaderNodeOutputMaterial', 'ShaderNodeTexImage'))
    at.attribute_name = 'island'
    nt.links.new(at.outputs['Fac'], em.inputs[0])
    nt.links.new(em.outputs[0], out.inputs[0])
    img = bpy.data.images.new('ids', n, n, alpha=False, float_buffer=True)
    img.colorspace_settings.name = 'Non-Color'
    tx.image = img
    nt.nodes.active = tx
    base, keep = 1, []
    for o in obs:
        me = o.data
        me.uv_layers.active = me.uv_layers['Lightmap']
        v = np.zeros(len(me.polygons), np.float32)
        for i, isl in enumerate(mesh_linked_uv_islands(me)):
            v[isl] = base + i
        base += int(v.max()) + 1
        me.attributes.new('island', 'FLOAT', 'FACE').data.foreach_set('value', v)
        keep.append(list(me.materials))
        for k in range(len(me.materials)):
            me.materials[k] = m
    select(*obs)
    spp, sc.cycles.samples = sc.cycles.samples, 1
    bpy.ops.object.bake(type='EMIT', margin=max(3, n // 256), margin_type='EXTEND')
    sc.cycles.samples = spp
    for o, ms in zip(obs, keep):
        for k, q in enumerate(ms):
            o.data.materials[k] = q
    a = np.empty(n * n * 4, np.float32)
    img.pixels.foreach_get(a)
    return np.rint(a.reshape(n, n, 4)[..., 0]).astype(np.int32)


def smooth_strips(rgb, ids, wide=44, r=12):
    """細長い部品(縁取りなど)のまだらを、長い方向にだけならす。隣の部品とは混ぜない"""
    def run(ax):
        """同じ島が ax 方向に続く長さ(wide で頭打ち)"""
        tot = np.ones(ids.shape, np.int16)
        for sg in (1, -1):
            ok = np.ones(ids.shape, bool)
            for d in range(1, wide + 1):
                ok &= np.roll(ids, sg * d, ax) == ids
                tot += ok
        return tot
    lx, ly = run(1), run(0)
    for ax, sel in ((1, (ly < wide) & (lx >= ly)), (0, (lx < wide) & (ly > lx))):
        sel &= ids > 0
        for _ in range(2):
            tot, wt = rgb.copy(), np.ones(ids.shape, np.float32)
            for d in [*range(-r, 0), *range(1, r + 1)]:
                w = (np.roll(ids, d, ax) == ids) * np.float32(np.exp(-(d / r) ** 2 * 1.5))
                tot += np.roll(rgb, d, ax) * w[..., None]
                wt += w
            rgb = np.where(sel[..., None], tot / wt[..., None], rgb)
    return rgb


def write(name, px, n, ids=None):
    """明るさの上限で割ってsRGBの8bitにする。上限値は lightmaps.json へ"""
    rgb = denoise(np.maximum(px.reshape(n, n, 4)[..., :3], 0))
    if ids is not None:
        rgb = smooth_strips(rgb, ids)
    lum = rgb.max(-1)
    top = min(float(np.percentile(lum[lum > 1e-5], 99.7)), TOP)     # 灯具のすぐそばは振り切れてよい
    v = np.clip(rgb / top, 0, 1)
    for sub, k in (('hi', 1), ('lo', 2)):
        m = n // k
        w = v.reshape(m, k, m, k, 3).mean((1, 3)) if k > 1 else v
        w = np.where(w <= .0031308, w * 12.92, 1.055 * w ** (1 / 2.4) - .055)
        os.makedirs(os.path.join(OUT, sub), exist_ok=True)
        im = bpy.data.images.new('o', m, m, alpha=False)
        a = np.ones((m, m, 4), np.float32)
        a[..., :3] = w
        im.pixels.foreach_set(a.ravel())
        im.file_format = 'WEBP'
        im.filepath_raw = os.path.join(OUT, sub, name + '.webp')
        im.save(quality=95)
        bpy.data.images.remove(im)
    json.dump(top, open(os.path.join(WORK, f'lm_{name}.json'), 'w'))
    return top


def bake(names):
    sc, seats, ends = load(False, SAMPLES)
    bk = sc.render.bake
    bk.use_pass_direct = bk.use_pass_indirect = True
    bk.use_pass_color = False
    bk.margin_type = 'EXTEND'
    bk.use_clear = True
    bpy.data.objects['glass'].hide_render = True
    keys = json.load(open(os.path.join(ASSETS, 'layout.json'), encoding='utf-8'))['keys']
    s = instanced('seat', [('seat', (x, y, 0)) for x, y in L.seats()] + [('seat_end', (x, y, 0)) for x, y in L.seat_ends()])
    k = instanced('keys', [('key_black' if q[1] else 'key_white', (q[2], -q[4], q[3])) for q in keys])
    for o in list(bpy.data.objects):
        if o.name.startswith(('seat.', 'seat_end.', 'key_white.', 'key_black.')):
            bpy.data.objects.remove(o)
    OBJ.update(seat=[s.name], keys=[k.name])
    for name in names:
        t = time.time()
        n = SIZE[name]
        img = bpy.data.images.new('lm_' + name, n, n, alpha=False, float_buffer=True)
        obs = [bpy.data.objects[o] for o in OBJ.get(name, [name])]
        for m in bpy.data.materials:
            nt = m.node_tree
            nd = nt.nodes.get('LM') or nt.nodes.new('ShaderNodeTexImage')
            nd.name = 'LM'
            nd.image = img
            nt.nodes.active = nd
        for o in obs:
            o.data.uv_layers.active = o.data.uv_layers['Lightmap']
        select(*obs)
        bk.margin = max(3, n // 256) if name not in GRID else 3
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'})
        t1 = time.time()
        px = np.empty(n * n * 4, np.float32)
        img.pixels.foreach_get(px)
        top = write(name, px, n, island_ids(obs, n) if name in STRIPS else None)
        print(f'BAKED {name} {n}px max={top:.2f} 焼き{t1 - t:.0f}s 仕上げ{time.time() - t1:.0f}s', flush=True)


def env():
    sc, _, _ = load(True, 256)
    os.makedirs(OUT, exist_ok=True)
    for o in bpy.data.objects:
        if o.name.startswith(('piano', 'key_')):
            o.hide_render = True
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.type = 'PANO'
    cam.data.panorama_type = 'EQUIRECTANGULAR'
    cam.rotation_euler = Vector((1, 0, 0)).to_track_quat('-Z', 'Y').to_euler()
    sc.render.image_settings.file_format = 'HDR'
    for name, pos, w in (('hall', (0, 3.6, 2.0), 1024), ('lobby', (0, -11.2, 1.6), 512), ('backstage', (-6.9, 9.7, 2.1), 768)):
        cam.location = pos
        sc.render.resolution_x, sc.render.resolution_y = w, w // 2
        sc.render.filepath = os.path.join(OUT, f'env_{name}.hdr')
        bpy.ops.render.render(write_still=True)
        print('ENV', name, flush=True)


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [*SIZE, 'env']
    if any(a != 'env' for a in args):
        bake([a for a in args if a != 'env'])
    if 'env' in args:
        env()
    tops = {n: json.load(open(os.path.join(WORK, f'lm_{n}.json'))) for n in SIZE if os.path.exists(os.path.join(WORK, f'lm_{n}.json'))}
    json.dump(tops, open(os.path.join(OUT, 'lightmaps.json'), 'w'))
    print('BAKE OK')
