"""海の見える結婚式場。形を作り、光を焼き込む。絵は wed_tex.py、花や布は soft.py

blender -b -P blender/wedding.py -- [bake]      bake を付けないと形だけ。画面の座標は (x, z, -y)。海は +y の方
"""
import os
import sys
from math import cos, hypot, pi, radians, sin, sqrt

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import school as W
from kit import Builder, R, T
from soft import Soft, frame, unit

ID, INFO, solid, quad = 'wedding', W.INFO, W.solid, W.quad
X, YF, YB, H = 12., 12., -13., 5.9                      # 横幅の半分、海ぎわ、うしろの壁、壁の高さ
SEA, JX, JY, JW = -.78, 9.4, 18.6, 1.25                 # 海面、桟橋のまん中・先・横幅の半分
DX, DY, DR, DH = -.6, 8.8, 7.9, .48                              # 丸い舞台
rnd = np.random.default_rng(12)
IVORY, BLUSH, BLUE, PALE = (.86, .81, .72), (.86, .74, .66), (.42, .58, .86), (.66, .76, .90)
GREEN, DEEP, LIME = (.10, .21, .055), (.045, .12, .04), (.19, .30, .08)


def post(x, y, r, top, z0=0):
    INFO[ID]['boxes'].append(dict(x=round(x, 3), z=round(-y, 3), r=r, y0=z0, y1=round(top, 3)))


def rose(b, at, d, r, c):
    """バラ。外へ開いた花びらを、3重にかさねる"""
    m, c, at = frame(d, rnd.random() * 7), np.array(c) * rnd.uniform(.93, 1.05), np.asarray(at)
    for n, open_, size, lift in ((5, 1.25, 1., -.05), (4, .72, .80, .14), (3, .26, .56, .26)):
        for i in range(n):
            a = (i + .5 * (n == 4)) / n * 2 * pi + rnd.uniform(-.1, .1)
            w = pi / n * 1.35
            rows = (0, .62, 1) if n == 5 else (.15, 1)
            g, col = np.zeros((len(rows), 3, 3)), np.zeros((len(rows), 3, 3))
            for j, t in enumerate(rows):
                for k, s in enumerate((-1, 0, 1)):
                    o = open_ * (t ** .8) * (1 - .10 * abs(s)) + .10
                    rad, up = size * (.16 + .84 * sin(min(1.5, o)) * t), size * (.62 * t * cos(o * .8) - (.16 * t * t if n == 5 else 0)) + lift - .07 * abs(s) * t
                    q = a + s * w * (.55 + .45 * t) * (.80 if t == 1 else 1)
                    g[j, k] = (rad * cos(q), rad * sin(q), up)
                    col[j, k] = c * (.80 + .20 * t) * (1, .985 + .015 * t, .93 + .07 * t)
            b.patch(g @ m.T * r + at, col, flip=True)


def puff(b, at, d, r, c):
    """あじさいのような、小さな花のかたまり"""
    for i in range(15):
        k = i * 2.39996
        h = 1 - i / 15 * 1.05
        v = np.array([sqrt(max(0, 1 - h * h)) * cos(k), sqrt(max(0, 1 - h * h)) * sin(k), h])
        v = frame(d) @ v
        m, p, q = frame(v, rnd.random() * 2), np.asarray(at) + v * r, r * .46
        col = np.array(c) * rnd.uniform(.8, 1.12)
        pts = [p - m[:, 2] * q * .15] + [p + q * (cos(a) * m[:, 0] + sin(a) * m[:, 1]) * (1 if j % 2 == 0 else .42) for j, a in enumerate(np.arange(8) * pi / 4)]
        b.add(pts, [(0, j + 1, (j + 1) % 8 + 1) for j in range(8)], [col * .7] + [col] * 8)


def leaf(b, at, d, n, L, c=None):
    """葉。まん中で少し折れた、ひし形"""
    c = np.array(c if c is not None else (GREEN, DEEP, LIME)[rnd.choice(3, p=(.5, .3, .2))]) * rnd.uniform(.8, 1.25)
    d = unit(d)
    s = unit(np.cross(d, n))
    n = np.cross(s, d)
    at = np.asarray(at)
    w, f = L * .25, n * L * .07
    b.add([at, at + d * L * .30 + s * w * .88 + f, at + d * L * .30 - s * w * .88 + f, at + d * L * .68 + s * w * .74 + f * .6, at + d * L * .68 - s * w * .74 + f * .6, at + d * L - f * 1.6], [(0, 1, 2), (1, 3, 2), (2, 3, 4), (3, 5, 4)], [c * .7, c * 1.12, c * .84, c * 1.12, c * .84, c * 1.1])


