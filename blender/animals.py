"""ペンギンの仲間(ねこ・うさぎ・パンダ)のデザインを作って撮影する。
使い方: blender -b -P blender/animals.py -- 出力フォルダ [--only cat,rabbit,panda,line] [--samples 48] [--scale 100]
頭身・目・立ち方は penguin.py と同じ。体は部品をひとつにまとめ、つなぎ目をなめらかにしてから、場所ごとに色をぬる
"""
import os, sys, argparse
from mathutils.kdtree import KDTree
A = argparse.ArgumentParser(); A.add_argument('out'); A.add_argument('--only', default='cat,rabbit,panda,line'); A.add_argument('--samples', type=int, default=48); A.add_argument('--scale', type=int, default=100); A.add_argument('--coats', action='store_true'); A.add_argument('--eyes', action='store_true')
opt = A.parse_args(sys.argv[sys.argv.index('--') + 1:])
sys.argv = [sys.argv[0], '--', opt.out, '--game', 'x']      # ペンギンはゲームと同じ、何も着ていない形
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'penguin.py'), encoding='utf8').read().split('# ---- マント')[0])
PENGUIN = [q for q in sc.objects if q.type == 'MESH']


# ---- 部品。それぞれ (点, 面, 0..1 の位置) を返す
def ball(c, r, seg=40, ring=24, tilt=0):
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False); t = np.linspace(.001, np.pi - .001, ring)
    P = np.stack([np.sin(t)[:, None] * np.cos(a)[None], np.sin(t)[:, None] * np.sin(a)[None], np.repeat(np.cos(t)[:, None], seg, 1)], -1) * np.asarray(r)
    if tilt: P = np.stack([P[..., 0] * math.cos(tilt) + P[..., 2] * math.sin(tilt), P[..., 1], -P[..., 0] * math.sin(tilt) + P[..., 2] * math.cos(tilt)], -1)
    V, F = grid(P + np.asarray(c), True, True); return V, F, np.zeros(len(V))
