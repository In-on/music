"""音楽室の窓の外の景色。学校のグラウンドと町と山を作って描画し、計算した雲の空と重ねる。

blender -b -P blender/view_land.py      → work/land.exr と work/land_far.exr
python blender/view_land.py             → 空を描いて重ね、textures/{hi,lo}/vista_c.webp
"""
import os
import sys
from math import cos, pi, radians, sin

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.path.join(HERE, 'work')
W, H = 3072, 1536                                       # 窓の外の絵は 28m × 14m
UP = .50                                               # 下から見た地平線の高さ(割合)
SUN = np.array([-.66, -.30, .62])                       # 太陽のある方(カメラは +y を見る)
SPAN = 28 / 13.4                                        # 絵の横幅 ÷ 部屋のまん中から絵までの遠さ


def noise2(x, y, seed):
    """なめらかな乱数の面(-1〜1)"""
    r = np.random.default_rng(seed).random((256, 256)) * 2 - 1
    xi, yi = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - xi, y - yi
    fx, fy = fx ** 3 * (fx * (fx * 6 - 15) + 10), fy ** 3 * (fy * (fy * 6 - 15) + 10)
    g = lambda a, b: r[(yi + b) % 256, (xi + a) % 256]
    return (g(0, 0) * (1 - fx) + g(1, 0) * fx) * (1 - fy) + (g(0, 1) * (1 - fx) + g(1, 1) * fx) * fy


def fbm(x, y, seed, k=6, gain=.5):
    return sum(noise2(x * 2 ** i + i * 17.3, y * 2 ** i + i * 9.1, seed + i) * gain ** i for i in range(k))


