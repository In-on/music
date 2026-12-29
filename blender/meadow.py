"""音楽の草原の模型。blender -b -P blender/meadow.py -- [--view 名前,名前 --out 画像]
長さはメートル、z が上。頂点の色は r: 明るさ(くぼみの影)、g: 苔の量、b: 明るさのむら。葉と花は、そのまま色として使う。
テクスチャは入れず、Three.js が材質名で結び付ける(src/meadow.js)"""
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
V = Vector
TAU = 2 * math.pi
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a))))
n3 = lambda x, y, z=0., s=1.: noise.noise((x * s, y * s, z * s))


def fbm(p, o=4):
    return sum(noise.noise(p * 2 ** i) / 2 ** i for i in range(o))


class Mesh:
    """頂点・面・UV・色をためて1つの物にする"""
    def __init__(self, name):
        self.name = name; self.v = []; self.f = []; self.uv = []; self.c = []; self.m = []; self.n = []; self.mats = []; self.flat = False

    def vert(self, p, uv=(0, 0), c=(1, 0, .5), n=None):
        self.v.append(tuple(p)); self.uv.append(uv); self.c.append(c); self.n.append(tuple(n) if n is not None else None)
        return len(self.v) - 1

    def face(self, idx, mat):
        if mat not in self.mats: self.mats.append(mat)
        self.f.append(idx); self.m.append(self.mats.index(mat))

    def grid(self, rows, mat, loop=False, flip=False):
        """rows: 頂点番号の表。となり合う列をつなぐ"""
        for a, b in zip(rows, rows[1:]):
            k = len(a)
            for i in range(k if loop else k - 1):
                q = [a[i], a[(i + 1) % k], b[(i + 1) % k], b[i]]
                self.face(q[::-1] if flip else q, mat)

    def tube(self, pts, rad, mat, seg=10, tile=.9, bump=.0, moss=0., col=None, cap=True, flare=None):
        """点をつなぐ管。UVは樹皮がのびないように長さで割りふる"""
        rows = []; up = V((0, 0, 1)); long = 0; prev = None
        reps = max(1, round(TAU * max(rad) / tile))
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            if prev is None: a = d.cross(V((.3, .9, .2))).normalized()
            else: a = (prev - d * prev.dot(d)).normalized()
            prev = a; b = d.cross(a); r = rad[i]
            if i: long += (p - pts[i - 1]).length
            row = []
            for j in range(seg + 1):
                t = TAU * j / seg; w = a * math.cos(t) + b * math.sin(t)
                k = 1 + (flare(i, t) if flare else 0); q = p + w * r * k
                if bump: q += w * bump * r * (n3(w.x * 1.7 + p.x, w.y * 1.7 + p.y, p.z * 1.2) + .5 * n3(w.x * 4 + p.x, w.y * 4, p.z * 3))
                g = moss * max(0, min(1, w.z * .7 + .45 + n3(q.x, q.y, q.z, 2.) * .8))
                row.append(self.vert(q, (j / seg * reps, long / tile), col or (min(1, .55 + .5 * k * .8), g, .5 + .5 * n3(q.x, q.y, q.z, .9))))
            rows.append(row)
        self.grid(rows, mat)
        if cap:
            for row, p, rev in ((rows[0], pts[0], True), (rows[-1], pts[-1], False)):
                c = self.vert(p, (0, 0), (.6, 0, .5))
                for x, y in zip(row, row[1:]): self.face([y, x, c] if rev else [x, y, c], mat)
        return rows

    def add(self, o, m=None):
        """別の Mesh を取り込む"""
        at = len(self.v); r = m.to_3x3().inverted().transposed() if m else None
        for p, uv, c, n in zip(o.v, o.uv, o.c, o.n): self.vert(m @ V(p) if m else p, uv, c, (r @ V(n)).normalized() if m and n else n)
        for f, k in zip(o.f, o.m): self.face([i + at for i in f], o.mats[k])

    def bm(self, b, mat, m=None, tile=1., moss=0., shade=None):
        """bmesh を取り込む。UVは面の向きに合わせた箱型"""
        if m is not None: b.transform(m)
        b.normal_update()
        for f in b.faces:
            a = max(range(3), key=lambda i: abs(f.normal[i])); u, w = [(1, 2), (0, 2), (0, 1)][a]; ids = []
            for v in f.verts:
                q = v.co; g = moss * max(0, min(1, v.normal.z * 1.2 - .25 + n3(q.x, q.y, q.z, 1.7) * .7)) if moss else 0
                ids.append(self.vert(q, (q[u] / tile, q[w] / tile), (shade(v) if shade else 1, g, .5 + .5 * n3(q.x, q.y, q.z, 1.1)), None))
            self.face(ids, mat)
        b.free()

    def make(self, smooth=True, merge=True):
        me = bpy.data.meshes.new(self.name); me.from_pydata(self.v, [], self.f); me.update()
        for k in self.mats: me.materials.append(bpy.data.materials.get(k) or bpy.data.materials.new(k))
        me.polygons.foreach_set('material_index', self.m); me.polygons.foreach_set('use_smooth', [smooth] * len(self.f))
        li = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', li)
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.asarray(self.uv, float)[li].ravel())
        ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        ca.data.foreach_set('color', np.concatenate([np.clip(np.asarray(self.c, float), 0, 4), np.ones((len(self.c), 1))], 1).ravel())
        if any(n is not None for n in self.n) or merge:
            # 継ぎ目の両側の向きをそろえる。向きが決めてある頂点(葉)はそのまま
            nor = np.zeros((len(me.vertices), 3)); acc = {}
            for p in me.polygons:
                for i in p.vertices: acc.setdefault(tuple(round(x, 4) for x in self.v[i]) + (self.flat and tuple(round(x, 1) for x in p.normal),), V((0, 0, 0))).__iadd__(p.normal * p.area)
            if not self.flat:
                for i, p in enumerate(self.v): nor[i] = self.n[i] if self.n[i] else (acc.get(tuple(round(x, 4) for x in p) + (False,), V((0, 0, 1))).normalized())
                me.normals_split_custom_set_from_vertices(nor.tolist())
        o = bpy.data.objects.new(self.name, me); bpy.context.scene.collection.objects.link(o)
        return o


OBJ = {}
STEP_FLIP = True
def model(f): OBJ[f.__name__] = f; return f