def limb(pts, seg=28, n=50):
    """pts: (x, y, z, 太さ) を通る、両端の丸い管"""
    C = spline(pts, n); c, r = C[:, :3], C[:, 3]; T = np.gradient(c, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
    e = np.cross(T, (.31, .12, .94) if abs(T[0, 2]) < .8 else (0, 1, .05)); e /= np.linalg.norm(e, axis=1)[:, None]; g = np.cross(T, e); a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    caps = lambda k, s: [c[k] + s * T[k] * r[k] * math.sin(q) + r[k] * math.cos(q) * (np.cos(a)[:, None] * e[k] + np.sin(a)[:, None] * g[k]) for q in np.linspace(math.pi / 2 - .02, .15, 7)]
    P = np.array(caps(0, -1) + [c[i] + r[i] * (np.cos(a)[:, None] * e[i] + np.sin(a)[:, None] * g[i]) for i in range(n)] + caps(-1, 1)[::-1])
    V, F = grid(P, True); return V, F, np.repeat(np.r_[np.zeros(7), np.linspace(0, 1, n), np.ones(7)], seg)
def ear(s, base, tip, wide, thick, bend=0, hollow=.6, power=.8, turn=.25):
    """平たい耳。前の面をくぼませる。位置は、内側(ピンク)に近いほど 1"""
    n, m = 34, 40; t = np.linspace(0, 1, n); a = np.linspace(0, 2 * np.pi, m, endpoint=False); b, e = np.asarray(base, float), np.asarray(tip, float); ax = e - b; L = np.linalg.norm(ax); ax /= L
    f = np.array((math.sin(turn), -math.cos(turn), 0)); f -= ax * f.dot(ax); f /= np.linalg.norm(f); w = np.cross(ax, f); P = np.zeros((n, m, 3)); U = np.zeros((n, m))
    for i, q in enumerate(t):
        k = wide(q); x, y = np.cos(a), np.sin(a); d = np.where(y > 0, y * thick * .8 - hollow * thick * 1.7 * np.clip(1 - (x / .82) ** 2, 0, 1) * np.sin(np.pi * min(1, q * .95 + .1)) ** .5, y * thick)
        P[i] = b + ax * L * q + w * (x * k)[:, None] + f * (d * min(1, k / wide(.4) + .15) + bend * q * q)[:, None]
        U[i] = np.where(y > .02, np.clip((.80 - np.abs(x)) / .16, 0, 1), 0) * smooth(1, .86, q)
    P[..., 0] *= s; V, F = grid(P, True, s < 0); return V, F, U.ravel()

def build(name, parts, paint, voxel=.0062, rounds=9):
    """parts: [(名前, (点, 面, 位置))]。paint(点, 部品の名前, 位置) → 色 0..255"""
    Vs, Fs, base = [], [], 0
    for _, (V, F, _u) in parts:
        c = V.mean(0)          # 面の向きを外へそろえる
        tri = np.array([f[:3] for f in F]); nn = np.cross(V[tri[:, 1]] - V[tri[:, 0]], V[tri[:, 2]] - V[tri[:, 0]]); vol = (V[tri[:, 0]] - c) * nn
        F = [f[::-1] for f in F] if vol.sum() < 0 else F
        Vs.append(V); Fs += [tuple(i + base for i in f) for f in F]; base += len(V)
    ob = mesh(name, np.vstack(Vs), Fs, M_fuzz)
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary]); bm.to_mesh(ob.data); bm.free()
    mod(ob, 'REMESH', mode='VOXEL', voxel_size=voxel, use_smooth_shade=True); mod(ob, 'SMOOTH', factor=.5, iterations=rounds); bake_mods(ob)
    me = ob.data; n = len(me.vertices); X = np.empty(n * 3); me.vertices.foreach_get('co', X); X = X.reshape(-1, 3)
    src, who, u = [], [], []           # 部品の面の上に細かく点を置き、どの部品の色にするかを近さで決める
    for i, (_, (V, F, q)) in enumerate(parts):
        f = np.array(F)
        for a in np.linspace(.1, .9, 5):
            for b in np.linspace(.1, .9, 5):
                w = ((1 - a) * (1 - b), a * (1 - b), a * b, (1 - a) * b); src.append(sum(V[f[:, k]] * w[k] for k in range(4))); u.append(sum(q[f[:, k]] * w[k] for k in range(4))); who.append(np.full(len(f), i))
    src, who, u = np.vstack(src), np.concatenate(who), np.concatenate(u); kd = KDTree(len(src))
    for i, v in enumerate(src): kd.insert(v, i)
    kd.balance(); at = np.array([kd.find(v)[1] for v in X]); names = np.array([p[0] for p in parts])[who[at]]
    C = np.clip(paint(X, names, u[at]), 0, 255); E = np.empty(len(me.edges) * 2, int); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2)
    deg = np.bincount(E.ravel(), minlength=n)[:, None]
    for _ in range(3):         # 色の境目を少しだけぼかす
        S = np.stack([np.bincount(E[:, 0], C[E[:, 1], k], n) + np.bincount(E[:, 1], C[E[:, 0], k], n) for k in range(3)], 1); C = C * .4 + S / deg * .6
    at_ = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); at_.data.foreach_set('color', np.c_[lin(C), np.ones(n)].astype(np.float32).ravel())
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.update(); return ob

import bmesh
def soft(name):
    """短い毛の生えた、ペンギンと同じつやの布"""
    m = material(name, rough=.74, sheen=.35, sheen_c=(255, 240, 235), sss=.05); N, L = m.node_tree.nodes, m.node_tree.links; b = N['Principled BSDF']
    a = N.new('ShaderNodeAttribute'); a.attribute_name = 'col'; g = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (120, 120, 34)
    t = N.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 1; t.inputs['Detail'].default_value = 3; bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .16; bp.inputs['Distance'].default_value = .008
    L.new(a.outputs[0], b.inputs['Base Color']); L.new(g.outputs['Object'], mp.inputs[0]); L.new(mp.outputs[0], t.inputs[0]); L.new(t.outputs[0], bp.inputs['Height']); L.new(bp.outputs[0], b.inputs['Normal']); return m
M_fuzz = soft('fuzz'); M_line = material('line', (92, 58, 56), rough=.6); M_nose = {}

def torso(wide=1.06, tall=.97, fat=1.0):
    """頭とおなか。ペンギンの体を、頭だけ少し横に広げる"""
    P = B[:, :-1].copy(); z = P[..., 2]; h = smooth(.74, .98, z)
    P[..., 0] *= (1 + (wide - 1) * h) * (1 + (fat - 1) * (1 - h)); P[..., 2] = np.where(z > 1.085, 1.085 + (z - 1.085) * tall, z)
    V, F = grid(P, True); return V, F, np.zeros(len(V))
