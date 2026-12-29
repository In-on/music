"""音楽の草原で使うテクスチャを計算で作る: python blender/meadow_tex.py
どれも上下左右がつながる(年輪と葉をのぞく)。出力は public/assets/meadow"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets', 'meadow')
rs = np.random.RandomState(7)


def noise(n, lo, hi, ax=1.0, ay=1.0, p=1.0):
    """つながる雑音。lo〜hi は1枚の中の波の数、ax ay は横と縦の細かさ"""
    f = np.fft.fftfreq(n) * n
    r = np.hypot(f[None, :] / ax, f[:, None] / ay)
    amp = np.where((r >= lo) & (r <= hi), 1 / np.maximum(r, 1) ** p, 0)
    x = np.fft.ifft2(np.fft.fft2(rs.randn(n, n)) * amp).real
    return x / x.std()


def mix(a, b, t):
    t = np.clip(t, 0, 1)[..., None]
    return np.asarray(a, float) * (1 - t) + np.asarray(b, float) * t


def normal(h, k, wrap=True):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    v = np.stack([-dx, dy, np.ones_like(h)], -1)
    return (v / np.linalg.norm(v, axis=-1, keepdims=True) * .5 + .5) * 255


def save(a, name, q=84):
    a = np.clip(a, 0, 255).astype(np.uint8)
    p = os.path.join(OUT, name + '.webp')
    Image.fromarray(a).save(p, quality=q, method=6)
    print(name, a.shape, os.path.getsize(p) // 1024, 'KB')


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# --- 樹皮: 縦に長い割れ目 ---
n = 512
w = noise(n, 1, 10, 1, .5) * .5
yy, xx = np.mgrid[0:n, 0:n] / n
ridge = noise(n, 3, 40, 1.6, .28, 1.0) + .35 * w
h = 1 - np.exp(-np.abs(ridge) * 1.6)                      # 溝は細く深く、山は丸く
h = h * .8 + .12 * noise(n, 20, 120, 1, .5, .6) * .4 + .1
c = mix((52, 36, 26), (150, 112, 80), smooth(.05, .95, h))
c = mix(c, (176, 142, 108), smooth(.75, 1.05, h) * .55)
c = c * (1 + .07 * noise(n, 1, 6)[..., None]) * (1 + .05 * noise(n, 40, 200, 1, .4, .3)[..., None])
save(c, 'bark_c'); save(normal(h, 5), 'bark_n', 80)

# --- 年輪: 切り株の上の面。中心から外へ ---
n = 1024
yy, xx = np.mgrid[0:n, 0:n] / n * 2 - 1
wob = noise(n, 1, 5) * .018 + noise(n, 4, 14) * .005
r = np.abs(np.hypot(xx + .06, yy - .03) + wob * (.3 + np.hypot(xx, yy)))
a = np.arctan2(yy - .03, xx + .06)
t = r ** .92 * 46
ph = t - np.floor(t)
wid = np.interp(np.floor(t), np.arange(80), rs.uniform(.35, 1, 80))
ring = smooth(.35, .97, ph) * (1 - smooth(.97, 1, ph)) * wid
grain = np.zeros((n, n))
ia = ((a / (2 * np.pi) + .5) * 2048).astype(int) % 2048
fib = np.convolve(np.tile(rs.randn(2048), 3), np.ones(3) / 3, 'same')[2048:4096]
grain = fib[ia] * .5 + noise(n, 60, 300, p=.3) * .5
c = mix((214, 172, 122), (150, 102, 62), ring * .75)
c = mix(c, (184, 132, 86), smooth(.2, 0, r) * .5)
c = mix(c, (122, 86, 56), smooth(.86, 1.0, r) * .7)
c = c * (1 + .045 * grain[..., None]) * (1 + .06 * noise(n, 1, 8)[..., None])
hgt = -.25 * ring + .04 * grain
for k in range(15):                                         # 乾いた割れ目。外側ほど広い
    a0 = rs.uniform(-np.pi, np.pi); r0 = rs.uniform(.12, .62); L = rs.uniform(.25, .9); r1 = min(1.1, r0 + L)
    bend = .02 * np.sin(r * 17 + k) + .012 * np.sin(r * 47 + k * 2)
    d = np.abs((a - a0 - bend + np.pi) % (2 * np.pi) - np.pi) * r
    wd = rs.uniform(.0025, .006) * np.clip((r - r0) / .5, 0, 1) * np.clip((r1 - r) / .12, 0, 1) + 1e-6
    m = np.exp(-(d / wd) ** 2) * (r > r0) * (r < r1)
    c = mix(c, (58, 36, 22), m * .85); hgt -= m * .9
save(c, 'rings_c', 82); save(normal(hgt, 1.6), 'rings_n', 78)

# --- 板 --- 木目は縦(v)に流れる
n = 512
g = noise(n, 3, 60, 1.6, .10, .8); k = noise(n, 1, 6, 1, .3)
c = mix((132, 92, 58), (196, 150, 102), smooth(-1.6, 1.4, g + .5 * k)); c = mix(c, (92, 62, 40), smooth(1.5, 2.6, np.abs(g)) * .5) * (1 + .04 * noise(n, 60, 220, 1, .2, .2)[..., None])
save(c, 'plank_c'); save(normal(g * .5, 2.2), 'plank_n', 80)

# --- 岩 ---
n = 512
h = noise(n, 2, 60, p=1.35) * .5 - np.abs(noise(n, 2, 14, p=1.1)) * .35
c = mix((132, 132, 130), (178, 175, 166), smooth(-1.4, 1.1, h)) * (1 + .05 * noise(n, 60, 250, p=.2)[..., None])
c = mix(c, (150, 156, 128), smooth(.9, 2.2, noise(n, 3, 20)) * .55)
save(c, 'rock_c'); save(normal(h, 3), 'rock_n', 80)

# --- 苔と地面: 短い草や葉が重なった細かい模様(明るさだけを使う) ---
im = Image.new('L', (n, n), 92); d = ImageDraw.Draw(im)
for k in range(9000):
    x, y = rs.uniform(0, n, 2); L = rs.uniform(7, 19); t = rs.normal(-np.pi / 2, .9); v = int(80 + 130 * (k / 9000) * rs.uniform(.6, 1.1))
    for ox in (-n, 0, n):
        for oy in (-n, 0, n):
            if -20 < x + ox < n + 20 and -20 < y + oy < n + 20:
                d.line([(x + ox, y + oy), (x + ox + L * np.cos(t), y + oy + L * np.sin(t))], fill=min(235, v), width=2)
g = np.asarray(im.filter(ImageFilter.GaussianBlur(.6)), float)
save(np.stack([g, g, g], -1), 'grass_c', 78)

# --- 土の道 ---
h = noise(n, 2, 90, p=1.1); peb = smooth(1.5, 1.8, noise(n, 22, 44, p=0))
c = mix((126, 98, 66), (176, 146, 104), smooth(-1.6, 1.6, h)); c = mix(c, (190, 176, 150), peb * .7)
save(c, 'dirt_c', 80)

# --- 水の波 ---
n = 256
save(normal(noise(n, 2, 22, p=1.3), 5), 'water_n', 88)


# --- 葉のかたまり: 1枚の板に描く。色はおよその緑で、濃さは頂点の色で変える ---
def leaves(name, n, count, size, wide, spread, base, tip, seed):
    r = np.random.RandomState(seed); S = 4; N = n * S
    img = Image.new('RGBA', (N, N), (*base, 0)); 
    for k in range(count):
        q = k / count
        a = r.uniform(0, 2 * np.pi); rad = ((1 - q) ** .6 * spread * r.uniform(.8, 1.08) - .13 * q) * N
        x, y = N / 2 + np.cos(a) * rad, N / 2 + np.sin(a) * rad
        t = a + r.normal(0, .55); L = size * N * r.uniform(.78, 1.15); W = L * wide * r.uniform(.8, 1.1)
        u = np.linspace(0, 1, 15); half = np.sin(np.pi * u ** .8) ** .85 * W / 2; bend = np.sin(np.pi * u) * L * r.uniform(-.08, .08)
        def at(s, o): return (x + np.cos(t) * s * L - np.sin(t) * o, y + np.sin(t) * s * L + np.cos(t) * o)
        lum = (.80 + .26 * q) * r.uniform(.94, 1.06); m = r.uniform(0, 1) * .6 + .4 * q
        col = [int(min(255, (b * (1 - m) + c * m) * lum)) for b, c in zip(base, tip)]; dark = [int(v * .92) for v in col]; vein = [min(255, int(v * 1.10 + 4)) for v in col]
        d = ImageDraw.Draw(img)
        d.polygon([at(s, b + o) for s, o, b in zip(u, half, bend)] + [at(s, b) for s, b in zip(u[::-1], bend[::-1])], fill=(*col, 255))
        d.polygon([at(s, b - o) for s, o, b in zip(u, half, bend)] + [at(s, b) for s, b in zip(u[::-1], bend[::-1])], fill=(*dark, 255))
        d.line([at(s, b) for s, b in zip(u[:-2], bend[:-2])], fill=(*vein, 255), width=max(2, int(N * .0022)))
    # 透明な所にも葉の色を広げ、縮小しても縁が黒くならないようにする
    a = np.asarray(img, float); al = a[..., 3:] / 255
    small = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).resize((n, n), Image.LANCZOS)
    pm = Image.fromarray(np.clip(a[..., :3] * al, 0, 255).astype(np.uint8)).resize((n, n), Image.BOX); am = np.asarray(Image.fromarray(np.clip(al[..., 0] * 255, 0, 255).astype(np.uint8)).resize((n, n), Image.BOX), float)
    p, w = np.asarray(pm, float), am / 255; out = p.copy(); ww = w.copy()
    for s in (2, 6, 16, 48):
        k = ww < .02
        bp = np.stack([np.asarray(Image.fromarray(p[..., i].astype(np.uint8)).filter(ImageFilter.GaussianBlur(s)), float) for i in range(3)], -1); bw = np.asarray(Image.fromarray((w * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(s)), float) / 255
        out[k] = bp[k]; ww[k] = bw[k]
    rgb = np.where(ww[..., None] > .01, out / np.maximum(ww[..., None], .01), np.array(base, float))
    save(np.concatenate([rgb, am[..., None]], -1), name, 82)


leaves('leaf_c', 512, 62, .21, .50, .335, (104, 146, 62), (164, 196, 92), 3)