def land():
    import bpy
    rnd = np.random.default_rng(4)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene

    def mat(name, col, rough=.9, **k):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        p = m.node_tree.nodes['Principled BSDF']
        p.inputs['Base Color'].default_value = (*col, 1)
        p.inputs['Roughness'].default_value = rough
        for a, v in k.items():
            p.inputs[a].default_value = v
        return m

    def obj(name, v, f, m, col=None, smooth=True):
        me = bpy.data.meshes.new(name)
        me.from_pydata(np.asarray(v).tolist(), [], f.tolist() if hasattr(f, 'tolist') else f)
        if col is not None:
            a = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
            a.data.foreach_set('color', np.concatenate([col, np.ones((len(col), 1))], 1).ravel().astype(np.float32))
            nt = m.node_tree
            if not nt.nodes.get('C'):
                n = nt.nodes.new('ShaderNodeVertexColor')
                n.name, n.layer_name = 'C', 'c'
                nt.links.new(n.outputs[0], nt.nodes['Principled BSDF'].inputs['Base Color'])
                if nt.nodes.get('T'):
                    nt.links.new(n.outputs[0], nt.nodes['T'].inputs[0])
        if smooth:
            me.shade_smooth()
        me.materials.append(m)
        o = bpy.data.objects.new(name, me)
        return o

    put = sc.collection.objects.link
    # ---- 地面。手前は校庭(高さ G の平ら)、奥に町、その向こうに丘と山 ----
    G, FY, FAR = -12.5, 92, 152                          # 校庭の高さ、トラックのまん中、奥のふち

    def height(x, y):
        h = G + np.clip((y - 430) / 380, 0, 1) ** 1.3 * (38 + 31 * fbm(x / 260 + 3, y / 300, 21, 5))
        side = np.clip((np.abs(x + 10) - .70 * y - 110) / 160, 0, 1)
        return h + side * (11 + 7 * fbm(x / 110, y / 110, 33, 4))
    t = np.linspace(0, 1, 420)
    ys = 6 + 1300 * t ** 2.3
    us = np.linspace(-1.6, 1.6, 420)
    Yg, Ug = np.meshgrid(ys, us, indexing='ij')
    Xg = Ug * (Yg + 20)
    Z = height(Xg, Yg)
    i = (np.arange(419)[:, None] * 420 + np.arange(419)).ravel()
    F = np.stack([i, i + 1, i + 421, i + 420], 1)
    tone = .5 + .5 * np.clip(fbm(Xg / 26, Yg / 26, 41, 5), -1, 1)
    c = np.array((.085, .20, .030)) * (1 - tone[..., None]) + np.array((.20, .32, .055)) * tone[..., None]
    wood = np.clip((Yg - 440) / 60, 0, 1)[..., None]       # 山は森の色
    c = c * (1 - wood) + np.array((.045, .115, .022)) * (.8 + .5 * tone[..., None]) * wood
    put(obj('ground', np.stack([Xg, Yg, Z], -1).reshape(-1, 3), F, mat('ground', (1, 1, 1)), c.reshape(-1, 3)))

    # 校庭の土。踏みならしたむらをつける
    gx, gy = np.meshgrid(np.linspace(-118, 118, 420), np.linspace(20, FAR - 3, 260))
    k = .5 + .5 * np.clip(fbm(gx / 15, gy / 9, 61, 6), -1, 1)
    k = np.clip(k + np.random.default_rng(9).normal(0, .10, k.shape), 0, 1)
    c = np.array((.36, .235, .115)) * (1 - k[..., None]) + np.array((.53, .375, .20)) * k[..., None]
    i = (np.arange(259)[:, None] * 420 + np.arange(419)).ravel()
    put(obj('soil', np.stack([gx, gy, np.full_like(gx, G + .05)], -1).reshape(-1, 3), np.stack([i, i + 1, i + 421, i + 420], 1), mat('soil', (1, 1, 1), 1), c.reshape(-1, 3)))

    class Bag:
        def __init__(self):
            self.v, self.f = [], []

        def add(self, v, f):
            n = len(self.v)
            self.v += [tuple(float(a) for a in q) for q in v]
            self.f += [tuple(a + n for a in q) for q in f]

        def box(self, x0, x1, y0, y1, z0, z1):
            self.add([(x, y, z) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)], [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)])

        def line(self, pts, w, z, closed=False):
            P = [np.array(q, float) for q in pts]
            m, out = len(P), []
            for j in range(m):
                a, b = P[(j - 1) % m if closed else max(0, j - 1)], P[(j + 1) % m if closed else min(m - 1, j + 1)]
                d = (b - a) / (np.linalg.norm(b - a) + 1e-9)
                s = np.array((-d[1], d[0])) * w / 2
                out += [(*(P[j] + s), z), (*(P[j] - s), z)]
            self.add(out, [(2 * j, 2 * j + 1, (2 * j + 3) % (2 * m), (2 * j + 2) % (2 * m)) for j in range(m if closed else m - 1)])

        def pipe(self, a, b, r, seg=8):
            a, b = np.array(a, float), np.array(b, float)
            d = (b - a) / np.linalg.norm(b - a)
            u = np.cross(d, (0, 0, 1) if abs(d[2]) < .9 else (1, 0, 0))
            u /= np.linalg.norm(u)
            w = np.cross(d, u)
            self.add([e + r * (cos(2 * pi * s / seg) * u + sin(2 * pi * s / seg) * w) for e in (a, b) for s in range(seg)], [(s, (s + 1) % seg, seg + (s + 1) % seg, seg + s) for s in range(seg)])
    white, green, blue, roofs = Bag(), Bag(), Bag(), [Bag() for _ in range(6)]
    # 白線: トラック6レーンと、サッカーのコート
    for n in range(7):
        r = 31 + n * 1.5
        oval = [(40 + r * cos(a), FY + .80 * r * sin(a)) for a in np.linspace(-pi / 2, pi / 2, 40)] + [(-40 + r * cos(a), FY + .80 * r * sin(a)) for a in np.linspace(pi / 2, 3 * pi / 2, 40)]
        white.line(oval, .26, G + .09, True)
    for y in (FY - 31.5, ):
        for x in (-28, 30):
            white.line([(x, FY - .80 * 31), (x, FY - .80 * 40)], .30, G + .09)
    cx, cy = 41, 19
    white.line([(-cx, FY - cy), (cx, FY - cy), (cx, FY + cy), (-cx, FY + cy)], .26, G + .09, True)
    white.line([(0, FY - cy), (0, FY + cy)], .26, G + .09)
    white.line([(7.5 * cos(a), FY + 7.5 * sin(a)) for a in np.linspace(0, 2 * pi, 49)[:-1]], .26, G + .09, True)
    for s in (-1, 1):
        white.line([(s * cx, FY - 11), (s * (cx - 11), FY - 11), (s * (cx - 11), FY + 11), (s * cx, FY + 11)], .26, G + .09)
        x = s * (cx + .3)                                # ゴールと網
        for y in (FY - 3.7, FY + 3.7):
            white.pipe((x, y, G), (x, y, G + 2.6), .11)
            white.pipe((x, y, G + 2.6), (x + s * 2, y, G), .05)
        white.pipe((x, FY - 3.7, G + 2.6), (x, FY + 3.7, G + 2.6), .11)
        for j in range(16):
            y = FY - 3.7 + 7.4 * j / 15
            white.pipe((x, y, G + 2.6), (x + s * 2, y, G), .018, 4)
        for j in range(7):
            white.pipe((x + s * 2 * j / 6, FY - 3.7, G + 2.6 * (1 - j / 6)), (x + s * 2 * j / 6, FY + 3.7, G + 2.6 * (1 - j / 6)), .018, 4)
    # 奥の高いネットと、ふちの低い植えこみ
    for j in range(29):
        x = -112 + j * 8
        green.pipe((x, FAR, G), (x, FAR, G + 9), .12)
    for z in (.3, 4.6, 9):
        green.pipe((-112, FAR, G + z), (112, FAR, G + z), .05, 5)
    net = mat('net', (.05, .22, .12), .8, Alpha=.20)
    put(obj('net', [(-112, FAR, G), (112, FAR, G), (112, FAR, G + 9), (-112, FAR, G + 9)], [(0, 1, 2, 3)], net, smooth=False))
    # 鉄棒、朝礼台、体育倉庫、野球のバックネット
    for j in range(5):
        x, h = -74 + j * 2.6, 1.5 + .28 * min(j, 4)
        blue.pipe((x, 118, G), (x, 118, G + h), .07)
        blue.pipe((x + 2.6, 118, G), (x + 2.6, 118, G + h), .07)
        white.pipe((x, 118, G + h), (x + 2.6, 118, G + h), .05)
    white.box(-3, 3, 50, 53, G, G + 1.2)
    white.box(66, 80, 132, 139, G, G + 3.6)
    roofs[1].box(65.3, 80.7, 131.3, 139.7, G + 3.6, G + 4.0)
    blue.box(68, 71.4, 131.9, 132.05, G, G + 2.9)
    blue.box(74, 77.4, 131.9, 132.05, G, G + 2.9)
    for j in range(7):
        a = radians(25 + j * 130 / 6)
        green.pipe((-92 + 15 * cos(a), 124 + 15 * sin(a), G), (-92 + 15 * cos(a), 124 + 15 * sin(a), G + 7), .12)
    # 右手前にプール
    white.box(70, 108, 52, 76, G, G + .8)
    pool = mat('pool', (.03, .36, .52), .05)
    put(obj('pool', [(74, 55.5, G + .84), (104, 55.5, G + .84), (104, 72.5, G + .84), (74, 72.5, G + .84)], [(0, 1, 2, 3)], pool, smooth=False))
    for j in range(1, 6):
        white.line([(74, 55.5 + j * 17 / 6), (104, 55.5 + j * 17 / 6)], .22, G + .88)
    # 町の家。三角屋根
    walls, glass = Bag(), Bag()
    for _ in range(620):
        y = 176 + 300 * rnd.random() ** 1.1
        x = rnd.uniform(-1.05, 1.05) * (y + 30)
        w, d, h = rnd.uniform(7, 12), rnd.uniform(7, 11), rnd.choice((3.4, 5.8, 5.8, 6.2))
        z = float(height(np.array([x]), np.array([y]))[0])
        if rnd.random() < .05:
            n = rnd.integers(4, 7)
            walls.box(x - 9, x + 9, y, y + 10, z, z + n * 3 + 1.2)
            walls.box(x - 3, x + 1, y + 3, y + 7, z + n * 3, z + n * 3 + 3.4)
            for e in range(n):
                walls.box(x - 9.2, x + 9.2, y - .9, y, z + e * 3 + .1, z + e * 3 + 1.0)
                for u in range(6):
                    glass.box(x - 8.5 + u * 2.95, x - 6.3 + u * 2.95, y - .05, y + .1, z + e * 3 + 1.0, z + e * 3 + 2.7)
            continue
        walls.box(x - w / 2, x + w / 2, y, y + d, z - 1, z + h)
        for u in (-.28, .22):
            for e in range(1 + (h > 5)):
                glass.box(x + w * u - .8, x + w * u + .8, y - .05, y + .1, z + .9 + e * 2.8, z + 2.1 + e * 2.8)
        q, e = roofs[rnd.integers(6)], .6
        if rnd.random() < .5:
            q.add([(x - w / 2 - e, y - e, z + h), (x + w / 2 + e, y - e, z + h), (x + w / 2 + e, y + d + e, z + h), (x - w / 2 - e, y + d + e, z + h), (x - w / 2 - e, y + d / 2, z + h + 2.6), (x + w / 2 + e, y + d / 2, z + h + 2.6)], [(0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5)])
        else:
            q.add([(x - w / 2 - e, y - e, z + h), (x + w / 2 + e, y - e, z + h), (x + w / 2 + e, y + d + e, z + h), (x - w / 2 - e, y + d + e, z + h), (x, y - e, z + h + 2.8), (x, y + d + e, z + h + 2.8)], [(0, 4, 5, 3), (1, 2, 5, 4), (0, 1, 4), (2, 3, 5)])
    for nm, b_, col in [('white', white, (.86, .86, .84)), ('green', green, (.06, .24, .13)), ('blue', blue, (.07, .22, .50)), ('walls', walls, (.66, .61, .52)), ('glass', glass, (.06, .11, .17))] + [(f'roof{j}', r, q) for j, (r, q) in enumerate(zip(roofs, ((.13, .16, .21), (.36, .12, .07), (.20, .22, .25), (.10, .20, .36), (.27, .15, .09), (.16, .24, .20))))]:
        put(obj(nm, b_.v, b_.f, mat(nm, col, .6), smooth=False))

    # ---- 遠くの山なみ ----
    for k, (dist, top, seed, col) in enumerate(((1500, 150, 5, (.055, .12, .055)), (2500, 330, 8, (.07, .12, .10)), (4300, 640, 15, (.10, .14, .17)))):
        a = np.linspace(-1.45, 1.45, 700)
        r = np.linspace(0, 1, 70)
        A, Rr = np.meshgrid(a, r)
        X = A * dist * 1.05
        ridge = 1 - np.abs(fbm(A * 3.1 + seed, A * 0 + seed, seed, 6, .5))
        rough = 1 - np.abs(fbm(A * 9 + seed, Rr * 2.2, seed + 50, 6, .55))
        Zm = -20 + (top * (.50 + .62 * (ridge - .5)) * (1 - .0 * A)) * np.sin(Rr * pi / 2) ** 1.25 * (.78 + .26 * rough)
        Ym = dist + Rr * dist * .30
        i = (np.arange(69)[:, None] * 700 + np.arange(699)).ravel()
        put(obj(f'mount{k}', np.stack([X, Ym, Zm], -1).reshape(-1, 3), np.stack([i, i + 1, i + 701, i + 700], 1), mat(f'mount{k}', col)))

    # ---- 木。枝先ごとの葉のかたまりに、葉を1枚ずつ付ける ----
    bark = mat('bark', (.11, .070, .045))
    leaf = mat('leaf', (1, 1, 1), .55)
    nt = leaf.node_tree
    tr, mx = nt.nodes.new('ShaderNodeBsdfTranslucent'), nt.nodes.new('ShaderNodeMixShader')
    tr.name = 'T'
    mx.inputs[0].default_value = .42
    nt.links.new(nt.nodes['Principled BSDF'].outputs[0], mx.inputs[1])
    nt.links.new(tr.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], nt.nodes['Material Output'].inputs[0])

    def tree(name, n, size, tint, seed, blobs=34):
        q = np.random.default_rng(seed)
        C = q.normal(0, 1, (blobs, 3))
        C /= np.linalg.norm(C, axis=1)[:, None]
        C *= q.uniform(.45, 1, (blobs, 1)) ** .6 * (2.5, 2.5, 2.1)
        C[:, 2] = np.abs(C[:, 2] + 1.0) - .6 + 4.4
        R_ = q.uniform(.75, 1.35, blobs) * (1.1 - .06 * (C[:, 2] - 4))
        k = q.integers(0, blobs, n)
        v = q.normal(0, 1, (n, 3))
        v /= np.linalg.norm(v, axis=1)[:, None]
        p = C[k] + v * R_[k][:, None] * q.uniform(.72, 1.05, (n, 1)) * (1, 1, .82)
        u = np.cross(v, q.normal(0, 1, (n, 3)))
        u /= np.linalg.norm(u, axis=1)[:, None]
        nn = v + q.normal(0, .55, (n, 3))
        w = np.cross(nn, u)
        w /= np.linalg.norm(w, axis=1)[:, None]
        s = size * q.uniform(.7, 1.3, (n, 1))
        V = np.stack([p - u * s, p + w * s * .55, p + u * s, p - w * s * .55], 1).reshape(-1, 3)
        col = np.array(tint) * q.uniform(.72, 1.28, (n, 1)) * (.80 + .10 * (p[:, 2:3] - 3))
        col[:, 0] *= q.uniform(.8, 1.35, n)
        o = obj(name, V, np.arange(n * 4).reshape(-1, 4), leaf, np.repeat(np.clip(col, 0, 1), 4, 0), smooth=False)
        seg, vs, fs = 9, [], []
        for path, r0, r1 in [([(0, 0, -.5), (.05, .03, 1.6), (0, 0, 3.6), (.1, 0, 5.2)], .26, .08)] + [([(0, 0, 1.9 + .3 * j), tuple((C[j] * .55 + (0, 0, 1.3)).tolist()), tuple(C[j].tolist())], .11, .03) for j in range(6)]:
            base = len(vs)
            for j, pt in enumerate(path):
                r = r0 + (r1 - r0) * j / (len(path) - 1)
                vs += [(pt[0] + r * cos(2 * pi * e / seg), pt[1] + r * sin(2 * pi * e / seg), pt[2]) for e in range(seg)]
            fs += [(base + j * seg + e, base + j * seg + (e + 1) % seg, base + (j + 1) * seg + (e + 1) % seg, base + (j + 1) * seg + e) for j in range(len(path) - 1) for e in range(seg)]
        return o.data, obj(name + 'b', vs, fs, bark).data
    near = [tree(f'near{i}', 42000, .078, c, 60 + i, 40) for i, c in enumerate(((.13, .27, .035), (.17, .32, .05), (.095, .22, .04)))]
    far = [tree(f'far{i}', 5200, .23, c, 80 + i) for i, c in enumerate(((.11, .24, .035), (.16, .29, .045), (.08, .19, .04), (.21, .31, .06)))]

    def plant(kinds, x, y, s, z=None):
        z = float(height(np.array([x]), np.array([y]))[0]) if z is None else z
        a = rnd.random() * 7
        for me in kinds[rnd.integers(len(kinds))]:
            o = bpy.data.objects.new('t', me)
            o.location, o.rotation_euler, o.scale = (x, y, z - .2), (0, 0, a), (s * rnd.uniform(.9, 1.1), s * rnd.uniform(.9, 1.1), s * rnd.uniform(.9, 1.15))
            put(o)
    # 校庭の奥と横の並木。手前の左右には、窓にかかる枝
    for j in range(38):
        plant(near if j % 3 else far, -128 + j * 7 + rnd.uniform(-1.4, 1.4), FAR + 7 + rnd.uniform(-1.5, 2.5), rnd.uniform(.95, 1.35), G)
    for s in (-1, 1):
        for j in range(15):
            plant(near, s * (122 + rnd.uniform(-2, 3)), 40 + j * 8, rnd.uniform(1.1, 1.5), G)
    for x, y, s in ((-36, 29, 1.36), (-44, 37, 1.5), (-27, 27, .98), (37, 30, 1.32), (46, 38, 1.5), (29, 27, .92), (-54, 47, 1.5), (57, 46, 1.35)):
        plant(near, x, y, s, G)
    for j in range(64):                                  # 手前の植えこみ
        plant(near, -50 + j * 1.6, 27.5 + rnd.uniform(-.3, .3), rnd.uniform(.40, .48), G - 1.35)
    for _ in range(9000):                                # 山の森
        y = 470 + 620 * rnd.random()
        plant(far, rnd.uniform(-1.25, 1.25) * (y + 20), y, rnd.uniform(1.3, 2.1))
    n = 0
    while n < 4200:
        y = 172 + 1000 * rnd.random() ** 1.05
        x = rnd.uniform(-1.3, 1.3) * (y + 20)
        if y < 480 and noise2(np.array([x / 30]), np.array([y / 30]), 77)[0] < .18 and rnd.random() < .86:
            continue
        plant(far, x, y, rnd.uniform(.8, 1.3) * (1 + max(0, y - 450) / 900))
        n += 1

    # ---- 光とカメラ ----
    l = bpy.data.lights.new('sun', 'SUN')
    l.energy, l.color, l.angle = 4.2, (1, .93, .80), radians(.8)
    o = bpy.data.objects.new('sun', l)
    from mathutils import Vector
    o.rotation_euler = Vector((-SUN).tolist()).to_track_quat('-Z', 'Y').to_euler()
    put(o)
    sc.world = bpy.data.worlds.new('w')
    sc.world.use_nodes = True
    nt = sc.world.node_tree
    bg = nt.nodes['Background']                          # 湖にうつる空。上が青く、下は白っぽい
    tc, sp, rp = nt.nodes.new('ShaderNodeTexCoord'), nt.nodes.new('ShaderNodeSeparateXYZ'), nt.nodes.new('ShaderNodeValToRGB')
    rp.color_ramp.elements[0].color, rp.color_ramp.elements[1].color = (.62, .80, .95, 1), (.10, .30, .78, 1)
    rp.color_ramp.elements[1].position = .6
    nt.links.new(tc.outputs['Generated'], sp.inputs[0])
    nt.links.new(sp.outputs[2], rp.inputs[0])
    nt.links.new(rp.outputs[0], bg.inputs[0])
    bg.inputs[1].default_value = .95
    cam = bpy.data.cameras.new('c')
    cam.sensor_width, cam.lens = 36, 36 / SPAN
    cam.shift_y = (.5 - UP) * H / W
    cam.clip_end = 9000
    o = bpy.data.objects.new('c', cam)
    o.rotation_euler = (radians(90), 0, 0)
    put(o)
    sc.camera = o
    import school as K
    K.cycles(int(os.environ.get('SPP', 96)))
    sc.cycles.transparent_max_bounces = 8
    k = float(os.environ.get('K', 1))
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = int(W * k), int(H * k), 100
    sc.render.film_transparent = True
    sc.render.image_settings.file_format, sc.render.image_settings.color_mode, sc.render.image_settings.color_depth = 'OPEN_EXR', 'RGBA', '16'
    sc.render.filepath = os.path.join(WORK, 'land.exr')
    bpy.ops.render.render(write_still=True)
    # 遠さの絵(かすみに使う)
    m = bpy.data.materials.new('far')
    m.use_nodes = True
    nt = m.node_tree
    e, d, v = nt.nodes.new('ShaderNodeEmission'), nt.nodes.new('ShaderNodeCameraData'), nt.nodes.new('ShaderNodeMath')
    v.operation, v.inputs[1].default_value = 'DIVIDE', 1000
    nt.links.new(d.outputs['View Distance'], v.inputs[0])
    nt.links.new(v.outputs[0], e.inputs[0])
    nt.links.new(e.outputs[0], nt.nodes['Material Output'].inputs[0])
    bpy.context.view_layer.material_override = m
    sc.cycles.samples, sc.cycles.use_denoising = 12, False
    sc.render.filepath = os.path.join(WORK, 'land_far.exr')
    bpy.ops.render.render(write_still=True)
    for f in ('land', 'land_far'):
        im = bpy.data.images.load(os.path.join(WORK, f + '.exr'))
        px = np.empty(im.size[0] * im.size[1] * 4, np.float32)
        im.pixels.foreach_get(px)
        np.save(os.path.join(WORK, f + '.npy'), px.reshape(im.size[1], im.size[0], 4)[::-1].astype(np.float16))
    print('LAND OK')