def hit(ob, x, z, out=0):
    ok, p, n, _ = ob.ray_cast((x, -3, z), (0, 1, 0)); return np.array(p) + np.array(n) * out, np.array(n)
def face(ob, tag, eye=(.196, 1.105), size=(.055, .024, .066), nose=(.034, .020, .024), nz=1.035, pink=(236, 140, 142), mouth=.052, shine=1, line=None, eyes=True):
    got = []
    for s in (-1, 1) if eyes else ():
        c, n = hit(ob, s * eye[0], eye[1], -.006); got.append(ellipsoid(f'{tag}_eye', c, size, M_eye, n))
        c, n = hit(ob, s * eye[0] - .012, eye[1] + size[2] * .44, 0); n0 = hit(ob, s * eye[0], eye[1])[1]; got.append(ellipsoid(f'{tag}_shine', c + n0 * .0165, np.array((.0150, .005, .0165)) * shine, M_shine, n0, 20, 12))
    c, n = hit(ob, 0, nz, 0); got.append(ellipsoid(f'{tag}_nose', c, nose, material(tag + '_nose', pink, rough=.35, coat=.25), n, 30, 18))
    z0 = nz - nose[2] * .7; w = mouth                # 口: 鼻の下の短い線と、左右の丸い線
    for s in (-1, 1):
        q = [(0, z0), (0, z0 - w * .42)] + [(s * w * .5 * (1 - math.cos(a)), z0 - w * .42 - w * .52 * math.sin(a)) for a in np.linspace(.3, 2.75, 9)]
        L_ = spline([hit(ob, x, z, .0015)[0] for x, z in q], 40); T = np.gradient(L_, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; e = np.cross(T, (0, 1, .1)); e /= np.linalg.norm(e, axis=1)[:, None]; g = np.cross(T, e); a = np.linspace(0, 2 * np.pi, 8, endpoint=False)
        V, F = grid(L_[:, None] + .0052 * (np.cos(a)[None, :, None] * e[:, None] + np.sin(a)[None, :, None] * g[:, None]), True); got.append(mesh(f'{tag}_mouth', V, F, line or M_line))
    return got

# ---- いろいろな目。顔の丸みに貼った、少しふくらんだ1枚の面に描く
def gloss():
    m = material('eye_paint', rough=.22, coat=.25); N, L = m.node_tree.nodes, m.node_tree.links; a = N.new('ShaderNodeAttribute'); a.attribute_name = 'col'; b = N['Principled BSDF']; b.inputs['Specular IOR Level'].default_value = .25; L.new(a.outputs[0], b.inputs['Base Color']); return m
M_gloss = gloss()
def eye(ob, at, w, h, tilt=0, point=0, lid=None, rim=.10, rimc=(38, 26, 32), iris=None, iris2=None, pupil=(.5, .5), pupilc=(20, 14, 20), lights=((-.30, .38, .20),), lash=0, white=None):
    '''at: 中心(x, z)、w h: 半分の幅と高さ、tilt: 外の端を上げる角度、point: 目じり・目がしらのとがり、lid: まぶたの高さ(-1..1)
    iris iris2: 瞳の上と下の色(なければ全部黒)、pupil: 黒目の幅と高さ(瞳に対して)、lights: 光(x, y, 大きさ)、white: 白目を見せるときの瞳の大きさ'''
    got = []; R_, S_ = 60, 128; ph = np.linspace(0, 2 * np.pi, S_, endpoint=False); rr = np.linspace(0, 1, R_)[:, None]
    for s in (-1, 1):
        c, n_ = np.cos(ph), np.sin(ph); bx = c; by = n_ * (1 - point * np.abs(c) ** 2.2)
        if lid is not None: by = np.minimum(by, lid + .10 * (1 - bx ** 2))
        X_, Y_ = bx * rr, by * rr; q = math.radians(tilt); u, v = X_ * w, Y_ * h; x = s * (at[0] + u * math.cos(q) - v * math.sin(q)); z = at[1] + u * math.sin(q) + v * math.cos(q); P = np.zeros((R_, S_, 3))
        for i in range(R_):
            for j in range(S_): p, n = hit(ob, x[i, j], z[i, j]); P[i, j] = p + n * (-.004 + .024 * math.sqrt(max(0, 1 - rr[i, 0] ** 2.4)))
        edge = 1 - rr * np.ones_like(X_); C = np.zeros((R_ * S_, 3)) + np.asarray(rimc, float); X1, Y1 = X_.ravel(), Y_.ravel(); E1 = edge.ravel()
        if iris is not None:
            if white: C = mix(C, (250, 247, 244), smooth(rim * .7, rim, E1)); d = np.hypot(X1 * w, (Y1 - .02) * h) / (white * min(w, h)); inside = smooth(1.03, .97, d) * smooth(rim * .7, rim, E1); C = mix(C, rimc, inside); inside *= smooth(.93, .85, d); px, py = X1 * w / (white * min(w, h)), Y1 * h / (white * min(w, h))
            else: inside = smooth(rim * .7, rim * 1.1, E1); px, py = X1, Y1
            t = smooth(.75, -.75, Y1)[:, None]; col = np.asarray(iris, float) * (1 - t) + np.asarray(iris2 or iris, float) * t; C = C * (1 - inside[:, None]) + col * inside[:, None]
            C = mix(C, pupilc, smooth(1.10, .95, np.hypot(px / pupil[0], py / pupil[1])) * (inside > .01))
        for lx, ly, lr in lights:         # 光は左右とも同じ側
            C = mix(C, (255, 255, 255), smooth(1.12, .92, np.hypot((X1 * w * s - lx * w), (Y1 - ly) * h * .9) / (lr * w)))
        V, F = grid(P, True, s < 0); e = mesh('eye_paint', V, F, M_gloss); e.data.color_attributes.new('col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.c_[lin(np.clip(C, 0, 255)), np.ones(len(V))].astype(np.float32).ravel()); got.append(e)
        for i in range(lash):             # まつ毛
            g = math.radians(28 + 24 * i); a0 = (math.cos(g) * w * .97, math.sin(g) * h * .97); a1 = (a0[0] + (.034 - .005 * i) * math.cos(g * .8), a0[1] + (.030 - .003 * i) * math.sin(g * .8) + .006); got.append(stroke(ob, [(s * (at[0] + a0[0] * (1 - k) + a1[0] * k), at[1] + a0[1] * (1 - k) + a1[1] * k) for k in (0, .5, 1)], .0062))
    return got
def stroke(ob, pts, r, mat=None):
    c = np.array([hit(ob, x, z, .002)[0] for x, z in spline(pts, 30)]); V, F, _ = limb(np.c_[c, np.full(30, r)], 10, 40); return mesh('stroke', V, F, mat or M_line)
def closed(ob, at, w, h, r=.0105):
    '''閉じた目。h が + なら、にっこり(山の形)、- なら、うっとり(谷の形)'''
    return [stroke(ob, [(s * at[0] + w * k, at[1] + h * (1 - k * k) - h / 2) for k in np.linspace(-1, 1, 9)], r) for s in (-1, 1)]
G3 = ((-.32, .40, .24), (.30, -.42, .13)); PAIR = {
    'cat': [('今の目', None),
        ('つり目・緑の瞳', lambda o: eye(o, (.202, 1.110), .084, .076, 13, .40, iris=(120, 176, 84), iris2=(206, 226, 120), pupil=(.34, .80), lights=((-.26, .36, .20),))),
        ('大きな丸い瞳・金色', lambda o: eye(o, (.200, 1.108), .076, .080, 0, 0, iris=(214, 138, 40), iris2=(255, 214, 104), pupil=(.60, .64), lights=G3)),
        ('アーモンド形の黒目', lambda o: eye(o, (.198, 1.106), .072, .062, 14, .34, iris=(34, 24, 30), iris2=(112, 72, 56), pupil=(.01, .01), lights=G3)),
        ('眠そうな半目', lambda o: eye(o, (.200, 1.108), .074, .074, -9, 0, lid=.30, rim=.13, iris=(120, 176, 84), iris2=(206, 226, 120), pupil=(.46, .66), lights=((-.30, .02, .17),))),
        ('にっこり', lambda o: closed(o, (.200, 1.108), .060, .058))],
    'rabbit': [('今の目', None),
        ('大きなうるうる茶色', lambda o: eye(o, (.202, 1.108), .070, .088, 0, 0, iris=(62, 36, 32), iris2=(176, 108, 74), pupil=(.52, .55), lights=((-.28, .42, .28), (.32, -.40, .15), (-.34, -.12, .09)))),
        ('ルビー色の瞳', lambda o: eye(o, (.202, 1.108), .066, .080, 0, 0, iris=(204, 58, 88), iris2=(255, 150, 160), pupil=(.42, .48), pupilc=(98, 16, 42), rimc=(96, 30, 46), lights=G3)),
        ('たれ目・まつ毛', lambda o: eye(o, (.202, 1.104), .064, .072, -14, .10, iris=(40, 26, 32), iris2=(124, 80, 70), pupil=(.01, .01), lights=G3, lash=3)),
        ('小さなつぶらな目', lambda o: eye(o, (.215, 1.092), .036, .042, 0, 0, iris=(40, 28, 32), iris2=(74, 50, 48), pupil=(.01, .01), lights=((-.28, .36, .28),))),
        ('うっとり', lambda o: closed(o, (.202, 1.100), .058, -.044))]}

def paws(foot=(.118, .165, .078), toes=3, arm=.098, spread=0):
    out = []
    for s in (-1, 1):
        q = .235 + spread; out += [('foot', ball((s * q, -.27, .078), foot))]
        out += [('foot', ball((s * q + k * .062, -.405 + abs(k) * .018, .066), (.046, .052, .054))) for k in np.linspace(-1, 1, toes)]
        out += [('arm', limb([(s * .33, .0, .80, arm * .95), (s * .445, -.03, .66, arm), (s * .515, -.075, .50, arm * .98), (s * .535, -.13, .375, arm * 1.06)]))]
    return out

def mix(C, c, k): k = np.clip(k, 0, 1)[:, None]; return C * (1 - k) + np.asarray(c, float) * k
def blush(C, X, x=.292, z=.995, k=.55): return mix(C, (255, 178, 172), k * np.exp(-(((np.abs(X[:, 0]) - x) / .062) ** 2 + ((X[:, 2] - z) / .042) ** 2)) * (X[:, 1] < 0))
def wave(X, f, s=0): return np.sin(X[:, 0] * f + s) * np.sin(X[:, 1] * f * 1.1 + s * 2) * np.sin(X[:, 2] * f * .9 + s * 3)


# ---- ねこ。模様は COATS から選ぶ
# base 地の色, dark しまの色, white 白い所(m 口もと t おなか p 手足の先 e しっぽの先), eye 目の色, blobs ぶち [(x, y, z, 大きさ, 色)], point 顔・耳・手足・しっぽの先だけ濃い色
CREAM, INK, RUST = (255, 249, 241), (60, 56, 66), (238, 158, 84)
COATS = {
    'chatora': dict(base=(246, 178, 104), dark=(216, 132, 62), white='mtpe'),
    'kiji': dict(base=(178, 146, 112), dark=(92, 70, 56), white='m', eye=(150, 190, 92)),
    'saba': dict(base=(186, 192, 204), dark=(104, 110, 128), white='mtpe'),
    'hachi': dict(base=INK, white='mtpe', eye=(240, 196, 70)),
    'mike': dict(base=CREAM, white='', blobs=[(.30, -.18, 1.36, .27, INK), (-.31, -.15, 1.34, .29, RUST), (.40, .20, .50, .25, RUST), (-.30, .36, .62, .27, INK), (.12, .42, .86, .20, INK), (-.44, .02, .24, .17, RUST), (.12, .75, .60, .16, INK), (.05, .60, .12, .17, RUST), (.53, -.07, .56, .13, INK)]),
    'kuro': dict(base=(58, 55, 66), white='', eye=(246, 202, 72)),
    'siam': dict(base=(250, 236, 214), white='', point=(108, 80, 72), eye=(96, 160, 224)),
    'gray': dict(base=(156, 166, 186), white='', eye=(120, 196, 140)),
}
def cat(coat='chatora', eyes=True):
    K = COATS[coat]; w = lambda q: .158 * (1 - q) ** .82 + .020 * (1 - q ** 6)
    tail = limb([(0, .36, .20, .075), (.02, .58, .15, .072), (.10, .74, .27, .070), (.15, .77, .50, .068), (.10, .73, .72, .066), (.02, .78, .86, .060)])
    P = [('body', torso(1.09, .95))] + [('ear', ear(s, (.262, .01, 1.335), (.392, -.01, 1.665), w, .060, turn=.18)) for s in (-1, 1)] + paws() + [('tail', tail)]
    P += [('body', ball((s * .052, -.425, 1.000), (.078, .060, .056))) for s in (-1, 1)] + [('body', ball((0, -.405, .955), (.058, .05, .036)))]
    def paint(X, n, u):
        x, y, z = X.T; W = CREAM; C = np.tile(np.asarray(K['base'], float), (len(X), 1)); a = np.degrees(np.arctan2(np.abs(x), -y)); b, t, arm = n == 'body', n == 'tail', n == 'arm'; white = K['white']
        jag = .006 * wave(X, 46)
        for bx, by, bz, r, c in K.get('blobs', ()): C = mix(C, c, smooth(1.05, .95, np.sqrt((x - bx) ** 2 + (y - by) ** 2 + (z - bz) ** 2) / r + .10 * wave(X, 9, r * 40)))
        if coat == 'mike': C = mix(C, INK, (n == 'ear') * (x > 0)); C = mix(C, RUST, (n == 'ear') * (x < 0))
        if 'dark' in K:
            D = K['dark']; lines = np.zeros(len(X))
            for c, wd, lo in ((0, .021, 1.300), (.090, .019, 1.330)): lines = np.maximum(lines, smooth(wd, wd - .010, np.abs(np.abs(x) - c - .10 * np.maximum(z - 1.33, 0)) + jag * .4) * smooth(lo, lo + .035, z) * smooth(.24, .16, y))   # ひたい
            for c in (.985, 1.065): lines = np.maximum(lines, smooth(.018, .008, np.abs(z - c - (a - 60) * .0012) + jag * .4) * smooth(56, 63, a) * smooth(108, 96, a))   # ほほ
            for c in (.27, .42, .57, .70): lines = np.maximum(lines, smooth(.030, .017, np.abs(z - c + .025 * np.cos(np.radians(a * 2))) + jag) * smooth(70, 92, a))     # 背中
            C = mix(C, D, lines * b); C = mix(C, D, t * smooth(.1, .45, np.sin(u * 34)) * (u < .84)); C = mix(C, D, arm * smooth(.024, .012, np.minimum(np.abs(z - .60), np.abs(z - .70)) + jag) * (np.abs(x) > .44))
            if 'e' not in white: C = mix(C, D, t * smooth(.86, .90, u))
            if 't' not in white: C = mix(C, np.asarray(K['base']) * .45 + np.asarray(W) * .55, b * smooth(46, 34, a) * smooth(.90, .80, z))
        if 'point' in K:
            c = K['point']; C = mix(C, c, b * (y < 0) * .92 * smooth(1.25, .45, np.hypot(x / .27, (z - 1.05) / .22))); C = mix(C, c, (n == 'ear') * .95 * smooth(1.33, 1.42, z)); C = mix(C, c, t * smooth(.05, .5, u)); C = mix(C, c, (n == 'foot') * .95); C = mix(C, c, arm * smooth(.62, .42, z))
        if 'm' in white:
            C = mix(C, W, b * (y < 0) * smooth(1.03, .95, np.hypot(x / .205, (z - .985) / .125) + jag))
            C = mix(C, W, b * (y < 0) * smooth(.060, .040, np.abs(x) + np.maximum(z - 1.10, 0) * .28 + jag) * (z > 1.0) * smooth(1.27, 1.20, z)) if 't' in white else C
        if 't' in white: C = mix(C, W, b * smooth(44, 38, a + jag * 200) * (z < .93))
        if 'p' in white: C = mix(C, W, (n == 'foot') * smooth(-.24, -.28, y)); C = mix(C, W, arm * smooth(.445, .42, z + jag))
        if 'e' in white: C = mix(C, W, t * smooth(.86, .90, u))
        dim = np.mean(K['base']) < 100; C = mix(C, (206, 140, 146) if dim or 'point' in K else (255, 190, 184), (n == 'ear') * u); return blush(C, X, k=.22 if dim else .5)
    ob = build('cat', P, paint); got = [ob] + face(ob, 'cat', nz=1.030, pink=(214, 122, 128) if np.mean(K['base']) < 100 or 'point' in K else (236, 140, 142), line=material('line_light', (186, 160, 168), rough=.6) if coat == 'kuro' else None, eyes=eyes)
    if 'eye' in K and eyes:            # 目に色を付ける。黒目のまわりに輪を見せる
        m = material('iris', K['eye'], rough=.25, coat=.3)
        for s in (-1, 1): c, n = hit(ob, s * .196, 1.105, -.012); got.append(ellipsoid('cat_iris', c, (.070, .024, .080), m, n))
    return got

# ---- うさぎ: ミルク色。耳の先と背中がうすいベージュ
def rabbit(eyes=True):
    w = lambda q: (.070 + .040 * math.sin(math.pi * min(1, q * .86 + .06))) * (1 - max(0, (q - .72) / .28) ** 2.2) ** .5 + .004
    P = [('body', torso(1.05, .96))] + [('ear', ear(s, (.135, .05, 1.42), (.245 if s > 0 else .285, .13, 2.03), w, .046, bend=-.05 if s > 0 else .05, turn=.12)) for s in (-1, 1)] + paws((.112, .195, .076)) + [('tail', ball((0, .485, .27), (.135, .125, .13)))]
    P += [('body', ball((s * .046, -.425, 1.002), (.070, .056, .054))) for s in (-1, 1)] + [('body', ball((0, -.405, .955), (.05, .045, .032)))]
    def paint(X, n, u):
        x, y, z = X.T; W, T_ = (250, 241, 231), (226, 192, 160); C = np.tile(np.asarray(W, float), (len(X), 1)); a = np.degrees(np.arctan2(np.abs(x), -y)); b = n == 'body'; j = .03 * wave(X, 19)
        C = mix(C, T_, (n == 'ear') * smooth(1.68, 1.98, z + j) * .95); C = mix(C, (255, 183, 182), (n == 'ear') * u * .92)
        C = mix(C, (240, 222, 214), b * .5 * np.exp(-((z - .82) / .07) ** 2)); return blush(C, X, k=.68)
    ob = build('rabbit', P, paint); return [ob] + face(ob, 'rabbit', nose=(.029, .018, .021), nz=1.034, pink=(244, 150, 156), mouth=.046, eyes=eyes)

# ---- パンダ: 目のまわり・耳・手足・肩が黒
def panda():
    P = [('body', torso(1.11, .94, 1.03))] + [('ear', ball((s * .335, .02, 1.435), (.128, .070, .125))) for s in (-1, 1)] + paws((.128, .165, .086), arm=.108, spread=.01) + [('tail', ball((0, .465, .24), (.095, .085, .085)))]
    P += [('body', ball((0, -.420, .995), (.118, .066, .070)))]
    def paint(X, n, u):
        x, y, z = X.T; W, K = (250, 244, 238), (56, 52, 62); C = np.tile(np.asarray(W, float), (len(X), 1)); b = n == 'body'; j = .005 * wave(X, 40)
        q = np.radians(32); dx, dz = np.abs(x) - .213, z - 1.090; e, f = dx * math.cos(q) + dz * math.sin(q), dz * math.cos(q) - dx * math.sin(q); C = mix(C, K, b * (y < 0) * smooth(1.05, .95, np.hypot(e / .088, f / .122) + j))
        C = mix(C, (240, 226, 222), b * .5 * np.exp(-((z - .86) / .05) ** 2)); a = np.degrees(np.arctan2(np.abs(x), -y)); top = .805 - .035 * np.cos(np.radians(a)); low = .640 + .075 * np.cos(np.radians(a))
        C = mix(C, K, b * smooth(-.008, .008, np.minimum(top - z, z - low) + j)); C = mix(C, K, np.isin(n, ('ear', 'arm', 'foot'))); C = mix(C, (236, 226, 222), (n == 'tail') * .4); return blush(C, X, x=.335, z=.965)
    ob = build('panda', P, paint); return [ob] + face(ob, 'panda', eye=(.196, 1.108), size=(.050, .024, .060), nose=(.044, .024, .028), nz=1.030, pink=(58, 50, 58), shine=1.15)


# ---- 撮影。ペンギンと同じ光
M_bg = material('floor', (184, 212, 190), rough=.95, two=True)
c_ = np.array([(-14, 0), (3.2, 0)] + [(3.2 + 3 * math.sin(a), 3 - 3 * math.cos(a)) for a in np.linspace(.1, np.pi / 2, 14)] + [(6.2, 14)]); V, F = grid(np.array([[(k, y, z) for k in np.linspace(-20, 20, 3)] for y, z in c_])); mesh('bg', V, F, M_bg)
w_ = bpy.data.worlds.new('w'); sc.world = w_; w_.use_nodes = True; w_.node_tree.nodes['Background'].inputs[0].default_value = (.95, .96, 1, 1); w_.node_tree.nodes['Background'].inputs[1].default_value = .62
def area(loc, size, e, c, at=(0, 0, .7)):
    l = bpy.data.lights.new('l', 'AREA'); l.size = size; l.energy = e; l.color = c; ob = bpy.data.objects.new('l', l); ob.location = loc; ob.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(ob)
area((-3.4, -5.2, 5.0), 3.0, 215, (1, .95, .88)); area((4.6, -3.6, 2.6), 3.6, 60, (.86, .92, 1)); area((3.0, 3.0, 4.2), 2.4, 130, (.75, .85, 1)); area((-3.4, 2.8, 3.8), 2.4, 90, (1, .86, .70))
sc.render.engine = 'CYCLES'; pr = bpy.context.preferences.addons['cycles'].preferences
for k in ('OPTIX', 'CUDA'):
    try: pr.compute_device_type = k; pr.get_devices(); [setattr(d, 'use', True) for d in pr.devices]; sc.cycles.device = 'GPU'; break
    except Exception as e: print('INFO', k, e)
sc.cycles.samples = opt.samples; sc.cycles.use_denoising = True; sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.file_format = 'PNG'; sc.render.resolution_percentage = opt.scale
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 85
def shoot(name, stands, w, h, at, dist, el=7):
    """stands: [(部品, x, 向き(度))]"""
    extra = []
    for obs, x, az in stands:
        e = bpy.data.objects.new('e', None); sc.collection.objects.link(e); e.location = (x, 0, 0); e.rotation_euler = (0, 0, math.radians(az)); extra.append(e)
        for q in obs: k = q.copy(); k.hide_render = False; k.parent = e; sc.collection.objects.link(k); extra.append(k)
    el = math.radians(el); d = Vector((0, -math.cos(el), math.sin(el))); cam.location = Vector(at) + d * dist; cam.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.filepath = f'{opt.out}/{name}.png'; bpy.ops.render.render(write_still=True); print('INFO', name)
    for k in extra: bpy.data.objects.remove(k)
if opt.eyes:                  # 目の候補を並べる
    for q in PENGUIN: q.hide_render = True
    for tag, make, z in (('cat', cat, 1.17), ('rabbit', rabbit, 1.30)):
        plain = make(eyes=False); now = make(); sets = [now if f is None else plain + f(plain[0]) for _, f in PAIR[tag]]
        for q in [q for v in sets for q in v]: q.hide_render = True
        for i in (0, 3): shoot(f'eye_{tag}{i // 3}', [(v, x, az) for v, x, az in zip(sets[i:i + 3], (-1.22, 0, 1.22), (12, 5, -8))], 1800, 760 if tag == 'cat' else 960, (0, 0, z), 8.6)
    sys.exit()
if opt.coats:                 # ねこの模様を並べる。4匹ずつ、前と後ろ
    for q in PENGUIN: q.hide_render = True
    keys = list(COATS); made = {k: cat(k) for k in keys}
    for q in [q for v in made.values() for q in v]: q.hide_render = True
    for i in (0, 4):
        for tag, turns in (('front', (16, 8, -8, -16)), ('back', (150, 150, 150, 150))): shoot(f'coat{i // 4}_{tag}', [(made[k], x, az) for k, x, az in zip(keys[i:i + 4], (-1.95, -.65, .65, 1.95), turns)], 1800, 700, (0, 0, .84), 12.6)
    sys.exit()
want = opt.only.split(','); made = {k: f() for k, f in (('cat', cat), ('rabbit', rabbit), ('panda', panda)) if k in want or 'line' in want}
for q in PENGUIN + [q for v in made.values() for q in v]: q.hide_render = True
for k in made:
    if k in want: shoot(k, [(made[k], -1.45, 22), (made[k], 0, 78), (made[k], 1.45, 158)], 1500, 780, (0, 0, 1.0 if k == 'rabbit' else .84), 11.4 if k == 'rabbit' else 10.2)
if 'line' in want: shoot('line', [(PENGUIN, -2.02, 14), (made['cat'], -.68, 8), (made['rabbit'], .68, -6), (made['panda'], 2.02, -14)], 1800, 800, (0, 0, .95), 13.2)