# ---------- 切り株の舞台 ----------
def stump_shape(m, R, H, seg, rows, seed, root=.9, deep=.3, tile=1.1, rim=.05, bark=.07):
    """上の面が z=0。根もとが広がり、樹皮に縦のうねりがある"""
    s = seed * 7.3
    def lobe(t): return n3(math.cos(t) * 1.1 + s, math.sin(t) * 1.1, s) * .055 + n3(math.cos(t) * 3 + s, math.sin(t) * 3, 1) * .02
    feet = [(TAU * (i + random.Random(seed * 10 + i).uniform(-.3, .3)) / 9, random.Random(seed * 20 + i).uniform(.5, 1.1)) for i in range(9)]
    def rad(t, d):                                            # d: 上の面からの深さ 0〜1
        r = R * (1 + lobe(t)); k = sm(.25, 1.05, d) ** 1.4
        f = sum(a * math.exp(-(((t - b + math.pi) % TAU - math.pi) / .20) ** 2) for b, a in feet)
        return r + root * k * (.22 + .62 * f) * R * .30 - .03 * R * math.sin(math.pi * min(1, d * 1.6))
    def rough(t, z): 
        q = V((math.cos(t) * R * 2.3 + s, math.sin(t) * R * 2.3, z * .75)); a = abs(noise.noise(q)) + .5 * abs(noise.noise(q * 2.3))
        return 1 - math.exp(-a * 3.2)
    side = []
    for i in range(rows + 1):
        d = (i / rows) ** .9; z = -rim * .55 - d * (H + deep - rim * .55); row = []
        for j in range(seg + 1):
            t = TAU * j / seg; h = rough(t, z); r = rad(t, max(0, -z) / H) + (h - .75) * bark * (1 if i else .4)
            g = sm(.45, 1.0, -z / H + n3(math.cos(t) * 2 + s, math.sin(t) * 2, z * 2) * .7) * .9 + sm(.2, .7, n3(math.cos(t) * 3, math.sin(t) * 3 + s, z * 3)) * .5
            row.append(m.vert((r * math.cos(t), r * math.sin(t), z), (t * R / tile * round(TAU * R / tile) / (TAU * R / tile), z / tile), (.38 + .62 * h - .22 * sm(.7, 1.1, -z / H), min(1, g), .5 + .5 * n3(math.cos(t) * 2, math.sin(t) * 2, z, 1))))
        side.append(row)
    m.grid(side, 'bark', flip=True)
    top = []
    RR = R * 1.05
    for i in range(11):
        k = [0, .12, .3, .5, .68, .82, .91, .955, .98, .993, 1][i]; row = []
        for j in range(seg + 1):
            t = TAU * j / seg; r = (rad(t, 0) + (rough(t, -rim * .55) - .75) * bark * .4 * sm(.9, 1, k)) * k; x, y = r * math.cos(t), r * math.sin(t)
            z = n3(x + s, y, 0, .8) * .006 * sm(0, .2, 1 - k) - rim * .55 * sm(.955, 1, k) ** 1.6
            row.append(m.vert((x, y, z), (.5 + x / RR / 2, .5 + y / RR / 2), (1 - .35 * sm(.93, 1, k), sm(.80, 1.0, k + n3(x + s, y, 2, 1.3) * .22) * .75, .5 + .5 * n3(x, y, s, .5))))
        top.append(row)
    m.grid(top, 'rings', flip=True)


@model
def stump():
    m = Mesh('stump'); stump_shape(m, 3.35, .8, 288, 26, 3); return m.make()


@model
def seat():
    m = Mesh('seat'); stump_shape(m, .30, .34, 56, 9, 8, root=.9, deep=.12, tile=.5, rim=.02, bark=.02); return m.make()


@model
def seat_big():
    m = Mesh('seat_big'); stump_shape(m, .50, .46, 80, 12, 12, root=1., deep=.14, tile=.7, rim=.025, bark=.03); return m.make()