def bunch(S, L, at, r, n, flat=.75, leaves=46, blue=.16, size=.105, base=None):
    """丸い花束。at はまん中"""
    at = np.asarray(at, float)
    for i in range(n):
        h = 1 - (i + .5) / n * 1.15
        k = i * 2.39996 + rnd.uniform(-.2, .2)
        v = np.array([sqrt(max(0, 1 - h * h)) * cos(k), sqrt(max(0, 1 - h * h)) * sin(k), h])
        p = at + v * (r, r, r * flat) * rnd.uniform(.88, 1.06)
        u = rnd.random()
        if u < blue:
            puff(S, p, v, size * rnd.uniform(.8, 1.05), BLUE if rnd.random() < .6 else PALE)
        else:
            rose(S, p, v + rnd.normal(0, .15, 3), size * rnd.uniform(.85, 1.2), IVORY if u < .85 else BLUSH)
    for i in range(leaves):
        v = unit(rnd.normal(0, 1, 3) + (0, 0, .1))
        p = at + v * (r, r, r * flat) * .82
        leaf(L, p, v + rnd.normal(0, .45, 3) - (0, 0, .25), v, rnd.uniform(.11, .18) * (r / .32) ** .4)


def bush(L, lo, hi, n, size=.20):
    lo, hi = np.array(lo), np.array(hi)
    c, e = (lo + hi) / 2, (hi - lo) / 2
    for i in range(n):
        v = unit(rnd.normal(0, 1, 3) + (0, 0, .5))
        v = v / max(abs(v)) ** .6
        p = c + v * e * rnd.uniform(.72, 1.0)
        leaf(L, p, v + rnd.normal(0, .5, 3), unit(v + (0, 0, .6)), size * rnd.uniform(.6, 1.0))


def palm(S, L, x, y, h, lean, turn, z=0, size=1.):
    """ヤシの木。しなる葉の1枚ずつに、細い小葉をつける"""
    n = 15
    top = np.array([x + lean * cos(turn), y + lean * sin(turn), z + h])
    path = [np.array([x + lean * cos(turn) * (t ** 1.7), y + lean * sin(turn) * (t ** 1.7), z + h * t]) for t in np.linspace(0, 1, n * 2)]
    rad = [(.19 - .075 * t + .09 * max(0, 1 - t * 7)) * size * (1.10 if i % 2 else .94) for i, t in enumerate(np.linspace(0, 1, n * 2))]
    col = np.array([[np.array((.34, .25, .165)) * (1.12 if i % 2 else .66)] * 10 for i in range(n * 2)])
    rows = []
    for p, r in zip(path, rad):
        a = np.linspace(0, 2 * pi, 10)
        rows.append(np.stack([p[0] + r * np.cos(a), p[1] + r * np.sin(a), np.full(10, p[2])], 1))
    S.patch(rows, col)
    for i in range(5):                                  # 実
        a = i * 1.26 + turn
        c = top + np.array([cos(a) * .17, sin(a) * .17, -.14]) * size
        S.patch([[c + .105 * size * np.array([sin(u) * cos(w), sin(u) * sin(w), -cos(u)]) for w in np.linspace(0, 2 * pi, 8)] for u in np.linspace(0, pi, 6)], (.20, .21, .06))
    F = 17
    for i in range(F):
        a = i * 2.39996 + turn
        up = 1.12 - 1.35 * (i / F) ** .9                # 上の葉ほど立つ
        long = size * rnd.uniform(1.95, 2.4) * (1 - .12 * (i < 4))
        d, side = np.array([cos(a), sin(a), 0]), np.array([-sin(a), cos(a), 0])
        P, D = [top.copy()], []
        el = up
        for k in range(13):
            v = d * cos(el) + np.array([0, 0, sin(el)])
            D.append(v)
            P.append(P[-1] + v * long / 13)
            el -= (.085 + .012 * k) * rnd.uniform(.85, 1.15)
        tone = np.array((.16, .31, .065)) * rnd.uniform(.82, 1.15) * (1.15 - .35 * i / F)
        L.tube(P[:-1:3] + [P[-1]], np.linspace(.024, .006, 6)[:len(P[:-1:3]) + 1] * size, (.30, .36, .11), seg=4)
        for k in range(1, 27):
            t = k / 27
            q = t * 12.99
            j = int(q)
            p, v = P[j] + (P[j + 1] - P[j]) * (q - j), D[min(j, 12)]
            nn = unit(np.cross(side, v))
            nn = nn if nn[2] > 0 or abs(v[2]) > .8 else -nn
            l = long * .36 * sin(pi * min(1, .16 + t * .90)) ** .7
            for s in (-1, 1):
                o = unit(side * s * 1.0 + v * (.55 + .5 * t) + nn * .18 + rnd.normal(0, .06, 3))
                w = np.cross(o, nn)
                w = unit(w) * l * .050
                e1, e2 = p + o * l * .5 - np.array([0, 0, l * .07]), p + o * l * .93 - np.array([0, 0, l * .34])
                L.add([p - w * .6, p + w * .6, e1 + w, e1 - w, e2], [(0, 1, 2), (0, 2, 3), (3, 2, 4)], [tone * .75, tone * .75, tone, tone, tone * 1.25])