def clouds(w, h):
    """入道雲。底が平らで上がもこもこした形に、日の当たる側からの光を通して陰をつける"""
    X, Y = np.meshgrid(np.arange(w) / h, 1 - (np.arange(h) + .5) / h)          # Y は下が0
    wx, wy = fbm(X * 4, Y * 4, 101, 3) * .012, fbm(X * 4 + 7, Y * 4, 131, 3) * .012
    hump = lambda f, s, k=7, g=.5: sum(np.abs(noise2(((X + wx) * .8 - (Y + wy) * .6) * f * 2 ** i + i * 5.7, ((X + wx) * .6 + (Y + wy) * .8) * f * 2 ** i, s + i)) * 2 * g ** i for i in range(k))      # 丸いこぶ
    D = np.full((h, w), -9., np.float64)
    for cx, base, rx, ry in ((.16, .50, .30, .24), (.42, .50, .20, .14), (.78, .50, .24, .13), (1.06, .50, .22, .16), (1.48, .50, .30, .29), (1.72, .50, .22, .19), (1.95, .50, .20, .13)):
        u, v = (X - cx) / rx, (Y - base) / ry
        D = np.maximum(D, 1 - np.abs(u) ** 2.2 - np.clip(v, 0, 9) ** 1.6 - np.clip(-v, 0, 9) * 7)
    d = D * .95 + .62 * hump(6.5, 200) * np.clip(D * 1.6 + .75, 0, 1) - .58
    a = np.clip(d * 7, 0, 1)
    a = a * a * (3 - 2 * a)
    # 光。左上へたどって雲の厚みを足しあわせ、こぶの向きでも明るさを変える
    dens, thick = np.clip(d, 0, 1), np.zeros_like(d)
    lx, ly = -.60, .80
    for k in range(1, 30):
        thick += np.roll(np.roll(dens, -int(round(lx * k * h * .006)), 1), int(round(ly * k * h * .006)), 0)
    top = np.sqrt(np.clip(d, 0, 2) + .02)
    s = max(1, h // 384)
    gx, gy = (np.roll(top, -s, 1) - np.roll(top, s, 1)) / (2 * s) * h, (np.roll(top, s, 0) - np.roll(top, -s, 0)) / (2 * s) * h
    face = np.clip(-(gx * lx + gy * ly) * .030, -1, 1)
    from PIL import Image, ImageFilter
    face = np.asarray(Image.fromarray(((face + 1) * 127.5).astype(np.uint8)).filter(ImageFilter.GaussianBlur(h / 500)), np.float32) / 127.5 - 1
    lit = np.clip(.38 + .50 * np.exp(-thick * .16) + .34 * face, 0, 1)
    shade, white = np.array((.36, .50, .72)), np.array((1.0, .98, .94))
    col = shade + (white - shade) * (lit ** .85)[..., None]
    wisp = np.clip(fbm(X * 1.3 + 4, Y * 6, 301, 6) * .9 - .25, 0, 1) * np.clip((Y - .72) * 4, 0, 1) * .40      # 高い空のすじ雲
    return col, a, wisp


def paint():
    from PIL import Image
    L, far = np.load(os.path.join(WORK, 'land.npy')).astype(np.float32), np.load(os.path.join(WORK, 'land_far.npy')).astype(np.float32)
    h, w = L.shape[:2]
    y = 1 - (np.arange(h) + .5) / h
    t = np.clip((y - UP) / (1 - UP), 0, 1)[:, None, None]
    top, mid, low = np.array((.055, .215, .66)), np.array((.20, .48, .90)), np.array((.66, .86, .98))
    sky = low + (mid - low) * np.clip(t * 2.6, 0, 1) ** .7 + (top - mid) * np.clip((t - .25) / .75, 0, 1)
    sky = np.broadcast_to(sky, (h, w, 3)).copy()
    col, a, wisp = clouds(w, h)
    sky += (np.array((1, 1, 1)) - sky) * wisp[..., None]
    dim = np.clip(1 - t * 3, 0, 1) * .45                 # 遠い雲の足もとは、空にとける
    col = col * (1 - dim) + np.array((.72, .87, .97)) * dim
    sky = sky * (1 - a[..., None]) + col * a[..., None]
    A = np.clip(L[..., 3:], 0, 1)
    rgb = L[..., :3] / np.maximum(A, 1e-3)
    dist = far[..., :1] / np.maximum(far[..., 3:], 1e-3)
    haze = 1 - np.exp(-np.maximum(0, dist - .12) * .52)
    rgb = rgb * 1.18 * (1 - haze) + np.array((.50, .72, .93)) * haze
    lum = rgb.mean(-1, keepdims=True)
    rgb = np.clip(lum + (rgb - lum) * 1.14, 0, None)
    out = sky * (1 - A) + rgb * A
    out = np.where(out > .8, .8 + .2 * np.tanh((out - .8) / .2), out)
    out = np.where(out <= .0031308, out * 12.92, 1.055 * np.maximum(out, 1e-6) ** (1 / 2.4) - .055)
    im = Image.fromarray((np.clip(out, 0, 1) * 255 + .5).astype(np.uint8))
    for sub, size in (('hi', (3072, 1536)), ('lo', (2048, 1024))):
        im.resize(size, Image.LANCZOS).save(os.path.join(HERE, '..', 'public', 'assets', 'textures', sub, 'vista_c.webp'), quality=88, method=6)
    im.resize((1536, 768), Image.LANCZOS).save(os.path.join(WORK, 'vista.jpg'), quality=92)


if __name__ == '__main__':
    try:
        import bpy
    except ImportError:
        bpy = None
    if bpy:
        sys.path.insert(0, HERE)
        land()
    else:
        paint()
