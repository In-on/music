"""英雄ポロネーズの楽譜(ショパン研究所の Humdrum 形式 053-1-BH.krn)を src/scores の形にする: python tools/polonaise.py 053-1-BH.krn src/scores/polonaise.js"""
import re, sys
from fractions import Fraction as F

U = 96                                   # 1拍=96
STEP = dict(c=0, d=2, e=4, f=5, g=7, a=9, b=11)


def pitch(s):
    m = re.search(r'([a-gA-G])\1*', s)
    n, a = len(m[0]), s[m.end():]
    up = re.match(r'#+|-+|n', a)
    alt = 0 if not up or up[0] == 'n' else len(up[0]) * (1 if up[0][0] == '#' else -1)
    return 12 * (4 + n if m[1].islower() else 5 - n) + STEP[m[1].lower()] + alt


def length(s):
    m = re.search(r'(\d+)(?:%(\d+))?(\.*)', s)
    d = F(4 * int(m[2] or 1), int(m[1])) if int(m[1]) else F(8)
    return d * (2 - F(1, 2 ** len(m[3])))


def read(path):
    """[始まり(拍), 音, 長さ(拍), 手, 前打音か, 飾り], 小節の始まり, 強弱記号"""
    spines, notes, bars, dyn, ties, pedal, down, grace = [], [], {}, [], {}, None, [], []
    now, ends = F(0), []
    for line in open(path, encoding='utf-8'):
        line = line.rstrip('\n')
        if not line or line.startswith('!'): continue
        cells = line.split('\t')
        if line.startswith('**'):
            spines = [dict(hand=1, until=F(0)), dict(hand=0, until=F(0)), dict(hand=None, until=F(0))]; continue
        if line.startswith('*'):
            assert len(cells) == len(spines), line
            if '*ped' in cells: pedal = now
            if '*Xped' in cells:
                for n in down: n[2] = max(n[2], now - n[0])
                pedal, down = None, []
            new, i = [], 0
            while i < len(cells):
                if cells[i] == '*^': new += [spines[i], dict(spines[i])]
                elif cells[i] == '*v':
                    j = i
                    while j < len(cells) and cells[j] == '*v' and spines[j]['hand'] == spines[i]['hand']: j += 1
                    new.append(spines[i]); i = j; continue
                elif cells[i] != '*-': new.append(spines[i])
                i += 1
            spines = new; continue
        if line.startswith('='):
            m = re.match(r'=(\d+)', line)
            now = max([s['until'] for s in spines if s['hand'] is not None] + [now])
            if m: bars[int(m[1])] = now
            continue
        # 今の行の時刻は、鳴り終わった声部の終わり
        real = [i for i, c in enumerate(cells) if spines[i]['hand'] is not None and c != '.' and 'q' not in c]
        if real: now = max(spines[i]['until'] for i in real)
        for i, c in enumerate(cells):
            s = spines[i]
            if c == '.': continue
            if s['hand'] is None: dyn.append((now, c.strip())); continue
            if 'q' in c:
                grace.append((s['hand'], [pitch(x) for x in c.split()])); continue
            toks = c.split(); d = length(toks[0]); s['until'] = now + d
            mine = [g for h, g in grace if h == s['hand']]; grace = [g for g in grace if g[0] != s['hand']]
            for k, g in enumerate(mine):
                for m in g: notes.append([now, m, F(1, 8), s['hand'], len(mine) - k, ''])
            for x in toks:
                if 'r' in x: continue
                m = pitch(x); dur = length(x) if re.search(r'\d', x) else d
                if (']' in x or '_' in x) and (s['hand'], m) in ties:
                    n = ties[s['hand'], m]; n[2] = now + dur - n[0]
                    if ']' in x: del ties[s['hand'], m]
                    if pedal is not None and n not in down: down.append(n)
                    continue
                n = [now, m, dur, s['hand'], 0, ''.join(k for k in 'TtMW:' if k in x)]
                notes.append(n)
                if '[' in x: ties[s['hand'], m] = n
                if pedal is not None: down.append(n)
    assert not ties, ties
    return notes, bars, dyn


if __name__ == '__main__':
    notes, bars, dyn = read(sys.argv[1])
    out = []                                             # [始まり, 音, 長さ, 手(0右 1左 3右手の細かい飾り)]
    for n in notes:                                      # 初版の書き落とし: 165小節の左手は、同じ形の27・43・75小節と同じミのナチュラル
        if n[0] == bars[165] + F(3, 2) and n[1] == 63 and n[3]: n[1] = 64
    said = {}                                            # (手, 始まり) → 前打音の数
    for t, m, d, h, g, o in notes:
        if g: said[h, t] = max(said.get((h, t), 0), g)
    trills = {(n[3], n[0] + n[2]) for n in notes if set(n[5]) & set('Tt')}
    for t, m, d, h, g, o in notes:
        at, n = round(t * U), said.get((h, t), 0)
        tail = n > 1 and (h, t) in trills                 # トリルのしめくくりの音は、次の拍の前に入れる
        fast = 1 if h else 3
        if g:
            out.append([at - 7 * g if tail else at + 5 * (n - g), m, 7 if tail else 5, fast]); continue
        long = max(1, round(d * U))
        if n and not tail: at += 5 * n; long = max(6, long - 5 * n)
        kind = set(o) & set('TtMW')
        if not kind: out.append([at, m, long, h]); continue
        up, step = 1 if 't' in kind else 2, 12 if kind & set('Tt') else 6
        real = long - (14 if said.get((h, t + d), 0) > 1 else 0)
        count = max(3, int(real // step)) if kind & set('Tt') else 3
        count -= 1 - count % 2                           # もとの音で終わる
        for k in range(count): out.append([at + k * step, m + up * (k % 2), step if k < count - 1 else max(step, long - k * step), fast if k else h])
    # 同じ鍵を両手で同時に弾く所は1つにまとめる
    flat = {}
    for t, m, d, h in out:
        if (t, m) not in flat or flat[t, m][0] < d: flat[t, m] = (d, h)
    rows, last = [], 0
    for (t, m), (d, h) in sorted(flat.items()): rows += [t - last, m, d, h]; last = t
    open(sys.argv[2], 'w', encoding='utf8', newline='\n').write(
        '// tools/polonaise.py が 053-1-BH.krn (The Fryderyk Chopin Institute, https://chopinscores.org, CC BY 4.0) から作ったもの。[前の音からの間, 音, 長さ, 手(0右 1左 3右手の細かい飾り)] の繰り返し。1拍=96\n'
        f'export const data = [{",".join(map(str, rows))}];\n')
    print(sys.argv[2], len(rows) // 4, '音', round(last / U), '拍')
