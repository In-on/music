"""花・葉・布・椅子のように細かい形。画像のかわりに、頂点の色へ光を焼き込む。

三角形をためて(tri / patch)、bake で「色 × 受けた光」を頂点の色にし、export でまとめて1つの glb にする。
"""
from math import cos, pi, sin

import bpy
import numpy as np


def unit(v):
    v = np.asarray(v, float)
    return v / (np.linalg.norm(v) + 1e-9)


def frame(d, spin=0.):
    """d を上(z)に向ける、3つの軸の行列(縦に x, y, z)"""
    z = unit(d)
    x = unit(np.cross((0, 0, 1) if abs(z[2]) < .95 else (1, 0, 0), z))
    y = np.cross(z, x)
    c, s = cos(spin), sin(spin)
    return np.stack([x * c + y * s, y * c - x * s, z], 1)


class Soft:
    TOP = 1.5                                           # 頂点の色 1.0 にあたる明るさ

    def __init__(self, name, lift=.0):
        self.name, self.lift, self.v, self.c, self.f, self.n = name, lift, [], [], [], 0

    def add(self, v, f, c):
        v = np.asarray(v, float)
        c = np.broadcast_to(np.asarray(c, float), v.shape)
        self.v.append(v)
        self.c.append(c)
        self.f.append(np.asarray(f, int) + self.n)
        self.n += len(v)

    def patch(self, p, c, flip=False):
        """p は (行, 列, 3) の格子"""
        p = np.asarray(p, float)
        r, k = p.shape[:2]
        i = (np.arange(r - 1)[:, None] * k + np.arange(k - 1)).ravel()
        f = np.concatenate([np.stack([i, i + 1, i + k + 1], 1), np.stack([i, i + k + 1, i + k], 1)])
        c = np.asarray(c, float)
        self.add(p.reshape(-1, 3), f[:, ::-1] if flip else f, c.reshape(-1, 3) if c.ndim == 3 else c)

    def box(self, lo, hi, c, m=None):
        """角ばった箱。面ごとに頂点を分け、色がにじまないようにする"""
        lo, hi = np.asarray(lo, float), np.asarray(hi, float)
        for a in range(3):
            for s in (0, 1):
                u, w = (a + 1) % 3, (a + 2) % 3
                q = np.zeros((4, 3))
                q[:, a] = (lo, hi)[s][a]
                q[:, u] = [lo[u], hi[u], hi[u], lo[u]]
                q[:, w] = [lo[w], lo[w], hi[w], hi[w]]
                q = q if m is None else q @ m[:3, :3].T + m[:3, 3]
                self.add(q, [(0, 1, 2), (0, 2, 3)] if s else [(0, 2, 1), (0, 3, 2)], c)

    def tube(self, path, r, c, seg=8):
        path = np.asarray(path, float)
        r = np.broadcast_to(r, len(path))
        rows = []
        for i, p in enumerate(path):
            d = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]
            m = frame(d)
            a = np.linspace(0, 2 * pi, seg + 1)
            rows.append(p + r[i] * (np.cos(a)[:, None] * m[:, 0] + np.sin(a)[:, None] * m[:, 1]))
        self.patch(rows, c)

    # ---- Blender へ ----
    def __call__(self):
        v, f = np.concatenate(self.v), np.concatenate(self.f)
        self.tint = np.concatenate(self.c)
        me = bpy.data.meshes.new(self.name)
        me.from_pydata(v.tolist(), [], f.tolist())
        for k in ('tint', 'irr'):
            me.color_attributes.new(k, 'FLOAT_COLOR', 'POINT')
        me.color_attributes['tint'].data.foreach_set('color', np.concatenate([self.tint, np.ones((len(v), 1))], 1).ravel().astype(np.float32))
        me.shade_smooth()
        m = bpy.data.materials.new(self.name)
        m.use_nodes = True
        nt = m.node_tree
        p = nt.nodes['Principled BSDF']
        p.inputs['Roughness'].default_value = 1
        a = nt.nodes.new('ShaderNodeVertexColor')
        a.layer_name = 'tint'
        nt.links.new(a.outputs[0], p.inputs['Base Color'])
        me.materials.append(m)
        self.ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(self.ob)
        print('SOFT', self.name, len(v), len(f), flush=True)
        return self

    def bake(self, sc):
        me = self.ob.data
        me.color_attributes.active_color = me.color_attributes['irr']
        me.color_attributes.render_color_index = me.color_attributes.find('irr')
        for o in bpy.context.selected_objects:
            o.select_set(False)
        self.ob.select_set(True)
        bpy.context.view_layer.objects.active = self.ob
        old, sc.cycles.samples = sc.cycles.samples, max(160, sc.cycles.samples)
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS')
        sc.cycles.samples = old
        px = np.empty(len(me.vertices) * 4, np.float32)
        me.color_attributes['irr'].data.foreach_get('color', px)
        irr = px.reshape(-1, 4)[:, :3]
        irr = irr * (1 - self.lift * .5) + self.lift * np.array([.50, .52, .55])      # うすい物は、裏から光が透ける
        print('LIGHT', self.name, np.percentile(irr, (5, 50, 95)).round(2), flush=True)
        out = np.clip(irr * self.tint / self.TOP, 0, 1)
        me.color_attributes['irr'].data.foreach_set('color', np.concatenate([out, np.ones((len(out), 1))], 1).ravel().astype(np.float32))

    @staticmethod
    def export(all_, path):
        for o in bpy.context.selected_objects:
            o.select_set(False)
        for s in all_:
            s.ob.data.color_attributes.remove(s.ob.data.color_attributes['tint'])
            s.ob.data.materials.clear()
            s.ob.select_set(True)
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_normals=False, export_texcoords=False, export_animations=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True)
