"""体育館と音楽室の絵。明るい床板と木の板、それに黒板・肖像・校章・時計・得点板を1枚に並べた school_c。

python blender/school_tex.py
"""
import math
import os
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets', 'textures')
FONT = 'C:/Windows/Fonts/'


def save(name, im, q=88):
    for sub, k in (('hi', 1), ('lo', 2)):
        im.resize((im.width // k, im.height // k), Image.LANCZOS).save(os.path.join(OUT, sub, name + '_c.webp'), quality=q, method=6)


def tone(src, ramp, gain=1.0):
    """木目の濃淡だけを使い、別の色の板にする"""
    g = np.asarray(Image.open(os.path.join(OUT, 'hi', src + '_c.webp')).convert('L'), np.float32)
    lo, hi = np.percentile(g, [1, 99])
    t = np.clip(((g - lo) / (hi - lo) - .5) * gain + .5, 0, 1)
    xs = np.linspace(0, 1, len(ramp))
    return Image.fromarray(np.stack([np.interp(t, xs, [c[i] for c in ramp]) for i in range(3)], -1).astype(np.uint8))


save('gym', tone('stage', [(150, 104, 60), (203, 155, 100), (222, 178, 122), (238, 202, 150)], .8))
save('birch', tone('wood', [(178, 134, 86), (208, 168, 116), (222, 186, 136), (234, 204, 158)], .8))

W, H = 2048, 1024
A = Image.new('RGB', (W, H), (60, 40, 30))
d = ImageDraw.Draw(A)
rnd = random.Random(7)

# ---- 五線の黒板 (0, 0)-(2048, 512) ----
n = np.random.default_rng(3)
smear = Image.fromarray((n.random((32, 128)) * 255).astype(np.uint8)).resize((W, 512), Image.BICUBIC).filter(ImageFilter.GaussianBlur(10))
base = np.array([24, 66, 52], np.float32) + (np.asarray(smear, np.float32)[..., None] - 128) * .06
board = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8))
chalk = Image.new('L', (W, 512), 0)
c = ImageDraw.Draw(chalk)
STAFF = [(70, 84), (290, 84)]
gap = 21
for x0, y0 in [(60, 70), (60, 290)]:
    for i in range(5):
        c.line([(x0, y0 + i * gap), (W - 60, y0 + i * gap)], fill=150, width=2)
clef = ImageFont.truetype(FONT + 'seguisym.ttf', 150)
bass = ImageFont.truetype(FONT + 'seguisym.ttf', 120)
c.text((118, 70 + 2 * gap), '\U0001D11E', font=clef, fill=225, anchor='mm')
c.text((118, 290 + 1.6 * gap), '\U0001D122', font=bass, fill=225, anchor='mm')


def note(x, line, y0, up=True, flag=False, open_=False):
    y = y0 + line * gap / 2
    box = [x - 13, y - 9, x + 13, y + 9]
    if open_:
        c.ellipse(box, outline=230, width=4)
    else:
        c.ellipse(box, fill=230)
    sx = x + 12 if up else x - 12
    c.line([(sx, y), (sx, y - 70 if up else y + 70)], fill=230, width=4)
    if flag:
        ey = y - 70 if up else y + 70
        c.line([(sx, ey), (sx + 18, ey + (26 if up else -26))], fill=230, width=6)


