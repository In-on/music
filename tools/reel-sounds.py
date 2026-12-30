"""リールを巻く音の候補を作る: blender -b -P tools/reel-sounds.py -- <reel.wav のあるフォルダ> <見本を出すフォルダ> [ゲームで使う番号]
糸のすれる音は、つながった雑音から作る。歯車の音は、本物のリールの録音(Fisheefects の reel.wav、CC0)から1粒ずつ取り出して並べ直す。
どれも2秒でひと回りし、終わりと始めがつながる
"""
import os, sys
import aud
import numpy as np

SRC, OUT, *USE = sys.argv[sys.argv.index('--') + 1:]
GAME = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets', 'sound')
SR, L = 44100, 2.0; N = int(SR * L); t = np.arange(N) / SR; rng = np.random.default_rng(8); TAU = 2 * np.pi

raw = aud.Sound(os.path.join(SRC, 'reel.wav')); a = np.array(raw.data(), dtype=np.float64).mean(1); a = np.interp(np.arange(0, len(a) - 1, raw.specs[0] / SR), np.arange(len(a)), a)

def tone(x, points):
    q = np.fft.rfftfreq(len(x), 1 / SR); hz, db = zip(*points); return np.fft.irfft(np.fft.rfft(x) * 10 ** (np.interp(np.log(q + 1), np.log(hz), db) / 20), len(x))
def hiss(points): x = tone(rng.standard_normal(N), points); return x / x.std()                 # 2秒でつながる雑音
def around(x, w): k = np.hanning(int(SR * w) | 1); k /= k.sum(); h = len(k) // 2; return np.convolve(np.concatenate([x[-h:], x, x[:h]]), k, 'valid')

# 録音から、となりと重ならない歯車の1粒を集める
env = np.convolve(abs(a), np.hanning(45) / 22, 'same'); peaks = [i for i in range(400, len(a) - 900) if env[i] > .022 and env[i] == env[i - 90:i + 91].max()]
gaps = [(peaks[k + 1] - peaks[k], peaks[k]) for k in range(1, len(peaks) - 1) if peaks[k] - peaks[k - 1] > 170]; grains = []
for gap, i in sorted(gaps, reverse=True)[:60]:
    n = min(int(gap * .9), int(SR * .013)); g = a[i - 50:i + n].copy(); g[:30] *= np.linspace(0, 1, 30); m = n // 2; g[-m:] *= np.cos(np.linspace(0, np.pi / 2, m)) ** 2; grains.append(g / abs(g).max())
print('REEL grains', len(grains), 'ms', round(np.mean([len(g) for g in grains]) / SR * 1000, 1))

def ticks(count, soft, body, hz, long=.016, sway=.10, accent=1):
    """count は2秒の粒の数。body は箱に響く低い音の強さ、hz はその高さ"""
    out = np.zeros(N)
    for k in range(count):
        i0 = int((k + sway * (rng.random() - .5)) / count * N) % N; amp = (.75 + .5 * rng.random()) * (1 if k % accent == 0 else .62); g = grains[rng.integers(len(grains))]
        n = int(SR * long * 5); q = np.arange(n) / SR; f = hz * (1 + .05 * (rng.random() - .5)); b = body * np.sin(TAU * f * q) * np.exp(-q / long) * np.minimum(1, q / .0012) + body * .4 * np.sin(TAU * f * 2.31 * q) * np.exp(-q / (long * .5)) * np.minimum(1, q / .0008)
        b[:len(g)] += g; out[(i0 + np.arange(n)) % N] += b * amp
    return tone(out, soft)

def line(turns, low, high, deep):
    """糸がスプールに巻かれていく「シュルシュル」。ひと巻きごとに、高さと強さがなめらかに上がって下がる"""
    ph = turns * t / L + .06 * np.sin(TAU * t / L * 2); s = .5 - .5 * np.cos(TAU * ph); lo = hiss([(20, -60), (low * .5, -14), (low, 0), (low * 1.7, -9), (low * 4, -30), (18000, -50)]); hi = hiss([(20, -60), (high * .5, -16), (high, 0), (high * 1.7, -10), (high * 3.5, -34), (18000, -50)])
    rub = 1 + .22 * around(rng.standard_normal(N), .010) / around(rng.standard_normal(N), .010).std(); return (lo * (1 - .55 * s) * .8 + hi * s) * (1 - deep + deep * s ** 1.3) * np.clip(rub, .3, 1.9)