def log(m, p, q, r, seed, seg=28, cut=None, moss=.8, tile=.7):
    """丸太。両端は年輪。cut を渡すと、その高さより上を平らに削って板にする"""
    p, q = V(p), V(q); d = (q - p); L = d.length; d.normalize(); a = d.cross(V((0, 0, 1))).normalized(); b = a.cross(d); rows = []; reps = max(1, round(TAU * r / tile))
    N = max(6, int(L / .12))
    for i in range(N + 1):
        c = p + d * L * i / N; row = []
        for j in range(seg + 1):
            t = TAU * j / seg; k = 1 + .07 * n3(math.cos(t) * 1.3 + seed, math.sin(t) * 1.3, i / N * L) + .05 * abs(n3(math.cos(t) * 4, math.sin(t) * 4 + seed, i / N * L * 1.2))
            w = a * math.cos(t) * r * k + b * math.sin(t) * r * k; h = w.dot(b); flat = cut is not None and h > cut
            if flat: w += b * (cut - h + .006 * n3(c.x * 3 + w.x * 9, c.y * 3, seed))
            v = c + w; g = 0 if flat else moss * sm(.1, .8, n3(v.x, v.y, v.z + seed, 2.2) + .35 * math.sin(t))
            row.append(m.vert(v, ((j / seg * reps), i / N * L / tile), (1.0 if flat else .62 + .3 * math.sin(t) * .6, g, .5 + .5 * n3(v.x, v.y, v.z, 2))))
        rows.append(row)
    mid = lambda j: cut is not None and b.dot(V(m.v[rows[N // 2][j]]) - (p + d * L * (N // 2) / N)) > cut - .02 and b.dot(V(m.v[rows[N // 2][j + 1]]) - (p + d * L * (N // 2) / N)) > cut - .02
    for x, y in zip(rows, rows[1:]):
        for j in range(seg): m.face([x[j], x[j + 1], y[j + 1], y[j]][::-1], 'plank' if mid(j) else 'bark')
    for row, c, s in ((rows[0], p, -1), (rows[-1], q, 1)):
        ids = []
        for i in row:
            w = V(m.v[i]) - c; ids.append(m.vert(m.v[i], (.5 + w.dot(a) / r * .47, .5 + w.dot(b) / r * .47), (.85, 0, .5), d * s))
        k = m.vert(c + b * (0 if cut is None else min(0, cut - r) / 2), (.5, .5), (1, 0, .5), d * s)
        for x, y in zip(ids, ids[1:]): m.face([x, y, k] if s < 0 else [y, x, k], 'rings')


@model
def steps():
    """舞台の階段。切り株の根が張り出して段になった形。原点は切り株の上の面の中心。寸法は src/land.js の STAIRS と揃える"""
    m = Mesh('steps'); R = 3.35; A = .23; S = 64; T = 11; K = 12
    for k, (top, d, half) in enumerate(((-.60, 1.34, .40), (-.40, .90, .355), (-.20, .46, .31))):
        def edge(t): return R + d * max(0, 1 - abs(t) ** 3.2) ** .5 + (n3(t * 2.6 + k * 5, k, 1) * .075 + n3(t * 7 + k * 3, k, 4) * .03) * (1 - t ** 4)
        def spot(t, r): a = A + t * half; return math.sin(a) * r, -math.cos(a) * r
        def lift(x, y): return n3(x + k * 3, y, k, 1.1) * .030 + n3(x, y, k + 5, 3.4) * .010      # 踏み面のゆるいでこぼこ
        face = []; side = []
        for i in range(T + 1):
            f = [0, .15, .32, .48, .62, .74, .84, .91, .955, .982, .995, 1][i]; row = []
            for j in range(S + 1):
                t = -1 + 2 * j / S; e = edge(t); r = 2.95 + (e - 2.95) * f; x, y = spot(t, r); back = sm(.0, .20, r - (R + [.90, .46, 0][k]))
                z = top + lift(x, y) - .045 * sm(.90, 1, f) ** 1.7 - .012 * math.exp(-(t / .5) ** 2)
                moss = max(sm(.86, 1, f + n3(x, y, 2, 2) * .12) * .62, (1 - back) * .55 * (.5 + n3(x, y, 7, 3)), sm(.72, 1, abs(t)) * .8)
                row.append(m.vert((x, y, z), (.5 + x / 9.8, .5 + y / 9.8), ((.50 + .50 * back) * (1 - .25 * sm(.95, 1, f)), min(1, moss), .5 + .5 * n3(x, y, 3, .7))))
            face.append(row)
        for i in range(K + 1):
            q = i / K; row = []
            for j in range(S + 1):
                t = -1 + 2 * j / S; e = edge(t); a = A + t * half; z = top - .045 - q * (1.25 + top); g = abs(noise.noise(V((a * 9, k * 3, z * .8)))) + .5 * abs(noise.noise(V((a * 21, k, z * 1.7)))); h = 1 - math.exp(-g * 3.2)
                flare = .20 * sm(.25, 1, q) * (1 + 1.3 * max(0, n3(a * 5, k, 2))) + .05 * math.sin(math.pi * min(1, q * 2)); r = e + (0 if i == 0 else (h - .7) * .075 + flare); x, y = math.sin(a) * r, -math.cos(a) * r
                if i == 0: z = m.v[face[-1][j]][2]
                row.append(m.vert((x, y, z), (a * 3.7 / 1.1, z / 1.1), (.42 + .56 * h, min(1, .75 * sm(.1, .7, n3(a * 6, z * 3, k) + .35 * q) + .5 * sm(.75, 1, abs(t))), .5 + .5 * n3(x, y, z, 1))))
            side.append(row)
        m.grid(face, 'rings', flip=STEP_FLIP); m.grid(side, 'bark', flip=STEP_FLIP)
    return m.make()


@model
def bench():
    m = Mesh('bench'); log(m, (-.85, 0, .30), (.85, .02, .31), .22, 4, seg=32, cut=.06)
    for x in (-.52, .52): log(m, (x, -.20, .07), (x + .02, .2, .07), .10, x * 9, seg=16, moss=1)
    return m.make()


@model
def logpile():
    m = Mesh('logpile'); log(m, (-.6, 0, .17), (.65, .1, .18), .19, 14, seg=26, moss=1); return m.make()


# ---------- 岩 ----------
def rock_mesh(name, seed, size, sub=4, cuts=9, mat='rock', moss=1.):
    m = Mesh(name); r = random.Random(seed); b = bmesh.new(); bmesh.ops.create_icosphere(b, subdivisions=sub, radius=1)
    planes = [(V((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, .7))).normalized(), r.uniform(.62, .92)) for _ in range(cuts)]
    for v in b.verts:
        p = v.co.normalized(); k = 1
        for n, d in planes:                                   # 平らに割れた面を、角を丸めて重ねる
            c = p.dot(n)
            if c > .05: k = min(k, d / c) if k * c - d > .06 else k - max(0, k * c - d) * .8
        q = p * k; q += p * (.10 * fbm(q * 1.4 + V((seed, 0, 0))) + .025 * fbm(q * 5 + V((0, seed, 0)), 3)); v.co = V((q.x * size[0], q.y * size[1], q.z * size[2]))
    m.bm(b, mat, moss=moss, tile=max(.5, max(size) * .9), shade=lambda v: .55 + .45 * sm(-size[2] * .35, size[2] * .5, v.co.z)); return m.make()


@model
def rock_a(): return rock_mesh('rock_a', 3, (.75, .6, .5))
@model
def rock_b(): return rock_mesh('rock_b', 11, (.95, .7, .72))
@model
def rock_c(): return rock_mesh('rock_c', 23, (.45, .38, .22), 3, 6)


@model
def cliff():
    """滝の落ちる岩山。滝は中央の溝。前は -y"""
    m = Mesh('cliff'); W, H, nx, nz = 46., 17., 116, 56; rows = []
    def pos(u, w):
        x = (u - .5) * W; edge = abs(x) / (W / 2); top = H * (1 - .55 * edge ** 2.2) * (1 + .13 * n3(x * .13, 3, 0) + .05 * n3(x * .5, 9, 0)); z = w * top - .8
        steps = z / 2.6 + n3(x * .12, 5, 0) * 1.2; led = (math.floor(steps) + sm(.55, 1, steps % 1)) * 2.6          # 段々の岩だな
        y = .30 * led * (1 + .25 * n3(x * .1, z * .1, 4)) + 5.5 * edge ** 2.6 * -1.4
        p = V((x * .20, z * .13, 0)); y += -4.6 * abs(noise.noise(p + V((3, 0, 0)))) * 1.3 - 2.3 * abs(noise.noise(p * 2.7)) - .5 * noise.noise(V((x, z * .7, 1)) * 1.1) - .16 * noise.noise(V((x, z, 1)) * 3.2)
        y += 2.0 * math.exp(-(x / 2.3) ** 2) * (1 - .35 * w)
        return V((x + .8 * n3(z * .3, x * .2, 7), y, z))
    for k in range(nz + 1):
        row = []
        for i in range(nx + 1):
            p = pos(i / nx, k / nz); e = .03
            a, b = pos(min(1, i / nx + e / 4), k / nz) - pos(max(0, i / nx - e / 4), k / nz), pos(i / nx, min(1, k / nz + e / 2)) - pos(i / nx, max(0, k / nz - e / 2)); up = max(0, a.cross(b).normalized().z)
            occ = (pos(max(0, i / nx - .012), k / nz).y + pos(min(1, i / nx + .012), k / nz).y + pos(i / nx, min(1, k / nz + .03)).y) / 3 - p.y
            row.append(m.vert(p, (p.x / 3.2, p.z / 3.2), (max(.3, min(1.1, .78 + occ * .55)), min(1, sm(.42, .8, up + .3 * n3(p.x, p.y, p.z, .5)) + sm(.88, 1, k / nz)), .5 + .5 * n3(p.x, p.z, 0, .25))))
        rows.append(row)
    back = []
    for i in range(nx + 1): p = V(m.v[rows[-1][i]]); back.append(m.vert((p.x, p.y + 9, p.z - 1.5), (p.x / 3.2, 3), (1, 1, .5)))
    rows.append(back); m.grid(rows, 'rock'); return m.make()


# ---------- 木の小物 ----------
def box(m, p, s, mat, bevel=.01, rot=None, tile=.8, wear=.012, moss=.0, sub=0, seed=0):
    b = bmesh.new(); bmesh.ops.create_cube(b, size=1); b.transform(Matrix.Diagonal((*s, 1)))
    k = max(range(3), key=lambda i: s[i]); e = [e for e in b.edges if abs((e.verts[1].co - e.verts[0].co)[k]) > .5 * s[k]]
    bmesh.ops.subdivide_edges(b, edges=e, cuts=max(1, int(s[k] / .22)), use_grid_fill=True)
    if bevel: bmesh.ops.bevel(b, geom=[e for e in b.edges if e.calc_face_angle(0) > .8], offset=min(bevel, min(s) * .4), segments=2, profile=.6, affect='EDGES')
    for v in b.verts: v.co += V((n3(v.co.x * 3 + seed, v.co.y * 3, v.co.z * 3), n3(v.co.x * 3, v.co.y * 3 + seed, v.co.z * 3 + 5), n3(v.co.x * 3 + 9, v.co.y * 3, v.co.z * 3 + seed))) * wear
    mm = Matrix.Translation(p) @ (rot.to_4x4() if rot else Matrix()); uv0 = len(m.uv)
    b.normal_update(); lay = [[V(v.co) for v in f.verts] for f in b.faces]; norm = [V(f.normal) for f in b.faces]
    m.bm(b, mat, mm, tile=tile, moss=moss); i = uv0
    for vs, n in zip(lay, norm):                              # 木目を長い方向に合わせる
        a = max((j for j in range(3) if j != k), key=lambda j: abs(n[j])); o = 3 - a - k; end = abs(n[k]) > .7
        for v in vs: m.uv[i] = ((v[a] / tile + seed * .37, v[o] / tile) if end else (v[o] / tile + seed * .37, v[k] / tile)); i += 1


def post(m, x, y, h, r, seed, lean=.03, top=True):
    a = random.Random(seed); d = V((a.uniform(-lean, lean), a.uniform(-lean, lean), 1)); base = V((x, y, -.35))
    log(m, base, base + d * (h + .35), r, seed, seg=16, moss=.9, tile=.45)


@model
def fence():
    """柵ひと区切り(1.9m)。左の柱つき"""
    m = Mesh('fence'); post(m, 0, 0, .86, .072, 3)
    for z, s in ((.34, 1), (.66, 2)): log(m, (-.12, -.015 * s, z + .02 * s), (2.02, .02, z - .025 * s), .042, s * 5, seg=12, moss=.5, tile=.4)
    return m.make()


@model
def fence_end():
    m = Mesh('fence_end'); post(m, 0, 0, .86, .075, 9); return m.make()


def lantern_mesh(m, at=V((0, 0, 0)), k=1.):
    """手さげランタン。底が z=0、高さ約0.46"""
    def ring(prof, mat, seg=8, turn=TAU / 16, col=(1, 0, .5)):
        rows = [[m.vert(at + V((r * k * math.cos(TAU * j / seg + turn), r * k * math.sin(TAU * j / seg + turn), z * k)), (j / seg, z), col) for j in range(seg + 1)] for r, z in prof]; m.grid(rows, mat)
    ring([(0, 0), (.115, 0), (.125, .012), (.125, .03), (.105, .045), (.0, .045)], 'iron')
    ring([(.0, .30), (.11, .30), (.135, .305), (.138, .318), (.10, .355), (.055, .385), (.05, .41), (.058, .415), (.03, .43), (0, .432)], 'iron')
    ring([(.088, .046), (.094, .17), (.088, .30)], 'glow')
    for j in range(8):
        t = TAU * j / 8 + TAU / 16; q = V((math.cos(t), math.sin(t), 0)); m.tube([at + (q * .098 + V((0, 0, .04))) * k, at + (q * .104 + V((0, 0, .17))) * k, at + (q * .098 + V((0, 0, .305))) * k], [.0065 * k] * 3, 'iron', seg=5, cap=False)
    m.tube([at + V((.05 * math.cos(t), 0, .45 + .05 * math.sin(t))) * k for t in [TAU * i / 14 for i in range(15)]], [.006 * k] * 15, 'iron', seg=5, cap=False)


@model
def lantern(): m = Mesh('lantern'); lantern_mesh(m); return m.make()


@model
def lamp_post():
    """道ばたの柱に下げたランタン。灯りは x=0.42, z=1.27"""
    m = Mesh('lamp_post'); post(m, 0, 0, 1.95, .07, 21, lean=.02)
    m.tube([V((-.16, 0, 1.74)), V((.1, 0, 1.79)), V((.34, .0, 1.83)), V((.50, .0, 1.81))], [.040, .042, .036, .026], 'bark', seg=10, tile=.4, bump=.12)
    m.tube([V((.02, 0, 1.42)), V((.17, 0, 1.62)), V((.27, 0, 1.81))], [.026, .026, .022], 'bark', seg=8, tile=.4, bump=.1)
    m.tube([V((.42, 0, 1.82)), V((.42, 0, 1.55))], [.006, .006], 'iron', seg=5); lantern_mesh(m, V((.42, 0, 1.06))); return m.make()


@model
def bridge():
    """小川の橋。x の方向に渡る。長さ 4.6、板の上は中央で z=0.42"""
    m = Mesh('bridge'); arc = lambda x: .42 * (1 - (x / 2.45) ** 2) + .02
    for s in (-1, 1): m.tube([V((x, s * .52, arc(x) - .12)) for x in np.linspace(-2.45, 2.45, 11)], [.085] * 11, 'bark', seg=10, tile=.5, bump=.08, moss=.6)
    N = 19
    for i in range(N):
        x = -2.3 + 4.6 * i / (N - 1); t = math.atan(-.84 * x / 2.45 ** 2); a = random.Random(i)
        box(m, V((x, a.uniform(-.03, .03), arc(x) - .025)), (.215, 1.42 + a.uniform(-.06, .08), .055), 'plank', .012, Matrix.Rotation(-t, 3, 'Y') @ Matrix.Rotation(a.uniform(-.02, .02), 3, 'Z'), moss=.35, seed=i, tile=.6)
    for s in (-1, 1):
        for x in (-2.1, -.7, .7, 2.1): log(m, (x, s * .62, arc(x) - .28), (x * 1.01, s * .64, arc(x) + .62), .045, x * 3 + s, seg=12, moss=.4, tile=.4)
        m.tube([V((x, s * .635, arc(x) + .56 + .02 * n3(x, s, 0, 2))) for x in np.linspace(-2.35, 2.35, 13)], [.038] * 13, 'bark', seg=9, tile=.4, bump=.12, moss=.4)
        m.tube([V((x, s * .63, arc(x) + .30 + .02 * n3(x, s, 5, 2))) for x in np.linspace(-2.2, 2.2, 11)], [.024] * 11, 'bark', seg=8, tile=.4, bump=.12)
    return m.make()


@model
def gate():
    """森の奥、音楽ホールへ続く門。通り道は y の方向、幅2.2"""
    m = Mesh('gate')
    for s in (-1, 1):
        m.tube([V((s * x, .1 * n3(z, s, 0), z)) for x, z in ((1.55, -.4), (1.42, .4), (1.36, 1.2), (1.38, 2.0), (1.22, 2.7), (.72, 3.25), (.0, 3.42 + s * .05), (-.5, 3.30))], [.30, .235, .20, .185, .165, .14, .105, .05], 'bark', seg=16, tile=.6, bump=.25, moss=.9, flare=lambda i, t: .35 * max(0, math.sin(3 * t)) if i == 0 else 0)
        m.tube([V((s * x, y, z)) for x, y, z in ((1.40, .1, .1), (1.60, .22, 1.0), (1.45, .02, 1.9), (1.36, -.2, 2.6), (.9, -.12, 3.12))], [.10, .085, .07, .055, .03], 'bark', seg=10, tile=.5, bump=.25, moss=1)
    box(m, V((0, -.1, 2.62)), (1.35, .055, .40), 'plank', .02, Matrix.Rotation(.02, 3, 'Y'), seed=4, wear=.016)
    for x in (-.5, .5): m.tube([V((x, -.1, 2.80)), V((x * .98, -.06, 3.25))], [.008] * 2, 'iron', seg=5)
    # 看板の音符
    y = -.145; e = lambda x, z, r: m.tube([V((x, y + .012, z)), V((x, y - .012, z))], [r, r * .92], 'iron', seg=14)
    e(-.075, 2.545, .048); e(.095, 2.565, .048); box(m, V((-.036, y, 2.64)), (.018, .02, .19), 'iron', 0, wear=0); box(m, V((.134, y, 2.66)), (.018, .02, .19), 'iron', 0, wear=0); box(m, V((.049, y, 2.742)), (.19, .02, .042), 'iron', 0, Matrix.Rotation(-.115, 3, 'Y'), wear=0)
    lantern_mesh(m, V((-1.0, -.12, 2.28)), .9); lantern_mesh(m, V((1.0, -.12, 2.26)), .9)
    return m.make()


@model
def mushrooms():
    m = Mesh('mushrooms'); r = random.Random(5)
    for x, y, h, w in ((0, 0, .17, .085), (.12, .05, .11, .058), (-.09, .07, .085, .046), (.05, -.10, .06, .034)):
        lx, ly = r.uniform(-.02, .02), r.uniform(-.02, .02); seg = 13; rows = []
        for q, z in ((.30, -.02), (.22, h * .3), (.17, h * .8), (.16, h)): rows.append([m.vert((x + lx * z / h + w * q * math.cos(TAU * j / seg), y + ly * z / h + w * q * math.sin(TAU * j / seg), z), c=(.80, .70, .54)) for j in range(seg + 1)])
        m.grid(rows, 'paint'); rows = []
        for i in range(10):
            t = i / 9; a = t * math.pi * .62; q = [.16, .55, .98][i] if i < 3 else math.cos((i - 2) / 7 * math.pi / 2); z = [h * .98, h * .96, h * .93][i] if i < 3 else h * .93 + w * .72 * math.sin((i - 2) / 7 * math.pi / 2)
            col = (.62, .50, .36) if i < 2 else (.50 + .12 * t, .135 + .10 * t, .06 + .05 * t)
            rows.append([m.vert((x + lx + w * q * math.cos(TAU * j / seg), y + ly + w * q * math.sin(TAU * j / seg), z), c=col) for j in range(seg + 1)])
        m.grid(rows, 'paint')
        for k in range(7):                                    # 白い点
            a, e = r.uniform(0, TAU), r.uniform(.35, 1.35); c = V((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), .72 * math.sin(e))); p = V((x + lx, y + ly, h * .93)) + c * w * 1.005; n = V((c.x, c.y, c.z * 1.9)).normalized(); u = n.cross(V((0, 0, 1))).normalized(); v = n.cross(u); s = w * r.uniform(.06, .12)
            o = m.vert(p + n * .002, c=(.86, .80, .68)); ring = [m.vert(p + (u * math.cos(TAU * j / 7) + v * math.sin(TAU * j / 7)) * s, c=(.82, .76, .64)) for j in range(7)]
            for j in range(7): m.face([o, ring[j], ring[(j + 1) % 7]], 'paint')
    return m.make()


# ---------- 風車 ----------
@model
def mill():
    """風車小屋。羽根(mill_sail)の軸は (0,-1.75,8.1)"""
    m = Mesh('mill'); seg = 32
    rows = [[m.vert((r * math.cos(TAU * j / seg), r * math.sin(TAU * j / seg), z), (j / seg * 9, z / 1.1), (.75 + .25 * sm(-1, 2, z), .6 * sm(1.6, -.2, z), .5 + .5 * n3(j, z, 0, .7))) for j in range(seg + 1)] for r, z in ((2.6, -1.5), (2.5, 0), (2.38, 1), (2.22, 2.4))]; m.grid(rows, 'rock')
    rows = [[m.vert((r * math.cos(TAU * j / seg), r * math.sin(TAU * j / seg), z), (j / seg * 14, z / 1.4), (.9, 0, .5 + .5 * n3(j, 0, 0, 5.3))) for j in range(seg + 1)] for r, z in ((2.42, 2.36), (2.42, 2.46), (2.2, 2.55), (1.95, 4.6), (1.7, 6.7), (1.78, 6.75), (1.78, 6.95))]; m.grid(rows, 'plank')
    rows = [[m.vert((r * math.cos(TAU * j / seg), r * 1.1 * math.sin(TAU * j / seg), z), (j / seg * 12, z / 1.2), (.52, .1, .5 + .5 * n3(j, 3, 0, 5.3))) for j in range(seg + 1)] for r, z in ((1.75, 6.9), (2.02, 6.92), (1.85, 7.8), (1.35, 8.7), (.6, 9.3), (0, 9.45))]; m.grid(rows, 'plank')
    box(m, V((0, -2.36, 1.0)), (1.0, .16, 2.0), 'plank', .03, Matrix.Rotation(.05, 3, 'X'), seed=3); 
    for z, w, y in ((4.0, .62, -2.0), (5.9, .5, -1.80)):
        box(m, V((0, y - .03, z)), (w + .18, .12, w + .22), 'plank', .02, seed=z, tile=.5); box(m, V((0, y - .085, z)), (w, .06, w + .04), 'glow', 0, wear=0)
        box(m, V((0, y - .12, z)), (.05, .04, w), 'plank', 0, wear=0); box(m, V((0, y - .12, z)), (w, .04, .05), 'plank', 0, wear=0)
    m.tube([V((0, -.8, 8.1)), V((0, -2.0, 8.1))], [.16, .13], 'plank', seg=10); return m.make()


@model
def mill_sail():
    m = Mesh('mill_sail')
    m.tube([V((0, .12, 0)), V((0, -.18, 0))], [.24, .2], 'plank', seg=12)
    for k in range(4):
        R = Matrix.Rotation(TAU * k / 4, 3, 'Y'); o = Mesh('t')
        box(o, V((0, 0, 2.3)), (.11, .09, 4.7), 'plank', 0, wear=0)
        for x in (.16, .84): box(o, V((x, .02, 2.75)), (.05, .05, 3.7), 'plank', 0, wear=0)
        for i in range(10): box(o, V((.45, .02, .95 + i * .40)), (.92, .045, .05), 'plank', 0, wear=0)
        rows = [[o.vert((x, .05 + .03 * math.sin(z * 2 + x), z), (x, z), (.86, .80, .66)) for x in (.18, .5, .82)] for z in np.linspace(.98, 4.52, 6)]; o.grid(rows, 'cloth')
        m.add(o, R.to_4x4())
    return m.make()


# ---------- 木 ----------
def leafy(m, blobs, cards, size, rnd, core=True, dense=1.):
    """葉のかたまり。blobs: [(中心, 半径xyz)]。板は外を向いた面に散らし、光の当たり方はかたまり全体の丸みに合わせる"""
    mid = sum((c for c, _ in blobs), V((0, 0, 0))) / len(blobs); lo = min(c.z - s.z for c, s in blobs); hi = max(c.z + s.z for c, s in blobs); area = [s.x * s.y + s.x * s.z + s.y * s.z for _, s in blobs]; tot = sum(area)
    inside = lambda p, k: any(k != i and (V(((p.x - c.x) / s.x, (p.y - c.y) / s.y, (p.z - c.z) / s.z))).length < .80 for i, (c, s) in enumerate(blobs))
    for k, (c, s) in enumerate(blobs):
        n = max(5, round(cards * area[k] / tot)); hue = rnd.uniform(-.06, .06)
        if core:                                              # すき間から向こうが見えないようにする暗い芯
            b = bmesh.new(); bmesh.ops.create_icosphere(b, subdivisions=1 if cards <= 100 else 2, radius=1)
            at = len(m.v)
            for v in b.verts: d = v.co.normalized(); m.vert(c + V((d.x * s.x, d.y * s.y, d.z * s.z)) * (.68 + .10 * n3(d.x + k, d.y, d.z, 2)), (.5, .5), (.30, .40, .16), (d + (c - mid).normalized() * .6 + V((0, 0, .3))).normalized())
            for f in b.faces: m.face([at + v.index for v in f.verts], 'core')
            b.free()
        made = tries = 0
        while made < n and tries < n * 6:
            tries += 1; z = 1 - 2 * (made + .5) / n; t = made * 2.39996 + rnd.uniform(-.5, .5); q = math.sqrt(max(0, 1 - z * z)); d = V((q * math.cos(t), q * math.sin(t), z)); p = c + V((d.x * s.x, d.y * s.y, d.z * s.z)) * rnd.uniform(.80, 1.02)
            if inside(p, k): made += 1; continue
            made += 1
            face = (d + V((rnd.gauss(0, .42), rnd.gauss(0, .42), rnd.gauss(0, .42) + .12))).normalized(); u = face.cross(V((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1)))).normalized(); w = face.cross(u); e = size * rnd.uniform(.75, 1.2) / 2
            nor = (d * .75 + (p - mid).normalized() * .55 + V((0, 0, .22))).normalized(); h = (p.z - lo) / (hi - lo); ao = .50 + .30 * h + .22 * (d.z * .5 + .5); tone = 1 + rnd.uniform(-.10, .10) + hue
            col = (ao * tone * (1.0 + .10 * h), ao * (1.0 + .02 * h), ao * tone * (.96 - .06 * h))
            ids = [m.vert(p + u * a * e + w * b * e - face * (.16 * e if a * b > 0 else -.02 * e), ((a + 1) / 2, (b + 1) / 2), col, nor) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; m.face(ids, 'leaf')


def tree(name, seed, height, trunk, limbs, spread, cards, size, puff, base=.32, seg=14, lean=.25, low=None, flat=.72):
    m = Mesh(name); r = random.Random(seed); pts = []; rad = []; N = 9; H = height * .66
    ph = r.uniform(0, TAU)
    for i in range(N + 1):
        t = i / N; pts.append(V((lean * math.sin(t * 2.6 + ph) * t * height * .14, lean * math.cos(t * 2.1 + ph) * t * height * .14, -.3 + (H + .3) * t))); rad.append(trunk * ((1 - t) ** .75 * .82 + .12) * (1 + .75 * math.exp(-t * 11)))
    roots = r.randint(4, 6)
    m.tube(pts, rad, 'bark', seg=seg, tile=.8, bump=.22, moss=.55, flare=lambda i, t: [.55, .22, .05][i] * max(-.2, math.sin(roots * t + seed)) if i < 3 else 0)
    def at(t): t *= N; i = min(N - 1, int(t)); return pts[i].lerp(pts[i + 1], t - i), rad[i] + (rad[i + 1] - rad[i]) * (t - i)
    blobs = [(pts[-1] + V((0, 0, puff * .45)), V((puff * 1.05, puff * 1.05, puff * .8)))]
    for k in range(limbs):
        t = base + (1 - base) * (k + .3) / limbs * .92; o, q = at(t); a = k * 2.39996 + r.uniform(-.35, .35) + ph; L = spread * (1.08 - .55 * (t - base) / (1 - base)) * r.uniform(.85, 1.12); up = .35 + .55 * t + r.uniform(-.1, .1)
        d = V((math.cos(a), math.sin(a), up)).normalized(); side = V((-math.sin(a), math.cos(a), 0)); w = r.uniform(-.18, .18) * L
        P = [o - d * q * .4] + [o + d * L * s + side * w * math.sin(s * 3) + V((0, 0, .16 * L * s * s)) for s in (.18, .4, .64, .88)]
        m.tube(P, [q * .66, q * .50, q * .36, q * .24, q * .12], 'bark', seg=max(6, seg - 5), tile=.6, bump=.2, moss=.35, cap=False)
        s = puff * r.uniform(.78, 1.08); blobs.append((P[-1] + V((0, 0, s * .22)), V((s * 1.05, s * 1.05, s * flat))))
        for j in range(1 if limbs < 8 else 2):                # 途中の小枝
            b0 = P[2 + j]; aa = a + (1 if (k + j) % 2 else -1) * r.uniform(.6, 1.0); dd = V((math.cos(aa), math.sin(aa), .55)).normalized(); LL = L * r.uniform(.34, .48); e = b0 + dd * LL
            m.tube([b0, b0 + dd * LL * .5 + V((0, 0, .03 * L)), e], [q * .26, q * .18, q * .08], 'bark', seg=6, tile=.5, bump=.1, cap=False); s2 = puff * r.uniform(.6, .85); blobs.append((e + V((0, 0, s2 * .2)), V((s2, s2, s2 * flat))))
    leafy(m, blobs, cards, size, r); return m.make()


@model
def oak(): return tree('oak', 4, 9.4, .62, 10, 4.7, 4300, .80, 1.62, base=.36, seg=22, lean=.5)
@model
def tree_a(): return tree('tree_a', 9, 7.6, .34, 8, 2.7, 1900, .82, 1.36, seg=12)
@model
def tree_b(): return tree('tree_b', 17, 6.4, .30, 7, 2.5, 1650, .80, 1.30, base=.28, seg=11)
@model
def tree_c(): return tree('tree_c', 31, 9.0, .32, 9, 2.1, 1800, .82, 1.24, base=.26, seg=11, flat=.85)


def far(name, seed, h, w, cards):
    """遠くの森の木。幹と、大きな葉の板"""
    m = Mesh(name); r = random.Random(seed); m.tube([V((0, 0, -.6)), V((.1, 0, h * .5))], [.30, .16], 'bark', seg=6, cap=False); b = [(V((0, 0, h * .66)), V((w, w, h * .32)))]
    for k in range(5): a = k * 1.257 + r.uniform(-.3, .3); s = w * r.uniform(.55, .74); b.append((V((math.cos(a) * w * .62, math.sin(a) * w * .62, h * r.uniform(.42, .64))), V((s, s, s * .85))))
    leafy(m, b, cards, 1.65, r); return m.make()


@model
def far_a(): return far('far_a', 2, 7.5, 2.2, 95)
@model
def far_b(): return far('far_b', 6, 9.0, 2.0, 95)


@model
def bush():
    m = Mesh('bush'); r = random.Random(12); leafy(m, [(V((0, 0, .32)), V((.62, .58, .46))), (V((.52, .15, .22)), V((.42, .42, .34))), (V((-.45, .22, .20)), V((.44, .4, .32))), (V((.05, -.42, .16)), V((.42, .36, .28)))], 300, .40, r); return m.make()


# ---------- 草花。色は頂点の色 ----------
def blade(m, p, d, L, w, col, tip, bend=.4, seg=3, twist=0, mat='petal'):
    d = V((d.x, d.y, 0)).normalized() if d.length else V((1, 0, 0)); s = V((-d.y, d.x, 0)); prev = None
    for i in range(seg + 1):
        t = i / seg; c = p + d * L * bend * t * t + V((0, 0, L * (t - .28 * bend * t * t))); k = w * (1 - t) ** .7 * (.7 + .8 * t * (1 - t) * 2); q = [a + (b - a) * t for a, b in zip(col, tip)]; n = (V((0, 0, 1)) - d * .3).normalized()
        row = [m.vert(c - s * k, (0, t), q, n), m.vert(c + s * k, (1, t), q, n)] if i < seg else [m.vert(c, (.5, 1), q, n)]
        if prev: m.face([prev[0], prev[1], row[-1], row[0]] if len(row) > 1 else [prev[0], prev[1], row[0]], mat)
        prev = row


def bloom(m, p, face, R, petals, col, tip, mid, cup=.25, wide=.42, mat='petal', heart=True):
    n = face.normalized(); u = n.cross(V((.2, .9, .1))).normalized(); v = n.cross(u); a0 = random.random() * 6
    for k in range(petals):
        t = a0 + TAU * k / petals; d = u * math.cos(t) + v * math.sin(t); s = n.cross(d); w = R * wide
        P = [(p + d * R * .10, col), (p + d * R * .62 + s * w + n * R * cup * .55, tip), (p + d * R + n * R * cup, tip), (p + d * R * .62 - s * w + n * R * cup * .55, tip)]
        m.face([m.vert(q, (0, 0), c, (n + V((0, 0, .5)) + d * .25).normalized()) for q, c in P], mat)
    if not heart: return
    c = m.vert(p + n * R * .20, (0, 0), [min(1, x * 1.15) for x in mid], n); ring = [m.vert(p + (u * math.cos(TAU * j / 6) + v * math.sin(TAU * j / 6)) * R * .27 + n * R * .06, (0, 0), [x * .82 for x in mid], n) for j in range(6)]
    for j in range(6): m.face([c, ring[j], ring[(j + 1) % 6]], mat)


GREEN, LIME = (.075, .15, .03), (.24, .38, .085)

def clump(name, seed, heads, make, leaves=9, L=.17, R=.20):
    m = Mesh(name); r = random.Random(seed); random.seed(seed)
    for k in range(leaves): a = r.uniform(0, TAU); q = r.uniform(0, R * .8); blade(m, V((math.cos(a) * q, math.sin(a) * q, -.02)), V((math.cos(a), math.sin(a), 0)), L * r.uniform(.7, 1.25), .013, GREEN, LIME, r.uniform(.4, 1.1))
    for k in range(heads):
        a = k * 2.4 + r.uniform(-.4, .4); q = R * math.sqrt((k + .4) / heads); p = V((math.cos(a) * q * .7, math.sin(a) * q * .7, -.02)); h = r.uniform(.17, .29); e = V((math.cos(a) * q, math.sin(a) * q, h)); s = V((-math.sin(a), math.cos(a), 0)) * .0032
        rows = [[m.vert(x - s, (0, y), GREEN, (0, 0, 1)), m.vert(x + s, (0, y), GREEN, (0, 0, 1))] for x, y in ((p, 0), (p.lerp(e, .5) + V((0, 0, .02)), .5), (e, 1))]; m.grid(rows, 'petal')
        make(m, r, e, V((math.cos(a) * .5, math.sin(a) * .5, 1)), k)
    return m.make()


@model
def daisy(): return clump('daisy', 3, 8, lambda m, r, p, d, k: bloom(m, p, d, r.uniform(.034, .046), 9, (.80, .78, .66), (.93, .92, .87), (.86, .52, .06), .16, .20))
@model
def anemone(): return clump('anemone', 8, 7, lambda m, r, p, d, k: bloom(m, p, d, r.uniform(.036, .050), 6, (.86, .62, .60), (.93, .76, .74) if k % 3 else (.94, .90, .80), (.80, .62, .16), .42, .40))
@model
def butter(): return clump('butter', 5, 9, lambda m, r, p, d, k: bloom(m, p, d, r.uniform(.024, .034), 5, (.86, .62, .08), (.93, .80, .26), (.80, .46, .05), .45, .42), L=.14)
def _bell(m, r, p, d, k):
    for i in range(8): t = i / 7; a = i * 2.4; o = p + V((math.cos(a) * .030 * (1.15 - t), math.sin(a) * .030 * (1.15 - t), -.06 + .12 * t)); c = r.uniform(.85, 1.15); bloom(m, o, V((math.cos(a), math.sin(a), .5)), .024 * (1.2 - .5 * t), 4, (.16 * c, .15 * c, .50 * c), (.33 * c, .34 * c, .82 * c), (.80, .78, .70), .35, .46, heart=False)
@model
def bluebell(): return clump('bluebell', 21, 6, _bell, leaves=11, L=.22)


@model
def fern():
    m = Mesh('fern'); r = random.Random(4)
    for k in range(9):
        a = k * TAU / 9 + r.uniform(-.2, .2); L = r.uniform(.42, .60); d = V((math.cos(a), math.sin(a), 0)); s = V((-d.y, d.x, 0)); prev = None
        for i in range(12):
            t = i / 11; p = d * L * (.15 + .85 * t) * t ** .35 + V((0, 0, L * (1.15 * t - .95 * t * t))); w = L * .24 * math.sin(math.pi * min(1, .12 + t * .88)) ** .8 * (1 - .35 * t)
            col = [x * (.7 + .5 * t) for x in (.10, .20, .045)]; tip = [x * (.8 + .4 * t) for x in (.20, .34, .08)]
            for e in (-1, 1): q = p + d * L * .07; m.face([m.vert(p, (0, t), col, (0, 0, 1)), m.vert(p + s * e * w + d * w * .35 - V((0, 0, w * .22)), (0, t), tip, (0, 0, 1)), m.vert(q, (0, t), col, (0, 0, 1))], 'petal')
    return m.make()


@model
def ivy():
    """舞台の縁から垂れるツタ。壁は y=0 の面、手前が -y"""
    m = Mesh('ivy'); r = random.Random(9)
    for k in range(7):
        x = -.42 + .14 * k + r.uniform(-.03, .03); L = r.uniform(.22, .72); n = int(L / .036); y = -.02
        for i in range(-3, n):
            z = .035 - max(0, i) * L / n; yy = y + (.10 * (-i) if i < 0 else 0) - .012 * math.sin(i * .9); xx = x + .035 * math.sin(i * .55 + k); e = (1 if i % 2 else -1); s = r.uniform(.030, .050) * (1.1 - .45 * max(0, i) / n)
            o = V((xx, yy - .012, z)); a = r.uniform(-.7, .7) + e * .9; d = V((math.sin(a), 0, -math.cos(a))) if i >= 0 else V((math.sin(a), -math.cos(a), .15)).normalized(); f = V((0, -1, .35)).normalized() if i >= 0 else V((0, -.2, 1)); u = d.cross(f).normalized(); c = r.uniform(.75, 1.3); G = [v * c for v in (.095, .19, .045)]; B = [v * c for v in (.17, .30, .075)]
            P = [(o, G), (o + d * s * .35 + u * s * .72 + f * s * .15, B), (o + d * s * 1.25, B), (o + d * s * .35 - u * s * .72 + f * s * .15, B)]; m.face([m.vert(q, (0, .15), cc, f) for q, cc in P], 'petal')
    return m.make()


@model
def grass():
    """草の束。根もとは暗く先は明るい。色は地面に合わせてThree.jsで付ける"""
    m = Mesh('grass'); r = random.Random(2)
    for k in range(7): a = k * 2.4 + r.uniform(-.4, .4); q = .055 * math.sqrt(k + .3) / 1.6; blade(m, V((math.cos(a) * q, math.sin(a) * q, 0)), V((math.cos(a), math.sin(a), 0)), r.uniform(.11, .20), .0085, (.45,) * 3, (1.1,) * 3, r.uniform(.35, 1.0), seg=2, mat='grass')
    return m.make()


bpy.ops.wm.read_factory_settings(use_empty=True)
view = argv[argv.index('--view') + 1].split(',') if '--view' in argv else None
objs = [OBJ[k]() for k in (view or OBJ)]
for o in objs: o.data.calc_loop_triangles(); print('INFO', o.name, len(o.data.loop_triangles), [m.name for m in o.data.materials])
if view is None:
    bpy.ops.object.select_all(action='SELECT')
    p = os.path.join(ROOT, 'public/assets/models/meadow.glb')
    bpy.ops.export_scene.gltf(filepath=p, export_format='GLB', use_selection=True, export_yup=True, export_image_format='NONE', export_animations=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True)
    print('INFO glb', os.path.getsize(p) // 1024, 'KB')
