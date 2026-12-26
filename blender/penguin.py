"""ピアニストのペンギンを作る。
使い方: blender -b -P blender/penguin.py -- 出力フォルダ [--views ref,front,...] [--size 900] [--samples 96] [--game 出力.glb]
向き: 顔が -Y、本人の左が +X。寸法は元の絵の 1000px = 1
"""
import bpy, math, os, sys, argparse
import numpy as np
from mathutils import Vector

p = argparse.ArgumentParser(); p.add_argument('out'); p.add_argument('--views', default='ref'); p.add_argument('--size', type=int, default=900)
p.add_argument('--samples', type=int, default=96); p.add_argument('--game')
o = p.parse_args(sys.argv[sys.argv.index('--') + 1:])
G = bool(o.game)      # ゲーム用: 椅子に座って弾けるよう面と画像を減らす。動きは src/avatar.js が付ける
rng = np.random.default_rng(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene


# ---- 道具
def lin(c):
    c = np.asarray(c, float) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)

def spline(pts, n, even=True):
    """点をなめらかにつなぐ(Catmull-Rom)。even なら長さで等分"""
    P = np.asarray(pts, float); P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out = []
    for i in range(1, len(P) - 2):
        t = np.linspace(0, 1, 60, endpoint=False)[:, None]; a, b, c, d = P[i - 1:i + 3]
        out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    Q = np.vstack(out + [P[-2][None]])
    if not even: s = np.linspace(0, 1, len(Q))
    else: s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]; s /= s[-1]
    x = np.linspace(0, 1, n)
    return np.stack([np.interp(x, s, Q[:, k]) for k in range(Q.shape[1])], 1)

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def noise2(h, w, fx, fy, seed, oct=4, wrap=True):
    """継ぎ目のない雑音 0..1"""
    r = np.random.default_rng(seed); out = np.zeros((h, w)); amp = 1; tot = 0
    for k in range(oct):
        gx, gy = int(fx * 2 ** k), int(fy * 2 ** k); g = r.random((gy, gx))
        y = np.arange(h) * gy / h; x = np.arange(w) * gx / w
        y0, x0 = y.astype(int), x.astype(int); ty, tx = y - y0, x - x0; ty = ty * ty * (3 - 2 * ty); tx = tx * tx * (3 - 2 * tx)
        a = g[y0 % gy][:, x0 % gx]; b = g[y0 % gy][:, (x0 + 1) % gx]; c = g[(y0 + 1) % gy][:, x0 % gx]; d = g[(y0 + 1) % gy][:, (x0 + 1) % gx]
        out += amp * ((a * (1 - tx) + b * tx) * (1 - ty)[:, None] + (c * (1 - tx) + d * tx) * ty[:, None]); tot += amp; amp *= .5
    return out / tot

def image(name, rgb, srgb=True):
    """rgb: (h,w,3) 0..1。下が0行目"""
    h, w = rgb.shape[:2]; im = bpy.data.images.new(name, w, h, alpha=False)
    im.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'
    im.pixels.foreach_set(np.dstack([np.clip(rgb, 0, 1), np.ones((h, w))]).astype(np.float32).ravel()); im.pack(); return im

def normal_from(hm, k):
    dx = (np.roll(hm, -1, 1) - np.roll(hm, 1, 1)) * k; dy = (np.roll(hm, -1, 0) - np.roll(hm, 1, 0)) * k
    n = np.dstack([-dx, -dy, np.ones_like(hm)]); n /= np.linalg.norm(n, axis=2, keepdims=True); return n * .5 + .5

def material(name, color=(255, 255, 255), rough=.6, metal=0, tex=None, nrm=None, nscale=1, nrep=1, sheen=0, sheen_c=(255, 255, 255), coat=0, rgh=None, sss=0, two=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; b = N['Principled BSDF']
    b.inputs['Base Color'].default_value = (*lin(color), 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Sheen Weight'].default_value = sheen; b.inputs['Sheen Tint'].default_value = (*lin(sheen_c), 1); b.inputs['Sheen Roughness'].default_value = .45
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .04
    if sss: b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Radius'].default_value = (.06, .035, .03); b.inputs['Subsurface Scale'].default_value = .5
    if tex: t = N.new('ShaderNodeTexImage'); t.image = tex; L.new(t.outputs[0], b.inputs['Base Color'])
    if nrm:
        t = N.new('ShaderNodeTexImage'); t.image = nrm; nm = N.new('ShaderNodeNormalMap'); nm.inputs[0].default_value = nscale
        if nrep != 1:
            uv = N.new('ShaderNodeUVMap'); mp = N.new('ShaderNodeMapping'); r = nrep if isinstance(nrep, tuple) else (nrep, nrep); mp.inputs['Scale'].default_value = (*r, 1); L.new(uv.outputs[0], mp.inputs[0]); L.new(mp.outputs[0], t.inputs[0])
        L.new(t.outputs[0], nm.inputs[1]); L.new(nm.outputs[0], b.inputs['Normal'])
    m.use_backface_culling = not two
    return m

def mesh(name, V, F, mat, uv=None, sm=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V], [], [tuple(int(i) for i in f) for f in F])
    if uv is not None:
        l = me.uv_layers.new(name='UVMap'); idx = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', idx)
        u = uv[idx] if len(uv) == len(V) else uv
        l.data.foreach_set('uv', np.asarray(u, np.float32).ravel())
    me.materials.append(mat)
    if sm: me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); me.update(); return ob