def chair(S, x, y):
    """白いカバーの椅子。背に青いリボン。+y(海)を向く"""
    w, c = .27, np.array((.84, .81, .78))
    for sx in (-1, 1):
        for sy in (-1, 1):
            S.box((x + sx * .235 - .024, y + sy * .22 - .024, .012), (x + sx * .235 + .024, y + sy * .22 + .024, .432), c * .9)
    S.box((x - w, y - .26, .44), (x + w, y + .27, .55), c)
    n = 5                                               # 少し反った背もたれ
    zs = np.linspace(.50, 1.20, n)
    ys = y - .24 - .11 * ((zs - .5) / .7) ** 1.3
    for off, fl in ((0, 0), (.055, 1)):
        S.patch([[(x + s * w, yy - .0275 + off, z) for s in np.linspace(-1, 1, 4)] for yy, z in zip(ys, zs)], c, flip=bool(fl))
    for s in (-1, 1):
        S.patch([[(x + s * w, yy - .0275, z), (x + s * w, yy + .0275, z)] for yy, z in zip(ys, zs)], c, flip=s < 0)
    S.patch([[(x - w, ys[-1] - .0275, 1.2), (x + w, ys[-1] - .0275, 1.2)], [(x - w, ys[-1] + .0275, 1.2), (x + w, ys[-1] + .0275, 1.2)]], c)
    z0 = .92
    back = y - .24 - .11 * ((z0 - .5) / .7) ** 1.3
    b = np.array((.24, .42, .74))
    S.patch([[(x + s * (w + .008), back + (-.040 if abs(s) < 1.01 else .03), z) for s in np.linspace(-1, 1, 7)] for z in (z0 - .055, z0, z0 + .055)], b)
    S.patch([[(x + s * (w + .008), back + .045, z) for s in np.linspace(-1, 1, 3)] for z in (z0 - .055, z0 + .055)], b, flip=True)
    k = np.array([x, back - .062, z0])
    S.patch([[k + (.034 * cos(a) * (1 - .3 * abs(t)), -.02, .042 * t) for a in np.linspace(pi, 0, 4)] for t in (-1, 0, 1)], b * .9)
    for s in (-1, 1):                                   # 蝶むすびの輪と、たれ
        g, col = [], []
        for t in np.linspace(0, 1, 6):
            r = .024 + .062 * sin(pi * min(1, t * .80 + .12)) ** .8
            q = k + np.array([s * .175 * t, -.022 - .030 * sin(pi * t), .030 * sin(pi * t) + .012 * t])
            g.append([q + (0, 0, -r), q + (0, -.022, 0), q + (0, 0, r)])
            col.append([b * .85, b * (1.12 - .2 * t), b])
        S.patch(g, np.array(col), flip=s > 0)
        g = [[k + np.array([s * (.012 + .085 * t) + o * (.022 + .018 * t), -.018 - .012 * sin(t * 5), -.03 - .30 * t + .02 * o * t * s]) for o in (-1, 0, 1)] for t in np.linspace(0, 1, 5)]
        S.patch(g, b, flip=True)


def cloth(V, pts, width, folds, c=(.90, .88, .86), nx=18, amp=.05):
    """うすい布。pts は [(x, y, z, 幅の倍率)] をたどる中心線。幅は width の向き"""
    pts = np.asarray(pts, float)
    w = np.asarray(width, float)
    d = np.cross(unit(w), (0, 0, 1))
    g = []
    for i, (px, py, pz, k) in enumerate(pts):
        u = np.linspace(-1, 1, nx)
        a = amp * np.sin(u * pi * folds + i * .12) * (1.15 - .35 * k) + amp * .4 * np.sin(u * pi * folds * 2.3 + 1)
        g.append(np.array([px, py, pz]) + (u[:, None] * w * k / 2) + a[:, None] * d)
    V.patch(g, c)


