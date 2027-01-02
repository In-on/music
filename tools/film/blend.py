"""別々に撮った絵と音を合わせる。会場の変わり目は、2つの絵を重ねてゆっくり溶かす。
python tools/film/blend.py aのフォルダ bのフォルダ 曲のフォルダ 出力先 [1秒のコマ数=60]"""
import json
import os
import shutil
import sys
import wave
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

A, B, M, out = sys.argv[1:5]
fps = int((sys.argv[5:] + ['60'])[0])
os.makedirs(out, exist_ok=True)
F = json.load(open(f'{B}/facts.json'))
C, L = [F['PLAY'] + c for c in F['cuts']], F['LAP']
last = max(int(f[:5]) for f in os.listdir(B) if f.endswith('.jpg'))


def one(n):
    t, name = n / fps, f'{n:05d}.jpg'
    i = sum(t >= c for c in C)
    near = min(C, key=lambda c: abs(c - t))
    k = (t - near + L) / (2 * L)
    if 0 < k < 1:
        j = C.index(near)
        x, y = [np.asarray(Image.open(f'{(A, B)[q % 2]}/{name}'), np.float32) / 255 for q in (j, j + 1)]
        k = k * k * (3 - 2 * k)
        z = ((1 - k) * x ** 2.2 + k * y ** 2.2) ** (1 / 2.2)      # 光として足す。途中で暗くならない
        Image.fromarray((z * 255 + .5).astype(np.uint8)).save(f'{out}/{name}', quality=96, subsampling=0)
    else:
        shutil.copyfile(f'{(A, B)[i % 2]}/{name}', f'{out}/{name}')


with ThreadPoolExecutor(6) as p:
    list(p.map(one, range(last + 1)))


def load(d, name):
    w = wave.open(f'{d}/{name}.wav')
    x = np.frombuffer(w.readframes(w.getnframes()), np.int16).reshape(-1, 2) / 32768
    return x * json.load(open(f'{d}/{name}.json'))['top'] / .89


fx, mu = load(B, 'sound'), load(M, 'music')
n = min(len(fx), round((last + 1) / fps * 48000)) if fps == 60 else len(fx)
mix = np.zeros((n, 2))
mix[:min(n, len(fx))] += fx[:n]
mix[:min(n, len(mu))] += mu[:n] * (.80 / abs(mu).max())
top = abs(mix).max()
mix *= min(1, .93 / top)
with wave.open(f'{out}/sound.wav', 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(48000)
    w.writeframes((mix * 32767).astype('<i2').tobytes())
print('BLENDED', last + 1, 'top', round(float(top), 3), 'music', round(float(abs(mu).max()), 3), 'fx', round(float(abs(fx).max()), 3))