def grid(P, close=False, flip=False):
    """(a,b,3) の点を面にする"""
    a, b = P.shape[:2]; F = []
    for i in range(a - 1):
        for j in range(b if close else b - 1):
            k = (j + 1) % b; f = (i * b + j, i * b + k, (i + 1) * b + k, (i + 1) * b + j); F.append(f[::-1] if flip else f)
    return P.reshape(-1, 3), F

def mod(ob, kind, **kw):
    m = ob.modifiers.new(kind, kind)
    for k, v in kw.items(): setattr(m, k, v)
    return m

def bake_mods(ob):
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); ob.modifiers.clear(); ob.data = me; return ob


# ---- 体(頭からおなかまで1枚の面)
DARK, WHITE, BLUSH = (62, 63, 90), (250, 244, 246), (255, 196, 186)
# 頭はほぼ真ん丸(中心 z=1.085, 半径 .455)、首のくびれは毛皮の下に隠れる
PROF = [(0, .062), (.17, .066), (.30, .095), (.395, .165), (.452, .27), (.472, .41), (.452, .55), (.412, .67), (.385, .76)] + [(.455 * math.sin(a), 1.085 - .452 * math.cos(a)) for a in np.radians((62, 72, 82, 92, 102, 112, 122, 132, 142, 152, 162, 171))] + [(0, 1.537)]
NV, NU = (72, 72) if G else (128, 120)
prof = spline(PROF, NV)
def belly(z): return -.035 * np.exp(-((z - .38) / .22) ** 2)
def surface(th, r, z):
    """th: 正面を0とした角度(本人の左が+)"""
    return np.stack([r * np.sin(th), -r * np.cos(th) * .96 + belly(z), z], -1)
th = np.linspace(-np.pi, np.pi, NU + 1)
B = surface(th[None], prof[:, 0][:, None], np.repeat(prof[:, 1][:, None], NU + 1, 1))
def body_r(z): return np.interp(z, prof[:, 1], prof[:, 0])

def body_texture(n=1024 if G else 2048):
    v = np.linspace(0, 1, n); z = np.interp(v, np.linspace(0, 1, NV), prof[:, 1])[:, None]; a = np.degrees(np.linspace(-np.pi, np.pi, n))[None]
    A = np.abs(a); wob = (noise2(n, n, 40, 40, 3) - .5)
    # 目のまわりの白(左右の丸)と、くちばしの下から胸までの白
    zc = 1.105; up = np.sqrt(np.clip(((A - 31.5) / 23.8) ** 2 + (np.maximum(z - zc, 0) / .202) ** 2, 0, None)); lobe = (1 - up) * 23.8
    inner = np.interp(z, [.98, 1.0, 1.03, 1.06, 1.10, 1.15], [-60, -20, 3.5, 6.5, 7.7, 7.7]); low = np.minimum(A - inner, np.interp(z, [.05, .10, .2, .45, .62, .8, .95, 1.105], [30, 33, 38, 43, 41, 44, 51, 55.3]) - A)
    d = np.where(z > zc, lobe, low) + wob * .5
    w = smooth(-.28, .28, d)[..., None]
    fine = noise2(n, n, 260, 90, 5, 3); big = noise2(n, n, 7, 5, 8, 3)
    dark = np.asarray(DARK) * (.90 + .13 * big + .10 * (fine - .5))[..., None] * np.interp(z, [.1, 1.0, 1.52], [.80, .96, 1.06])[..., None]
    white = np.asarray(WHITE) * (.985 + .03 * (fine - .5))[..., None]
    shade = np.exp(-((z - .06) / .14) ** 2)[..., None] * .5 + np.exp(-((z - .84) / .07) ** 2)[..., None] * .35     # 下とあごの影は薄紫
    white = white * (1 - shade) + np.asarray((222, 206, 224)) * shade
    ck = np.exp(-(((A - 41) / 9.5) ** 2 + ((z - 1.005) / .062) ** 2))[..., None] * .62
    white = white * (1 - ck) + np.asarray(BLUSH) * ck
    return (dark * (1 - w) + white * w) / 255

def fuzz(n=512 if G else 1024, sx=150, sy=26, seed=2):   # 短い羽毛
    return noise2(n, n, sx, sy, seed, 3) * .65 + noise2(n, n, sx // 2, sy // 2, seed + 1, 2) * .35
FUZZ = image('fuzz_n', normal_from(fuzz(), 2.2), False)
M_body = material('penguin_body', tex=image('penguin_body', body_texture()), rough=.72, nrm=FUZZ, nscale=.34, nrep=(3, 2), sheen=.35, sheen_c=(205, 210, 255), sss=.04)
V, F = grid(B); uv = np.stack(np.meshgrid(np.linspace(0, 1, NU + 1), np.linspace(0, 1, NV)), -1).reshape(-1, 2)
body = mesh('body', V, F, M_body, uv)

def on_body(ang, z, out=0):
    a = math.radians(ang); r = body_r(z); P = surface(np.array(a), r, np.array(z)); e = 1e-3
    du = surface(np.array(a + e), r, np.array(z)) - P; dv = surface(np.array(a), body_r(z + e), np.array(z + e)) - P
    n = np.cross(du, dv); n /= np.linalg.norm(n); return P + n * out, n


# ---- 目
M_eye = material('eye', (14, 11, 18), rough=.30, coat=.12); M_eye.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = .2
M_shine = material('eye_shine', (255, 255, 255), rough=.3); b_ = M_shine.node_tree.nodes['Principled BSDF']; b_.inputs['Emission Color'].default_value = (1, 1, 1, 1); b_.inputs['Emission Strength'].default_value = .9
def ellipsoid(name, c, rad, mat, normal=None, seg=40, ring=24):
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False); t = np.linspace(0, np.pi, ring)
    P = np.stack([np.sin(t)[:, None] * np.cos(a)[None], -np.sin(t)[:, None] * np.sin(a)[None], np.repeat(np.cos(t)[:, None], seg, 1)], -1) * np.asarray(rad)
    if normal is not None:      # -Y を normal に向ける
        n = np.asarray(normal); x = np.cross(n, (0, 0, 1)) * -1; x /= np.linalg.norm(x); zz = np.cross(x, -n); zz /= np.linalg.norm(zz); P = P[..., :1] * x + P[..., 1:2] * -n + P[..., 2:] * zz
    V, F = grid(P + np.asarray(c), True); return mesh(name, V, F, mat, np.zeros((len(V), 2)))
