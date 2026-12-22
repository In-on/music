"""モデリングの小道具。1つの Builder が1つのメッシュになる。

UV0 はメートル単位(Three.js側で実寸に合わせて繰り返す)、UV1 はライトマップ用。
"""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

V = Vector


def T(x, y, z):
    return Matrix.Translation((x, y, z))


def R(deg, axis):
    return Matrix.Rotation(math.radians(deg), 4, axis)


def S(x, y, z):
    return Matrix.Diagonal((x, y, z, 1))


class Builder:
    def __init__(self, name, seed=1):
        self.name = name
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new('UVMap')
        self.mats = []
        self.rnd = random.Random(seed)

    def slot(self, mat):
        if mat not in self.mats:
            self.mats.append(mat)
        return self.mats.index(mat)

    def add(self, b, mat, m=None, grain='z', mode='box', jitter=True):
        """部品 b を取り込む。UVは部品のローカル座標で箱型投影し、木目を grain 軸に沿わせる"""
        uv = b.loops.layers.uv.get('UVMap') or b.loops.layers.uv.new('UVMap')
        idx = self.slot(mat)
        ou, ov = (self.rnd.uniform(0, 5), self.rnd.uniform(0, 5)) if jitter else (0, 0)
        b.normal_update()
        for f in b.faces:
            f.material_index = idx
            f.smooth = True
            if mode != 'box':
                continue
            n = f.normal
            a = max(range(3), key=lambda i: abs(n[i]))
            free = [i for i in range(3) if i != a]
            g = 'xyz'.index(grain)
            vi = g if g in free else free[1]
            ui = free[0] if free[1] == vi else free[1]
            for l in f.loops:
                l[uv].uv = (l.vert.co[ui] + ou, l.vert.co[vi] + ov)
        if m is not None:
            b.transform(m)
            if m.determinant() < 0:
                bmesh.ops.reverse_faces(b, faces=b.faces)
        me = bpy.data.meshes.new('tmp')
        b.to_mesh(me)
        b.free()
        self.bm.from_mesh(me)
        bpy.data.meshes.remove(me)

    # --- 基本形 -------------------------------------------------------
    def box(self, x0, x1, y0, y1, z0, z1, mat, bevel=.006, seg=2, m=None, **k):
        b = bmesh.new()
        bmesh.ops.create_cube(b, size=1)
        b.transform(T((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2) @ S(x1 - x0, y1 - y0, z1 - z0))
        if bevel:
            lim = min(x1 - x0, y1 - y0, z1 - z0) * .49
            bmesh.ops.bevel(b, geom=b.edges[:], offset=min(bevel, lim), segments=seg, profile=.5, affect='EDGES')
        self.add(b, mat, m, **k)

    def cyl(self, p, q, r, mat, seg=16, r2=None, bevel=0, m=None, **k):
        p, q = V(p), V(q)
        d = q - p
        b = bmesh.new()
        bmesh.ops.create_cone(b, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
        if bevel:
            e = [e for e in b.edges if e.calc_face_angle(0) > 1.2]
            bmesh.ops.bevel(b, geom=e, offset=bevel, segments=2, profile=.5, affect='EDGES')
        rot = V((0, 0, 1)).rotation_difference(d).to_matrix().to_4x4()
        self.add(b, mat, (m or Matrix()) @ T(*((p + q) / 2)) @ rot, **k)

    def lathe(self, prof, mat, m=None, seg=32, arc=360, **k):
        """prof: [(半径, z)] を下から上へ。外側が表"""
        b = bmesh.new()
        full = arc == 360
        cols = seg if full else seg + 1
        rings = []
        for r, z in prof:
            if r < 1e-6:
                rings.append([b.verts.new((0, 0, z))] * cols)
            else:
                rings.append([b.verts.new((r * math.cos(math.radians(arc * i / seg)), r * math.sin(math.radians(arc * i / seg)), z)) for i in range(cols)])
        for a, c in zip(rings, rings[1:]):
            for i in range(seg):
                j = (i + 1) % cols
                vs = []
                for v in (a[i], a[j], c[j], c[i]):
                    if v not in vs:
                        vs.append(v)
                if len(vs) > 2:
                    b.faces.new(vs)
        self.add(b, mat, m, **k)

    def prism(self, pts, z0, z1, mat, bevel=.005, seg=2, m=None, side=None, **k):
        """上から見た多角形(反時計回り)を立ち上げる"""
        b = bmesh.new()
        lo = [b.verts.new((x, y, z0)) for x, y in pts]
        hi = [b.verts.new((x, y, z1)) for x, y in pts]
        n = len(pts)
        b.faces.new(lo[::-1])
        b.faces.new(hi)
        for i in range(n):
            j = (i + 1) % n
            b.faces.new((lo[i], lo[j], hi[j], hi[i]))
        if bevel:
            rim = [e for e in b.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-6]
            bmesh.ops.bevel(b, geom=rim, offset=bevel, segments=seg, profile=.5, affect='EDGES')
        self.add(b, mat, m, **k)

    def sweep(self, path, prof, mat, closed=False, caps=True, m=None, prof_closed=True):
        """平面上の path (x,y) に沿って断面 prof (左方向への距離, z) を押し出す。UVは道のりに沿う"""
        b = bmesh.new()
        uv = b.loops.layers.uv.new('UVMap')
        n = len(path)
        P = [V(p) for p in path]
        rings, dist, s = [], [], 0
        for i in range(n):
            a = P[i - 1] if (i or closed) else None
            c = P[(i + 1) % n] if (i < n - 1 or closed) else None
            d1 = (P[i] - a).normalized() if a is not None else None
            d2 = (c - P[i]).normalized() if c is not None else None
            d1, d2 = d1 or d2, d2 or d1
            n1, n2 = V((-d1.y, d1.x)), V((-d2.y, d2.x))
            nn = (n1 + n2).normalized()
            nn /= max(.3, nn.dot(n1))
            if i:
                s += (P[i] - P[i - 1]).length
            dist.append(s)
            rings.append([b.verts.new((P[i].x + nn.x * o, P[i].y + nn.y * o, z)) for o, z in prof])
        k = len(prof)
        w = [0]
        for i in range(k):
            w.append(w[-1] + math.dist(prof[i], prof[(i + 1) % k]))
        total = s + ((P[0] - P[-1]).length if closed else 0)
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            for q in range(k if prof_closed else k - 1):
                r = (q + 1) % k
                f = b.faces.new((rings[i][q], rings[j][q], rings[j][r], rings[i][r]))
                sj = dist[j] if j else total
                for l, t in zip(f.loops, ((w[q], dist[i]), (w[q], sj), (w[q + 1], sj), (w[q + 1], dist[i]))):
                    l[uv].uv = t
        if caps and not closed and prof_closed:
            b.faces.new(rings[0])
            b.faces.new(rings[-1][::-1])
        bmesh.ops.recalc_face_normals(b, faces=b.faces) if prof_closed else None
        self.add(b, mat, m, mode='keep')

    def grid(self, fn, nu, nv, mat, m=None):
        """fn(u,v)->(x,y,z,uvx,uvy)"""
        b = bmesh.new()
        uv = b.loops.layers.uv.new('UVMap')
        pts = [[fn(i / nu, j / nv) for i in range(nu + 1)] for j in range(nv + 1)]
        vs = [[b.verts.new(p[:3]) for p in row] for row in pts]
        for j in range(nv):
            for i in range(nu):
                ij = ((j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i))
                f = b.faces.new([vs[a][c] for a, c in ij])
                for l, (a, c) in zip(f.loops, ij):
                    l[uv].uv = pts[a][c][3:]
        self.add(b, mat, m, mode='keep')

    # --- 仕上げ -------------------------------------------------------
    def finish(self, materials, angle=38):
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        for n in self.mats:
            me.materials.append(materials[n])
        me.set_sharp_from_angle(angle=math.radians(angle))
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        w = ob.modifiers.new('wn', 'WEIGHTED_NORMAL')
        w.keep_sharp = True
        w.weight = 80
        select(ob)
        bpy.ops.object.modifier_apply(modifier='wn')
        return ob


def select(*obs):
    if bpy.context.object and bpy.context.object.mode != 'OBJECT':
        bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]


def lightmap_uv(ob, margin=.0015, angle=60):
    """重なりのない展開図を UV1 に作る"""
    me = ob.data
    lm = me.uv_layers.new(name='Lightmap', do_init=False)
    me.uv_layers.active = lm
    select(ob)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin, area_weight=0, correct_aspect=False, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, margin=margin, margin_method='FRACTION', shape_method='CONVEX' if angle > 80 else 'AABB')
    bpy.ops.object.mode_set(mode='OBJECT')
    me.uv_layers['UVMap'].active_render = True
