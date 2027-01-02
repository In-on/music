"""結婚式場の大理石。目地のある床 marblef(2.8m に 2×2 枚)と、柱や段の marble。 python blender/wed_tex.py"""
import os

import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets', 'textures')


def noise(n, cells, seed):
    """継ぎ目の出ないなめらかなむら(-1〜1)"""
    r = np.random.default_rng(seed).random((cells, cells))
    big = Image.fromarray((np.tile(r, (3, 3)) * 65535).astype(np.int32).astype(np.float32)).resize((n * 3, n * 3), Image.BICUBIC)
    return np.asarray(big)[n:2 * n, n:2 * n] / 32767.5 - 1


def fbm(n, cells, seed, k=6):
    return sum(noise(n, min(n, cells * 2 ** i), seed + i) * .55 ** i for i in range(k))


def marble(n, seed, vein=1):
    a, b, c = fbm(n, 3, seed), fbm(n, 4, seed + 20), fbm(n, 6, seed + 40)
    v1 = np.exp(-np.abs(a + .25 * c) * 26) * np.clip(.55 + b, 0, 1)           # 細い筋
    v2 = np.exp(-np.abs(b - .3 * a + .2) * 9) * .35
    base = np.array([236, 231, 226], np.float32) + np.stack([c * 5 + a * 3, c * 5 + a * 2, c * 4], -1)
    return base - (v1 * 46 * vein + v2 * 26 * vein)[..., None] * np.array([.92, .98, 1.0], np.float32)


def save(name, px, q=90):
    im = Image.fromarray(np.clip(px, 0, 255).astype(np.uint8))
    for sub, k in (('hi', 1), ('lo', 2)):
        im.resize((im.width // k, im.height // k), Image.LANCZOS).save(os.path.join(OUT, sub, name + '_c.webp'), quality=q, method=6)


N, H = 1024, 512
save('marble', marble(N, 3, .8))
f = np.zeros((N, N, 3), np.float32)
big = [marble(N, s) for s in (11, 71)]
for j in range(2):
    for i in range(2):
        t = big[(i + j) % 2][j * H:(j + 1) * H, i * H:(i + 1) * H].copy()
        t = (t[::-1] if i else t) * (1 - .018 * ((i * 2 + j) % 3))
        for e in (0, 1):
            t[e] *= .86; t[-1 - e] *= .86; t[:, e] *= .86; t[:, -1 - e] *= .86
        f[j * H:(j + 1) * H, i * H:(i + 1) * H] = t
save('marblef', f)