def hum(hz, depth): f = round(hz * L) / L; return (np.sin(TAU * f * t) + .45 * np.sin(TAU * 2 * f * t + 1) + .2 * np.sin(TAU * 3 * f * t + 2)) * (1 - depth + depth * np.sin(TAU * 4 * t / L) ** 2)

SOFT = [(20, -40), (180, -12), (400, 0), (2600, 0), (4500, -7), (8000, -18), (16000, -36)]; DARK = [(20, -40), (150, -8), (350, 0), (1500, 0), (3000, -7), (6000, -20), (16000, -40)]
HIGH = [(20, -60), (500, -26), (1100, -6), (1700, 0), (4200, 0), (6500, -5), (10000, -14), (16000, -32)]
K = {
    '1_シュルシュル(糸だけ)': lambda: line(14, 1500, 3300, .80),
    '2_シュルシュル+カリカリ(糸と歯車)': lambda: line(14, 1500, 3200, .72) + 1.9 * ticks(44, SOFT, .55, 720, .010, .10, 4),
    '3_カリカリ(歯車がはっきり)': lambda: .28 * line(12, 1500, 3000, .6) + 2.4 * ticks(32, SOFT, .85, 620, .013, .14, 2),
    '4_コロコロ(木のリール)': lambda: .40 * line(10, 1100, 2300, .75) + 2.2 * ticks(24, DARK, 1.5, 430, .024, .10, 3),
    '5_スルスル(なめらかなリール)': lambda: .85 * line(8, 1900, 3000, .42) + .22 * hum(118, .4) + .7 * ticks(88, SOFT, .30, 900, .006, .06, 11),
    '6_高めカリカリ(軽くて細かい)': lambda: ticks(52, HIGH, .55, 1750, .0045, .08, 4),
    '7_高めカリカリ+糸': lambda: 2.0 * ticks(52, HIGH, .55, 1750, .0045, .08, 4) + .55 * line(14, 1900, 3600, .72),
    '8_チキチキ(金属っぽい)': lambda: ticks(40, HIGH, 1.0, 2700, .0065, .05, 2),
    '9_チリリリ(速く細かい)': lambda: ticks(104, HIGH, .45, 2150, .0032, .06, 8) * (1 + .18 * np.sin(TAU * 4 * t / L)),
}

def level(x, loud=.105): x = x - x.mean(); x *= loud / np.sqrt((x ** 2).mean()); return np.tanh(x * 1.6) / 1.6
def speed(loop, rate): return np.interp(np.cumsum(rate) % N, np.arange(N + 1), np.append(loop, loop[0]))
def write(path, x): aud.Sound.buffer(np.ascontiguousarray(x.astype(np.float32).reshape(-1, 1)), SR).write(path, SR, 1, aud.FORMAT_S16, aud.CONTAINER_MP3, aud.CODEC_MP3, 128000, 4096)

os.makedirs(OUT, exist_ok=True); loops = {}
for name, make in K.items():
    loop = loops[name[0]] = level(make()); keys = [(0, 0), (.25, .9), (1.7, 1.0), (1.85, 0), (2.25, 0), (2.5, 1.0), (3.6, 1.12), (4.6, 1.0), (4.85, 0), (5.2, 0)]; q = np.arange(int(5.2 * SR)) / SR; v = np.interp(q, *zip(*keys))      # 巻く→止める→また巻く
    x = speed(loop, .62 + .40 * v) * np.clip(v * 1.6, 0, 1) ** 1.2 * 1.9; x *= min(1, .85 / abs(x).max()); write(os.path.join(OUT, name + '.mp3'), x)
    F = abs(np.fft.rfft(loop)) ** 2; c = np.cumsum(F) / F.sum(); fr = np.fft.rfftfreq(N, 1 / SR); e = around(abs(loop), .02); print('REEL', name, 'peak %.2f' % abs(x).max(), 'hz', [int(fr[np.searchsorted(c, p)]) for p in (.1, .5, .9)], 'seam %.3f' % abs(loop[0] - loop[-1]), 'swing %.2f' % (e.std() / e.mean()))
if USE:                                                    # 巻く音と、糸が出ていく音(糸だけ)を、少し長めに書き出す
    pad = lambda x: np.concatenate([x, x[:int(.5 * SR)]])
    write(os.path.join(GAME, 'reel.mp3'), np.concatenate([pad(loops[USE[0]]), pad(loops['1'])])); print('REEL game', os.path.getsize(os.path.join(GAME, 'reel.mp3')))
