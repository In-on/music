"""釣りの引き合いの間、小さく流れる曲を作る: blender -b -P tools/fishing-song.py
このゲームのために書いた曲(1分160拍、16小節、24秒でひと回り)。ピアノは public/assets/piano の録音、ほかは作った音。終わりと始めがつながる
"""
import os
import aud
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); PIANO = os.path.join(HERE, '..', 'public', 'assets', 'piano'); OUT = os.path.join(HERE, '..', 'public', 'assets', 'sound', 'chase.mp3')
SR, BEAT = 44100, 60 / 160; N = round(SR * BEAT * 64); TAU = 2 * np.pi; rng = np.random.default_rng(3); E = BEAT / 2
CHORDS = 'Am F C G Am F C G F G Em Am F G C G'.split(); TONES = dict(Am=(57, 60, 64), F=(53, 57, 60), C=(55, 60, 64), G=(55, 59, 62), Em=(55, 59, 64)); ROOT = dict(Am=33, F=29, C=36, G=31, Em=28)
TUNE = '''E5 - A5 - - G5 E5 -|C5 - F5 - - E5 C5 -|D5 E5 - G5 - - E5 D5|B4 - D5 - G5 - - -|E5 - A5 - - B5 C6 -|A5 - - G5 F5 - C5 -|E5 - G5 - C6 - B5 G5|D5 - - - G5 A5 B5 -
C6 - - A5 - - F5 -|B5 - - G5 - - D5 -|G5 - E5 - B4 - E5 G5|A5 - - - C6 - B5 A5|A5 - C6 - - A5 F5 -|G5 - B5 - - D6 B5 -|C6 - - G5 - E5 - G5|A5 B5 - G5 - D5 - -'''.replace('\n', '|').split('|')
NOTE = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11); midi = lambda s: 12 * (int(s[1]) + 1) + NOTE[s[0]]; hz = lambda m: 440 * 2 ** ((m - 69) / 12)

roots = {12 * (o + 1) + p: f'{n}{o}' for o in range(1, 8) for n, p in (('C', 0), ('Ds', 3), ('Fs', 6), ('A', 9))}; files = {}
def piano(m, long, v):
    r = min(roots, key=lambda q: abs(q - m))
    if r not in files: s = aud.Sound(os.path.join(PIANO, roots[r] + '.mp3')); a = np.array(s.data(), dtype=np.float64).mean(1); i = int(np.argmax(abs(a) > .02 * abs(a).max())); files[r] = (a[i:i + int(s.specs[0]) * 4] / abs(a).max(), s.specs[0])
    a, sr = files[r]; n = int((long + .25) * SR); x = np.interp(np.arange(n) * sr / SR * 2 ** ((m - r) / 12), np.arange(len(a)), a, right=0); q = np.arange(n) / SR; return v * x * np.clip((long + .25 - q) / .25, 0, 1)
def put(o, t, x): o[(round(t * SR) + np.arange(len(x))) % N] += x                 # はみ出したひびきは、頭へ回す
def tone(x, lo, hi): F = np.fft.rfft(x); q = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(F * (q / (q + lo)) ** 2 / (1 + (q / hi) ** 4), len(x))

keys, soft, low, drum = (np.zeros(N) for _ in range(4))
for bar in range(16):
    t0, c = bar * BEAT * 4, CHORDS[bar]; tri = TONES[c]
    row = TUNE[bar].split(); k = 0
    while k < 8:                                             # 主旋律。オクターブ下をうすく重ねる
        if row[k] == '-': k += 1; continue
        n = 1
        while k + n < 8 and row[k + n] == '-': n += 1
        m = midi(row[k]); put(keys, t0 + k * E, piano(m, n * E, .62)); put(keys, t0 + k * E, piano(m - 12, n * E, .26)); k += n
    up = [tri[0], tri[1], tri[2], tri[0] + 12, tri[1] + 12, tri[2] + 12]
    for k in range(16): m = up[(0, 2, 3, 4, 5, 4, 3, 2)[k % 8]]; q = np.arange(int(.22 * SR)) / SR; f = hz(m + 12); put(soft, t0 + k * E / 2, (np.sin(TAU * f * q) + .30 * np.sin(TAU * 2 * f * q) + .12 * np.sin(TAU * 3 * f * q)) * np.exp(-q / .07) * np.minimum(1, q / .003) * (.9 if k % 4 == 0 else .62))
    for k in range(8): put(keys, t0 + k * E, piano(ROOT[c] + (24 if k % 2 else 12), E * .8, .26 if k % 2 else .34)); f = hz(ROOT[c] + 12); q = np.arange(int(E * .92 * SR)) / SR; put(low, t0 + k * E, (np.sin(TAU * f * q) + .45 * np.sin(TAU * 2 * f * q) + .22 * np.sin(TAU * 3 * f * q)) * np.minimum(1, q / .005) * np.clip((E * .92 - q) / .03, 0, 1) * np.exp(-q / .30))
    for k in range(4):
        q = np.arange(int(.20 * SR)) / SR; put(drum, t0 + k * BEAT, .8 * np.sin(TAU * (52 * q + 5.5 * (1 - np.exp(-q / .022)))) * np.exp(-q / .075))
        if k % 2: q = np.arange(int(.16 * SR)) / SR; put(drum, t0 + k * BEAT, .30 * tone(rng.standard_normal(len(q)), 900, 6500) * np.exp(-q / .045))
    for k in range(16): q = np.arange(int(.05 * SR)) / SR; put(drum, t0 + k * E / 2, (.20 if k % 4 == 2 else .08) * tone(rng.standard_normal(len(q)), 5200, 11000) * np.exp(-q / (.024 if k % 4 == 2 else .010)))
duck = 1 - .22 * np.exp(-((np.arange(N) / SR) % BEAT) / .09); dry = keys * 1.0 + .10 * soft * duck + .20 * low * duck + .36 * drum
def room(x, seed): r = np.random.default_rng(seed); q = np.arange(N) / SR; h = r.standard_normal(N) * np.exp(-q / .28) * np.minimum(1, q / .01); h /= np.sqrt((h ** 2).sum()); return tone(np.fft.irfft(np.fft.rfft(x) * np.fft.rfft(h), N), 300, 5200)
y = np.stack([tone(dry, 45, 12000) + .20 * room(keys + .2 * soft, s) for s in (1, 2)], 1); y *= .15 / y.std(); y = np.tanh(y * 1.2) / 1.2
x = np.concatenate([y, y[:int(.6 * SR)]]); aud.Sound.buffer(np.ascontiguousarray(x.astype(np.float32)), SR).write(OUT, SR, 2, aud.FORMAT_S16, aud.CONTAINER_MP3, aud.CODEC_MP3, 112000, 4096)
F = abs(np.fft.rfft(y.mean(1))) ** 2; c = np.cumsum(F) / F.sum(); fr = np.fft.rfftfreq(N, 1 / SR); print('SONG', N / SR, 'peak %.2f' % abs(y).max(), [int(fr[np.searchsorted(c, p)]) for p in (.1, .5, .9)], os.path.getsize(OUT), 'seam %.3f' % abs(y[0] - y[-1]).max(), 'parts', [round(float(v.std()), 3) for v in (keys, .10 * soft, .20 * low, .36 * drum)])
