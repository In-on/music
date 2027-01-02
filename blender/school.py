"""学校の体育館と音楽室(教室)。形を作り、光を焼き込む。

blender -b -P blender/school.py -- [gym] [classroom] [bake]      名前を省くと両方。bake を付けないと形だけ
環境変数 SPP で焼き込みの細かさ。画面の座標は (x, z, -y)。歩ける場所と当たり判定は public/assets/{school,classroom}.json へ
"""
import json
import os
import sys
import time
from math import atan2, cos, degrees, hypot, pi, radians, sin

import bmesh
import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake as K
import materials
from kit import Builder, R, S, T, lightmap_uv, select

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, '..', 'public', 'assets')
GRAND, BENCH = 1.62, .12            # ピアノの大きさ(land.js の GRAND)と、椅子を寄せる長さ(world.js)
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
INFO, SPOTS = {}, {}
SOFT, WORLD = [], {}                 # 頂点の色に光を焼く形(花や葉。wedding.py)、空の明るさ
BLOCK = []                          # 影だけを落とす形(書き出さない)


def solid(room, x0, x1, y0, y1, z1, z0=0, tall=False):
    INFO[room]['boxes'].append({**dict(x0=round(x0, 3), x1=round(x1, 3), z0=round(-y1, 3), z1=round(-y0, 3), y0=z0, y1=round(z1, 3)), **(dict(tall=1) if tall else {})})


def quad(b, pts, mat, uv=None, nu=1, nv=1, grain='z'):
    """4点の面。pts は表から見て反時計回り。uv を渡すと絵の中の場所 (u0, v0, u1, v1)(v は上が0)"""
    m = bmesh.new()
    u = m.loops.layers.uv.new('UVMap')
    vs = [m.verts.new(p) for p in pts]
    f = m.faces.new(vs)
    if uv:
        u0, v0, u1, v1 = uv
        for l, c in zip(f.loops, ((u0, v1), (u1, v1), (u1, v0), (u0, v0))):
            l[u].uv = (c[0], 1 - c[1])
    b.add(m, mat, grain=grain, mode='keep' if uv else 'box', jitter=False)


def ribbon(b, path, w, mat, z=.004, closed=False):
    n = len(path)
    P = [Vector(p) for p in path]
    L, Q = [], []
    for i in range(n):
        a, c = P[i - 1] if i or closed else None, P[(i + 1) % n] if i < n - 1 or closed else None
        d1 = (P[i] - a).normalized() if a is not None else None
        d2 = (c - P[i]).normalized() if c is not None else None
        d1, d2 = d1 or d2, d2 or d1
        k = (Vector((-d1.y, d1.x)) + Vector((-d2.y, d2.x))).normalized()
        k /= max(.3, k.dot(Vector((-d1.y, d1.x))))
        L.append(P[i] + k * w / 2)
        Q.append(P[i] - k * w / 2)
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        quad(b, [(*Q[i], z), (*Q[j], z), (*L[j], z), (*L[i], z)], mat)