for s in (-1, 1):
    c, n = on_body(s * 25.5, 1.118, -.006); ellipsoid(f'eye_{s}', c, (.058, .024, .067), M_eye, n)
    c, n = on_body(s * 25.5 + (-1.4), 1.147, .0155); ellipsoid(f'shine_{s}', c, (.0145, .005, .016), M_shine, n, 20, 12)


# ---- くちばし
M_beak = material('beak', (250, 172, 44), rough=.34, coat=.35, sss=.1, nrm=FUZZ, nscale=.04)
def beak():
    base, _ = on_body(0, 1.052); cx, cy, cz = base; H, R = 48, 26
    objs = []
    for part in ('upper', 'lower'):
        P = np.zeros((R, H, 3)); ph = np.linspace(0, 2 * np.pi, H, endpoint=False)
        for i, t in enumerate(np.linspace(0, 1, R)):
            k = math.cos(t * math.pi / 2) ** .92; dep = math.sin(t * math.pi / 2)
            c, s = np.cos(ph), np.sin(ph)
            q = (np.abs(c) ** 1.28 + np.abs(s) ** 1.28) ** (-1 / 1.28)       # 角の丸いひし形
            x = q * c; z = q * s
            if part == 'upper': zz = np.where(z > 0, z * .070, z * .012); L, w = .132, .098
            else: zz = np.where(z < 0, z * .050, z * .010); L, w = .096, .074
            sm = .016 * (np.abs(x) * k) ** 2                                  # 口の線は両端が少し上がる
            P[i, :, 0] = cx + x * w * k; P[i, :, 1] = cy + .045 - dep * (L + .045); P[i, :, 2] = cz + (-.018 if part == 'upper' else -.026) + zz * k + sm - .020 * dep ** 2
        V, F = grid(P, True, True); ob = mesh('beak_' + part, V, F, M_beak, np.zeros((len(V), 2))); objs.append(ob)
beak()


# ---- 足
M_foot = material('foot', (250, 168, 46), rough=.42, coat=.15, sss=.1, nrm=FUZZ, nscale=.08)
def foot(s):
    parts = []
    ry = math.radians(s * 14); c, n = math.cos(ry), math.sin(ry)
    def put(x, y, z, r):
        X, Y = x * c - y * n, x * n + y * c
        parts.append(ellipsoid('t', (s * .235 + X, -.30 + Y, z), r, M_foot, None, 24, 16))
    put(0, .06, .062, (.105, .13, .058))
    for k in (-1, 0, 1):
        for t in np.linspace(0, 1, 5): put(k * (.045 + .052 * t), -.01 - (.125 - abs(k) * .028) * t, .052 - .006 * t, (.040 + .006 * t, .048, .046 + .004 * math.sin(t * 3)))
    bpy.ops.object.select_all(action='DESELECT')
    for q in parts: q.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join(); ob = parts[0]; ob.name = f'foot_{s}'
    mod(ob, 'REMESH', mode='VOXEL', voxel_size=.0065, use_smooth_shade=True); mod(ob, 'SMOOTH', factor=.5, iterations=7); mod(ob, 'DECIMATE', ratio=.12 if G else .35)
    bake_mods(ob); ob.data.polygons.foreach_set('use_smooth', np.ones(len(ob.data.polygons), bool)); return ob
for s in (-1, 1): foot(s)


# ---- 羽(腕)としっぽ
FT = 256 if G else 1024
def wing_tex():
    g = noise2(FT, FT, 120, 12, 21, 3); big = noise2(FT, FT, 5, 5, 22, 3); y = np.linspace(0, 1, FT)[:, None]
    c = np.asarray(DARK)[None, None] * (.86 + .16 * big + .12 * (g - .5))[..., None] * (.82 + .2 * y)[..., None]; return c / 255
M_wing = material('wing', tex=image('wing', wing_tex()), rough=.68, nrm=FUZZ, nscale=.4, nrep=(1, 2), sheen=.35, sheen_c=(205, 210, 255))
def wing(s):
    """肩から下へ、少し後ろにそった平たい羽。先は丸くとがる"""
    mid = spline([(.36, .02, .80), (.455, .0, .66), (.52, -.01, .50), (.555, -.015, .34), (.545, -.03, .20)], 34)
    wd = spline([(0, .06), (.12, .115), (.35, .155), (.6, .150), (.82, .098), (.95, .042), (1, .004)], 34, False)[:, 1]; tk = np.interp(np.linspace(0, 1, 34), [0, .3, .8, 1], [.050, .046, .028, .004])
    a = np.linspace(0, 2 * np.pi, 28, endpoint=False); P = np.zeros((34, 28, 3))
    tan = np.gradient(mid, axis=0); tan /= np.linalg.norm(tan, axis=1)[:, None]
    for i in range(34):
        f = np.array((-.10, -1, 0.)); f -= tan[i] * f.dot(tan[i]); f /= np.linalg.norm(f); n = np.cross(tan[i], f)
        P[i] = mid[i] + np.cos(a)[:, None] * f * wd[i] + np.sin(a)[:, None] * n * tk[i]
    P[..., 0] *= s; V, F = grid(P, True, s > 0); uv = np.stack(np.meshgrid(np.linspace(0, 1, 28), np.linspace(1, 0, 34)), -1).reshape(-1, 2); return mesh(f'wing_{s}', V, F, M_wing, uv)
