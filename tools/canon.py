"""パッヘルベルのカノンのMIDI(Mutopia #2047、バイオリン3つと低音の原曲)から、見せ場をつないだ短い版を作る: python tools/canon.py canon_per_3_violini_e_basso.mid src/scores/canon.js"""
import sys
sys.path.insert(0, __file__.rsplit('canon.py', 1)[0] or '.')
from score import load, notes, TICK

# (始まりの小節, 終わりの小節, 前に出すバイオリン0〜2): 出だし / 2声の重なり / 流れる旋律 / サビ前 / サビ / サビを2つ目が追いかける / 終わり
PARTS = [(3, 4, 0), (5, 6, 1), (11, 12, 0), (15, 18, 0), (19, 20, 0), (21, 22, 1), (53, 57, 2)]
voices = [n for n in map(notes, load(sys.argv[1])) if n]
assert len(voices) == 4
flat, at = {}, 0
for a, b, lead in PARTS:
    lo, hi = (a - 1) * 4, b * 4
    for v, ns in enumerate(voices):
        hand = 1 if v == 3 else 0 if v == lead else 2
        for t, m, d in ns:
            if lo - 1e-3 <= t < hi - 1e-3:
                key = round((t - lo + at) * TICK), m
                long = 4 if t > 56 * 4 - 1e-3 else d         # 最後の和音は響かせる
                old = flat.get(key, (0, hand))               # 2つの声が同じ音なら1つにまとめ、前に出す声を優先する
                flat[key] = max(old[0], round(long * TICK)), min(old[1], hand)
    at += hi - lo
rows, last = [], 0
for (t, m), (d, h) in sorted(flat.items()):
    rows += [t - last, m, d, h]
    last = t
open(sys.argv[2], 'w', encoding='utf8', newline='\n').write(
    '// パッヘルベル「カノン」の短い版。Mutopia Project #2047 (Michael Fischer v. Mollard さん入力) を tools/canon.py で編集したもの。\n'
    '// このファイルのライセンス: CC BY 4.0 https://creativecommons.org/licenses/by/4.0/\n'
    '// [前の音からの間, 音, 長さ, 手(0主役の声 1左手 2ほかの声)] の繰り返し。1拍=96\n'
    f'export const data = [{",".join(map(str, rows))}];\n')
print(len(rows) // 4, '音', at, '拍')
