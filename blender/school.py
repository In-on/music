"""学校の体育館と、コンサートホール風の音楽室。形を作り、光を焼き込む。

blender -b -P blender/school.py -- [gym] [music] [bake]      名前を省くと両方。bake を付けないと形だけ
環境変数 SPP で焼き込みの細かさ。画面の座標は (x, z, -y)。歩ける場所と当たり判定は public/assets/school.json へ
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


# ======================================================================== 音楽室
def music():
    R_ = 'music'
    X, Y0, Y1, H = 8.0, -9.6, 9.0, 6.6
    SH, FRONT = .40, 3.5
    INFO[R_] = dict(half=[X - .14, 9], z=[-Y1 + .45, -Y0 - .1], top=H - .5, spawn=[0, .75, 8.3], piano=[.15, SH, -5.9], door=[0, 9.5], boxes=[], lo=[-X, 0, -Y1], hi=[X, H, -Y0], at=[0, 2.0, -1.5])
    SPOTS[R_] = []
    a, p, g = Builder('music'), Builder('music_pane'), Builder('musicprops')

    # 客席の床。奥へ行くほど1段ずつ高い
    TIERS = [(FRONT, -.2, 0), (-.2, -2.5, .25), (-2.5, -4.8, .5), (-4.8, Y0, .75)]
    for i, (f, r, z) in enumerate(TIERS):
        quad(a, [(-X, r, z), (X, r, z), (X, f, z), (-X, f, z)], 'floor', grain='x')
        if z:
            quad(a, [(X, f, z - .25), (-X, f, z - .25), (-X, f, z), (X, f, z)], 'wood_dark')
            a.box(-X, X, f - .05, f + .015, z - .035, z + .004, 'wood', bevel=.008, seg=1, grain='x')
            for s in (-1, 1):
                a.box(*sorted((s * 1.05, s * X)), f - .012, f + .018, z - .06, z - .045, 'brass', bevel=0)
            solid(R_, -X - 1, X + 1, Y0 - 1, f, z)
        # 真ん中の赤いじゅうたん
        quad(a, [(-.95, r, z + .008), (.95, r, z + .008), (.95, f + (.016 if z else 0), z + .008), (-.95, f + (.016 if z else 0), z + .008)], 'carpet_red')
        if z:
            quad(a, [(.95, f + .018, z - .25), (-.95, f + .018, z - .25), (-.95, f + .018, z + .008), (.95, f + .018, z + .008)], 'carpet_red')

    # 舞台。前のふちは、ゆるい弧
    edge = lambda x: FRONT - .75 * (1 - (x / X) ** 2)
    n = 28
    xs = [-X + 2 * X * i / n for i in range(n + 1)]
    a.prism([(x, edge(x) - .02) for x in xs] + [(X, Y1), (-X, Y1)], SH - .04, SH, 'stage', bevel=.012, grain='x', jitter=False)
    a.prism([(x, edge(x) + .02) for x in xs] + [(X, Y1), (-X, Y1)], 0, SH - .03, 'wood', bevel=0)
    a.sweep([(x, edge(x) + .02) for x in xs], [(-.02, .30), (0, .30), (0, .325), (-.02, .325)], 'brass')
    a.prism([(x * .42, edge(x * .42) - .34) for x in xs] + [(3.36, FRONT), (-3.36, FRONT)], 0, .2, 'stage', bevel=.012, grain='x', jitter=False)
    for i in range(16):
        x = -X + (i + .5) * X / 8
        solid(R_, x - X / 16, x + X / 16, edge(x), Y1 + 1, SH)
        if abs(x) < 3.3:
            solid(R_, x - X / 16, x + X / 16, edge(x) - .33, Y1, .2)

    # 横の壁。左は高い窓、右は肖像画の並ぶ木の壁
    HOLES = [(-8.3 + i * 2.75, -6.5 + i * 2.75, 1.75, 5.05) for i in range(4)]
    for s in (-1, 1):
        side_wall(a, s, X, Y0, Y1, 0, H, HOLES if s < 0 else [], 'plaster')
        x0, x1 = sorted((s * (X - .06), s * X))
        for i in range(9):
            q = Y0 + i * (FRONT - Y0) / 8 if i < 8 else None
            if q is None:
                continue
            w = (FRONT - Y0) / 8
            a.box(x0, x1, q + .01, q + w - .01, 0, 1.62, 'wood', bevel=.008, seg=1)
        a.box(*sorted((s * (X - .10), s * X)), Y0, FRONT, 1.60, 1.68, 'wood_dark', bevel=.012, grain='y')
        if s > 0:                                        # 音をやわらげる縦格子
            for q0, q1 in ((-9.4, -7.6), (2.1, 3.3)):
                a.box(x0, x1, q0, q1, 1.68, 5.9, 'slat', bevel=0)
        a.box(*sorted((s * (X - .14), s * X)), Y0, Y1, 5.95, 6.10, 'wood_dark', bevel=.02, grain='y')
    for h in HOLES:
        window(a, p, -1, X, *h, mat='pane_dusk', cols=2, rows=4, frame='wood_dark')
        for e, sg in ((h[0] - .30, 1), (h[1] + .30, -1)):       # たばねたカーテン
            drape(g, e, e + sg * .62, -X + .17, .95, 5.45, 'cloth_ivory', .17, .05, nx=26, along='y', gather=lambda v: .42 + .58 * min(1, abs(v - .36) / .5) ** .9)
            g.box(-X + .08, -X + .27, *sorted((e - sg * .03, e + sg * .33)), 2.50, 2.60, 'gold', bevel=.02)
        g.cyl((-X + .17, h[0] - .5, 5.50), (-X + .17, h[1] + .5, 5.50), .028, 'brass', seg=10)
        for e in (h[0] - .5, h[1] + .5):
            g.lathe([(0, -.05), (.045, -.02), (.045, .02), (0, .05)], 'brass', m=T(-X + .17, e, 5.50) @ R(90, 'X'), seg=12)
    # 奥(入口)の壁と扉
    quad(a, [(X, Y0, .75), (-X, Y0, .75), (-X, Y0, H), (X, Y0, H)], 'plaster')
    for s in (-1, 1):
        a.box(*sorted((s * 1.9, s * X)), Y0, Y0 + .06, .75, 5.9, 'slat', bevel=0)
        g.box(*sorted((s * .015, s * 1.45)), Y0, Y0 + .08, .77, 3.35, 'wood', bevel=.015)
        for z0, z1 in ((.95, 1.85), (2.0, 3.15)):
            g.box(*sorted((s * .2, s * 1.25)), Y0 + .075, Y0 + .095, z0, z1, 'wood_dark', bevel=.015)
        g.cyl((s * .11, Y0 + .15, 1.55), (s * .11, Y0 + .15, 2.25), .018, 'brass', seg=10)
        for z in (1.6, 2.2):
            g.cyl((s * .11, Y0 + .08, z), (s * .11, Y0 + .15, z), .012, 'brass', seg=8)
        g.box(*sorted((s * 1.45, s * 1.66)), Y0, Y0 + .12, .75, 3.55, 'wood_dark', bevel=.02)
    g.box(-1.66, 1.66, Y0, Y0 + .12, 3.35, 3.58, 'wood_dark', bevel=.02)
    m = T(0, Y0 + .09, 4.45)
    g.lathe([(.42, 0), (.46, .03), (.46, .06), (.40, .07)], 'wood_dark', m=m @ R(-90, 'X'), seg=32)
    quad(g, [(.40, Y0 + .13, 4.05), (-.40, Y0 + .13, 4.05), (-.40, Y0 + .13, 4.85), (.40, Y0 + .13, 4.85)], 'school', (1824 / 2048, 512 / 1024, 1, 736 / 1024))

    # 舞台の奥。真ん中に五線の黒板、そのまわりを、ふくらんだ木の反響板が囲む
    quad(a, [(-X, Y1, 0), (X, Y1, 0), (X, Y1, H), (-X, Y1, H)], 'wood_dark')
    BY = 8.55
    a.box(-3.5, 3.5, BY, Y1, SH, 5.2, 'wood', bevel=.01)
    g.box(-3.02, 3.02, BY - .07, BY, 1.52, 3.18, 'wood', bevel=.02, grain='x')
    quad(g, [(-2.9, BY - .075, 1.64), (2.9, BY - .075, 1.64), (2.9, BY - .075, 3.06), (-2.9, BY - .075, 3.06)], 'school', (4 / 2048, 4 / 1024, 2044 / 2048, 508 / 1024))
    g.box(-2.9, 2.9, BY - .17, BY - .06, 1.49, 1.53, 'wood_dark', bevel=.008, grain='x')
    for x, c in ((-1.2, 'line_w'), (-1.05, 'hoop'), (1.4, 'line_w')):
        g.cyl((x, BY - .12, 1.542), (x + .09, BY - .125, 1.542), .008, c, seg=8)
    g.box(.2, .38, BY - .15, BY - .09, 1.53, 1.575, 'mat_blue', bevel=.008)
    for i in range(6):                                   # 黒板の上の反響板
        x = -2.9 + i * 1.16
        pts = [(-.56, 0), (.56, 0)] + [(.56 - 1.12 * k / 8, .04 + .14 * sin(pi * k / 8)) for k in range(9)]
        a.prism(pts, 3.45, 5.75, 'birch', bevel=.006, seg=1, m=T(x, BY, 0) @ R(180, 'Z'))
    for s in (-1, 1):
        for i in range(5):
            t = (i + .5) / 5
            x, y = s * (3.75 + 3.9 * t ** .8), BY - .02 - 4.3 * t ** 1.9
            x2, y2 = s * (3.75 + 3.9 * (t + .02) ** .8), BY - .02 - 4.3 * (t + .02) ** 1.9
            an = degrees(atan2(y2 - y, x2 - x)) + (0 if s < 0 else 180)
            w = 1.22
            pts = [(-w / 2, 0), (w / 2, 0)] + [(w / 2 - w * k / 8, .05 + .17 * sin(pi * k / 8)) for k in range(9)]
            m = T(x, y, 0) @ R(an, 'Z')
            a.prism(pts, SH, 5.75, 'birch', bevel=.006, seg=1, m=m)
        for i in range(11):                              # 反響板の外側へは、歩いても、カメラも出ない
            t = i / 10
            solid(R_, *sorted((s * (3.75 + 3.9 * t ** .8 - .22), s * 9)), BY - .02 - 4.3 * t ** 1.9 - .30, 10, 7, tall=True)

    # 天井。木の格天井に、ゆるく波うつ反響板を浮かべる
    quad(a, [(-X, Y0, H), (-X, Y1, H), (X, Y1, H), (X, Y0, H)], 'ceiling')
    for i in range(7):
        y = Y0 + 1.3 + i * 2.6
        a.box(-X, X, y - .09, y + .09, H - .22, H, 'wood_dark', bevel=.01, seg=1, grain='x')
    for x in (-5.3, 5.3):
        a.box(x - .09, x + .09, Y0, Y1, H - .20, H, 'wood_dark', bevel=.01, seg=1, grain='y')
    for k, (y, w, z, tilt) in enumerate(((6.2, 2.0, 5.55, -14), (3.6, 2.0, 5.72, -8), (1.0, 2.0, 5.85, -3), (-1.6, 2.0, 5.92, 0), (-4.2, 2.0, 5.92, 0))):
        for s, x in ((-1, -2.45), (1, 2.45)):
            m = T(x, y, z) @ R(tilt, 'X')
            a.sweep([(0, -w / 2), (0, w / 2)], [(-2.3 + 4.6 * i / 14, -.16 * sin(pi * i / 14)) for i in range(15)] + [(2.3 - 4.6 * i / 14, .05 - .16 * sin(pi * (14 - i) / 14)) for i in range(15)], 'birch', m=m)
            for q in (-1.8, 1.8):
                g.cyl((x + q, y, z), (x + q, y, H), .008, 'brass', seg=5)
    # つり下げた丸い灯り
    for x in (-5.3, 5.3):
        for y in (-7.0, -3.65, -.3, 3.05):
            z = 4.35 + (.0 if y < 0 else 0)
            g.cyl((x, y, z + .2), (x, y, H - .2), .010, 'brass', seg=6)
            g.lathe([(0, .17), (.05, .17), (.06, .21), (.02, .25), (0, .26)], 'brass', m=T(x, y, z), seg=16)
            g.lathe([(.19 * cos(radians(t)), .19 * sin(radians(t))) for t in range(-90, 91, 15)], 'shade', m=T(x, y, z), seg=20)
            SPOTS[R_].append(dict(t='POINT', pos=(x, y, z - .32), power=95, r=.19, color=(1, .74, .48)))
    for x, y in [(x, y) for x in (-2.45, 0, 2.45) for y in (-5.5, -2.9, -.3, 2.3)]:
        spot(R_, (x, y, 5.5), (x, y, 0), 170, 84, .8, .1, (1, .80, .58))
    for i in range(9):                                   # 舞台を照らす灯り
        x = -4 + i
        q = (x, 2.15, 5.35)
        g.box(x - .07, x + .07, 2.05, 2.25, 5.36, 5.6, 'black', bevel=.01)
        g.lathe([(.07, 0), (.085, .16), (.078, .16), (0, .12)], 'black', m=T(*q) @ R(140, 'X'), seg=14)
        g.lathe([(0, .155), (.076, .155)], 'lamp', m=T(*q) @ R(140, 'X'), seg=14)
        spot(R_, (x, 2.3, 5.18), (x * .55, 6.1, .9), 330 if i % 2 else 430, 46, .8, .1, (1, .84, .64))
    g.cyl((-4.5, 2.15, 5.62), (4.5, 2.15, 5.62), .025, 'black', seg=8)
    spot(R_, (0, 5.9, 6.3), (0, 5.9, 0), 260, 80, .9, .2, (1, .84, .64))

    # 肖像画
    for i in range(5):
        y = 1.35 - i * 1.72
        x = X - .02
        m = T(x, y, 3.45) @ R(90, 'Z')
        g.box(-.56, .56, 0, .05, -.80, .80, 'gold', bevel=.02, m=m)
        g.box(-.50, .50, .04, .075, -.74, .74, 'gold', bevel=.02, m=m)
        g.box(-.455, .455, .07, .078, -.695, .695, 'wood_dark', bevel=0, m=m)
        quad(g, [(x - .081, y + .42, 2.78), (x - .081, y - .42, 2.78), (x - .081, y - .42, 4.12), (x - .081, y + .42, 4.12)], 'school', ((i * 320 + 4) / 2048, .5 + 4 / 1024, (i * 320 + 316) / 2048, 1 - 4 / 1024))
        g.box(-.16, .16, .05, .07, -.93, -.85, 'brass', bevel=.005, m=m)
        g.cyl((x, y, 4.42), (x - .30, y, 4.52), .012, 'brass', seg=8)
        g.cyl((x - .30, y - .22, 4.52), (x - .30, y + .22, 4.52), .03, 'brass', seg=10)
        spot(R_, (x - .32, y, 4.46), (x, y, 3.2), 16, 120, .9, .05, (1, .78, .50))

    # 客席。学校の木の椅子に、赤いビロードの座ぶとん
    for (f, r, z), rows in zip(TIERS, (1, 1, 1, 1)):
        y = (f + r) / 2 - (.35 if z == 0 else 0) if z < .7 else f - 1.15
        for s in (-1, 1):
            for i in range(7):
                x = s * (1.62 + i * .86)
                an = degrees(atan2(-x, 6.0 - y)) * .8
                m = T(x, y + .05 * (i * .86) ** 1.5 * .35, z) @ R(an, 'Z') @ S(1.12, 1.12, 1.12)
                for px in (-.19, .19):
                    g.box(px - .018, px + .018, .15, .186, 0, .42, 'birch', bevel=.005, seg=1, m=m)
                    g.box(px - .018, px + .018, -.20, -.164, 0, .84, 'birch', bevel=.005, seg=1, m=m)
                    g.box(px - .012, px + .012, -.17, .16, .16, .19, 'birch', bevel=0, m=m, grain='y')
                g.box(-.215, .215, -.20, .21, .415, .44, 'birch', bevel=.008, seg=1, m=m, grain='x')
                g.box(-.195, .195, -.155, .195, .44, .485, 'velvet', bevel=.018, seg=2, m=m, grain='x')
                g.box(-.20, .20, -.188, -.172, .56, .66, 'birch', bevel=.006, seg=1, m=m, grain='x')
                g.box(-.20, .20, -.188, -.172, .70, .84, 'birch', bevel=.006, seg=1, m=m, grain='x')
            solid(R_, *sorted((s * 1.3, s * 7.15)), y - .30, y + .36, z + .94, z)

    # 楽器。ティンパニ、木琴、譜面台、指揮台
    for x, y, r in ((-5.15, 6.75, .44), (-4.05, 7.35, .40)):
        m = T(x, y, SH)
        g.lathe([(.04, .22), (r * .55, .30), (r * .88, .50), (r, .74), (r, .80)], 'copper', m=m, seg=32)
        g.lathe([(r + .012, .78), (r + .025, .79), (r + .025, .84), (r, .845)], 'steel', m=m, seg=32)
        g.lathe([(r + .004, .838), (r * .5, .842), (0, .842)], 'cloth_ivory', m=m, seg=32, mode='box')
        for k in range(6):
            t = 2 * pi * k / 6
            g.cyl(((r + .03) * cos(t), (r + .03) * sin(t), .48), ((r + .03) * cos(t), (r + .03) * sin(t), .84), .009, 'steel', seg=6, m=m)
            if k % 2:
                g.cyl((r * cos(t), r * sin(t), 0), (r * .9 * cos(t), r * .9 * sin(t), .56), .016, 'steel', seg=8, m=m)
        solid(R_, x - r, x + r, y - r, y + r, SH + .85, SH)
    m = T(4.75, 6.7, SH) @ R(-28, 'Z')
    for i in range(19):
        t = i / 18
        x = -.95 + 1.9 * t
        l = .30 - .15 * t
        g.box(x - .042, x + .042, -l, l * .55, .80, .822, 'wood_dark', bevel=.005, seg=1, m=m, grain='y')
        g.cyl((x, -.12, .76), (x, -.12, .76 - (.58 - .40 * t)), .030, 'brass', seg=10, m=m)
    for y0_, y1_ in ((-.24, -.12), (.14, .07)):
        g.cyl((-1.0, y0_, .775), (1.0, y1_, .775), .014, 'black', seg=6, m=m)
    for x in (-1.0, 1.0):
        for y in (-.24, .15) if x < 0 else (-.13, .08):
            g.box(x - .02, x + .02, y - .02, y + .02, .05, .78, 'wood', bevel=.004, m=m)
            g.lathe([(0, -.03), (.03, -.02), (.03, .02), (0, .03)], 'black', m=m @ T(x, y, .035) @ R(90, 'Y'), seg=10)
        g.box(x - .015, x + .015, -.24 if x < 0 else -.13, .15 if x < 0 else .08, .22, .26, 'wood', bevel=.004, m=m)
    g.box(-1.0, 1.0, -.03, .0, .24, .28, 'wood', bevel=.004, m=m, grain='x')
    solid(R_, 3.95, 5.6, 6.15, 7.3, SH + .85, SH)
    for x, y, an in ((3.9, 4.1, 150), (4.9, 4.45, 140), (-5.7, 4.9, 215)):
        m = T(x, y, SH) @ R(an, 'Z')
        for k in range(3):
            t = 2 * pi * k / 3 + .5
            g.cyl((0, 0, .16), (.24 * cos(t), .24 * sin(t), .01), .010, 'black', seg=6, m=m)
        g.cyl((0, 0, .10), (0, 0, 1.06), .012, 'black', seg=8, m=m)
        q = m @ T(0, .03, 1.16) @ R(-22, 'X')
        g.box(-.25, .25, -.006, .006, -.15, .17, 'black', bevel=.006, m=q)
        g.box(-.25, .25, -.05, 0, -.155, -.14, 'black', bevel=.004, m=q)
        g.box(-.20, .20, -.014, -.008, -.13, .14, 'line_w', bevel=0, m=q)
        solid(R_, x - .2, x + .2, y - .2, y + .2, SH + 1.3, SH)
    # 窓ぎわの低い棚と、そろえて立てた楽譜、地球儀がわりのメトロノーム
    for y0_ in (-.10,):
        g.box(-X + .07, -X + .52, 1.3, 3.1, 0, .86, 'birch', bevel=.012, grain='y')
        for z in (.10, .48):
            g.box(-X + .50, -X + .525, 1.36, 3.04, z, z + .32, 'wood_dark', bevel=0)
            y = 1.40
            k = 0
            while y < 2.96:
                w = .025 + .02 * ((k * 7) % 5) / 4
                g.box(-X + .30, -X + .535 - .01 * (k % 3), y, y + w, z + .005, z + .22 + .07 * ((k * 5) % 4) / 3, ('line_r', 'mat_blue', 'cloth_cream', 'mat_green', 'wood')[(k * 3) % 5], bevel=.003, seg=1)
                y += w + .003
                k += 1
        q = [(-.075, -.06), (.075, -.06), (.075, .06), (-.075, .06)]
        mm = T(-X + .30, 2.75, .86)
        g.lathe([(.13, 0), (.13, .02), (.115, .03), (.05, .30), (0, .31)], 'wood', m=mm @ R(45, 'Z'), seg=4)
        g.cyl((-X + .37, 2.75, .93), (-X + .33, 2.80, 1.14), .004, 'brass', seg=5)
        solid(R_, -X, -X + .6, 1.25, 3.15, .9)

    for h in HOLES:
        area(R_, (-X - .05, (h[0] + h[1]) / 2, 3.4), (0, (h[0] + h[1]) / 2, 1.4), 1.7, 3.2, 190, (1, .88, .72))
    SPOTS[R_].append(dict(t='SUN', dir=(.80, .30, -.52), power=10, color=(1, .74, .42)))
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
    obs[-1].hide_render = True
    for m in mats.values():                              # 焼き込みでは、灯り自身は光らせない(光は別に置いてある)
        m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 0
    piano_block(name)
    lamps(name)
    sc = cycles(spp)
    sc.world = bpy.data.worlds.new('w')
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


names = [n for n in ('gym', 'music') if n in ARGS] or ['gym', 'music']
spp, full = int(os.environ.get('SPP', 256)), int(os.environ.get('SIZE', 4096))
path = os.path.join(ASSETS, 'school.json')
read = lambda: json.load(open(path, encoding='utf-8')) if os.path.exists(path) else {}
for n in names:
    one(n, dict(gym=gym, music=music)[n], (full, full // 2), spp)
    INFO[n].pop('lights', None)
    old = read()                                         # もう片方を同時に焼いていても、消さないように読み直す
    INFO[n].setdefault('light', old.get(n, {}).get('light', {}))
    old[n] = INFO[n]
    json.dump(old, open(path, 'w', encoding='utf-8'), separators=(',', ':'))
print('SCHOOL OK')