def wedding():
    L_ = -YF
    INFO[ID] = dict(half=[X - .9, YF], z=[-JY, -YB - .35], top=5.1, spawn=[0, 0, 7.9], yaw=0, piano=[-3.9, DH, -8.9], door=[0, 12.2], boxes=[], lo=[-70, 0, -70], hi=[70, 60, 70], at=[1.2, 1.7, -2.5],
                    sea=dict(level=SEA, front=-YF, pier=[JX - JW, JX + JW, -JY]), cam=dict(half=34, z=[-40, -YB - .2], top=9))
    W.SPOTS[ID] = [dict(t='SUN', dir=(-.52, .46, -.80), power=2.45, color=(1, .90, .76))]
    W.WORLD[ID] = ((.66, .79, 1.0), .46)
    a, p, g = Builder(ID), Builder(ID + '_pane'), Builder(ID + 'props')
    C, S, L, V = Soft('soft'), Soft('bloom', .62), Soft('leaf', .35), Soft('veil', .55)      # C 椅子など、S 花
    W.SOFT[:] = [C, S, L, V]

    # ---- 床と、海に面した石の土台 ----
    a.box(-X, X, YB, YF, -3, 0, 'marblef', bevel=.02, seg=1, grain='y')
    a.box(-X - .06, X + .06, YB, YF + .06, -.34, -.10, 'stone_w', bevel=.03, seg=1, grain='x')
    solid(ID, -X, JX - JW, YF - .18, JY + 1, 6)                                   # 桟橋のほかは、海へ出られない
    solid(ID, JX + JW, X, YF - .18, JY + 1, 6)
    for k, (r, z) in enumerate(((DR, DH / 3), (DR - .38, DH * 2 / 3), (DR - .76, DH))):
        cut = YF - .55
        half = sqrt(r * r - (cut - DY) ** 2)
        th = np.arctan2(cut - DY, half)
        pts = [(DX + r * cos(t), DY + r * sin(t)) for t in np.linspace(pi - th, 2 * pi + th, 73)]
        a.prism(pts, 0, z, 'marble', bevel=.022, seg=2)
        post(DX, DY, r, z)
    INFO[ID]['dais'] = [DX, -DY, DR - .76]

    # ---- 手すり。ガラスと細い柱 ----
    def rail(x0, y0, x1, y1, z=0):
        n = max(1, round(hypot(x1 - x0, y1 - y0) / 1.55))
        for i in range(n + 1):
            x, y = x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n
            g.cyl((x, y, z), (x, y, z + 1.0), .024, 'chrome', seg=8)
            g.cyl((x, y, z), (x, y, z + .03), .055, 'chrome', seg=10)
        g.cyl((x0, y0, z + 1.02), (x1, y1, z + 1.02), .034, 'chrome', seg=8)
        g.cyl((x0, y0, z + .14), (x1, y1, z + .14), .014, 'chrome', seg=6)
        for q in ([(x0, y0), (x1, y1)], [(x1, y1), (x0, y0)]):
            quad(p, [(*q[0], z + .17), (*q[1], z + .17), (*q[1], z + .97), (*q[0], z + .97)], 'glaze')
    F = YF - .28
    rail(-X + .25, F, JX - JW - .12, F)
    rail(JX + JW + .12, F, X - .25, F)
    for s in (-1, 1):
        rail(s * (X - .25), F, s * (X - .25), 8.6)

    # ---- 桟橋。ここで釣りができる ----
    n = 27
    for i in range(n):
        y0 = YF + (JY - YF) * i / n
        a.box(JX - JW, JX + JW, y0 + .012, y0 + (JY - YF) / n - .012, -.075, 0, 'deck', bevel=.01, seg=1, grain='x')
    for s in (-1, 1):
        a.box(JX + s * (JW - .22) - .07, JX + s * (JW - .22) + .07, YF, JY - .05, -.26, -.08, 'deck', bevel=.01, seg=1, grain='y')
        for y in (13.6, 16.0, JY - .12):
            x = JX + s * (JW + .03)
            a.cyl((x, y, -3), (x, y, .42), .085, 'deck', seg=12)
            g.lathe([(.10, .40), (.105, .46), (.0, .50)], 'marble', m=T(x, y, 0), seg=12)
            g.cyl((x, y, .22), (x, y, .29), .094, 'rope', seg=12)
            if y > 13 and y < 16:
                post(x, y, .09, .45)
    for s in (-1, 1):
        for y0, y1 in ((13.6, 16.0), (16.0, JY - .12)):
            q = [(JX + s * (JW + .03), y0 + (y1 - y0) * t, .25 - .42 * 4 * t * (1 - t) * .35) for t in np.linspace(0, 1, 9)]
            for c, d in zip(q, q[1:]):
                g.cyl(c, d, .016, 'rope', seg=5)

    # ---- うしろの建物 ----
    a.box(-X, X, YB - .4, YB, -.5, H, 'stone_w', bevel=.02, grain='x')
    a.box(-X - .1, X + .1, YB - .5, YB + .16, H - .26, H + .05, 'marble', bevel=.04, grain='x')
    a.box(-X, X, YB, YB + .09, H - .44, H - .26, 'marble', bevel=.03, grain='x')
    a.box(-X, X, YB, YB + .07, 0, .24, 'marble', bevel=.02, grain='x')
    for x in (-11.4, -8.4, -5.5, -2.3, 2.3, 5.5, 8.4, 11.4):
        a.box(x - .26, x + .26, YB, YB + .15, .0, H - .44, 'marble', bevel=.02)
        a.box(x - .34, x + .34, YB, YB + .20, 0, .36, 'marble', bevel=.02)
        a.box(x - .33, x + .33, YB, YB + .20, H - .66, H - .44, 'marble', bevel=.02)

    def arched(x, w, h, mat, frame_, pane=None):
        out = [(x + (w + .16) * c, z) for c, z in [(1, 0)] + [(cos(t), h + sin(t) * (w + .16)) for t in np.linspace(0, pi, 21)] + [(-1, 0)]]
        inn = [(x + w * c, z) for c, z in [(1, 0)] + [(cos(t), h + sin(t) * w) for t in np.linspace(0, pi, 21)] + [(-1, 0)]]
        m = T(0, YB, 0) @ R(90, 'X')
        g.prism([(u, v) for u, v in out], -.10, .02, frame_, bevel=.02, m=m)
        g.prism([(u, v) for u, v in inn], -.13, -.09, mat, bevel=.01, m=m)
    arched(0, .98, 2.5, 'door_tan', 'marble')
    for s in (-1, 1):
        for z0, z1 in ((.22, 1.05), (1.20, 2.35)):
            g.box(*sorted((s * .12, s * .84)), YB + .13, YB + .155, z0, z1, 'beam', bevel=.02)
        g.cyl((s * .07, YB + .20, 1.0), (s * .07, YB + .20, 1.42), .018, 'gilt', seg=8)
        for x in (3.9, 6.95, 9.9):
            arched(s * x, .72, 2.5, 'frost', 'marble')
            g.box(s * x - .02, s * x + .02, YB + .12, YB + .15, .05, 3.2, 'marble', bevel=0)
            for z in (.9, 1.7, 2.5):
                g.box(s * x - .71, s * x + .71, YB + .12, YB + .15, z - .02, z + .02, 'marble', bevel=0, grain='x')

    # ---- 柱。たてみぞ入り ----
    def column(x, y, z1, r=.25, z0=0):
        a.box(x - r * 1.55, x + r * 1.55, y - r * 1.55, y + r * 1.55, z0, z0 + .13, 'marble', bevel=.015)
        a.lathe([(r * 1.42, z0 + .13), (r * 1.46, z0 + .19), (r * 1.22, z0 + .25), (r * 1.28, z0 + .30), (r * 1.02, z0 + .36)], 'marble', m=T(x, y, 0), seg=28)
        N = 48

        def fn(u, v):
            t = u * 2 * pi
            q = r * (1.0 - .13 * v) * (1 - .085 * max(0, sin(u * pi * 32)) ** .6)
            return (x + q * cos(t), y + q * sin(t), z0 + .34 + (z1 - z0 - .76) * v, u * 1.6, v * (z1 - z0))
        a.grid(fn, 96, 1, 'marble')
        a.lathe([(r * .90, z1 - .44), (r * 1.06, z1 - .40), (r * .92, z1 - .35), (r * 1.02, z1 - .26), (r * 1.40, z1 - .15)], 'marble', m=T(x, y, 0), seg=28)
        a.box(x - r * 1.5, x + r * 1.5, y - r * 1.5, y + r * 1.5, z1 - .15, z1, 'marble', bevel=.02)
        post(x, y, r * 1.3, z1, z0)

    # ---- 木の丸屋根 ----
    CY, CR, CT = -8.5, 4.05, 4.55
    at = []
    for deg in (38, 84, 128, 163, 197, 232, 276, 322):      # 海の方(90 度)を、広くあける
        t = radians(deg + 90)
        x, y = CR * cos(t), CY + CR * sin(t)
        at.append((x, y))
        column(x, y, CT)
    for r0, r1, z0, z1 in ((CR - .20, CR + .20, CT, CT + .30),):
        ring = lambda r: [(r * cos(t), CY + r * sin(t)) for t in np.linspace(0, 2 * pi, 65)[:-1]]
        a.sweep(ring((r0 + r1) / 2), [(-.2, z0), (.2, z0), (.2, z1), (-.2, z1)], 'beam', closed=True)
    for i in range(24):
        t = 2 * pi * i / 24
        m = T(0, CY, 0) @ R(t * 180 / pi, 'Z')
        a.box(.42, CR + .75, -.065, .065, CT + .28, CT + .50, 'beam', bevel=.012, seg=1, m=m, grain='x')
    a.cyl((0, CY, CT + .18), (0, CY, CT + .54), .46, 'beam', seg=28, bevel=.02)
    for i in range(11):
        r = .62 + i * .385
        ring = [(r * cos(t), CY + r * sin(t)) for t in np.linspace(0, 2 * pi, 61)[:-1]]
        a.sweep(ring, [(-.155, CT + .50), (.155, CT + .50), (.155, CT + .54), (-.155, CT + .54)], 'beam', closed=True)
    # つり下げた灯り
    for x, y in ((0, CY), (-2.0, CY + 1.2), (2.0, CY + 1.2), (0, CY - 2.3)):
        z = 3.45 if (x, y) == (0, CY) else 3.75
        g.cyl((x, y, z + .42), (x, y, CT + .3), .010, 'gilt', seg=5)
        lantern(g, p, x, y, z, 1.0)
    # 柱にたばねた白い布
    for i, (x, y) in enumerate(at):
        o = unit((x, y - CY, 0))
        for s in (-1, 1):
            side = np.array([-o[1], o[0], 0]) * s
            if y > CY + 2 and side[0] * x < 0:
                continue
            b = np.array([x, y, 0]) - o * .33
            cloth(V, [(*(b + side * (.66 * (1 - t) ** 1.5 + .13)).tolist()[:2], CT - .05 - t * 2.3, .30 + .70 * (1 - t) ** 1.2) for t in np.linspace(0, 1, 9)], side * 1.15, 5, nx=17, amp=.045)
            cloth(V, [(*(b + side * (.13 + .10 * t)).tolist()[:2], CT - 2.35 - t * 2.12, .30 + .28 * t ** .8) for t in np.linspace(0, 1, 7)], side * 1.15, 5, nx=17, amp=.045)
        bunch(S, L, (*(np.array([x, y]) - o[:2] * .36), CT - 2.33), .15, 7, .9, 14, .2, .078)

    # ---- 花のアーチ ----
    AX, AY, AW, AH = .15, 9.75, 1.55, 2.25
    line = [(AX - AW, AY, DH + z) for z in np.linspace(0, AH, 12)] + [(AX - AW * cos(t), AY, DH + AH + AW * .98 * sin(t)) for t in np.linspace(0, pi, 26)[1:-1]] + [(AX + AW, AY, DH + z) for z in np.linspace(AH, 0, 12)]
    line = np.array(line)
    for o in (-.10, .10):
        S.tube(line + (0, o, 0), .022, (.75, .73, .70), seg=6)
    seg = np.linalg.norm(np.diff(line, axis=0), axis=1)
    cum = np.concatenate([[0], np.cumsum(seg)])

    def on(s):
        i = min(len(seg) - 1, np.searchsorted(cum, s, 'right') - 1)
        q = line[i] + (line[i + 1] - line[i]) * (s - cum[i]) / seg[i]
        return q, unit(line[i + 1] - line[i])
    TOT = cum[-1]
    for i in range(176):
        s = (i + .5) / 176 * TOT
        q, d = on(s)
        h = (q[2] - DH) / (AH + AW)
        if h < .30 and rnd.random() < .55:
            continue
        out = unit(np.array([q[0] - AX, 0, (q[2] - DH - AH)]) if q[2] > DH + AH else np.array([np.sign(q[0] - AX), 0, 0]))
        k = i * 2.39996
        v = unit(out * cos(k) * (1.1 if cos(k) > 0 else .8) + np.array([0, 1, 0]) * sin(k))
        r = (.17 + .07 * h) * rnd.uniform(.85, 1.15)
        if rnd.random() < .20:
            puff(S, q + v * r, v, rnd.uniform(.085, .115), BLUE if rnd.random() < .5 else PALE)
        else:
            rose(S, q + v * r, v + rnd.normal(0, .12, 3), rnd.uniform(.095, .155), IVORY if rnd.random() < .8 else BLUSH)
    for i in range(820):
        q, d = on(rnd.random() * TOT)
        v = unit(np.cross(d, rnd.normal(0, 1, 3)))
        h = (q[2] - DH) / (AH + AW)
        leaf(L, q + v * (.11 + .09 * h) * rnd.uniform(.6, 1.2), v + d * rnd.uniform(-.6, .6) - (0, 0, .35), v, rnd.uniform(.11, .20))
    for s in (-1, 1):                                   # 足もとの花と、たれる枝
        bunch(S, L, (AX + s * (AW + .12), AY - .22, DH + .26), .40, 19, .95, 80, .18, .125)
        bunch(S, L, (AX + s * (AW + .52), AY - .30, DH + .14), .25, 10, .9, 46, .3, .10)
        bunch(S, L, (AX + s * (AW - .03), AY - .05, DH + .74), .25, 9, 1.1, 40, .2, .10)
        post(AX + s * (AW + .2), AY - .1, .42, DH + 2.6, DH)
        for o in (-.17, .17):
            top = np.array([AX + s * .10, AY + o, DH + AH + AW * .93])
            tie = np.array([AX + s * (AW - .30), AY + o * 1.15, DH + AH * .86])
            pts = [(*((top + (tie - top) * t)[:2]), (top + (tie - top) * t)[2] - .42 * sin(pi * t) * (1 - .3 * t), .35 + .50 * sin(pi * min(1, .15 + t * .8))) for t in np.linspace(0, 1, 11)]
            cloth(V, pts, np.array([.45 * s, .0, .50]), 3, nx=12, amp=.05)
            cloth(V, [(tie[0] - s * .12 * sin(t * 2.2), tie[1] - .10 * t, tie[2] + (DH + .02 - tie[2]) * min(1, t * 1.04), .34 + .66 * t ** .9) for t in np.linspace(0, 1, 11)], np.array([.80, .12 * s, 0]), 6, nx=24, amp=.055)

    # ---- 通路の花と灯り、椅子 ----
    for s in (-1, 1):
        for i, y in enumerate((-.06, -1.64, -3.26)):
            x = s * 1.62
            bunch(S, L, (x, y, .34), .31, 20, .92, 78, .2, .115)
            for q in range(26):
                v = unit(rnd.normal(0, 1, 3) * (1, 1, .2))
                leaf(L, (x + v[0] * .16, y + v[1] * .16, rnd.uniform(.02, .2)), v - (0, 0, .1), (0, 0, 1), .22)
            post(x, y, .30, .62)
        for y, k in ((.64, 1.0), (-.82, 1.25), (-2.44, 1.0), (-4.04, 1.3)):
            lantern(g, p, s * 1.50, y, 0, k)
            post(s * 1.50, y, .13, .5 * k)
        for r in range(4):
            y = .55 - r * 1.22
            for c in range(4):
                chair(C, s * (2.48 + c * .80), y)
            solid(ID, *sorted((s * 2.19, s * (2.48 + 3 * .8 + .28))), y - .36, y + .28, 1.1)

    # ---- 花びんと台 ----
    def urn(x, y, z=0, k=1., ped=.95):
        m = T(x, y, z)
        g.box(x - .30 * k, x + .30 * k, y - .30 * k, y + .30 * k, z, z + .12, 'marble', bevel=.02)
        g.box(x - .22 * k, x + .22 * k, y - .22 * k, y + .22 * k, z + .12, z + ped - .1, 'marble', bevel=.015)
        g.box(x - .29 * k, x + .29 * k, y - .29 * k, y + .29 * k, z + ped - .1, z + ped, 'marble', bevel=.02)
        g.lathe([(.13 * k, ped), (.13 * k, ped + .04 * k), (.06 * k, ped + .09 * k), (.07 * k, ped + .13 * k), (.17 * k, ped + .20 * k), (.245 * k, ped + .36 * k), (.235 * k, ped + .46 * k), (.28 * k, ped + .50 * k), (.26 * k, ped + .52 * k), (.0, ped + .47 * k)], 'marble', m=m, seg=30)
        bunch(S, L, (x, y, z + ped + .72 * k), .40 * k, 24, .86, 110, .16, .125 * k)
        post(x, y, .33 * k, z + ped + 1.0 * k, z)
    for s in (-1, 1):
        urn(s * 6.6, 1.5)
        urn(s * 6.9, -5.1)
        urn(JX + s * (JW + .42), F - .42, 0, .72, .7)
    urn(-5.5, 10.9, DH, .78, .62)
    urn(4.9, 9.6, DH, .78, .62)

    # ---- 花をかけた石の門柱 ----
    for s in (-1, 1):
        x = s * 9.1
        for y in (3.1, -.3):
            a.box(x - .36, x + .36, y - .36, y + .36, 0, .22, 'marble', bevel=.02)
            a.box(x - .27, x + .27, y - .27, y + .27, .22, 3.4, 'marble', bevel=.02)
            a.box(x - .36, x + .36, y - .36, y + .36, 3.4, 3.58, 'marble', bevel=.03)
            post(x, y, .36, 3.6)
        a.box(x - .32, x + .32, -.75, 3.55, 3.58, 3.92, 'marble', bevel=.03, grain='y')
        a.box(x - .44, x + .44, -.88, 3.68, 3.92, 4.06, 'marble', bevel=.03, grain='y')
        for y in (3.1, -.3):
            for k in range(6):
                bunch(S, L, (x - s * .30, y + .10 * sin(k * 2.1), 3.45 - k * .22), .21 - .018 * k, 8, 1.0, 34, .2, .095)

    # ---- 植えこみとヤシ ----
    for s in (-1, 1):
        x0, x1 = sorted((s * 11.12, s * 11.98))
        a.box(x0, x1, YB + .2, 8.5, 0, .58, 'stone_w', bevel=.02, grain='y')
        a.box(x0 - .05, x1 + .05, YB + .2, 8.55, .58, .66, 'marble', bevel=.02, grain='y')
        solid(ID, x0, x1, YB, 8.5, 1.3)
        for i, y in enumerate(np.arange(YB + .9, 8.2, 1.05)):
            bush(L, (x0 - .02, y - .62, .58), (x1 + .02, y + .62, 1.28 + .22 * rnd.random()), 92, .24)
            for k in range(5):
                v = unit((-s * rnd.uniform(.2, 1), rnd.normal(0, .4), rnd.uniform(.3, 1)))
                (rose if k < 4 else puff)(S, np.array([(x0 + x1) / 2, y, .95]) + v * (.50, .62, .44), v, .105, IVORY if k < 4 else BLUE)
        for y, h, l in ((6.2, 5.3, .9), (.9, 6.0, .7), (-5.6, 5.6, .8)):
            palm(S, L, s * 11.5, y + s * .5, h, l, (pi if s > 0 else 0) + .9 * s * (1 if y > 0 else -.6), .4, 1.15)
    for x, y, h, l, t in ((-9.5, 10.5, 4.9, .7, 2.6), (8.0, 6.6, 5.3, .6, .5)):
        a.cyl((x, y, 0), (x, y, .34), .52, 'marble', seg=28, bevel=.03)
        palm(S, L, x, y, h, l, t, .2, 1.1)
        bunch(S, L, (x, y, .42), .46, 16, .5, 90, .2, .11)
        post(x, y, .54, 1.0)
        post(x, y, .2, 4)
    return [a, g], p