def arc(cx, cy, r, a0, a1, n=32):
    return [(cx + r * cos(radians(a0 + (a1 - a0) * i / n)), cy + r * sin(radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def side_wall(b, s, x, y0, y1, z0, z1, holes, mat, deep=.22):
    """x = s*x の壁。窓の穴 holes = [(y0, y1, z0, z1)](高さはみな同じ)を空け、枠の厚みを付ける"""
    def f(a0, a1, c0, c1, m=mat):
        q = [(s * x, a0, c0), (s * x, a1, c0), (s * x, a1, c1), (s * x, a0, c1)]
        quad(b, q if s < 0 else q[::-1], m)
    if not holes:
        f(y0, y1, z0, z1)
        return
    h0, h1 = holes[0][2:]
    f(y0, y1, z0, h0)
    f(y0, y1, h1, z1)
    e = [y0, *[v for h in holes for v in h[:2]], y1]
    for i in range(0, len(e), 2):
        f(e[i], e[i + 1], h0, h1)
    for a, c, _, _ in holes:
        X = s * (x + deep)
        for q in ([(s * x, a, h0), (X, a, h0), (X, a, h1), (s * x, a, h1)], [(X, c, h0), (s * x, c, h0), (s * x, c, h1), (X, c, h1)],
                  [(s * x, a, h1), (X, a, h1), (X, c, h1), (s * x, c, h1)], [(X, a, h0), (s * x, a, h0), (s * x, c, h0), (X, c, h0)]):
            quad(b, q if s > 0 else q[::-1], 'paint_white')


def window(b, p, s, x, a, c, h0, h1, mat='pane', cols=2, rows=3, frame='paint_grey', arch=False):
    """窓枠を b に、ガラス面を p に入れる。ガラスは焼くときに外す"""
    X = s * (x + .16)
    q = [(X, a, h0), (X, c, h0), (X, c, h1), (X, a, h1)]
    quad(p, q if s < 0 else q[::-1], mat)
    Y = sorted((s * (x + .10), s * (x + .15)))
    for i in range(cols + 1):
        y = a + (c - a) * i / cols
        b.box(*Y, y - .03, y + .03, h0, h1, frame, bevel=0)
    for i in range(rows + 1):
        z = h0 + (h1 - h0) * i / rows
        b.box(*Y, a, c, z - .025, z + .025, frame, bevel=0)


def area(room, pos, aim, w, h, power, color=(1, .96, .9)):
    SPOTS[room].append(dict(t='AREA', pos=pos, aim=aim, w=w, h=h, power=power, color=color))


def spot(room, pos, aim, power, angle=60, blend=.7, r=.15, color=(1, .86, .68)):
    SPOTS[room].append(dict(t='SPOT', pos=pos, aim=aim, power=power, angle=angle, blend=blend, r=r, color=color))


def drape(b, x0, x1, y, z0, z1, mat, fold=.30, amp=.09, nx=None, along='x', gather=None):
    """幕。fold ひだの間隔。gather(v) を渡すと、高さごとに幅をせばめる"""
    n = nx or max(12, int(abs(x1 - x0) / fold * 8))

    def fn(u, v):
        k = gather(v) if gather else 1
        x = x0 + (x1 - x0) * u * k
        t = (x1 - x0) * u
        o = amp * (sin(t * 2 * pi / fold + .5 * sin(t * 2.1)) + .25 * sin(t * 4 * pi / fold + .7)) * (1.1 - .25 * v)
        z = z0 + (z1 - z0) * v
        return (x, y + o, z, t, z) if along == 'x' else (y + o, x, z, t, z)
    b.grid(fn, n, 8, mat)


def fringe(b, x0, x1, y, z, fold=.30, amp=.09, h=.13):
    drape(b, x0, x1, y - .012, z - h, z + .02, 'gold', fold, amp)


# ======================================================================== 体育館
def gym():
    R_ = 'gym'
    X, Y0, Y1, EAVE, TOP = 10.0, -15.0, 8.0, 8.3, 10.9
    SX, SY, SH, SB, SZ = 6.5, 7.5, 1.0, 14.6, 6.3      # 舞台の開口の半分、前のふち、高さ、奥、開口の上
    INFO[R_] = dict(half=[X - .12, 15.0], z=[-SB + .1, -Y0 - .1], top=EAVE, spawn=[0, 0, 13.2], piano=[.15, SH, -10.6], door=[0, 14.9], boxes=[], lo=[-X, 0, -Y1], hi=[X, EAVE + 1.4, -Y0], at=[0, 2.2, 2.5])
    SPOTS[R_] = []
    a, p, g = Builder('gym'), Builder('gym_pane'), Builder('gymprops')

    # 床とコートの線
    quad(a, [(-X, Y0, 0), (X, Y0, 0), (X, SY, 0), (-X, SY, 0)], 'gym', grain='y')
    cx, y0, y1 = 7.0, -13.6, 6.0
    mid = (y0 + y1) / 2
    ribbon(a, [(-cx, y0), (cx, y0), (cx, y1), (-cx, y1)], .06, 'line_w', closed=True)
    ribbon(a, [(-cx, mid), (cx, mid)], .06, 'line_w')
    ribbon(a, arc(0, mid, 1.75, 0, 360, 48)[:-1], .06, 'line_w', closed=True)
    for s, y in ((1, y0), (-1, y1)):
        ribbon(a, [(-2.2, y), (-2.2, y + s * 5.0), (2.2, y + s * 5.0), (2.2, y)], .06, 'line_w')
        ribbon(a, arc(0, y + s * 5.0, 1.75, 0 if s > 0 else 180, 180 if s > 0 else 360), .06, 'line_w')
        ar = arc(0, y + s * 1.5, 6.1, 0 if s > 0 else 180, 180 if s > 0 else 360, 48)
        ribbon(a, [(ar[0][0], y), *ar, (ar[-1][0], y)], .06, 'line_w')
    ribbon(a, [(-4.5, mid - 8.2), (4.5, mid - 8.2), (4.5, mid + 8.2), (-4.5, mid + 8.2)], .05, 'line_r', z=.006, closed=True)
    for y in (mid - 2.9, mid + 2.9):
        ribbon(a, [(-4.5, y), (4.5, y)], .05, 'line_r', z=.006)
    for s in (-1, 1):
        for q in (-6.2, 6.2):
            ribbon(a, [(s * 8.9, mid + q - 3.2), (s * 5.4, mid + q - 3.2), (s * 5.4, mid + q + 3.2), (s * 8.9, mid + q + 3.2)], .04, 'line_b', z=.008)

    # 横の壁。下は木の板、上は白い壁と高い窓、途中にギャラリー
    HOLES = [(-14.0 + i * 3.55, -11.3 + i * 3.55, 4.75, 7.45) for i in range(6)]
    for s in (-1, 1):
        side_wall(a, s, X, Y0, Y1, 2.7, EAVE, HOLES, 'paint_white')
        quad(a, [(s * X, Y0, 0), (s * X, Y1, 0), (s * X, Y1, 2.7), (s * X, Y0, 2.7)][::1 if s < 0 else -1], 'wood_dark')
        for i in range(12):
            q0 = Y0 + i * 23 / 12
            x0, x1 = sorted((s * (X - .045), s * X))
            a.box(x0, x1, q0 + .012, q0 + 23 / 12 - .012, .14, 2.62, 'birch', bevel=.008, seg=1)
        x0, x1 = sorted((s * (X - .07), s * X))
        a.box(x0, x1, Y0, Y1, 0, .12, 'wood_dark', bevel=.01, seg=1)
        a.box(x0, x1, Y0, Y1, 2.62, 2.72, 'birch', bevel=.012, seg=1, grain='y')
        for h in HOLES:
            window(a, p, s, X, *h)
        # ギャラリーの床と手すり
        x0, x1 = sorted((s * (X - 1.15), s * X))
        a.box(x0, x1, Y0, Y1, 3.72, 3.86, 'paint_cream', bevel=.01, seg=1)
        a.box(x0, x1, Y0, Y1, 3.86, 3.88, 'birch', bevel=0, grain='y')
        e = s * (X - 1.12)
        for z in (4.06, 4.32, 4.58, 4.84):
            g.cyl((e, Y0, z), (e, Y1, z), .016 if z < 4.8 else .028, 'paint_grey', seg=6 if z < 4.8 else 8)
        for i in range(17):
            y = Y0 + .05 + i * 22.9 / 16
            g.cyl((e, y, 3.86), (e, y, 4.84), .018, 'paint_grey', seg=6)
        for i in range(7):
            y = Y0 + .6 + i * 3.55
            g.box(*sorted((s * (X - 1.0), s * X)), y - .04, y + .04, 3.56, 3.72, 'paint_grey', bevel=0)

    # 奥(入口)の壁と扉
    quad(a, [(X, Y0, 2.7), (-X, Y0, 2.7), (-X, Y0, EAVE), (X, Y0, EAVE)], 'paint_white')
    quad(a, [(X, Y0, 0), (-X, Y0, 0), (-X, Y0, 2.7), (X, Y0, 2.7)], 'wood_dark')
    for i in range(10):
        q = -X + i * 2
        if abs(q + 1) < 1.5:
            continue
        a.box(q + .012, q + 1.988, Y0, Y0 + .045, .14, 2.62, 'birch', bevel=.008, seg=1)
    a.box(-X, X, Y0, Y0 + .07, 2.62, 2.72, 'birch', bevel=.012, seg=1, grain='x')
    for s in (-1, 1):
        x0, x1 = sorted((s * .02, s * 1.55))
        g.box(x0, x1, Y0, Y0 + .07, .03, 2.45, 'paint_cream', bevel=.012)
        g.box(*sorted((s * .5, s * 1.1)), Y0 + .06, Y0 + .08, 1.35, 2.1, 'pane', bevel=0)
        g.box(*sorted((s * .10, s * .15)), Y0 + .07, Y0 + .14, .95, 1.45, 'steel', bevel=.012)
        g.box(*sorted((s * 1.55, s * 1.72)), Y0, Y0 + .10, 0, 2.62, 'wood_dark', bevel=.01)
    g.box(-1.72, 1.72, Y0, Y0 + .10, 2.45, 2.62, 'wood_dark', bevel=.01)
    # 得点板
    g.box(-5.9, -3.3, Y0, Y0 + .12, 5.0, 6.65, 'black', bevel=.02)
    quad(g, [(-3.36, Y0 + .125, 5.05), (-5.84, Y0 + .125, 5.05), (-5.84, Y0 + .125, 6.6), (-3.36, Y0 + .125, 6.6)], 'school', (1600 / 2048, 736 / 1024, 1, 1))

    # かまぼこ形の天井と、鉄骨の梁
    n = 18
    roof = lambda t: (-X + 2 * X * t, EAVE + (TOP - EAVE) * sin(pi * t) ** .8)
    for i in range(n):
        (x0, z0), (x1, z1) = roof(i / n), roof((i + 1) / n)
        for j in range(8):
            u0, u1 = Y0 + 23 * j / 8, Y0 + 23 * (j + 1) / 8
            quad(a, [(x0, u0, z0), (x0, u1, z0), (x1, u1, z1), (x1, u0, z1)], 'paint_white')
    for y, s in ((Y0, 1), (Y1, -1)):
        for i in range(n):
            (x0, z0), (x1, z1) = roof(i / n), roof((i + 1) / n)
            q = [(x0, y, EAVE), (x0, y, z0), (x1, y, z1), (x1, y, EAVE)]
            quad(a, q if s > 0 else q[::-1], 'paint_white')
    for k in range(7):
        y = Y0 + .6 + k * 3.55
        up = [roof(i / 14) for i in range(15)]
        lo = [(x * .985, z - .62 - .10 * sin(pi * i / 14)) for i, (x, z) in enumerate(up)]
        for row, r, dz in ((up, .05, -.07), (lo, .045, 0)):
            for (x0, z0), (x1, z1) in zip(row, row[1:]):
                g.cyl((x0, y, z0 + dz), (x1, y, z1 + dz), r, 'paint_grey', seg=6)
        for i in range(14):
            g.cyl((lo[i][0], y, lo[i][1]), (up[i + 1][0], y, up[i + 1][1] - .07), .022, 'paint_grey', seg=5)
            g.cyl((lo[i][0], y, lo[i][1]), (up[i][0], y, up[i][1] - .07), .022, 'paint_grey', seg=5)
    for s in (-.45, 0, .45):
        for i in range(6):
            x, y = s * X * 1.25, Y0 + 2.4 + i * 3.55
            z = 8.75
            g.cyl((x, y, z + .28), (x, y, roof((x + X) / 2 / X)[1]), .012, 'paint_grey', seg=5)
            g.lathe([(.30, 0), (.30, .03), (.24, .10), (.10, .17), (.09, .28), (0, .29)], 'paint_grey', m=T(x, y, z), seg=18)
            g.lathe([(0, .012), (.285, .012)], 'highbay', m=T(x, y, z) @ R(180, 'X'), seg=18)
            spot(R_, (x, y, z - .06), (x, y, 0), 105, 128, .6, .25, (1, .93, .82))

    # ---- 舞台 ----
    quad(a, [(-SX - .3, SY, SH), (SX + .3, SY, SH), (SX + .3, SB, SH), (-SX - .3, SB, SH)], 'stage', grain='x')
    a.box(-X, X, SY - .05, SY + .02, SH - .07, SH, 'wood_dark', bevel=.012, grain='x')
    quad(a, [(-X, SY, 0), (X, SY, 0), (X, SY, SH), (-X, SY, SH)], 'wood_dark')
    for i in range(10):                                  # 舞台の下の引き戸
        q = -X + i * 2
        a.box(q + .02, q + 1.98, SY - .03, SY, .10, SH - .10, 'birch', bevel=.008, seg=1, grain='x')
        if 2 < i < 7:
            a.box(q + .94, q + 1.06, SY - .036, SY - .028, .48, .54, 'black', bevel=0)
    for s in (-1, 1):                                    # 開口の両わきと、舞台へ上がる段
        quad(a, [(s * X, Y1, SH), (s * SX, Y1, SH), (s * SX, Y1, EAVE), (s * X, Y1, EAVE)][::1 if s < 0 else -1], 'paint_white')
        quad(a, [(s * X, SY, SH), (s * X, Y1, SH), (s * SX, Y1, SH), (s * SX, SY, SH)][::1 if s > 0 else -1], 'stage')
        x0, x1 = sorted((s * (SX + .22), s * (X - .01)))
        for i in range(2):
            w = (x1 - x0) / 2
            a.box(x0 + i * w + .012, x0 + (i + 1) * w - .012, Y1 - .045, Y1, SH + .04, 3.55, 'birch', bevel=.008, seg=1)
        a.box(*sorted((s * (SX - .02), s * (SX + .22))), Y1 - .14, Y1 + .22, SH, SZ + .24, 'wood', bevel=.02)
        for i in range(4):
            z = SH - .25 * i
            if i:
                a.box(*sorted((s * 4.55, s * 6.25)), SY - .30 * i, SY - .30 * (i - 1) - (.04 if i == 1 else 0), 0, z, 'birch', bevel=.008, seg=1, grain='x')
                a.box(*sorted((s * 4.55, s * 6.25)), SY - .30 * i - .01, SY - .30 * i + .03, z - .02, z + .004, 'line_w', bevel=0)
                solid(R_, *sorted((s * 4.55, s * 6.25)), SY - .30 * i, SY + .1, z)
        solid(R_, *sorted((s * (SX + .02), s * (X + .5))), SY - .02, SB + 1, 9, tall=True)
        # 拡声器
        g.box(*sorted((s * 7.3, s * 7.95)), Y1 - .42, Y1 - .02, 5.1, 6.5, 'black', bevel=.03)
        g.box(*sorted((s * 7.35, s * 7.90)), Y1 - .43, Y1 - .415, 5.15, 6.45, 'carpet', bevel=0)
    solid(R_, -SX - .1, SX + .1, SY - .02, SB + 1, SH)
    quad(a, [(-SX, Y1, SZ), (SX, Y1, SZ), (SX, Y1, EAVE), (-SX, Y1, EAVE)], 'paint_white')
    a.box(-SX - .22, SX + .22, Y1 - .14, Y1 + .22, SZ, SZ + .26, 'wood', bevel=.02, grain='x')
    a.box(-SX, SX, Y1 - .15, Y1 - .13, SZ + .10, SZ + .15, 'gold', bevel=0)
    g.box(-.62, .62, Y1 - .07, Y1, 6.78, 8.02, 'gold', bevel=.05)
    quad(g, [(-.56, Y1 - .075, 6.84), (.56, Y1 - .075, 6.84), (.56, Y1 - .075, 7.96), (-.56, Y1 - .075, 7.96)], 'school', (1604 / 2048, 516 / 1024, 1820 / 2048, 732 / 1024))
    quad(g, [(4.0, Y1 - .065, 6.95), (4.9, Y1 - .065, 6.95), (4.9, Y1 - .065, 7.85), (4.0, Y1 - .065, 7.85)], 'school', (1824 / 2048, 512 / 1024, 1, 736 / 1024))
    g.box(3.94, 4.96, Y1 - .06, Y1, 6.89, 7.91, 'black', bevel=.03)

    # 舞台の中。横と奥は木の反響板、上は黒
    W = SX + .9
    for s in (-1, 1):
        quad(a, [(s * W, Y1, SH), (s * W, SB, SH), (s * W, SB, 7.4), (s * W, Y1, 7.4)][::1 if s < 0 else -1], 'wood_dark')
        quad(a, [(s * SX, Y1, SH), (s * W, Y1, SH), (s * W, Y1, 7.4), (s * SX, Y1, 7.4)][::1 if s < 0 else -1], 'black')
        quad(a, [(s * (SX + .3), SY, SH), (s * W, SY, SH), (s * W, SB, SH), (s * (SX + .3), SB, SH)][::1 if s > 0 else -1], 'stage')
    quad(a, [(-W, SB, SH), (W, SB, SH), (W, SB, 7.4), (-W, SB, 7.4)], 'wood_dark')
    quad(a, [(-W, Y1, 7.4), (-W, SB, 7.4), (W, SB, 7.4), (W, Y1, 7.4)], 'black')
    for i in range(7):                                   # 奥の反響板。ゆるい弧に並べる
        x = -4.8 + i * 1.6
        y = 14.15 - .035 * x * x
        m = T(x, y, SH) @ R(180 - 4.0 * x, 'Z')
        pts = [(-.78, 0), (.78, 0)] + [(.78 - 1.56 * k / 8, .05 + .13 * sin(pi * k / 8)) for k in range(9)]
        a.prism(pts, .02, 4.5, 'birch', bevel=.006, seg=1, m=m)
    for s in (-1, 1):
        for k, (y, w) in enumerate(((8.75, 1.75), (10.4, 1.35), (12.05, 1.0))):
            x0 = s * (SX + .45)
            drape(g, x0, x0 - s * w, y, SH + .02, 7.2, 'curtain', .26, .085)
            solid(R_, *sorted((x0 + s * .5, x0 - s * (w - .05))), y - .12, y + .12, 7.2, tall=True)
    drape(g, -SX - .3, SX + .3, 8.45, 5.35, 7.2, 'curtain', .30, .08)
    fringe(g, -SX - .3, SX + .3, 8.45, 5.36, .30, .08)
    for y in (10.1, 11.9):
        drape(g, -SX - .3, SX + .3, y, 5.75, 7.2, 'black', .30, .05)
    for y in (9.3, 11.1):
        g.cyl((-SX, y, 6.35), (SX, y, 6.35), .03, 'black', seg=6)
        for i in range(8):
            x = -5.25 + i * 1.5
            g.lathe([(0, -.14), (.09, -.13), (.11, .12), (.10, .12), (0, .08)], 'black', m=T(x, y, 6.15) @ R(180, 'X'), seg=12)
            g.lathe([(0, .121), (.095, .121)], 'highbay', m=T(x, y, 6.15) @ R(180, 'X'), seg=12)
            spot(R_, (x, y, 5.98), (x * .55, y + .3, SH), 300, 74, .8, .12)
    for x in (-4.2, -1.4, 1.4, 4.2):                     # 前からの明かり
        spot(R_, (x, 2.5, 7.9), (x * .35, 10.6, 1.6), 2400, 32, .8, .12)

    # バスケットのゴール。入口の壁に1つ、ギャラリーの下に4つ
    def hoop(m, arm):
        g.box(-.90, .90, -.02, .02, 2.75, 3.80, 'line_w', bevel=.008, m=m)
        for q in ((-.90, .90, 2.75, 2.80), (-.90, .90, 3.75, 3.80), (-.90, -.85, 2.75, 3.80), (.85, .90, 2.75, 3.80), (-.30, .30, 2.98, 3.02), (-.30, .30, 3.40, 3.44), (-.30, -.26, 2.98, 3.44), (.26, .30, 2.98, 3.44)):
            g.box(q[0], q[1], -.026, -.018, q[2], q[3], 'hoop' if abs(q[0]) < .5 else 'black', bevel=0, m=m)
        ring = [(.225 * cos(2 * pi * k / 20), -.40 + .225 * sin(2 * pi * k / 20)) for k in range(20)]
        g.sweep(ring, [(.011 * cos(2 * pi * k / 6), 3.05 + .011 * sin(2 * pi * k / 6)) for k in range(6)], 'hoop', closed=True, m=m)
        g.box(-.06, .06, -.18, -.02, 3.0, 3.06, 'hoop', bevel=.004, m=m)
        for k in range(12):                              # 網
            t0, t1, t2 = 2 * pi * k / 12, 2 * pi * (k + .5) / 12, 2 * pi * (k + 1) / 12
            for A, B in ((t0, t1), (t2, t1)):
                g.cyl((.22 * cos(A), -.40 + .22 * sin(A), 3.04), (.15 * cos(B), -.40 + .15 * sin(B), 2.80), .005, 'line_w', seg=4, m=m)
                g.cyl((.15 * cos(B), -.40 + .15 * sin(B), 2.80), (.12 * cos(A), -.40 + .12 * sin(A), 2.60), .005, 'line_w', seg=4, m=m)
        for x in (-.5, .5):
            for z in (2.95, 3.6):
                g.cyl((x, .02, z), (x, arm, z), .022, 'paint_grey', seg=6, m=m)
            g.cyl((x, .05, 2.95), (x, arm, 3.6), .016, 'paint_grey', seg=6, m=m)
    hoop(T(0, Y0 + 1.25, 0) @ R(180, 'Z'), 1.25)
    for s in (-1, 1):
        for y in (-9.9, .3):
            hoop(T(s * (X - 1.35), y, .10) @ R(-90 * s, 'Z'), 1.35)

    # 客席のいす
    for r in range(4):
        y = 4.3 - r * 1.25
        for s in (-1, 1):
            for i in range(4):
                m = T(s * (1.35 + i * .78), y, 0) @ S(1.12, 1.12, 1.12)
                g.box(-.21, .21, -.20, .20, .42, .46, 'mat_blue', bevel=.015, seg=1, m=m)
                g.box(-.20, .20, -.235, -.21, .62, .82, 'mat_blue', bevel=.01, seg=1, m=m @ T(0, 0, 0))
                for x in (-.215, .215):
                    g.cyl((x, .24, .01), (x, -.235, .84), .011, 'steel', seg=5, m=m)
                    g.cyl((x, -.24, .01), (x, .17, .43), .011, 'steel', seg=5, m=m)
                for yy in (.24, -.24):
                    g.cyl((-.215, yy, .012), (.215, yy, .012), .011, 'steel', seg=5, m=m)
            x0, x1 = sorted((s * 1.05, s * 4.0))
            solid(R_, x0, x1, y - .28, y + .28, .94)

    # すみの用具: 跳び箱、マット、ボールのかご
    for i in range(6):
        w, l, z = .62 - i * .045, .36 - i * .03, i * .22
        m = T(-8.6, -12.9, z)
        pts = lambda k: [(-w + k, -l + k * .5), (w - k, -l + k * .5), (w - k, l - k * .5), (-w + k, l - k * .5)]
        g.prism(pts(.01), 0, .215, 'birch' if i < 5 else 'cloth_ivory', bevel=.008, seg=1, m=m, grain='x')
    solid(R_, -9.3, -7.95, -13.3, -12.5, 1.34)
    for i in range(5):
        g.box(-9.75, -7.95, -11.0, -9.6 + .02 * (i % 2), i * .11, i * .11 + .105, 'mat_blue' if i % 2 else 'mat_green', bevel=.02, seg=2)
    solid(R_, -9.75, -7.95, -11.0, -9.6, .55)
    bx, by = 8.7, -12.9
    for z in (.28, .85):
        for q in ((bx - .55, by - .4, bx + .55, by - .4), (bx - .55, by + .4, bx + .55, by + .4), (bx - .55, by - .4, bx - .55, by + .4), (bx + .55, by - .4, bx + .55, by + .4)):
            g.cyl((q[0], q[1], z), (q[2], q[3], z), .014, 'steel', seg=6)
    for x in (-.55, .55):
        for y in (-.4, .4):
            g.cyl((bx + x, by + y, .06), (bx + x, by + y, .88), .014, 'steel', seg=6)
            g.lathe([(0, -.05), (.045, -.03), (.05, 0), (.045, .03), (0, .05)], 'black', m=T(bx + x, by + y, .05) @ R(90, 'Y'), seg=10)
    g.box(bx - .55, bx + .55, by - .4, by + .4, .26, .28, 'steel', bevel=0)

    def ball(x, y, z, r=.155):
        g.lathe([(r * cos(radians(t)), r * sin(radians(t))) for t in range(-90, 91, 15)], 'hoop', m=T(x, y, z) @ R(x * 90, 'X'), seg=16)
        for q in (0, 90):
            g.sweep([(r * 1.004 * cos(2 * pi * k / 24), r * 1.004 * sin(2 * pi * k / 24)) for k in range(24)], [(-.004, -.006), (.004, -.006), (.004, .006), (-.004, .006)], 'black', closed=True, m=T(x, y, z) @ R(x * 90, 'X') @ R(q, 'X'))
    for k, (x, y) in enumerate(((-.36, -.2), (0, -.2), (.36, -.2), (-.36, .18), (0, .18), (.36, .18))):
        ball(bx + x, by + y, .44)
    for x, y in ((-.18, 0), (.2, -.02)):
        ball(bx + x, by + y, .70)
    ball(6.6, -11.4, .155)
    solid(R_, bx - .6, bx + .6, by - .45, by + .45, .95)

    for s in (-1, 1):
        for h in HOLES:
            area(R_, (s * (X + .05), (h[0] + h[1]) / 2, 6.1), (0, (h[0] + h[1]) / 2, 2.2), 2.5, 2.5, 95, (.80, .90, 1))
    SPOTS[R_].append(dict(t='SUN', dir=(-.80, .22, -.62), power=14, color=(1, .86, .62)))
    INFO[R_]['lights'] = None
    return [a, g], p


# ======================================================================== 音楽室(学校の教室)
def classroom():
    R_ = 'classroom'
    X, Y0, Y1, H = 6.6, -6.5, 6.5, 4.9
    KX, KY = 3.1, 3.5                                    # ドラムセットの真ん中。たたく人は奥(+y)に座り、客席(-y)を向く
    INFO[R_] = dict(half=[X - .14, Y1], z=[-Y1 + .1, -Y0 - .1], top=H - .25, spawn=[3.5, 0, 5.1], yaw=.42, piano=[-2.6, 0, -4.2], door=[4.5, 6.4], boxes=[], lo=[-X, 0, -Y1], hi=[X, H, -Y0], at=[-.6, 1.9, 1.2])
    SPOTS[R_] = []
    a, p, g, dark = Builder('classroom'), Builder('classroom_pane'), Builder('classroomprops'), Builder('dark')
    UV = lambda x0, y0, x1, y1: (x0 / 2048, y0 / 1024, x1 / 2048, y1 / 1024)

    # 床・天井・壁
    quad(a, [(-X, Y0, 0), (X, Y0, 0), (X, Y1, 0), (-X, Y1, 0)], 'parquet', grain='y')
    quad(a, [(-X, Y0, H), (-X, Y1, H), (X, Y1, H), (X, Y0, H)], 'tiles', grain='y')
    HOLES = [(-5.9, -.25, 1.42, 4.12), (.25, 5.9, 1.42, 4.12)]
    side_wall(a, -1, X, Y0, Y1, 0, H, HOLES, 'wall_cream', deep=.26)
    side_wall(a, 1, X, Y0, Y1, 0, H, [], 'wall_cream')
    quad(a, [(-X, Y1, 0), (X, Y1, 0), (X, Y1, H), (-X, Y1, H)], 'wall_cream')
    quad(a, [(X, Y0, 0), (-X, Y0, 0), (-X, Y0, H), (X, Y0, H)], 'wall_cream')
    for q in ((-X, X, Y1 - .05, Y1), (-X, X, Y0, Y0 + .05)):
        a.box(*q, 0, .14, 'door_tan', bevel=.012, seg=1, grain='x')
        a.box(*q, H - .10, H, 'metal_grey', bevel=.012, seg=1, grain='x')
    for s in (-1, 1):
        q = (*sorted((s * (X - .05), s * X)), Y0, Y1)
        a.box(*q, 0, .14, 'door_tan', bevel=.012, seg=1, grain='y')
        a.box(*q, H - .10, H, 'metal_grey', bevel=.012, seg=1, grain='y')
    a.box(-X, -X + .55, Y0, Y1, H - .42, H, 'wall_cream', bevel=.02)                     # 窓の上の梁
    a.box(X - .55, X, Y0, Y1, H - .42, H, 'wall_cream', bevel=.02)
    for x0, x1, y0, y1 in ((-X, -X + .34, 6.05, Y1), (-X, -X + .34, Y0, -6.05), (X - .62, X, 2.55, 3.15)):      # 柱
        a.box(x0, x1, y0, y1, 0, H - .40, 'wall_cream', bevel=.02)
    solid(R_, X - .62, X + 1, 2.55, 3.15, 6, tall=True)

    # 窓。2段に分かれた引き違い窓。外には手すりと、木と空の絵
    for y0, y1, h0, h1 in HOLES:
        x0, x1 = -X - .19, -X - .11
        zm = 3.12
        for z, t in ((h0, .045), (zm, .05), (h1, .045)):
            a.box(x0, x1, y0, y1, z - t, z + t, 'metal_grey', bevel=.008, seg=1, grain='y')
        for i in range(5):
            y = y0 + (y1 - y0) * i / 4
            a.box(x0 + (.03 if i % 2 else 0), x1 + (.03 if i % 2 else 0), y - .038, y + .038, h0, zm, 'metal_grey', bevel=.008, seg=1)
            a.box(x0, x1, y - .032, y + .032, zm, h1, 'metal_grey', bevel=.008, seg=1)
        a.box(-X - .02, -X + .13, y0 - .1, y1 + .1, h0 - .07, h0, 'paint_white', bevel=.012, grain='y')
        g.cyl((-X + .16, y0 - .22, 4.30), (-X + .16, y1 + .22, 4.30), .022, 'chrome', seg=8)
        for e, sg, w in ((y0 - .18, 1, .92), (y1 + .18, -1, .92)):                            # 白いうすいカーテン
            drape(g, e, e + sg * w, -X + .16, 1.05, 4.28, 'sheer', .15, .045, nx=44, along='y', gather=lambda v: .55 + .45 * min(1, abs(v - .30) / .5) ** .9)
            g.box(-X + .10, -X + .23, *sorted((e - sg * .02, e + sg * .54)), 1.98, 2.06, 'paint_cream', bevel=.02)
    for z in (1.50, 1.80):
        p.cyl((-X - 1.3, Y0 - 3, z), (-X - 1.3, Y1 + 3, z), .028, 'rail_out', seg=6)
    for i in range(46):
        y = Y0 - 3 + i * .42
        p.cyl((-X - 1.3, y, .6), (-X - 1.3, y, 1.80), .012, 'rail_out', seg=5)
    for k in range(-2, 3):                               # 鏡うつしにつないで、ななめからのぞいても切れないようにする
        y0, y1 = -14 + k * 28, 14 + k * 28
        quad(p, [(-X - 7, y0, -3.2), (-X - 7, y1, -3.2), (-X - 7, y1, 10.8), (-X - 7, y0, 10.8)], 'view', (0, 0, 1, 1) if k % 2 == 0 else (1, 0, 0, 1))

    # 前の壁: 五線の黒板、時計、拡声器、本棚、換気口
    BY = Y1
    g.box(-4.08, 2.88, BY - .07, BY, 1.52, 3.56, 'alumi', bevel=.014, grain='x')
    quad(g, [(-4.0, BY - .074, 1.60), (2.8, BY - .074, 1.60), (2.8, BY - .074, 3.48), (-4.0, BY - .074, 3.48)], 'board', UV(4, 4, 2044, 568))
    g.box(-4.0, 2.8, BY - .18, BY - .06, 1.49, 1.53, 'alumi', bevel=.008, grain='x')
    for x, c in ((-1.3, 'line_w'), (-1.16, 'hoop'), (.9, 'line_w'), (1.06, 'mat_blue')):
        g.cyl((x, BY - .12, 1.542), (x + .10, BY - .125, 1.542), .009, c, seg=8)
    for x in (.1, 1.9):
        g.box(x, x + .24, BY - .16, BY - .08, 1.53, 1.59, 'mat_blue', bevel=.01)
    m = T(-.62, BY, 4.10)
    g.lathe([(.37, 0), (.37, .05), (.345, .065), (.335, .05)], 'alumi', m=m @ R(90, 'X'), seg=40)
    g.cyl((-.62, BY - .046, 4.10), (-.62, BY, 4.10), .34, 'line_w', seg=40)
    e = .335
    quad(g, [(-.62 - e * .98, BY - .050, 4.10 - e * .98), (-.62 + e * .98, BY - .050, 4.10 - e * .98), (-.62 + e * .98, BY - .050, 4.10 + e * .98), (-.62 - e * .98, BY - .050, 4.10 + e * .98)][:0] or
         [(-.62 - .237, BY - .050, 4.10 - .237), (-.62 + .237, BY - .050, 4.10 - .237), (-.62 + .237, BY - .050, 4.10 + .237), (-.62 - .237, BY - .050, 4.10 + .237)], 'board', UV(192 - 136, 792 - 136, 192 + 136, 792 + 136))
    for x in (-3.55, 2.30):
        g.box(x - .30, x + .30, BY - .46, BY - .03, 3.72, 4.52, 'black', bevel=.03)
        for z, r in ((3.98, .19), (4.34, .10)):
            g.lathe([(r, .0), (r * .96, .012), (r * .5, -.03), (0, -.01)], 'leather', m=T(x, BY - .462, z) @ R(90, 'X'), seg=24)
    for z0, z1, mt in ((2.72, 3.22, 'metal_grey'), (1.72, 2.22, 'metal_grey')):                # 換気口
        x0, x1 = (3.35, 4.25) if z0 > 2 else (3.05, 4.25)
        g.box(x0, x1, BY - .035, BY, z0, z1, mt, bevel=.01)
        for k in range(8):
            z = z0 + .07 + k * (z1 - z0 - .14) / 7
            g.box(x0 + .06, x1 - .06, BY - .05, BY - .03, z - .012, z + .012, 'alumi', bevel=0, grain='x')
    for i in range(8):                                   # 黒板の下の物入れ
        x = -4.05 + i * .865
        a.box(x + .008, x + .857, BY - .10, BY, .14, 1.36, 'cab_white', bevel=.01, seg=1)
        g.box(x + .76 if i % 2 == 0 else x + .07, x + .80 if i % 2 == 0 else x + .11, BY - .115, BY - .10, .68, .86, 'alumi', bevel=.004)
    for k in range(7):
        g.box(-.45, .25, BY - .115, BY - .098, .86 + k * .05, .878 + k * .05, 'metal_grey', bevel=0, grain='x')
    a.box(-4.08, 2.90, BY - .14, BY, 1.36, 1.40, 'cab_white', bevel=.008, grain='x')
    solid(R_, -4.1, 2.9, BY - .14, BY + 1, 1.4)

    COL = ('line_r', 'mat_blue', 'cloth_cream', 'mat_green', 'book_o', 'line_b', 'line_w', 'book_p')

    def books(x0, x1, y, z, h, out, seed, m=None, dep=.24):
        """背表紙を out(-y 向き) にそろえて並べる"""
        x, k = x0, seed
        while x < x1 - .05:
            w = .032 + .028 * ((k * 7) % 5) / 4
            t = h * (.74 + .24 * ((k * 5) % 4) / 3)
            g.box(x, x + w, y + .01 * (k % 3), y + dep, z, z + t, COL[(k * 3 + k // 4) % 8], bevel=0, m=m)
            x += w + .003
            k += 1

    def shelf(x0, x1, y0, y1, z1, rows, mat, m=None, seed=0, full=True):
        """前が開いた本棚。前は -y"""
        for q in ((x0, x0 + .045), (x1 - .045, x1)):
            g.box(*q, y0, y1, 0, z1, mat, bevel=.008, seg=1, m=m)
        g.box(x0, x1, y1 - .03, y1, 0, z1, mat, bevel=0, m=m)
        for i in range(rows + 1):
            z = .08 + (z1 - .125) * i / rows
            g.box(x0 + .02, x1 - .02, y0 + .004, y1, z, z + .04, mat, bevel=.005, seg=1, m=m, grain='x')
            if i < rows:
                books(x0 + .07, x1 - (.07 if (i + seed) % 3 else .35), y0 + .07, z + .04, (z1 - .125) / rows - .06, 0, seed + i * 11, m=m, dep=y1 - y0 - .14)
    shelf(-5.85, -4.25, 6.02, 6.46, 3.05, 5, 'birch', seed=2)
    for i in range(6):                                   # 本棚の上の、そろいのファイル
        g.box(-5.78 + i * .245, -5.55 + i * .245, 6.06, 6.42, 3.05, 3.48, 'mat_blue' if i % 2 else 'line_b', bevel=.01)
        g.box(-5.72 + i * .245, -5.61 + i * .245, 6.052, 6.062, 3.24, 3.38, 'line_w', bevel=0)
    solid(R_, -5.9, -4.2, 6.0, 8, 3.1, tall=True)
    # 窓ぎわの低い本棚と、譜面の引き出し
    m = T(-X + .02, -3.2, 0) @ R(90, 'Z')
    shelf(-1.4, 1.4, -.50, -.02, 1.15, 2, 'birch', m=m, seed=5)
    solid(R_, -X - 1, -X + .54, -4.65, -1.75, 1.15)
    for k in range(2):
        y = 3.05 + k * .92
        g.box(-X + .02, -X + .50, y, y + .90, .02, 1.16, 'metal_grey', bevel=.015)
        for i in range(6):
            for j in range(2):
                g.box(-X + .495, -X + .512, y + .04 + j * .42, y + .44 + j * .42, .07 + i * .18, .225 + i * .18, 'paint_grey', bevel=.006, seg=1)
                g.box(-X + .51, -X + .52, y + .18 + j * .42, y + .30 + j * .42, .13 + i * .18, .15 + i * .18, 'alumi', bevel=0)
    solid(R_, -X - 1, -X + .54, 3.0, 4.95, 1.16)

    # 右の壁: 教室の引き戸、掲示板、背の高い戸棚
    def door(m, lit):
        """引き戸。壁は y=0、手前が -y"""
        g.box(-1.02, 1.02, -.10, 0, 0, 3.42, 'metal_grey', bevel=.014, m=m)
        for s in (-1, 1):
            x0, x1 = sorted((s * .02, s * .94))
            y = -.145 if s > 0 else -.125
            g.box(x0, x1, y, y + .04, .03, 2.62, 'door_tan', bevel=.01, m=m)
            g.box(x0 + .20, x1 - .20, y - .006, y + .002, 1.25, 2.28, 'metal_grey', bevel=.006, m=m)
            g.box(x0 + .24, x1 - .24, y - .010, y, 1.29, 2.24, lit, bevel=0, m=m)
            g.box(*sorted((s * .80, s * .86)), y - .012, y + .002, 1.00, 1.24, 'alumi', bevel=.004, m=m)
            g.box(x0 + .03, x1 - .03, -.118, -.10, 2.78, 3.30, lit, bevel=0, m=m)
        g.box(-1.02, 1.02, -.15, -.02, 2.62, 2.74, 'metal_grey', bevel=.01, m=m, grain='x')
    door(T(X, 4.75, 0) @ R(-90, 'Z'), 'frost')
    door(T(4.5, Y0, 0) @ R(180, 'Z'), 'frost')
    m = T(X, -.55, 0) @ R(-90, 'Z')                      # 手前(-y)が部屋の中
    for i in range(3):
        x0 = -1.5 + i * 1.0
        g.box(x0 + .005, x0 + .995, -.60, 0, .04, 2.95, 'birch', bevel=.012, m=m)
        for z0, z1 in ((.10, 1.05), (1.12, 2.88)):
            for j in range(2):
                q0 = x0 + .03 + j * .475
                g.box(q0, q0 + .465, -.625, -.60, z0, z1, 'paint_cream', bevel=.008, m=m)
                if z0 > 1:
                    g.box(q0 + .07, q0 + .395, -.630, -.622, z0 + .1, z1 - .1, 'frost', bevel=0, m=m)
                g.box(q0 + (.42 if j == 0 else .025), q0 + (.44 if j == 0 else .045), -.645, -.622, z0 + .35, z0 + .60, 'alumi', bevel=.004, m=m)
    solid(R_, X - .64, X + 1, -2.08, .98, 3, tall=True)
    g.box(X - .05, X, -5.7, -2.55, 1.35, 3.35, 'birch', bevel=.014)
    quad(g, [(X - .052, -2.63, 1.43), (X - .052, -5.62, 1.43), (X - .052, -5.62, 3.27), (X - .052, -2.63, 3.27)], 'board', UV(1604, 604, 2044, 1020))
    for i in range(4):
        y = -2.80 - i * .70
        quad(g, [(X - .058, y, 1.92 - .05 * (i % 2)), (X - .058, y - .60, 1.92 - .05 * (i % 2)), (X - .058, y - .60, 2.78 - .05 * (i % 2)), (X - .058, y, 2.78 - .05 * (i % 2))], 'board', UV(401 + i * 300, 601, 679 + i * 300, 999))
    g.box(X - .62, X - .04, -5.5, -4.1, .62, .70, 'black', bevel=.012)                         # 電子オルガン
    for y in (-5.4, -4.2):
        g.box(X - .55, X - .1, y - .03, y + .03, 0, .62, 'black', bevel=.008)
    g.box(X - .60, X - .30, -5.42, -4.18, .70, .735, 'line_w', bevel=.004)
    for i in range(24):
        if i % 7 not in (2, 6):
            g.box(X - .50, X - .30, -5.39 + i * .0505, -5.36 + i * .0505, .735, .755, 'black', bevel=.002, seg=1)
    g.box(X - .30, X - .05, -5.45, -4.15, .70, .90, 'black', bevel=.015)
    solid(R_, X - .66, X + 1, -5.6, -4.0, .95)

    # うしろの壁: 白い戸棚と、その上の楽器ケース
    for i in range(8):
        x0 = -6.15 + i * 1.06
        g.box(x0, x0 + .045, Y0, Y0 + .58, .05, 2.60, 'cab_white', bevel=.006, seg=1)
        g.box(x0 + 1.015, x0 + 1.06, Y0, Y0 + .58, .05, 2.60, 'cab_white', bevel=.006, seg=1)
        g.box(x0 + .04, x0 + 1.02, Y0, Y0 + .03, .05, 2.60, 'paint_cream', bevel=0)
        for k, z in enumerate((.05, .60, 1.12, 1.24, 1.70, 2.14, 2.55)):
            g.box(x0 + .04, x0 + 1.02, Y0, Y0 + .54, z, z + .04, 'cab_white', bevel=.004, seg=1, grain='x')
        mm = T(x0 + .53, Y0 + .58, 0) @ R(180, 'Z')
        for k, (z, h) in enumerate(((.64, .44), (1.28, .38), (1.74, .36), (2.18, .33), (.09, .46))):
            books(-.46, .46 - .2 * ((i * 3 + k) % 4 == 0), .12, z, h, 0, i * 5 + k * 3, m=mm, dep=.30)
        for j in range(2):                               # 枠だけの戸
            q = x0 + .02 + j * .51
            for z0, z1 in ((.07, 1.17), (1.21, 2.58)):
                for b0, b1, c0, c1 in ((q, q + .055, z0, z1), (q + .455, q + .51, z0, z1), (q, q + .51, z0, z0 + .06), (q, q + .51, z1 - .06, z1)):
                    g.box(b0, b1, Y0 + .58, Y0 + .605, c0, c1, 'cab_white', bevel=.005, seg=1)
                g.box(*((q + .47, q + .49) if j == 0 else (q + .02, q + .04)), Y0 + .603, Y0 + .625, (z0 + z1) / 2 - .09, (z0 + z1) / 2 + .09, 'alumi', bevel=.004)
    a.box(-6.17, 2.35, Y0, Y0 + .62, 2.60, 2.65, 'cab_white', bevel=.008, grain='x')
    a.box(-6.17, 2.35, Y0, Y0 + .54, 0, .06, 'metal_grey', bevel=0, grain='x')
    solid(R_, -7, 2.37, Y0 - 1, Y0 + .64, 2.7, tall=True)
    for i, (x, k) in enumerate(((-5.5, 1.22), (-4.75, 1.0), (-4.1, 1.12), (-3.45, .86), (-2.0, .78), (-1.45, .9), (-.2, 1.0))):      # ギターの形のケース
        pts = [(.30 * k * (1 if t > 180 else .92) * cos(radians(t)), .32 * k * sin(radians(t)) + .32 * k) for t in range(190, 351, 16)]
        pts += [(.20 * k, .62 * k), (.25 * k, .80 * k), (.19 * k, 1.0 * k), (.09 * k, 1.08 * k), (.11 * k, 1.42 * k), (-.11 * k, 1.42 * k), (-.09 * k, 1.08 * k), (-.19 * k, 1.0 * k), (-.25 * k, .80 * k), (-.20 * k, .62 * k)]
        g.prism([(u, v) for u, v in pts], -.11, .11, 'leather', bevel=.03, seg=2, m=T(x, Y0 + .30, 2.66) @ R(90, 'X') @ R((-3, 4, -2, 3, 0, -4, 2)[i], 'Z'))
    for x, w, h in ((.75, .62, .62), (1.55, .70, .74)):
        g.box(x - w / 2, x + w / 2, Y0 + .08, Y0 + .52, 2.65, 2.65 + h, 'leather', bevel=.04, seg=3)
        for s in (-1, 1):
            g.box(x + s * w * .3 - .03, x + s * w * .3 + .03, Y0 + .515, Y0 + .53, 2.65 + h * .45, 2.65 + h * .58, 'chrome', bevel=.004)
    g.box(4.0, 5.0, Y0, Y0 + .05, 3.62, 4.12, 'line_b', bevel=.012)
    for k in range(3):
        g.box(4.1, 4.9 - .25 * (k == 2), Y0 + .05, Y0 + .054, 3.96 - k * .11, 3.99 - k * .11, 'line_w', bevel=0)

    # 天井の蛍光灯
    for x in (-3.3, 0, 3.3):
        for y in (-4.2, -.9, 2.4):
            g.box(x - .17, x + .17, y - 1.02, y + 1.02, H - .10, H, 'paint_white', bevel=.02, grain='y')
            g.box(x - .125, x + .125, y - .96, y + .96, H - .125, H - .095, 'tube', bevel=.012, grain='y')
            area(R_, (x, y, H - .14), (x, y, 0), .26, 1.95, 36, (1, .92, .84))

    # 折りたたみいす。黒板の方を向ける
    for y, xs in ((-1.55, [-3.0 + i * 1.02 for i in range(5)]), (-3.05, [-2.49 + i * 1.02 for i in range(5)])):
        for i, x in enumerate(xs):
            m = T(x, y, 0) @ R((-3, 2, -1, 3, -2)[i], 'Z') @ S(1.28, 1.28, 1.28)
            g.box(-.215, .215, -.18, .21, .42, .455, 'seat_blue', bevel=.016, seg=2, m=m)
            g.box(-.205, .205, -.245, -.222, .63, .82, 'seat_blue', bevel=.016, seg=2, m=m @ T(0, 0, 0))
            for q in (-.225, .225):
                g.cyl((q, .25, .012), (q, -.245, .845), .012, 'chrome', seg=6, m=m)
                g.cyl((q * .94, -.27, .012), (q * .94, .17, .43), .012, 'chrome', seg=6, m=m)
                for yy in (.25, -.27):
                    g.cyl((q, yy - .02, .012), (q, yy + .02, .012), .018, 'black', seg=6, m=m)
            g.cyl((-.225, -.245, .845), (.225, -.245, .845), .012, 'chrome', seg=6, m=m)
            for yy, z in ((.25, .03), (-.27, .03)):
                g.cyl((-.215, yy, z), (.215, yy, z), .010, 'chrome', seg=6, m=m)
        solid(R_, xs[0] - .32, xs[-1] + .32, y - .34, y + .32, 1.10)

    # 譜面台
    for x, y, an in ((-5.75, 1.9, 205), (1.28, 2.55, 172), (5.55, 1.55, 130)):
        m = T(x, y, 0) @ R(an, 'Z') @ S(1.18, 1.18, 1.18)
        for k in range(3):
            t = 2 * pi * k / 3 + .5
            g.cyl((0, 0, .17), (.26 * cos(t), .26 * sin(t), .012), .011, 'black', seg=6, m=m)
        g.cyl((0, 0, .10), (0, 0, 1.06), .014, 'black', seg=8, m=m)
        q = m @ T(0, .03, 1.17) @ R(-24, 'X')
        g.box(-.27, .27, -.006, .006, -.16, .19, 'black', bevel=.008, m=q)
        g.box(-.27, .27, -.055, 0, -.168, -.15, 'black', bevel=.004, m=q)
        for i in range(5):
            for j in range(3):
                g.cyl((-.2 + i * .1, -.0065, -.06 + j * .08), (-.2 + i * .1, -.009, -.06 + j * .08), .012, 'paint_grey', seg=6, m=q)
        solid(R_, x - .2, x + .2, y - .2, y + .2, 1.4)

    # ---- ドラムセット ----
    K = T(KX, KY, 0)
    a.box(KX - 1.62, KX + 1.62, KY - 1.08, KY + 1.52, 0, .014, 'rug_grey', bevel=.004, seg=1)
    PARTS = {}

    def shell(name, m, r, h, lugs, hoopy=.022, deep='drum_red', front=False):
        """たいこ。m は打つ面の真ん中で、+z が表"""
        g.lathe([(r * .97, -h), (r, -h), (r, 0), (r * .97, 0)], deep, m=m, seg=40)
        for z0 in (-.028, -h + .006):
            g.lathe([(r + .002, z0), (r + hoopy, z0), (r + hoopy, z0 + .022), (r + .002, z0 + .022)], 'chrome', m=m, seg=40)
            g.lathe([(r + .012, z0 + .020), (r + hoopy, z0 + .020), (r + hoopy, z0 + .034), (r + .008, z0 + .034)], 'chrome', m=m, seg=40)
        g.lathe([(r + .006, -.004), (r * .97, .006), (r * .5, .008), (0, .008)], 'skin_w', m=m, seg=40)
        g.lathe([(0, -h - .004), (r, -h - .004)][::1], 'skin_w', m=m, seg=40)
        for k in range(lugs):
            q = m @ R(360 * (k + .5) / lugs, 'Z')
            g.box(r - .004, r + .022, -.014, .014, -h * .5 - .045, -h * .5 + .045, 'chrome', bevel=.006, m=q)
            g.cyl((r + .016, 0, -h + .01), (r + .016, 0, .012), .005, 'chrome', seg=6, m=q)
        if name:
            c = m @ Vector((0, 0, .008))
            n_ = (m.to_3x3() @ Vector((0, 0, 1))).normalized()
            PARTS[name] = dict(at=[round(v, 4) for v in (c.x, c.z, -c.y)], up=[round(v, 4) for v in (n_.x, n_.z, -n_.y)], r=r)

    def leg3(x, y, z0, r, top):
        """三脚。top まで棒を立てる"""
        for k in range(3):
            t = 2 * pi * k / 3 + .6
            e = (x + r * cos(t), y + r * sin(t), .03)
            g.cyl((x, y, z0), e, .013, 'chrome', seg=8, m=K)
            g.cyl((x + r * .55 * cos(t), y + r * .55 * sin(t), z0 * .46), (x, y, z0 * .42), .009, 'chrome', seg=6, m=K)
            g.cyl((e[0] - .035 * cos(t), e[1] - .035 * sin(t), .045), (e[0] + .02 * cos(t), e[1] + .02 * sin(t), .022), .022, 'black', seg=8, m=K)
        g.cyl((x, y, z0 * .35), (x, y, top * .62), .017, 'chrome', seg=10, m=K)
        g.cyl((x, y, top * .60), (x, y, top), .011, 'chrome', seg=8, m=K)
        g.cyl((x, y, top * .58), (x, y, top * .63), .024, 'chrome', seg=10, m=K)

    # バスドラム。打つ面は奥、飾りの面は客席側
    BR, BZ = .47, .50
    fr, bk = -.66, -.12
    kk = K @ T(0, bk, BZ) @ R(-90, 'X')
    shell('kick', kk, BR, bk - fr, 10, .0)
    for yy in (fr - .004, bk - .036):
        g.sweep([((BR + .012) * cos(2 * pi * k / 48), (BR + .012) * sin(2 * pi * k / 48)) for k in range(48)], [(-.022, 0), (.022, 0), (.022, .04), (-.022, .04)], 'drum_red', closed=True, m=K @ T(0, yy + .04, BZ) @ R(90, 'X'))
    for s in (-1, 1):
        g.cyl((s * .40, fr + .16, .30), (s * .66, fr + .02, .03), .014, 'chrome', seg=8, m=K)
        g.cyl((s * .64, fr + .03, .05), (s * .675, fr + .01, .018), .022, 'black', seg=8, m=K)
    # ペダル
    g.box(-.055, .055, bk + .08, bk + .44, .03, .045, 'chrome', bevel=.004, m=K @ T(0, 0, .02) @ R(0, 'X'))
    for s in (-1, 1):
        g.cyl((s * .07, bk + .10, .02), (s * .07, bk + .10, .34), .010, 'chrome', seg=8, m=K)
    g.cyl((-.08, bk + .10, .34), (.08, bk + .10, .34), .010, 'chrome', seg=8, m=K)
    g.cyl((0, bk + .10, .33), (0, bk + .055, .56), .007, 'chrome', seg=6, m=K)
    g.cyl((0, bk + .075, .57), (0, bk + .012, .565), .032, 'skin_w', seg=12, m=K)
    # タム2つ。奥(たたく人)へ傾ける
    for name, x, r, h in (('tom1', .255, .215, .24), ('tom2', -.265, .235, .27)):
        m = K @ T(x, -.19, 1.235) @ R(-4 if x > 0 else 4, 'Y') @ R(-24, 'X')
        shell(name, m, r, h, 6)
        g.cyl((x * .32, -.36, BZ + BR - .02), (x * .32, -.33, 1.06), .018, 'chrome', seg=10, m=K)
        g.cyl((x * .32, -.33, 1.05), (x * .62, -.27, 1.07), .014, 'chrome', seg=8, m=K)
    # スネア(右きき: 左ひざの前 = +x)
    shell('snare', K @ T(.40, .36, .87) @ R(-5, 'X'), .245, .19, 8)
    leg3(.40, .36, .42, .30, .67)
    for k in range(3):
        t = 2 * pi * k / 3 + .2
        g.cyl((.40, .36, .60), (.40 + .24 * cos(t), .36 + .24 * sin(t), .69), .010, 'chrome', seg=6, m=K)
    # フロアタム
    shell('floor', K @ T(-.66, .34, .82) @ R(-4, 'X') @ R(4, 'Y'), .305, .48, 8)
    for k in range(3):
        t = 2 * pi * k / 3 + .5
        x, y = -.66 + .335 * cos(t), .34 + .335 * sin(t)
        g.cyl((x, y, .03), (x, y, .66), .011, 'chrome', seg=8, m=K)
        g.cyl((x, y, 0), (x, y, .05), .020, 'black', seg=8, m=K)
        g.box(x - .025, x + .025, y - .025, y + .025, .50, .56, 'chrome', bevel=.006, m=K)
    # シンバルの台。シンバルそのものは、ゆれるようにゲームの中で作る(ここでは影だけ)
    def cymbal(name, x, y, z, r, tilt, turn, base, two=False):
        leg3(x, y, .50, .31, z - .02)
        m = K @ T(x, y, z) @ R(turn, 'Z') @ R(tilt, 'X')
        g.cyl((0, 0, -.03), (0, 0, .075), .008, 'chrome', seg=8, m=m)
        g.cyl((0, 0, .045), (0, 0, .068), .020, 'black', seg=10, m=m)
        dark.lathe([(r, 0), (r * .3, .03), (0, .05)], 'black', m=m, seg=32)
        c, n_ = m @ Vector((0, 0, .02)), (m.to_3x3() @ Vector((0, 0, 1))).normalized()
        PARTS[name] = dict(at=[round(v, 4) for v in (c.x, c.z, -c.y)], up=[round(v, 4) for v in (n_.x, n_.z, -n_.y)], r=r, cymbal=1)
    cymbal('hat', .93, .22, 1.10, .245, 0, 0, 0)
    g.box(.93 - .045, .93 + .045, .30, .58, .03, .045, 'black', bevel=.004, m=K)
    cymbal('crash', .80, -.40, 1.62, .37, -18, 24, 0)
    cymbal('ride', -.84, -.34, 1.50, .43, -16, -26, 0)
    # いす
    m = K @ T(0, 1.00, 0)
    g.lathe([(0, .52), (.24, .52), (.255, .54), (.255, .595), (.235, .62), (0, .625)], 'leather', m=m, seg=32)
    g.cyl((0, 1.0, .25), (0, 1.0, .53), .022, 'chrome', seg=10, m=K)
    leg3(0, 1.0, .36, .27, .50)
    INFO[R_]['drums'] = dict(seat=[KX, .625, -(KY + 1.0)], leave=[KX - 1.55, 0, -(KY + .55)], at=[KX, 0, -KY], parts=PARTS)
    solid(R_, KX - 1.05, KX + 1.12, KY - .68, KY + .62, 1.28)
    solid(R_, KX - .25, KX + .25, KY + .75, KY + 1.25, .64)
    g.box(4.62, 5.35, 5.80, 6.30, .02, .78, 'black', bevel=.03)                                # アンプ
    g.box(4.67, 5.30, 5.79, 5.805, .07, .60, 'carpet', bevel=0)
    for i in range(6):
        g.cyl((4.74 + i * .09, 5.80, .68), (4.74 + i * .09, 5.775, .68), .016, 'chrome', seg=10)
    solid(R_, 4.55, 5.4, 5.7, 7, .8)

    # 光: 窓からの朝の日ざしと青空、天井の蛍光灯
    for y0, y1, h0, h1 in HOLES:
        area(R_, (-X - .24, (y0 + y1) / 2, (h0 + h1) / 2), (0, (y0 + y1) / 2, 1.2), y1 - y0 - .1, h1 - h0 - .1, 205, (.84, .91, 1))
    SPOTS[R_].append(dict(t='SUN', dir=(.80, -.22, -.47), power=17, color=(1, .76, .46)))
    BLOCK[:] = [dark]
    return [a, g], p


# ======================================================================== 仕上げ
def piano_block(room):
    """影だけのために、ゲームと同じ場所へピアノを置く"""
    bpy.ops.import_scene.gltf(filepath=os.path.join(ASSETS, 'models', 'piano.glb'))
    obs = [o for o in bpy.context.selected_objects]
    px, py, pz = INFO[room]['piano']
    M = T(px + .3 * GRAND, -pz - 7.05 * GRAND, py - .5 * GRAND) @ S(GRAND, GRAND, GRAND)
    for o in obs:
        if o.name.startswith('key_'):
            o.hide_render = True
    for o in obs:
        if o.parent is None:
            o.matrix_world = M @ o.matrix_world
    bpy.context.view_layer.update()
    return obs


def piano_solids(room):
    L = json.load(open(os.path.join(ASSETS, 'layout.json'), encoding='utf-8'))
    px, py, pz = INFO[room]['piano']
    for b in L['colliders']:
        if b.get('tag') not in ('piano', 'bench'):
            continue
        k = BENCH if b['tag'] == 'bench' else 0
        f = lambda v: px + (v + .3) * GRAND
        h = lambda v: pz + (v + 7.05) * GRAND
        INFO[room]['boxes'].append(dict(x0=round(f(b['x0'] + k), 3), x1=round(f(b['x1'] + k), 3), z0=round(h(b['z0']), 3), z1=round(h(b['z1']), 3), y0=py, y1=round(py + (min(b['y1'], 2.0) - .5) * GRAND, 3), **(dict(grand=1) if b['tag'] == 'piano' else {})))


def lamps(room):
    for i, d in enumerate(SPOTS[room]):
        l = bpy.data.lights.new(f'{room}{i}', d['t'])
        l.color = d['color']
        l.energy = d['power']
        o = bpy.data.objects.new(l.name, l)
        if d['t'] == 'SUN':
            l.angle = radians(1.2)
            o.rotation_euler = Vector(d['dir']).to_track_quat('-Z', 'Y').to_euler()
        else:
            o.location = d['pos']
            if d['t'] == 'POINT':
                l.shadow_soft_size = d['r']
            else:
                o.rotation_euler = (Vector(d['aim']) - Vector(d['pos'])).to_track_quat('-Z', 'Y').to_euler()
        if d['t'] == 'SPOT':
            l.spot_size, l.spot_blend, l.shadow_soft_size = radians(d['angle']), d['blend'], d['r']
        if d['t'] == 'AREA':
            l.shape, l.size, l.size_y = 'RECTANGLE', d['w'], d['h']
        bpy.context.scene.collection.objects.link(o)


def cycles(spp):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    pr = bpy.context.preferences.addons['cycles'].preferences
    pr.compute_device_type = 'OPTIX'
    pr.get_devices()
    for d in pr.devices:
        d.use = d.type == 'OPTIX'
    c = sc.cycles
    c.device, c.samples, c.use_denoising = 'GPU', spp, True
    c.max_bounces, c.diffuse_bounces, c.sample_clamp_indirect, c.blur_glossy = 8, 5, 4, 1
    c.caustics_reflective = c.caustics_refractive = False
    bk = sc.render.bake
    bk.use_pass_direct = bk.use_pass_indirect = True
    bk.use_pass_color, bk.use_clear, bk.margin_type = False, True, 'EXTEND'
    return sc


def one(name, build, size, spp):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = materials.make()
    BLOCK.clear()
    SOFT.clear()
    parts, panes = build()
    obs = []
    for b in [*parts, panes]:
        o = b.finish(mats, 38)
        if b is not panes:
            lightmap_uv(o, margin=.0011, angle=60)
        o.data.calc_loop_triangles()
        print('MESH', o.name, len(o.data.loop_triangles), flush=True)
        obs.append(o)
    piano_solids(name)
    select(*obs)
    bpy.ops.export_scene.gltf(filepath=os.path.join(ASSETS, 'models', name + '.glb'), export_format='GLB', use_selection=True, export_yup=True, export_image_format='NONE',
                              export_apply=True, export_animations=False, export_materials='EXPORT', export_texcoords=True, export_normals=True)
    if 'bake' not in ARGS:
        return
    soft = [f() for f in SOFT]
    obs[-1].hide_render = True
    for m in mats.values():                              # 焼き込みでは、灯り自身は光らせない(光は別に置いてある)
        m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 0
    piano_block(name)
    for b in BLOCK:
        b.finish(mats, 38)
    lamps(name)
    sc = cycles(spp)
    sc.world = bpy.data.worlds.new('w')
    if name in WORLD:
        sc.world.use_nodes = True
        sc.world.node_tree.nodes['Background'].inputs[0].default_value = (*WORLD[name][0], 1)
        sc.world.node_tree.nodes['Background'].inputs[1].default_value = WORLD[name][1]
    for s in soft:
        s.bake(sc)
    if soft:
        type(soft[0]).export(soft, os.path.join(ASSETS, 'models', name + '_soft.glb'))
    for o, n in zip(obs[:-1], size):
        t = time.time()
        img = bpy.data.images.new('lm', n, n, alpha=False, float_buffer=True)
        for m in bpy.data.materials:
            if not m.node_tree:
                continue
            nt = m.node_tree
            nd = nt.nodes.get('LM') or nt.nodes.new('ShaderNodeTexImage')
            nd.name = 'LM'
            nd.image = img
            nt.nodes.active = nd
        o.data.uv_layers.active = o.data.uv_layers['Lightmap']
        select(o)
        sc.render.bake.margin = max(3, n // 256)
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'})
        px = np.empty(n * n * 4, np.float32)
        img.pixels.foreach_get(px)
        top = K.write(o.name, px, n, K.island_ids([o], n) if o.name == name else None)
        INFO[name].setdefault('light', {})[o.name] = round(top, 4)
        print(f'BAKED {o.name} {n}px top={top:.2f} {time.time() - t:.0f}s', flush=True)


def run(rooms, files):
    """rooms 名前: 作る関数。files 名前: 広さと当たり判定を入れるファイル"""
    spp, full = int(os.environ.get('SPP', 256)), int(os.environ.get('SIZE', 4096))
    for n in [n for n in rooms if n in ARGS] or rooms:
        path = os.path.join(ASSETS, files[n])
        old = json.load(open(path, encoding='utf-8')) if os.path.exists(path) else {}
        one(n, rooms[n], (full, full // 2), spp)
        INFO[n].pop('lights', None)
        INFO[n].setdefault('light', old.get(n, {}).get('light', {}))
        old[n] = INFO[n]
        json.dump(old, open(path, 'w', encoding='utf-8'), separators=(',', ':'))
    print('SCHOOL OK')


if __name__ == '__main__':                               # 公開した後は同じ名前で書きかえられないので、音楽室は別のファイルにした
    run(dict(gym=gym, classroom=classroom), dict(gym='school.json', classroom='classroom.json'))