for i in range(16):                                     # ただの音階の上り下り
    k = i if i < 8 else 15 - i
    note(330 + i * 98 + (i // 4) * 22, 8 - k, 70, k < 5)
for i in range(8):
    note(330 + i * 196 + (i // 2) * 22, [8, 4, 2, 4, 6, 3, 1, 3][i], 290, i % 4 != 2, open_=i % 4 == 3)
for k in range(5):
    x = 282 + k * (98 * 4 + 22)
    for y0 in (70, 290):
        c.line([(x, y0), (x, y0 + 4 * gap)], fill=180, width=3)
chalk = np.asarray(chalk.filter(ImageFilter.GaussianBlur(.8)), np.float32) / 255 * (.72 + .28 * n.random((512, W)))
b = np.asarray(board, np.float32)
A.paste(Image.fromarray(np.clip(b + (np.array([236, 236, 222]) - b) * chalk[..., None], 0, 255).astype(np.uint8)), (0, 0))

# ---- 音楽家の肖像 5枚 (0..1600, 512..1024)。だれでもない、昔の音楽家ふうの絵 ----
LOOKS = [  # 背景, 上着, 髪, 髪の形, 服のえり
    ((74, 52, 34), (60, 30, 28), (206, 198, 184), 'wig', (232, 224, 206)),
    ((52, 58, 44), (34, 48, 74), (196, 186, 170), 'tail', (226, 216, 198)),
    ((70, 40, 30), (30, 28, 30), (92, 84, 80), 'wild', (222, 212, 196)),
    ((48, 50, 62), (26, 30, 36), (58, 40, 28), 'side', (214, 206, 192)),
    ((62, 54, 38), (40, 34, 30), (120, 104, 84), 'beard', (218, 210, 194)),
]
for i, (bg, coat, hair, kind, collar) in enumerate(LOOKS):
    w, h = 320, 512
    yy, xx = np.mgrid[0:h, 0:w]
    r = np.hypot((xx - w * .45) / w, (yy - h * .4) / h)
    im = Image.fromarray(np.clip(np.array(bg, np.float32) * (1.75 - 1.9 * r)[..., None], 0, 255).astype(np.uint8))
    p = ImageDraw.Draw(im)
    skin, shade = (214, 168, 132), (176, 124, 92)
    cx, cy = 160, 190
    p.polygon([(10, 512), (30, 400), (105, 338), (215, 338), (290, 400), (310, 512)], fill=coat)
    p.polygon([(118, 332), (202, 332), (176, 470), (144, 470)], fill=collar)
    p.rectangle([132, 268, 188, 345], fill=shade)
    if kind in ('wig', 'tail'):
        p.ellipse([cx - 92, cy - 110, cx + 92, cy + 60], fill=hair)
        for s in (-1, 1):
            for q in range(4 if kind == 'wig' else 2):
                p.ellipse([cx + s * 80 - 26, cy - 20 + q * 36, cx + s * 80 + 26, cy + 24 + q * 36], fill=tuple(int(v * (1 - .06 * (q % 2))) for v in hair))
    elif kind == 'wild':
        for q in range(26):
            a = math.pi * (1.0 + q / 25)
            p.ellipse([cx + 80 * math.cos(a) - 32, cy - 6 + 92 * math.sin(a) - 32, cx + 80 * math.cos(a) + 32, cy - 6 + 92 * math.sin(a) + 32], fill=tuple(int(v * (.85 + .3 * rnd.random())) for v in hair))
        for s in (-1, 1):
            p.ellipse([cx + s * 78 - 30, cy - 40, cx + s * 78 + 30, cy + 70], fill=hair)
    else:
        p.ellipse([cx - 80, cy - 104, cx + 80, cy + 50], fill=hair)
    p.ellipse([cx - 62, cy - 78, cx + 62, cy + 96], fill=skin)
    p.pieslice([cx - 62, cy - 78, cx + 62, cy + 96], -80, 80, fill=tuple(int((a + b_) / 2) for a, b_ in zip(skin, shade)))
    p.ellipse([cx - 58, cy - 74, cx + 40, cy + 92], fill=skin)
    if kind in ('side', 'beard'):
        p.pieslice([cx - 70, cy - 98, cx + 74, cy + 20], 180, 352, fill=hair)
    if kind == 'beard':
        p.pieslice([cx - 60, cy - 10, cx + 60, cy + 128], 8, 172, fill=hair)
    for s in (-1, 1):
        ex = cx + s * 25 - 4
        p.ellipse([ex - 11, cy - 3, ex + 11, cy + 9], fill=(238, 230, 218))
        p.ellipse([ex - 5, cy - 3, ex + 6, cy + 9], fill=(48, 34, 28))
        p.line([(ex - 15, cy - 16), (ex + 14, cy - 18)], fill=tuple(int(v * .6) for v in hair), width=6)
    p.line([(cx - 4, cy + 4), (cx - 12, cy + 38), (cx + 2, cy + 40)], fill=shade, width=5)
    p.line([(cx - 20, cy + 60), (cx + 14, cy + 59)], fill=(150, 78, 66), width=5)
    for q in range(3):
        p.polygon([(140, 340 + q * 34), (180, 340 + q * 34), (190, 372 + q * 34), (130, 372 + q * 34)], outline=tuple(int(v * .84) for v in collar), width=3)
    im = im.filter(ImageFilter.GaussianBlur(2.2)).filter(ImageFilter.ModeFilter(7))      # 筆あとのような面にする
    grain = n.normal(0, 5, (h, w, 1))
    A.paste(Image.fromarray(np.clip(np.asarray(im, np.float32) + grain, 0, 255).astype(np.uint8)), (i * 320, 512))

# ---- 校章 (1600, 512) 224角 / 時計 (1824, 512) 224角 / 得点板 (1600, 736) 448x288 ----
d.rectangle([1600, 512, 1824, 736], fill=(86, 20, 30))
cx, cy = 1712, 624
for k in range(5):
    a = -math.pi / 2 + k * 2 * math.pi / 5
    x, y = cx + 58 * math.cos(a), cy + 58 * math.sin(a)
    d.ellipse([x - 44, y - 44, x + 44, y + 44], fill=(222, 176, 74))
d.ellipse([cx - 56, cy - 56, cx + 56, cy + 56], fill=(86, 20, 30), outline=(240, 206, 120), width=5)
d.text((cx, cy + 2), '♪', font=ImageFont.truetype(FONT + 'seguisym.ttf', 92), fill=(240, 206, 120), anchor='mm')
d.rectangle([1824, 512, 2048, 736], fill=(40, 40, 44))
cx, cy = 1936, 624
d.ellipse([cx - 106, cy - 106, cx + 106, cy + 106], fill=(244, 242, 234), outline=(60, 60, 66), width=10)
f = ImageFont.truetype(FONT + 'meiryob.ttc', 30)
for k in range(12):
    a = math.radians(k * 30 - 90)
    d.text((cx + 74 * math.cos(a), cy + 74 * math.sin(a)), str(k or 12), font=f, fill=(40, 40, 44), anchor='mm')
for a, r, w in ((math.radians(95 - 90), 46, 9), (math.radians(60 - 90), 70, 6)):
    d.line([(cx, cy), (cx + r * math.cos(a), cy + r * math.sin(a))], fill=(30, 30, 34), width=w)
d.ellipse([cx - 7, cy - 7, cx + 7, cy + 7], fill=(150, 40, 40))
d.rectangle([1600, 736, 2048, 1024], fill=(22, 26, 30))
d.rectangle([1610, 746, 2038, 1014], outline=(190, 194, 198), width=5)
f = ImageFont.truetype(FONT + 'meiryob.ttc', 34)
for x, t in ((1716, 'HOME'), (1932, 'GUEST')):
    d.text((x, 790), t, font=f, fill=(232, 234, 236), anchor='mm')
seg = {'0': 'abcdef', '8': 'abcdefg', '2': 'abged'}


def digit(x, y, s, t, col):
    P = {'a': (0, 0, 1, 0), 'b': (1, 0, 1, 1), 'c': (1, 1, 1, 2), 'd': (0, 2, 1, 2), 'e': (0, 1, 0, 2), 'f': (0, 0, 0, 1), 'g': (0, 1, 1, 1)}
    for k, (x0, y0, x1, y1) in P.items():
        d.line([(x + x0 * s, y + y0 * s), (x + x1 * s, y + y1 * s)], fill=col if k in seg[t] else (44, 34, 34), width=10)


for x, t in ((1656, '8'), (1730, '8'), (1868, '8'), (1942, '8')):
    digit(x, 840, 46, t, (255, 92, 56))
save('school', A, 90)
print('TEX OK')
