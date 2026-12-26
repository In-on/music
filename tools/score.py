"""MIDIの楽譜を、妄想モードの曲データ(src/scores/*.js)に直す。
使い方: python tools/score.py 入力.mid 出力.js [--bar 1小節の拍 --pickup 弱起の拍]   (--bar を付けると左手を小節の終わりまで響かせる)
"""
import argparse, json, struct

TICK = 96   # 1拍を96に分けて整数で持つ


def load(path):
    b = open(path, 'rb').read()
    assert b[:4] == b'MThd'
    _, n, div = struct.unpack('>HHH', b[8:14])
    i, tracks = 14, []
    for _ in range(n):
        size = struct.unpack('>I', b[i + 4:i + 8])[0]
        j, end, t, status, ev = i + 8, i + 8 + size, 0, 0, []

        def number():
            nonlocal j
            v = 0
            while True:
                c = b[j]; j += 1; v = v << 7 | c & 127
                if c < 128: return v
        while j < end:
            t += number()
            if b[j] >= 128: status = b[j]; j += 1
            if status == 255:
                kind = b[j]; j += 1; size2 = number(); ev.append((t / div, 'meta', kind, b[j:j + size2])); j += size2
            elif status in (240, 247): j += number()
            else:
                k = status >> 4; a = b[j]; j += 1; c = 0
                if k not in (12, 13): c = b[j]; j += 1
                ev.append((t / div, k, a, c))
        tracks.append(ev); i = end
    return tracks


def notes(ev):
    """(始まり, 音, 長さ)。ペダルを踏んでいる間に離した音は、ペダルを上げるまで伸ばす"""
    on, out, held, pedal = {}, [], [], False
    for t, k, a, c in ev:
        if k == 9 and c: on.setdefault(a, []).append(t)
        elif k in (8, 9) and on.get(a):
            s = on[a].pop(0)
            if pedal: held.append((s, a))
            else: out.append((s, a, t - s))
        elif k == 11 and a == 64:
            pedal = c >= 64
            if not pedal: out += [(s, m, t - s) for s, m in held]; held = []
    last = max(e[0] for e in ev)
    return out + [(s, m, last - s) for s, m in held]


def main():
    p = argparse.ArgumentParser(); p.add_argument('src'); p.add_argument('out'); p.add_argument('--bar', type=float); p.add_argument('--pickup', type=float, default=0)
    o = p.parse_args()
    tracks = load(o.src)
    tempo = [[round(t, 3), round(60e6 / int.from_bytes(d, 'big'), 1)] for t, k, kind, d in (e for tr in tracks for e in tr if e[1] == 'meta') if kind == 81]
    hands = [n for n in map(notes, tracks) if n]
    assert len(hands) == 2, '右手と左手の2段の楽譜だけに対応'
    flat = {}
    for h, ns in enumerate(hands):
        for t, m, d in ns:
            if h and o.bar: d = max(d, (int((t - o.pickup) / o.bar + 1e-6) + 1) * o.bar + o.pickup - t)
            key = (round(t * TICK), m)
            if key not in flat or flat[key][0] < d * TICK: flat[key] = (max(1, round(d * TICK)), h)
    rows, last = [], 0
    for (t, m), (d, h) in sorted(flat.items()):
        rows += [t - last, m, d, h]; last = t
    open(o.out, 'w', encoding='utf8', newline='\n').write(
        '// tools/score.py が楽譜(MIDI)から作ったもの。[前の音からの間, 音, 長さ, 手(0右 1左)] の繰り返し。1拍=96\n'
        f'export const tempo = {json.dumps(tempo)};\nexport const data = [{",".join(map(str, rows))}];\n')
    print(o.out, len(rows) // 4, '音', round(last / TICK), '拍', tempo)


if __name__ == '__main__': main()