def lantern(g, p, x, y, z, k):
    """金色の枠のランタン。中にろうそく"""
    w, h = .105 * k, .34 * k
    g.box(x - w * 1.15, x + w * 1.15, y - w * 1.15, y + w * 1.15, z, z + .03 * k, 'gilt', bevel=.005, seg=1)
    for sx in (-1, 1):
        for sy in (-1, 1):
            g.box(x + sx * w - .009 * k, x + sx * w + .009 * k, y + sy * w - .009 * k, y + sy * w + .009 * k, z + .03 * k, z + h, 'gilt', bevel=0)
    g.box(x - w * 1.12, x + w * 1.12, y - w * 1.12, y + w * 1.12, z + h, z + h + .022 * k, 'gilt', bevel=.004, seg=1)
    g.cyl((x, y, z + h + .02 * k), (x, y, z + h + .13 * k), w * 1.35, 'gilt', r2=w * .28, seg=4, m=None)
    g.cyl((x, y, z + h + .12 * k), (x, y, z + h + .17 * k), .022 * k, 'gilt', seg=8)
    for i in range(10):
        t0, t1 = 2 * pi * i / 10, 2 * pi * (i + 1) / 10
        c = z + h + .215 * k
        g.cyl((x + .05 * k * cos(t0), y, c + .05 * k * sin(t0)), (x + .05 * k * cos(t1), y, c + .05 * k * sin(t1)), .006 * k, 'gilt', seg=5)
    g.cyl((x, y, z + .03 * k), (x, y, z + .17 * k), .038 * k, 'line_w', seg=12, bevel=.004)
    p.lathe([(0, z + .165 * k), (.014 * k, z + .195 * k), (.010 * k, z + .22 * k), (0, z + .255 * k)], 'flame', m=T(x, y, 0), seg=8)


if __name__ == '__main__':
    W.run({ID: wedding}, {ID: 'wedding.json'})