for s in (-1, 1): wing(s)


# ---- マント
RING = lambda a, r, z: np.stack([r * np.sin(a), -r * np.cos(a), z], -1)
NS = 121 if G else 181
u = np.linspace(-1, 1, NS)                      # -1,1 が胸の留め具、0 が背中
# 腰までの短いケープ。前は大きく開き、弾くときに両手が外へ出る
half = spline([(0, .68, .20), (.33, .62, .20), (.57, .38, .24), (.65, .08, .34), (.61, -.17, .47), (.48, -.355, .60), (.28, -.49, .70), (.085, -.545, .745)], (NS + 1) // 2)
EDGE = np.vstack([half[::-1] * (-1, 1, 1), half[1:]])
ang = np.pi - np.abs(u) * (np.pi - math.radians(9)); ang = ang * np.where(u == 0, 1, np.sign(u))
TOPR = .485 + .03 * np.sin(np.abs(ang))
TOP = RING(ang, TOPR, np.full(NS, .748) + .015 * (1 - np.cos(ang)) / 2)
def folds(v): return (.024 * np.sin(u * 27 + 1.2 + np.sin(u * 7)) + .018 * np.sin(u * 47 + .4) + .014 * np.sin(u * 13)) * smooth(0, .25, 1 - np.abs(u)) * v ** .8
def cape_surface(nv=30 if G else 46):
    P = np.zeros((nv, NS, 3))
    for i, v in enumerate(np.linspace(0, 1, nv)):
        q = TOP * (1 - v) + EDGE * v; r = np.hypot(q[:, 0], q[:, 1])[:, None]; d = np.c_[q[:, :2] / r, np.zeros(NS)]
        back = smooth(.05, .55, 1 - np.abs(u))
        q = q + d * ((.050 * math.sin(math.pi * v) ** .8 - .05 * back * math.sin(math.pi * v)) + folds(v) * (1 - v ** 8 * .35))[:, None]
        q[:, 2] += back * -.03 * math.sin(math.pi * v)
        r = np.hypot(q[:, 0], q[:, 1]); need = body_r(q[:, 2]) + .035 + .055 * smooth(.35, .8, np.abs(q[:, 0]) / np.maximum(r, .01)); k = np.maximum(1, need / r); q[:, :2] *= k[:, None]
        P[i] = q
    return P
def flake(x, y, r):
    """六角の雪の結晶。0..1 のぬり"""
    q = np.hypot(x, y) / r; a = np.abs((np.arctan2(x, y) + np.pi / 6) % (np.pi / 3) - np.pi / 6); X, Y = q * np.cos(a), q * np.sin(a)
    def seg(x0, y0, x1, y1, w):
        dx, dy = x1 - x0, y1 - y0; t = np.clip(((X - x0) * dx + (Y - y0) * dy) / (dx * dx + dy * dy), 0, 1); return np.hypot(X - x0 - t * dx, Y - y0 - t * dy) - w
    d = seg(0, 0, .95, 0, .042)
    for at, ln in ((.30, .20), (.52, .30), (.74, .20)): d = np.minimum(d, seg(at, 0, at + ln * .5, ln * .866, .036))
    aa = .0020 / r + .008; return smooth(aa, -aa, d)
def snowy(name, P, w, h, flakes, stars, seed, top=(20, 36, 128), low=(34, 84, 214)):
    """布の上の実際の長さで結晶を描く(布がどう広がっても形がゆがまない)。flakes: [横0..1, 縦0..1, 大きさ, 回転]"""
    r_ = np.random.default_rng(seed); a, b = P.shape[:2]; yi = np.linspace(a - 1, 0, h); xi = np.linspace(0, b - 1, w); y0 = np.minimum(yi.astype(int), a - 2); x0 = np.minimum(xi.astype(int), b - 2); ty = (yi - y0)[:, None, None]; tx = (xi - x0)[None, :, None]
    Q = (P[y0][:, x0] * (1 - tx) + P[y0][:, x0 + 1] * tx) * (1 - ty) + (P[y0 + 1][:, x0] * (1 - tx) + P[y0 + 1][:, x0 + 1] * tx) * ty
    v = np.linspace(1, 0, h)[:, None]; cl = noise2(h, w, 9, 3, seed + 1, 4); fi = noise2(h, w, 500, 140, seed + 2, 2)
    m = np.clip(v * .75 + (cl - .5) * .75 + .1, 0, 1)[..., None]; c = (np.asarray(top) * (1 - m) + np.asarray(low) * m) * (.93 + .14 * (fi - .5))[..., None]
    ink = np.zeros((h, w)); glow = np.zeros((h, w))
    def spot(u_, v_, R):
        i, j = int((1 - v_) * (h - 1)), int(np.clip(u_, 0, 1) * (w - 1)); p = Q[i, j]; j2, i2 = min(j + 4, w - 1), max(i - 4, 0); ex = Q[i, j2] - Q[i, max(j - 4, 0)]; ex /= np.linalg.norm(ex); ey = Q[min(i + 4, h - 1), j] - Q[i2, j]; ey -= ex * ey.dot(ex); ey /= np.linalg.norm(ey)
        sx = np.linalg.norm(Q[i, j2] - p) / max(1, j2 - j) + 1e-6; dx = int(min(w, R * 1.6 / sx)) + 2; J0, J1 = max(0, j - dx), min(w, j + dx); d = Q[:, J0:J1] - p; near = np.linalg.norm(d, axis=2); return slice(J0, J1), d @ ex, d @ ey, near
    for u_, v_, R, rot in flakes:
        sl, x, y, near = spot(u_, v_, R); cr, sr = math.cos(rot), math.sin(rot); k = np.where(near < R * 1.35, flake(x * cr - y * sr, x * sr + y * cr, R), 0); ink[:, sl] = np.maximum(ink[:, sl], k); glow[:, sl] = np.maximum(glow[:, sl], np.exp(-(near / (R * .95)) ** 2) * .42)
    for _ in range(stars):
        R = r_.choice([.004, .006, .009, .022], p=[.45, .33, .17, .05]); sl, x, y, near = spot(r_.random(), r_.random(), R * 2)
        k = np.exp(-(near / R) ** 2) if R < .02 else np.maximum(np.exp(-(np.abs(x) / .0022) - np.abs(y) / (R * .6)), np.exp(-(np.abs(y) / .0022) - np.abs(x) / (R * .6)))
        ink[:, sl] = np.maximum(ink[:, sl], k * r_.uniform(.45, 1))
    g = glow[..., None]; c = c * (1 - g) + np.asarray((70, 140, 255)) * g; k = ink[..., None]; return image(name, (c * (1 - k) + np.asarray((240, 248, 255)) * k) / 255)
def cloth(name, tex, rep): return material(name, tex=tex, rough=.58, nrm=WEAVE, nscale=.30, nrep=rep, sheen=.30, sheen_c=(120, 160, 255), two=True)
WN = 512 if G else 1024
WEAVE = image('weave_n', normal_from(noise2(WN, WN, WN // 4, WN // 4, 41, 2) + .5 * noise2(WN, WN, 10, 10, 42, 3), 1.1), False)
def sheet(name, P, thick, mat):
    V, F = grid(P, False, True); a, b = P.shape[:2]; uv = np.stack(np.meshgrid(np.linspace(0, 1, b), np.linspace(1, 0, a)), -1).reshape(-1, 2)
    ob = mesh(name, V, F, mat, uv); mod(ob, 'SMOOTH', factor=.4, iterations=2); mod(ob, 'SOLIDIFY', thickness=thick, offset=-1); return bake_mods(ob)
CAPE = cape_surface()
half_f = [(.045, .60, .062, .3), (.10, .84, .070, .1), (.135, .42, .058, .5), (.175, .70, .098, .2), (.225, .47, .060, .0), (.25, .82, .072, .4), (.305, .62, .082, .15), (.345, .38, .055, .3), (.365, .80, .100, .05), (.42, .55, .058, .5), (.445, .82, .062, .25), (.085, .27, .045, .2), (.20, .24, .045, .4), (.30, .24, .045, .1), (.41, .28, .042, .3)]
fl = [f_ for x, y, r, q in [(x, y, r * .74, q) for x, y, r, q in half_f if .06 < x and abs(x - .5) > .09] for f_ in ((x, y, r, q), (1 - x + .008, y + .015, r * .96, -q))] + [(.5, .60, .130, 0)]
sheet('cape', CAPE, .006, cloth('cape', snowy('cape', CAPE, 3072 if G else 4096, 768 if G else 1024, fl, 420, 51), (14, 3)))
# えりの下の、折り返した短いケープ
sec = [(.86, .915), (.985, .885), (1.09, .835), (1.115, .785), (1.07, .748), (.98, .742), (.92, .752)]
sp = spline(sec, 22)
def capelet():
    P = np.zeros((22, NS, 3)); fr = smooth(0, .30, 1 - np.abs(u))
    for i, (k, z) in enumerate(sp):
        r = TOPR * (1 + (k - 1) * (.45 + .55 * fr)) + .012 + .006 * np.sin(u * 19) * fr
        zz = .752 + (z - .752) * (.30 + .70 * fr) + .02 * fr * (1 - np.cos(ang)) / 2
        P[i] = RING(ang, r + .035 * (1 - fr), zz)
    return P
CL = capelet(); r_ = np.random.default_rng(5)
sheet('capelet', CL, .006, cloth('capelet', snowy('capelet', CL, 2048 if G else 3072, 256 if G else 512, [(x, .42 + .16 * (k % 2), .040 + .012 * (k % 3), k) for k, x in enumerate(np.linspace(.05, .95, 19))], 130, 61), (12, 1)))
# 背中に下ろしたフード
def hood(ns=49 if G else 81, nt=26 if G else 40):
    S = np.linspace(-1, 1, ns); P = np.zeros((nt, ns, 3))
    for i, t in enumerate(np.linspace(0, 1, nt)):
        w = np.clip(1 - S ** 2, 0, 1) ** .62; ph = np.pi - S * math.radians(84)
        r = .50 + (.060 + .17 * w) * math.sin(math.pi * min(1, t * .94 + .06)) ** .72 + .015 * np.sin(t * 15 + np.abs(S) * 7) * w * math.sin(math.pi * t) + .02 * np.exp(-(S / .05) ** 2) * math.sin(math.pi * t)
        z = .965 - .05 * S ** 2 - (.13 + .24 * w - .03 * np.abs(S)) * t - .05 * np.exp(-(S / .20) ** 2) * t ** 2
        P[i] = RING(ph, r, z)
    return P
HD = hood(); sheet('hood', HD, .006, cloth('hood', snowy('hood', HD, 1024 if G else 2048, 512 if G else 1024, [(.5, .52, .085, 0), (.30, .40, .055, .3), (.70, .42, .055, -.2), (.38, .72, .05, .1), (.63, .74, .05, .5), (.18, .55, .045, .2), (.82, .57, .045, .4)], 150, 71), (6, 3)))


# ---- 毛皮のふち
SHELLS, FUR_LEN, TILE = 9 if G else 12, .032 if G else .030, .15
def strands(n=512, cells=46):
    """毛の高さの図。1本ごとに中心が高く、まわりへ下がる。もこもこの房ごとに高さが違う"""
    r = np.random.default_rng(12); c = n / cells; H = np.zeros((n, n)); y, x = np.mgrid[0:n, 0:n]; gx, gy = (x / c).astype(int), (y / c).astype(int)
    px, py, hh = r.random((cells, cells)), r.random((cells, cells)), r.uniform(.55, 1, (cells, cells))
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            u, v = (gx + a) % cells, (gy + b) % cells; d = np.hypot(gx + a + px[v, u] - x / c, gy + b + py[v, u] - y / c); H = np.maximum(H, hh[v, u] * (1 - (d / .82) ** 1.3))
    return np.clip(H * (.72 + .5 * noise2(n, n, 7, 7, 13, 2)), 0, 1)
hs = strands(); HAIR = bpy.data.images.new('hair', 512, 512, alpha=True); HAIR.pixels.foreach_set(np.dstack([np.ones((512, 512, 3)) * (.90 + .10 * hs[..., None]), hs]).astype(np.float32).ravel()); HAIR.pack()
def fur_mat(k):
    t = k / (SHELLS - 1); c = np.asarray((240, 236, 250)) * (1 - t) ** 1.5 + np.asarray((255, 252, 254)) * (1 - (1 - t) ** 1.5)
    m = material(f'fur_{k}', c, rough=.95, sheen=.25, sss=0 if k else .1); q_ = m.node_tree.nodes['Principled BSDF']; q_.inputs['Emission Color'].default_value = (*lin((232, 234, 255)), 1); q_.inputs['Emission Strength'].default_value = .16
    if k:
        N, L = m.node_tree.nodes, m.node_tree.links; b = N['Principled BSDF']; tx = N.new('ShaderNodeTexImage'); tx.image = HAIR; g = N.new('ShaderNodeMath'); g.operation = 'GREATER_THAN'; g.inputs[1].default_value = .02 + .74 * t
        L.new(tx.outputs[1], g.inputs[0]); L.new(g.outputs[0], b.inputs['Alpha'])
    return m
M_fur = [fur_mat(k) for k in range(SHELLS)]
def fluff(name, C, R, flat, up, step):
    """C に沿って、大小の綿玉をすき間なく並べて1つにまとめ、その上に細い毛の層を重ねる"""
    t = np.gradient(C, axis=0); T = t / np.linalg.norm(t, axis=1)[:, None]; up = up - T * (up * T).sum(1)[:, None]; up /= np.linalg.norm(up, axis=1)[:, None]; side = np.cross(T, up)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]; at = lambda A, x: np.array([np.interp(x, s, A[:, k]) for k in range(3)])
    balls = []; x = 0
    while x < s[-1]:
        r = np.interp(x, s, R); c, u_, w = at(C, x), at(up, x), at(side, x); balls.append((c, r * .74)); n = 7
        for q in range(n):
            a = 2 * np.pi * (q + rng.uniform(-.28, .28)) / n + x * 9; b = r * rng.uniform(.42, .64); d = r - b * .78
            balls.append((c + (math.cos(a) * u_ + math.sin(a) * w * flat) * d + at(T, x) * rng.normal(0, .25) * r, b))
        x += r * step
    return furry(name, balls)
def furry(name, balls):
    Vs, Fs = [], []; base = 0; a = np.linspace(0, 2 * np.pi, 14, endpoint=False); p_ = np.linspace(.001, np.pi - .001, 9); unit = np.stack([np.sin(p_)[:, None] * np.cos(a), np.sin(p_)[:, None] * np.sin(a), np.repeat(np.cos(p_)[:, None], 14, 1)], -1)
    for c, r in balls: V, F = grid(unit * r + c, True, True); Vs.append(V); Fs += [tuple(i + base for i in f) for f in F]; base += len(V)
    ob = mesh(name, np.vstack(Vs), Fs, M_fur[0]); mod(ob, 'REMESH', mode='VOXEL', voxel_size=.0075); mod(ob, 'SMOOTH', factor=.5, iterations=3); mod(ob, 'DECIMATE', ratio=.055 if G else .13); mod(ob, 'TRIANGULATE'); bake_mods(ob)
    me = ob.data; n = len(me.vertices); V = np.empty(n * 3); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); Nn = np.empty(n * 3); me.vertices.foreach_get('normal', Nn); Nn = Nn.reshape(-1, 3)
    F = np.empty(len(me.polygons) * 3, int); me.loops.foreach_get('vertex_index', F); F = F.reshape(-1, 3)
    # 面の向きに合わせて模様を貼る(どこでも毛の細かさが同じになる)
    fn = np.abs(Nn[F].mean(1)); ax = fn.argmax(1); uv = np.zeros((len(F), 3, 2)); P = V[F] / TILE
    for k, (i, j) in enumerate(((1, 2), (0, 2), (0, 1))): uv[ax == k] = P[ax == k][:, :, (i, j)]
    swirl = np.stack([np.sin(V[:, 1] * 61 + V[:, 2] * 47), np.sin(V[:, 2] * 53 + V[:, 0] * 59), np.sin(V[:, 0] * 67 + V[:, 1] * 43)], 1)
    AV, AF = [], []
    for k in range(SHELLS):
        t = k / (SHELLS - 1); off = Nn * FUR_LEN * t + swirl * .010 * t ** 1.6 + np.array((0, 0, -.010)) * t ** 2; AV.append(V + off); AF.append(F + n * k)
    out = mesh(name + '_fur', np.vstack(AV), np.vstack(AF), M_fur[0], np.tile(uv.reshape(-1, 2), (SHELLS, 1)))
    for m in M_fur[1:]: out.data.materials.append(m)
    out.data.polygons.foreach_set('material_index', np.repeat(np.arange(SHELLS), len(F))); bpy.data.objects.remove(ob); return out
# 首まわりの大きなえり
h = spline([(0, .47, 1.00, .115), (.32, .42, .99, .118), (.505, .16, .955, .122), (.525, -.10, .925, .118), (.40, -.36, .880, .098), (.22, -.50, .825, .070), (.075, -.535, .772, .040)], 61)
col = np.vstack([h[::-1] * (-1, 1, 1, 1), h[1:]]); Cc = col[:, :3]; out = np.c_[Cc[:, :2] / np.hypot(Cc[:, 0], Cc[:, 1])[:, None], np.zeros(len(Cc))]
fluff('collar', Cc, col[:, 3] * .66, .80, out * .75 + np.array((0, 0, .65)), .50)
# マントのふち
Ce = CAPE[-1]; Re = np.interp(np.abs(u), [0, .5, .8, 1], [.054, .054, .046, .030]); Ce = Ce.copy(); Ce[:, 2] = Ce[:, 2] if G else np.maximum(Ce[:, 2], Re * .95)
oe = np.c_[Ce[:, :2] / np.hypot(Ce[:, 0], Ce[:, 1])[:, None], np.zeros(NS)]
fluff('trim', Ce, Re * .84, .78, oe * .3 + np.array((0, 0, 1.)), .52)


# ---- 留め具
M_gold = material('gold', (240, 172, 62), rough=.24, metal=1, nrm=WEAVE, nscale=.05)
M_gold2 = material('gold_dark', (196, 122, 34), rough=.34, metal=1)
def lathe(name, sec, c, mat, n=72, tilt=0):
    s = np.asarray(sec); a = np.linspace(0, 2 * np.pi, n, endpoint=False); P = np.zeros((len(s), n, 3))
    P[..., 0] = s[:, 0][:, None] * np.cos(a); P[..., 2] = s[:, 0][:, None] * np.sin(a); P[..., 1] = -s[:, 1][:, None]
    y, z = P[..., 1].copy(), P[..., 2].copy(); P[..., 1] = y * math.cos(tilt) - z * math.sin(tilt); P[..., 2] = y * math.sin(tilt) + z * math.cos(tilt)
    V, F = grid(P + np.asarray(c), True); return mesh(name, V, F, mat, np.stack([V[:, 0], V[:, 2]], 1))
BC = np.array((0, -.590, .735)); M_gem = material('gem', (24, 112, 235), rough=.06, coat=1); q_ = M_gem.node_tree.nodes['Principled BSDF']; q_.inputs['Emission Color'].default_value = (*lin((20, 90, 230)), 1); q_.inputs['Emission Strength'].default_value = .35
def ornate(sec, n=96 if G else 192):
    s_ = np.asarray(sec); a = np.linspace(0, 2 * np.pi, n, endpoint=False); k = np.abs(((a + np.pi / 4) % (np.pi / 2)) - np.pi / 4); tip = np.exp(-(k / .13) ** 1.6); k2 = np.abs((a % (np.pi / 2)) - np.pi / 4); lob = np.exp(-(k2 / .20) ** 2)
    P = np.zeros((len(s_), n, 3)); amp = s_[:, 2][:, None]; r = s_[:, 0][:, None] + amp * (.026 * tip + .012 * lob); P[..., 0] = r * np.cos(a); P[..., 2] = r * np.sin(a); P[..., 1] = -s_[:, 1][:, None]; V, F = grid(P + BC, True); return mesh('brooch', V, F, M_gold)
ornate(spline([(.050, .012, 0), (.058, .030, 0), (.064, .034, 0), (.070, .026, .1), (.074, .022, .3), (.080, .029, .7), (.090, .030, 1), (.098, .020, 1), (.099, .004, 1), (.092, -.012, .9), (.05, -.015, .3)], 26 if G else 44))
def gem(R=.060, H=.034):
    a = np.linspace(0, 2 * np.pi, 8, endpoint=False); rings = [(R, .010, 0), (R * .80, .010 + H * .55, np.pi / 8), (R * .46, .010 + H, 0)]; V = [(BC[0] + r * math.cos(x + o_), BC[1] - y, BC[2] + r * math.sin(x + o_)) for r, y, o_ in rings for x in a]; F = []
    for i in range(2):
        for j in range(8):
            j2 = (j + 1) % 8; A, B_, C_, D_ = i * 8 + j, i * 8 + j2, (i + 1) * 8 + j, (i + 1) * 8 + j2
            F += ([(A, B_, C_), (B_, D_, C_)] if i == 0 else [(A, B_, D_), (A, D_, C_)])
    F.append(tuple(range(16, 24))); mesh('gem', V, F, M_gem, np.zeros((len(V), 2)), sm=False)
gem()
for k in range(8):
    a = np.pi / 8 + k * np.pi / 4; ellipsoid(f'bead_{k}', BC + (.0845 * math.cos(a), -.031, .0845 * math.sin(a)), (.0065,) * 3, M_gold, None, 14, 10)
# 金のより糸と白いポンポン
def tube(name, C, r, mat, seg=5 if G else 8):
    T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; e = np.cross(T, (0, 1, .2)); e /= np.linalg.norm(e, axis=1)[:, None]; g = np.cross(T, e); a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    V, F = grid(C[:, None] + r * (np.cos(a)[None, :, None] * e[:, None] + np.sin(a)[None, :, None] * g[:, None]), True); return mesh(name, V, F, mat, np.zeros((len(V), 2)))
for s in (-1, 1):
    C = spline([(s * .030, -.600, .665), (s * .050, -.640, .61), (s * .078, -.668, .555), (s * .088, -.685, .505)], 90); t = np.linspace(0, 1, 90)
    for q in (0, np.pi): w = t * 34 + q; tube(f'cord_{s}_{q:.0f}', C + .0060 * np.stack([np.cos(w), np.sin(w), 0 * w], 1), .0078, M_gold)
    c = np.array((s * .092, -.690, .450)); ellipsoid(f'cap_{s}', c + (0, 0, .064), (.020, .020, .013), M_gold, None, 20, 12); g_ = (1 + 5 ** .5) / 2
    balls = [(c, .050)] + [(c + .031 * np.array((math.cos(6.2832 * i / g_) * math.sqrt(1 - z * z), math.sin(6.2832 * i / g_) * math.sqrt(1 - z * z), z)), .030 + .004 * (i % 3)) for i, z in enumerate(np.linspace(-.95, .95, 22))]
    furry(f'pompom_{s}', balls)

tris = sum(len(q.vertices) - 2 for ob in sc.objects if ob.type == 'MESH' for q in ob.data.polygons); print('INFO tris', tris)
if G:
    bpy.ops.export_scene.gltf(filepath=o.game, export_format='GLB', export_image_format='WEBP', export_image_quality=86, export_apply=True); print('INFO glb', os.path.getsize(o.game))

# ---- 撮影
if o.views:
    # 継ぎ目のない背景
    M_bg = material('floor', (176, 196, 232), rough=.95, two=True)
    def backdrop(az):
        c = np.array([(-14, 0)] + [(5, 0)] + [(5 + 3 * math.sin(a), 3 - 3 * math.cos(a)) for a in np.linspace(.1, np.pi / 2, 14)] + [(8, 14)]); x = np.linspace(-16, 16, 3); Pq = np.array([[(k, y, z) for k in x] for y, z in c]); ca, sa = math.cos(az), math.sin(az)
        Pq = np.stack([Pq[..., 0] * ca - Pq[..., 1] * sa, Pq[..., 0] * sa + Pq[..., 1] * ca, Pq[..., 2]], -1); V, F = grid(Pq); return mesh('bg', V, F, M_bg, np.zeros((len(V), 2)))
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.90, .91, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .62
    def area(loc, size, e, c, at=(0, 0, .7)):
        l = bpy.data.lights.new('l', 'AREA'); l.size = size; l.energy = e; l.color = c; ob = bpy.data.objects.new('l', l); ob.location = loc; ob.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(ob)
    area((-2.2, -3.4, 3.4), 1.8, 105, (1, .95, .89)); area((3.0, -2.2, 1.8), 2.6, 26, (.86, .90, 1)); area((2.6, 2.8, 2.8), 1.2, 120, (.55, .70, 1)); area((-2.8, 2.4, 2.4), 1.2, 50, (1, .82, .66))
    sc.render.engine = 'CYCLES'; pr = bpy.context.preferences.addons['cycles'].preferences
    for k in ('OPTIX', 'CUDA'):
        try: pr.compute_device_type = k; pr.get_devices(); [setattr(d, 'use', True) for d in pr.devices]; sc.cycles.device = 'GPU'; break
        except Exception as e: print('INFO', k, e)
    sc.cycles.samples = o.samples; sc.cycles.use_denoising = True; sc.cycles.transparent_max_bounces = 48; sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.file_format = 'PNG'
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    VIEW = {'ref': (18, 6), 'hero': (24, 9), 'front': (0, 6), 'left': (-38, 8), 'side': (90, 6), 'back': (180, 14), 'back34': (140, 14), 'top': (25, 38), 'face': (12, 4)}
    for v in o.views.split(','):
        az, el = map(math.radians, VIEW[v]); d = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
        if v == 'ref':      # 絵と同じ範囲
            cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.0; sc.render.resolution_x = int(o.size * .95); sc.render.resolution_y = o.size
            rt = Vector((math.cos(az), math.sin(az), 0)); up = d.cross(rt); at = rt * (.938 - .740) + up * (1.865 - .9875 + .04)
        else:
            cam.data.type = 'PERSP'; cam.data.lens = 85; sc.render.resolution_x = sc.render.resolution_y = o.size
            at = Vector((0, 0, 1.08)) if v == 'face' else Vector((0, .08, .74))
            d = d * (2.9 if v == 'face' else 6.6)
        cam.location = at + (d if v != 'ref' else d * 8); cam.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
        bg = backdrop(az)
        sc.render.filepath = f'{o.out}/{v}.png'; bpy.ops.render.render(write_still=True); print('INFO', v); bpy.data.objects.remove(bg)
