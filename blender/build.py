"""ホールの全モデルを組み立てて GLB に書き出す。

blender -b -P blender/build.py            モデルとGLB
続けて bake.py が work/hall.blend を開いて光を焼き込む。
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import layout as L
import materials
from kit import Builder, R, S, T, lightmap_uv, select

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.join(HERE, '..', 'public', 'assets', 'models')
WORK = os.path.join(HERE, 'work')
sin, cos, pi = math.sin, math.cos, math.pi

X, Y, H = L.HALL_X, L.HALL_Y, L.HALL_H
BAYS = 6
BAY = (L.PROSC_Y + Y) / BAYS
LIGHTS = []     # bake.py が使う光源


def ellipse(cx, cy, rx, ry, n=72):
    return [(cx + rx * cos(2 * pi * i / n), cy + ry * sin(2 * pi * i / n)) for i in range(n)]


def balcony_path(off=0, r=1.3, n=12):
    """バルコニー手すりの線。舞台袖の左 -> 後方 -> 右 (左手側がホール中央)"""
    x, y0, y1 = L.BALC_IN - off, -Y + 1.25 + off, L.PROSC_Y
    r -= off
    p = [(-x, y1), (-x, y1 - 2)]
    p += [(-x + r - r * cos(a), y0 + r - r * sin(a)) for a in (pi / 2 * i / n for i in range(n + 1))]
    p += [(0, y0)]
    p += [(-a, b) for a, b in p[:-1][::-1]]
    return p


def acoustic_panel(b, w, h, m, depth=.10):
    """ゆるく膨らんだ木の拡散パネル"""
    n = 10
    pts = [(-w / 2, 0), (w / 2, 0)] + [(w / 2 - w * i / n, .03 + depth * sin(pi * i / n)) for i in range(n + 1)]
    b.prism(pts, 0, h, 'wood', bevel=.004, seg=1, m=m)


def hall():
    b = Builder('hall')
    t = L.WALL_T
    # 躯体
    b.box(-X - t, X + t, -Y - t, Y + t, -.2, 0, 'floor', bevel=0, grain='y', jitter=False)
    b.box(-X - t, X + t, -Y - t, Y + t, H, H + t, 'ceiling', bevel=0)
    for s in (-1, 1):
        a, c = sorted((s * X, s * (X + t)))
        b.box(a, c, -Y - t, Y + t if s > 0 else L.WING_Y[0] - .04, 0, H, 'plaster', bevel=0)
        a, c = sorted((s * L.DOOR_W, s * X))
        b.box(a, c, -Y - t, -Y, 0, H, 'plaster', bevel=0)
    b.box(-L.DOOR_W, L.DOOR_W, -Y - t, -Y, L.DOOR_H, H, 'plaster', bevel=0)
    b.box(-L.STAGE_X, X, Y, Y + t, 0, H, 'plaster', bevel=0)
    # 客席のカーペット
    b.box(-4.62, 4.62, -7.0, 4.0, 0, .012, 'carpet', bevel=.005, seg=1)

    # 側壁: 柱型、縦格子パネル(下)、膨らみパネル(上)
    for s in (-1, 1):
        for i in range(BAYS + 1):
            y = -Y + i * BAY
            y0, y1 = max(-Y, y - .27), min(L.PROSC_Y, y + .27)
            a, c = sorted((s * X, s * (X - .1)))
            b.box(a, c, y0, y1, 0, H - .16, 'plaster', bevel=.012)
        for i in range(BAYS):
            y = -Y + (i + .5) * BAY
            w = BAY - .60
            a, c = sorted((s * X, s * (X - .045)))
            b.box(a, c, y - w / 2, y + w / 2, .16, 2.78, 'slat', bevel=.004, seg=1)
            for z0, z1 in ((.10, .16), (2.78, 2.83)):
                a2, c2 = sorted((s * X, s * (X - .07)))
                b.box(a2, c2, y - w / 2 - .02, y + w / 2 + .02, z0, z1, 'wood_dark', bevel=.006, grain='y')
            for j in (-1, 1):
                acoustic_panel(b, w / 2 - .04, 2.35, T(s * X, y + j * w / 4, 3.38) @ R(90 * s, 'Z'))
        a, c = sorted((s * X, s * (X - .115)))
        b.box(a, c, -Y, L.PROSC_Y, 0, .10, 'wood_dark', bevel=.01, grain='y')

    # 後壁
    for s in (-1, 1):
        a, c = sorted((s * 1.72, s * 5.86))
        b.box(a, c, -Y, -Y + .045, .16, 2.78, 'slat', bevel=.004, seg=1)
        b.box(a, c, -Y, -Y + .07, .10, .16, 'wood_dark', bevel=.006, grain='x')
        b.box(a, c, -Y, -Y + .07, 2.78, 2.83, 'wood_dark', bevel=.006, grain='x')
        a, c = sorted((s * 1.06, s * 5.9))
        b.box(a, c, -Y, -Y + .08, 0, .10, 'wood_dark', bevel=.01, grain='x')
    for i in range(8):
        acoustic_panel(b, 1.24, 2.35, T(-4.62 + i * 1.32, -Y, 3.38))
    # 扉枠 (両面)
    for s in (-1, 1):
        a, c = sorted((s * (L.DOOR_W - .001), s * (L.DOOR_W + .13)))
        b.box(a, c, -Y - t - .03, -Y + .05, 0, L.DOOR_H + .13, 'wood_dark', bevel=.01)
    b.box(-L.DOOR_W - .13, L.DOOR_W + .13, -Y - t - .03, -Y + .05, L.DOOR_H, L.DOOR_H + .13, 'wood_dark', bevel=.01, grain='x')
    b.box(-L.DOOR_W, L.DOOR_W, -Y - t, -Y, 0, .012, 'brass', bevel=.004, seg=1)

    # バルコニー: 床版、腰壁、幕板の木
    z0, z1 = L.BALC_Z
    for s in (-1, 1):
        a, c = sorted((s * X, s * (L.BALC_IN + .12)))
        b.box(a, c, -Y, L.PROSC_Y, z0, z1, 'plaster', bevel=0)
    b.box(-L.BALC_IN - .13, L.BALC_IN + .13, -Y, -Y + 1.13, z0, z1, 'plaster', bevel=0)
    path = balcony_path()
    # 角の丸みの内側を埋める
    r = 1.3
    for s in (-1, 1):
        cx, cy = -s * -(L.BALC_IN - r), -Y + 1.25 + r
        arc = [(cx + s * (r + .1) * cos(a), cy - (r + .1) * sin(a)) for a in (pi / 2 * i / 12 for i in range(13))]
        pts = [(s * (L.BALC_IN + .15), -Y + 1.1)] + arc
        area = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(pts, pts[1:] + pts[:1]))
        b.prism(pts if area > 0 else pts[::-1], z0 + .001, z1 - .001, 'plaster', bevel=0)
    b.sweep(path, [(-.14, z0 - .02), (0, z0 - .02), (.025, z0 + .01), (.025, z0 + .05), (0, z0 + .07), (0, z1 + .30), (.02, z1 + .32), (.02, z1 + .36), (-.12, z1 + .36), (-.14, z1 + .34)], 'plaster')
    b.sweep(path, [(-.13, z1 + .355), (.035, z1 + .355), (.045, z1 + .37), (.035, z1 + .395), (-.13, z1 + .395), (-.14, z1 + .38)], 'wood_dark')

    # 舞台袖の壁
    for s in (-1, 1):
        a, c = sorted((s * L.STAGE_X, s * X))
        if s > 0:
            b.box(a, c, L.PROSC_Y, Y, 0, H, 'plaster', bevel=.0)
        else:       # 左の袖は薄い壁だけにして、奥の舞台裏へ出入口を開ける
            b.box(-X, -L.STAGE_X, L.PROSC_Y, L.WING_Y[0] - .04, 0, H, 'plaster', bevel=0)
            b.box(-L.STAGE_X - .06, -L.STAGE_X, L.WING_Y[1], Y + t, 0, H, 'plaster', bevel=0)
            b.box(-L.STAGE_X - .06, -L.STAGE_X, L.WING_Y[0] - .04, L.WING_Y[1], L.WING_H, H, 'plaster', bevel=0)
        a, c = sorted((s * 4.0, s * 4.42))
        b.box(a, c, L.PROSC_Y - .1, L.PROSC_Y + .02, 0, H - .16, 'plaster', bevel=.014)
        a, c = sorted((s * 4.46, s * 5.88))
        b.box(a, c, L.PROSC_Y - .05, L.PROSC_Y + .02, .1, 2.78, 'slat', bevel=.004, seg=1)
        b.box(a, c, L.PROSC_Y - .05, L.PROSC_Y + .02, 3.38, 5.74, 'slat', bevel=.004, seg=1)
        b.box(a, c, L.PROSC_Y - .08, L.PROSC_Y + .02, 0, .1, 'wood_dark', bevel=.01, grain='x')
        # 舞台側面の木の化粧板
        a, c = sorted((s * (L.STAGE_X - .03), s * (L.STAGE_X + .01)))
        if s > 0:
            b.box(a, c, L.PROSC_Y + .06, L.CURTAIN_Y - .05, L.STAGE_H, 5.32, 'wood', bevel=.006)
        else:
            b.box(a, c, L.WING_Y[1], L.CURTAIN_Y - .05, L.STAGE_H, 5.32, 'wood', bevel=.006)
            b.box(a, c, L.PROSC_Y + .06, L.WING_Y[1], L.WING_H, 5.32, 'wood', bevel=.006)
    b.box(-4.02, 4.02, L.PROSC_Y - .06, L.PROSC_Y + .3, 5.3, H, 'plaster', bevel=.012)
    b.box(-4.02, 4.02, L.PROSC_Y - .085, L.PROSC_Y + .1, 5.28, 5.36, 'wood_dark', bevel=.01, grain='x')

    # 天井の回り縁と楕円の折り上げ
    b.sweep([(-X, L.PROSC_Y), (-X, -Y), (X, -Y), (X, L.PROSC_Y)], [(0, H - .16), (.10, H - .16), (.12, H - .13), (.16, H - .06), (.20, H - .04), (.20, H), (0, H)], 'plaster')
    cx, cy, rx, ry = 0, 3.6, 4.35, 2.95
    out = ellipse(cx, cy, rx, ry)
    b.sweep(out, [(0, H), (0, 5.56), (.03, 5.52), (1.05, 5.52), (1.08, 5.55), (1.08, 5.70), (1.02, 5.70), (1.02, 5.62), (.62, 5.62), (.62, H)], 'ceiling', closed=True)
    b.sweep(out, [(.66, 5.63), (.80, 5.63), (.80, 5.655), (.66, 5.655)], 'cove', closed=True)
    # ダウンライト
    spots = [(x, y, H) for y in (-7.2, -4.9, -2.6, -.4) for x in (-3.6, -1.2, 1.2, 3.6)]
    ring = [(cx + (rx - .55) * cos(a), cy + (ry - .55) * sin(a), 5.52) for a in (2 * pi * (i + .5) / 14 for i in range(14))]
    under = [(s * 5.45, -Y + (i + .5) * BAY, z0) for s in (-1, 1) for i in range(BAYS)]
    under += [(x, -Y + .62, z0) for x in (-3.3, 0, 3.3)]
    for kind, pts, power in (('house', spots, 125), ('ring', ring, 32), ('under', under, 24)):
        for x, y, z in pts:
            m = T(x, y, z)
            b.lathe([(.052, .02), (.055, -.004), (.074, -.008), (.08, -.004), (.08, .004)][::-1], 'brass', m=m, seg=20)
            b.lathe([(0, -.002), (.054, -.002)], 'lamp', m=m, seg=20)
            LIGHTS.append(dict(kind=kind, pos=(x, y, z - .02), aim=(x, y, 0), power=power, angle=100, blend=.8, r=.05))
    return b


def rails():
    """バルコニーの真鍮の手すり(ガラスは別)"""
    b = Builder('rails')
    z = L.BALC_Z[1] + .395
    path = balcony_path(-.05)
    top = z + .42
    n = 10
    b.sweep(path, [(.024 * cos(2 * pi * i / n), top + .024 * sin(2 * pi * i / n)) for i in range(n)], 'brass')
    P = [Vector(p) for p in path]
    seg, acc = 1.02, .3
    for a, c in zip(P, P[1:]):
        d = (c - a).length
        while acc < d:
            q = a + (c - a) * (acc / d)
            b.cyl((q.x, q.y, z - .01), (q.x, q.y, top), .013, 'brass', seg=10)
            b.cyl((q.x, q.y, z - .002), (q.x, q.y, z + .014), .03, 'brass', seg=14, bevel=.004)
            acc += seg
        acc -= d
    g = Builder('glass')
    g.sweep(path, [(-.004, z + .05), (.004, z + .05), (.004, top - .05), (-.004, top - .05)], 'glass')
    return b, g


def sconce(b, m):
    """壁付け灯。+yが壁から出る向き"""
    b.box(-.055, .055, 0, .014, -.23, .23, 'brass', bevel=.005, m=m)
    b.lathe([(.062, -.17), (.062, .17)], 'shade', m=m @ T(0, .06, 0), seg=20, mode='keep')
    b.lathe([(0, .168), (.055, .168), (.062, .17)], 'shade', m=m @ T(0, .06, 0), seg=20, mode='keep')
    b.lathe([(.062, -.17), (.055, -.168), (0, -.168)][::-1], 'shade', m=m @ T(0, .06, 0) @ S(1, 1, 1), seg=20, mode='keep')
    for z in (-.18, .17):
        b.cyl((0, .06, z), (0, .06, z + .012), .067, 'brass', seg=20, bevel=.003, m=m)
        b.box(-.008, .008, .005, .06, z, z + .01, 'brass', bevel=0, m=m)
    b.cyl((0, .06, -.205), (0, .06, -.18), .008, 'brass', seg=10, r2=.02, m=m)


def lights():
    b = Builder('lights')
    for s in (-1, 1):
        for i in range(BAYS + 1):
            y = -Y + i * BAY
            if i == 0 or i == BAYS:
                continue
            for z in (1.95, 4.55):
                sconce(b, T(s * (X - .1), y, z) @ R(90 * s, 'Z'))
        sconce(b, T(s * 1.40, -Y, 1.95))
        for z in (1.95, 4.3):
            sconce(b, T(s * 4.21, L.PROSC_Y - .1, z) @ R(180, 'Z'))
    # 照明バトンとスポットライト
    cx, cy, rx, ry, z = 0, 3.6, 3.05, 1.65, 5.42
    n = 8
    ring = ellipse(cx, cy, rx, ry, 64)
    for dz in (0, .16):
        b.sweep(ring, [(.02 * cos(2 * pi * i / n), z + dz + .02 * sin(2 * pi * i / n)) for i in range(n)], 'black', closed=True)
    for i in range(16):
        a = 2 * pi * i / 16
        x, y = cx + rx * cos(a), cy + ry * sin(a)
        b.cyl((x, y, z), (x, y, z + .16), .010, 'black', seg=6)
        if i % 4 == 2:
            b.cyl((x, y, z + .16), (x, y, H), .010, 'black', seg=8)
    N = 14
    targets = [(-2.9, 6.6), (-1.6, 6.9), (-.5, 7.0), (.3, 7.0), (1.0, 7.0), (2.0, 6.9), (3.0, 6.6)]
    for i in range(N):
        a = 2 * pi * (i + .5) / N
        x, y = cx + rx * cos(a), cy + ry * sin(a)
        tx, ty = min(targets, key=lambda p: abs(p[0] - x * .95))
        head = Vector((x, y, z - .30))
        d = (Vector((tx, ty, .9)) - head).normalized()
        q = d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        side = q @ Vector((1, 0, 0))
        b.cyl((x, y, z + .03), (x, y, z - .10), .017, 'black', seg=10)
        b.box(-.035, .035, -.035, .035, -.04, .04, 'black', bevel=.008, m=T(x, y, z))
        for sg in (-1, 1):
            p = head + side * (.105 * sg)
            b.cyl(p, Vector((x, y, z - .11)) + side * (.105 * sg), .009, 'black', seg=6)
            b.cyl(p - side * sg * .02, p + side * sg * .012, .02, 'black', seg=10)
        b.cyl(Vector((x, y, z - .11)) - side * .114, Vector((x, y, z - .11)) + side * .114, .009, 'black', seg=6)
        m = T(*head) @ q
        b.lathe([(0, -.17), (.05, -.165), (.075, -.13), (.085, -.06), (.085, .10), (.095, .105), (.095, .15), (.086, .15), (.084, .11), (0, .108)], 'black', m=m, seg=22)
        b.lathe([(0, .118), (.05, .116), (.08, .110)][::-1], 'lamp', m=m, seg=22)
        for k in range(4):
            fm = m @ R(90 * k, 'Z') @ T(0, .092, .15) @ R(-28, 'X')
            b.box(-.075, .075, -.002, .002, 0, .11, 'black', bevel=0, m=fm)
        front = y < cy + .4
        LIGHTS.append(dict(kind='stage', pos=tuple(head + d * .2), aim=(tx, ty, .9), power=270 if front else 130, angle=52, blend=.75, r=.13))
    return b


def stage():
    b = Builder('stage')
    n = 28
    xs = [-L.STAGE_X + 2 * L.STAGE_X * i / n for i in range(n + 1)]
    front = [(x, L.stage_front(x)) for x in xs]
    top = [(x, y - .025) for x, y in front] + [(L.STAGE_X, L.CURTAIN_Y + .35), (-L.STAGE_X, L.CURTAIN_Y + .35)]
    b.prism(top, L.STAGE_H - .035, L.STAGE_H, 'stage', bevel=.012, grain='x', jitter=False)
    body = front + [(L.STAGE_X - .02, L.CURTAIN_Y + .3), (-L.STAGE_X + .02, L.CURTAIN_Y + .3)]
    b.prism(body, 0, L.STAGE_H - .03, 'wood', bevel=0)
    b.sweep(front, [(-.02, 0), (.0, 0), (.0, .075), (-.008, .085), (-.02, .085)], 'wood_dark')
    b.sweep(front, [(-.012, .43), (.0, .43), (.0, .464), (-.012, .464)], 'brass')
    for i in range(1, 9):
        x = -L.STAGE_X + i * 8 / 9
        y = L.stage_front(x)
        b.box(x - .012, x + .012, y - .012, y + .02, .09, .43, 'wood_dark', bevel=.004)
    y0, y1 = L.STAIR_Y
    for s in (-1, 1):
        for i in range(L.STEP_N):
            zt = L.STAGE_H * (L.STEP_N - i) / (L.STEP_N + 1)
            a, c = sorted((s * (L.STAGE_X - .01), s * (L.STAGE_X + (i + 1) * L.STEP_D - .025)))
            b.box(a, c, y0 + .03, y1 - .03, 0, zt - .03, 'wood', bevel=0, grain='y')
            a, c = sorted((s * (L.STAGE_X + i * L.STEP_D - .01), s * (L.STAGE_X + (i + 1) * L.STEP_D)))
            b.box(a, c, y0, y1, zt - .035, zt, 'stage', bevel=.01, grain='y')
            xx = s * (L.STAGE_X + (i + 1) * L.STEP_D - .05)
            b.box(xx - .018, xx + .018, y0 + .04, y1 - .04, zt - .002, zt + .0025, 'brass', bevel=0)
    for x, y in L.SPEAKERS:
        m = T(x, y, L.STAGE_H) @ R(180 + (18 if x < 0 else -18), 'Z')
        b.box(-.15, .15, -.13, .13, .02, .56, 'black', bevel=.012, m=m)
        b.box(-.13, .13, .128, .138, .05, .53, 'carpet', bevel=.004, m=m)
        for sx in (-.1, .1):
            for sy in (-.09, .09):
                b.cyl((sx, sy, 0), (sx, sy, .025), .015, 'black', seg=10, m=m)
    return b


def curtain():
    b = Builder('curtain')
    z0, z1, w = L.STAGE_H + .015, 5.5, 3.98

    def fold(x, v):
        """床に近いほど襞が開いて少し乱れる"""
        ph = x * 2 * pi / .27 + .55 * sin(x * 2.3) + .35 * sin(x * 5.1 + 1)
        a = .075 + .035 * (1 - v)
        return a * (sin(ph) + .30 * sin(2 * ph + .6)) + .02 * sin(x * 3.7 + v * 2) * (1 - v)

    for s in (-1, 1):
        def fn(u, v, s=s):
            x = s * (w * (1 - u) + -.10 * u)
            return (x, L.CURTAIN_Y + (.06 if s > 0 else 0) + fold(x, v), z0 + (z1 - z0) * v, x * 1.7, (z1 - z0) * v)
        b.grid(fn if s < 0 else (lambda u, v: fn(1 - u, v)), 230, 7, 'curtain')
    return b


def seat_shape(b):
    """たたんだ状態の客席1脚。+yが前"""
    lean = T(0, -.13, .40) @ R(11, 'X')
    # 背もたれ: 木の外殻と赤いクッション
    def slab(w, h, r, y0, y1, puff, mat, z=0, nx=8, nz=8):
        def fn_front(u, v):
            x, zz = (u - .5) * 2, (v - .5) * 2
            e = (1 - abs(x) ** 5) * (1 - abs(zz) ** 5)
            q = 1 - .10 * max(0, abs(x) + abs(zz) - 1.45)
            return (x * w / 2 * q, y1 + puff * max(0, e) ** .5, z + v * h, u * w, v * h)
        b.grid(lambda u, v: fn_front(1 - u, v), nx, nz, mat, m=lean)
    b.box(-.245, .245, -.045, -.008, -.02, .56, 'wood', bevel=.016, seg=2, m=lean)
    b.box(-.232, .232, -.02, .03, .0, .545, 'velvet', bevel=.02, seg=2, m=lean)
    b.box(-.205, .205, -.056, -.04, .03, .515, 'velvet', bevel=.007, seg=2, m=lean)
    slab(.42, .50, .03, 0, .028, .026, 'velvet', z=.022)
    # 跳ね上がった座面
    seat = T(0, -.055, .42) @ R(80, 'X') @ T(0, .03, 0)
    b.box(-.232, .232, -.02, .40, -.035, -.012, 'wood', bevel=.010, seg=2, m=seat, grain='y')
    b.box(-.235, .235, -.02, .41, -.016, .058, 'velvet', bevel=.026, seg=3, m=seat)


def seat_arm(b, x):
    b.box(x - .027, x + .027, -.235, .185, .600, .632, 'wood', bevel=.013, seg=2, grain='y')
    b.box(x - .012, x + .012, -.17, .10, .06, .605, 'black', bevel=.005, seg=1)
    b.box(x - .022, x + .022, -.20, .14, 0.012, .03, 'black', bevel=.005, seg=1)
    b.box(x - .016, x + .016, -.15, .085, .30, .58, 'velvet', bevel=.007, seg=1)


def seats():
    a = Builder('seat')
    seat_shape(a)
    seat_arm(a, -L.SEAT_W / 2)
    e = Builder('seat_end')
    seat_arm(e, 0)
    return a, e


def piano():
    b = Builder('piano')
    px, py = L.PIANO
    m = T(px, py, L.STAGE_H)
    pts = L.piano_outline(12)
    # 胴(厚みのある側板)。鍵盤側は開ける
    inner = 0.03
    side = pts[1:]
    b.sweep([(.30, -.75)] + side[:-1] + [(.30, .75)], [(0, .67), (0, 1.0), (.006, 1.008), (inner - .006, 1.008), (inner, 1.0), (inner, .67)], 'piano', m=m)
    b.prism([(u * .985 + .01, v * .97) for u, v in pts if u > 0] , .655, .70, 'piano', bevel=.006, m=m)
    # 響板・鉄骨・弦
    shr = [(max(.36, u * .97 + .01), v * .955) for u, v in pts[1:-1]]
    shr = [(.36, -.715)] + shr + [(.36, .715)]
    b.prism(shr, .86, .875, 'gold', bevel=0, m=m)
    for k in range(5):
        v0 = -.55 + k * .27
        u1 = max(u for u in (i * .01 for i in range(40, 208)) if L.piano_span(u)[0] < v0 - .06 and L.piano_span(u)[1] > v0 + .08)
        b.box(.42, u1 - .03, v0 - .014, v0 + .014, .875, .915, 'gold', bevel=.008, seg=1, m=m)
    b.box(.40, .47, -.70, .70, .87, .925, 'gold', bevel=.01, m=m)
    for k in range(70):
        v0 = -.68 + k * 1.36 / 69
        us = [u for u in (i * .02 for i in range(24, 104)) if L.piano_span(u)[0] < v0 - .05 and L.piano_span(u)[1] > v0 + .05]
        u1 = max(us) - .05
        b.box(.45, u1, v0 - .0014, v0 + .0014, .918, .921, 'steel' if k < 48 else 'gold', bevel=0, m=m)
    b.box(.50, .56, -.68, .60, .921, .945, 'piano', bevel=.004, m=m)
    # 鍵盤まわり
    b.box(.0, .36, -.75, .75, .655, .70, 'piano', bevel=.012, m=m)
    for s in (-1, 1):
        a, c = sorted((s * .75, s * .665))
        b.box(.0, .30, a, c, .69, .80, 'piano', bevel=.02, seg=3, m=m)
        a, c = sorted((s * .75, s * .72))
        b.box(.22, .36, a, c, .69, 1.0, 'piano', bevel=.012, seg=2, m=m)
    b.box(.012, .04, -.665, .665, .69, .722, 'piano', bevel=.006, m=m)
    b.box(.215, .235, -.72, .72, .74, .90, 'piano', bevel=.008, m=m @ T(.225, 0, .74) @ R(12, 'Y') @ T(-.225, 0, -.74))
    b.box(.196, .214, -.66, .66, .72, .752, 'felt', bevel=.004, m=m)
    b.box(.26, .37, -.725, .725, .86, .995, 'piano', bevel=.006, m=m)
    # 譜面台
    mm = m @ T(.44, 0, 1.0) @ R(18, 'Y')
    b.box(-.008, .008, -.36, .36, .0, .23, 'piano', bevel=.006, m=mm)
    b.box(-.05, .008, -.36, .36, -.005, .008, 'piano', bevel=.004, m=mm)
    # 大屋根: 低音側を軸に開き、前の部分は折り返す
    hinge = m @ T(0, .75, 1.012) @ R(-37, 'X') @ T(0, -.75, 0)
    lid = [(max(.52, u * 1.004 + .002), v * 1.012) for u, v in pts[1:-1] if u > .55]
    lid = [(.52, -.757)] + lid + [(.52, .757)]
    b.prism(lid, 0, .02, 'piano', bevel=.007, m=hinge)
    b.box(.53, .86, -.75, .75, .022, .040, 'piano', bevel=.006, m=hinge)
    # 突上棒
    foot = m @ Vector((1.02, -.60, 1.0))
    tip = hinge @ Vector((1.02, -.44, 0))
    b.cyl(foot, tip, .009, 'piano', seg=10)
    # 脚・ペダル
    for u, v in ((.22, -.60), (.22, .60), (1.72, .30)):
        lm = m @ T(u, v, 0)
        b.lathe([(.0, .10), (.030, .10), (.034, .12), (.036, .20), (.048, .50), (.060, .60), (.066, .62), (.066, .66)], 'piano', m=lm, seg=20)
        b.cyl((0, 0, .05), (0, 0, .105), .02, 'brass', seg=14, m=lm)
        b.cyl((-.017, 0, .032), (.017, 0, .032), .032, 'brass', seg=18, bevel=.005, m=lm)
    lm = m @ T(.36, 0, 0)
    for v in (-.10, .10):
        b.cyl((0, v, .16), (0, v, .66), .013, 'piano', seg=12, m=lm)
    b.box(-.05, .06, -.16, .16, .08, .17, 'piano', bevel=.012, m=lm)
    for v in (-.075, 0, .075):
        b.box(-.17, -.04, v - .014, v + .014, .075, .088, 'brass', bevel=.006, m=lm)
    # 椅子
    bm = T(L.BENCH[0], L.BENCH[1], L.STAGE_H)
    b.box(-.17, .17, -.36, .36, .40, .455, 'piano', bevel=.008, m=bm)
    for iy in range(3):
        for ix in range(2):
            cx, cy = -.085 + ix * .17, -.24 + iy * .24
            b.grid(lambda u, v, cx=cx, cy=cy: (cx + (u - .5) * .168, cy + (v - .5) * .238, .455 + .045 * ((1 - abs(2 * u - 1) ** 3.2) * (1 - abs(2 * v - 1) ** 3.2)) ** .45, u * .2, v * .2), 9, 9, 'leather', m=bm)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.cyl((sx * .14, sy * .32, 0), (sx * .135, sy * .315, .41), .016, 'piano', seg=14, r2=.024, m=bm)
        b.box(sx * .14 - .008, sx * .14 + .008, -.31, .31, .13, .155, 'piano', bevel=.004, m=bm)

    # 鍵盤: 形は白鍵と黒鍵の2種類だけ作り、並びは layout.json に書く
    w = Builder('key_white')
    w.box(0, .19, -.01130, .01130, -.020, .0, 'ivory', bevel=.0014, seg=2)
    k = Builder('key_black')
    k.box(.055, .19, -.0055, .0055, -.004, .0115, 'piano', bevel=.0022, seg=2)
    return b, w, k


def key_layout():
    px, py = L.PIANO
    out, wi = [], 0
    pitch = 1.225 / 52
    for midi in range(21, 109):
        black = midi % 12 in (1, 3, 6, 8, 10)
        # 奏者は+xを向くので、低音は+y側
        if black:
            v = .6125 - wi * pitch
        else:
            v = .6125 - (wi + .5) * pitch
            wi += 1
        out.append([midi, int(black), round(px + .035, 5), round(L.STAGE_H + .735, 5), round(-(py + v), 5)])
    return out


def plant(b, x, y, z, white, h, seed):
    import random
    r = random.Random(seed)
    m = T(x, y, z)
    k = 1.0 if not white else 1.15
    ph = .34 * k
    b.lathe([(0, 0), (.12 * k, 0), (.13 * k, .01), (.175 * k, ph - .03), (.185 * k, ph - .025), (.185 * k, ph), (.17 * k, ph), (.165 * k, ph - .04)], 'pot_white' if white else 'pot', m=m, seg=30)
    b.lathe([(0, ph - .035), (.168 * k, ph - .04)][::-1], 'soil', m=m, seg=20)
    for s in range(9):
        a0 = s * 2.4 + r.uniform(-.3, .3)
        lean = r.uniform(.05, .30) if s else .02
        top = h * r.uniform(.68, 1) if s else h
        p0 = Vector((.05 * cos(a0), .05 * sin(a0), ph - .05))
        p1 = p0 + Vector((lean * cos(a0) * .55, lean * sin(a0) * .55, (top - ph) * .55))
        p2 = p0 + Vector((lean * cos(a0) * 1.3, lean * sin(a0) * 1.3, top - ph))
        pts = [p0.lerp(p1, t / 4).lerp(p1.lerp(p2, t / 4), t / 4) for t in range(5)]
        for c, d in zip(pts, pts[1:]):
            b.cyl(c, d, .008, 'soil', seg=6, r2=.007, m=m)
        cnt = 17
        for i in range(cnt):
            t = .28 + .72 * i / (cnt - 1)
            q = min(3, int(t * 4))
            p = pts[q].lerp(pts[q + 1], t * 4 - q)
            yaw = a0 + i * 2.399 + r.uniform(-.3, .3)
            ln = r.uniform(.24, .36) * (1.05 - .35 * t) * (1.15 if white else 1)
            wd = ln * r.uniform(.30, .38)
            up = math.radians(r.uniform(12, 40) + 38 * t)
            droop = r.uniform(.9, 1.7)

            def leaf(u, v, ln=ln, wd=wd, up=up, droop=droop):
                s_, ang = 0, up
                X_ = Z_ = 0
                st = 6
                for q_ in range(st):
                    f = v / st
                    X_ += ln * f * cos(ang)
                    Z_ += ln * f * sin(ang)
                    ang -= droop * f
                prof = sin(pi * min(1, .06 + .94 * v) ** .75) ** .85 if v < 1 else 0
                o = (u - .5) * 2
                return (X_, o * wd * .5 * max(prof, .03), Z_ + abs(o) * wd * .16 * prof, u, v)
            b.grid(leaf, 2, 5, 'leaf', m=m @ T(*p) @ Matrix.Rotation(yaw, 4, 'Z'))


def plants():
    b = Builder('plants')
    for i, (x, y) in enumerate(L.STAGE_PLANTS):
        plant(b, x, y, L.STAGE_H if abs(x) < L.STAGE_X else 0, False, 1.45, 3 + i)
    for i, (x, y) in enumerate(L.LOBBY_PLANTS):
        plant(b, x, y, 0, True, 1.55 if i < 2 else 1.75, 13 + i)
    return b


def door_leaf(name, s):
    """蝶番が原点。s=+1は右の扉で、-x方向へ伸びる"""
    b = Builder(name, seed=5 + s)
    w, h, t = L.DOOR_W - .004, L.DOOR_H - .008, .032
    b.box(*sorted((0, -s * w)), -t, t, .012, h, 'wood_dark', bevel=.006)
    for z0, z1 in ((.16, .92), (1.06, h - .14)):
        for sy in (-1, 1):
            a, c = sorted((-s * .13, -s * (w - .13)))
            y0, y1 = sorted((sy * t * .9, sy * (t + .010)))
            b.box(a, c, y0, y1, z0, z1, 'wood_dark', bevel=.009, seg=2)
            y0, y1 = sorted((sy * t, sy * (t + .017)))
            b.box(a + .06, c - .06, y0, y1, z0 + .06, z1 - .06, 'wood', bevel=.012, seg=2)
    for sy in (-1, 1):
        x = -s * (w - .065)
        yy = sy * (t + .06)
        b.cyl((x, yy, .80), (x, yy, 1.42), .013, 'brass', seg=16, bevel=.004)
        for z in (.88, 1.34):
            b.cyl((x, sy * t, z), (x, yy, z), .009, 'brass', seg=10)
            b.cyl((x, sy * t, z), (x, sy * (t + .008), z), .022, 'brass', seg=16, bevel=.003)
        a, c = sorted((-s * .10, -s * (w - .02)))
        y0, y1 = sorted((sy * t, sy * (t + .003)))
        b.box(a, c, y0, y1, .03, .14, 'brass', bevel=0)
    return b


def lobby():
    b = Builder('lobby')
    x, (y0, y1), h, t = L.LOBBY_X, L.LOBBY_Y, L.LOBBY_H, .15
    b.box(-x - t, x + t, y0 - t, y1, -.2, 0, 'floor', bevel=0, grain='y', jitter=False)
    b.box(-x - t, x + t, y0 - t, y1, h, h + t, 'ceiling', bevel=0)
    b.box(-x - t, x + t, y0 - t, y0, 0, h, 'plaster', bevel=0)
    for s in (-1, 1):
        a, c = sorted((s * x, s * (x + t)))
        b.box(a, c, y0 - t, y1, 0, h, 'plaster', bevel=0)
        a, c = sorted((s * (L.DOOR_W + .13), s * x))
        b.box(a, c, y1 - .012, y1 + .1, 0, h, 'plaster', bevel=0)
        a, c = sorted((s * x, s * (x - .04)))
        for i in range(2):
            yy = y0 + 1.0 + i * 2.0
            b.box(a, c, yy - .72, yy + .72, .1, h - .32, 'slat', bevel=.004, seg=1)
        a, c = sorted((s * x, s * (x - .05)))
        b.box(a, c, y0, y1, 0, .1, 'wood_dark', bevel=.01, grain='y')
        a, c = sorted((s * (L.DOOR_W + .13), s * x))
        b.box(a, c, y1 - .06, y1, 0, .1, 'wood_dark', bevel=.01, grain='x')
        a, c = sorted((s * 1.95, s * 3.5))
        b.box(a, c, y1 - .05, y1, .1, h - .32, 'wood', bevel=.004, seg=1)
        a, c = sorted((s * 1.55, s * 3.5))
        b.box(a, c, y0, y0 + .05, .1, h - .32, 'wood', bevel=.004, seg=1)
        # 外への扉(閉じたまま)
        a, c = sorted((s * .004, s * .93))
        b.box(a, c, y0, y0 + .05, .01, 2.3, 'wood_dark', bevel=.008)
        for z0, z1 in ((.16, .92), (1.06, 2.16)):
            a, c = sorted((s * .14, s * .80))
            b.box(a, c, y0 + .045, y0 + .062, z0, z1, 'wood', bevel=.012)
        b.cyl((s * .07, y0 + .11, .85), (s * .07, y0 + .11, 1.4), .013, 'brass', seg=16, bevel=.004)
        for z in (.92, 1.33):
            b.cyl((s * .07, y0 + .05, z), (s * .07, y0 + .11, z), .009, 'brass', seg=10)
        a, c = sorted((s * .93, s * 1.06))
        b.box(a, c, y0, y0 + .08, 0, 2.43, 'wood_dark', bevel=.01)
        sconce(b, T(s * 1.52, y1 - .012, 1.95) @ R(180, 'Z'))
        sconce(b, T(s * 1.30, y0, 1.95))
        sconce(b, T(s * x, y0 + 2.0, 1.95) @ R(90 * s, 'Z'))
    b.box(-1.06, 1.06, y0, y0 + .08, 2.3, 2.43, 'wood_dark', bevel=.01, grain='x')
    b.sweep([(-x, y1), (-x, y0), (x, y0), (x, y1)], [(0, h - .26), (.03, h - .26), (.03, h - .08), (.10, h - .06), (.10, h), (0, h)], 'plaster', closed=True)
    b.box(-.85, .85, y0 + .12, y1 - .02, 0, .013, 'carpet_red', bevel=.005, seg=1)
    for px in (-2.2, 0, 2.2):
        for py in (y0 + 1.0, y0 + 3.0):
            m = T(px, py, h)
            b.lathe([(.052, .02), (.055, -.004), (.074, -.008), (.08, -.004), (.08, .004)][::-1], 'brass', m=m, seg=20)
            b.lathe([(0, -.002), (.054, -.002)], 'lamp', m=m, seg=20)
            LIGHTS.append(dict(kind='lobby', pos=(px, py, h - .02), aim=(px, py, 0), power=60, angle=110, blend=.8, r=.05))
    return b


def garment(b, m, w, ln, mat, seed):
    """ハンガーに掛かった衣装。x が厚み、y が肩幅、原点が肩の高さ"""
    ph = seed * 1.7

    def fn(u, v):
        a = 2 * pi * u
        d = 1 - v                                     # 0=肩 1=裾
        hw = w * (min(1, .22 + d * 9) if d < .087 else 1 + .16 * d)
        th = (.018 + .05 * min(1, d * 4)) * (1 + .22 * sin(a * 7 + ph) * d)
        return (th * cos(a), hw * sin(a), -ln * d - .07 * abs(sin(a)) * max(0, 1 - d * 5), u * w * 4, v * ln)
    b.grid(fn, 26, 12, mat, m=m)


def stool(b, m):
    b.lathe([(0, .40), (.165, .40), (.175, .41), (.175, .43), (.17, .44)], 'wood_dark', m=m, seg=24)
    b.lathe([(.17, .44), (.172, .47), (.155, .495), (.10, .505), (0, .507)], 'velvet', m=m, seg=24)
    for i in range(4):
        a = pi / 4 + i * pi / 2
        b.cyl((.16 * cos(a), .16 * sin(a), 0), (.11 * cos(a), .11 * sin(a), .405), .012, 'wood_dark', seg=10, r2=.016, m=m)


def vanity(b, m, seed):
    """鏡台。原点は壁ぎわの床、+y が部屋側"""
    import random
    r = random.Random(seed)
    b.box(-.52, .52, .012, .46, .70, .74, 'wood', bevel=.008, grain='x', m=m)
    b.box(-.50, .50, .02, .44, .57, .70, 'wood_dark', bevel=.005, grain='x', m=m)
    for s in (-1, 1):
        a, c = sorted((s * .03, s * .47))
        b.box(a, c, .435, .452, .59, .685, 'wood', bevel=.005, grain='x', m=m)
        b.cyl((s * .25, .45, .637), (s * .25, .475, .637), .012, 'brass', seg=12, bevel=.003, m=m)
        for y in (.05, .41):
            b.box(s * .47 - .022, s * .47 + .022, y - .022, y + .022, 0, .58, 'wood_dark', bevel=.005, m=m)
    # 鏡と電球
    b.box(-.47, .47, .012, .045, .86, 1.84, 'wood_dark', bevel=.008, m=m)
    b.box(-.36, .36, .045, .050, .95, 1.74, 'mirror', bevel=0, m=m)
    pts = [(s * .415, 1.0 + i * .23) for s in (-1, 1) for i in range(4)] + [(x, 1.79) for x in (-.25, 0, .25)]
    for x, z in pts:
        q = m @ T(x, .045, z) @ R(-90, 'X')
        b.lathe([(.020, 0), (.020, .016), (.014, .02)], 'brass', m=q, seg=12)
        b.lathe([(.013, .018), (.026, .035), (.030, .052), (.024, .070), (.012, .079), (0, .081)], 'lamp', m=q, seg=14)
    # 化粧道具と花
    for i in range(6):
        x, y = -.42 + i * .07 + r.uniform(-.01, .01), .12 + r.uniform(0, .12)
        rr, hh = r.uniform(.014, .024), r.uniform(.05, .13)
        q = m @ T(x, y, .74)
        b.lathe([(0, 0), (rr, 0), (rr, hh * .72), (rr * .5, hh * .8), (rr * .5, hh), (0, hh)], r.choice(['brass', 'ivory', 'velvet', 'black']), m=q, seg=14)
    b.box(.10, .30, .16, .30, .74, .81, 'wood_dark', bevel=.006, m=m)
    b.box(.095, .305, .155, .305, .80, .825, 'brass', bevel=.004, m=m)
    b.box(-.06, .06, .28, .37, .74, .752, 'cloth_cream', bevel=.004, m=m)


def backstage():
    """舞台裏。鏡台、衣装、機材を置いた小さな部屋"""
    b = Builder('backstage', seed=8)
    (x0, x1), (y0, y1), z0, h, t = L.BACK_X, L.BACK_Y, L.STAGE_H, L.BACK_H, .15
    w0, w1 = L.WING_Y
    b.box(x0 - t, -L.STAGE_X - .001, y0 - .04, y1 + t, z0 - .15, z0, 'floor', bevel=0, grain='y', jitter=False)
    b.box(x0 - t, -L.STAGE_X - .06, y0 - .04, y1 + t, h, h + t, 'wall_dark', bevel=0)
    # 壁
    b.box(x0 - t, x1 + .09, y0 - .04, y0, z0, h, 'plaster', bevel=0)
    b.box(x0 - t, x1 + .09, y1, y1 + t, z0, h, 'plaster', bevel=0)
    b.box(x0 - t, x0, y0, y1, z0, h, 'plaster', bevel=0)
    b.box(x1, x1 + .09, w1, y1, z0, h, 'plaster', bevel=0)
    b.box(x1, x1 + .09, y0, w1, L.WING_H, h, 'plaster', bevel=0)
    # 腰から下は濃い色、その上に木の見切り
    dz = z0 + 1.15
    for a, c, d, e, g in ((x0, x1, y0, y0 + .02, 'x'), (x0, x1, y1 - .02, y1, 'x'), (x0, x0 + .02, y0, y1, 'y'), (x1 - .02, x1, w1 + .1, y1, 'y')):
        b.box(a, c, d, e, z0 + .1, dz, 'wall_dark', bevel=0)
        k = .018
        b.box(a - (k if a == x1 - .02 else 0), c + (k if c == x0 + .02 else 0), d - (k if d == y1 - .02 else 0), e + (k if e == y0 + .02 else 0), dz, dz + .05, 'wood_dark', bevel=.006, grain=g)
        b.box(a - (k if a == x1 - .02 else 0), c + (k if c == x0 + .02 else 0), d - (k if d == y1 - .02 else 0), e + (k if e == y0 + .02 else 0), z0, z0 + .1, 'wood_dark', bevel=.006, grain=g)
    # 出入口の枠と敷居
    b.box(x1 - .04, -L.STAGE_X + .035, w1 - .012, w1 + .09, z0, L.WING_H + .1, 'wood_dark', bevel=.008)
    b.box(x1 - .04, -L.STAGE_X + .035, y0 - .03, y0 + .012, z0, L.WING_H + .1, 'wood_dark', bevel=.008)
    b.box(x1 - .04, -L.STAGE_X + .035, y0 - .03, w1 + .09, L.WING_H - .012, L.WING_H + .1, 'wood_dark', bevel=.008, grain='y')
    b.box(x1 - .02, -L.STAGE_X + .02, y0, w1, z0 - .02, z0 + .006, 'brass', bevel=.003, seg=1)
    # 天井の梁と配管
    for y in (8.7, 10.3):
        b.box(x0, x1, y - .07, y + .07, h - .17, h, 'wood_dark', bevel=.012, grain='x')
    for y, r in ((7.72, .035), (7.84, .022)):
        b.cyl((x0, y, h - .1), (x1, y, h - .1), r, 'steel', seg=14)

    for i, (x, y) in enumerate(L.VANITY):
        vanity(b, T(x - .02, y, z0) @ R(90, 'Z'), 20 + i)
        stool(b, T(x - .74, y, z0))
        LIGHTS.append(dict(kind='vanity', pos=(x - .30, y, z0 + 1.45), aim=(x - 1.6, y, z0 + .9), power=26, angle=150, blend=1, r=.25))

    # 衣装ラック
    rx, ry = L.RACK
    m = T(rx, ry, z0)
    for s in (-1, 1):
        b.cyl((s * .92, 0, .09), (s * .92, 0, 1.66), .016, 'steel', seg=12, m=m)
        b.cyl((s * .92, -.26, .09), (s * .92, .26, .09), .016, 'steel', seg=12, m=m)
        for y in (-.24, .24):
            b.cyl((s * .92 - .012, y, .035), (s * .92 + .012, y, .035), .035, 'black', seg=16, bevel=.004, m=m)
    b.cyl((-.95, 0, 1.66), (.95, 0, 1.66), .016, 'steel', seg=12, m=m)
    b.cyl((-.92, 0, .13), (.92, 0, .13), .012, 'steel', seg=10, m=m)
    cloth = ['curtain', 'cloth_navy', 'black', 'cloth_cream', 'curtain', 'black', 'cloth_navy', 'cloth_cream', 'curtain', 'cloth_navy', 'black']
    for i, c in enumerate(cloth):
        q = m @ T(-.78 + i * .148, 0, 1.56) @ R(((i * 37) % 13) - 6, 'Z')
        b.cyl((0, 0, .0), (0, 0, .10), .004, 'steel', seg=6, m=q)
        for s in (-1, 1):
            b.cyl((0, 0, .012), (0, s * .19, -.045), .008, 'wood', seg=6, m=q)
        garment(b, q, .205 + .02 * (i % 3), (1.18, .92, 1.05, 1.30)[i % 4], c, i)

    # 機材ケース
    cx, cy = L.CASES
    for w, d, a, c, ox, rot in ((.42, .29, .06, .66, 0, 0), (.34, .25, .665, 1.09, -.03, 5)):
        q = T(cx + ox, cy, z0) @ R(rot, 'Z')
        b.box(-w, w, -d, d, a, c, 'black', bevel=.008, m=q)
        for sx in (-1, 1):
            for sy in (-1, 1):
                b.box(sx * w - .012, sx * w + .012, sy * d - .012, sy * d + .012, a, c, 'steel', bevel=.004, seg=1, m=q)
        for z in (a, a + (c - a) * .68, c):
            for sy in (-1, 1):
                b.box(-w, w, sy * d - .010, sy * d + .010, z - .012, z + .012, 'steel', bevel=.004, seg=1, m=q)
            for sx in (-1, 1):
                b.box(sx * w - .010, sx * w + .010, -d, d, z - .012, z + .012, 'steel', bevel=.004, seg=1, m=q)
        for x in (-.2, .2):
            b.box(x - .035, x + .035, d, d + .014, a + (c - a) * .60, a + (c - a) * .76, 'steel', bevel=.004, m=q)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.cyl((cx + sx * .34 - .012, cy + sy * .21, z0 + .03), (cx + sx * .34 + .012, cy + sy * .21, z0 + .03), .03, 'black', seg=14)

    # ソファと敷物
    m = T(L.SOFA[0], L.SOFA[1], z0)
    b.box(-.78, .78, -.36, .40, .10, .30, 'velvet', bevel=.03, seg=3, m=m)
    b.box(-.78, .78, .20, .42, .28, .84, 'velvet', bevel=.06, seg=4, m=m)
    for s in (-1, 1):
        a, c = sorted((s * .82, s * .64))
        b.box(a, c, -.38, .40, .10, .60, 'velvet', bevel=.06, seg=4, m=m)
        a, c = sorted((s * .012, s * .635))
        b.box(a, c, -.37, .20, .29, .44, 'velvet', bevel=.045, seg=4, m=m)
        for y in (-.30, .34):
            b.cyl((s * .72, y, 0), (s * .72, y, .11), .018, 'wood_dark', seg=12, r2=.026, m=m)
    b.box(-.62, -.26, .05, .16, .45, .78, 'cloth_cream', bevel=.05, seg=4, m=m @ T(0, .02, .02) @ R(-10, 'X'))
    b.box(-8.75, -6.45, 9.15, 10.75, z0, z0 + .012, 'carpet_red', bevel=.005, seg=1)

    # 譜面台
    for i, (x, y) in enumerate(L.STANDS):
        m = T(x, y, z0) @ R(-20 + i * 45, 'Z')
        for k in range(3):
            a = pi / 2 + k * 2 * pi / 3
            b.cyl((0, 0, .16), (.22 * cos(a), .22 * sin(a), .012), .009, 'black', seg=8, m=m)
        b.cyl((0, 0, .10), (0, 0, 1.06), .011, 'black', seg=10, m=m)
        q = m @ T(0, 0, 1.06) @ R(-28, 'X')
        b.box(-.24, .24, -.006, .006, -.02, .32, 'black', bevel=.004, m=q)
        b.box(-.24, .24, -.055, .006, -.025, -.012, 'black', bevel=.004, m=q)
        b.box(-.20, -.004, -.012, -.007, -.01, .27, 'ivory', bevel=0, m=q)
        b.box(.004, .20, -.012, -.007, -.01, .27, 'ivory', bevel=0, m=q)

    # スタンドに載せたスポットライト
    x, y = L.SPOT
    m = T(x, y, z0) @ R(35, 'Z')
    for k in range(3):
        a = k * 2 * pi / 3
        b.cyl((0, 0, .55), (.32 * cos(a), .32 * sin(a), .015), .012, 'black', seg=8, m=m)
    b.cyl((0, 0, .30), (0, 0, 1.55), .016, 'black', seg=12, m=m)
    q = m @ T(0, 0, 1.70) @ R(75, 'X')
    b.lathe([(0, -.20), (.07, -.19), (.105, -.15), (.115, -.05), (.115, .13), (.128, .14), (.128, .19), (.116, .19), (.113, .14), (0, .135)], 'black', m=q, seg=26)
    for s in (-1, 1):
        b.box(s * .13 - .005, s * .13 + .005, -.018, .018, 1.52, 1.72, 'black', bevel=.002, m=m)
    b.box(-.135, .135, -.018, .018, 1.515, 1.53, 'black', bevel=.002, m=m)

    # 幕を上げ下げする綱
    for y in (8.0, 9.4):
        b.box(x0 + .02, x0 + .12, y - .035, y + .035, z0, h, 'wood_dark', bevel=.006)
    b.box(x0 + .10, x0 + .17, 7.9, 9.5, z0 + .92, z0 + 1.0, 'wood_dark', bevel=.01, grain='y')
    for i in range(8):
        y = 8.17 + i * .152
        b.cyl((x0 + .185, y, z0 + .55), (x0 + .185, y, h), .011, 'rope', seg=8)
        b.cyl((x0 + .15, y, z0 + .96), (x0 + .235, y, z0 + .96), .010, 'steel', seg=8)
        for k in range(4):
            b.lathe([(.022, -.012), (.034, 0), (.022, .012)], 'rope', m=T(x0 + .20, y, z0 + .90 - k * .024) @ R(8 * (-1) ** k, 'X'), seg=12)
        b.lathe([(.045, 0), (.062, .06), (.055, .30), (.03, .33)], 'rope', m=T(x0 + .19, y, z0 + .44), seg=10)

    # 壁の時計
    q = T(-5.15, y0, z0 + 2.12) @ R(-90, 'X')
    b.lathe([(0, .028), (.145, .028), (.15, .045), (.165, .045), (.17, .03), (.17, 0)][::-1], 'brass', m=q, seg=36)
    b.lathe([(.146, .030), (0, .030)], 'ivory', m=q, seg=36)
    for k in range(12):
        b.box(-.004, .004, .115, .135, .030, .033, 'black', bevel=0, m=q @ R(30 * k, 'Z'))
    b.box(-.006, .006, -.015, .075, .033, .036, 'black', bevel=0, m=q @ R(-62, 'Z'))
    b.box(-.004, .004, -.02, .11, .036, .039, 'black', bevel=0, m=q @ R(25, 'Z'))

    # 廊下への扉(閉じたまま)
    yc = 10.55
    b.box(x0, x0 + .05, yc - .47, yc + .47, z0, z0 + 2.1, 'wood', bevel=.008)
    for s in (-1, 1):
        a, c = sorted((yc + s * .46, yc + s * .56))
        b.box(x0, x0 + .08, a, c, z0, z0 + 2.2, 'wood_dark', bevel=.01)
    b.box(x0, x0 + .08, yc - .56, yc + .56, z0 + 2.1, z0 + 2.2, 'wood_dark', bevel=.01, grain='y')
    b.cyl((x0 + .05, yc - .37, z0 + 1.0), (x0 + .11, yc - .37, z0 + 1.0), .012, 'brass', seg=12)
    b.cyl((x0 + .105, yc - .38, z0 + 1.0), (x0 + .105, yc - .26, z0 + 1.0), .010, 'brass', seg=12, bevel=.003)

    # 吊り下げ灯
    for x, y in ((-8.0, 9.5), (-5.75, 9.5)):
        m = T(x, y, 2.98)
        b.cyl((x, y, 3.10), (x, y, h), .006, 'black', seg=6)
        b.lathe([(.165, 0), (.155, .03), (.09, .10), (.04, .125), (.03, .16), (0, .165)], 'black', m=m, seg=28)
        b.lathe([(0, .11), (.05, .105), (.09, .09), (.15, .028), (.162, .002)][::-1], 'ivory', m=m, seg=28)
        b.lathe([(0, -.005), (.03, .005), (.04, .035), (.03, .065), (.015, .09)], 'lamp', m=m, seg=18)
        LIGHTS.append(dict(kind='back', pos=(x, y, 2.97), aim=(x, y, 0), power=115, angle=150, blend=.7, r=.07))
    return b


# GLBファイル -> 入れるモデル
GLB = {
    'hall': ['hall', 'glass'], 'stage': ['stage'], 'curtain': ['curtain'], 'rails': ['rails'], 'lights': ['lights'],
    'seat': ['seat', 'seat_end'], 'piano': ['piano', 'key_white', 'key_black'], 'plants': ['plants'],
    'door': ['door_L', 'door_R'], 'lobby': ['lobby'], 'backstage': ['backstage'],
}


def export():
    os.makedirs(MODELS, exist_ok=True)
    for name, obs in GLB.items():
        select(*[bpy.data.objects[o] for o in obs])
        bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS, name + '.glb'), export_format='GLB', use_selection=True,
                                  export_yup=True, export_image_format='NONE', export_apply=True, export_animations=False,
                                  export_materials='EXPORT', export_texcoords=True, export_normals=True)


def main():
    import json
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = materials.make()
    parts = [hall(), lights(), stage(), curtain(), lobby(), plants(), door_leaf('door_L', -1), door_leaf('door_R', 1), backstage()]
    for r in (rails(), seats(), piano()):
        parts += r
    for b in parts:
        ob = b.finish(mats, 50 if b.name == 'curtain' else 38)
        lightmap_uv(ob, margin=.004 if b.name.startswith(('seat', 'key', 'door')) else .0015, angle=88 if b.name == 'curtain' else 60)
        ob.data.calc_loop_triangles()
        print('MESH', ob.name, len(ob.data.loop_triangles), 'tris', [m.name for m in ob.data.materials])
    # 扉2枚は1枚の光テクスチャを左右で分け合う
    for i, n in enumerate(('door_L', 'door_R')):
        for l in bpy.data.objects[n].data.uv_layers['Lightmap'].data:
            l.uv = (l.uv[0] * .5 + i * .5, l.uv[1])
    export()
    for s, n in ((-1, 'door_L'), (1, 'door_R')):
        bpy.data.objects[n].location = (s * L.DOOR_W, -Y - L.WALL_T / 2, 0)
    os.makedirs(WORK, exist_ok=True)
    L.write()
    p = os.path.join(HERE, '..', 'public', 'assets', 'layout.json')
    d = json.load(open(p, encoding='utf-8'))
    d['keys'] = key_layout()
    json.dump(d, open(p, 'w', encoding='utf-8'), separators=(',', ':'))
    json.dump(LIGHTS, open(os.path.join(WORK, 'lights.json'), 'w'))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, 'hall.blend'))
    print('BUILD OK')


main()
