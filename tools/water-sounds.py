"""釣りの音のもとの録音を切り出して、public/assets/sound/lake.mp3 にまとめる。
blender -b -P tools/water-sounds.py -- <録音を置いたフォルダ>   (Blender の音の読み書きだけを使う)
もとの録音(すべて OpenGameArt、CC0): splash.wav・reel.wav (Fisheefects)、water_drops_1.ogg (Object Dropping into Water)、water_splash-01.flac (6 Short water splashes)
"""
import os, sys
import aud
import numpy as np

SRC = sys.argv[sys.argv.index('--') + 1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets', 'sound', 'lake.mp3')
SR = 44100

def load(name):
    s = aud.Sound(os.path.join(SRC, name)); r = s.specs[0]; a = np.array(s.data(), dtype=np.float64).mean(1)
    return a if r == SR else speed(a, r / SR)

def speed(a, k): return np.interp(np.arange(0, len(a) - 1, k), np.arange(len(a)), a)

def tone(a, points):
    """高さごとに強さを変える。points は (Hz, dB)"""
    n = len(a) + SR // 5; q = np.fft.rfftfreq(n, 1 / SR); hz, db = zip(*points)
    return np.fft.irfft(np.fft.rfft(a, n) * 10 ** (np.interp(np.log(q + 1), np.log(hz), db) / 20), n)[:len(a)]

def quiet(a, floor, k=2.2, w=1024):
    """録音の「サー」を引く。floor は何も鳴っていない所"""
    win = np.hanning(w + 1)[:-1]; h = w // 4; cut = lambda x: [np.fft.rfft(x[i:i + w] * win) for i in range(0, len(x) - w, h)]
    base = np.sqrt(np.mean([abs(f) ** 2 for f in cut(floor)], 0)); pad = np.concatenate([np.zeros(w), a, np.zeros(w)]); out = np.zeros(len(pad)); keep = np.ones(w // 2 + 1)
    for j, f in enumerate(cut(pad)):
        g = np.clip(1 - (k * base / (abs(f) + 1e-9)) ** 2, .02, 1); g = np.convolve(np.pad(g, 2, 'edge'), np.ones(5) / 5, 'valid'); keep = np.maximum(g, keep * .6) if j else g
        out[j * h:j * h + w] += np.fft.irfft(f * keep) * win / 1.5
    return out[w:w + len(a)]

def shape(a, rise, fall, peak=.8):
    a = a - a.mean(); n, m = int(SR * rise), int(SR * fall); a[:n] *= np.sin(np.linspace(0, np.pi / 2, n)) ** 2; a[-m:] *= np.cos(np.linspace(0, np.pi / 2, m)) ** 2
    return a * peak / abs(a).max()

def even(a, loud, top=.5):
    """聞こえる大きさをそろえる。鳴り始めのとがった「カチッ」だけをおさえる"""
    n = int(SR * .05); lim = lambda x: x * np.minimum(1, (top / (np.convolve(np.lib.stride_tricks.sliding_window_view(np.pad(abs(x), 130), 261).max(1), np.hanning(131) / np.hanning(131).sum(), 'same') + 1e-9)) ** .85)
    for _ in range(6): a = lim(a * loud / max(np.sqrt((a[i:i + n] ** 2).mean()) for i in range(0, len(a) - n, n // 4)))
    return a * min(1, .8 / abs(a).max())

def mix(*parts):
    out = np.zeros(max(int(at * SR) + len(a) for a, at, _ in parts))
    for a, at, k in parts: out[int(at * SR):int(at * SR) + len(a)] += a * k
    return out

SOFT = [(20, -30), (90, -12), (200, 0), (2500, 0), (5000, -5), (9000, -14), (16000, -30)]      # 高い所をおさえて、耳にささらないように
DROP = [(20, -40), (150, -16), (260, -9), (420, 0), (900, 3), (3000, 3), (6000, -4), (12000, -20)]   # 入れ物のこもった響きをおさえる

drops = load('water_drops_1.ogg'); hush = drops[int(1.0 * SR):int(1.55 * SR)]
def drop(at, long, k=1): return shape(speed(tone(quiet(drops[int(at * SR):int((at + long) * SR)], hush), DROP), k), .004, .12)
wet, spray = shape(tone(load('splash.wav')[:int(1.35 * SR)], SOFT), .006, .5), shape(tone(load('water_splash-01.flac'), [(20, -40), (300, -12), (900, 0), (3000, -4), (6000, -14), (16000, -34)]), .01, .4)

reel = tone(load('reel.wav'), [(20, -40), (500, -20), (1000, 0), (3000, 0), (5000, -7), (9000, -18), (16000, -34)])
# くり返しの長さは2秒ちょうど。終わりと始めを重ねてつなぐ
L, X = int(2 * SR), int(.25 * SR); part = reel[SR:SR + L + X].copy(); t = np.linspace(0, np.pi / 2, X); part[:X] = part[:X] * np.sin(t) + part[L:L + X] * np.cos(t); loop = part[:L]; loop *= .7 / abs(loop).max()

soft = shape(tone(speed(wet, .95)[:int(.9 * SR)], [(20, -30), (300, -10), (900, 0), (2500, -2), (5000, -12), (16000, -40)]), .02, .6)   # 「ぽちゃん」のあとに残る小さなしぶき
def plop(a, wet=.30): return mix((a, 0, 1), (soft, .05, wet))
LOUD = {'splash': .22, 'plop': .28, 'dab': .20}
CLIPS = [   # 1つ目は、鳴り始めの位置合わせにも使う
    ('splash', wet), ('splash', shape(mix((speed(wet, .87), 0, .9), (spray, .03, .30)), .006, .5)), ('splash', shape(mix((speed(wet, 1.09), 0, .85), (spray, .10, .42), (drop(6.52, .42), .06, .35)), .006, .45)),
    ('plop', plop(drop(3.68, .55))), ('plop', plop(drop(6.555, .5))), ('plop', plop(drop(6.555, .5, .86), .4)), ('plop', plop(drop(3.68, .55, 1.14), .24)),
    ('dab', drop(.40, .30, 1.5)), ('dab', drop(2.02, .32, 1.6)), ('dab', drop(5.20, .32, 1.45)), ('reel', np.concatenate([loop, loop[:int(.3 * SR)]])),
]
at, out, slots = .2, [np.zeros(int(.2 * SR))], []
for name, a in CLIPS:
    a = even(a, LOUD[name]) if name in LOUD else a
    slots.append((name, round(at, 4), round(len(a) / SR, 3))); gap = int(np.ceil((at + len(a) / SR + .15) * 100) / 100 * SR) - int(round(at * SR)) - len(a); out += [a, np.zeros(gap)]; at = round((int(round(at * SR)) + len(a) + gap) / SR, 4)
    n = int(.05 * SR); e = [np.sqrt((a[i:i + n] ** 2).mean()) for i in range(0, len(a) - n, n)]; print('CLIP', *slots[-1], 'loud %.3f' % max(e), 'top %.2f' % abs(a).max(), 'env', ' '.join('%.2f' % v for v in e[:14]))
os.makedirs(os.path.dirname(OUT), exist_ok=True); all_ = np.concatenate(out).astype(np.float32)
aud.Sound.buffer(np.ascontiguousarray(all_.reshape(-1, 1)), SR).write(OUT, SR, 1, aud.FORMAT_S16, aud.CONTAINER_MP3, aud.CODEC_MP3, 112000, 4096)
print('CLIP', os.path.getsize(OUT), 'bytes', round(len(all_) / SR, 2), 's'); np.save(os.path.join(SRC, 'all.npy'), all_)
