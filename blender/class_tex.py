"""音楽室(教室)の絵。寄木の床 parquet、天井板 tiles、窓の外の景色 view、黒板・時計・掲示物を並べた board。

python blender/class_tex.py
"""
import math
import os
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets', 'textures')
FONT = 'C:/Windows/Fonts/'
rnd, n = random.Random(5), np.random.default_rng(5)


def save(name, im, q=88):
    for sub, k in (('hi', 1), ('lo', 2)):
        im.resize((im.width // k, im.height // k), Image.LANCZOS).save(os.path.join(OUT, sub, name + '_c.webp'), quality=q, method=6)


def cloud(w, h, step, seed):
    """くり返しても継ぎ目の出ない、なめらかなむら(-1〜1)"""
    r = np.random.default_rng(seed).random((max(2, h // step), max(2, w // step)))
    big = Image.fromarray((np.tile(r, (3, 3)) * 255).astype(np.uint8)).resize((w * 3, h * 3), Image.BICUBIC)
    return np.asarray(big, np.float32)[h:2 * h, w:2 * w] / 127.5 - 1


# ---- 寄木の床。5枚ずつの板を、縦横たがいちがいに並べる。1024 で 2.4m ----
N, B, K = 1024, 256, 5
floor = np.zeros((N, N, 3), np.float32)
tones = np.array([(206, 140, 78), (221, 156, 92), (214, 148, 84), (230, 168, 104), (198, 131, 72)], np.float32)
for by in range(4):
    for bx in range(4):
        flat = (bx + by) % 2
        for k in range(K):
            a, b = round(k * B / K), round((k + 1) * B / K)
            w = b - a
            line = np.cumsum(n.normal(0, 1, w))
            line = (line - line.mean()) / (abs(line - line.mean()).max() + 1e-6)
            grain = np.repeat(line[:, None], B, 1) * 5 + n.normal(0, 1, (w, 1)) * 2.4 + np.sin(np.arange(B) / 41 + rnd.random() * 9)[None] * 2
            s = tones[rnd.randrange(5)] * (1 + rnd.uniform(-.045, .045)) + grain[..., None]
            s[0] *= .74
            s[-1] *= .90
            s[:, 0] *= .78
            if flat:
                floor[by * B + a:by * B + b, bx * B:(bx + 1) * B] = s
            else:
                floor[by * B:(by + 1) * B, bx * B + a:bx * B + b] = s.transpose(1, 0, 2)
floor *= (1 + .035 * cloud(N, N, 256, 9))[..., None]
save('parquet', Image.fromarray(np.clip(floor, 0, 255).astype(np.uint8)), 90)

# ---- 天井の吸音板。512 で 0.9m が1枚 ----
t = np.full((512, 512, 3), (226, 216, 206), np.float32) + (cloud(512, 512, 8, 3) * 3)[..., None]
im = Image.fromarray(np.clip(t, 0, 255).astype(np.uint8))
d = ImageDraw.Draw(im)
for _ in range(900):
    x, y, r = rnd.randrange(512), rnd.randrange(512), rnd.choice((1, 1, 2))
    d.ellipse([x, y, x + r, y + r], fill=(196, 184, 174))
for a in (0, 1, 2):
    d.line([(a, 0), (a, 512)], fill=(170, 158, 150))
    d.line([(0, a), (512, a)], fill=(170, 158, 150))
save('tiles', im)

# ---- 窓の外。青い空、入道雲、こんもりした木 ----
W, H = 2048, 1024
g = np.linspace(0, 1, H)[:, None, None]
sky = np.array((70, 150, 228), np.float32) * (1 - g) + np.array((190, 228, 250), np.float32) * g
im = Image.fromarray(np.broadcast_to(sky, (H, W, 3)).astype(np.uint8)).convert('RGB')


def puff(cx, cy, w, h, k, col, alpha=255, blur=3):
    """丸を重ねた、もこもこの形"""
    global im
    m = Image.new('L', (W, H), 0)
    p = ImageDraw.Draw(m)
    for _ in range(k):
        u = rnd.uniform(-1, 1)
        v = rnd.random() ** .8 * math.sqrt(max(0, 1 - u * u))
        r = h * rnd.uniform(.16, .34)
        p.ellipse([cx + u * w - r, cy - v * h - r, cx + u * w + r, cy - v * h + r], fill=alpha)
    im.paste(Image.new('RGB', (W, H), col), (0, 0), m.filter(ImageFilter.GaussianBlur(blur)))


for cx, cy, w, h in ((260, 560, 300, 210), (900, 610, 380, 170), (1480, 540, 330, 250), (1950, 620, 240, 170), (620, 250, 190, 50), (1230, 190, 230, 46)):
    puff(cx, cy + 14, w, h, 60, (206, 226, 244), 255, 7)
    puff(cx - 8, cy - 8, w * .94, h * .92, 60, (238, 246, 252), 255, 6)
    puff(cx - 22, cy - 24, w * .8, h * .84, 46, (255, 255, 255), 255, 5)
for row, (base, h, dark, mid, lit) in enumerate((
        (800, 130, (120, 176, 150), (142, 194, 160), (172, 214, 172)),
        (900, 150, (70, 138, 84), (98, 166, 92), (146, 200, 108)),
        (1040, 170, (46, 110, 62), (74, 144, 70), (128, 188, 88)))):
    for x in range(-60, W + 120, 150 - row * 10):
        cx, hh = x + rnd.uniform(-40, 40), h * rnd.uniform(.75, 1.25)
        puff(cx, base, 120, hh, 34, dark, 255, 3)
        puff(cx - 8, base - 10, 104, hh * .92, 30, mid, 255, 3)
        puff(cx - 22, base - 26, 78, hh * .84, 22, lit, 220, 3)
save('view', im.filter(ImageFilter.GaussianBlur(1.2)), 86)

# ---- 黒板 (0,0)-(2048,572)、その下に 時計・掲示物 ----
A = Image.new('RGB', (2048, 1024), (230, 224, 212))
BH = 572
base = np.array([40, 92, 78], np.float32) + (cloud(W, BH, 32, 1) * 3.5 + cloud(W, BH, 140, 2) * 4)[..., None]
c = Image.new('L', (W * 2, BH * 2), 0)
p = ImageDraw.Draw(c)
gap, X0, X1, Y0 = 44, 620, 3760, 370
for i in range(5):
    p.line([(X0, Y0 + i * gap), (X1, Y0 + i * gap - 34)], fill=205, width=5)
slope = lambda x: -34 * (x - X0) / (X1 - X0)
p.text((X0 + 110, Y0 + 2 * gap), '\U0001D11E', font=ImageFont.truetype(FONT + 'seguisym.ttf', 330), fill=245, anchor='mm')


def head(x, line, up=True, flag=0, hollow=False, stem=150):
    y = Y0 + line * gap / 2 + slope(x)
    o = Image.new('L', (90, 70), 0)
    q = ImageDraw.Draw(o)
    q.ellipse([14, 17, 74, 53], fill=0 if hollow else 245, outline=245, width=8)
    o = o.rotate(20, Image.BICUBIC)
    c.paste(245, (int(x - 45), int(y - 35)), o)
    sx = x + (26 if up else -26)
    ey = y - stem if up else y + stem
    p.line([(sx, y - 4), (sx, ey)], fill=245, width=9)
    if flag:
        p.line([(sx, ey), (sx + 44, ey + 50 if up else ey - 50), (sx + 34, ey + 84 if up else ey - 84)], fill=245, width=10, joint='curve')
    return sx, ey


for x, a, b in ((1130, 5, 4), (1830, 3, 1), (2760, 6, 5)):          # つないだ8分音符
    u, v = head(x, a), head(x + 170, b)
    p.line([u, v], fill=245, width=24)
for x, l, f in ((1540, 7, 0), (2240, 2, 1), (2500, 5, 0), (3180, 4, 1)):
    head(x, l, l > 2 or True, f)
head(3500, 6, hollow=True)
c = np.asarray(c.resize((W, BH), Image.LANCZOS).filter(ImageFilter.GaussianBlur(.7)), np.float32) / 255 * (.70 + .30 * n.random((BH, W)))
A.paste(Image.fromarray(np.clip(base + (np.array([240, 242, 234]) - base) * c[..., None], 0, 255).astype(np.uint8)), (0, 0))
d = ImageDraw.Draw(A)
d.rectangle([0, 600, 384, 984], fill=(232, 226, 216))               # 時計 (0,600) 384角
cx, cy = 192, 792
d.ellipse([cx - 184, cy - 184, cx + 184, cy + 184], fill=(252, 251, 247))
f = ImageFont.truetype(FONT + 'meiryo.ttc', 46)
for k in range(60):
    a = math.radians(k * 6)
    r = 166 if k % 5 else 158
    d.line([(cx + r * math.cos(a), cy + r * math.sin(a)), (cx + 172 * math.cos(a), cy + 172 * math.sin(a))], fill=(60, 60, 70), width=2 if k % 5 else 5)
for k in range(12):
    a = math.radians(k * 30 - 90)
    d.text((cx + 126 * math.cos(a), cy + 126 * math.sin(a)), str(k or 12), font=f, fill=(52, 52, 62), anchor='mm')
for a, r, w in ((math.radians(-60 - 90), 84, 13), (math.radians(0 - 90), 128, 8)):
    d.line([(cx, cy), (cx + r * math.cos(a), cy + r * math.sin(a))], fill=(34, 34, 42), width=w)
d.ellipse([cx - 11, cy - 11, cx + 11, cy + 11], fill=(34, 34, 42))
big, small = ImageFont.truetype(FONT + 'meiryob.ttc', 44), ImageFont.truetype(FONT + 'meiryo.ttc', 24)
for i, (bg, ink, title, mark) in enumerate((((250, 236, 196), (150, 84, 40), '合唱コンクール', '♪'), ((206, 228, 240), (36, 84, 130), '楽器は大切に', '♬'), ((246, 214, 214), (150, 50, 66), '今月の歌', '♫'), ((214, 234, 206), (50, 104, 60), '音楽室のきまり', '♩'))):
    x0 = 400 + i * 300                                              # 掲示物 (400+300i, 600) 280x400
    d.rectangle([x0, 600, x0 + 280, 1000], fill=bg, outline=ink, width=6)
    d.text((x0 + 140, 650), title, font=ImageFont.truetype(FONT + 'meiryob.ttc', 34), fill=ink, anchor='mm')
    d.text((x0 + 140, 790), mark, font=ImageFont.truetype(FONT + 'seguisym.ttf', 170), fill=ink, anchor='mm')
    for k in range(4):
        d.line([(x0 + 36, 905 + k * 22), (x0 + (244 if k < 3 else 170), 905 + k * 22)], fill=ink, width=3)
d.rectangle([1600, 600, 2048, 1024], fill=(188, 142, 92))           # コルク板
q = np.asarray(A.crop((1600, 600, 2048, 1024)), np.float32) + n.normal(0, 11, (424, 448, 1))
A.paste(Image.fromarray(np.clip(q, 0, 255).astype(np.uint8)), (1600, 600))
save('board', A, 90)
print('TEX OK')
