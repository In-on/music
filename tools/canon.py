"""パッヘルベルのカノンのMIDI(Mutopia #2047、バイオリン3つと低音の原曲)から、ピアノ独奏の編曲を作る: python tools/canon.py canon_per_3_violini_e_basso.mid src/scores/canon.js

右手は原曲の1つ目のバイオリンの旋律に、追いかける2つ目のバイオリンを重ね、片手で届かない所や音が足りない所は低音の和音から補う。左手は同じ和音を1拍に4つの分散和音で弾く。
"""
import sys
sys.path.insert(0, __file__.rsplit('canon.py', 1)[0] or '.')
from score import load, notes, TICK

# (始まりの小節, 終わりの小節, 重ねる音の数, 重ねる間隔(拍), 左手の低音をオクターブにするか): 出だし / 2声 / 細かい旋律 / 大きな旋律 / その続き / 静まる / サビ / サビの続き
PARTS = [(3, 4, 1, 1, 0), (5, 6, 2, 1, 0), (11, 12, 1, 1, 0), (15, 16, 2, .5, 0), (17, 18, 2, .5, 1), (7, 8, 0, 1, 0), (19, 20, 1, 1, 1), (21, 22, 2, 1, 1)]
ROOT = [38, 45, 47, 42, 43, 38, 43, 45]               # 低音 レ ラ シ ファ♯ ソ レ ソ ラ
MINOR = {47, 42}
lead, chase = [n for n in map(notes, load(sys.argv[1])) if n][:2]
flat, at, chased = {}, 0, 0


def put(t, m, d, hand):
    key = round(t * TICK), m
    old = flat.get(key, (0, hand))
    flat[key] = max(old[0], round(d * TICK)), min(old[1], hand) if hand != 1 else old[1]


def chord(root):
    return {(root + k) % 12 for k in (0, 3 if root in MINOR else 4, 7)}


for a, b, more, every, deep in PARTS:
    lo, hi = (a - 1) * 4, b * 4
    line = [(t - lo, m, d) for t, m, d in lead if lo - 1e-3 <= t < hi - 1e-3]
    second = {round((t - lo) * 8): (m, d) for t, m, d in chase if lo - 1e-3 <= t < hi - 1e-3}
    for t, m, d in line:
        put(at + t, m, d, 0)
        x, long = second.get(round(t * 8), (0, 0))      # 原曲で同時に鳴る、追いかける声
        canon = more and x >= 57 and 3 <= abs(x - m) <= 12 and long >= .5
        if canon:
            put(at + t, x, long, 2)
        k = t / every
        if more and abs(k - round(k)) < 1e-3:           # 旋律の下に、短3度以上はなれた和音の音を足す
            tones = [x for x in range(m - 3, m - 13, -1) if x % 12 in chord(ROOT[int(t + 1e-3)])]
            for y in tones[:more - (1 if canon else 0)]:
                if y >= 57 and (not canon or abs(y - x) > 2 and max(x, m) - y <= 14):
                    put(at + t, y, max(d, min(1, every)), 2)
        if canon:
            chased += 1
    for i in range(hi - lo):
        r = ROOT[i]
        third = r + (15 if r in MINOR else 16)
        low = min([m for t, m, d in line if i - 1e-3 <= t < i + 1 - 1e-3] or [99])
        run = [r, r + 7, r + 12, third if third < low - 2 else r + 7]
        for k, m in enumerate(run):
            put(at + i + k / 4, m, .25, 1)
        if deep and r >= 42:
            put(at + i, r - 12, 1, 1)
    at += hi - lo
for m, hand in ((78, 0), (74, 2), (69, 2), (62, 2), (50, 1), (45, 1), (38, 1)):      # 終わりの和音
    put(at, m, 4, hand)
rows, last = [], 0
for (t, m), (d, h) in sorted(flat.items()):
    rows += [t - last, m, d, h]
    last = t
open(sys.argv[2], 'w', encoding='utf8', newline='\n').write(
    '// パッヘルベル「カノン」のピアノ独奏への編曲。Mutopia Project #2047 (Michael Fischer v. Mollard さん入力) の旋律と低音をもとに tools/canon.py で作ったもの。\n'
    '// このファイルのライセンス: CC BY 4.0 https://creativecommons.org/licenses/by/4.0/\n'
    '// [前の音からの間, 音, 長さ, 手(0旋律 1左手 2右手の和音)] の繰り返し。1拍=96\n'
    f'export const data = [{",".join(map(str, rows))}];\n')
print(len(rows) // 4, '音', at, '拍 追いかける声', chased)
