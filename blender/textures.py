"""PBRテクスチャを数式だけで作る(外部素材なし)。継ぎ目なく並べられる。"""
import os

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'public', 'assets', 'textures')

# 名前 -> 1枚が覆う実寸(m)。Three.js側の materials.js と同じ値にすること
TILE = dict(floor=2.4, stage=2.4, wood=1.2, slat=(0.48, 1.92), fabric=0.16, carpet=0.6, plaster=1.5, leaf=1.0, parquet=2.4, tiles=0.9, view=1.0, vista=1.0, board=1.0, marblef=2.8, marble=2.2,
            gym=2.4, birch=1.2, school=1.0)      # 下の3つは school_tex.py


def noise(n, fx, fy, seed, beta=0.0):
    """周波数(fx,fy)付近より低い成分だけを通した、周期的なノイズ。平均0・標準偏差1"""
    r = np.random.default_rng(seed)
    f = np.fft.fft2(r.standard_normal((n, n)))
    ky = np.fft.fftfreq(n)[:, None] * n
    kx = np.fft.fftfreq(n)[None, :] * n
    q = (kx / fx) ** 2 + (ky / fy) ** 2
    f *= np.exp(-q) / (1 + q) ** beta
    f[0, 0] = 0
    a = np.fft.ifft2(f).real
    return a / a.std()


