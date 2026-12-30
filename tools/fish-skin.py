"""グッピーとネオンテトラの体とひれの絵を作る: python tools/fish-skin.py
体の絵は、横が鼻先(0)から尾の付け根(1)、縦が背中(0)から腹(1)。左右で同じ絵を使う
  *_skin.webp 色 / *_bump.webp でこぼこ / *_shine.webp R=見る向きで変わる青い輝き G=ざらつき B=金属らしさ
ひれの絵は、横が付け根から先、縦が上のすじから下のすじ。すけ具合も入っている
"""
import os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as blur

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets', 'fish')
W, H = 2048, 1024
rng = np.random.default_rng(4)
u, v = np.meshgrid((np.arange(W) + .5) / W, (np.arange(H) + .5) / H)
y = np.cos(np.pi * v)                                     # 1 背中 … -1 腹

def ramp(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def band(x, a, b, s): return ramp(x, a - s, a + s) * (1 - ramp(x, b - s, b + s))
def spot(cu, cv, ru, rv, soft=.35, turn=0):
    a, b = (u - cu), (v - cv) * .30; c, s = np.cos(turn), np.sin(turn); d = np.hypot((a * c + b * s) / ru, (-a * s + b * c) / (rv * .30)); return 1 - ramp(d, 1 - soft, 1 + soft)
def noise(sx, sy, shape=(H, W)):
    n = blur(rng.standard_normal(shape), (sy, sx), mode='reflect'); return (n - n.mean()) / n.std()
def rgb(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
def lay(img, col, a): return img + (rgb(col) - img) * np.clip(a, 0, 1)[..., None]

def scales(n, rows, start, lift):
    """重なり合ううろこ。戻り値は (高さ, うろこの中の位置 0〜1, 1枚ごとの明るさのむら)"""
    p, q = u * n, v * rows; hi = np.zeros((H, W)); rim = np.zeros((H, W)); tint = np.zeros((H, W)); table = rng.standard_normal((n + 6, rows * 2 + 6))
    for di in range(2, -2, -1):                            # 後ろの1枚から順に、前の1枚を上に重ねる
        for dj in (-1, 0, 1):
            j = np.floor(q * 2) + dj; i = np.floor(p - (j % 2) * .5) + di - 1; cx, cy = i + (j % 2) * .5 + .35, j / 2 + .25
            a, b = (p - cx) / .92, (q - cy) / .56; d = np.hypot(a, b); on = (d < 1) & (a > -.5)
            t = table[np.clip(i.astype(int) + 2, 0, n + 5), np.clip(j.astype(int) + 2, 0, rows * 2 + 5)]
            hi = np.where(on, .35 + .65 * np.clip(a, 0, 1) * (1 - np.clip((d - .86) / .14, 0, 1) ** 2), hi); rim = np.where(on, d, rim); tint = np.where(on, t, tint)
    m = ramp(u, start - .05 + .05 * np.abs(y), start + .05 + .05 * np.abs(y)); return hi * m * lift, rim * m, tint * m, m

def save(name, img, q=90):
    a = np.clip(img, 0, 1); im = Image.fromarray((a * 255 + .5).astype(np.uint8)); path = os.path.join(OUT, name + '.webp'); im.save(path, quality=q, method=6, alpha_quality=92); print(name, im.size, os.path.getsize(path) // 1024, 'KB')

def gill(at, bend):                                        # えらぶたのふち
    line = at + bend * (1 - ((v - .52) / .40) ** 2); d = u - line; m = band(v, .14, .92, .05)
    return m * np.exp(-(d / .0045) ** 2), m * np.exp(-np.clip(d, 0, 9) / .016) * (d > 0), m * np.exp(-np.clip(-d, 0, 9) / .03) * (d < 0)

def finish(name, col, high, blue, rough, metal):
    grain = noise(1.2, 1.2) * .012; save(name + '_skin', col * (1 + grain[..., None]), 91)
    save(name + '_bump', blur(np.clip(high, 0, 1), .8), 88); save(name + '_shine', np.dstack([blue, np.clip(rough, .05, 1), metal])[::2, ::2], 90)

# ---------------------------------------------------------------- グッピー(オス)
def guppy():
    hi, rim, tint, m = scales(30, 11, .235, .5); soft, wide, fine = noise(70, 40), noise(24, 18), noise(5, 5)
    c = np.ones((H, W, 3)) * rgb('#b9ab7c')
    c = lay(c, '#5b5a34', (1 - ramp(v, .05, .36)) * .95); c = lay(c, '#d9cfa8', ramp(v, .45, .72)); c = lay(c, '#f1ead2', ramp(v, .66, .95))
    c = lay(c, '#d8a78c', spot(.33, .66, .13, .40, .6) * .35)                                # 腹がうっすら赤くすける
    # 体の後ろ半分は、青から青緑の金属の輝き。前はまだらに始まる
    edge = u + .045 * wide + .03 * soft; blue = ramp(edge, .30, .56) * band(v, .10, .93, .09)
    c = lay(c, '#1f6fc4', blue * .92); c = lay(c, '#19b7c9', blue * ramp(soft + .4 * wide, -.1, 1.3) * .85); c = lay(c, '#5a3fc0', blue * ramp(-soft + .3 * wide, .4, 1.7) * .55)
    front = band(edge, .20, .42, .06) * band(v, .26, .72, .10) * ramp(wide, -.4, 1.0); c = lay(c, '#4fb9a8', front * .6)
    # 赤だいだいの斑
    red = np.maximum.reduce([spot(.47, .66, .060, .17, .7, .25), spot(.605, .33, .046, .10, .8, -.3), spot(.725, .64, .075, .13, .8, .12), spot(.92, .47, .085, .26, .8)]); red = ramp(red + .07 * fine * (red > .03) + .26 * wide * (red > .03) + .16 * soft * (red > .03), .34, .82)
    c = lay(c, '#ff5a12', red * .95); c = lay(c, '#ffb02e', red * ramp(wide, .2, 1.4) * .7)
    # 黒い斑。まわりは少し明るい輪
    black = np.maximum.reduce([spot(.395, .43, .019, .085, .5), spot(.655, .53, .034, .055, .6, -.7), spot(.81, .32, .050, .05, .7, .2), spot(.555, .80, .022, .04, .6)]); black = ramp(black + .10 * wide * (black > .03) + .05 * fine * (black > .03), .30, .85)
    ring = np.maximum.reduce([spot(.405, .40, .037, .16, .3), spot(.665, .56, .044, .14, .35, -.5)]) - black; c = lay(c, '#9ff0e2', np.clip(ring, 0, 1) * .45); c = lay(c, '#10121c', black * .93)
    # うろこのふちの黒い網目と、1枚ごとの明るさ
    net = m * ramp(rim, .74, .98); c *= (1 - .24 * net * (1 - .55 * ramp(v, .55, .9)))[..., None]; c *= (1 + .09 * tint * m)[..., None]; c = lay(c, '#ffffff', m * (1 - ramp(rim, .2, .75)) * .07)
    # 頭
    line, shade, lip = gill(.215, .030); head = 1 - ramp(u, .20, .27)
    c = lay(c, '#4b4a2c', head * (1 - ramp(v, .12, .34)) * .75); c = lay(c, '#8f8a4e', head * band(v, .22, .62, .12) * .75); c = lay(c, '#7fd8c4', head * band(v, .34, .66, .12) * ramp(wide + .5 * soft, -.2, 1.6) * .55); c = lay(c, '#d99a7a', head * band(v, .60, .86, .08) * .35); c = lay(c, '#8fd0c0', spot(.185, .52, .034, .20, .7) * (.55 + .3 * ramp(wide, -.5, 1))); c = lay(c, '#d9786a', spot(.205, .64, .026, .15, .8) * .45); c = lay(c, '#e8dfb8', spot(.10, .74, .07, .16, .8) * .5); c *= (1 - .22 * np.exp(-((v - .70 + .5 * u) / .012) ** 2) * band(u, .05, .17, .02))[..., None]
    c *= (1 - .20 * line - .20 * shade)[..., None]; c = lay(c, '#fff6de', lip * .12); freck = ramp(noise(3.2, 3.2), 1.5, 2.3) * head * (1 - ramp(v, .22, .55)); c = lay(c, '#23210f', freck * .6)
    mouth = np.exp(-((v - (.40 + 2.4 * u)) / .035) ** 2) * (1 - ramp(u, .018, .034)); c = lay(c, '#3a2a1c', mouth * .8); c = lay(c, '#a08a62', (1 - ramp(u, .0, .022)) * .4 * (1 - mouth))
    nost = spot(.052, .22, .0045, .022, .4); c = lay(c, '#19150d', nost * .8)
    high = .42 + hi * .5 + .020 * noise(9, 7) * (1 - m) - .30 * line - .12 * shade + .08 * lip - .30 * mouth - .2 * nost
    shine = np.clip(.95 * blue * (1 - black) * (1 - .8 * red) * (1 + .42 * tint * m) + .55 * front * (1 + .6 * tint * m) + .55 * spot(.185, .50, .040, .22, .8) + .22 * head * band(v, .30, .66, .12) * ramp(wide, -.4, 1.4), 0, 1)
    finish('guppy', c, high, shine, .40 - .12 * shine + .10 * net + .15 * (1 - ramp(v, .05, .25)), np.clip(.55 * shine + .22 * ramp(v, .45, .7) * m, 0, .8) * (1 - .9 * black))

# ---------------------------------------------------------------- ネオンテトラ
def neon():
    hi, rim, tint, m = scales(34, 13, .25, .42); soft, wide, fine = noise(70, 40), noise(22, 14), noise(4, 4)
    c = np.ones((H, W, 3)) * rgb('#a9a78a'); c = lay(c, '#5a5230', 1 - ramp(v, .22, .37)); c = lay(c, '#33301a', (1 - ramp(v, .0, .22)) * .8)
    c = lay(c, '#dfe6e2', ramp(v, .50, .66)); c = lay(c, '#eef4f4', band(v, .60, .92, .10) * band(u, .24, .56, .08) * .6); c = lay(c, '#c9b7a8', ramp(v, .86, 1) * .5)
    # 赤。体の真ん中から尾の付け根まで、下半分
    red = ramp(u + .012 * wide + .10 * (v - .7), .47, .56) * ramp(v + .010 * wide, .478, .515) * (1 - .25 * ramp(v, .90, 1.0)); c = lay(c, '#e0140f', red * .97); c = lay(c, '#ff4a26', red * ramp(soft, 0, 1.5) * .45); c = lay(c, '#8c0a0c', red * ramp(v, .84, 1) * .5)
    # 青い帯。目の前から、あぶらびれの下まで。上のふちはくっきり、下はにじむ
    mid = .395 - .030 * ramp(u, .55, .95) + .03 * (1 - ramp(u, .05, .25)); half = .066 * ramp(u, .03, .22) * (1 - .50 * ramp(u, .50, .93)) + .012; lo, up = mid + half, mid - half
    stripe = ramp(v + .004 * fine, up - .012, up + .014) * (1 - ramp(v + .008 * wide, lo - .020, lo + .022)) * ramp(u, .022, .05) * (1 - ramp(u + .010 * wide, .905, .945))
    c = lay(c, '#0a2030', band(v, up - .06, up + .005, .02) * ramp(u, .2, .3) * (1 - ramp(u, .88, .95)) * .55); c = lay(c, '#0a9fe0', stripe); c = lay(c, '#2fe0ee', stripe * np.exp(-((v - mid - .005) / (half * .55)) ** 2) * .65); c = lay(c, '#1f55f0', stripe * ramp(soft, -.5, 2.6) * .4)
    net = m * ramp(rim, .76, .98); dark = net * (1 - ramp(v, .30, .55)); c *= (1 - .30 * dark - .09 * net)[..., None]; c *= (1 + .07 * tint * m)[..., None]
    peppers = ramp(noise(2.6, 2.6), 1.7, 2.5) * (1 - ramp(v, .26, .36)); c = lay(c, '#14140a', peppers * .6)
    line, shade, lip = gill(.225, .030); head = 1 - ramp(u, .22, .28)
    silver = spot(.185, .62, .050, .24, .6); c = lay(c, '#e9f2f2', silver * .8); c = lay(c, '#dba69c', spot(.232, .60, .018, .16, .7) * .55); c = lay(c, '#6b6a3e', head * (1 - ramp(v, .22, .40)) * .75); c = lay(c, '#c9b9a0', head * band(v, .66, .95, .08) * .5)
    c *= (1 - .17 * line - .16 * shade)[..., None]; c = lay(c, '#ffffff', lip * .18)
    mouth = np.exp(-((v - (.555 - .5 * u)) / .030) ** 2) * (1 - ramp(u, .016, .034)); c = lay(c, '#5a4638', mouth * .7); nost = spot(.055, .27, .005, .022, .4); c = lay(c, '#15140d', nost * .8)
    high = .42 + hi * .5 + .018 * noise(9, 7) * (1 - m) - .26 * line - .10 * shade + .08 * lip - .3 * mouth - .2 * nost
    belly = band(v, .55, .95, .08) * band(u, .24, .55, .06); shine = np.clip(stripe * (1 + .22 * tint * m) + .10 * belly, 0, 1)
    finish('neon', c, high, shine, .38 - .16 * stripe - .12 * silver - .08 * belly + .12 * dark, np.clip(.25 * stripe + .55 * silver + .40 * belly, 0, .8))

# ---------------------------------------------------------------- ひれ
def rays(w, h, n, split=(.38, .68), seed=1):
    """すじ。先へ行くほど枝分かれし、こまかな節がある"""
    t, s = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); out = np.zeros((h, w)); q = s * n - .5; k = np.floor(q) + .5; d = q - np.floor(q) - .5
    a = .23 * ramp(t, split[0], split[0] + .30); b = .10 * ramp(t, split[1], split[1] + .22); wid = .085 * (1 - .45 * t)
    for e in (-1, 1):
        for f in (-1, 1): out = np.maximum(out, np.exp(-((d - e * a - f * b) / wid) ** 2))
    knots = .5 + .5 * np.cos(t * 150 + 3 * np.sin(k * 7)); return t, s, out, 1 - .22 * knots * out

def tail():
    w = h = 1024; t, s, r, knot = rays(w, h, 23); a, b, f = noise(40, 26, (h, w)), noise(13, 11, (h, w)), noise(3, 3, (h, w))
    c = np.ones((h, w, 3)) * rgb('#ff5a14'); c = lay(c, '#ffae2a', ramp(a + .3 * b, .1, 1.5) * .8); c = lay(c, '#d8160c', ramp(-a + .35 * b, .2, 1.5) * .75); c = lay(c, '#1c78cf', (1 - ramp(t + .04 * b, .06, .24)) * .9); c = lay(c, '#19c0c8', (1 - ramp(t + .05 * b, .02, .16)) * .6)
    # ひょう柄の黒い斑。先へ行くほど大きく、まばら
    dots = np.zeros((h, w))
    for _ in range(210):
        x, z = .10 + .84 * rng.random(), rng.random(); R = (.005 + .017 * rng.random() ** 1.6) * (.7 + .9 * x); d = np.hypot((t - x) / 1.35, (s - z) * (.35 + .9 * x)); dots = np.maximum(dots, 1 - ramp(d + .0022 * f, R * .75, R * 1.05))
    c = lay(c, '#120a12', dots * .93); c = lay(c, '#0f0c16', ramp(t + .010 * b, .955, .985) * .7); c = lay(c, '#ffd68a', r * .28 * (1 - dots)); c *= (knot * (1 - .10 * (1 - r)))[..., None]
    alpha = (.70 + .24 * r + .22 * dots) * (1 - .22 * ramp(t, .55, 1)); fray = 1 - .018 - .022 * (1 - r) - .010 * np.abs(noise(30, 5, (h, w))); alpha *= 1 - ramp(t, fray - .006, fray); alpha *= band(s, .004, .996, .004)
    save('guppy_tail', np.dstack([c, np.clip(alpha, 0, 1)]))

def dorsal():
    w, h = 768, 384; t, s, r, knot = rays(w, h, 8); a, b = noise(40, 20, (h, w)), noise(12, 9, (h, w))
    c = np.ones((h, w, 3)) * rgb('#ff6a1c'); c = lay(c, '#ffc04a', ramp(a, 0, 1.5) * .8); c = lay(c, '#3fb6c8', (1 - ramp(t + .05 * b, .05, .30)) * .8); dots = np.zeros((h, w))
    for _ in range(34): x, z = .12 + .8 * rng.random(), rng.random(); R = .010 + .016 * rng.random(); dots = np.maximum(dots, 1 - ramp(np.hypot((t - x) * 1.1, (s - z) * .30), R * .7, R * 1.05))
    c = lay(c, '#140c14', dots * .9); c = lay(c, '#ffe2a8', r * .3 * (1 - dots)); c *= knot[..., None]
    alpha = (.66 + .28 * r + .2 * dots) * (1 - .25 * ramp(t, .5, 1)); fray = .975 - .03 * (1 - r); alpha *= (1 - ramp(t, fray - .01, fray)) * band(s, .008, .992, .008); save('guppy_dorsal', np.dstack([c, np.clip(alpha, 0, 1)]))

def clear():
    """すきとおったひれ。すじだけが白く見える"""
    w, h = 512, 512; t, s, r, knot = rays(w, h, 13); c = np.ones((h, w, 3)) * rgb('#dfe6dc'); c = lay(c, '#ffffff', r * .7); c = lay(c, '#6b6a50', (1 - ramp(t, .0, .10)) * .35); c *= knot[..., None]
    alpha = (.17 + .60 * r * (1 - .40 * t)) * (1 - .35 * ramp(t, .5, 1)); fray = .97 - .04 * (1 - r); alpha *= (1 - ramp(t, fray - .012, fray)) * band(s, .008, .992, .008); save('fin_clear', np.dstack([c, np.clip(alpha, 0, 1)]))

for f in (guppy, neon, tail, dorsal, clear): f()
