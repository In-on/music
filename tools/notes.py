"""書き写した楽譜(tools/salut.txt、tools/campanella.txt の書き方)を src/scores の形にする: python tools/notes.py tools/salut.txt src/scores/salut.js"""
import re, sys
STEP = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
SHIFT = {'#': 1, 'n': 0, 'b': -1, 'x': 2}
U = 48  # 8分音符
key, bar, notes, last, N8 = '', 0, [], {}, 4  # N8: 1小節の8分音符の数
def pitch(s):
    m = re.fullmatch(r'([A-G])([#nbx]?)(\d)', s)
    if not m: sys.exit(f'{bar}小節: 読めない音 {s}')
    a, sh, o = m.groups()
    return 12 * (int(o) + 1) + STEP[a] + (SHIFT[sh] if sh else a in key)
for line in open(sys.argv[1], encoding='utf-8'):
    line = line.strip()
    if not line or line[0] == '#': continue
    if line.startswith('key'): key = line.split()[1]; continue
    if line.startswith('bar'): N8 = int(line.split()[1]); continue
    num, line = line.split(' ', 1)
    bar += 1
    assert int(num) == bar, line
    *hands, marks = line.split('|')
    assert len(hands) == 2, bar
    marks, here, t0 = marks.split(), [], (bar - 1) * N8 * U
    for hand, part in enumerate(hands):
        for v, voice in enumerate(part.split(';')):
            t, toks = 0, voice.split()
            short = toks[0] == '/'
            for tok in [x for w in toks[short:] for x in [w.partition('*')[0]] * int(w.partition('*')[2] or 1)]:
                body, _, d = tok.partition(':')
                d = float(d or (.5 if short else 1)); grace = 0
                if body[0] == '^':
                    g, body = body[1:].split('/')
                    gs = g.split(',')
                    for i, g in enumerate(gs): here.append([t0 + t * U + 5 * i, pitch(g), U if hand else 10 if len(gs) == 1 else 6, hand, 1, t])
                    grace = 9 if len(gs) == 1 else 5 * len(gs)
                for s in [] if body == 'r' else body.split('+'):
                    if s[0] == '-':
                        m = pitch(s[1:]); n = last.get((hand, m))
                        if not n or abs(n[0] + n[6] - t0 - t * U) > 1: sys.exit(f'{bar}小節: タイの相手がない {s}')
                        n[2] = t0 + t * U + d * U - n[0]; n[6] = n[2]
                    else:
                        n = [t0 + t * U + grace, pitch(s), d * U - grace, hand, hand or v, t, d * U]
                        n[6] = d * U - grace
                        here.append(n); last[hand, n[1]] = n
                t += d
            assert t == N8, f'{bar}小節 {"右左"[hand]}手 声部{v + 1}: 長さ {t}'
    for r in (float(m[1:]) for m in marks if m[0] == '@'):
        for i, n in enumerate(sorted((n for n in here if n[5] == r), key=lambda n: n[1])):
            n[0] += 2 * i; n[2] -= 2 * i
    if 'P' in marks:
        for n in here:
            if n[4] and n[5] < 3: n[2] = max(n[2], t0 + 3 * U - n[0])
    if 'Q' in marks:
        for n in here:
            if n[3]: n[2] = max(n[2], t0 + (3 if n[5] < 3 else 6) * U - n[0])
    notes += here
# 同じ音が重なるときは1つにまとめ、次に同じ音を弾く前に離す
byp = {}
for n in sorted(notes, key=lambda n: (n[0], n[3], -n[1])):
    p = byp.setdefault(n[1], [])
    if p and n[0] - p[-1][0] < 12: p[-1][2] = max(p[-1][2], n[0] + n[2] - p[-1][0]); continue
    if p: p[-1][2] = min(p[-1][2], n[0] - p[-1][0])
    p.append(n)
notes = sorted((n for p in byp.values() for n in p), key=lambda n: (n[0], n[3], -n[1]))
out, t = [], 0
for n in notes:
    a = round(n[0]); out += [a - t, n[1], max(6, round(n[2])), n[3]]; t = a
open(sys.argv[2], 'w', encoding='utf-8', newline='\n').write(
    f'// tools/notes.py が {sys.argv[1]} から作ったもの。[前の音からの間, 音, 長さ, 手(0右 1左)] の繰り返し。1拍=96\n'
    f'export const data = {str(out).replace(" ", "")};\n')
print(bar, '小節', len(notes), '音')
# 和音の照合: 8分ごとに鳴り始める音のうち、半音でぶつかる組を出す
N = 'C C# D D# E F F# G G# A A# B'.split()
for i in range(bar * N8):
    on = sorted({n[1] for n in notes if n[0] < (i + .9) * U and n[0] + n[2] > (i + .2) * U})
    bad = [(a, b) for a in on for b in on if a < b and (b - a) % 12 in (1, 11)]
    if bad: print(f'{i // N8 + 1}小節 {i % N8 / 2 + 1}拍', ' '.join(N[m % 12] + str(m // 12 - 1) for m in on))