def sm(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def grain(n, seed):
    """縦方向に流れる木目。(0..1の濃さ, 導管の溝)"""
    y, x = np.mgrid[0:n, 0:n] / n
    warp = noise(n, 3, 1.2, seed) * .035 + noise(n, 9, 2, seed + 1) * .006
    rings = .5 + .5 * np.sin(2 * np.pi * (x * 9 + warp * 16))
    rings = rings ** 1.6
    fine = noise(n, n / 9, 3, seed + 2)
    mid = noise(n, 40, 2, seed + 3)
    pores = sm(1.3, 2.6, noise(n, n / 5, 14, seed + 4))
    g = .5 + .20 * (rings - .5) + .10 * mid + .07 * fine + .05 * noise(n, 4, 3, seed + 5)
    return np.clip(g, 0, 1), pores


def ramp(t, cols):
    c = np.array(cols, float) / 255
    xs = np.linspace(0, 1, len(cols))
    return np.stack([np.interp(t, xs, c[:, i]) for i in range(3)], -1)


def normal(h, size_m, depth_m):
    """高さ(0..1)から法線マップ。depth_mが実際の凹凸の深さ"""
    n = h.shape[0]
    s = depth_m * n / size_m
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5 * s
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5 * s
    v = np.stack([-dx, -dy, np.ones_like(h)], -1)
    v /= np.linalg.norm(v, axis=-1, keepdims=True)
    return v * .5 + .5


def shrink(a, k):
    n = a.shape[0] // k
    return a.reshape(n, k, n, k, -1).mean((1, 3))


def save(name, a, lo=2):
    if a.ndim == 2:
        a = np.repeat(a[..., None], 3, -1)
    for sub, k in (('hi', 1), ('lo', lo)):
        b = shrink(a, k) if k > 1 else a
        n = b.shape[0]
        d = os.path.join(OUT, sub)
        os.makedirs(d, exist_ok=True)
        img = bpy.data.images.new(name, n, n, alpha=False)
        px = np.ones((n, n, 4), np.float32)
        px[..., :3] = np.clip(b, 0, 1)
        img.pixels.foreach_set(px.ravel())      # 行0が下端 = UVのv=0
        img.file_format = 'WEBP'
        img.filepath_raw = os.path.join(d, name + '.webp')
        img.save(quality=88)
        bpy.data.images.remove(img)


def planks(n, count, seed, cols, gap):
    g, pores = grain(n, seed)
    r = np.random.default_rng(seed)
    w = n / count
    col = np.zeros((n, n, 3))
    hgt = np.zeros((n, n))
    rough = np.zeros((n, n))
    yy = np.arange(n)
    for i in range(count):
        x0, x1 = int(round(i * w)), int(round((i + 1) * w))
        cut = int(r.integers(0, n))
        for part in range(2):                    # 1列に長さの違う板が2枚
            L = int(n * (.42 if part else .58))
            a = (cut + (int(n * .58) if part else 0)) % n
            rows = (a + np.arange(L)) % n
            ox, oy = r.integers(0, n, 2)
            sx = (np.arange(x0, x1) + ox) % n
            sy = (rows + oy) % n
            t = g[np.ix_(sy, sx)] + r.normal(0, .085)
            c = ramp(np.clip(t, 0, 1), cols) * (1 + r.normal(0, .035, 3) * .5)
            p = pores[np.ix_(sy, sx)][..., None]
            col[np.ix_(rows, np.arange(x0, x1))] = c * (1 - .22 * p)
            hgt[np.ix_(rows, np.arange(x0, x1))] = .9 + .02 * t - .06 * p[..., 0]
            rough[np.ix_(rows, np.arange(x0, x1))] = r.normal(0, .018)
            e = np.minimum(np.arange(L), np.arange(L)[::-1])
            m = 1 - sm(0, gap, e + .5)
            hgt[np.ix_(rows, np.arange(x0, x1))] -= .7 * m[:, None]
            col[np.ix_(rows, np.arange(x0, x1))] *= (1 - .55 * m)[:, None, None]
        xs = np.arange(x0, x1)
        e = np.minimum(xs - x0, x1 - 1 - xs)
        m = 1 - sm(0, gap, e + .5)
        hgt[:, xs] -= .7 * m
        col[:, xs] *= (1 - .55 * m)[None, :, None]
    return col, np.clip(hgt, 0, 1), rough


def make():
    n = 2048
    dark = [(58, 31, 17), (98, 57, 32), (133, 83, 49), (161, 106, 66)]
    honey = [(120, 68, 32), (170, 106, 56), (199, 135, 78), (221, 163, 104)]
    for name, seed, cols, cnt in (('floor', 11, dark, 24), ('stage', 47, honey, 26)):
        c, h, r = planks(n, cnt, seed, cols, 3.2)
        smear = noise(n, 5, 5, seed + 70) * .022 + noise(n, 60, 14, seed + 71) * .012
        save(name + '_c', c)
        save(name + '_n', normal(h, TILE[name], .0009))
        save(name + '_r', np.clip((.36 if name == 'floor' else .27) + r + smear + .25 * (h < .5), .05, 1))

    n = 1024
    g, p = grain(n, 5)
    veneer = [(92, 50, 30), (138, 80, 49), (170, 106, 68), (193, 129, 87)]
    c = ramp(g, veneer) * (1 - .25 * p[..., None])
    save('wood_c', c)
    save('wood_n', normal(1 - .5 * p + .08 * g, TILE['wood'], .00035))
    save('wood_r', np.clip(.42 + .06 * (g - .5) + .14 * p + .02 * noise(n, 6, 6, 9), 0, 1))

    # 縦格子の音響パネル: 0.48mに4本、間は暗い溝
    x = (np.arange(n) / n * 4) % 1
    e = np.abs(x - .5) * 2                        # 0=板の中央 1=溝の中央
    board = 1 - sm(.70, .82, e)
    prof = np.repeat(board[None], n, 0)
    shift = np.floor(np.arange(n) / n * 4).astype(int) * 211
    gs = g[:, (np.arange(n) + shift) % n]
    tint = np.array([1, .9, 1.07, .95])[np.floor(np.arange(n) / n * 4).astype(int)]
    c = ramp(gs, veneer) * tint[None, :, None]
    ao = .10 + .90 * prof
    save('slat_c', c * ao[..., None])
    save('slat_n', normal(prof, TILE['slat'][0], .012))
    save('slat_r', np.clip(.46 + .45 * (1 - prof), 0, 1))

    # 布(白で作り、色は材質側で掛ける)
    n = 512
    y, x = np.mgrid[0:n, 0:n] / n
    k = 40
    a = np.abs(np.sin(np.pi * k * x)) ** .7
    b = np.abs(np.sin(np.pi * k * y)) ** .7
    chk = (np.floor(x * k) + np.floor(y * k)) % 2
    weave = np.where(chk > 0, a * (.55 + .45 * b), b * (.55 + .45 * a))
    fuzz = noise(n, 130, 130, 21)
    h = np.clip(weave * .8 + .1 + .05 * fuzz, 0, 1)
    pile = noise(n, 5, 5, 22) * .006 + noise(n, 22, 14, 23) * .008
    save('fabric_c', np.clip(.72 + .2 * h + pile + .02 * fuzz, 0, 1))
    save('fabric_n', normal(h, TILE['fabric'], .0006))

    n = 1024
    f1 = noise(n, 210, 210, 31)
    f2 = noise(n, 70, 70, 32)
    h = np.clip(.5 + .17 * f1 + .1 * f2, 0, 1)
    save('carpet_c', np.clip(.52 + .45 * h + .02 * noise(n, 6, 6, 33), 0, 1))
    save('carpet_n', normal(h, TILE['carpet'], .0022))

    h = .5 + .12 * noise(n, 90, 90, 41) + .05 * noise(n, 14, 14, 42)
    save('plaster_n', normal(np.clip(h, 0, 1), TILE['plaster'], .0010))

    # 葉: uが幅、vが付け根から先
    n = 256
    y, x = np.mgrid[0:n, 0:n] / (n - 1)
    d = np.abs(x - .5) * 2
    mid = 1 - sm(.0, .07, d)
    vein = np.abs(np.sin(np.pi * (y * 9 - d * 2.6))) ** 14
    t = np.clip(.45 + .13 * noise(n, 6, 6, 51) + .2 * y - .1 * d, 0, 1)
    c = ramp(t, [(46, 82, 34), (78, 124, 52), (118, 160, 76)])
    c = c + (mid * .12 + vein * .035)[..., None] * np.array([.8, 1, .5])
    save('leaf_c', c, 1)
    print('TEXTURES OK')


if __name__ == '__main__':
    make()
