"""月光ソナタ第3楽章のMIDI(Mutopia #276)から、同じ調の部分をつないだ短い版を作る: python tools/moonlight.py moonlight3.mid src/scores/moonlight.js"""
import sys
sys.path.insert(0, __file__.rsplit('moonlight.py', 1)[0] or '.')
from score import load, notes, TICK

# (始まりの小節, 終わりの小節): 第1主題 / 第2主題(再現部) / 締めの和音 / 結尾の嵐とアルペジオ / 低音のオクターブ / 終わり
PARTS = [(1, 14), (117, 128), (144, 151), (158, 167), (189, 190), (196, 201)]
hands = [n for n in map(notes, load(sys.argv[1])) if n]
flat, at = {}, 0
for a, b in PARTS:
    lo, hi = (a - 1) * 4, b * 4
    for h, ns in enumerate(hands):
        late = 10 / 14 if h == 0 and a > 188 else 0     # 元のデータは、カデンツァのあと右手が10/14拍ずれている
        for t, m, d in ns:
            t -= late
            if lo - 1e-3 <= t < hi - 1e-3:
                key = round((t - lo + at) * TICK), m
                flat[key] = max(flat.get(key, (0, h)), (max(1, round(min(d, hi + 1 - t) * TICK)), h))
    at += hi - lo
rows, last = [], 0
for (t, m), (d, h) in sorted(flat.items()):
    rows += [t - last, m, d, h]
    last = t
open(sys.argv[2], 'w', encoding='utf8', newline='\n').write(
    '// ベートーヴェン「月光」第3楽章の短い版。Mutopia Project #276 (Stewart Holmes さん入力) を tools/moonlight.py で編集したもの。\n'
    '// このファイルのライセンス: CC BY-SA 2.5 https://creativecommons.org/licenses/by-sa/2.5/\n'
    '// [前の音からの間, 音, 長さ, 手(0右 1左)] の繰り返し。1拍=96\n'
    f'export const data = [{",".join(map(str, rows))}];\n')
print(len(rows) // 4, '音', at, '拍')
